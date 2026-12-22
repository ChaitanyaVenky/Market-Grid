<p align="center">
  <img src="docs/assets/market-grid-logo.png" alt="Market Grid Logo" width="112" height="112" />
</p>

<h1 align="center">Market Grid</h1>

<p align="center">
  <strong>Modern India-First Financial Market Terminal &amp; Cloud-Synced Portfolio Platform</strong><br/>
  Live NSE &amp; BSE equities, Nifty 50, Sensex, Bank Nifty, India VIX, US &amp; European equities, and 24&times;7 Crypto — available instantly on the Web, Android, and Windows.
</p>

<p align="center">
  <a href="https://marketgrid-one.vercel.app">
    <img src="https://img.shields.io/badge/Launch%20Live%20App-marketgrid--one.vercel.app-2563EB?style=for-the-badge&logo=vercel&logoColor=white" alt="Launch Market Grid Live" />
  </a>
  <a href="https://github.com/ChaitanyaVenky/Market-Grid/releases/latest">
    <img src="https://img.shields.io/badge/Release-v2.1.0-14B8A6?style=for-the-badge" alt="Release v2.1.0" />
  </a>
  <img src="https://img.shields.io/badge/Web-Next.js%2015-0F172A?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/Auth%20%26%20Sync-Firebase%20Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=0F172A" alt="Firebase Auth and Firestore" />
  <img src="https://img.shields.io/badge/Android-APK-3DDC84?style=for-the-badge&logo=android&logoColor=0F172A" alt="Android APK" />
  <img src="https://img.shields.io/badge/Windows-x64%20Installer-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Windows x64" />
</p>

---

## Try It Live (Zero Setup Required)

Open the live web platform directly in any browser:

> **Live URL:** [**https://marketgrid-one.vercel.app**](https://marketgrid-one.vercel.app)

- **Sign in with Google** on page load to automatically save and sync your **Watchlist**, **Portfolio Trades**, **Enabled Markets**, and **Workspace Layout** in Cloud Firestore so your data is ready every day across devices.
- **Guest Mode** is also supported for quick exploration (with a clear red banner reminding you that guest changes are temporary and cleared on page reload).

---

## Why Market Grid?

Most market terminals are either cluttered legacy interfaces or locked behind expensive subscriptions. **Market Grid** delivers an enterprise-grade, clean, fast, and inviting experience built around India's markets first while scaling seamlessly to global equities and crypto:

- **Enterprise UI with 1-Click Light & Dark Modes** — Redesigned for effortless readability with `Plus Jakarta Sans`, `Inter`, and tabular `JetBrains Mono`, airy `16px` bento cards, and instant switching between **Crisp Sunlit Light Mode** and **Deep Graphite Dark Mode** (including theme-aware candlestick charts).
- **India-First Market Desk** — Live NSE &amp; BSE quotes, **Nifty 50**, **BSE Sensex**, **Bank Nifty**, **Nifty IT**, **India VIX**, **USD/INR**, RBI policy rates, CPI inflation, and live Indian market headlines with native INR (`₹`, `Cr` / `Lakh`) and IST formatting.
- **Interactive Multi-Timeframe Charts** — Candlestick, bar, line, and area charts (`1D` to `MAX`) with technical overlays (**SMA 20/50/200**, **EMA 20**, **VWAP**, **Bollinger Bands**, **RSI**, **MACD**) and a floating OHLCV crosshair legend.
- **Google Sign-In &amp; Cloud Firestore Per-User Sync** — Strict owner-isolated Firestore rules (`users/{uid}`) keep every user's watchlist, market preferences, and portfolio holdings private and synced automatically.
- **Full Portfolio &amp; P&amp;L Tracking** — Log `BUY` / `SELL` transactions, inspect weighted-average cost, live market value, unrealized P&amp;L, and realized P&amp;L, or manage holdings in one click.
- **Customizable Modular Workspace** — Drag, resize, link/unlink, or add any of **15 specialized widgets** (`Chart`, `Quote & Stats`, `Watchlist`, `NSE Screener`, `Sector Heatmap`, `India News`, `Macro & Indices`, `F&O Options`, `Crypto Desk`, `Portfolio`, `Calendar`, `Daily Recap`, `AI Assist`, and more), plus a fast **`⌘K` Command Palette**.
- **Edge-Cached Serverless Architecture** — Runs all-in-one on **Vercel** with shared Edge CDN caching (`s-maxage`) on live market endpoints so hundreds of concurrent users get fast responses without tripping upstream feed rate limits.

---

## Downloads (Android &amp; Windows)

Prefer a native mobile or standalone desktop experience? Grab the pre-built packages from [**GitHub Releases**](https://github.com/ChaitanyaVenky/Market-Grid/releases/latest):

| Platform | Package | Highlights |
| :--- | :--- | :--- |
| **Web (Live)** | [**marketgrid-one.vercel.app**](https://marketgrid-one.vercel.app) | Instant access, Light &amp; Dark themes, Google Sign-In + Firestore cloud sync, Edge-cached live APIs |
| **Android** | `Market-Grid-v2.1.0-android.apk` | Native React Native / Expo app, Google Cloud Sign-In &amp; Firestore watchlist sync, offline HiDPI candlestick charts |
| **Windows (x64)** | `Market-Grid-Setup-2.1.0-win-x64.exe` | Self-contained desktop installer with native Google Sign-In, embedded API, SQLite storage, and Next.js terminal — zero Node.js required |

---

## Architecture Overview

```text
├── Web/
│   ├── client/          # Next.js 15 App Router Web Terminal (Vercel)
│   │   ├── app/         # Layout, Light/Dark theme, Serverless API bridge (/api/[...path])
│   │   ├── components/  # TopBar, Sidebar, Bento Workspace, AuthGate, 15 Market Widgets
│   │   └── lib/         # Firebase Auth, Cloud Firestore portfolio sync, Indicators
│   ├── server/          # Express Market Data Engine (Yahoo, TradingView NSE, FRED, ECB, CoinGecko, News)
│   │   └── src/serverless.ts  # Zero-SQLite pure-JS serverless entry for Vercel
│   ├── shared/          # Shared TypeScript types, INR/IST formatters, market helpers, theme tokens
│   ├── firebase.json    # Firebase Auth (Google Sign-In) & Firestore config
│   └── firestore.rules  # Owner-only per-user Firestore Security Rules
├── Android/             # Standalone React Native (Expo Router) Android app
├── Windows/             # Standalone Electron desktop wrapper + NSIS x64 installer builder
└── docs/assets/         # Brand assets
```

---

## Running Locally from Source

### 1. Web Terminal &amp; Local API

```bash
cd Web
npm install
npm run dev
```

- **Web UI:** `http://localhost:3000`
- **API Health:** `http://localhost:4000/api/status`
- **Unit Tests:** `npm test` (`27` Vitest tests across providers, cache, rate limiting, and integrity checks)

### 2. Android App

```bash
cd Android
npm install
npx expo prebuild --platform android
```

Build the release APK with Gradle (`android/gradlew assembleRelease`).

### 3. Windows Desktop Installer (`.exe`)

```bash
cd Web && npm install && npm run build
cd ../Windows && npm install && npm run build
```

Outputs `Windows/release/Market-Grid-Setup-2.1.0-win-x64.exe`.

---

## Disclaimer

For personal, educational, and informational use only. Default public market feeds are indicative/delayed and do not constitute SEBI-registered investment advice.
