# Chat App

A full-featured real-time 1-on-1 chat web application built with **React**, **Vite**, **Firebase (Authentication & Cloud Firestore)**, and **Cloudinary**.

---

## Features

### Authentication & Profiles
- **Email/Password Sign Up, Login & Password Reset** via Firebase Auth (`sendPasswordResetEmail` for forgot-password recovery).
- **Unique Username Reservation** enforced atomically with a Firestore transaction (`usernames/{username}`) and automatic Auth rollback if profile creation fails.
- **Route Guards & Session Loading** protecting `/chat` and `/profile`, plus lazy-loaded route bundles and a React `ErrorBoundary`.
- **Profile Setup & Editing** (`/profile`) with live image preview, object URL cleanup, and Cloudinary avatar upload.

### Discovery & Conversations
- **Debounced Prefix User Search** (`username >= query` / `<= query + "\uf8ff"`) alongside instant filtering of your existing chats.
- **Live Conversation List** ordered by most recent activity (`updatedAt`), showing unread count badges, `"You: ..."` last-message previews, and real-time online indicators.
- **One-Time Legacy Migration** automatically upgrades legacy `chats/{uid}.chatData` array entries into the `chats/{uid}/conversations/{chatId}` subcollection.

### Real-Time Messaging & Media
- **Subcollection Message History & Pagination** (`messages/{chatId}/items`) loading the latest 50 messages with **Load older messages** support (plus read fallback for legacy `messages` arrays).
- **Rich Message Actions**:
  - **Reply / Quote** messages with context previews
  - **Edit** your sent text messages (`edited` indicator)
  - **Soft Delete** your messages (`"This message was deleted"`)
  - **Emoji Reactions** (`👍`, `❤️`, `😂`, `😮`, `😢`, `🙏`) with per-user toggle and counts
- **Date Dividers & Message Grouping** (`Today`, `Yesterday`, formatted dates, and grouped consecutive bubbles).
- **Typing Indicator & Read Receipts** (`✓` / `✓✓`) synced via `messages/{chatId}` (`typing` and `readBy` maps).
- **Online / Last Seen Status** powered by an active-tab presence heartbeat (`lastSeen` updated every 60s and on visibility change).
- **Image Attachments & Captions**: stage PNG/JPEG/WebP/GIF files up to 5 MB with optional captions, upload spinner, and an **in-app Lightbox modal** (`Esc` to close, link to open original).
- **In-Chat Search** to filter messages inside the active conversation, plus `Escape` keyboard shortcuts to cancel replies, edits, staged images, or search.
- **Unread Tab Title & Browser Notifications** (`(N) Chat App` + Web Notifications when messages arrive in a background tab).

### Safety, Security & Responsiveness
- **Block / Unblock Users & Delete Chat** from the right info panel (`RightSidebar`), enforced both in the UI and server-side in `firestore.rules`.
- **Hardened Firestore Security Rules** ([firestore.rules](firestore.rules)) protecting user profiles, username reservations, conversation membership, message ownership, reaction-only updates by partners, and block checks.
- **Responsive Layout** across desktop (3-panel), tablet (`769px–960px` 2-panel with toggleable info panel), and mobile (`<= 768px` full-screen single-panel navigation with `100dvh` support).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI Library | React `^19.2.7`, React DOM `^19.2.7` |
| Routing | React Router DOM `^7.18.0` |
| Backend & Auth | Firebase `^12.15.0` (Auth + Cloud Firestore) |
| Media Storage | Cloudinary (unsigned browser upload API) |
| Notifications | React Toastify `^11.1.0` + Web Notifications API |
| Build & Lint | Vite `^8.1.0`, `@vitejs/plugin-react`, Oxlint `^1.69.0` |

---

## Project Structure

```text
chat-app/
├── public/
│   ├── _redirects                  # Netlify / Cloudflare Pages SPA fallback
│   ├── favicon.svg
│   └── icons.svg
├── src/
│   ├── assets/                     # App logos, icons, and bundled default avatar/background
│   ├── components/
│   │   ├── ChatBox/                # Active chat header, messages, actions, search & composer
│   │   ├── ImageModal/             # Fullscreen image lightbox modal
│   │   ├── LeftSidebar/            # User menu, debounced search & conversation list
│   │   ├── RightSidebar/           # Partner profile, shared media gallery, block/delete & logout
│   │   └── ErrorBoundary.jsx       # Top-level UI error fallback
│   ├── config/
│   │   ├── cloudinary.js           # Cloudinary upload helper (VITE_CLOUDINARY_*)
│   │   └── firebase.js             # Firebase init, signup, login, resetPassword & logout
│   ├── context/
│   │   └── AppContext.jsx          # Auth, live user/chat/partner sync, presence & notifications
│   ├── pages/
│   │   ├── Chat/                   # Responsive 3-panel chat workspace
│   │   ├── Login/                  # Sign up, Login & Reset Password page
│   │   └── ProfileUpdate/          # Avatar, display name & bio editor
│   ├── utils/
│   │   ├── formatTime.js           # Date labels, timestamps, online & last-seen formatters
│   │   └── notifications.js        # Browser notification permission & trigger helpers
│   ├── App.jsx                     # Route guards, ErrorBoundary & lazy-loaded pages
│   ├── index.css                   # Global styles, scrollbar hiding & loading/error states
│   └── main.jsx                    # BrowserRouter + AppContextProvider entry
├── .env.example                    # Optional environment variable template
├── .firebaserc                     # Default Firebase project alias
├── .oxlintrc.json                  # Oxlint configuration
├── firebase.json                   # Firebase Hosting & Firestore rules config
├── firestore.rules                 # Cloud Firestore Security Rules
├── index.html                      # Document metadata, Poppins font & root mount
├── package.json
├── vercel.json                     # Vercel SPA rewrite configuration
└── vite.config.js
```

---

## Routes

| Path | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Sign up, Login, and Password Reset (`Login.jsx`) |
| `/profile` | Authenticated | Set up or edit avatar, display name, and bio (`ProfileUpdate.jsx`) |
| `/chat` | Authenticated | Main chat workspace (`Chat.jsx`) |
| `*` | Fallback | Redirects to `/chat` if signed in, otherwise `/` |

---

## Firestore Data Model

- `users/{uid}` — `{ id, username, email, name, avatar, bio, blockedUsers, lastSeen }`
- `usernames/{username}` — `{ uid, createdAt }` (guarantees unique lowercase usernames)
- `chats/{uid}/conversations/{chatId}` — `{ messageId, rId, lastMessage, lastSenderId, updatedAt, unreadCount, messageSeen }`
- `messages/{chatId}` — `{ users: [uid1, uid2], createdAt, typing: { [uid]: timestamp }, readBy: { [uid]: timestamp } }`
- `messages/{chatId}/items/{messageId}` — `{ sId, text, image, createdAt, clientCreatedAt, replyTo, reactions, deleted, editedAt }`

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
   *(On Windows PowerShell if script execution policy blocks `npm.ps1`, use `npm.cmd` instead of `npm`.)*

2. **Configure environment variables (optional):**
   Copy `.env.example` to `.env` and fill in your Firebase and Cloudinary credentials (falls back to the values in `src/config/firebase.js` and `src/config/cloudinary.js` if omitted):
   ```env
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_STORAGE_BUCKET=
   VITE_FIREBASE_MESSAGING_SENDER_ID=
   VITE_FIREBASE_APP_ID=
   VITE_CLOUDINARY_CLOUD_NAME=
   VITE_CLOUDINARY_UPLOAD_PRESET=
   ```

3. **Firebase Console setup:**
   - Enable **Email/Password** under **Authentication → Sign-in method**.
   - Publish the contents of [firestore.rules](firestore.rules) under **Firestore Database → Rules**.

4. **Cloudinary setup:**
   - Create or verify an **Unsigned** upload preset matching `VITE_CLOUDINARY_UPLOAD_PRESET` (default `chat_app_avatars`).
   - Restrict **Allowed formats** to `jpg,png,webp,gif` in your preset settings.

5. **Run the development server:**
   ```bash
   npm run dev
   ```

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with HMR |
| `npm run lint` | Run Oxlint across `src/` |
| `npm run build` | Build production bundle into `dist/` |
| `npm run preview` | Preview the production `dist/` build locally |

---

## Deployment

### Option 1: Firebase Hosting (Recommended)
1. Install Firebase CLI and sign in:
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
2. Update `.firebaserc` if using a different Firebase project ID.
3. Build and deploy both the app and Firestore rules:
   ```bash
   npm run build
   firebase deploy
   ```

### Option 2: Vercel or Netlify
1. Push the repository to GitHub and import it into **Vercel** (`vercel.json` is preconfigured) or **Netlify** (`public/_redirects` is preconfigured).
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
2. Add your `VITE_*` environment variables if using custom Firebase/Cloudinary projects.
3. Add your live domain under **Firebase Console → Authentication → Settings → Authorized domains**.
