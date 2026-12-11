import { app, BrowserWindow, shell } from "electron";
import path from "node:path";
import net from "node:net";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const APP_ID = "com.fowi.marketlab";
const DEV_URL = !app.isPackaged ? "http://127.0.0.1:5173" : null;
let mainWindow;
let gatewayServer;
let gatewayUrl;

app.setAppUserModelId(APP_ID);

function findFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForGateway(url) {
  const deadline = Date.now() + 15_000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 180));
  }
  throw new Error(`FoWi data gateway did not start: ${String(lastError ?? "timeout")}`);
}

async function startGateway() {
  if (gatewayServer?.listening && gatewayUrl) return gatewayUrl;
  const port = await findFreePort();
  process.env.PORT = String(port);
  process.env.FOWI_WEB_DIST = path.join(app.getAppPath(), "dist");
  const serverPath = path.join(app.getAppPath(), "dist-electron", "server.cjs");
  const module = require(serverPath);
  gatewayServer = module.server;
  if (!gatewayServer) throw new Error("FoWi local data gateway did not export its HTTP server");
  gatewayUrl = `http://127.0.0.1:${port}`;
  await waitForGateway(`${gatewayUrl}/api/health`);
  return gatewayUrl;
}

async function createWindow() {
  const iconPath = path.join(app.getAppPath(), "build", "icons", "icon.png");
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1000,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    backgroundColor: "#08080a",
    title: "FoWi · Market Lab",
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 14, y: 13 } }
      : { autoHideMenuBar: true, icon: iconPath }),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const allowed = DEV_URL ? url.startsWith(DEV_URL) : url.startsWith("http://127.0.0.1:");
    if (!allowed) event.preventDefault();
  });

  const url = DEV_URL ?? await startGateway();
  await mainWindow.loadURL(url);
  if (process.env.FOWI_OPEN_DEVTOOLS === "1") mainWindow.webContents.openDevTools({ mode: "detach" });
  mainWindow.on("closed", () => { mainWindow = undefined; });
}

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) app.quit();

app.on("second-instance", () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  try {
    await createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) void createWindow();
    });
  } catch (error) {
    console.error("[FoWi] Startup failed", error);
    app.quit();
  }
});

app.on("before-quit", () => {
  if (gatewayServer?.listening) gatewayServer.close();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
