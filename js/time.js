// Charlotte calendar. Every date in ASCENSION is a 'YYYY-MM-DD' string in America/New_York.
export const TZ = 'America/New_York';
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Charlotte wall-clock for a UTC timestamp. */
export function charlotte(ms = Date.now()) {
  const o = {}; for (const p of fmt.formatToParts(ms)) o[p.type] = p.value;
  const h = +o.hour, m = +o.minute, s = +o.second;
  return { date: `${o.year}-${o.month}-${o.day}`, h, m, s, minutes: h * 60 + m };
}
const parts = (d) => d.split('-').map(Number);
const utc = (d) => { const [y, m, x] = parts(d); return Date.UTC(y, m - 1, x); };
const iso = (ms) => new Date(ms).toISOString().slice(0, 10); // ms is always a UTC midnight here

export const addDays = (d, n) => iso(utc(d) + n * 864e5);
export const diffDays = (a, b) => Math.round((utc(a) - utc(b)) / 864e5);
export const dow = (d) => new Date(utc(d)).getUTCDay();
export const daysInMonth = (d) => { const [y, m] = parts(d); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const weekStart = (d) => addDays(d, -((dow(d) + 6) % 7)); // Monday
export const monthStart = (d) => d.slice(0, 8) + '01';
export const yearStart = (d) => d.slice(0, 5) + '01-01';
export const addMonths = (d, n) => { const [y, m, x] = parts(d), f = iso(Date.UTC(y, m - 1 + n, 1)); return f.slice(0, 8) + String(Math.min(x, daysInMonth(f))).padStart(2, '0'); };

/** UTC instant when a Charlotte date begins. US clocks change at 2 AM, so midnight always exists. */
export function dayStart(d) { const guess = utc(d) + 5 * 36e5; return charlotte(guess).h === 0 ? guess : guess - 36e5; }
/** Real milliseconds left in the Charlotte day: correct on 23- and 25-hour days too. */
export const msLeft = (now = Date.now()) => dayStart(addDays(charlotte(now).date, 1)) - now;

export const label = (d, o = { month: 'short', day: 'numeric' }) => new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' }).format(utc(d));
export const longDate = (d) => label(d, { weekday: 'long', month: 'long', day: 'numeric' });
export const clock = (min) => `${(Math.floor(min / 60) + 11) % 12 + 1}:${String(min % 60).padStart(2, '0')} ${min % 1440 < 720 ? 'AM' : 'PM'}`;
export const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const toHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
