// Builds a clearly simulated backup for testing charts: node tests/make-history.mjs 2026-08-20 2026-12-30 > file.json
import { Store } from '../js/store.js'; import * as L from '../js/logic.js'; import * as T from '../js/time.js';
const [, , from, to] = process.argv, S = new Store(); let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
L.initialize(S, from, true); for (let d = from, i = 0; d < to; d = T.addDays(d, 1), i++) { const now = T.dayStart(d) + 15 * 36e5; L.reconcile(S, now); const p = .55 + .4 * Math.min(1, i / 110); for (const o of L.tasksOn(S, d)) if (rnd() < (T.diffDays(to, d) <= 8 ? .97 : p * (o.category === 'academic' ? .8 : 1))) L.toggle(S, o.id, now); }
L.reconcile(S, T.dayStart(to)); process.stdout.write(JSON.stringify(S.export()));
