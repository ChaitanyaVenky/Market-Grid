import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { NextFunction, Request, Response } from "express";
import { dataDir } from "./db.js";

const keyFile = join(dataDir, ".api-key");

function resolveApiKey(): string {
  if (process.env.API_KEY) return process.env.API_KEY;
  if (existsSync(keyFile)) return readFileSync(keyFile, "utf8").trim();
  const generated = randomBytes(24).toString("hex");
  writeFileSync(keyFile, generated, { mode: 0o600 });
  return generated;
}

export const apiKey = resolveApiKey();

if (!process.env.API_KEY) {
  console.warn(
    `No API_KEY set — generated one and saved it to ${keyFile}. ` +
      "The bundled web app reads this file automatically for local use. " +
      "Set API_KEY explicitly for Android / LAN / cloud deployments."
  );
}

/**
 * Supports either `X-Api-Key: <key>` (Next.js proxy) or
 * `Authorization: Bearer <key>` (Android mobile app).
 * Also allows open local portfolio access when ALLOW_OPEN_LOCAL_MOBILE=1 for dev.
 */
export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  if (process.env.ALLOW_OPEN_LOCAL_MOBILE === "1") {
    next();
    return;
  }
  const headerKey = req.header("x-api-key") ?? "";
  const authHeader = req.header("authorization") ?? "";
  const bearerKey = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const provided = headerKey || bearerKey;

  const expected = Buffer.from(apiKey);
  const actual = Buffer.from(provided);
  if (actual.length === expected.length && timingSafeEqual(actual, expected)) {
    next();
    return;
  }
  res.status(401).json({ error: "missing or invalid X-Api-Key / Bearer token" });
}
