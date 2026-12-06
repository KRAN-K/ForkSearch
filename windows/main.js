const { app, BrowserWindow, shell, Menu, ipcMain } = require('electron');
const path = require('path');

const ALLOWED = ['https://github.com/login/device/code', 'https://github.com/login/oauth/access_token'];
ipcMain.handle('gh-post', async (_e, url, body) => {
  if (!ALLOWED.includes(url)) throw new Error('blocked');
  const r = await fetch(url, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1000, height: 800, minWidth: 420, minHeight: 500,
    title: 'Fork Search', backgroundColor: '#0d1117',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'www', 'index.html'));
  // open repo links in the default browser, not inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); }
  });
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
