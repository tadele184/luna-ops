// LUNA Ops for Windows. A small desktop window around the same web app the phones use
// (https://tadele184.github.io/luna-ops/), so login, data, forms, reports, Excel, team messages and calls are the same.
// The app content updates itself like on the phones; this window also checks for a new Windows build at start.
const { app, BrowserWindow, Menu, shell, session, dialog, Notification } = require("electron");
const path = require("path");
const HOME = process.env.LUNA_URL || "https://tadele184.github.io/luna-ops/";   // LUNA_URL only for testing
const HOST = new URL(HOME).host;
let win = null;

if (!app.requestSingleInstanceLock()) { app.quit(); }
else app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.setAppUserModelId("com.luna.ops.desktop");          // Windows notifications show "LUNA Ops"

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 600, title: "LUNA Ops", backgroundColor: "#FBFBF9",
    autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  win.once("ready-to-show", () => win.show());
  win.webContents.setUserAgent(win.webContents.getUserAgent() + " LunaDesktop/" + app.getVersion());
  // links to other sites (APK, WhatsApp, email, GitHub) open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { if (!url.startsWith("blob:") && !url.startsWith("about:")) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { try { if (new URL(url).host !== HOST && !url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); } } catch (x) {} });
  // no internet on the very first start: a friendly page with a retry button (after that the app works offline itself)
  win.webContents.on("did-fail-load", (e, code, desc, url, isMain) => { if (isMain && code !== -3) win.loadFile(path.join(__dirname, "offline.html")); });
  win.loadURL(HOME);
}

// microphone (voice notes and calls), notifications, camera (photos) and clipboard are allowed for the LUNA site only
function permissions() {
  const ok = ["media", "notifications", "clipboard-read", "clipboard-sanitized-write", "fullscreen", "mediaKeySystem"];
  const mine = (wc, origin) => { try { return new URL(origin || wc.getURL()).host === HOST; } catch (e) { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => cb(ok.includes(perm) && mine(wc, d && d.requestingUrl)));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin) => ok.includes(perm) && mine(wc, origin));
  // Excel and other files: ask where to save, then offer to open the folder
  session.defaultSession.on("will-download", (e, item) => {
    item.once("done", (ev, state) => {
      if (state === "completed" && Notification.isSupported()) {
        const n = new Notification({ title: "Saved", body: path.basename(item.getSavePath()) + " · click to show it" });
        n.on("click", () => shell.showItemInFolder(item.getSavePath())); n.show();
      }
    });
  });
}

function menu() {
  const tpl = [
    { label: "LUNA Ops", submenu: [
      { label: "Home", accelerator: "Alt+Home", click: () => win && win.loadURL(HOME) },
      { role: "reload", label: "Reload" }, { role: "forceReload", label: "Reload (clear)" },
      { type: "separator" }, { role: "zoomIn", label: "Larger text" }, { role: "zoomOut", label: "Smaller text" }, { role: "resetZoom", label: "Normal size" },
      { role: "togglefullscreen", label: "Full screen" }, { type: "separator" }, { role: "quit", label: "Quit" }] },
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    { label: "Help", submenu: [
      { label: "Check for updates", click: () => checkUpdates(true) },
      { label: "About LUNA Ops", click: () => dialog.showMessageBox(win, { type: "info", title: "LUNA Ops", message: "LUNA Ops for Windows " + app.getVersion(), detail: "The app content comes from " + HOME + " and updates itself." }) }] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

// a new Windows build is downloaded in the background and installed when the app closes
function checkUpdates(manual) {
  if (!app.isPackaged) return;
  let au; try { au = require("electron-updater").autoUpdater; } catch (e) { return; }
  au.autoDownload = true; au.autoInstallOnAppQuit = true;
  au.removeAllListeners();
  au.on("update-downloaded", (i) => dialog.showMessageBox(win, { type: "info", buttons: ["Restart now", "Later"], defaultId: 0, title: "Update ready", message: "LUNA Ops " + i.version + " is ready.", detail: "Restart to use it. Otherwise it installs when you close the app." })
    .then((r) => { if (r.response === 0) au.quitAndInstall(); }));
  if (manual) { au.once("update-not-available", () => dialog.showMessageBox(win, { type: "info", message: "LUNA Ops is up to date (" + app.getVersion() + ")." })); au.once("error", (e) => dialog.showMessageBox(win, { type: "warning", message: "Could not check for updates.", detail: String(e && e.message || e) })); }
  au.checkForUpdates().catch(() => {});
}

app.whenReady().then(() => { permissions(); menu(); createWindow(); setTimeout(() => checkUpdates(false), 8000); });
app.on("window-all-closed", () => app.quit());
