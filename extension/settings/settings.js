/**
 * SafariCrumbCleaner Settings — Preact + htm
 */
import { render, h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import htm from 'htm';
import { SCC } from '../storage.js';

const html = htm.bind(h);

function Settings() {
  const [settings, setSettings] = useState(null);
  const [expressions, setExpressions] = useState([]);
  const [newExpr, setNewExpr] = useState('');
  const [newType, setNewType] = useState('WHITE');
  const [tab, setTab] = useState('general');
  const [importText, setImportText] = useState('');

  useEffect(() => {
    SCC.init().then(() => {
      setSettings(SCC.state().settings);
      setExpressions(SCC.state().expressions);
    });
  }, []);

  const updateSetting = async (key, value) => {
    await SCC.setSetting(key, value);
    setSettings(s => ({ ...s, [key]: value }));
  };
  const addExpr = async () => {
    if (!newExpr.trim()) return;
    await SCC.addExpression({ expression: newExpr.trim(), listType: newType });
    setExpressions(await SCC.getExpressions());
    setNewExpr('');
  };
  const removeExpr = async (id) => {
    await SCC.removeExpression(id);
    setExpressions(await SCC.getExpressions());
  };
  const exportData = () => {
    const blob = new Blob([JSON.stringify({ settings, expressions }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'safari-crumb-cleaner-export.json';
    a.click();
  };
  const importData = async () => {
    try {
      const data = JSON.parse(importText);
      if (data.settings) { await SCC.setSettings(data.settings); setSettings(prev => ({ ...prev, ...data.settings })); }
      if (data.expressions) { for (const e of data.expressions) await SCC.addExpression(e); setExpressions(await SCC.getExpressions()); }
      setImportText('');
      alert(browser.i18n.getMessage('settingsImportSuccess'));
    } catch (e) { alert('Invalid JSON: ' + e.message); }
  };
  const resetAll = async () => {
    if (!confirm('Reset all settings and expressions?')) return;
    await SCC.resetAll();
    setSettings(SCC.state().settings);
    setExpressions([]);
  };

  if (!settings) return html`<div class="loading">Loading...</div>`;

  const Toggle = ({ checked, onChange, label, desc }) => html`
    <label class="toggle-row">
      <div class="toggle-info">
        <span class="toggle-label">${label}</span>
        ${desc ? html`<span class="toggle-desc">${desc}</span>` : null}
      </div>
      <input type="checkbox" checked=${checked} onChange=${onChange} class="toggle-input" />
      <span class="toggle-slider"></span>
    </label>
  `;

  return html`
    <div class="settings">
      <h1>SafariCrumbCleaner</h1>
      <div class="tabs">
        <button class="tab ${tab === 'general' ? 'active' : ''}" onClick=${() => setTab('general')}>${browser.i18n.getMessage('settingsGeneral')}</button>
        <button class="tab ${tab === 'notifications' ? 'active' : ''}" onClick=${() => setTab('notifications')}>${browser.i18n.getMessage('settingsNotifications')}</button>
        <button class="tab ${tab === 'expressions' ? 'active' : ''}" onClick=${() => setTab('expressions')}>${browser.i18n.getMessage('settingsExpressions')}</button>
      </div>

      <div class="tab-content">
        ${tab === 'general' ? html`
          <div class="section">
            <h3>${browser.i18n.getMessage('settingsGeneral')}</h3>
            <${Toggle} checked=${settings.activeMode} onChange=${e => updateSetting('activeMode', e.target.checked)} label=${browser.i18n.getMessage('settingsActiveMode')} desc=${browser.i18n.getMessage('settingsActiveModeDesc')} />
            <${Toggle} checked=${settings.greyCleanup} onChange=${e => updateSetting('greyCleanup', e.target.checked)} label=${browser.i18n.getMessage('settingsGreyCleanup')} desc=${browser.i18n.getMessage('settingsGreyCleanupDesc')} />
            <label class="input-row"><span>${browser.i18n.getMessage('settingsCleanDelay')}</span><input type="number" min="1" max="300" value=${settings.cleanDelay} onChange=${e => updateSetting('cleanDelay', parseInt(e.target.value) || 15)} /></label>
            <${Toggle} checked=${settings.cleanExpired} onChange=${e => updateSetting('cleanExpired', e.target.checked)} label=${browser.i18n.getMessage('settingsCleanExpired')} desc=${browser.i18n.getMessage('settingsCleanExpiredDesc')} />
            <${Toggle} checked=${settings.cleanDiscarded} onChange=${e => updateSetting('cleanDiscarded', e.target.checked)} label=${browser.i18n.getMessage('settingsCleanDiscarded')} desc=${browser.i18n.getMessage('settingsCleanDiscardedDesc')} />
            <${Toggle} checked=${settings.cleanDomainChange} onChange=${e => updateSetting('cleanDomainChange', e.target.checked)} label=${browser.i18n.getMessage('settingsCleanDomainChange')} desc=${browser.i18n.getMessage('settingsCleanDomainChangeDesc')} />
          </div>
          <div class="section">
            <h3>${browser.i18n.getMessage('settingsSiteData')}</h3>
            <${Toggle} checked=${settings.cleanLocalStorage} onChange=${e => updateSetting('cleanLocalStorage', e.target.checked)} label=${browser.i18n.getMessage('settingsCleanLocalStorage')} />
            <${Toggle} checked=${settings.cleanIndexedDB} onChange=${e => updateSetting('cleanIndexedDB', e.target.checked)} label=${browser.i18n.getMessage('settingsCleanIndexedDB')} />
            <${Toggle} checked=${settings.cleanCache} onChange=${e => updateSetting('cleanCache', e.target.checked)} label=${browser.i18n.getMessage('settingsCleanCache')} />
            <${Toggle} checked=${settings.cleanServiceWorkers} onChange=${e => updateSetting('cleanServiceWorkers', e.target.checked)} label=${browser.i18n.getMessage('settingsCleanServiceWorkers')} />
          </div>
        ` : null}

        ${tab === 'notifications' ? html`
          <div class="section">
            <h3>${browser.i18n.getMessage('settingsNotifications')}</h3>
            <${Toggle} checked=${settings.notifyAuto} onChange=${e => updateSetting('notifyAuto', e.target.checked)} label=${browser.i18n.getMessage('settingsNotifyAuto')} />
            <label class="input-row"><span>${browser.i18n.getMessage('settingsNotifyDuration')}</span><input type="number" min="1" max="30" value=${settings.notifyDuration} onChange=${e => updateSetting('notifyDuration', parseInt(e.target.value) || 3)} /></label>
          </div>
        ` : null}

        ${tab === 'expressions' ? html`
          <div class="section">
            <h3>${browser.i18n.getMessage('settingsExpressions')}</h3>
            <div class="add-expression">
              <input type="text" placeholder=${browser.i18n.getMessage('settingsExpressionPlaceholder')} value=${newExpr} onInput=${e => setNewExpr(e.target.value)} class="expr-input" />
              <select value=${newType} onChange=${e => setNewType(e.target.value)} class="expr-type">
                <option value="WHITE">${browser.i18n.getMessage('settingsExpressionTypeWhite')}</option>
                <option value="GREY">${browser.i18n.getMessage('settingsExpressionTypeGrey')}</option>
              </select>
              <button onClick=${addExpr} class="btn btn-primary">+</button>
            </div>
            ${expressions.length === 0 ? html`<p class="muted">${browser.i18n.getMessage('settingsNoExpressions')}</p>` : html`
              <ul class="expr-list">
                ${expressions.map(e => html`
                  <li class="expr-item ${e.listType === 'WHITE' ? 'white' : 'grey'}">
                    <span class="expr-domain">${e.expression}</span>
                    <span class="expr-type-label">${e.listType}</span>
                    <button class="btn btn-small btn-remove" onClick=${() => removeExpr(e.id)}>✕</button>
                  </li>
                `)}
              </ul>
            `}
            <div class="import-export">
              <h3>Import / Export</h3>
              <button onClick=${exportData} class="btn btn-secondary">${browser.i18n.getMessage('settingsExport')}</button>
              <textarea placeholder="Paste JSON here..." value=${importText} onInput=${e => setImportText(e.target.value)}></textarea>
              <button onClick=${importData} class="btn btn-secondary" disabled=${!importText.trim()}>${browser.i18n.getMessage('settingsImport')}</button>
              <button onClick=${resetAll} class="btn btn-danger">${browser.i18n.getMessage('settingsResetAll')}</button>
            </div>
          </div>
        ` : null}
      </div>
    </div>
  `;
}

render(html`<${Settings} />`, document.getElementById('app'));