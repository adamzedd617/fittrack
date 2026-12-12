# Firebase Hosting Setup — FitTrack

Deploy FitTrack to Firebase Hosting (free Spark plan: 10 GB storage, 360 MB/day transfer — far beyond what this app needs).

## One-time setup (~5 minutes)

**1. Create a Firebase project** (free):
- Go to https://console.firebase.google.com → **Add project** → name it `fittrack` (or anything)
- No need to enable Google Analytics

**2. Install the Firebase CLI** (requires Node.js):
```bash
npm install -g firebase-tools
```

**3. Log in with your Google account** (opens a browser):
```bash
firebase login
```

**4. Link this folder to your project** (choose the project you created):
```bash
firebase use --add
```
This writes the real project ID into `.firebaserc`.

## Deploy

From this folder:
```bash
firebase deploy --only hosting
```

Your app goes live at:
```
https://YOUR_PROJECT_ID.web.app
```

Every time you change files, commit and run `firebase deploy` again. You can also wire this into GitHub Actions for auto-deploy on push.

## What's in this folder

| File | Purpose |
|---|---|
| `firebase.json` | Hosting + Firestore configuration |
| `.firebaserc` | Your project ID (replace the placeholder) |
| `firestore.rules` | Security rules: each signed-in user can only touch their own data |

## Optional: Firestore cloud sync

`firestore.rules` is already written for the future cloud-sync upgrade:
each user's full app state lives at `/users/{uid}/state`, readable and writable
only by that account. Enable Firestore in the console (Build → Firestore
Database → Create database → production mode) when you're ready to turn sync on.

## Cost

Hosting on the Spark (free) plan: **$0** for this app. Billing only starts if
you outgrow 10 GB stored / 360 MB per day transferred, which a personal
fitness tracker will not.
