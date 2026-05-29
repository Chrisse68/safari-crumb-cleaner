/**
 * SafariCrumbCleaner Popup — Preact + htm
 */
import { render, h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import htm from 'htm';
import { SCC } from '../storage.js';
import { CLEANUP } from '../cleanup.js';

const html = htm.bind(h);

function Popup() {
  const [state, setState] = useState({
    loading: true,
    hostname: '',
    cookieCount: 0,
    activeMode: false,
    matchedExpression: null
  });

  useEffect(() => {
    (async () => {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.url) { setState(s => ({ ...s, loading: false })); return; }
      const url = new URL(tab.url);
      const hostname = url.hostname;
      const storeId = tab.cookieStoreId || '0';
      const scc = await SCC.load();
      const cookies = await browser.cookies.getAll({ storeId, url: tab.url });
      const count = cookies.filter(c => c.name !== 'SafariCrumbCleanerBrowsingDataCleanup').length;
      const matched = CLEANUP.findExpression(scc.expressions, hostname);
      setState({ loading: false, hostname, cookieCount: count, activeMode: scc.settings.activeMode, matchedExpression: matched });
    })();
  }, []);

  const toggleMode = async () => {
    const newMode = !state.activeMode;
    await SCC.setSetting('activeMode', newMode);
    setState(s => ({ ...s, activeMode: newMode }));
  };

  const cleanThisSite = async () => {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    const response = await browser.runtime.sendMessage({ action: 'clear-domain', url: tab.url, storeId: tab.cookieStoreId || '0' });
    if (response?.done) setState(s => ({ ...s, cookieCount: 0 }));
  };

  const addToList = async (type) => {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    const url = new URL(tab.url);
    await SCC.addExpression({ expression: url.hostname, listType: type });
    setState(s => ({ ...s, matchedExpression: { expression: url.hostname, listType: type } }));
  };

  const removeFromList = async (id) => {
    await SCC.removeExpression(id);
    setState(s => ({ ...s, matchedExpression: null }));
  };

  if (state.loading) return html`<div class="popup"><p class="muted">Loading...</p></div>`;
  if (!state.hostname) return html`<div class="popup"><p class="muted">${browser.i18n.getMessage('popupEmptyState')}</p></div>`;

  const isListed = state.matchedExpression;
  const listType = isListed?.listType;

  return html`
    <div class="popup">
      <div class="header">
        <span class="hostname">${state.hostname}</span>
        <button class="toggle-btn ${state.activeMode ? 'active' : ''}" onClick=${toggleMode}>
          ${state.activeMode ? '✓' : '✗'}
        </button>
      </div>
      <div class="cookie-count">
        <span class="count">${state.cookieCount}</span>
        <span class="label">${browser.i18n.getMessage('popupSiteCookies')}</span>
      </div>
      <div class="actions">
        <button class="btn btn-danger" onClick=${cleanThisSite} disabled=${state.cookieCount === 0}>
          ${browser.i18n.getMessage('popupCleanThis')}
        </button>
        ${!isListed ? html`
          <button class="btn btn-keep" onClick=${() => addToList('WHITE')}>${browser.i18n.getMessage('popupAddWhitelist')}</button>
          <button class="btn btn-grey" onClick=${() => addToList('GREY')}>${browser.i18n.getMessage('popupAddGreylist')}</button>
        ` : html`
          <div class="listed-badge ${listType === 'WHITE' ? 'white' : 'grey'}">
            ${listType === 'WHITE' ? '✓ Whitelisted' : '◷ Greylisted'}
          </div>
          <button class="btn btn-remove" onClick=${() => removeFromList(isListed.id)}>${browser.i18n.getMessage('popupRemoveList')}</button>
        `}
      </div>
      <div class="status-bar">
        <span class="${state.activeMode ? 'enabled' : 'disabled'}">
          ${state.activeMode ? browser.i18n.getMessage('popupEnabled') : browser.i18n.getMessage('popupDisabled')}
        </span>
      </div>
    </div>
  `;
}

render(html`<${Popup} />`, document.getElementById('app'));