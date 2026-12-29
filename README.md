# Stoff-Stock

A private sewing manager for iPhone, built as a web app you add to the Home Screen.

- **Fabrics:** photos, total m and m², filter by type, search, folders, archive
- **Other:** haberdashery, patterns and files
- **Projects:** status, deadline, task checklist, links to stock and lists, photos, notes
- **Notes:** measurements per person with how-to drawings, shopping lists, material lists, notes
- **Backup:** backup file, and optional login with cloud sync

No social features, ads or tracking.

## 1. Online (GitHub Pages)

The app is live at <https://dankerschen.github.io/stoff-stock/>, published from the `main` branch of <https://github.com/dankerschen/stoff-stock>. A pushed change is online after a minute or two.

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
3. **Authentication → Sign-in method:** enable **Email/Password**, and **Google** if you want the Google button (pick a support e-mail when asked).
4. **Authentication → Settings → Authorized domains:** add `dankerschen.github.io`.
5. **Firestore Database → Create database**, production mode, a location near you.
6. **Firestore → Rules:** paste the contents of `firestore.rules` and **Publish**.
7. Commit and push the changed `firebase-config.js`.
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
