// Local-first storage. Memory maps are the working copy; every change is written to IndexedDB
// at once and, when a cloud adapter is attached, mirrored to it in the background.
export const STORES = ['prefs', 'categories', 'templates', 'rules', 'occurrences', 'days', 'events', 'goals', 'milestones', 'achievements', 'streaks'];
export const SCHEMA = 1;
export const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

export class Store {
  constructor(local = null) {
    this.local = local; this.cloud = null; this.error = null;
    this.m = Object.fromEntries(STORES.map((s) => [s, new Map()]));
    this.byDate = new Map(); this.queue = new Map(); this.waiting = null; this.listeners = [];
  }
  async load() { if (!this.local) return; const all = await this.local.readAll(); for (const s of STORES) for (const r of all[s] || []) this.index(s, r); }
  index(s, r) {
    this.m[s].set(r.id, r);
    if (s === 'occurrences' && r.date) { let g = this.byDate.get(r.date); if (!g) this.byDate.set(r.date, g = new Set()); g.add(r.id); }
  }
  get(s, id) { const r = this.m[s].get(id); return r && !r.del ? r : undefined; }
  raw(s, id) { return this.m[s].get(id); }
  all(s) { return [...this.m[s].values()].filter((r) => !r.del); }
  onDate(d) { return [...(this.byDate.get(d) || [])].map((id) => this.m.occurrences.get(id)).filter((o) => !o.del); }

  /** u is the record's version stamp. Automatic records use a low stamp so a real edit always wins a merge. */
  put(s, rec, u = Date.now()) { const r = { ...rec, u }; this.index(s, r); this.mark(s, r); return r; }
  del(s, id) { const r = this.m[s].get(id); if (r && !r.del) this.put(s, { id, date: r.date, del: true }); }
  mark(s, r) {
    this.queue.set(s + '|' + r.id, [s, r]);
    if (!this.waiting) this.waiting = Promise.resolve().then(() => this.flush());
  }
  async flush() {
    const batch = [...this.queue.values()]; this.queue.clear(); this.waiting = null;
    if (!batch.length) return;
    this.cloud?.touch(batch);
    if (this.local) try { await (this.writing = this.local.write(batch)); this.error = null; } catch (e) { this.error = e; }
    this.listeners.forEach((f) => f(this.error));
  }
  async settled() { while (this.queue.size) { await this.waiting; } await this.writing; }

  /** Last-writer-wins merge, used by cloud sync. Returns the dates whose tasks changed. */
  merge(records) {
    const dates = new Set(); let changed = 0;
    for (const [s, r] of records) { if (!this.m[s] || !r?.id) continue; const mine = this.m[s].get(r.id); if (mine && mine.u >= r.u) continue; this.index(s, r); this.queue.set(s + '|' + r.id, [s, r]); changed++; if (s === 'occurrences') dates.add(r.date); }
    if (changed && !this.waiting) this.waiting = Promise.resolve().then(() => this.flush());
    return { changed, dates };
  }

  export() { const o = { app: 'ASCENSION', schema: SCHEMA, exportedAt: new Date().toISOString(), data: {} }; for (const s of STORES) o.data[s] = this.all(s); return o; }
  /** Replaces everything. Checks the whole file before touching any existing record. */
  import(file) {
    if (file?.app !== 'ASCENSION' || !file.data) throw Error('This file is not an ASCENSION backup.');
    if (file.schema > SCHEMA) throw Error('This backup was made by a newer version of ASCENSION.');
    for (const s of STORES) { if (file.data[s] && !Array.isArray(file.data[s])) throw Error(`The "${s}" section is damaged.`); for (const r of file.data[s] || []) if (!r || typeof r.id !== 'string') throw Error(`The "${s}" section has a record without an ID.`); }
    for (const o of file.data.occurrences || []) if (!/^\d{4}-\d\d-\d\d$/.test(o.date)) throw Error('A task has an invalid date.');
    if (!file.data.prefs?.some((p) => p.id === 'main' && /^\d{4}-\d\d-\d\d$/.test(p.start))) throw Error('The backup has no tracking start date.');
    this.erase();
    for (const s of STORES) for (const r of file.data[s] || []) this.put(s, r);
  }
  /** Wiped markers let sync remove the data elsewhere, yet allow the same IDs to be created again. */
  erase() { for (const s of STORES) for (const r of [...this.m[s].values()]) if (!r.wiped) this.put(s, { id: r.id, date: r.date, del: true, wiped: true }); }
}

/** IndexedDB adapter: one object store per entity, keyed by id. */
export async function openLocal(name = 'ascension') {
  if (!globalThis.indexedDB) return null;
  const db = await new Promise((ok, no) => {
    const q = indexedDB.open(name, SCHEMA);
    q.onupgradeneeded = () => { for (const s of STORES) if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s, { keyPath: 'id' }); };
    q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(Error('Storage is blocked by another tab.'));
  });
  db.onversionchange = () => db.close();
  return {
    readAll: () => new Promise((ok, no) => { const t = db.transaction(STORES), o = {}; for (const s of STORES) t.objectStore(s).getAll().onsuccess = (e) => { o[s] = e.target.result; }; t.oncomplete = () => ok(o); t.onerror = () => no(t.error); }),
    write: (batch) => new Promise((ok, no) => { const t = db.transaction([...new Set(batch.map((b) => b[0]))], 'readwrite'); for (const [s, r] of batch) t.objectStore(s).put(r); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); }),
  };
}

/** Optional sync used by the hosted Claude version: private per-user documents, one per day or record. */
export class Cloud {
  constructor(store, col, { onMerge, onState }) { Object.assign(this, { store, col, onMerge, onState }); this.dirty = new Set(); this.ready = false; this.timer = 0; }
  key(s, r) { return s === 'occurrences' || s === 'events' ? 'day.' + r.date : s === 'days' ? 'day.' + r.id : s === 'streaks' ? null : `${s}.${r.id}`; }
  touch(batch) { for (const [s, r] of batch) { const k = this.key(s, r); if (k) this.dirty.add(k); } this.schedule(); }
  schedule(ms = 700) { clearTimeout(this.timer); if (this.ready) this.timer = setTimeout(() => this.push(), ms); }
  body(k) {
    if (k.startsWith('day.')) { const d = k.slice(4); return { occ: [...(this.store.byDate.get(d) || [])].map((id) => this.store.raw('occurrences', id)), day: this.store.raw('days', d) || null, ev: [...this.store.m.events.values()].filter((e) => e.date === d).slice(-200) }; }
    const i = k.indexOf('.'); return { rec: this.store.raw(k.slice(0, i), k.slice(i + 1)) };
  }
  unpack(k, b) { if (k.startsWith('day.')) return [...(b.day ? [['days', b.day]] : []), ...(b.occ || []).map((r) => ['occurrences', r]), ...(b.ev || []).map((r) => ['events', r])]; return b.rec ? [[k.slice(0, k.indexOf('.')), b.rec]] : []; }
  connect() {
    return new Promise((done) => {
      const wait = setTimeout(() => { this.onState('offline'); done(false); }, 10000);
      this.col.onSnapshot((snap) => {
        const first = !this.ready && !snap.metadata.fromCache;
        const docs = first ? snap.docs : snap.docChanges().filter((c) => c.type !== 'removed').map((c) => c.doc);
        const recs = docs.flatMap((d) => this.unpack(d.id, d.data())), res = this.store.merge(recs.map(([s, r]) => [s, { ...r }]));
        if (first) {
          const seen = new Map(recs.map(([s, r]) => [s + '|' + r.id, r.u]));
          for (const s of Object.keys(this.store.m)) for (const r of this.store.m[s].values()) if ((seen.get(s + '|' + r.id) ?? -1) < r.u) { const k = this.key(s, r); if (k) this.dirty.add(k); }
          this.ready = true; clearTimeout(wait); this.onState('synced'); this.schedule();
        }
        if (res.changed) this.onMerge(res);
        if (first) done(true);
      }, () => { clearTimeout(wait); this.ready = false; this.onState('offline'); done(false); });
    });
  }
  async push() {
    if (this.busy) return; this.busy = true; this.onState('saving');
    try { while (this.dirty.size) { const k = this.dirty.values().next().value; this.dirty.delete(k); try { await this.col.doc(k).set(JSON.parse(JSON.stringify(this.body(k)))); } catch (e) { this.dirty.add(k); throw e; } } this.onState('synced'); this.tries = 0; }
    catch { this.onState('offline'); this.tries = (this.tries || 0) + 1; if (this.tries < 6) this.schedule(4000 * this.tries); }
    this.busy = false;
  }
}
