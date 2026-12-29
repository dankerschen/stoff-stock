# Stoff-Stock

A private sewing manager for iPhone, built as a web app you add to the Home Screen.

- **Stock:** fabrics (with total m and m²), haberdashery, patterns, files; photos, search, folders, archive
- **Projects:** status, deadline, task checklist, links to stock and lists, photos, notes
- **Notes:** measurements per person with how-to drawings, shopping lists, material lists, notes
- **Backup:** backup file, and optional login with cloud sync

No social features, ads or tracking.

## 1. Put it online (GitHub Pages)

An iPhone needs an `https` address. Same steps as for Chordsmith:

1. On <https://github.com> create a new **public** repository, e.g. `stoff-stock`.
2. **Add file → Upload files**: `index.html`, `app.js`, `core.js`, `store.js`, `sync.js`, `measure.js`, `sw.js`, `firebase-config.js`, `manifest.webmanifest` and the whole `icons` folder.
3. **Settings → Pages → Deploy from a branch**, branch `main`, folder `/ (root)`.
4. The app is then at `https://<your-username>.github.io/stoff-stock/`.

Your sewing data is **not** in the repository. It stays on your phone and, if you turn sync on, in your own Firebase project.

## 2. Install on the iPhone

Open the address in Safari → **Share → Add to Home Screen**. Do this **before** entering data, and always use the Home Screen icon: Safari and the installed app can keep separate data.

## 3. Turn on login and sync

Use a new Firebase project, separate from Chordsmith, so the two sets of rules don't collide.

1. <https://console.firebase.google.com> → **Create a project** (Analytics not needed).
2. Add a **web app** (`</>` icon). Copy the `firebaseConfig` object into `firebase-config.js` in place of `null`:
   ```js
   window.FIREBASE_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", storageBucket: "...", messagingSenderId: "...", appId: "..." };
   ```
3. **Authentication → Sign-in method:** enable **Email/Password**.
4. **Authentication → Settings → Authorized domains:** add `<your-username>.github.io`.
5. **Firestore Database → Create database**, production mode, a location near you.
6. **Firestore → Rules:** paste the contents of `firestore.rules` and **Publish**.
7. Upload the changed `firebase-config.js` to GitHub.
8. In the app: **Backup → Create account**.

The config values are safe to publish; the rules keep each account's data private. Anyone who finds the address could create their own (empty) account. Once yours exists you can stop that under **Authentication → Settings → User actions** by turning off sign-up.

Photos are shrunk to under about 300 KB each and stored in the database, so no paid file storage is needed. The free plan's 1 GB holds a few thousand photos.

## Check that backup really works

After setting up: add an item with a photo, tap **Sync now**, then open the address on a computer and sign in. The item and photo should appear. Also save a backup file now and then (**Backup → Save backup file**).

## For development

- Run locally: `python -m http.server 8765 --bind 127.0.0.1`
- Tests: `npm test`
- `tests/sync.html` runs the app against a fake cloud (served locally).
- When you add a file to the app, add it to the list in `sw.js`.
