// The maths. Nothing here touches the screen, so it is easy to read and test.

const pad = n => String(n).padStart(2, '0');
export const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
/** The Monday that starts the week a day is in. */
export const monday = s => addDays(s, -((toDate(s).getDay() + 6) % 7));
export const monthEnd = ym => { const [y, m] = ym.split('-').map(Number); return iso(new Date(y, m, 0, 12)); };
export const cents = n => Math.round(n * 100) / 100;

export function signed(x) { return x.type === 'expense' ? -x.amount : x.amount; }

/** All your money up to the end of a day: what you started with, plus everything in, minus everything out. */
export function totalOn(entries, opening, day) {
  let sum = opening || 0;
  for (const x of entries) if (x.date <= day) sum += signed(x);
  return cents(sum);
}

function mondaysBetween(from, to) {
  let first = monday(from);
  if (first < from) first = addDays(first, 7);
  return first > to ? 0 : Math.floor(Math.round((toDate(to) - toDate(first)) / 86400000) / 7) + 1;
}

/**
 * The fun jar. Every Monday a top-up goes in, and "Fun" expenses come out.
 * If you overspend, the balance goes below zero, so the next top-up pays savings back first.
 * plan is a list like [{ from: '2026-12-21', amount: 25 }], so changing the amount never rewrites the past.
 */
export function jarOn(entries, plan, day, funNames) {
  if (!plan.length || day < plan[0].from) return { inJar: 0, owed: 0 };
  let sum = 0;
  plan.forEach((p, i) => {
    const next = plan[i + 1];
    const end = next && addDays(next.from, -1) < day ? addDays(next.from, -1) : day;
    if (p.from <= end) sum += p.amount * mondaysBetween(p.from, end);
  });
  for (const x of entries) {
    if (x.type === 'expense' && funNames.has(x.category) && x.date >= plan[0].from && x.date <= day) sum -= x.amount;
  }
  sum = cents(sum);
  return { inJar: Math.max(0, sum), owed: Math.max(0, -sum) };
}

/** Income, expenses and saved between two days, plus each expense from biggest to smallest. */
export function between(entries, from, to) {
  let income = 0, expenses = 0;
  const by = new Map();
  for (const x of entries) {
    if (x.date < from || x.date > to) continue;
    if (x.type === 'income') income += x.amount;
    if (x.type === 'expense') { expenses += x.amount; by.set(x.category, (by.get(x.category) || 0) + x.amount); }
  }
  return {
    income: cents(income), expenses: cents(expenses), saved: cents(income - expenses),
    list: [...by].map(([name, amount]) => ({ name, amount: cents(amount) })).sort((a, b) => b.amount - a.amount)
  };
}

/** The months to show for a year. A year starts at its first entry and always has room for at least six months. */
export function monthsOf(entries, year, now) {
  const inYear = entries.filter(x => x.date.startsWith(year + '-')).map(x => Number(x.date.slice(5, 7)));
  const current = Number(now.slice(0, 4)) === year ? Number(now.slice(5, 7)) : 0;
  const earlier = entries.some(x => x.date < year + '-01-01');
  let first = earlier ? 1 : inYear.length ? Math.min(...inYear) : current || 1;
  const last = Math.max(current || (inYear.length ? Math.max(...inYear) : 12), first);
  const end = Math.min(12, Math.max(last, first + 5));
  first = Math.max(1, Math.min(first, end - 5));
  const out = [];
  for (let m = first; m <= end; m++) out.push({ ym: year + '-' + pad(m), future: m > last });
  return out;
}

export function dollars(n, plus) {
  const a = Math.abs(cents(n));
  const s = '$' + a.toLocaleString('en-AU', { minimumFractionDigits: a % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return (n < 0 ? '−' : plus ? '+' : '') + s;
}

export function readAmount(text) {
  const t = String(text).replace(/[$,\s]/g, '');
  return /^\d*\.?\d*$/.test(t) && t !== '' && t !== '.' ? cents(Number(t)) : NaN;
}
