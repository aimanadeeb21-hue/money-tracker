/**
 * Money Tracker: the part that lives inside your Google Sheet.
 *
 * The app sends each entry here, and this script writes it into the sheet.
 * Every request must carry your secret key. The key is made by setup() and kept
 * in this script's private settings. It is never written in the sheet or on GitHub.
 *
 * The next line limits this script to this one sheet, so it can't open your other files.
 * @OnlyCurrentDoc
 */

const ENTRY_COLUMNS = ['id', 'date', 'type', 'category', 'amount', 'note', 'seen', 'created', 'updated'];
const SETTING_COLUMNS = ['setting', 'value'];

/** Run this once by hand. It makes the tabs and shows your secret key in the log. */
function setup() {
  tab_('Entries', ENTRY_COLUMNS);
  tab_('Settings', SETTING_COLUMNS);
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KEY')) props.setProperty('KEY', newKey_());
  console.log('Your secret key (do not share it or screenshot it):\n\n' + props.getProperty('KEY') + '\n');
}

/** Run this if anyone else ever sees your key. The old key stops working straight away. */
function makeNewKey() {
  PropertiesService.getScriptProperties().setProperty('KEY', newKey_());
  setup();
}

/** Opening the link in a browser shows nothing private. */
function doGet() {
  return json_({ ok: true, message: 'Money Tracker is running. Open it from the app.' });
}

/** Every request from the app arrives here. */
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key || !body || typeof body.key !== 'string' || !same_(body.key, key)) return json_({ ok: false, error: 'wrong_key' });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: 'busy' });
  try {
    switch (body.action) {
      case 'load': return json_({ ok: true, entries: readEntries_(), settings: readSettings_() });
      case 'save': return json_({ ok: true, saved: saveEntries_(body.entries) });
      case 'remove': return json_({ ok: true, removed: removeEntries_(body.ids) });
      case 'settings': saveSettings_(body.settings); return json_({ ok: true });
      default: return json_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    return json_({ ok: false, error: 'failed', message: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- entries ---------- */

function readEntries_() {
  return rows_('Entries', ENTRY_COLUMNS).filter(r => r[0] !== '').map(r => ({
    id: String(r[0]), date: day_(r[1]), type: String(r[2]), category: String(r[3]), amount: Number(r[4]) || 0,
    note: String(r[5]), seen: r[6] === true || String(r[6]).toLowerCase() === 'yes', created: String(r[7]), updated: String(r[8])
  }));
}

/** Adds new entries and updates ones that already exist, so sending twice never makes a double. */
function saveEntries_(list) {
  if (!Array.isArray(list) || list.length > 2000) throw new Error('Expected a list of entries');
  const clean = list.map(checkEntry_);
  const sheet = tab_('Entries', ENTRY_COLUMNS);
  const rowOf = {};
  rows_('Entries', ENTRY_COLUMNS).forEach((r, i) => { rowOf[String(r[0])] = i + 2; });
  const now = new Date().toISOString();
  const fresh = [], place = {};
  clean.forEach(x => {
    const row = [x.id, x.date, x.type, text_(x.category), x.amount, text_(x.note), x.seen ? 'yes' : 'no', x.created || now, now];
    if (rowOf[x.id]) write_(sheet, rowOf[x.id], [row]);
    else if (x.id in place) fresh[place[x.id]] = row;
    else { place[x.id] = fresh.length; fresh.push(row); }
  });
  if (fresh.length) write_(sheet, sheet.getLastRow() + 1, fresh);
  return clean.length;
}

function checkEntry_(x) {
  if (!x || !/^[A-Za-z0-9_-]{6,60}$/.test(String(x.id))) throw new Error('Entry has no valid id');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.date))) throw new Error('Entry has no valid date');
  if (['expense', 'income', 'adjustment'].indexOf(x.type) < 0) throw new Error('Entry has no valid type');
  const amount = Math.round(Number(x.amount) * 100) / 100;
  if (!isFinite(amount) || Math.abs(amount) > 10000000 || (x.type !== 'adjustment' && amount <= 0)) throw new Error('Entry has no valid amount');
  return { id: String(x.id), date: String(x.date), type: x.type, category: String(x.category || 'Other').slice(0, 60), amount: amount,
    note: String(x.note || '').slice(0, 300), seen: x.seen === true, created: String(x.created || '').slice(0, 40) };
}

function removeEntries_(ids) {
  if (!Array.isArray(ids)) throw new Error('Expected a list of ids');
  const sheet = tab_('Entries', ENTRY_COLUMNS);
  const rows = rows_('Entries', ENTRY_COLUMNS);
  let removed = 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (ids.indexOf(String(rows[i][0])) >= 0) { sheet.deleteRow(i + 2); removed++; }
  }
  return removed;
}

/* ---------- settings ---------- */

function readSettings_() {
  const out = {};
  rows_('Settings', SETTING_COLUMNS).forEach(r => {
    if (r[0] === '') return;
    try { out[String(r[0])] = JSON.parse(r[1]); } catch (err) { out[String(r[0])] = r[1]; }
  });
  return out;
}

function saveSettings_(changes) {
  if (!changes || typeof changes !== 'object') throw new Error('Expected settings');
  const sheet = tab_('Settings', SETTING_COLUMNS);
  Object.keys(changes).forEach(name => {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(name)) throw new Error('Bad setting name');
    const at = rows_('Settings', SETTING_COLUMNS).findIndex(r => String(r[0]) === name);
    write_(sheet, at < 0 ? sheet.getLastRow() + 1 : at + 2, [[name, JSON.stringify(changes[name])]]);
  });
}

/* ---------- small helpers ---------- */

function tab_(name, columns) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(name);
  if (!sheet) {
    sheet = book.insertSheet(name);
    sheet.getRange(1, 1, 1, columns.length).setValues([columns]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function rows_(name, columns) {
  const sheet = tab_(name, columns);
  const count = sheet.getLastRow() - 1;
  return count > 0 ? sheet.getRange(2, 1, count, columns.length).getValues() : [];
}

/** Everything except the amount is stored as plain text, so Sheets never rewrites a date or note. */
function write_(sheet, row, values) {
  const range = sheet.getRange(row, 1, values.length, values[0].length);
  const formats = values.map(r => r.map(v => typeof v === 'number' ? '0.00' : '@'));
  range.setNumberFormats(formats).setValues(values);
}

/** Stops a note that starts with = or + from being run as a formula. */
function text_(s) { return /^[=+\-@']/.test(s) ? "'" + s : s; }

function day_(v) {
  return v instanceof Date ? Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : String(v);
}

function newKey_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function same_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
