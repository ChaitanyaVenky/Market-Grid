import express from "express";
import cors from "cors";
import { marketRouter } from "./routes/market.js";
import { portfolioRouter } from "./routes/portfolio.js";
import { aiRouter } from "./routes/ai.js";
import { allStats } from "./providers/registry.js";
import { requireApiKey } from "./auth.js";
import { rateLimit } from "./rateLimit.js";
import { cached } from "./cache.js";
import { runIndiaIntegrityCheck } from "./verification/integrity.js";
import { activeIndiaProviderMode } from "./providers/india.js";

const app = express();

if (process.env.TRUST_PROXY === "1") {
  app.set("trust proxy", 1);
}

// Allow configured web origins + native mobile apps (no Origin header)
const allowedOrigins = (process.env.WEB_ORIGIN ?? "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes("*")) {
        cb(null, true);
      } else {
        cb(null, false);
      }
    },
  })
);
app.use(express.json());

app.use("/api", rateLimit({ windowMs: 60_000, max: 240 }), marketRouter);
app.use("/api/portfolios", requireApiKey, portfolioRouter);
app.use("/api/ai", requireApiKey, rateLimit({ windowMs: 60_000, max: 10 }), aiRouter);

app.get("/api/status", (_req, res) => {
  res.json({
    ok: true,
    time: new Date().toISOString(),
    defaultMarket: "in",
    indiaProviderMode: activeIndiaProviderMode(),
    providers: allStats(),
    ai: Boolean(process.env.ANTHROPIC_API_KEY),
  });
});

app.get("/api/status/integrity", async (_req, res) => {
  try {
    const report = await cached("integrity:india", 120_000, () => runIndiaIntegrityCheck());
    res.json(report);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "integrity check failed" });
  }
});

const PORT = Number(process.env.API_PORT ?? 4000);
const HOST = process.env.API_HOST ?? "127.0.0.1";
app.listen(PORT, HOST, () => {
  console.log(`Market Grid India-First API listening on http://${HOST}:${PORT}`);

  // Background cache warm-up so mobile & web clients receive instant data without waiting on upstream feeds
  const warmUp = async () => {
    const base = `http://127.0.0.1:${PORT}`;
    const paths = [
      "/api/macro?region=in",
      "/api/recap?market=in",
      "/api/quotes?symbols=RELIANCE.NS,TCS.NS,HDFCBANK.NS,INFY.NS,ICICIBANK.NS,SBIN.NS,BHARTIARTL.NS,ITC.NS,BTC,ETH,SOL",
      "/api/screener?market=in",
      "/api/status/integrity",
    ];
    await Promise.allSettled(paths.map((p) => fetch(base + p)));
  };
  setTimeout(warmUp, 1_500);
  setInterval(warmUp, 45_000).unref();
});
