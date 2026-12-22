<p align="center">
  <img src="docs/assets/market-grid-logo.png" alt="Market Grid Logo" width="128" height="128" />
</p>

<h1 align="center">Market Grid</h1>

<p align="center">
  <strong>India-first financial market terminal &amp; portfolio platform for Android, Windows, and Web.</strong><br/>
  Live NSE &amp; BSE equities, Nifty 50, Sensex, Bank Nifty, India VIX, US &amp; European equities, and 24&times;7 Crypto — designed with the Sovereign Obsidian &amp; Molten Gold theme.
</p>

<p align="center">
  <a href="https://marketgrid-one.vercel.app">
    <img src="https://img.shields.io/badge/Live%20Web%20Terminal-marketgrid--one.vercel.app-10E3A0?style=for-the-badge&logo=vercel&logoColor=080B12" alt="Live Web Terminal" />
  </a>
  <a href="https://github.com/ChaitanyaVenky/Market-Grid/releases/latest">
    <img src="https://img.shields.io/badge/Release-v1.0.0-F5B041?style=for-the-badge" alt="Release v1.0.0" />
  </a>
  <img src="https://img.shields.io/badge/Android-APK-00E676?style=for-the-badge&logo=android&logoColor=06080C" alt="Android APK" />
  <img src="https://img.shields.io/badge/Windows-x64%20Installer-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Windows x64" />
  <img src="https://img.shields.io/badge/Web-Next.js%2015-111827?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Web Next.js 15" />
</p>

<p align="center">
  <strong>Live Web App:</strong> <a href="https://marketgrid-one.vercel.app">https://marketgrid-one.vercel.app</a> (Google Sign-In + Cloud Firestore sync enabled)
</p>

---

## Downloads

Grab the latest pre-built binaries from [**GitHub Releases**](https://github.com/ChaitanyaVenky/Market-Grid/releases/latest):

| Platform | Package | Highlights |
| :--- | :--- | :--- |
| **Android** | `Market-Grid-v1.0.0-android.apk` | Native React Native / Expo app, offline HiDPI candlestick charts, universal watchlist &amp; portfolio CRUD |
| **Windows (x64)** | `Market-Grid-Setup-1.0.0-win-x64.exe` | Self-contained desktop installer with embedded API, SQLite storage, and Next.js terminal — zero Node.js required |

---

## Highlights

- **India-First Market Desk** — NSE &amp; BSE equities, Nifty 50, Sensex, Bank Nifty, India VIX, USD/INR, macro overview, and Indian market headlines with INR (`₹`, `Cr` / `Lakh`) &amp; IST formatting.
- **Customizable Markets &amp; Coins** — Choose India, US, Europe, and/or Crypto on first launch or anytime in Settings, and pick exactly which crypto assets to track.
- **Offline HiDPI Candlestick Charts** — Zero-CDN HTML5 Canvas candlestick charts on Android (interactive touch crosshair, SMA 20, EMA 50, VWAP, multi-timeframe switching) and Lightweight Charts on Desktop/Web.
- **Universal Watchlist CRUD** — Add or remove Indian stocks, indices, US stocks, European equities, and Crypto from Search, Watchlist, or Symbol Detail.
- **Full Portfolio CRUD** — Log buys/sells, edit or delete individual transactions, or remove holdings with live multi-currency P&amp;L and SQLite persistence.
- **Standalone Windows Desktop App** — Double-click `Market Grid` on Windows 10/11; an embedded local API &amp; terminal engine starts silently in the background and shuts down cleanly on exit.

---

## Repository Structure

```text
├── Web/          # Shared theme/domain package, Express + SQLite API, and Next.js 15 Web Terminal
├── Android/      # Standalone React Native (Expo Router) Android app
├── Windows/      # Standalone Electron desktop wrapper + NSIS Windows x64 installer builder
└── docs/assets/  # Brand assets
```

---

## Building from Source

### 1. Web Terminal &amp; Backend API

```bash
cd Web
npm install
npm run dev
```

- Web UI: `http://localhost:3000`
- API Health: `http://localhost:4000/api/status`
- Tests: `npm test` (27 Vitest unit tests)

### 2. Android App

```bash
cd Android
npm install
npx expo prebuild --platform android
```

Set `EXPO_PUBLIC_API_URL` in `Android/.env` (see [`.env.example`](./.env.example)), then build the release APK with Gradle (`android/gradlew assembleRelease`).

### 3. Windows Desktop Installer (`.exe`)

```bash
cd Web && npm install && npm run build
cd ../Windows && npm install && npm run build
```

Outputs `Windows/release/Market-Grid-Setup-1.0.0-win-x64.exe`.

---

## Disclaimer

For personal, educational, and informational use only. Default public market feeds are indicative/delayed and do not constitute SEBI-registered investment advice.
