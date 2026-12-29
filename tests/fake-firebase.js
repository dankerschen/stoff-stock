// Stand-in for the Firebase libraries, for tests/sync.html. The "cloud" lives in localStorage.
const load = () => JSON.parse(localStorage.getItem('fakecloud') || '{}');
const keep = c => localStorage.setItem('fakecloud', JSON.stringify(c));
const stampObj = ms => ({ toMillis: () => ms });
let user = null, listener = () => {};

export const initializeApp = () => ({});
export const getAuth = () => ({});
export const onAuthStateChanged = (_, fn) => { listener = fn; fn(user); };
const enter = async (_, email) => { user = { uid: email.split('@')[0], email }; listener(user); };
export const signInWithEmailAndPassword = enter;
export const createUserWithEmailAndPassword = enter;
export class GoogleAuthProvider { setCustomParameters() {} }
export const signInWithPopup = async () => enter(null, 'google@x.lu');
export const sendPasswordResetEmail = async () => {};
export const signOut = async () => { user = null; listener(null); };

export const getFirestore = () => ({});
export const collection = (_, ...p) => p.join('/');
export const doc = (_, ...p) => p.join('/');
export const serverTimestamp = () => 'now';
export const Timestamp = { fromMillis: stampObj };
export async function setDoc(path, data) {
  const c = load();
  if (c[path] && data.updatedAt < c[path].updatedAt) throw new Error('permission-denied');
  c[path] = { ...data, syncedAt: Date.now() };
  keep(c);
}
export const where = (_, __, v) => ({ after: v.toMillis() });
export const orderBy = () => ({});
export const limit = n => ({ n });
export const startAfter = d => ({ start: d.id });
export const query = (col, ...parts) => Object.assign({ col }, ...parts);
export async function getDocsFromServer(q) {
  let docs = Object.entries(load()).filter(([p, d]) => p.startsWith(q.col + '/') && d.syncedAt > q.after)
    .sort((a, b) => a[1].syncedAt - b[1].syncedAt)
    .map(([p, d]) => ({ id: p.split('/').pop(), data: () => ({ ...d, syncedAt: stampObj(d.syncedAt) }) }));
  if (q.start) docs = docs.slice(docs.findIndex(d => d.id === q.start) + 1);
  docs = docs.slice(0, q.n);
  return { docs, empty: !docs.length, size: docs.length };
}
