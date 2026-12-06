import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const windowsDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(windowsDir, "..");
const webRoot = path.join(repoRoot, "Web");
const stagedDir = path.join(windowsDir, "staged");
const assetsDir = path.join(windowsDir, "assets");

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

function ensureWebBuilt() {
  const apiDist = path.join(webRoot, "server", "dist", "index.js");
  const webStandalone = path.join(webRoot, "client", ".next", "standalone", "client", "server.js");
  if (!fs.existsSync(apiDist) || !fs.existsSync(webStandalone) || process.env.FORCE_WEB_BUILD === "1") {
    console.log("[prepare-bundle] Building Web workspace...");
    execSync(`${npmCmd} --prefix "${webRoot}" run build`, { stdio: "inherit" });
  }
}

function buildIcoFromPngBuffers(images) {
  // ICO header (6 bytes) + N directory entries (16 bytes each) + concatenated PNG data
  const count = images.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(count, 4);

  const entries = [];
  let offset = 6 + count * 16;
  for (const { size, png } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

async function generateIcons() {
  fs.mkdirSync(assetsDir, { recursive: true });
  const srcIcon = path.join(webRoot, "client", "public", "icon-512.png");
  const dstPng = path.join(assetsDir, "icon.png");
  const dstIco = path.join(assetsDir, "icon.ico");
  fs.copyFileSync(srcIcon, dstPng);

  const requireFromWeb = createRequire(path.join(webRoot, "package.json"));
  const sharp = requireFromWeb("sharp");
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const frames = [];
  for (const size of sizes) {
    const png = await sharp(srcIcon).resize(size, size).png().toBuffer();
    frames.push({ size, png });
  }
  fs.writeFileSync(dstIco, buildIcoFromPngBuffers(frames));
  console.log(`[prepare-bundle] Generated multi-size icon.ico (${sizes.join(", ")}px)`);
}

function collectRuntimeDeps(rootPkgJsonPath, nodeModulesDir) {
  const visited = new Set();
  const queue = [];

  const rootPkg = JSON.parse(fs.readFileSync(rootPkgJsonPath, "utf8"));
  for (const dep of Object.keys(rootPkg.dependencies ?? {})) {
    queue.push(dep);
  }

  while (queue.length > 0) {
    const pkgName = queue.shift();
    if (!pkgName || visited.has(pkgName)) continue;

    const pkgDir = path.join(nodeModulesDir, ...pkgName.split("/"));
    const pkgJsonPath = path.join(pkgDir, "package.json");
    if (!fs.existsSync(pkgJsonPath)) continue;

    visited.add(pkgName);
    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
    for (const dep of Object.keys(pkgJson.dependencies ?? {})) {
      if (!visited.has(dep)) queue.push(dep);
    }
    for (const dep of Object.keys(pkgJson.optionalDependencies ?? {})) {
      if (!visited.has(dep)) queue.push(dep);
    }
  }

  return visited;
}

function copyDirClean(src, dest, opts = {}) {
  fs.cpSync(src, dest, {
    recursive: true,
    dereference: true,
    filter: opts.filter,
  });
}

function stageApi() {
  const apiOut = path.join(stagedDir, "api");
  fs.mkdirSync(apiOut, { recursive: true });

  copyDirClean(path.join(webRoot, "server", "dist"), path.join(apiOut, "dist"));
  fs.copyFileSync(path.join(webRoot, "server", "package.json"), path.join(apiOut, "package.json"));

  const webNodeModules = path.join(webRoot, "node_modules");
  const deps = collectRuntimeDeps(path.join(webRoot, "server", "package.json"), webNodeModules);
  deps.add("@openterminal/shared");

  const apiNodeModules = path.join(apiOut, "node_modules");
  fs.mkdirSync(apiNodeModules, { recursive: true });

  for (const pkgName of deps) {
    if (pkgName === "@openterminal/shared") {
      const sharedOut = path.join(apiNodeModules, "@openterminal", "shared");
      fs.mkdirSync(sharedOut, { recursive: true });
      fs.copyFileSync(path.join(webRoot, "shared", "package.json"), path.join(sharedOut, "package.json"));
      copyDirClean(path.join(webRoot, "shared", "dist"), path.join(sharedOut, "dist"));
      continue;
    }

    const src = path.join(webNodeModules, ...pkgName.split("/"));
    const dst = path.join(apiNodeModules, ...pkgName.split("/"));
    if (!fs.existsSync(src)) continue;
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    copyDirClean(src, dst);
  }
  console.log(`[prepare-bundle] Staged API with ${deps.size} runtime packages`);
}

function stageWeb() {
  const webOut = path.join(stagedDir, "web");
  const standaloneSrc = path.join(webRoot, "client", ".next", "standalone");

  copyDirClean(standaloneSrc, webOut, {
    filter: (srcPath) => {
      const rel = path.relative(standaloneSrc, srcPath).replace(/\\/g, "/");
      // Never ship local developer .api-key or SQLite DB files inside the installer
      if (rel === "data" || rel.startsWith("data/")) return false;
      return true;
    },
  });

  copyDirClean(
    path.join(webRoot, "client", ".next", "static"),
    path.join(webOut, "client", ".next", "static")
  );
  copyDirClean(
    path.join(webRoot, "client", "public"),
    path.join(webOut, "client", "public")
  );
  console.log("[prepare-bundle] Staged Next.js standalone web bundle");
}

function stageRuntime() {
  const runtimeOut = path.join(stagedDir, "runtime");
  fs.mkdirSync(runtimeOut, { recursive: true });
  const nodeName = process.platform === "win32" ? "node.exe" : "node";
  fs.copyFileSync(process.execPath, path.join(runtimeOut, nodeName));
  console.log(`[prepare-bundle] Staged Node runtime (${process.version})`);
}

async function main() {
  ensureWebBuilt();
  await generateIcons();

  fs.rmSync(stagedDir, { recursive: true, force: true });
  fs.mkdirSync(stagedDir, { recursive: true });

  stageRuntime();
  stageApi();
  stageWeb();

  console.log("[prepare-bundle] Bundle staged cleanly at:", stagedDir);
}

main().catch((err) => {
  console.error("[prepare-bundle] Failed:", err);
  process.exit(1);
});
