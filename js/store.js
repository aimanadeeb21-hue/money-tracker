// Keeps your data on this device first, then sends it to your Google Sheet.
import { today } from './money.js';

const STORE = 'money-tracker';
const BLANK = { link: '', key: '', entries: [], settings: {}, dirty: {}, gone: [], dirtySettings: {}, lastSync: '' };
export const state = Object.assign({}, BLANK);

const C = (name, icon, color, more) => Object.assign({ name, icon, color }, more);
const DEFAULTS = {
  // Your own amounts and buttons are kept in your sheet, not here, because this code is public.
  goal: 0,
  jar: [{ from: '2026-12-21', amount: 0 }],
  buttons: {
    expense: [C('Groceries', 'cart', '#2CC5A5'), C('Petrol', 'petrol', '#F0914A'), C('Rent', 'home', '#5AA2F7'), C('Muay Thai', 'glove', '#D99BF0'), C('Gym', 'gym', '#9C87F7'), C('Fun', 'star', '#EE6BA4', { jar: true }), C('Bills', 'bill', '#74CFE6'), C('Apps', 'apps', '#8FA8FF'), C('Car', 'car', '#B7D66B'), C('Medical', 'plus', '#4FD1A8'), C('Uni', 'uni', '#B79CFF'), C('Other', 'dots', '#B3B3BF')],
    income: [C('Wages', 'work', '#5AA2F7'), C('Interest', 'up', '#9C87F7'), C('Gift', 'gift', '#EE6BA4'), C('Refund', 'back', '#F0914A'), C('Other', 'dots', '#B3B3BF')]
  }
};
export const setting = name => state.settings[name] !== undefined ? state.settings[name] : DEFAULTS[name];

let listener = () => {};
export const onChange = fn => { listener = fn; };
export const info = { text: '', bad: false, full: false };

function read() {
  try {
    const old = JSON.parse(localStorage.getItem(STORE) || '{}');
    Object.assign(state, BLANK, old);
    // Entries the first test version had not sent yet.
    if (Array.isArray(old.waiting)) { for (const x of old.waiting) { put(x); } delete state.waiting; }
  } catch (e) { Object.assign(state, BLANK); }
}
function keep() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); info.full = false; } catch (e) { info.full = true; }
}
function put(x) {
  const i = state.entries.findIndex(o => o.id === x.id);
  if (i < 0) state.entries.push(x); else state.entries[i] = x;
  state.dirty[x.id] = Math.random();
}

export const waiting = () => Object.keys(state.dirty).length + state.gone.length + Object.keys(state.dirtySettings).length;
export const connected = () => Boolean(state.link && state.key);

export function newEntry(type, category, amount, date, note) {
  return { id: crypto.randomUUID(), date: date || today(), type, category, amount, note: note || '', seen: false, created: new Date().toISOString(), updated: '' };
}
export function save(...list) {
  state.gone = state.gone.filter(id => !list.some(x => x.id === id));
  list.forEach(put); keep(); listener(); sync();
}
export function remove(id) {
  state.entries = state.entries.filter(x => x.id !== id);
  delete state.dirty[id];
  if (!state.gone.includes(id)) state.gone.push(id);
  keep(); listener(); sync();
}
export function setSettings(changes) {
  for (const k in changes) { state.settings[k] = changes[k]; state.dirtySettings[k] = Math.random(); }
  keep(); listener(); sync();
}

export function deploymentId(link) {
  const m = String(link).trim().match(/^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec$/);
  return m && m[1];
}

async function ask(action, extra, who) {
  const { link, key } = who || state;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 45000);
  try {
    // Plain text keeps this a simple request, which is what Google Apps Script accepts.
    const res = await fetch(link, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ key, action }, extra)), signal: stop.signal, credentials: 'omit' });
    const data = await res.json();
    if (!data.ok) throw Object.assign(new Error(data.message || data.error), { code: data.error });
    return data;
  } finally { clearTimeout(timer); }
}

function take(data) {
  const mine = new Map(state.entries.filter(x => state.dirty[x.id]).map(x => [x.id, x]));
  const gone = new Set(state.gone);
  const list = data.entries.filter(x => !gone.has(x.id)).map(x => { const m = mine.get(x.id); mine.delete(x.id); return m || x; });
  state.entries = list.concat([...mine.values()]);
  const settings = Object.assign({}, data.settings);
  for (const k in state.dirtySettings) settings[k] = state.settings[k];
  state.settings = settings;
  state.lastSync = new Date().toISOString();
}

let busy = false, again = false, retry = 0;
export async function sync() {
  if (!connected()) return;
  if (busy) { again = true; return; }
  busy = true; clearTimeout(retry);
  const say = (text, bad) => { info.text = text; info.bad = Boolean(bad); listener('status'); };
  try {
    say(waiting() ? 'Saving…' : 'Checking…');
    for (let ids; (ids = Object.keys(state.dirty)).length;) {
      const stamps = ids.slice(0, 500).map(id => [id, state.dirty[id]]);
      const batch = stamps.map(([id]) => state.entries.find(x => x.id === id)).filter(Boolean);
      if (batch.length) await ask('save', { entries: batch });
      for (const [id, stamp] of stamps) if (state.dirty[id] === stamp) delete state.dirty[id];
      keep();
    }
    if (state.gone.length) {
      const ids = state.gone.slice();
      await ask('remove', { ids });
      state.gone = state.gone.filter(id => !ids.includes(id)); keep();
    }
    const names = Object.entries(state.dirtySettings);
    if (names.length) {
      await ask('settings', { settings: Object.fromEntries(names.map(([k]) => [k, state.settings[k]])) });
      for (const [k, stamp] of names) if (state.dirtySettings[k] === stamp) delete state.dirtySettings[k];
      keep();
    }
    take(await ask('load')); keep();
    busy = false; say(waiting() ? 'Saving…' : 'Saved'); listener();
  } catch (e) {
    busy = false;
    if (e.code === 'wrong_key') { state.key = ''; keep(); say('Your key has changed', true); listener(); return; }
    const n = waiting();
    say(e.code === 'failed' ? 'Your sheet had a problem' : n ? n + ' waiting to send' : navigator.onLine === false ? 'Offline' : 'Can’t reach your sheet', true);
    listener();
    if (n) retry = setTimeout(sync, 30000);
    again = false;
  }
  if (again) { again = false; sync(); }
}

export async function connect(who) {
  const data = await ask('load', {}, who);
  Object.assign(state, who); take(data); keep();
  info.text = 'Saved'; info.bad = false; listener();
  if (waiting()) sync();
}
export function disconnect() {
  Object.assign(state, BLANK, { entries: [], settings: {}, dirty: {}, gone: [], dirtySettings: {} });
  try { localStorage.removeItem(STORE); } catch (e) { /* nothing stored */ }
  listener();
}

/** Checks a backup or old-entries file, and works out which entries are new. */
export function readFile(text) {
  const data = JSON.parse(text);
  if (!data || data.app !== 'money-tracker' || !Array.isArray(data.entries)) throw new Error('wrong file');
  const have = new Set(state.entries.map(x => x.id));
  const fresh = data.entries.filter(x => !have.has(x.id)).map(x => {
    const ok = /^[A-Za-z0-9_-]{6,60}$/.test(x.id) && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && ['expense', 'income', 'adjustment'].includes(x.type) && Number.isFinite(x.amount) && (x.amount > 0 || x.type === 'adjustment');
    if (!ok) throw new Error('bad entry');
    return { id: x.id, date: x.date, type: x.type, category: String(x.category || 'Other').slice(0, 60), amount: x.amount, note: String(x.note || '').slice(0, 300), seen: x.seen === true, created: String(x.created || ''), updated: '' };
  });
  const settings = {};
  for (const k of ['opening', 'goal', 'jar', 'jarPay', 'buttons']) if (data.settings && data.settings[k] !== undefined && state.settings[k] === undefined) settings[k] = data.settings[k];
  return { fresh, settings, already: data.entries.length - fresh.length };
}

read();
addEventListener('storage', e => { if (e.key === STORE && !busy) { read(); listener(); } });
