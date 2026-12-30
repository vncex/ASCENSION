// SVG charts drawn from analytics rows.
import { addDays, weekStart, label, diffDays } from './time.js';
import { bucketName } from './analytics.js';
import { esc } from './ui.js';

const nice = (m) => { const s = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((x) => m / x <= 4) || Math.ceil(m / 4); return { step: s, max: Math.max(s, Math.ceil(m / s) * s) }; };

/** Completed vs unfinished. Solid blue and dashed pink, so the lines differ without color. */
export function lineChart(rows, { unit, width, zoom, show, sel, avg }) {
  const val = (r, k) => (avg ? r[k] / r.days : r[k]), H = 210, L = 34, B = 26, T = 12, R = 16, keys = ['done', 'missed'].filter((k) => show[k]);
  const { step, max } = nice(Math.max(1, ...rows.flatMap((r) => keys.map((k) => val(r, k))))), W = Math.max(width, Math.round(rows.length * ({ day: 9, week: 22, month: 34, year: 60 }[unit]) * zoom) + L + R);
  const x = (i) => L + (rows.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (rows.length - 1)), y = (v) => T + (H - T - B) * (1 - v / max);
  let g = ''; for (let v = 0; v <= max; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(160,185,255,${v ? .13 : .35})"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const every = Math.max(1, Math.ceil(66 / ((W - L - R) / Math.max(1, rows.length - 1)))); let lx = '';
  rows.forEach((r, i) => { if (i % every === 0 && (i === 0 || x(i) < W - 20)) lx += `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 && rows.length > 1 ? 'start' : 'middle'}">${esc(unit === 'week' ? label(r.id) : unit === 'month' ? label(r.id, { month: 'short', year: '2-digit' }) : bucketName(r.id, unit))}</text>`; });
  const line = (k, c, dash) => { if (!show[k]) return ''; const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(val(r, k)).toFixed(1)}`), dots = rows.map((r, i) => (rows.length > 16 && !r.open ? '' : `<circle cx="${x(i)}" cy="${y(val(r, k))}" r="4" fill="${r.open ? '#0B0D17' : c}" stroke="${r.open ? c : '#0B0D17'}" stroke-width="2"/>`)).join(''); return `<polyline points="${pts.join(' ')}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round" ${dash ? 'stroke-dasharray="6 4"' : ''}/>${dots}`; };
  const s = sel != null && rows[sel] ? `<line x1="${x(sel)}" x2="${x(sel)}" y1="${T}" y2="${H - B}" stroke="#fff" stroke-opacity=".6"/>${keys.map((k) => `<circle cx="${x(sel)}" cy="${y(val(rows[sel], k))}" r="6" fill="${k === 'done' ? '#00BFFF' : '#FF2DAA'}" stroke="#fff" stroke-width="2"/>`).join('')}` : '';
  return `<svg width="${W}" height="${H}" data-chart data-l="${L}" data-w="${W - L - R}" data-n="${rows.length}" role="img" aria-label="Line chart of completed and unfinished tasks. The same numbers are in the table below.">${g}${lx}${line('missed', '#FF2DAA', true)}${line('done', '#00BFFF')}${s}</svg>`;
}

/** Calendar heatmap: shade = completion, white dot = win, dashed outline = today. */
export function heatmap(days, today) {
  if (!days.length) return ''; const m = new Map(days.map((d) => [d.id, d])), a = weekStart(days[0].id), weeks = Math.max(18, Math.floor(diffDays(today, a) / 7) + 1), C = 18, G = 3, top = 20; let s = '', prev = '';
  for (let w = 0; w < weeks; w++) { const f = addDays(a, w * 7), mo = label(f, { month: 'short' }); if (mo !== prev && (w === 0 || w < weeks - 1)) { s += `<text x="${30 + w * (C + G)}" y="12">${mo}</text>`; prev = mo; }
    for (let k = 0; k < 7; k++) { const id = addDays(f, k), d = m.get(id), x = 30 + w * (C + G), y = top + k * (C + G); if (!d) { s += `<rect x="${x}" y="${y}" width="${C}" height="${C}" rx="4" fill="rgba(150,170,230,.06)"/>`; continue; }
      const p = d.pct / 100, lab = `${label(id, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}: ${d.done} of ${d.total} completed, ${d.status === 'open' ? 'in progress' : d.win ? 'win' : 'loss'}`;
      s += `<rect x="${x}" y="${y}" width="${C}" height="${C}" rx="4" fill="rgba(0,191,255,${(.1 + .85 * p).toFixed(2)})" ${d.status === 'open' ? 'stroke="#fff" stroke-dasharray="3 2" stroke-width="1.5"' : ''} data-a="day" data-id="${id}" tabindex="0" role="button" aria-label="${esc(lab)}"/>${d.win && d.status === 'final' ? `<circle cx="${x + C / 2}" cy="${y + C / 2}" r="3" fill="#fff" stroke="#0B0D17" pointer-events="none"/>` : ''}`; } }
  return `<svg width="${30 + weeks * (C + G)}" height="${top + 7 * (C + G)}">${['M', '', 'W', '', 'F', '', 'S'].map((t, k) => `<text x="0" y="${top + k * (C + G) + 13}">${t}</text>`).join('')}${s}</svg>`;
}
export const bars = (rows) => rows.map((r) => `<div class="hb"><span>${esc(r.name)}</span><div class="bar"><i style="width:${r.rate ?? 0}%"></i></div><span>${r.rate == null ? 'none yet' : `${Math.round(r.rate)}% · ${r.done}/${r.total}`}</span></div>`).join('');
