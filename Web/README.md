# Market Grid — Web Application & Backend API

An **India-first financial terminal** for NSE & BSE equities, Nifty 50, Sensex, Bank Nifty, India VIX, macro indicators, Indian market news, and multi-currency portfolio tracking — with **US Stocks, European Stocks, and Crypto hidden by default** and available on demand whenever you turn them on or search them.

## Architecture

- **`shared/`** (`@openterminal/shared`): Unified dark/amber Bloomberg-style terminal theme tokens, India-first market visibility rules, ₹ INR (`Cr`/`Lakh`) & IST formatters, ticker utils, and technical indicators (SMA, EMA, VWAP, Bollinger Bands, RSI, MACD).
- **`server/`**: Express + TypeScript API serving both this Web app and the standalone `Android/` app:
  - Smart Indian symbol routing (`.NS`, `.BO`, `^NSEI`, `^BSESN`, `^NSEBANK`, `^INDIAVIX`, `USDINR=X`) bypassing Nasdaq API.
  - Pluggable `INDIA_DATA_PROVIDER` adapter (`public` default for local/personal dev; slots ready for licensed feeds like `truedata` / `broker-oauth`).
  - Data authenticity & drift verification (`GET /api/status/integrity`) + NSE Equity Bhavcopy CSV EOD reconciler.
- **`client/`**: Next.js 15 + React 19 + Tailwind CSS 4 desktop drag-and-drop terminal + responsive mobile-web tabbed layout + PWA manifest.

## Quick Start

```bash
cd Web
npm install
npm run dev
```

- **Web Terminal**: `http://localhost:3000`
- **API Health**: `http://localhost:4000/api/status`
- **Indian Data Authenticity Audit**: `http://localhost:4000/api/status/integrity`

### Running with the Android App

To let the Android Emulator (`10.0.2.2:4000`) or a physical Android phone on your Wi-Fi reach this API:

```bash
API_HOST=0.0.0.0 ALLOW_OPEN_LOCAL_MOBILE=1 npm run dev
```

*(For production / cloud deployments, set a strong `API_KEY` and remove `ALLOW_OPEN_LOCAL_MOBILE=1`.)*

## Scripts

- `npm run dev` — Start API + Web terminal concurrently
- `npm test` — Run backend Vitest unit tests (no network calls)
- `npm run build` — Build `shared`, `server`, and `client`
- `npm run lint` — Run Next.js ESLint

## Disclaimer

For personal, educational, and informational use only. Default public feeds are delayed/indicative and not SEBI-registered investment advice. For commercial public apps, configure an authorized NSE/BSE exchange data vendor (e.g., TrueData / Global Datafeeds) or user broker OAuth.
