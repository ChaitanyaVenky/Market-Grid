import { NextRequest, NextResponse } from "next/server";
import { Readable } from "stream";
import { IncomingMessage, ServerResponse } from "http";
import { Socket } from "net";
import { getApiKey } from "@/lib/api-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function runServerlessExpress(req: NextRequest, path: string[]): Promise<NextResponse> {
  // Dynamically import the pure-JS Express serverless app (no SQLite dependency)
  const { getServerlessApp } = await import("@openterminal/server-serverless");
  const app = getServerlessApp();

  const urlPath = `/api/${path.join("/")}${req.nextUrl.search}`;
  const hasBody = req.method !== "GET" && req.method !== "HEAD" && req.method !== "DELETE";
  const bodyBuf = hasBody ? Buffer.from(await req.arrayBuffer()) : Buffer.alloc(0);

  return new Promise<NextResponse>((resolve, reject) => {
    const socket = new Socket();
    const incoming = new IncomingMessage(socket);
    incoming.method = req.method;
    incoming.url = urlPath;
    incoming.headers = {};
    req.headers.forEach((v, k) => {
      incoming.headers[k.toLowerCase()] = v;
    });
    if (bodyBuf.length > 0) {
      incoming.headers["content-length"] = String(bodyBuf.length);
    }

    // Feed request body into IncomingMessage stream
    const stream = Readable.from(bodyBuf.length > 0 ? [bodyBuf] : []);
    stream.on("data", (chunk) => incoming.push(chunk));
    stream.on("end", () => incoming.push(null));

    const chunks: Buffer[] = [];
    const res = new ServerResponse(incoming);

    const origWrite = res.write.bind(res);
    res.write = ((chunk: unknown, encoding?: unknown, cb?: unknown) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === "string" ? (encoding as BufferEncoding) : "utf8"));
      }
      if (typeof encoding === "function") encoding();
      else if (typeof cb === "function") cb();
      return true;
    }) as typeof res.write;

    const origEnd = res.end.bind(res);
    res.end = ((chunk?: unknown, encoding?: unknown, cb?: unknown) => {
      if (chunk && typeof chunk !== "function") {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === "string" ? (encoding as BufferEncoding) : "utf8"));
      }
      const headers = new Headers();
      const rawHeaders = res.getHeaders();
      for (const [k, v] of Object.entries(rawHeaders)) {
        if (v === undefined) continue;
        if (Array.isArray(v)) headers.set(k, v.join(", "));
        else headers.set(k, String(v));
      }
      if (!headers.has("content-type")) {
        headers.set("content-type", "application/json");
      }
      // Edge CDN caching on GET market data routes to protect upstream feeds under high concurrency
      if (req.method === "GET" && res.statusCode >= 200 && res.statusCode < 300) {
        const isLiveQuote = path[0] === "quotes" || path[0] === "macro";
        headers.set(
          "cache-control",
          isLiveQuote
            ? "public, s-maxage=12, stale-while-revalidate=30"
            : "public, s-maxage=60, stale-while-revalidate=120"
        );
      }

      const finalBody = res.statusCode === 204 ? null : Buffer.concat(chunks);
      resolve(new NextResponse(finalBody, { status: res.statusCode || 200, headers }));
      if (typeof chunk === "function") chunk();
      else if (typeof encoding === "function") encoding();
      else if (typeof cb === "function") cb();
      return res;
    }) as typeof res.end;

    // Prevent unused warnings
    void origWrite;
    void origEnd;

    app(incoming, res, (err?: unknown) => {
      if (err) {
        reject(err);
      } else {
        resolve(NextResponse.json({ error: "Not found" }, { status: 404 }));
      }
    });
  });
}

async function proxy(req: NextRequest, path: string[]): Promise<NextResponse> {
  const useServerless =
    !process.env.API_URL && (process.env.VERCEL === "1" || process.env.SERVERLESS_API === "1");

  if (useServerless) {
    return runServerlessExpress(req, path);
  }

  const apiUrl = process.env.API_URL ?? "http://127.0.0.1:4000";
  const url = `${apiUrl}/api/${path.join("/")}${req.nextUrl.search}`;
  const apiKey = getApiKey();

  const headers = new Headers();
  const contentType = req.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  if (apiKey) headers.set("x-api-key", apiKey);
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);

  const hasBody = req.method !== "GET" && req.method !== "HEAD" && req.method !== "DELETE";

  const upstream = await fetch(url, {
    method: req.method,
    headers,
    body: hasBody ? await req.text() : undefined,
    cache: "no-store",
  });

  const body = upstream.status === 204 ? null : await upstream.arrayBuffer();
  return new NextResponse(body, {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
  });
}

type RouteContext = { params: Promise<{ path: string[] }> };

export async function GET(req: NextRequest, ctx: RouteContext) {
  return proxy(req, (await ctx.params).path);
}
export async function POST(req: NextRequest, ctx: RouteContext) {
  return proxy(req, (await ctx.params).path);
}
export async function DELETE(req: NextRequest, ctx: RouteContext) {
  return proxy(req, (await ctx.params).path);
}
export async function PATCH(req: NextRequest, ctx: RouteContext) {
  return proxy(req, (await ctx.params).path);
}
export async function PUT(req: NextRequest, ctx: RouteContext) {
  return proxy(req, (await ctx.params).path);
}
