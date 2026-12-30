// node --test tests/logic.test.js   (no dependencies). Clocks are simulated; storage logic is the app's own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
import * as T from '../js/time.js';
import * as L from '../js/logic.js';
import * as A from '../js/analytics.js';

const at = (d, h = 12, m = 0) => { let t = T.dayStart(d) + (h * 60 + m) * 6e4; const g = T.charlotte(t); t += (h * 60 + m - g.minutes) * 6e4; return t; };
const setup = (d = '2026-03-02') => { const S = new Store(); L.initialize(S, d, true); L.reconcile(S, at(d)); return S; };
const doN = (S, d, m, a, n) => { for (const [s, k] of [['morning', m], ['afternoon', a], ['night', n]]) L.tasksOn(S, d).filter((o) => o.section === s && !o.done).slice(0, k).forEach((o) => L.toggle(S, o.id, at(d))); };
const winDay = (S, d) => { L.reconcile(S, at(d)); doN(S, d, 3, 3, 3); };

test('time: midnight and day length across DST', () => {
  assert.equal(new Date(T.dayStart('2026-01-15')).toISOString(), '2026-01-15T05:00:00.000Z');
  assert.equal(new Date(T.dayStart('2026-07-15')).toISOString(), '2026-07-15T04:00:00.000Z');
  const len = (d) => (T.dayStart(T.addDays(d, 1)) - T.dayStart(d)) / 36e5;
  assert.equal(len('2026-03-08'), 23); assert.equal(len('2026-11-01'), 25); assert.equal(len('2026-06-01'), 24);
  assert.equal(T.charlotte(T.dayStart('2026-03-08') - 1).date, '2026-03-07');
  assert.equal(T.msLeft(T.dayStart('2026-11-01')), 25 * 36e5);
  let d = '2025-01-01'; for (let i = 0; i < 1200; i++) { assert.equal(T.charlotte(T.dayStart(d)).date, d); assert.equal(T.charlotte(T.dayStart(d)).minutes, 0); d = T.addDays(d, 1); }
});
test('1-2. checking adds progress, unchecking reverses it, repeats never inflate', () => {
  const S = setup(), d = '2026-03-02', id = L.tasksOn(S, d)[0].id;
  L.toggle(S, id, at(d)); assert.equal(L.dayOf(S, d).done, 1); L.toggle(S, id, at(d)); assert.equal(L.dayOf(S, d).done, 0);
  for (let i = 0; i < 21; i++) L.toggle(S, id, at(d)); assert.equal(L.dayOf(S, d).done, 1); assert.equal(S.all('events').length, 23);
});
test('3-4. a win needs three in every section', () => {
  const S = setup(), d = '2026-03-02'; doN(S, d, 4, 3, 2); assert.equal(L.dayOf(S, d).win, false); assert.equal(L.dayOf(S, d).points, 8);
  doN(S, d, 0, 0, 1); const x = L.dayOf(S, d); assert.equal(x.win, true); assert.equal(x.extra, 1);
  const Q = setup(); for (let i = 0; i < 9; i++) { const t = L.createTemplate(Q, { name: 'M' + i, category: 'mental', section: 'morning' }, { type: 'none' }, d); L.addToDate(Q, t.id, d); }
  L.tasksOn(Q, d).filter((o) => o.section === 'morning').slice(0, 9).forEach((o) => L.toggle(Q, o.id, at(d)));
  assert.equal(L.dayOf(Q, d).done, 9); assert.equal(L.dayOf(Q, d).win, false); assert.equal(L.dayOf(Q, d).points, 3);
});
test('sections with fewer than three tasks are flagged, requirement never drops', () => {
  const S = setup(), d = '2026-03-02'; L.tasksOn(S, d).filter((o) => o.section === 'night').slice(0, 2).forEach((o) => L.removeTask(S, { tid: o.templateId, date: d, scope: 'one', today: d }));
  doN(S, d, 4, 4, 4); assert.deepEqual(L.dayOf(S, d).short, ['night']); assert.equal(L.dayOf(S, d).win, false);
});
test('6-7. midnight finalizes the day, opens a new list, and history is read-only', () => {
  const S = setup(), d = '2026-03-02'; doN(S, d, 3, 3, 3);
  assert.equal(L.reconcile(S, at(d, 23, 59)).closed.length, 0);
  const r = L.reconcile(S, T.dayStart('2026-03-03')); assert.deepEqual(r.closed, [d]); assert.equal(r.today, '2026-03-03');
  assert.equal(L.dayOf(S, '2026-03-03').done, 0); assert.equal(L.tasksOn(S, '2026-03-03').length, 12);
  const before = JSON.stringify([S.get('days', d), L.tasksOn(S, d)]), o = L.tasksOn(S, d)[0];
  assert.equal(L.toggle(S, o.id, at('2026-03-03')), null); L.moveSection(S, o.id, 'night'); L.removeTask(S, { tid: o.templateId, date: '2026-03-03', scope: 'template', today: '2026-03-03' });
  L.editTask(S, { tid: 'seed-d1', date: '2026-03-03', scope: 'template', fields: { name: 'Renamed', category: 'mental', section: 'night' }, today: '2026-03-03' });
  assert.equal(JSON.stringify([S.get('days', d), L.tasksOn(S, d)]), before);
});
test('reconcile is idempotent and survives long absences', () => {
  const S = setup(); doN(S, '2026-03-02', 3, 3, 3); const r = L.reconcile(S, at('2026-03-20')); assert.equal(r.closed.length, 18);
  const snap = () => JSON.stringify([S.all('days').map(({ u, finalizedAt, ...x }) => x), S.all('occurrences').length]); const a = snap();
  for (let i = 0; i < 5; i++) L.reconcile(S, at('2026-03-20', i + 3)); assert.equal(snap(), a); assert.equal(S.all('days').length, 18);
  assert.equal(L.tasksOn(S, '2026-03-10').length, 12); assert.equal(L.dayOf(S, '2026-03-10').win, false);
  L.reconcile(S, at('2026-03-10')); assert.equal(snap(), a); // clock moved backward
});
test('8. recurrence rules', () => {
  const on = (r, from = '2026-01-01', n = 90) => Array.from({ length: n }, (_, i) => T.addDays(from, i)).filter((d) => L.matches(r, d)), s = '2026-01-01';
  assert.equal(on({ type: 'daily', start: s }).length, 90); assert.ok(on({ type: 'weekdays', start: s }).every((d) => ![0, 6].includes(T.dow(d)))); assert.ok(on({ type: 'weekends', start: s }).every((d) => [0, 6].includes(T.dow(d))));
  assert.deepEqual(on({ type: 'days', days: [2, 4], start: s }, s, 9), ['2026-01-01', '2026-01-06', '2026-01-08']); assert.deepEqual(on({ type: 'weekly', start: s }, s, 15), ['2026-01-01', '2026-01-08', '2026-01-15']);
  assert.deepEqual(on({ type: 'monthly', start: '2026-01-31' }), ['2026-01-31', '2026-02-28', '2026-03-31']); assert.deepEqual(on({ type: 'custom', every: 3, unit: 'day', start: s }, s, 8), ['2026-01-01', '2026-01-04', '2026-01-07']);
  assert.deepEqual(on({ type: 'custom', every: 2, unit: 'week', start: s }, s, 30), ['2026-01-01', '2026-01-15', '2026-01-29']); assert.deepEqual(on({ type: 'once', start: '2026-02-02' }), ['2026-02-02']); assert.equal(on({ type: 'none', start: s }).length, 0);
  assert.equal(on({ type: 'daily', start: s, pausedFrom: '2026-01-11', pausedUntil: '2026-01-21' }).length, 80);
});
test('edit and delete scopes', () => {
  const S = setup(), d = '2026-03-02', D = (n) => T.addDays(d, n), f = (name) => ({ name, category: 'physical', section: 'night' });
  L.editTask(S, { tid: 'seed-d0', date: d, scope: 'one', fields: f('Only today'), today: d }); assert.equal(S.get('occurrences', d + '_seed-d0').name, 'Only today'); assert.equal(S.get('templates', 'seed-d0').name, 'Pray');
  L.reconcile(S, at(D(1))); assert.equal(S.get('occurrences', D(1) + '_seed-d0').name, 'Pray');
  L.toggle(S, D(1) + '_seed-d0', at(D(1))); const id = L.editTask(S, { tid: 'seed-d0', date: D(1), scope: 'future', fields: f('From now'), today: D(1) });
  assert.equal(S.get('occurrences', `${D(1)}_${id}`).done, true); assert.equal(L.tasksOn(S, D(1)).length, 12); assert.equal(L.preview(S, D(5)).filter((o) => o.name === 'From now').length, 1); assert.equal(L.preview(S, D(5)).filter((o) => o.name === 'Pray').length, 0);
  L.removeTask(S, { tid: 'seed-d1', date: D(1), scope: 'one', today: D(1) }); L.reconcile(S, at(D(1), 15)); assert.equal(L.tasksOn(S, D(1)).length, 11); assert.equal(L.preview(S, D(2)).length, 12);
  L.pause(S, 'seed-d2', true, D(1)); assert.equal(L.preview(S, D(3)).length, 11); L.pause(S, 'seed-d2', false, D(1)); assert.equal(L.preview(S, D(3)).length, 12); assert.equal(L.tasksOn(S, D(1)).length, 11);
  assert.equal(L.addToDate(S, 'seed-d3', D(1)), null); // already scheduled: counts once
  assert.ok(L.addToDate(S, 'seed-x0', D(4))); assert.equal(L.preview(S, D(4)).length, 13);
});
test('9-10. Hot Hand: wins stack, today is provisional, misses reset', () => {
  const S = setup(), d = '2026-03-02'; for (let i = 0; i < 4; i++) winDay(S, T.addDays(d, i));
  let t = T.addDays(d, 3), h = L.hotHand(S, t); assert.equal(h.current, 3); assert.equal(h.shown, 4); assert.equal(h.provisional, true); assert.equal(h.name, 'Heating Up');
  t = T.addDays(d, 4); L.reconcile(S, at(t)); h = L.hotHand(S, t); assert.equal(h.current, 4); assert.equal(h.shown, 4); // unfinished today breaks nothing
  t = T.addDays(d, 6); L.reconcile(S, at(t)); h = L.hotHand(S, t); assert.equal(h.current, 0); assert.equal(h.longest, 4); assert.equal(h.previous, 4); assert.equal(h.wins, 4); assert.equal(h.losses, 2);
  assert.equal(S.all('streaks').length, 1); assert.deepEqual([0, 1, 3, 7, 14, 30, 60, 90, 180, 365, 900].map((n) => L.LEVELS[L.levelOf(n)][1]), ['Cold', 'Ignition', 'Heating Up', 'Hot', 'On Fire', 'Supernova', 'Cosmic', 'Elite', 'Legendary', 'Ascended', 'Ascended']);
});
test('11. analytics match an independent recount', () => {
  const S = setup('2025-12-20'); let d = '2025-12-20', done = 0, total = 0, wins = 0, n = 0, seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (; n < 80; n++, d = T.addDays(d, 1)) { L.reconcile(S, at(d)); const c = [0, 0, 0].map(() => Math.floor(rnd() * 5)); doN(S, d, ...c); done += c[0] + c[1] + c[2]; total += 12; if (Math.min(...c) >= 3) wins++; }
  L.reconcile(S, at(d)); const st = A.stats(S, A.daysIn(S, '2000-01-01', d, d, false)); assert.deepEqual([st.done, st.missed, st.wins, st.losses], [done, total - done, wins, 80 - wins]);
  for (const u of ['day', 'week', 'month', 'year']) { const g = A.group(A.daysIn(S, '2000-01-01', d, d, false), u); assert.equal(g.reduce((a, b) => a + b.done, 0), done); assert.equal(g.reduce((a, b) => a + b.missed, 0), total - done); }
  assert.equal(st.cats.reduce((a, c) => a + c.done, 0), done); assert.equal(st.sections.reduce((a, c) => a + c.done, 0), done);
  const c = A.compare(S, 'week', d); assert.equal(c.aDays, c.bDays); assert.ok(A.messages(S, d).every((m) => !/NaN|undefined|null/.test(m[1])));
  assert.equal(A.dailyCSV(S, d).split('\r\n').length, 82); assert.equal(A.tasksCSV(S, d).split('\r\n').length, 1 + 81 * 12);
});
test('12-13. goals follow data, provisional until midnight, pins persist', () => {
  const S = setup(), d = '2026-03-02', G = (g) => S.put('goals', { created: d, category: 'physical', done: false, pinned: false, ...g });
  G({ id: 'g1', name: 'Win 2 in a row', type: 'auto', metric: 'streak', target: 2 }); G({ id: 'g2', name: 'Save', type: 'manual', target: 1000, progress: 250 }); G({ id: 'g3', name: '3 workouts', type: 'auto', metric: 'template', param: 'seed-d4', target: 3 });
  winDay(S, d); assert.equal(L.goalState(S, S.get('goals', 'g1'), d).pct, 50); assert.equal(L.goalState(S, S.get('goals', 'g2'), d).pct, 25);
  const e = T.addDays(d, 1); winDay(S, e); assert.equal(S.get('goals', 'g1').done, true); assert.equal(S.all('achievements').length, 1);
  const o = L.tasksOn(S, e).find((x) => x.done); L.toggle(S, o.id, at(e)); assert.equal(S.get('goals', 'g1').done, false); assert.equal(S.all('achievements').length, 0); L.toggle(S, o.id, at(e)); assert.equal(S.get('goals', 'g1').done, true);
  S.put('goals', { ...S.get('goals', 'g1'), pinned: true }); L.reconcile(S, at(T.addDays(d, 5))); assert.equal(S.get('goals', 'g1').done, true); assert.equal(S.get('goals', 'g1').pinned, true); assert.equal(L.goalState(S, S.get('goals', 'g3'), T.addDays(d, 5)).value, 2);
  L.reopen(S, 'g1'); L.checkGoals(S, T.addDays(d, 5)); assert.equal(S.get('goals', 'g1').done, false); // stays reopened
});
test('17. records stay intact through both DST changes', () => {
  for (const d of ['2026-03-06', '2026-10-30']) { const S = setup(d); for (let i = 0; i < 6; i++) winDay(S, T.addDays(d, i)); const e = T.addDays(d, 6); L.reconcile(S, T.dayStart(e)); assert.equal(S.all('days').length, 6); assert.equal(L.hotHand(S, e).current, 6);
    for (let h = T.dayStart(d); h < T.dayStart(e); h += 9e5) L.reconcile(S, h + 6 * 864e5); assert.ok(S.all('days').every((x, i, a) => a.findIndex((y) => y.id === x.id) === i)); }
});
test('18. backup restores exactly; damaged files change nothing', () => {
  const S = setup(); winDay(S, '2026-03-02'); winDay(S, '2026-03-03'); const file = JSON.parse(JSON.stringify(S.export())), Q = setup('2026-01-01'); Q.import(file);
  const strip = (s) => JSON.stringify(Object.fromEntries(Object.entries(s.export().data).map(([k, v]) => [k, v.map(({ u, ...r }) => r).sort((a, b) => (a.id < b.id ? -1 : 1))]))); assert.equal(strip(Q), strip(S));
  const before = strip(Q); for (const bad of [null, {}, { app: 'ASCENSION', schema: 1, data: { occurrences: [{ id: 'x', date: 'nope' }] } }, { app: 'ASCENSION', schema: 99, data: {} }]) assert.throws(() => Q.import(bad)); assert.equal(strip(Q), before);
});
test('sync: real edits beat automatic records, whichever device merges first', () => {
  const S = setup(), Q = setup(); winDay(S, '2026-03-02'); L.reconcile(Q, at('2026-03-03')); L.reconcile(S, at('2026-03-03')); assert.equal(Q.get('days', '2026-03-02').win, false);
  const r = Q.merge([...S.m.occurrences.values()].map((x) => ['occurrences', x])); L.rebuild(Q, r.dates); assert.equal(Q.get('days', '2026-03-02').win, true); assert.equal(L.hotHand(Q, '2026-03-03').current, 1);
  S.merge([...Q.m.occurrences.values()].map((x) => ['occurrences', x])); assert.equal(S.get('days', '2026-03-02').win, true);
});
test('erase and restore never leave today empty; rebuild only writes real changes', () => {
  const S = setup(), d = '2026-03-02'; winDay(S, d); const file = JSON.parse(JSON.stringify(S.export())); L.reconcile(S, at('2026-03-04'));
  S.erase(); L.initialize(S, '2026-03-04', true); L.reconcile(S, at('2026-03-04')); assert.equal(L.tasksOn(S, '2026-03-04').length, 12); assert.equal(L.dayOf(S, '2026-03-04').done, 0);
  S.import(file); L.reconcile(S, at('2026-03-04')); assert.equal(L.tasksOn(S, '2026-03-04').length, 12); assert.equal(L.dayOf(S, d).win, true); assert.equal(L.dayOf(S, '2026-03-03').win, false);
  assert.equal(L.rebuild(S, S.all('days').map((x) => x.id)), 0);
});
