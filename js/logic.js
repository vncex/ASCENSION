// Rules of ASCENSION: recurrence, the daily win, midnight finalization, Hot Hand and goals.
// Pure functions over a Store. No DOM, so the test suite runs the same code the app does.
import { addDays, diffDays, dow, daysInMonth, charlotte } from './time.js';
import { uid } from './store.js';

export const SECTIONS = ['morning', 'afternoon', 'night'];
export const NEED = 3; // wins need three completed tasks in every section, always
export const CATS = [['spiritual', 'Spiritual'], ['mental', 'Mental'], ['physical', 'Physical'], ['academic', 'Academic'], ['financial', 'Financial']];
export const LEVELS = [[0, 'Cold'], [1, 'Ignition'], [3, 'Heating Up'], [7, 'Hot'], [14, 'On Fire'], [30, 'Supernova'], [60, 'Cosmic'], [90, 'Elite'], [180, 'Legendary'], [365, 'Ascended']];
export const DEFAULTS = { id: 'main', afternoon: 720, night: 1080, quality: 'auto', motion: 'system', haptics: true, sound: false, notify: false, remind: { morning: 480, afternoon: 780, night: 1200, midnight: 1380 }, remindOn: { morning: true, afternoon: true, night: true, midnight: true, streak: true, goals: true, weekly: true }, defaultCategory: 'spiritual' };

// Starter protocol: the example activities from the ASCENSION brief.
export const STARTER = [
  ['Pray', 'spiritual', 'morning'], ['Read scripture', 'spiritual', 'morning'], ['Stretch', 'physical', 'morning'], ['Perform push-ups', 'physical', 'morning'],
  ['Complete a workout', 'physical', 'afternoon'], ['Study course material', 'academic', 'afternoon'], ['Meet hydration goal', 'physical', 'afternoon'], ['Complete assignments', 'academic', 'afternoon'],
  ['Read a book', 'mental', 'night'], ['Journal', 'mental', 'night'], ['Practice gratitude', 'spiritual', 'night'], ['Track expenses', 'financial', 'night'],
];
export const LIBRARY_EXTRAS = [
  ['Reflect on personal values', 'spiritual', 'night'], ['Meditate', 'mental', 'morning'], ['Reflect on decisions', 'mental', 'night'], ['Practice mindfulness', 'mental', 'afternoon'], ['Maintain healthy eating habits', 'physical', 'afternoon'],
  ['Learn a technical skill', 'academic', 'afternoon'], ['Review flashcards', 'academic', 'afternoon'], ['Read educational material', 'academic', 'night'], ['Review spending', 'financial', 'night'], ['Save money', 'financial', 'afternoon'], ['Study financial concepts', 'financial', 'afternoon'], ['Work toward income goals', 'financial', 'afternoon'],
];

export const prefs = (S) => ({ ...DEFAULTS, ...(S.get('prefs', 'main') || {}) });
export const setPrefs = (S, patch) => S.put('prefs', { ...prefs(S), ...patch });
export const catName = (S, id) => S.get('categories', id)?.name || CATS.find((c) => c[0] === id)?.[1] || id;
export const sectionAt = (S, min) => { const p = prefs(S); return min < p.afternoon ? 'morning' : min < p.night ? 'afternoon' : 'night'; };

/* ---------- recurrence ---------- */
export function matches(r, d) {
  if (!r || d < r.start || (r.end && d > r.end)) return false;
  if (r.pausedFrom && d >= r.pausedFrom && (!r.pausedUntil || d < r.pausedUntil)) return false;
  const a = r.anchor || r.start, w = dow(d);
  const monthly = (n) => { const [y, m] = d.split('-').map(Number), [ay, am, ad] = a.split('-').map(Number), gap = (y - ay) * 12 + m - am; return gap >= 0 && gap % n === 0 && +d.slice(8) === Math.min(ad, daysInMonth(d)); };
  switch (r.type) {
    case 'once': return d === r.start;
    case 'daily': return true;
    case 'weekdays': return w > 0 && w < 6;
    case 'weekends': return w === 0 || w === 6;
    case 'days': return (r.days || []).includes(w);
    case 'weekly': return dow(a) === w;
    case 'monthly': return monthly(1);
    case 'custom': { const n = Math.max(1, r.every || 1), g = diffDays(d, a); return r.unit === 'month' ? monthly(n) : g >= 0 && g % (n * (r.unit === 'week' ? 7 : 1)) === 0; }
    default: return false; // 'none': stays in the library, added by hand
  }
}
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function describeRule(r) {
  if (!r) return 'Add by hand'; const a = r.anchor || r.start, n = r.every || 1;
  const s = { none: 'Add by hand', once: 'One time', daily: 'Every day', weekdays: 'Weekdays', weekends: 'Weekends', days: (r.days || []).slice().sort().map((k) => DAY[k]).join(', ') || 'No days picked', weekly: `Weekly on ${DAY[dow(a)]}`, monthly: `Monthly on day ${+a.slice(8)}`, custom: n === 1 ? `Every ${r.unit}` : `Every ${n} ${r.unit}s` }[r.type];
  return r.pausedFrom ? s + ', paused' : s;
}

/* ---------- tasks ---------- */
const FIELDS = ['name', 'desc', 'category', 'section', 'time'];
const pick = (o) => Object.fromEntries(FIELDS.map((k) => [k, o[k] ?? (k === 'time' ? null : '')]));
export const ruleOf = (S, tid) => S.get('rules', 'r-' + tid);

export function createTemplate(S, f, rule, today, id = uid()) {
  const order = 1 + Math.max(0, ...S.all('templates').map((t) => t.order || 0));
  const t = S.put('templates', { id, series: id, ...pick(f), order, created: today, archived: false });
  S.put('rules', { id: 'r-' + id, templateId: id, type: 'none', start: today, anchor: today, ...rule });
  return t;
}
const occFrom = (t, date, extra = {}) => ({ id: `${date}_${t.id}`, date, templateId: t.id, series: t.series || t.id, ...pick(t), order: t.order || 0, done: false, doneAt: null, skipped: false, ...extra });

/** Creates the repeating tasks for a date. IDs are date + template, so running it twice changes nothing. */
export function generate(S, date) {
  for (const t of S.all('templates')) {
    if (t.archived || !matches(ruleOf(S, t.id), date)) continue; const old = S.raw('occurrences', `${date}_${t.id}`);
    if (!old) S.put('occurrences', occFrom(t, date), 1); else if (old.wiped) S.put('occurrences', occFrom(t, date)); // erased earlier, so it needs a newer stamp
  }
}
export function tasksOn(S, date) { return S.onDate(date).filter((o) => !o.skipped).sort((a, b) => a.order - b.order || (a.time ?? 9999) - (b.time ?? 9999) || (a.name < b.name ? -1 : 1)); }
/** Tasks a future date will have, without storing anything. */
export function preview(S, date) {
  const have = new Set(S.onDate(date).map((o) => o.id)), list = tasksOn(S, date);
  for (const t of S.all('templates')) if (!t.archived && matches(ruleOf(S, t.id), date) && !have.has(`${date}_${t.id}`)) list.push(occFrom(t, date));
  return list.sort((a, b) => a.order - b.order);
}
export const isOpen = (S, date) => S.get('days', date)?.status !== 'final';

/** Adds a saved task to a date once. */
export function addToDate(S, tid, date, section) {
  const t = S.get('templates', tid), old = S.raw('occurrences', `${date}_${tid}`);
  if (!t || !isOpen(S, date) || (old && !old.del && !old.skipped)) return null;
  return S.put('occurrences', occFrom({ ...t, section: section || t.section }, date, { manual: true, order: 1 + Math.max(0, ...tasksOn(S, date).map((o) => o.order)) }));
}
export function toggle(S, id, now = Date.now()) {
  const o = S.get('occurrences', id), today = charlotte(now).date;
  if (!o || o.skipped || o.date !== today || !isOpen(S, today)) return null; // only the current Charlotte day can change
  const r = S.put('occurrences', { ...o, done: !o.done, doneAt: o.done ? null : now });
  S.put('events', { id: uid(), occId: id, date: today, at: now, type: r.done ? 'complete' : 'reopen' });
  checkGoals(S, today); return r;
}

/** scope: 'one' = this occurrence, 'future' = this date onward, 'template' = the master and every open day. */
export function editTask(S, { tid, date, scope, fields, rule, today }) {
  const t = S.get('templates', tid);
  if (scope === 'one') { const o = S.get('occurrences', `${date}_${tid}`) || (t && occFrom(t, date)); if (!o || !isOpen(S, date)) return; return S.put('occurrences', { ...o, ...pick(fields), detached: true }); }
  const old = ruleOf(S, tid); if (!t) return;
  if (scope === 'future' && old.start < date) {
    S.put('rules', { ...old, end: addDays(date, -1) });
    const id = uid(); S.put('templates', { ...t, id, ...pick(fields), created: t.created }); S.put('templates', { ...t, archived: true, superseded: true });
    S.put('rules', { ...old, ...rule, id: 'r-' + id, templateId: id, start: date, end: rule?.end ?? old.end ?? null });
    for (const o of S.all('occurrences')) if (o.templateId === tid && o.date >= date && isOpen(S, o.date)) { S.del('occurrences', o.id); if (o.manual || o.done || matches(ruleOf(S, id), o.date)) S.put('occurrences', { ...o, ...pick(fields), id: `${o.date}_${id}`, templateId: id }); }
    generateOpen(S, today); return id;
  }
  S.put('templates', { ...t, ...pick(fields) }); if (rule) S.put('rules', { ...old, ...rule });
  const r = ruleOf(S, tid);
  for (const o of S.all('occurrences')) if (o.templateId === tid && o.date >= today && isOpen(S, o.date)) { if (o.done || o.manual || o.skipped || matches(r, o.date)) S.put('occurrences', { ...o, ...pick(fields), detached: false }); else S.del('occurrences', o.id); }
  generateOpen(S, today); return tid;
}
const generateOpen = (S, today) => { if (isOpen(S, today)) { revive(S, today); generate(S, today); } };
// A generated task removed by a schedule change comes back if the new schedule includes it again.
const revive = (S, date) => { for (const o of [...(S.byDate.get(date) || [])].map((id) => S.raw('occurrences', id))) if (o.del) { const t = S.get('templates', o.id.slice(11)); if (t && !t.archived && matches(ruleOf(S, t.id), date)) S.put('occurrences', occFrom(t, date)); } };

export function removeTask(S, { tid, date, scope, today }) {
  if (scope === 'one') { const o = S.get('occurrences', `${date}_${tid}`) || occFrom(S.get('templates', tid), date); if (isOpen(S, date)) S.put('occurrences', { ...o, skipped: true, done: false, doneAt: null }); return; }
  if (scope === 'future') { const r = ruleOf(S, tid); S.put('rules', { ...r, end: addDays(date, -1) }); } else { S.del('templates', tid); S.del('rules', 'r-' + tid); }
  const from = scope === 'future' ? date : today;
  for (const o of S.all('occurrences')) if (o.templateId === tid && o.date >= from && isOpen(S, o.date)) S.del('occurrences', o.id);
}
export function archive(S, tid, on, today) {
  S.put('templates', { ...S.get('templates', tid), archived: on });
  if (on) { for (const o of S.all('occurrences')) if (o.templateId === tid && o.date >= today && !o.done && isOpen(S, o.date)) S.del('occurrences', o.id); } else generateOpen(S, today);
}
export function pause(S, tid, on, today, until = null) {
  S.put('rules', { ...ruleOf(S, tid), pausedFrom: on ? today : null, pausedUntil: on ? until : null });
  if (on) { for (const o of S.all('occurrences')) if (o.templateId === tid && o.date >= today && !o.done && !o.manual && isOpen(S, o.date)) S.del('occurrences', o.id); } else generateOpen(S, today);
}
export function moveSection(S, id, section) { const o = S.get('occurrences', id); if (o && isOpen(S, o.date)) S.put('occurrences', { ...o, section, detached: true }); }
export function reorder(S, id, dir) {
  const o = S.get('occurrences', id); if (!o || !isOpen(S, o.date)) return;
  const list = tasksOn(S, o.date).filter((x) => x.section === o.section), i = list.findIndex((x) => x.id === id), j = i + dir;
  if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]];
  list.forEach((x, k) => { S.put('occurrences', { ...x, order: k + 1 }); const t = S.get('templates', x.templateId); if (t) S.put('templates', { ...t, order: k + 1 }); });
}

/* ---------- the daily win ---------- */
export function summarize(list) {
  const s = { done: 0, total: list.length, sections: {}, cats: {} };
  for (const k of SECTIONS) s.sections[k] = { done: 0, total: 0 };
  for (const o of list) { const a = s.sections[o.section], c = (s.cats[o.category] ||= { done: 0, total: 0 }); a.total++; c.total++; if (o.done) { s.done++; a.done++; c.done++; } }
  s.points = SECTIONS.reduce((n, k) => n + Math.min(s.sections[k].done, NEED), 0);
  s.win = s.points === NEED * 3; s.left = NEED * 3 - s.points;
  s.pct = s.total ? s.done / s.total * 100 : 0; s.winPct = s.points / 9 * 100; s.extra = s.done - s.points;
  s.short = SECTIONS.filter((k) => s.sections[k].total < NEED);
  return s;
}
/** Finished days read their frozen record; the current day is computed live. */
export const dayOf = (S, date) => { const d = S.get('days', date); return d?.status === 'final' ? d : { id: date, status: 'open', ...summarize(tasksOn(S, date)) }; };

function finalize(S, date) {
  const s = summarize(tasksOn(S, date));
  S.put('days', { id: date, status: 'final', done: s.done, total: s.total, sections: s.sections, cats: s.cats, points: s.points, win: s.win, pct: s.pct, extra: s.extra, finalizedAt: Date.now() });
}

/** Closes every Charlotte day that has passed since the last visit, then opens today. Safe to run at any time. */
export function reconcile(S, now = Date.now()) {
  const p = S.get('prefs', 'main'); if (!p?.start) return { today: charlotte(now).date, closed: [], started: false };
  const real = charlotte(now).date, finals = S.all('days').filter((d) => d.status === 'final').map((d) => d.id).sort(), last = finals.at(-1);
  const today = last && real <= last ? addDays(last, 1) : real; // a device clock set backward never reopens history
  const closed = [];
  for (let d = p.start; d < today; d = addDays(d, 1)) if (S.get('days', d)?.status !== 'final') { generate(S, d); finalize(S, d); closed.push(d); }
  if (today === real) generate(S, today);
  if (closed.length) { for (const g of S.all('goals')) if (g.provisional) S.put('goals', { ...g, provisional: false }); }
  if (closed.length || !S.all('streaks').length) saveStreaks(S);
  checkGoals(S, today);
  return { today, closed, started: true, clockBehind: today !== real };
}
/** After a sync brings in tasks for closed days, their frozen records are rebuilt from the merged tasks. */
export function rebuild(S, dates) {
  const key = (x) => JSON.stringify([x.done, x.total, SECTIONS.map((s) => [x.sections[s].done, x.sections[s].total]), CATS.map(([c]) => [x.cats[c]?.done || 0, x.cats[c]?.total || 0])]); let n = 0;
  for (const d of dates) { const rec = S.get('days', d); if (rec?.status === 'final' && key(rec) !== key(summarize(tasksOn(S, d)))) { finalize(S, d); n++; } } if (n) saveStreaks(S); return n;
}

/* ---------- Hot Hand ---------- */
export const finals = (S) => S.all('days').filter((d) => d.status === 'final').sort((a, b) => (a.id < b.id ? -1 : 1));
function runs(days) { const out = []; let c = null; for (const d of days) { if (!d.win) c = null; else if (c) { c.end = d.id; c.length++; } else out.push(c = { start: d.id, end: d.id, length: 1 }); } return out; }
function saveStreaks(S) {
  const days = finals(S), list = runs(days), last = days.at(-1)?.id, keep = new Set(list.map((r) => 's-' + r.start));
  for (const r of S.all('streaks')) if (!keep.has(r.id)) S.del('streaks', r.id);
  for (const r of list) S.put('streaks', { id: 's-' + r.start, ...r, active: r.end === last });
}
export const levelOf = (n) => LEVELS.reduce((k, l, i) => (n >= l[0] ? i : k), 0);
export function hotHand(S, today) {
  const days = finals(S), list = runs(days), last = days.at(-1)?.id, active = list.at(-1)?.end === last && last ? list.at(-1) : null;
  const current = active ? active.length : 0, won = dayOf(S, today).win, shown = current + (won ? 1 : 0), wins = days.filter((d) => d.win).length;
  const ended = active ? list.slice(0, -1) : list, lvl = levelOf(shown), next = LEVELS[lvl + 1];
  return { current, shown, provisional: won, longest: Math.max(shown, ...list.map((r) => r.length), 0), longestFinal: Math.max(0, ...list.map((r) => r.length)), previous: ended.at(-1)?.length || 0, level: lvl, name: LEVELS[lvl][1], next: next ? { at: next[0], name: next[1], left: next[0] - shown } : null, wins, losses: days.length - wins, rate: days.length ? wins / days.length * 100 : null, list };
}

/* ---------- goals ---------- */
export const METRICS = { streak: 'Consecutive days won', wins: 'Total days won', tasks: 'Tasks completed', category: 'Tasks completed in a category', routine: 'Consecutive days with a category task done', template: 'Times one task is completed' };
/** Current value of an automatic goal, always computed from stored tasks. */
export function measure(S, g, today) {
  const from = g.countFrom || g.created, days = [...finals(S).filter((d) => d.id >= from), { ...dayOf(S, today), id: today }].filter((d, i, a) => d.id >= from && a.findIndex((x) => x.id === d.id) === i);
  const best = (ok) => { let c = 0, b = 0; for (const d of days) { c = ok(d) ? c + 1 : 0; b = Math.max(b, c); } return b; };
  const live = (ok) => { let c = 0; for (let i = days.length - 1; i >= 0; i--) { if (ok(days[i])) c++; else if (i === days.length - 1 && days[i].status === 'open') continue; else break; } return c; };
  const run = (ok) => (best(ok) >= g.target ? best(ok) : live(ok)); // shows the run in progress until the target has been reached
  switch (g.metric) {
    case 'streak': return run((d) => d.win);
    case 'wins': return days.filter((d) => d.win).length;
    case 'tasks': return days.reduce((n, d) => n + d.done, 0);
    case 'category': return days.reduce((n, d) => n + (d.cats[g.param]?.done || 0), 0);
    case 'routine': return run((d) => (d.cats[g.param]?.done || 0) > 0);
    case 'template': return S.all('occurrences').filter((o) => o.done && !o.skipped && o.date >= from && o.series === g.param).length;
    default: return 0;
  }
}
export function goalState(S, g, today) {
  const ms = S.all('milestones').filter((m) => m.goalId === g.id).sort((a, b) => (a.at ?? 1e15) - (b.at ?? 1e15) || a.order - b.order);
  const value = g.type === 'auto' ? measure(S, g, today) : g.type === 'manual' ? g.progress || 0 : g.done ? 1 : 0, target = g.type === 'check' ? 1 : g.target;
  const reached = (m) => (m.at != null && g.type !== 'check' ? value >= m.at : !!m.done);
  let pct = g.done ? 100 : g.type === 'check' ? (ms.length ? ms.filter(reached).length / ms.length * 100 : 0) : Math.min(100, value / target * 100);
  if (g.type === 'check' && !g.done) pct = Math.min(pct, 99); // finishing is always your call
  return { value, target, pct, milestones: ms.map((m) => ({ ...m, done: reached(m) })), late: !g.done && g.due && g.due < today };
}
export const news = []; // goals reached since the interface last looked
export function accomplish(S, id, today, provisional = false) { const g = S.get('goals', id); if (!g || g.done) return; S.put('goals', { ...g, done: true, doneOn: today, provisional }); S.put('achievements', { id: 'a-' + id, goalId: id, name: g.name, category: g.category, date: today }); news.push(id); }
export function reopen(S, id) { const g = S.get('goals', id); S.put('goals', { ...g, done: false, doneOn: null, pinned: false, provisional: false, held: g.type === 'auto' }); S.del('achievements', 'a-' + id); }
export function checkGoals(S, today) {
  for (const g of S.all('goals')) {
    if (g.type === 'check') continue; const v = g.type === 'auto' ? measure(S, g, today) : g.progress || 0;
    if (!g.done && !g.held && v >= g.target) accomplish(S, g.id, today, g.type === 'auto');
    else if (g.done && g.type === 'auto' && g.provisional && v < g.target) { reopen(S, g.id); S.put('goals', { ...S.get('goals', g.id), held: false }); }
    else if (g.held && v < g.target) S.put('goals', { ...g, held: false });
  }
}
export function deleteGoal(S, id) { S.del('goals', id); S.del('achievements', 'a-' + id); for (const m of S.all('milestones')) if (m.goalId === id) S.del('milestones', m.id); }

export function initialize(S, today, starter) {
  setPrefs(S, { start: today });
  for (const [id, name] of CATS) if (!S.get('categories', id)) S.put('categories', { id, name }, 1);
  const add = (l, type, tag) => l.forEach(([name, category, section], i) => createTemplate(S, { name, category, section }, { type }, today, `seed-${tag}${i}`));
  if (starter) { add(STARTER, 'daily', 'd'); add(LIBRARY_EXTRAS, 'none', 'x'); }
}
