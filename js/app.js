// What is on the screen, and what each button does.
import * as M from './money.js';
import * as S from './store.js';
import { icon, PICKS, COLORS } from './icons.js';
import * as Chart from './charts.js';

const $ = id => document.getElementById(id);
const { state } = S;
const $$ = M.dollars;

/** Makes an element. Text always goes in as text, so nothing you type can turn into code. */
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = ym => MONTHS[Number(ym.slice(5, 7)) - 1];
const say = (s, o) => M.toDate(s).toLocaleDateString('en-AU', o);
const dayName = s => s === M.today() ? 'Today' : s === M.addDays(M.today(), -1) ? 'Yesterday' : say(s, { weekday: 'short', day: 'numeric', month: 'long' });

/* ---------- buttons (what an entry can be for) ---------- */

const buttons = type => S.setting('buttons')[type] || [];
function look(type, name) {
  if (type === 'adjustment') return { icon: 'sliders', color: '#A5A3B3' };
  return buttons(type).find(b => b.name === name) || { icon: 'tag', color: '#B3B3BF' };
}
const funNames = () => new Set(buttons('expense').filter(b => b.jar).map(b => b.name));
/** The pay that tops up the fun jar is the first income button, unless another one was picked. */
const firstPay = () => buttons('income')[0].name;
const jarPlan = () => M.jarPlan(state.settings.jarPay, S.setting('jar'));
const jarNow = () => { const p = jarPlan().per[jarPlan().per.length - 1]; return { amount: p.amount, pay: p.pay || firstPay() }; };
const needsSort = x => x.type === 'expense' && x.category === 'Other' && !x.note.trim();
const label = x => x.type === 'adjustment' ? 'Correction' : x.category;

function tiles(host, type, picked, choose) {
  const list = buttons(type).filter(b => !b.hidden || b.name === picked);
  host.replaceChildren(...list.map(b => el('button', {
    type: 'button', 'aria-pressed': String(b.name === picked),
    onclick: e => { for (const o of host.children) o.setAttribute('aria-pressed', String(o === e.currentTarget)); choose(b.name); }
  }, icon(b.icon, b.color, 21), b.name)));
}

/* ---------- toast and slide-up panel ---------- */

let toastTimer = 0;
function toast(text, undo) {
  const [span, btn] = $('toast').children;
  span.textContent = text; btn.hidden = !undo; btn.onclick = () => { $('toast').hidden = true; undo(); };
  $('toast').hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, undo ? 7000 : 3000);
}
function open(title, ...body) {
  $('sheet-title').textContent = title;
  $('sheet-body').replaceChildren(el('div', { class: 'stack' }, ...body));
  if (!$('sheet').open) $('sheet').showModal();
  $('sheet').scrollTop = 0;
}
const shut = () => $('sheet').close();
$('sheet-close').append(icon('close'));
$('sheet-close').onclick = shut;
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) shut(); });
$('sheet').addEventListener('close', () => $('sheet-body').replaceChildren());

/** A small form in the panel. go() returns a message if something is wrong. */
function form(go, button, ...kids) {
  const err = el('p', { class: 'error', role: 'alert' });
  return el('form', { class: 'stack', autocomplete: 'off', onsubmit: e => { e.preventDefault(); const bad = go(); err.textContent = bad || ''; if (!bad) shut(); } }, ...kids, err, el('button', { class: 'main', type: 'submit' }, button));
}
const field = (text, input) => { input.id = input.id || 'f-' + text.replace(/\W/g, ''); return el('div', {}, el('label', { for: input.id }, text), input); };
const input = (value, more) => { const i = el('input', Object.assign({ class: 'field', type: 'text' }, more)); i.value = value; return i; };

/* ---------- add an entry ---------- */

const draft = { type: 'expense', category: '' };
function drawAdd() {
  for (const b of $('add').querySelectorAll('[data-type]')) b.setAttribute('aria-pressed', String(b.dataset.type === draft.type));
  tiles($('cats'), draft.type, draft.category, n => { draft.category = n; $('add-error').textContent = ''; });
}
function dateLabel() {
  const v = $('date').value || M.today();
  $('date-label').textContent = v === M.today() ? 'Today' : v === M.addDays(M.today(), -1) ? 'Yesterday' : say(v, { day: 'numeric', month: 'short' });
}
for (const b of $('add').querySelectorAll('[data-type]')) b.onclick = () => { if (draft.type !== b.dataset.type) { draft.type = b.dataset.type; draft.category = ''; drawAdd(); } };
$('date').addEventListener('change', dateLabel);
$('date').addEventListener('click', () => { try { $('date').showPicker(); } catch (e) { /* the browser opens it by itself */ } });
$('amount').addEventListener('input', () => { $('add-error').textContent = ''; });
$('add').addEventListener('submit', e => {
  e.preventDefault();
  const amount = M.readAmount($('amount').value), err = $('add-error');
  if (!(amount > 0) || amount > 9999999) { err.textContent = $('amount').value.trim() ? 'That amount doesn’t look right.' : 'Type an amount first.'; $('amount').focus(); return; }
  if (!draft.category) { err.textContent = draft.type === 'expense' ? 'Pick what it was for.' : 'Pick where it came from.'; return; }
  err.textContent = '';
  const x = S.newEntry(draft.type, draft.category, amount, $('date').value > M.today() ? M.today() : $('date').value, $('note').value.trim());
  $('amount').value = $('note').value = ''; $('date').value = M.today(); draft.category = ''; dateLabel(); drawAdd();
  document.activeElement.blur();
  S.save(x);
  const fun = M.topUp(x, jarPlan(), firstPay());
  toast(`Saved: ${x.category} ${$$(amount)}` + (fun ? `. ${$$(fun)} went in the fun jar` : ''));
});

/* ---------- home ---------- */

let withJar = false, linePick;
try { withJar = localStorage.getItem('money-tracker-jar') === 'yes'; } catch (e) { /* default */ }
$('jar-switch').onclick = () => { withJar = !withJar; try { localStorage.setItem('money-tracker-jar', withJar ? 'yes' : 'no'); } catch (e) { /* not kept */ } drawHome(); };
$('set-total').querySelector('button').onclick = fixTotal;

const jarAt = day => M.jarOn(state.entries, jarPlan(), day, funNames(), firstPay());
function savingsAt(day, jarToo) { return M.cents(M.totalOn(state.entries, state.settings.opening, day) - (jarToo ? 0 : jarAt(day).inJar)); }

function stats(host, r) {
  const row = (name, v, dot, tone) => el('div', { class: 'stat' }, el('span', { class: dot }, name), el('b', { class: tone }, $$(v)));
  host.replaceChildren(row('Income', r.income, 'dot'), row('Expenses', r.expenses, 'dot out'), row('Saved', r.saved, '', r.saved < 0 ? 'down' : 'up'));
}
function expenseList(host, list, none) {
  const max = list.length ? list[0].amount : 1;
  host.replaceChildren(...(list.length ? list.map(x => {
    const c = look('expense', x.name), bar = el('div', { class: 'bar' });
    bar.style.width = x.amount / max * 100 + '%'; bar.style.background = c.color;
    return el('div', { class: 'exp' }, el('span', { class: 'name' }, icon(c.icon, c.color, 18), x.name), bar, el('b', {}, $$(x.amount)));
  }) : [el('p', { class: 'soft tight' }, none)]));
}
function linePoints(year, jarToo) {
  const now = M.today(), months = M.monthsOf(state.entries, year, now);
  const before = M.addDays(months[0].ym + '-01', -1);
  const pts = [{ label: state.entries.some(x => x.date <= before) ? monthName(before).slice(0, 3) : 'Start', value: savingsAt(before, jarToo) }];
  for (const m of months) { const end = M.monthEnd(m.ym); pts.push({ label: monthName(m.ym).slice(0, 3), value: m.future ? null : savingsAt(end < now ? end : now, jarToo) }); }
  return pts;
}
function barMonths(year) {
  return M.monthsOf(state.entries, year, M.today()).map(m => { const r = M.between(state.entries, m.ym + '-01', M.monthEnd(m.ym)); return { label: monthName(m.ym).slice(0, 3), name: monthName(m.ym), spent: r.expenses, saved: r.saved, future: m.future }; });
}
/** The bars, month by month. The numbers above them are always for the whole year. */
function drawBars(host, year) {
  const months = barMonths(year);
  Chart.barsChart(host, months, S.setting('goal'), 'Spending and saving each month. ' + months.filter(m => !m.future).map(m => `${m.name}: spent ${$$(m.spent)}, saved ${$$(m.saved)}`).join('. '));
}
function yearFacts(host, year) {
  const r = M.between(state.entries, year + '-01-01', year + '-12-31');
  const fact = (name, v, tone) => el('span', {}, el('small', {}, name), el('b', { class: tone }, $$(v)));
  host.replaceChildren(el('p', { class: 'small' }, 'All of ' + year), el('div', { class: 'three' }, fact('Income', r.income), fact('Spent', r.expenses), fact('Saved', r.saved, r.saved < 0 ? 'down' : 'up')));
}

function drawHome() {
  const now = M.today(), all = state.entries, year = Number(now.slice(0, 4));
  $('today').textContent = say(now, { weekday: 'long', day: 'numeric', month: 'long' });
  const last = all.filter(x => x.type !== 'adjustment').reduce((a, x) => (!a || x.created > a.created ? x : a), null);
  drawStatus(last);

  const jar = jarAt(now);
  $('total').textContent = $$(savingsAt(now, withJar));
  $('jar-switch').setAttribute('aria-checked', String(withJar));
  $('set-total').hidden = state.settings.opening !== undefined;
  const pts = linePoints(year, withJar);
  $('line-read').textContent = linePick !== undefined && pts[linePick] ? pts[linePick].label + ': ' + $$(pts[linePick].value) : '';
  Chart.lineChart($('line'), pts, 'Total savings by month', i => { linePick = linePick === i ? undefined : i; drawHome(); }, linePick);

  const week = M.between(all, M.monday(now), M.addDays(M.monday(now), 6)), month = M.between(all, now.slice(0, 7) + '-01', M.monthEnd(now.slice(0, 7)));
  stats($('week-rows'), week); stats($('month-rows'), month);
  Chart.twoLines($('week-chart'), week.income, week.expenses); Chart.twoBars($('month-chart'), month.income, month.expenses);
  $('week-sum').textContent = $$(week.expenses); $('month-sum').textContent = $$(month.expenses);
  expenseList($('week-list'), week.list, 'Nothing spent yet this week.');
  expenseList($('month-list'), month.list, 'Nothing spent yet this month.');
  yearFacts($('bars-read'), year); drawBars($('bars'), year);

  Chart.jar($('jar-pic'), jar.inJar / Math.max(jarNow().amount * 4, jar.inJar, 1));
  $('jar-amount').textContent = $$(jar.inJar);
  $('jar-owed').hidden = !jar.owed;
  $('jar-owed').textContent = `${$$(jar.owed)} came from savings. Your next top-up pays it back.`;
  $('jar-top').textContent = `${$$(jarNow().amount)} from each\n${jarNow().pay} pay`;
}

function drawStatus(last) {
  if (last !== undefined) drawStatus.last = last;
  const x = drawStatus.last, n = S.waiting();
  $('last-log').textContent = S.info.full ? 'This device is out of space, so stay online while you add things.'
    : n && S.info.bad ? `${S.info.text}. It will send by itself when it can.`
    : S.info.bad ? `${S.info.text}. Showing what was saved here last.`
    : x ? `Last saved: ${x.category} ${$$(x.amount)}, ${when(x) || dayName(x.date)}` : 'Nothing saved yet';
}
/** The time an entry was made, if it was made on the day it is for. */
function when(x) {
  const d = new Date(x.created);
  return isNaN(d) || x.id.startsWith('old-') || M.iso(d) !== x.date ? '' : (x.date === M.today() ? '' : dayName(x.date) + ', ') + d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
}

/* ---------- logs ---------- */

const view = { filter: 'all', search: '', months: 3 };
$('search').addEventListener('input', () => { view.search = $('search').value.trim().toLowerCase(); drawLogs(); });

function drawLogs() {
  const n = state.entries.filter(needsSort).length;
  const F = [['all', 'All'], ['expense', 'Expenses'], ['income', 'Income'], ['sort', `To sort (${n})`]];
  $('filters').replaceChildren(...F.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(view.filter === k), onclick: () => { view.filter = k; view.months = 3; drawLogs(); } }, t)));
  const q = view.search, money = q.replace(/[$,\s]/g, '');
  const list = state.entries.filter(x => (view.filter === 'all' || (view.filter === 'sort' ? needsSort(x) : x.type === view.filter))
    && (!q || label(x).toLowerCase().includes(q) || x.note.toLowerCase().includes(q) || (money && /^[\d.]+$/.test(money) && String(Math.abs(x.amount)).startsWith(money)) || (say(x.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })).toLowerCase().includes(q)));
  list.sort((a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.created < b.created ? 1 : -1);
  if (!list.length) {
    $('log-list').replaceChildren(el('p', { class: 'empty' }, q ? 'Nothing matches that.' : view.filter === 'sort' ? 'All sorted. Anything you save as Other without a note shows up here.' : 'Nothing here yet.'));
    return;
  }
  const out = [], months = [...new Set(list.map(x => x.date.slice(0, 7)))], shown = q ? months : months.slice(0, view.months);
  shown.forEach((ym, i) => {
    out.push(el('div', { class: 'month' }, el('h2', {}, monthName(ym) + ' ' + ym.slice(0, 4)), i === 0 && el('span', { class: 'small' }, 'Tick = seen in bank app')));
    const inMonth = list.filter(x => x.date.startsWith(ym));
    for (const day of new Set(inMonth.map(x => x.date))) {
      const rows = inMonth.filter(x => x.date === day), net = M.cents(rows.reduce((s, x) => s + M.signed(x), 0));
      out.push(el('div', { class: 'day' }, el('span', {}, dayName(day)), el('span', {}, net ? $$(Math.abs(net)) + (net < 0 ? ' out' : ' in') : '')), el('div', { class: 'card logs-day' }, ...rows.map(logRow)));
    }
  });
  if (shown.length < months.length) out.push(el('button', { class: 'quiet wide', type: 'button', onclick: () => { view.months += 6; drawLogs(); } }, 'Show older months'));
  $('log-list').replaceChildren(...out);
}

function logRow(x) {
  const c = look(x.type, x.category), plus = M.signed(x) > 0;
  const time = (when(x) || '').split(', ').pop(), fun = M.topUp(x, jarPlan(), firstPay()), small = [x.note, fun && `${$$(fun)} to fun jar`, time].filter(Boolean).join(', ');
  return el('div', { class: 'log' }, icon(c.icon, c.color, 22),
    el('span', { class: 'what' }, label(x), small && el('small', {}, small)),
    needsSort(x) && el('button', { class: 'sort', type: 'button', onclick: () => sortIt(x) }, 'Sort'),
    el('b', { class: plus ? 'up' : '' }, x.type === 'adjustment' ? $$(x.amount, true) : (plus ? '+' : '') + $$(x.amount)),
    el('span', { class: 'acts' },
      el('button', { type: 'button', 'aria-pressed': String(x.seen), 'aria-label': `Seen in bank app: ${label(x)} ${$$(x.amount)}`, onclick: () => S.save(Object.assign({}, x, { seen: !x.seen })) }, tick(x.seen)),
      el('button', { type: 'button', 'aria-label': `Edit or delete ${label(x)} ${$$(x.amount)}`, onclick: () => menu(x) }, icon('more', undefined, 20))));
}
function tick(on) {
  const s = icon('tick', on ? '#fff' : 'transparent', 24, 2.2);
  const ring = document.createElementNS(s.namespaceURI, 'circle');
  for (const [k, v] of Object.entries({ cx: 12, cy: 12, r: 10, fill: on ? '#8468F5' : 'none', stroke: on ? '#8468F5' : '#A5A3B3', 'stroke-width': 1.6 })) ring.setAttribute(k, v);
  s.prepend(ring); return s;
}

function menu(x) {
  const row = (name, side, fn, cls) => el('button', { class: 'set', type: 'button', onclick: fn }, el('span', { class: cls }, name), el('span', {}, side));
  open(`${label(x)} ${$$(x.amount, x.type === 'adjustment')}`, el('p', { class: 'soft tight' }, [say(x.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), x.note].filter(Boolean).join('. ')),
    el('div', {}, x.type !== 'adjustment' && row('Edit', 'Amount, button, date or note', () => edit(x)), row('Delete', '', () => { shut(); S.remove(x.id); toast(`Deleted: ${label(x)} ${$$(x.amount)}`, () => S.save(x)); }, 'danger')));
}

function edit(x) {
  const d = { type: x.type, category: x.category };
  const amount = input(String(x.amount), { inputmode: 'decimal' }), date = input(x.date, { type: 'date', max: M.today() }), note = input(x.note, { maxlength: 300 });
  const cats = el('div', { class: 'cats', role: 'group', 'aria-label': 'What was it for' }), sw = el('div', { class: 'switch', role: 'group', 'aria-label': 'Type' });
  const draw = () => {
    sw.replaceChildren(...[['expense', 'Expense'], ['income', 'Income']].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(d.type === k), onclick: () => { if (d.type !== k) { d.type = k; d.category = k === x.type ? x.category : ''; draw(); } } }, t)));
    tiles(cats, d.type, d.category, n => { d.category = n; });
  };
  draw();
  open('Edit', form(() => {
    const a = M.readAmount(amount.value);
    if (!(a > 0) || a > 9999999) return 'That amount doesn’t look right.';
    if (!d.category) return 'Pick a button.';
    if (!date.value || date.value > M.today()) return 'Pick a date up to today.';
    S.save(Object.assign({}, x, { type: d.type, category: d.category, amount: a, date: date.value, note: note.value.trim() }));
    toast('Changed');
  }, 'Save changes', sw, field('Amount', amount), cats, field('Date', date), field('Note', note)));
}

function sortIt(x) {
  const cats = el('div', { class: 'cats' }), note = input('', { maxlength: 300, placeholder: 'For example, haircut' });
  tiles(cats, 'expense', '', n => {
    if (n === 'Other') { note.focus(); return; }
    shut(); S.save(Object.assign({}, x, { category: n })); toast(`Moved to ${n}`, () => S.save(x));
  });
  open(`What was the ${$$(x.amount)} for?`, el('p', { class: 'soft tight' }, say(x.date, { weekday: 'long', day: 'numeric', month: 'long' })), cats, form(() => {
    if (!note.value.trim()) return 'Pick a button, or write what it was.';
    S.save(Object.assign({}, x, { note: note.value.trim() })); toast('Sorted');
  }, 'Keep as Other with this note', field('Or keep it as Other and say what it was', note)));
}

/* ---------- settings ---------- */

function drawSettings() {
  const row = (name, side, fn, cls) => el('button', { class: 'set', type: 'button', onclick: fn }, el('span', { class: cls }, name), el('span', {}, side));
  const now = M.today(), years = yearsWithData();
  $('settings-list').replaceChildren(
    el('div', { class: 'card list' },
      row(state.settings.opening === undefined ? 'Set my total' : 'Fix my total', $$(savingsAt(now, true)), fixTotal),
      row('Fun jar top-up', `${$$(jarNow().amount)} from each ${jarNow().pay} pay`, jarSetting),
      row('Savings goal', `${$$(S.setting('goal'))} a month`, goalSetting),
      row('Buttons', 'Add, rename, hide', () => buttonsSetting('expense'))),
    el('div', { class: 'card list' },
      ...years.map(y => row(String(y), 'Charts and spreadsheet', () => { location.hash = 'year-' + y; }))),
    el('div', { class: 'card list' },
      row('Save a backup', 'Everything, in one file', backup),
      row('Load a file', 'Old entries or a backup', loadFile),
      row('Connect another device', 'Show the code', showCode),
      row('Disconnect this device', '', leave, 'danger')),
    el('p', { class: 'small' }, S.info.bad ? S.info.text : S.waiting() ? 'Saving to your sheet…' : state.lastSync ? 'Matched with your sheet ' + new Date(state.lastSync).toLocaleString('en-AU', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : ''));
}
const yearsWithData = () => [...new Set(state.entries.map(x => x.date.slice(0, 4)).concat(M.today().slice(0, 4)))].map(Number).sort((a, b) => b - a);

function fixTotal() {
  const now = M.today(), has = savingsAt(now, true), first = state.settings.opening === undefined, i = input('', { inputmode: 'decimal', placeholder: '0' });
  open(first ? 'Set my total' : 'Fix my total', el('p', { class: 'soft tight' }, first ? 'Add up all your bank accounts and put the total here. Leave out anything you have invested.' : `The app thinks you have ${$$(has)} altogether, with the fun jar included. If your bank accounts add up to something else, put the real total here.`),
    form(() => {
      const v = M.readAmount(i.value);
      if (!(v >= 0) || v > 9999999) return 'Type your real total.';
      const diff = M.cents(v - has);
      if (first) S.setSettings({ opening: diff });
      else if (!diff) toast('It already matches');
      else { S.save(S.newEntry('adjustment', 'Correction', diff, now, 'Matched to my bank accounts')); toast(`Total corrected by ${$$(diff, true)}`); }
    }, 'Save', field('Real total in your accounts', i)));
}
function jarSetting() {
  const plan = jarPlan(), now = M.today(), was = jarNow(), i = input(String(was.amount), { inputmode: 'decimal' });
  let from = was.pay;
  const cats = el('div', { class: 'cats', role: 'group', 'aria-label': 'Which pay it comes from' });
  tiles(cats, 'income', from, n => { from = n; });
  open('Fun jar top-up', el('p', { class: 'soft tight' }, 'This goes in the jar each time you log this pay. Nothing goes in until you do.'), form(() => {
    const v = M.readAmount(i.value);
    if (!(v >= 0) || v > 100000) return 'Type an amount, or 0 to stop.';
    if (v === was.amount && from === was.pay) return '';
    // A pay already logged today keeps the old setting, so what you have logged never changes.
    const start = state.entries.some(x => x.date === now && x.type === 'income' && (x.category === was.pay || x.category === from)) ? M.addDays(now, 1) : now;
    S.setSettings({ jarPay: Object.assign({}, plan, { per: plan.per.map(p => Object.assign({ pay: firstPay() }, p)).filter(p => p.from < start).concat({ from: start, amount: v, pay: from }) }) });
    toast('Fun jar changed');
  }, 'Save', field('From each pay', i), el('p', { class: 'soft tight' }, 'Which pay does it come from?'), cats));
}
function goalSetting() {
  const i = input(String(S.setting('goal')), { inputmode: 'decimal' });
  open('Savings goal', el('p', { class: 'soft tight' }, 'This is the dotted line on the Spending vs saving chart.'), form(() => {
    const v = M.readAmount(i.value);
    if (!(v >= 0) || v > 9999999) return 'Type an amount.';
    S.setSettings({ goal: v });
  }, 'Save', field('Every month', i)));
}

function buttonsSetting(type) {
  const sw = el('div', { class: 'switch', role: 'group', 'aria-label': 'Type' }, ...[['expense', 'Expenses'], ['income', 'Income']].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(k === type), onclick: () => buttonsSetting(k) }, t)));
  open('Buttons', sw, el('div', {}, ...buttons(type).map(b => el('button', { class: 'set', type: 'button', onclick: () => oneButton(type, b) }, el('span', { class: 'name' }, icon(b.icon, b.color), b.name), el('span', {}, b.hidden ? 'Hidden' : b.jar ? 'Uses the fun jar' : '')))),
    el('button', { class: 'quiet', type: 'button', onclick: () => oneButton(type, null) }, 'Add a button'));
}
function saveButtons(type, list) { S.setSettings({ buttons: Object.assign({}, S.setting('buttons'), { [type]: list }) }); }
function oneButton(type, b) {
  const list = buttons(type), other = b && b.name === 'Other', name = input(b ? b.name : '', { maxlength: 24 });
  let pic = b ? b.icon : 'tag';
  const color = b ? b.color : COLORS[list.length % COLORS.length];
  const pics = el('div', { class: 'icons', role: 'group', 'aria-label': 'Picture' }, ...[...new Set([pic, ...PICKS])].slice(0, 16).map(p => el('button', { type: 'button', 'aria-label': p, 'aria-pressed': String(p === pic), onclick: e => { pic = p; for (const o of pics.children) o.setAttribute('aria-pressed', String(o === e.currentTarget)); } }, icon(p, color))));
  if (other) { open('Other', el('p', { class: 'soft tight' }, 'This one always stays, so there is somewhere to put things you’ll sort later.')); return; }
  open(b ? b.name : 'Add a button', form(() => {
    const n = name.value.trim();
    if (!n) return 'Give it a name.';
    if (list.some(o => o !== b && o.name.toLowerCase() === n.toLowerCase())) return 'You already have a button with that name.';
    saveButtons(type, b ? list.map(o => o === b ? Object.assign({}, b, { name: n, icon: pic }) : o) : list.slice(0, -1).concat({ name: n, icon: pic, color }, list.slice(-1)));
    if (b && n !== b.name) { const old = state.entries.filter(x => x.type === type && x.category === b.name).map(x => Object.assign({}, x, { category: n })); if (old.length) S.save(...old); const jp = state.settings.jarPay; if (type === 'income' && jp) S.setSettings({ jarPay: Object.assign({}, jp, { per: jp.per.map(p => p.pay === b.name ? Object.assign({}, p, { pay: n }) : p) }) }); }
    if (!b) toast(`Added ${n}`);
  }, b ? 'Save' : 'Add', field('Name', name), pics),
  b && el('button', { class: 'quiet', type: 'button', onclick: () => { saveButtons(type, list.map(o => o === b ? Object.assign({}, b, { hidden: !b.hidden }) : o)); buttonsSetting(type); } }, b.hidden ? 'Show this button' : 'Hide this button'));
}

function download(name, text, type) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function backup() {
  const settings = {};
  for (const k of ['opening', 'goal', 'jar', 'jarPay', 'buttons']) if (state.settings[k] !== undefined) settings[k] = state.settings[k];
  download(`Money Tracker backup ${M.today()}.json`, JSON.stringify({ app: 'money-tracker', version: 1, saved: new Date().toISOString(), settings, entries: state.entries }, null, 1), 'application/json');
  toast('Backup saved to your downloads');
}
function loadFile() {
  const pick = el('input', { type: 'file', accept: '.json,application/json' });
  pick.onchange = async () => {
    let r;
    try { r = S.readFile(await pick.files[0].text()); } catch (e) { open('Load a file', el('p', {}, 'That isn’t a Money Tracker file, so nothing was changed.')); return; }
    const sum = t => $$(r.fresh.filter(x => x.type === t).reduce((s, x) => s + x.amount, 0));
    if (!r.fresh.length && !Object.keys(r.settings).length) { open('Load a file', el('p', {}, 'Everything in that file is already here.')); return; }
    open('Load a file', el('div', {}, ...[['New entries', r.fresh.length], ['Income', sum('income')], ['Expenses', sum('expense')], r.already ? ['Already here', r.already] : null].filter(Boolean).map(([a, b]) => el('div', { class: 'set' }, el('span', {}, a), el('span', {}, String(b))))),
      form(() => { if (Object.keys(r.settings).length) S.setSettings(r.settings); if (r.fresh.length) S.save(...r.fresh); toast(`Added ${r.fresh.length} entries`); location.hash = ''; }, 'Add them'));
  };
  pick.click();
}
function showCode() {
  const q = window.qrcode(0, 'L');
  q.addData(location.origin + location.pathname + '#connect=' + S.deploymentId(state.link) + '.' + state.key); q.make();
  open('Connect another device', el('p', { class: 'soft tight' }, 'Scan this with the other device’s camera. It holds your secret key, so don’t screenshot it or share it.'), el('img', { class: 'qr', alt: 'Code to scan', src: q.createDataURL(6, 12) }));
}
function leave() {
  const n = S.waiting();
  open('Disconnect this device?', el('p', {}, n ? `${n} changes have not reached your sheet yet and would be lost. Connect to the internet first.` : 'Your sheet keeps everything. This only removes the app’s copy from this device, and you’ll need the link and key to connect again.'),
    form(() => { S.disconnect(); location.hash = ''; }, n ? 'Disconnect and lose them' : 'Disconnect'));
}

/* ---------- a whole year ---------- */

let yearLine;
function drawYear(year) {
  const r = M.between(state.entries, year + '-01-01', year + '-12-31'), end = year + '-12-31' < M.today() ? year + '-12-31' : M.today();
  const line = el('div', { class: 'chart' }), bars = el('div', { class: 'chart' }), list = el('div'), lineRead = el('p', { class: 'small' });
  const fact = (n, v, c) => el('div', {}, el('p', { class: 'small' }, n), el('p', { class: c }, $$(v)));
  $('year-name').textContent = year;
  $('year-body').replaceChildren(
    el('section', { class: 'card facts' }, fact('Income', r.income), fact('Expenses', r.expenses), fact('Saved', r.saved, r.saved < 0 ? 'down' : 'up')),
    el('section', { class: 'card' }, el('div', { class: 'between' }, el('p', { class: 'soft tight' }, 'Total savings with the fun jar'), lineRead), el('p', { class: 'total' }, $$(savingsAt(end, true))), line),
    el('section', { class: 'card' }, el('div', { class: 'between base' }, el('h2', {}, 'Expenses'), el('p', { class: 'sum' }, $$(r.expenses))), list),
    el('section', { class: 'card' }, el('div', { class: 'between' }, el('h2', {}, 'Spending vs saving'), el('p', { class: 'key' }, el('span', { class: 'k-spent' }, 'Spent'), el('span', { class: 'k-saved' }, 'Saved'))), bars),
    el('button', { class: 'main', type: 'button', onclick: () => spreadsheet(year) }, `Save ${year} as a spreadsheet`));
  expenseList(list, r.list, 'Nothing spent.');
  const pts = linePoints(year, true);
  if (yearLine !== undefined && pts[yearLine]) lineRead.textContent = pts[yearLine].label + ': ' + $$(pts[yearLine].value);
  Chart.lineChart(line, pts, `Total savings in ${year}`, i => { yearLine = yearLine === i ? undefined : i; drawYear(year); }, yearLine);
  drawBars(bars, year);
}
function spreadsheet(year) {
  const safe = s => '"' + String(s).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"';
  const rows = state.entries.filter(x => x.date.startsWith(year + '-')).sort((a, b) => a.date < b.date ? -1 : 1);
  const names = { expense: 'Expense', income: 'Income', adjustment: 'Correction' };
  download(`Money Tracker ${year}.csv`, '\uFEFF' + ['Date,Type,Category,Amount,Note,Seen in bank', ...rows.map(x => [x.date, names[x.type], safe(label(x)), x.amount.toFixed(2), safe(x.note), x.seen ? 'Yes' : 'No'].join(','))].join('\r\n'), 'text/csv');
  toast('Saved to your downloads');
}

/* ---------- moving around ---------- */

let screen = '', homeScroll = 0;
function draw() {
  const on = S.connected(), hash = location.hash.slice(1), year = (hash.match(/^year-(\d{4})$/) || [])[1];
  const next = !on ? 'connect' : year ? 'year' : hash === 'logs' || hash === 'settings' ? hash : 'home';
  if (screen !== next) {
    if (screen === 'home') homeScroll = scrollY;
    for (const id of ['connect', 'home', 'logs', 'settings', 'year']) $(id).hidden = id !== next;
    if (next === 'logs') { view.months = 3; }
    if (next === 'year') { yearLine = undefined; }
    if (next === 'home') drawAdd();
    screen = next;
    scrollTo(0, next === 'home' ? homeScroll : 0);
  }
  if (next === 'home') drawHome();
  if (next === 'logs') drawLogs();
  if (next === 'settings') drawSettings();
  if (next === 'year') drawYear(Number(year));
}
let shownButtons = '';
S.onChange(what => {
  if (what === 'status') { if (screen === 'home') drawStatus(); return; }
  const was = screen;
  draw();
  if (screen === 'connect' && was !== 'connect' && S.info.bad) $('connect-error').textContent = S.info.text + '. Connect again to carry on. Nothing you saved is lost.';
  const now = JSON.stringify(S.setting('buttons'));
  if (now !== shownButtons) { shownButtons = now; if (screen === 'home') drawAdd(); }
});
addEventListener('hashchange', () => { if ($('sheet').open) shut(); draw(); });
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; draw(); } });

/* ---------- connecting ---------- */

async function connect(who) {
  const err = $('connect-error'), btn = $('connect-form').querySelector('.main');
  err.textContent = ''; btn.disabled = true; btn.textContent = 'Connecting…';
  try { await S.connect(who); $('link').value = $('key').value = ''; } catch (e) {
    err.textContent = e.code === 'wrong_key' ? 'That key is not right. Copy it again from the script.' : 'Could not reach your sheet. Check the link, and that access is set to “Anyone”.';
  }
  btn.disabled = false; btn.textContent = 'Connect';
}
$('connect-form').addEventListener('submit', e => {
  e.preventDefault();
  const link = $('link').value.trim(), key = $('key').value.trim();
  if (!S.deploymentId(link)) { $('connect-error').textContent = 'That link should start with https://script.google.com and end with /exec.'; return; }
  if (!key) { $('connect-error').textContent = 'Paste your secret key too.'; return; }
  connect({ link, key });
});

/* ---------- start ---------- */

$('to-settings').append(icon('sliders', undefined, 24, 1.6));
$('to-logs').append(icon('next', '#8468F5', 20, 2));
for (const a of document.querySelectorAll('.back')) a.append(icon('prev', undefined, 24, 2));
$('date').value = $('date').max = M.today(); dateLabel();
shownButtons = JSON.stringify(S.setting('buttons'));

// A scanned code opens the app with the link and key after the #. That part never leaves the device.
const scan = location.hash.match(/^#connect=([A-Za-z0-9_-]+)\.([A-Za-z0-9]+)$/);
if (scan) history.replaceState(null, '', location.pathname);
draw();
if (scan) connect({ link: 'https://script.google.com/macros/s/' + scan[1] + '/exec', key: scan[2] }); else S.sync();

let day = M.today();
addEventListener('online', () => S.sync());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (day !== M.today()) { day = M.today(); $('date').max = $('date').value = day; dateLabel(); draw(); }
  S.sync();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
