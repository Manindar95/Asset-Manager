# Nidhi Kanakku

Personal multi-asset portfolio tracker for 24K Gold, 999 Silver, cryptocurrencies, Indian NSE/BSE stocks, and global equities with live pricing, P&L tracking, target watchlist, and buy-opportunity radar.

## Prerequisites

- **Node.js 20+** (Node.js 22.6+ recommended for `npm start`)
- **npm** (or `bun`)
- A **Firebase Project** (Firestore + Firebase Authentication with Google Sign-In enabled)
- A **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey) (only needed for the *Generate Brief* AI advisor in Buy Radar; live market prices, portfolio P&L, and technical buy radar work without it)

## Run Locally

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your Firebase web credentials and optional Gemini API key:
   ```bash
   cp .env.example .env
   ```
   Edit `.env`:
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   PORT="3000"

   VITE_FIREBASE_API_KEY="your_firebase_api_key"
   VITE_FIREBASE_AUTH_DOMAIN="your_project.firebaseapp.com"
   VITE_FIREBASE_PROJECT_ID="your_project_id"
   VITE_FIREBASE_STORAGE_BUCKET="your_project.firebasestorage.app"
   VITE_FIREBASE_MESSAGING_SENDER_ID="your_sender_id"
   VITE_FIREBASE_APP_ID="your_app_id"
   VITE_FIREBASE_FIRESTORE_DATABASE_ID="your_database_id"
   ```
   *(Alternatively, populate `firebase-applet-config.json` locally and keep it untracked.)*

3. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser and sign in.

## Production Build

```bash
npm run build
NODE_ENV=production npm start
```
*(On Windows PowerShell: `$env:NODE_ENV="production"; npm start`, or run `npx tsx server.ts` on Node 20.)*

## Notes

- **Firebase Auth & Firestore**: Configured via `VITE_FIREBASE_*` environment variables (or `firebase-applet-config.json`). Ensure `localhost` is listed under Authorized Domains in Firebase Authentication.
- **Live Market Data**: Fetched server-side via Express (`/api/market/*`) with a 60-second in-memory cache.
