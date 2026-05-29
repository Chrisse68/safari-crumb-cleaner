/**
 * Storage Layer — Settings + Expressions persistence
 * 
 * Direct browser.storage.local usage (no Redux).
 * Changes are saved immediately and notify subscribers.
 */

const DEFAULTS = Object.freeze({
  settings: {
    activeMode: false,
    greyCleanup: true,
    cleanDelay: 15,
    cleanExpired: false,
    cleanDiscarded: false,
    cleanDomainChange: false,
    cleanLocalStorage: false,
    cleanIndexedDB: false,
    cleanCache: false,
    cleanServiceWorkers: false,
    notifyAuto: true,
    notifyDuration: 3
  },
  expressions: []
});

const subscribers = new Set();
let cache = null;

function notify() {
  subscribers.forEach(fn => fn(state()));
}

async function load() {
  if (cache) return cache;
  const raw = await browser.storage.local.get('scc');
  const data = raw.scc || {};
  cache = {
    settings: { ...DEFAULTS.settings, ...(data.settings || {}) },
    expressions: data.expressions || []
  };
  return cache;
}

async function save() {
  await browser.storage.local.set({ scc: cache });
  notify();
}

function state() {
  return cache || { ...DEFAULTS, expressions: [] };
}

async function resetAll() {
  cache = { settings: { ...DEFAULTS.settings }, expressions: [] };
  await save();
}

async function init() {
  await load();
  return cache;
}

async function getSetting(key) {
  const s = await load();
  return s.settings[key];
}

async function setSetting(key, value) {
  const s = await load();
  s.settings[key] = value;
  await save();
}

async function setSettings(partial) {
  const s = await load();
  Object.assign(s.settings, partial);
  await save();
}

async function getExpressions() {
  const s = await load();
  return s.expressions;
}

async function addExpression(expr) {
  const s = await load();
  s.expressions.push({ ...expr, id: crypto.randomUUID() });
  await save();
}

async function removeExpression(id) {
  const s = await load();
  s.expressions = s.expressions.filter(e => e.id !== id);
  await save();
}

async function updateExpression(id, changes) {
  const s = await load();
  const idx = s.expressions.findIndex(e => e.id === id);
  if (idx !== -1) {
    s.expressions[idx] = { ...s.expressions[idx], ...changes };
    await save();
  }
}

function subscribe(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export const SCC = {
  init, load, state, save, DEFAULTS,
  getSetting, setSetting, setSettings, resetAll,
  getExpressions, addExpression, removeExpression, updateExpression,
  subscribe
};