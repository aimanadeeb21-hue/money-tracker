// The charts, drawn at the real width of the card so text stays the same size on a phone and a PC.
import { svg } from './icons.js';
import { dollars } from './money.js';

const INK = '#F5F4FA', SOFT = '#A5A3B3', LINE = '#24242C', CARD = '#131318';
export const INCOME = '#4F8DF5', SPENT = '#FF6B6B', SAVED = '#4FC3F7', TREND = '#7E9BFF';

function ticks(min, max, want) {
  const span = max - min || 1, raw = span / want, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= raw);
  const out = [];
  for (let v = Math.floor(min / step) * step; v < max + step * 0.999; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
function short(n) {
  const a = Math.abs(n), s = a >= 1000 ? '$' + +(a / 1000).toFixed(2) + 'k' : '$' + +a.toFixed(2);
  return (n < 0 ? '−' : '') + s;
}
const text = (x, y, s, more) => svg('text', Object.assign({ x, y, fill: SOFT, 'font-size': 12 }, more), s);

function hits(g, xs, top, height, w, labels, pick) {
  xs.forEach((x, i) => {
    if (x === null) return;
    const r = svg('rect', { x: x - w / 2, y: top, width: w, height, fill: 'transparent', tabindex: 0, role: 'button', 'aria-label': labels[i], class: 'hit' });
    r.addEventListener('click', () => pick(i));
    r.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } });
    g.append(r);
  });
}

/** points: [{ label, value }], value is null for months that have not happened yet. */
export function lineChart(host, points, label, pick, chosen) {
  const W = Math.max(240, host.clientWidth), H = W > 480 ? 220 : 172, bottom = H - 30, left = 46;
  const real = points.filter(p => p.value !== null).map(p => p.value);
  let lo = Math.min(...real), hi = Math.max(...real);
  // Keeps a small change from looking like a huge one.
  const room = Math.max(10, Math.abs(hi) * 0.02) - (hi - lo);
  if (room > 0) { lo -= room / 2; hi += room / 2; }
  const t = ticks(lo, hi, 2), a = t[0], b = t[t.length - 1];
  const y = v => bottom - 6 - (v - a) / (b - a) * (bottom - 24);
  const x = i => points.length === 1 ? (left + W) / 2 : left + 12 + i * (W - left - 28) / (points.length - 1);
  const s = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': label });
  for (const v of t) s.append(svg('path', { d: `M${left} ${y(v)}H${W}`, stroke: LINE }), text(0, y(v) + 4, short(v)));
  const at = points.map((p, i) => p.value === null ? null : [x(i), y(p.value)]).filter(Boolean);
  const d = at.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  if (at.length > 1) {
    s.append(svg('path', { d: `${d}V${y(a)}H${at[0][0].toFixed(1)}Z`, fill: TREND, opacity: 0.14 }));
    s.append(svg('path', { d, fill: 'none', stroke: TREND, 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  }
  const last = at.length - 1;
  at.forEach((p, i) => s.append(svg('circle', { cx: p[0], cy: p[1], r: i === last ? 6 : i === chosen ? 5 : 3, fill: i === chosen && i !== last ? INK : TREND })));
  const skip = points.length > 8 && W < 480 ? 2 : 1;
  points.forEach((p, i) => { if ((points.length - 1 - i) % skip === 0) s.append(text(x(i), H - 8, p.label, { 'text-anchor': 'middle', fill: i === chosen ? INK : SOFT })); });
  hits(s, points.map((p, i) => p.value === null ? null : x(i)), 0, H, (W - left) / points.length, points.map(p => p.value === null ? '' : p.label + ', ' + dollars(p.value)), pick);
  host.replaceChildren(s);
}

/** months: [{ label, spent, saved, future }] */
export function barsChart(host, months, goal, label, pick, chosen) {
  const W = Math.max(240, host.clientWidth), H = W > 480 ? 230 : 184, bottom = H - 28, left = 38;
  const vals = months.flatMap(m => [m.spent, m.saved]);
  const t = ticks(Math.min(0, ...vals), Math.max(goal * 1.15, 100, ...vals), 2), a = t[0], b = t[t.length - 1];
  const y = v => bottom - (v - a) / (b - a) * (bottom - 12);
  const s = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': label });
  for (const v of t) {
    s.append(svg('path', { d: `M${left} ${y(v)}H${W}`, stroke: LINE }));
    if (!goal || Math.abs(y(v) - y(goal)) > 14) s.append(text(0, y(v) + 4, short(v)));
  }
  const step = (W - left) / months.length, bw = Math.min(26, Math.max(6, step * 0.3)), gap = Math.max(2, bw * 0.18);
  const mid = i => left + step * (i + 0.5);
  const bar = (x, v, c, o) => { const h = Math.abs(y(v) - y(0)); return v ? svg('rect', { x, y: v > 0 ? y(v) : y(0), width: bw, height: Math.max(h, 2), rx: Math.min(3, bw / 3), fill: c, opacity: o }) : null; };
  months.forEach((m, i) => {
    const o = chosen === undefined || chosen === i ? 1 : 0.45;
    for (const r of [bar(mid(i) - bw - gap / 2, m.spent, SPENT, o), bar(mid(i) + gap / 2, m.saved, SAVED, o)]) if (r) s.append(r);
    s.append(text(mid(i), H - 8, m.label, { 'text-anchor': 'middle', fill: chosen === i ? INK : SOFT }));
  });
  if (goal) {
    s.append(svg('path', { d: `M${left} ${y(goal)}H${W}`, stroke: INK, 'stroke-width': 1.2, 'stroke-dasharray': '5 4' }), text(0, y(goal) + 4, 'Goal', { fill: INK }));
  }
  hits(s, months.map((m, i) => m.future ? null : mid(i)), 0, H, step, months.map(m => `${m.label}, spent ${dollars(m.spent)}, saved ${dollars(m.saved)}`), pick);
  host.replaceChildren(s);
}

/** This week: one line for income, one for expenses. */
export function twoLines(host, income, spent) {
  const W = Math.max(100, host.clientWidth), max = Math.max(income, spent, 1), row = (yy, v, c) => [svg('rect', { x: 0, y: yy, width: W, height: 10, rx: 5, fill: LINE }), v > 0 ? svg('rect', { x: 0, y: yy, width: Math.max(10, v / max * W), height: 10, rx: 5, fill: c }) : null].filter(Boolean);
  host.replaceChildren(svg('svg', { width: W, height: 112, viewBox: `0 0 ${W} 112`, role: 'img', 'aria-label': `Income ${dollars(income)}, expenses ${dollars(spent)}` }, ...row(34, income, INCOME), ...row(66, spent, SPENT)));
}

/** This month: one bar for income, one for expenses. */
export function twoBars(host, income, spent) {
  const W = Math.max(100, host.clientWidth), max = Math.max(income, spent, 1), bw = Math.min(56, W * 0.26), a = W * 0.26, b = W * 0.74;
  const bar = (x, v, c) => v > 0 ? svg('rect', { x: x - bw / 2, y: 88 - Math.max(3, v / max * 84), width: bw, height: Math.max(3, v / max * 84), rx: 5, fill: c }) : null;
  host.replaceChildren(svg('svg', { width: W, height: 112, viewBox: `0 0 ${W} 112`, role: 'img', 'aria-label': `Income ${dollars(income)}, expenses ${dollars(spent)}` },
    ...[bar(a, income, INCOME), bar(b, spent, SPENT)].filter(Boolean), svg('path', { d: `M0 88.5H${W}`, stroke: LINE }), text(a, 107, 'Income', { 'text-anchor': 'middle' }), text(b, 107, 'Expenses', { 'text-anchor': 'middle' })));
}

/** The jar fills up as money builds up in it. */
export function jar(host, share) {
  const pink = '#EE6BA4', top = 70.5 - Math.max(0, Math.min(1, share)) * 46;
  const s = svg('svg', { width: 64, height: 76, viewBox: '0 0 68 80', 'aria-hidden': 'true' }, svg('rect', { x: 16, y: 3, width: 36, height: 9, rx: 3, fill: pink }));
  if (share > 0) {
    const clip = svg('clipPath', { id: 'jar-inside' }, svg('rect', { x: 10, y: 21, width: 48, height: 50, rx: 9.5 }));
    s.append(clip, svg('path', { d: `M8 ${top}Q21 ${top - 6} 34 ${top}T60 ${top}V74H8Z`, fill: pink, 'clip-path': 'url(#jar-inside)' }));
  }
  s.append(svg('rect', { x: 5, y: 16, width: 58, height: 60, rx: 14, fill: 'none', stroke: pink, 'stroke-width': 2.5 }));
  host.replaceChildren(s);
}
