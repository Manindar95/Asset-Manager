# ArthaLedger

Personal multi-asset portfolio tracker for 24K Gold, 999 Silver, cryptocurrencies, Indian NSE/BSE stocks, and global equities with live pricing, P&L tracking, target watchlist, and buy-opportunity radar.

## Prerequisites

- **Node.js 20+** (Node.js 22.6+ recommended for `npm start`)
- **npm** (or `bun`)
- A **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey) (only needed for the *Generate Brief* AI advisor in Buy Radar; live market prices, portfolio P&L, and technical buy radar work without it)

## Run Locally

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   Edit `.env`:
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   PORT="3000"
   ```

3. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser and sign in with Google.

## Production Build

```bash
npm run build
NODE_ENV=production npm start
```
*(On Windows PowerShell: `$env:NODE_ENV="production"; npm start`, or run `npx tsx server.ts` on Node 20.)*

## Notes

- **Firebase Auth & Firestore**: Pre-configured in `firebase-applet-config.json`. `localhost` is authorized by default in Firebase Authentication, so Google Sign-In works directly at `http://localhost:3000`.
- **Live Market Data**: Fetched server-side via Express (`/api/market/*`) with a 60-second in-memory cache.
