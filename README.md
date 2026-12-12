# Chat App

A real-time 1-on-1 chat application built with **React**, **Vite**, **Firebase (Auth + Firestore)**, and **Cloudinary**.

## Features

- Email/password authentication, unique username registration, and password reset
- Profile setup and editing with Cloudinary image uploads
- Debounced prefix user search and live conversation filtering
- Real-time messaging with pagination, date dividers, message grouping, and read receipts (`✓✓`)
- Typing indicators, online / last-seen presence, unread counts, and browser notifications
- Message reply, edit, soft-delete, emoji reactions, in-chat search, image captions, and lightbox modal
- User block/unblock and conversation removal with Firestore Security Rules
- Responsive desktop, tablet, and mobile layouts

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Firebase and Cloudinary values (optional if using defaults in `src/config/`).
3. Publish `firestore.rules` in your Firebase Console under **Firestore Database → Rules**.
4. Start the dev server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — start Vite development server
- `npm run lint` — run `oxlint`
- `npm run build` — build production bundle into `dist/`
- `npm run preview` — preview production build locally
