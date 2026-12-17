// A browser's storage for the tests, with Safari's bug in it (WebKit 235687 and
// 240216): a picture in IndexedDB lives in a file of its record. Writing the
// record again deletes that file, so a picture just read from the record and
// saved back, there or into another record, never opens again. Its size still
// looks right.
class StoredFile {
  constructor(file, start = 0, end = file.bytes.byteLength) { this.file = file; this.start = start; this.end = end; }
  get size() { return this.end - this.start; }
  get type() { return this.file.type; }
  slice(a = 0, b = this.size) { return new StoredFile(this.file, this.start + a, Math.min(this.start + b, this.end)); }
  async arrayBuffer() {
    if (!this.file.alive) throw new DOMException("The object can not be found here.", "NotFoundError");
    return this.file.bytes.slice(this.start, this.end);
  }
}
const filesIn = (rec) => (rec && rec.blob instanceof StoredFile ? [rec.blob.file] : []);
async function stored(rec) {
  if (!(rec && rec.blob)) return rec;
  if (rec.blob instanceof StoredFile) return { ...rec, blob: new StoredFile(rec.blob.file) };
  return { ...rec, blob: new StoredFile({ bytes: await rec.blob.arrayBuffer(), type: rec.blob.type, alive: true }) };
}

export function safariStorage() {
  const stores = new Map();
  const writes = [];   // every put, as "<store> <key>"
  const of = (name) => { if (!stores.has(name)) stores.set(name, new Map()); return stores.get(name); };
  const inRange = (range) => ([k]) => !range || (k >= range.lower && k <= range.upper);
  const sorted = (m, range) => [...m].filter(inRange(range)).sort(([a], [b]) => (a < b ? -1 : 1));

  function transaction(name) {
    const m = of(name);
    const tx = { oncomplete: null, onerror: null, onabort: null, abort() { tx.aborted = true; } };
    let open = 0, chain = Promise.resolve();
    const ask = (work) => {
      const req = { result: undefined, onsuccess: null };
      open++;
      chain = chain.then(async () => {
        req.result = await work();
        req.onsuccess?.({ target: req });
        open--;
        if (!open) setTimeout(() => { if (!open && !tx.over) { tx.over = true; (tx.aborted ? tx.onabort : tx.oncomplete)?.(); } }, 0);
      });
      return req;
    };
    tx.objectStore = () => ({
      get: (k) => ask(async () => m.get(k)),
      getAll: (range) => ask(async () => sorted(m, range).map(([, v]) => v)),
      getAllKeys: (range) => ask(async () => sorted(m, range).map(([k]) => k)),
      put: (rec) => ask(async () => {
        writes.push(`${name} ${rec.key}`);
        const next = await stored(rec);
        for (const f of filesIn(m.get(rec.key))) f.alive = false; // the bug
        m.set(rec.key, next);
        return rec.key;
      }),
      delete: (k) => ask(async () => { for (const f of filesIn(m.get(k))) f.alive = false; m.delete(k); }),
      clear: () => ask(async () => m.clear()),
      openCursor: () => {
        const left = sorted(m), req = { result: null, onsuccess: null };
        const step = () => ask(async () => {
          const at = left.shift();
          req.result = at ? { key: at[0], value: at[1], delete: () => m.delete(at[0]), continue: step } : null;
          req.onsuccess?.({ target: req });
        });
        step();
        return req;
      },
    });
    return tx;
  }
  const db = { objectStoreNames: { contains: () => true }, transaction, close() {} };
  return {
    of, writes,
    // As if the bug had already struck before this version was installed.
    spoil: (name, key) => filesIn(of(name).get(key)).forEach((f) => { f.alive = false; }),
    indexedDB: { open() { const req = { result: db }; setTimeout(() => req.onsuccess?.(), 0); return req; } },
    IDBKeyRange: { bound: (lower, upper) => ({ lower, upper }) },
  };
}

// blob: links, read back by fetch as the browser does.
export function blobLinks() {
  const live = new Map();
  let n = 0;
  return {
    create: (blob) => { const url = `blob:test/${++n}`; live.set(url, blob); return url; },
    revoke: (url) => { live.delete(url); },
    async read(url) {
      const b = live.get(url);
      if (!b) throw new TypeError("Load failed");
      return new Blob([await b.arrayBuffer()], { type: b.type });
    },
  };
}
