/**
 * Background Script — Entry point for SafariCrumbCleaner
 * 
 * Safari requirements:
 * - Event listeners at top level only
 * - browser.alarms instead of setTimeout
 * - No getBackgroundPage()
 */

import { SCC } from './storage.js';
import { CLEANUP } from './cleanup.js';

async function updateBadge(tabId) {
  try {
    const tab = await browser.tabs.get(tabId);
    if (!tab || !tab.url) return;
    const hostname = CLEANUP.getHostname(tab.url);
    if (!hostname) return;
    const storeId = tab.cookieStoreId || '0';
    const cookies = await browser.cookies.getAll({ storeId, url: tab.url });
    const count = cookies.filter(c => c.name !== 'SafariCrumbCleanerBrowsingDataCleanup').length;
    browser.action.setBadgeText({ tabId, text: count > 0 ? String(count) : '' });
    browser.action.setBadgeBackgroundColor({ tabId, color: count > 0 ? '#666' : '#4CAF50' });
  } catch { /* tab gone */ }
}

async function triggerCleanup(greyCleanup = false) {
  const result = await CLEANUP.runCleanup({ greyCleanup });
  if (result.cleaned === 0 && result.domains.length === 0) return;

  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  if (tabs[0]?.id) updateBadge(tabs[0].id);

  const notify = await SCC.getSetting('notifyAuto');
  const duration = await SCC.getSetting('notifyDuration');
  if (notify && result.cleaned > 0) {
    browser.notifications.create('cleanup-done', {
      type: 'basic',
      iconUrl: 'icons/icon-48.svg',
      title: browser.i18n.getMessage('extensionName'),
      message: browser.i18n.getMessage('notificationCleanup')
        .replace('$1', String(result.cleaned))
        .replace('$2', String(result.domains.length))
    });
    if (duration > 0) {
      setTimeout(() => browser.notifications.clear('cleanup-done'), duration * 1000);
    }
  }
}

// ── Alarms ──
browser.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'auto-clean') await triggerCleanup(false);
  else if (alarm.name === 'grey-cleanup') await triggerCleanup(true);
});

// ── Tab Events ──
browser.tabs.onRemoved.addListener(async () => {
  const active = await SCC.getSetting('activeMode');
  if (!active) return;
  const delay = await SCC.getSetting('cleanDelay');
  browser.alarms.create('auto-clean', { delayInMinutes: Math.max(0.0167, delay / 60) });
});

browser.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (changeInfo.status === 'complete' || changeInfo.url) updateBadge(tabId);
  if (changeInfo.url) {
    const active = await SCC.getSetting('activeMode');
    const domainChange = await SCC.getSetting('cleanDomainChange');
    if (active && domainChange) browser.alarms.create('auto-clean', { delayInMinutes: 0.0167 });
  }
});

browser.tabs.onActivated.addListener(async (activeInfo) => {
  updateBadge(activeInfo.tabId);
});

browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage());

// ── Startup ──
browser.runtime.onStartup.addListener(async () => {
  const active = await SCC.getSetting('activeMode');
  const grey = await SCC.getSetting('greyCleanup');
  if (active && grey) {
    const tabs = await browser.tabs.query({});
    const hasRestore = tabs.some(t => t.url === 'about:sessionrestore');
    if (!hasRestore) await triggerCleanup(true);
  }
});

browser.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') browser.runtime.openOptionsPage();
});

// ── Messages from popup/settings ──
browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'trigger-cleanup') {
    triggerCleanup(false).then(sendResponse);
    return true;
  }
  if (msg.action === 'get-site-cookies') {
    browser.cookies.getAll({ url: msg.url, storeId: msg.storeId })
      .then(cookies => sendResponse({ cookies }))
      .catch(() => sendResponse({ cookies: [] }));
    return true;
  }
  if (msg.action === 'clear-domain') {
    (async () => {
      const cookies = await browser.cookies.getAll({ url: msg.url, storeId: msg.storeId });
      for (const c of cookies) {
        await browser.cookies.remove({ url: CLEANUP.prepareCookieUrl(c), name: c.name, storeId: c.storeId }).catch(() => {});
      }
      try {
        const tabs = await browser.tabs.query({ url: msg.url });
        if (tabs[0]?.id) {
          const { settings } = await SCC.load();
          const types = [];
          if (settings.cleanLocalStorage) types.push('localStorage');
          if (settings.cleanIndexedDB) types.push('indexedDB');
          if (settings.cleanCache) types.push('cache');
          if (types.length > 0) {
            await browser.scripting.executeScript({
              target: { tabId: tabs[0].id },
              func: (t) => {
                if (t.includes('localStorage')) { localStorage.clear(); sessionStorage.clear(); }
                if (t.includes('indexedDB') && indexedDB.databases) {
                  indexedDB.databases().then(dbs => dbs.forEach(db => { if (db.name) indexedDB.deleteDatabase(db.name); }));
                }
              },
              args: [types]
            });
          }
        }
      } catch { /* ok */ }
      sendResponse({ done: true });
    })();
    return true;
  }
});

// ── Init on load ──
SCC.init().then(async () => {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  if (tabs[0]?.id) updateBadge(tabs[0].id);
});