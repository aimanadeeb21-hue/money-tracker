'use strict';
// First test version: one Save button that adds a row to your own Google Sheet.
const CATS = ['Groceries', 'Petrol', 'Fun', 'Rent', 'Gym', 'Other'];
const STORE = 'money-tracker';
const $ = id => document.getElementById(id);

let state = { link: '', key: '', waiting: [], entries: [] };
try { state = Object.assign(state, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { /* start fresh */ }
let picked = '';
let sending = false;

function keep() { try { localStorage.setItem(STORE, JSON.stringify(state)); return true; } catch (e) { return false; } }
function status(text) { $('status').textContent = text; }

// A scanned code opens the app with the link and key after the #. That part never leaves the device.
function readScan() {
  const m = location.hash.match(/^#connect=([A-Za-z0-9_-]+)\.([A-Za-z0-9]+)$/);
  if (location.hash) history.replaceState(null, '', location.pathname);
  return m && { link: 'https://script.google.com/macros/s/' + m[1] + '/exec', key: m[2] };
}
function deploymentId(link) {
  const m = String(link).trim().match(/^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec$/);
  return m && m[1];
}

async function ask(action, extra, who) {
  const { link, key } = who || state;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 30000);
  try {
    // Plain text keeps this a simple request, which is what Google Apps Script accepts.
    const res = await fetch(link, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ key, action }, extra)), signal: stop.signal, credentials: 'omit' });
    const data = await res.json();
    if (!data.ok) throw Object.assign(new Error(data.error), { code: data.error });
    return data;
  } finally { clearTimeout(timer); }
}

async function sync() {
  if (sending || !state.link || !state.key) return;
  sending = true;
  try {
    status(state.waiting.length ? 'Saving…' : 'Checking…');
    if (state.waiting.length) {
      const batch = state.waiting.slice();
      await ask('save', { entries: batch });
      state.waiting = state.waiting.filter(x => !batch.includes(x));
      keep();
    }
    state.entries = (await ask('load')).entries;
    keep();
    status('Saved to your sheet');
  } catch (e) {
    status(e.code === 'wrong_key' ? 'Your key has changed' : state.waiting.length ? state.waiting.length + ' waiting to send' : 'No connection');
    if (e.code === 'wrong_key') { state.key = ''; keep(); }
  } finally { sending = false; draw(); }
}

function draw() {
  const on = Boolean(state.link && state.key);
  $('connect').hidden = on;
  $('add').hidden = $('recent').hidden = !on;
  $('phone').hidden = !on || matchMedia('(pointer: coarse)').matches;
  const waiting = new Set(state.waiting.map(x => x.id));
  const all = state.entries.filter(x => !waiting.has(x.id)).concat(state.waiting);
  all.sort((a, b) => (a.created < b.created ? 1 : -1));
  $('list').replaceChildren(...all.slice(0, 5).map(x => {
    const li = document.createElement('li'), left = document.createElement('span'), small = document.createElement('small'), b = document.createElement('b');
    left.textContent = x.category;
    small.textContent = waiting.has(x.id) ? 'Waiting to send' : x.date === today() ? 'Today' : x.date;
    b.textContent = '$' + x.amount.toFixed(2).replace(/\.00$/, '');
    left.append(small); li.append(left, b);
    return li;
  }));
  if (!all.length) { const li = document.createElement('li'); li.textContent = 'Nothing yet. Save your first one above.'; $('list').append(li); }
}

function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

for (const c of CATS) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = c; b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => { picked = c; for (const o of $('cats').children) o.setAttribute('aria-pressed', String(o === b)); $('add-error').textContent = ''; });
  $('cats').append(b);
}

$('connect').addEventListener('submit', async e => {
  e.preventDefault();
  const link = $('link').value.trim(), key = $('key').value.trim(), err = $('connect-error');
  err.textContent = '';
  if (!deploymentId(link)) { err.textContent = 'That link should start with https://script.google.com and end with /exec.'; return; }
  await connect({ link, key });
});

async function connect(who) {
  const err = $('connect-error'), btn = $('connect').querySelector('.main');
  btn.disabled = true; btn.textContent = 'Connecting…';
  try {
    const data = await ask('load', {}, who);
    Object.assign(state, who, { entries: data.entries });
    $('key').value = $('link').value = '';
    if (!keep()) { err.textContent = 'This browser will not let the app remember your sheet. Private mode does that.'; }
    status('Connected');
  } catch (e) {
    err.textContent = e.code === 'wrong_key' ? 'That key is not right. Copy it again from the script.' : 'Could not reach your sheet. Check the link, and that access is set to "Anyone".';
  }
  btn.disabled = false; btn.textContent = 'Connect';
  draw();
}

$('add').addEventListener('submit', e => {
  e.preventDefault();
  const amount = Math.round(Number($('amount').value.replace(/[$,\s]/g, '')) * 100) / 100;
  if (!(amount > 0)) { $('add-error').textContent = 'Type an amount first.'; $('amount').focus(); return; }
  if (!picked) { $('add-error').textContent = 'Pick what it was for.'; return; }
  $('add-error').textContent = '';
  state.waiting.push({ id: crypto.randomUUID(), date: today(), type: 'expense', category: picked, amount, note: '', seen: false, created: new Date().toISOString() });
  if (!keep()) $('add-error').textContent = 'This device could not keep a copy, so stay online until it saves.';
  $('amount').value = ''; picked = '';
  for (const o of $('cats').children) o.setAttribute('aria-pressed', 'false');
  draw(); sync();
});

$('show-qr').addEventListener('click', () => {
  const img = $('qr');
  if (!img.hidden) { img.hidden = true; img.removeAttribute('src'); $('show-qr').textContent = 'Show the code'; return; }
  const q = qrcode(0, 'L');
  q.addData(location.origin + location.pathname + '#connect=' + deploymentId(state.link) + '.' + state.key);
  q.make();
  img.src = q.createDataURL(6, 12); img.hidden = false; $('show-qr').textContent = 'Hide the code';
});

$('today').textContent = new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
const scan = readScan();
draw();
if (scan) connect(scan); else sync();
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
