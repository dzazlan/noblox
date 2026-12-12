// Local saves in IndexedDB (falls back to memory if storage is blocked).
const DB = 'little-worlds', STORE = 'kv';
let dbp = null;
const mem = new Map();

function open() {
  if (dbp) return dbp;
  dbp = new Promise(res => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
      r.onblocked = () => res(null);
    } catch { res(null); }
  });
  return dbp;
}

export async function load(key, fallback) {
  const db = await open();
  if (!db) return mem.has(key) ? mem.get(key) : fallback;
  return new Promise(res => {
    try {
      const rq = db.transaction(STORE).objectStore(STORE).get(key);
      rq.onsuccess = () => res(rq.result === undefined ? fallback : rq.result);
      rq.onerror = () => res(fallback);
    } catch { res(fallback); }
  });
}

export async function save(key, value) {
  const db = await open();
  if (!db) { mem.set(key, value); return; }
  return new Promise(res => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => res(); tx.onerror = () => res();
    } catch { res(); }
  });
}

export async function remove(key) {
  const db = await open();
  if (!db) { mem.delete(key); return; }
  return new Promise(res => {
    try { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); tx.oncomplete = () => res(); tx.onerror = () => res(); } catch { res(); }
  });
}

export const DEFAULT_PROFILE = {
  name: 'Player',
  avatar: { skin: '#f5c99b', shirt: '#2b2f3a', pants: '#1c1f26', hair: 'swoop', hairColor: '#7a4a22', shoes: '#f2f2f2', crown: false },
  settings: { difficulty: 'normal', scare: 'gentle', volume: 0.8, sensitivity: 1, playLimit: 0, friendly: 2 },
};
export const DEFAULT_PROGRESS = { completed: {}, secret: false, cheeseTotal: 0 };

// State (Sets) <-> plain object for storage
export const packState = s => ({
  cheese: [...s.cheese], items: [...s.items], opened: [...s.opened], flags: [...s.flags],
  taken: [...s.taken], cluesSeen: [...s.cluesSeen], searched: [...s.searched], checkpoint: s.checkpoint, time: s.time || 0,
});
export const unpackState = o => ({
  cheese: new Set(o.cheese), items: new Set(o.items), opened: new Set(o.opened), flags: new Set(o.flags),
  taken: new Set(o.taken), cluesSeen: new Set(o.cluesSeen), searched: new Set(o.searched), checkpoint: o.checkpoint, time: o.time || 0, done: false,
});
