const { app, BrowserWindow, dialog, ipcMain, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { applyAction, createDemo, createReview, ensureReview, localDay, validateState } = require('./workspace.cjs');
const { togglePin } = require('./window-pin.cjs');

const profile = app.commandLine.getSwitchValue('workspace-profile');
if (profile) app.setPath('userData', path.resolve(profile));

let mainWindow;
let floatingWindow;
let state;
let backupPath;

function readBackup(file) {
  return validateState(JSON.parse(fs.readFileSync(file, 'utf8')));
}

function saveState(next) {
  // 先写临时文件，再替换备份，避免写入中断时丢失原 JSON。
  fs.mkdirSync(path.dirname(backupPath), { recursive: true });
  const pending = `${backupPath}.pending`;
  fs.writeFileSync(pending, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(pending, backupPath);
  state = next;
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send('workspace:changed', state);
  return state;
}

function makeWindow(options, mode) {
  const window = new BrowserWindow({
    show: false, autoHideMenuBar: true, backgroundColor: '#f8f9fc',
    icon: path.join(__dirname, 'assets', 'linggan-list.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true },
    ...options,
  });
  window.removeMenu();
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.once('ready-to-show', () => window.show());
  window.loadFile('index.html', { query: { mode } });
  return window;
}

function showMain() {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    return;
  }
  mainWindow = makeWindow({ width: 1320, height: 850, minWidth: 820, minHeight: 565, title: '灵感 List' }, 'main');
  mainWindow.on('closed', () => { mainWindow = null; });
}

function showFloating() {
  if (floatingWindow) {
    if (floatingWindow.isMinimized()) floatingWindow.restore();
    floatingWindow.setAlwaysOnTop(true);
    floatingWindow.webContents.send('window:pin-changed', floatingWindow.isAlwaysOnTop());
    floatingWindow.focus();
    return;
  }
  const { x, y, width, height } = screen.getDisplayMatching(mainWindow?.getBounds() || screen.getPrimaryDisplay().workArea).workArea;
  floatingWindow = makeWindow({
    title: '今日计划 · 灵感 List', width: 365, height: Math.min(height - 44, 570),
    x: x + width - 385, y: y + 24, minWidth: 300, minHeight: 280,
    alwaysOnTop: true, skipTaskbar: true, maximizable: false,
  }, 'floating');
  floatingWindow.on('closed', () => { floatingWindow = null; });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showMain());
  app.whenReady().then(() => {
    backupPath = path.join(app.getPath('userData'), 'workspace.json');
    try {
      state = readBackup(backupPath);
      const before = JSON.stringify(state.reviews);
      ensureReview(state, localDay());
      if (JSON.stringify(state.reviews) !== before) {
        state.revision++;
        saveState(state);
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('无法读取本地 JSON 备份', error.message);
    }
    ipcMain.handle('workspace:init', (_event, localCopy) => {
      if (state) return state;
      let initial;
      if (localCopy) {
        try { initial = validateState(localCopy); } catch { /* 损坏的副本不能用来恢复数据。 */ }
      }
      return saveState(initial || createDemo());
    });
    ipcMain.handle('workspace:apply', (_event, action) => {
      const next = applyAction(state, action, localDay());
      return next === state ? state : saveState(next);
    });
    ipcMain.handle('workspace:ensure-review', () => {
      if (state.reviews[localDay()]) return state;
      state.reviews[localDay()] = createReview(state, localDay());
      state.revision++;
      return saveState(state);
    });
    ipcMain.handle('workspace:export', async event => {
      const window = BrowserWindow.fromWebContents(event.sender);
      const result = await dialog.showSaveDialog(window, {
        defaultPath: '灵感 List 备份.json', filters: [{ name: 'JSON 备份', extensions: ['json'] }],
      });
      if (result.canceled) return false;
      fs.writeFileSync(result.filePath, JSON.stringify(state, null, 2), 'utf8');
      return true;
    });
    ipcMain.handle('workspace:import', async event => {
      const window = BrowserWindow.fromWebContents(event.sender);
      const result = await dialog.showOpenDialog(window, {
        properties: ['openFile'], filters: [{ name: 'JSON 备份', extensions: ['json'] }],
      });
      if (result.canceled) return false;
      const imported = readBackup(result.filePaths[0]);
      const confirmation = await dialog.showMessageBox(window, {
        type: 'question', message: '用备份替换当前工作区？',
        detail: '项目、今日安排和灵感将按所选备份恢复。',
        buttons: ['取消', '恢复备份'], defaultId: 0, cancelId: 0,
      });
      if (confirmation.response !== 1) return false;
      ensureReview(imported, localDay());
      saveState({ ...imported, revision: state.revision + 1 });
      return true;
    });
    ipcMain.handle('window:open-plan', showFloating);
    ipcMain.handle('window:toggle-pin', event => {
      if (!floatingWindow || BrowserWindow.fromWebContents(event.sender) !== floatingWindow) return false;
      return togglePin(floatingWindow);
    });
    ipcMain.handle('window:open-main', showMain);
    showMain();
  });
  app.on('window-all-closed', () => app.quit());
}
