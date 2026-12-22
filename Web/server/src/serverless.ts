import express, { type Express } from "express";
import { marketRouter } from "./routes/market.js";
import { allStats } from "./providers/registry.js";
import { cached } from "./cache.js";
import { runIndiaIntegrityCheck } from "./verification/integrity.js";
import { activeIndiaProviderMode } from "./providers/india.js";

let appInstance: Express | null = null;

/**
 * Pure-JS serverless Express app for Vercel / Next.js Route Handlers.
 * Excludes SQLite-backed portfolio routes (handled via Cloud Firestore / localStorage in cloud mode)
 * so zero native binaries are required on serverless runtimes.
 */
export function getServerlessApp(): Express {
  if (appInstance) return appInstance;

  const app = express();
  app.use(express.json());

  app.use("/api", marketRouter);

  app.get("/api/status", (_req, res) => {
    res.json({
      ok: true,
      mode: "serverless",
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

  appInstance = app;
  return app;
}
