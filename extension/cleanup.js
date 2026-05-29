/**
 * Cleanup Engine — Cookie analysis, expression matching, and deletion
 */

import { SCC } from './storage.js';

const CAD_COOKIE = 'SafariCrumbCleanerBrowsingDataCleanup';

/** Parse a hostname into its main domain (eTLD+1) */
function extractMainDomain(hostname) {
  if (!hostname || hostname === '') return '';
  const parts = hostname.split('.');
  const knownTLDs = ['co.uk', 'com.au', 'co.jp', 'co.nz', 'org.uk', 'ac.uk', 'gov.uk', 'net.au', 'edu.au'];
  if (parts.length < 2) return hostname;
  const lastTwo = parts.slice(-2).join('.');
  if (knownTLDs.includes(lastTwo)) return parts.slice(-3).join('.');
  return lastTwo;
}

/** Get hostname from URL */
function getHostname(url) {
  try { return new URL(url).hostname; }
  catch { return ''; }
}

/** Prepare cookie domain for cookies.remove() */
function prepareCookieUrl(cookie) {
  const domain = cookie.domain.startsWith('.') ? cookie.domain.slice(1) : cookie.domain;
  return (cookie.secure ? 'https://' : 'http://') + domain + cookie.path;
}

/** Match a hostname against an expression pattern */
function matchExpression(expression, hostname) {
  const expr = expression.trim();
  // Regex pattern /.../
  if (expr.startsWith('/') && expr.endsWith('/')) {
    try { return new RegExp(expr.slice(1, -1)).test(hostname); }
    catch { return false; }
  }
  // Simple wildcard
  const parts = expr.split('*');
  if (parts.length === 1) {
    return hostname === expr || hostname === 'www.' + expr;
  }
  const regexStr = parts.map(p => p.replace(/[.+^${}()|[\]\\]/g, '\\$&')).join('.*');
  try { return new RegExp('^' + regexStr + '$').test(hostname); }
  catch { return false; }
}

/** Find matching expression for a hostname */
function findExpression(expressions, hostname) {
  for (const expr of expressions) {
    if (matchExpression(expr.expression, hostname)) return expr;
  }
  return null;
}

/** Get all open tab main domains, grouped by cookieStoreId */
async function getOpenTabDomains(ignoreOpenTabs, cleanDiscarded) {
  if (ignoreOpenTabs) return {};
  const tabs = await browser.tabs.query({ windowType: 'normal' });
  const result = {};
  for (const tab of tabs) {
    if (!tab.url || (!cleanDiscarded && tab.discarded)) continue;
    try {
      const u = new URL(tab.url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
      const domain = extractMainDomain(u.hostname);
      if (!domain) continue;
      const storeId = tab.cookieStoreId || (tab.incognito ? '1' : '0');
      if (!result[storeId]) result[storeId] = [];
      if (!result[storeId].includes(domain)) result[storeId].push(domain);
    } catch { /* skip */ }
  }
  return result;
}

/** Get all available cookie stores (Safari 18 bug workaround) */
async function getCookieStoreIds() {
  const stores = await browser.cookies.getAllCookieStores();
  const ids = new Set(stores.map(s => s.id));
  ids.add('0');
  ids.add('default');
  return Array.from(ids);
}

/** Determine if a single cookie should be cleaned */
function isSafeToClean(cookie, openTabDomains, expressions, settings) {
  const hostname = getHostname(prepareCookieUrl(cookie));
  const mainDomain = extractMainDomain(hostname);
  if (!mainDomain) return { clean: false, reason: 'no-domain' };
  const storeId = cookie.storeId || '0';
  const openDomains = openTabDomains[storeId] || [];
  if (openDomains.includes(mainDomain)) {
    return { clean: false, reason: 'open-tab', mainDomain };
  }
  const matched = findExpression(expressions, hostname);
  if (settings.greyCleanup) {
    if (!matched) return { clean: true, reason: 'startup-unmatched', mainDomain, cookie };
    if (matched.listType === 'GREY') return { clean: true, reason: 'startup-grey', mainDomain, cookie, expression: matched };
  }
  if (!matched) return { clean: true, reason: 'unmatched', mainDomain, cookie };
  if (matched.listType === 'WHITE') return { clean: false, reason: 'whitelist', mainDomain, expression: matched };
  if (matched.listType === 'GREY') return { clean: false, reason: 'greylist', mainDomain, expression: matched };
  return { clean: true, reason: 'default', mainDomain, cookie };
}

/** Delete marked cookies */
async function deleteCookies(cookiesToDelete) {
  return Promise.allSettled(cookiesToDelete.map(cookie =>
    browser.cookies.remove({ url: prepareCookieUrl(cookie), name: cookie.name, storeId: cookie.storeId }).catch(() => null)
  ));
}

/** Clean site data via content script injection */
async function cleanSiteDataForDomain(tabId, types) {
  if (!tabId || types.length === 0) return;
  try {
    await browser.scripting.executeScript({
      target: { tabId },
      func: (cleanTypes) => {
        if (cleanTypes.includes('localStorage')) { localStorage.clear(); sessionStorage.clear(); }
        if (cleanTypes.includes('indexedDB') && indexedDB.databases) {
          indexedDB.databases().then(dbs => dbs.forEach(db => { if (db.name) indexedDB.deleteDatabase(db.name); }));
        }
        if (cleanTypes.includes('cache') && caches.keys) {
          caches.keys().then(keys => keys.forEach(k => caches.delete(k)));
        }
        if (cleanTypes.includes('serviceWorkers') && navigator.serviceWorker) {
          navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister()));
        }
      },
      args: [types]
    });
  } catch { /* tab gone */ }
}

/** Main cleanup operation */
async function runCleanup(options = { greyCleanup: false, ignoreOpenTabs: false }) {
  const { settings, expressions } = await SCC.load();
  if (!settings.activeMode && !options.greyCleanup) return { cleaned: 0, domains: [] };

  const openTabDomains = await getOpenTabDomains(options.ignoreOpenTabs, settings.cleanDiscarded);
  const storeIds = await getCookieStoreIds();
  const toDelete = [];
  const siteDataDomains = [];

  for (const storeId of storeIds) {
    let cookies;
    try { cookies = await browser.cookies.getAll({ storeId }); } catch { continue; }
    if (!cookies || cookies.length === 0) continue;
    for (const cookie of cookies) {
      if (cookie.name === CAD_COOKIE) continue;
      const result = isSafeToClean(cookie, openTabDomains, expressions, settings);
      if (result.clean) {
        toDelete.push(cookie);
        if (result.mainDomain && !siteDataDomains.includes(result.mainDomain)) {
          siteDataDomains.push(result.mainDomain);
        }
      }
    }
  }

  if (toDelete.length > 0) await deleteCookies(toDelete);

  const siteTypes = [];
  if (settings.cleanLocalStorage) siteTypes.push('localStorage');
  if (settings.cleanIndexedDB) siteTypes.push('indexedDB');
  if (settings.cleanCache) siteTypes.push('cache');
  if (settings.cleanServiceWorkers) siteTypes.push('serviceWorkers');

  if (siteDataDomains.length > 0 && siteTypes.length > 0) {
    const tabs = await browser.tabs.query({});
    for (const domain of siteDataDomains) {
      const tabForDomain = tabs.find(t => {
        try { return t.url && extractMainDomain(getHostname(t.url)) === domain; }
        catch { return false; }
      });
      if (tabForDomain?.id) await cleanSiteDataForDomain(tabForDomain.id, siteTypes);
    }
  }

  return { cleaned: toDelete.length, domains: siteDataDomains };
}

export const CLEANUP = {
  runCleanup, extractMainDomain, getHostname, prepareCookieUrl,
  matchExpression, findExpression, getOpenTabDomains, getCookieStoreIds, isSafeToClean
};