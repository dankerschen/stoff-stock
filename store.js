// The data on this device (IndexedDB). It is the source of truth; the cloud is a copy.
import { stamp, mergeRemote, mergeImport, validRecord } from './core.js';

let db;
const records = new Map();           // id → record, mirrors the database
const listeners = new Set();

const done = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
const finished = tx => new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = tx.onerror = () => no(tx.error); });

export async function open() {
  const req = indexedDB.open('stoff-stock', 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore('records', { keyPath: 'id' });
    req.result.createObjectStore('meta');
  };
  db = await done(req);
  for (const r of await done(db.transaction('records').objectStore('records').getAll())) records.set(r.id, r);
}

async function write(list) {
  if (!list.length) return;
  const tx = db.transaction('records', 'readwrite');
  for (const r of list) tx.objectStore('records').put(r);
  await finished(tx);                // only update memory once the write really happened
  for (const r of list) records.set(r.id, r);
}

export const onLocalChange = fn => listeners.add(fn);
const changed = () => listeners.forEach(fn => fn());

export const newId = () => crypto.randomUUID ? crypto.randomUUID()
  : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

export const get = id => { const r = records.get(id); return r && !r.deleted ? r : null; };
export const all = type => [...records.values()].filter(r => r.type === type && !r.deleted);
export const count = () => [...records.values()].filter(r => !r.deleted && r.type !== 'photo').length;

/** Save new or changed records, and delete others, in one step. */
export async function save(changedRecords, deletedIds = []) {
  const out = changedRecords.map(r => ({ ...r, updatedAt: stamp(records.get(r.id)), deleted: false, dirty: 1 }));
  for (const id of deletedIds) {
    const old = records.get(id);
    if (old) out.push({ id, type: old.type, updatedAt: stamp(old), deleted: true, dirty: 1 });
  }
  await write(out);
  changed();
}

export const dirty = () => [...records.values()].filter(r => r.dirty);

export async function markClean(rec) {
  const now = records.get(rec.id);
  if (now && now.updatedAt === rec.updatedAt) await write([{ ...now, dirty: 0 }]);   // not edited meanwhile
}

export async function applyRemote(list) {
  const out = list.filter(validRecord).map(r => mergeRemote(records.get(r.id), r)).filter(Boolean);
  await write(out);
  return out.length;
}

export const markAllDirty = () => write([...records.values()].map(r => ({ ...r, dirty: 1 })));

export function exportData() {
  return {
    app: 'stoff-stock', version: 1, exported: new Date().toISOString(),
    records: [...records.values()].filter(r => !r.deleted).map(({ dirty, ...r }) => r),
  };
}

export async function importData(data) {
  if (data?.app !== 'stoff-stock' || !Array.isArray(data.records)) throw new Error('This is not a Stoff-Stock backup file.');
  const out = data.records.filter(validRecord).map(r => mergeImport(records.get(r.id), r)).filter(Boolean);
  await write(out);
  changed();
  return out.filter(r => r.type !== 'photo').length;
}

export async function erase() {
  const tx = db.transaction(['records', 'meta'], 'readwrite');
  tx.objectStore('records').clear();
  tx.objectStore('meta').clear();
  await finished(tx);
  records.clear();
}

export const getMeta = key => done(db.transaction('meta').objectStore('meta').get(key));
export async function setMeta(key, value) {
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put(value, key);
  await finished(tx);
}
