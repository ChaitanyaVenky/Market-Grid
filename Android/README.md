# Market Grid — Android App (React Native + Expo)

Standalone Android financial terminal sharing the exact dark/amber Bloomberg-style theme, India-first defaults, data authenticity auditing, and progressive disclosure of global markets (`US` / `EU` / `Crypto` hidden until enabled or searched) with the `Web/` platform.

*(Built with Expo Router + React Native so iOS support can be enabled later by simply adding `"ios"` to `app.json`.)*

## Features

- **Same Dark/Amber Terminal Theme as Web**: Pitch-black `#000000` canvas, `#0a0a0a` panels, `#ff9900` amber headers, `#00c853` / `#ff3d3d` price ticks, tabular monospace numbers, and live tick-flash animations.
- **India-First by Default**: Nifty 50, Sensex, Bank Nifty, India VIX, USD/INR, NSE OPEN/CLOSED (IST), ₹ INR Lakh/Crore formatting, NSE Stock Screener, India Daily Recap, and Indian business news.
- **Global Markets Hidden Until Requested**: US Stocks, European Stocks, and Crypto stay hidden until toggled ON in the **Settings** tab or searched directly in the global Search screen.
- **Interactive Candlestick Charting**: Full OHLCV candlesticks + volume + SMA 20 / EMA 50 / VWAP / RSI / MACD overlays across 1D → 5Y timeframes.
- **Data Authenticity Monitor**: Built-in cross-source drift audit (`/api/status/integrity`) + per-quote provenance badges (`NSE · 15M DELAY · IST` / `LIVE` / `EOD`).

## Quick Start

1. Start the backend API from the `Web/` folder so Android can reach it:
   ```bash
   cd ../Web
   API_HOST=0.0.0.0 ALLOW_OPEN_LOCAL_MOBILE=1 npm run dev
   ```
2. Install & run the Android app:
   ```bash
   cd ../Android
   npm install
   npm start
   ```
3. **API URL Configuration**:
   - **Android Emulator**: Works out of the box using `http://10.0.2.2:4000`.
   - **Physical Android Phone (Expo Go / APK)**: Open the **Settings** tab inside the app and set API URL to your computer's LAN IP (e.g., `http://192.168.1.10:4000`) or your deployed cloud server URL.

## Building an Android APK / Play Store AAB

```bash
npm install -g eas-cli
eas build --platform android --profile preview     # Installable .apk
eas build --platform android --profile production  # Play Store .aab
```
