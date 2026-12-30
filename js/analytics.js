// Statistics. Everything here is derived from stored day records; nothing is estimated.
import { addDays, diffDays, weekStart, monthStart, yearStart, addMonths, label } from './time.js';
import { dayOf, finals, SECTIONS, CATS, hotHand, catName } from './logic.js';

/** Finished days in a range, plus today's live day when asked for. */
export function daysIn(S, from, to, today, live = true) {
  const l = finals(S).filter((d) => d.id >= from && d.id <= to);
  if (live && today >= from && today <= to && dayOf(S, today).status === 'open') l.push({ ...dayOf(S, today), id: today });
  return l;
}
const sum = (l, f) => l.reduce((n, x) => n + f(x), 0);
export const bucketKey = { day: (d) => d, week: weekStart, month: monthStart, year: yearStart };
export const bucketName = (k, unit) => ({ day: label(k), week: 'Week of ' + label(k), month: label(k, { month: 'short', year: 'numeric' }), year: k.slice(0, 4) })[unit];

export function group(days, unit) {
  const m = new Map();
  for (const d of days) { const k = bucketKey[unit](d.id); let b = m.get(k); if (!b) m.set(k, b = { id: k, days: 0, finished: 0, done: 0, total: 0, wins: 0, open: false }); b.days++; b.done += d.done; b.total += d.total; if (d.status === 'open') b.open = true; else { b.finished++; if (d.win) b.wins++; } }
  return [...m.values()].map((b) => ({ ...b, missed: b.total - b.done, rate: b.total ? b.done / b.total * 100 : 0 }));
}

/** Task totals include today so far. Wins, losses, averages and records use finished days only. */
export function stats(S, days) {
  const fin = days.filter((d) => d.status === 'final'), withTasks = fin.filter((d) => d.total), done = sum(days, (d) => d.done), total = sum(days, (d) => d.total), wins = fin.filter((d) => d.win).length;
  const top = (unit) => group(fin, unit).filter((b) => b.done).sort((a, b) => b.done - a.done || b.rate - a.rate)[0] || null;
  const cats = CATS.map(([id]) => { const t = sum(days, (d) => d.cats[id]?.total || 0), n = sum(days, (d) => d.cats[id]?.done || 0); return { id, name: catName(S, id), done: n, total: t, rate: t ? n / t * 100 : null }; });
  const ranked = cats.filter((c) => c.total >= 3).sort((a, b) => b.rate - a.rate || b.done - a.done), distinct = ranked.length > 1 && ranked[0].rate !== ranked.at(-1).rate;
  const secs = SECTIONS.map((id) => ({ id, done: sum(days, (d) => d.sections[id].done), total: sum(days, (d) => d.sections[id].total) })).map((s) => ({ ...s, rate: s.total ? s.done / s.total * 100 : null }));
  return { done, missed: total - done, total, wins, losses: fin.length - wins, finished: fin.length, winRate: fin.length ? wins / fin.length * 100 : null, avgRate: withTasks.length ? sum(withTasks, (d) => d.done / d.total * 100) / withTasks.length : null, avgDone: fin.length ? sum(fin, (d) => d.done) / fin.length : null, bestDay: top('day'), bestWeek: top('week'), bestMonth: top('month'), cats, most: distinct ? ranked[0] : null, least: distinct ? ranked.at(-1) : null, sections: secs, topSection: done ? secs.slice().sort((a, b) => b.done - a.done)[0] : null };
}

/** Same number of finished days on both sides, so a half-finished week never competes with a full one. */
export function compare(S, unit, today) {
  const startOf = bucketKey[unit], a0 = startOf(today), b0 = unit === 'week' ? addDays(a0, -7) : unit === 'month' ? addMonths(a0, -1) : addMonths(a0, -12);
  const n = diffDays(today, a0), bEnd = addDays(b0, n - 1), cap = addDays(a0, -1), a = daysIn(S, a0, addDays(today, -1), today, false), b = daysIn(S, b0, bEnd < cap ? bEnd : cap, today, false);
  const word = { week: 'last week', month: 'last month', year: 'last year' }[unit];
  return { unit, word, n, a: stats(S, a), b: stats(S, b), ok: a.length > 0 && b.length > 0, aDays: a.length, bDays: b.length };
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** Plain-language comparisons, each one computed from the records above. */
export function messages(S, today) {
  const out = [], hh = hotHand(S, today), live = dayOf(S, today);
  if (hh.provisional && hh.shown > hh.longestFinal && hh.longestFinal) out.push(['up', `Hold today's win and ${hh.shown} days becomes your longest streak ever.`]);
  else if (hh.shown && hh.longestFinal > hh.shown) out.push(['go', `You are ${plural(hh.longestFinal - hh.shown + 1, 'day')} away from beating your longest streak of ${hh.longestFinal}.`]);
  else if (hh.current && hh.current === hh.longestFinal && hh.wins > 1) out.push(['up', `You are on your longest streak: ${plural(hh.current, 'day')}. Win today to push it further.`]);
  for (const unit of ['week', 'month', 'year']) {
    const c = compare(S, unit, today); if (!c.ok) continue; const d = c.a.done - c.b.done, same = `after ${plural(c.aDays, 'finished day')}`;
    out.push(d > 0 ? ['up', `You completed ${d} more ${d === 1 ? 'task' : 'tasks'} than ${c.word}, ${same}.`] : d < 0 ? ['down', `You completed ${-d} fewer ${d === -1 ? 'task' : 'tasks'} than ${c.word}, ${same}.`] : ['go', `You are level with ${c.word} on tasks completed, ${same}.`]);
    if (unit !== 'year') for (const x of c.a.cats) { const y = c.b.cats.find((k) => k.id === x.id); if (x.total < 3 || y.total < 3) continue; const p = Math.round(x.rate - y.rate); if (Math.abs(p) >= 10) out.push([p > 0 ? 'up' : 'down', `Your ${x.name.toLowerCase()} discipline ${p > 0 ? 'improved' : 'slipped'} by ${Math.abs(p)} percentage points against ${c.word}.`]); }
    if (unit === 'month') { const b0 = addMonths(monthStart(today), -1), full = stats(S, daysIn(S, b0, addDays(monthStart(today), -1), today, false)); if (full.wins && c.a.wins > full.wins) out.push(['up', `You have already passed last month's total of ${plural(full.wins, 'win')}.`]); }
  }
  const all = stats(S, finals(S)); if (all.avgRate != null && live.total) { const p = Math.round(live.pct - all.avgRate); out.push(p >= 0 ? ['up', `Today is ${p ? p + ' points above' : 'level with'} your average completion of ${Math.round(all.avgRate)}%.`] : ['go', `Today is at ${Math.round(live.pct)}%. Your average finished day reaches ${Math.round(all.avgRate)}%.`]); }
  return out;
}

const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (rows) => '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
export const dailyCSV = (S, today) => csv([['Date', 'Status', 'Result', 'Completed', 'Unfinished', 'Scheduled', 'Completion %', 'Win progress (of 9)', ...SECTIONS.flatMap((s) => [s + ' completed', s + ' scheduled'])], ...daysIn(S, '0000', '9999', today).map((d) => [d.id, d.status === 'final' ? 'Final' : 'In progress', d.status === 'final' ? (d.win ? 'Win' : 'Loss') : '', d.done, d.total - d.done, d.total, Math.round(d.pct), d.points, ...SECTIONS.flatMap((s) => [d.sections[s].done, d.sections[s].total])])]);
export const tasksCSV = (S, today) => csv([['Date', 'Task', 'Category', 'Section', 'Completed', 'Completed at (UTC)'], ...S.all('occurrences').filter((o) => !o.skipped && o.date <= today).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order)).map((o) => [o.date, o.name, catName(S, o.category), o.section, o.done ? 'Yes' : 'No', o.doneAt ? new Date(o.doneAt).toISOString() : ''])]);
