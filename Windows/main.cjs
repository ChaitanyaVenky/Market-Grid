const { app, BrowserWindow, shell, dialog, Menu, Notification, ipcMain, session } = require("electron");
const { spawn, execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

const childProcesses = [];
let mainWindow = null;
let splashWindow = null;
let shuttingDown = false;

const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function waitForHttp(url, timeoutMs = 30000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) {
          resolve();
        } else {
          retry();
        }
      });
      req.on("error", retry);
      req.setTimeout(1500, () => {
        req.destroy();
        retry();
      });
    };

    const retry = () => {
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error(`Timed out waiting for ${url}`));
        return;
      }
      setTimeout(attempt, 250);
    };

    attempt();
  });
}

function killChildren() {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of childProcesses) {
    if (!child || !child.pid || child.killed) continue;
    try {
      if (process.platform === "win32") {
        execFileSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
          windowsHide: true,
        });
      } else {
        child.kill("SIGTERM");
      }
    } catch {
      // Process may already have exited
    }
  }
}

function resolveBundleDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "bundle");
  }
  return path.join(__dirname, "staged");
}

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 400,
    height: 290,
    frame: false,
    transparent: false,
    resizable: false,
    center: true,
    backgroundColor: "#0A0D14",
    icon: path.join(__dirname, "assets", "icon.ico"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  splashWindow.loadFile(path.join(__dirname, "splash.html"));
}

async function startEmbeddedServers() {
  const bundleDir = resolveBundleDir();
  const nodeBin = path.join(bundleDir, "runtime", process.platform === "win32" ? "node.exe" : "node");
  const apiEntry = path.join(bundleDir, "api", "dist", "index.js");
  const webDir = path.join(bundleDir, "web", "client");
  const webEntry = path.join(webDir, "server.js");

  for (const p of [nodeBin, apiEntry, webEntry]) {
    if (!fs.existsSync(p)) {
      throw new Error(`Missing runtime asset: ${p}`);
    }
  }

  const dataDir = path.join(app.getPath("userData"), "data");
  fs.mkdirSync(dataDir, { recursive: true });

  const apiPort = await getFreePort();
  const webPort = await getFreePort();
  const sessionApiKey = crypto.randomBytes(24).toString("hex");
  const apiLogs = [];
  const webLogs = [];

  const apiChild = spawn(nodeBin, [apiEntry], {
    cwd: path.join(bundleDir, "api"),
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      NODE_ENV: "production",
      API_HOST: "127.0.0.1",
      API_PORT: String(apiPort),
      DATA_DIR: dataDir,
      API_KEY: sessionApiKey,
      WEB_ORIGIN: `http://localhost:${webPort},http://127.0.0.1:${webPort}`,
    },
  });
  apiChild.stderr?.on("data", (d) => apiLogs.push(d.toString()));
  apiChild.stdout?.on("data", (d) => apiLogs.push(d.toString()));
  childProcesses.push(apiChild);

  const webChild = spawn(nodeBin, [webEntry], {
    cwd: webDir,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOSTNAME: "127.0.0.1",
      PORT: String(webPort),
      API_URL: `http://127.0.0.1:${apiPort}`,
      API_KEY: sessionApiKey,
      NEXT_PUBLIC_CLOUD_MODE: "1",
    },
  });
  webChild.stderr?.on("data", (d) => webLogs.push(d.toString()));
  webChild.stdout?.on("data", (d) => webLogs.push(d.toString()));
  childProcesses.push(webChild);

  try {
    await Promise.all([
      waitForHttp(`http://127.0.0.1:${apiPort}/api/status`, 30000),
      waitForHttp(`http://127.0.0.1:${webPort}/`, 30000),
    ]);
  } catch (err) {
    const details = [
      err instanceof Error ? err.message : String(err),
      apiLogs.length ? `API:\n${apiLogs.slice(-10).join("")}` : "",
      webLogs.length ? `Web:\n${webLogs.slice(-10).join("")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    throw new Error(details);
  }

  // Use localhost (not 127.0.0.1) so Firebase Auth Authorized Domains matches out of the box
  return { webUrl: `http://localhost:${webPort}` };
}

function isOAuthPopupUrl(url) {
  return (
    url === "about:blank" ||
    url.startsWith("http://localhost:") ||
    url.startsWith("http://127.0.0.1:") ||
    url.startsWith("https://accounts.google.com/") ||
    url.startsWith("https://marketgrid-f0254.firebaseapp.com/") ||
    url.startsWith("https://apis.google.com/") ||
    url.startsWith("https://accounts.youtube.com/")
  );
}

function createMainWindow(webUrl) {
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: "Market Grid",
    backgroundColor: "#0A0D14",
    icon: path.join(__dirname, "assets", "icon.ico"),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setUserAgent(CHROME_UA);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isOAuthPopupUrl(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          parent: mainWindow,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("did-create-window", (childWin) => {
    childWin.webContents.setUserAgent(CHROME_UA);
  });

  mainWindow.once("ready-to-show", () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    mainWindow.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.loadURL(webUrl);
}

app.whenReady().then(async () => {
  app.setAppUserModelId("Market Grid");
  app.userAgentFallback = CHROME_UA;

  if (session && session.defaultSession) {
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      callback(permission === "notifications");
    });
  }

  ipcMain.on("mg-notify", (_event, payload) => {
    try {
      if (Notification.isSupported()) {
        const n = new Notification({
          title: String(payload?.title || "Market Grid Alert"),
          body: String(payload?.body || ""),
          icon: path.join(__dirname, "assets", "icon.ico"),
        });
        n.on("click", () => {
          if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
          }
        });
        n.show();
      }
    } catch {
      // ignore toast errors
    }
  });

  createSplash();
  try {
    const { webUrl } = await startEmbeddedServers();
    createMainWindow(webUrl);
  } catch (err) {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
    }
    dialog.showErrorBox(
      "Market Grid failed to start",
      err instanceof Error ? err.message : String(err)
    );
    killChildren();
    app.quit();
  }
});

app.on("before-quit", () => {
  killChildren();
});

app.on("window-all-closed", () => {
  killChildren();
  app.quit();
});
