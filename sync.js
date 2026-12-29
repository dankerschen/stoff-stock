// Login and cloud backup (Firebase). Loaded only when firebase-config.js holds a config;
// the rest of the app never waits for it.
//
// Cloud layout: users/{uid}/records/{id} = { type, updatedAt, deleted, json, syncedAt }
// syncedAt is the server's clock and tells a device what it has not seen yet.
import * as store from './store.js';

const PAGE = 20;   // photos make records large
const BASE = 'https://www.gstatic.com/firebasejs/10.12.2/';

export const state = { available: false, user: null, status: '', error: '', lastSync: null };
let A, F, auth, db, onChange = () => {}, running = false, again = false, timer;

const set = patch => { Object.assign(state, patch); onChange(); };

export async function init(config, notify) {
  onChange = notify;
  if (!config) return set({ status: 'off' });
  if (location.protocol === 'file:') return set({ status: 'off' });
  try {
    const [app, a, f] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${BASE}firebase-${n}.js`)));
    A = a; F = f;
    const fb = app.initializeApp(config);
    auth = A.getAuth(fb);
    db = F.getFirestore(fb);
  } catch (e) {
    console.warn('Cloud unavailable', e);
    return set({ error: 'Login could not load (offline?). Your data is safe on this device.' });
  }
  set({ available: true, error: '' });
  A.onAuthStateChanged(auth, onUser);
  store.onLocalChange(() => schedule(2000));
  addEventListener('online', () => schedule(500));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && schedule(500));
}

async function onUser(user) {
  if (!user) return set({ user: null, status: '', lastSync: null });
  const owner = await store.getMeta('owner');
  if (owner && owner !== user.uid) {
    if (store.count() && !confirm(`This device holds data from another account.\n\nAdd it to ${user.email}? Cancel signs you out and changes nothing.`)) {
      return A.signOut(auth);
    }
    await store.markAllDirty();
  }
  await store.setMeta('owner', user.uid);
  set({ user: { uid: user.uid, email: user.email }, lastSync: await store.getMeta('lastSync:' + user.uid) || null });
  schedule(0);
}

export const signIn = (email, password) => A.signInWithEmailAndPassword(auth, email, password);
export const signUp = (email, password) => A.createUserWithEmailAndPassword(auth, email, password);
// Must run directly from a tap, or the browser blocks the Google window.
export function signInGoogle() {
  const provider = new A.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return A.signInWithPopup(auth, provider);
}
export const resetPassword = email => A.sendPasswordResetEmail(auth, email);
export const signOut = () => A.signOut(auth);

function schedule(delay) {
  if (!state.user) return;
  clearTimeout(timer);
  timer = setTimeout(syncNow, delay);
}

export async function syncNow() {
  if (!state.user) return;
  if (running) { again = true; return; }
  if (!navigator.onLine) return set({ status: 'offline' });
  running = true;
  const uid = state.user.uid;
  set({ status: 'syncing', error: '' });
  try {
    const received = await pull(uid);
    const failed = await push(uid);
    if (failed) throw new Error(`${failed} item(s) could not be uploaded. They will be retried.`);
    const now = Date.now();
    await store.setMeta('lastSync:' + uid, now);
    set({ status: 'ok', lastSync: now, received });
  } catch (e) {
    console.warn('Sync failed', e);
    set({ status: 'error', error: e.message });
  }
  running = false;
  if (again) { again = false; schedule(500); }
}

async function pull(uid) {
  const col = F.collection(db, 'users', uid, 'records');
  const cursor = await store.getMeta('cursor:' + uid) || 0;
  // Look back one minute so writes that landed out of order are not missed.
  const since = F.Timestamp.fromMillis(Math.max(0, cursor - 60000));
  let last = null, total = 0, newest = cursor;
  // Signing out or erasing mid-sync must not leave a cursor behind without the records.
  const stillHere = () => state.user?.uid === uid;
  for (;;) {
    const parts = [F.where('syncedAt', '>', since), F.orderBy('syncedAt'), F.limit(PAGE)];
    if (last) parts.push(F.startAfter(last));
    const snap = await withTimeout(F.getDocsFromServer(F.query(col, ...parts)), 60000);
    if (snap.empty || !stillHere()) break;
    const list = snap.docs.map(d => {
      const x = d.data();
      newest = Math.max(newest, x.syncedAt.toMillis());
      const body = x.deleted ? {} : JSON.parse(x.json);
      return { ...body, id: d.id, type: x.type, updatedAt: x.updatedAt, deleted: x.deleted };
    });
    total += await store.applyRemote(list);
    if (!stillHere()) break;
    await store.setMeta('cursor:' + uid, newest);   // an interrupted restore carries on from here
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < PAGE) break;
  }
  return total;
}

async function push(uid) {
  let failed = 0;
  for (const rec of store.dirty()) {
    if (state.user?.uid !== uid) break;
    const { id, type, updatedAt, deleted, dirty, ...body } = rec;
    try {
      // The security rules refuse to replace a newer cloud version with an older one.
      await withTimeout(F.setDoc(F.doc(db, 'users', uid, 'records', id), {
        type, updatedAt, deleted: !!deleted, json: deleted ? '' : JSON.stringify(body), syncedAt: F.serverTimestamp(),
      }));
      await store.markClean(rec);
    } catch (e) {
      console.warn('Upload failed', id, e);
      failed++;
      if (e.message === 'timeout') break;
    }
  }
  return failed;
}

const withTimeout = (p, ms = 30000) =>
  Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
