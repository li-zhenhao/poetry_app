import { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, safeStorage, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Store } from './store.mjs';
import { fetchDirect, fetchRendered, isWeb } from './fetch-page.mjs';
import { annotate } from './ai.mjs';

const ROOT = __dirname;
app.setName('诗库');
// 除了使用者主动抓取网页，程序自己不联网
for (const s of ['disable-component-update', 'disable-background-networking', 'disable-domain-reliability']) app.commandLine.appendSwitch(s);
app.setPath('userData', process.env.SHIKU_DATA || path.join(app.getPath('appData'), '诗库'));
if (!app.requestSingleInstanceLock()) app.quit();

const DATA = () => path.join(app.getPath('userData'), '我的数据');
const KEY = () => path.join(app.getPath('userData'), 'key.bin');
let win, store, opened;

const openOutside = u => { if (isWeb(u)) shell.openExternal(u); };
const send = (cmd, arg) => win?.webContents.send('menu', cmd, arg);

// 标题栏、菜单和对话框的深浅跟着诗库里选的走
const tint = lib => { const t = lib?.settings?.theme; nativeTheme.themeSource = /^(light|dark)$/.test(t) ? t : 'system'; };

function createWindow() {
  const mac = process.platform === 'darwin'; try { tint((opened ||= store.load()).user); } catch { /* 读不了的话，界面打开后会说明 */ }
  const theme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light'; // 窗口一出来就是选好的深浅，不闪
  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 980, minHeight: 620, title: '诗库', show: false,
    backgroundColor: theme === 'dark' ? '#12181b' : '#e6ecec',
    ...(mac ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 19 } } : {}),
    webPreferences: { preload: path.join(ROOT, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(ROOT, 'index.html'), { query: { platform: process.platform, theme } });
}

function buildMenu() {
  const mac = process.platform === 'darwin', item = (label, accelerator, cmd, arg) => ({ label, accelerator, click: () => send(cmd, arg) });
  const sep = { type: 'separator' };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: '诗库', submenu: [{ role: 'about', label: '关于诗库' }, sep, item('设置…', 'Cmd+,', 'settings'), sep, { role: 'hide', label: '隐藏诗库' }, { role: 'hideOthers', label: '隐藏其他' }, sep, { role: 'quit', label: '退出诗库' }] }] : []),
    { label: '文件', submenu: [item('添加诗歌…', 'CmdOrCtrl+N', 'add'), sep, item('导出诗歌文字…', 'CmdOrCtrl+E', 'text'), sep, item('导入数据…', 'CmdOrCtrl+O', 'import'), item('导出我的数据…', 'CmdOrCtrl+Shift+E', 'export'), { label: '打开数据文件夹', click: () => shell.openPath(DATA()) }, sep, ...(mac ? [{ role: 'close', label: '关闭窗口' }] : [item('设置…', 'Ctrl+,', 'settings'), sep, { role: 'quit', label: '退出' }])] },
    { label: '编辑', submenu: [{ role: 'undo', label: '撤销' }, { role: 'redo', label: '重做' }, sep, { role: 'cut', label: '剪切' }, { role: 'copy', label: mac ? '拷贝' : '复制' }, { role: 'paste', label: '粘贴' }, { role: 'selectAll', label: '全选' }, sep, item('查找', 'CmdOrCtrl+F', 'find')] },
    { label: '显示', submenu: [item('诗库', 'CmdOrCtrl+1', 'view', 'all'), item('我的收藏', 'CmdOrCtrl+2', 'view', 'mine'), item('摘句', 'CmdOrCtrl+3', 'view', 'quotes'), sep, item('卡片', 'CmdOrCtrl+4', 'shape', 'wall'), item('列表', 'CmdOrCtrl+5', 'shape', 'list'), sep, item('上一首', 'CmdOrCtrl+[', 'step', -1), item('下一首', 'CmdOrCtrl+]', 'step', 1), sep, item('切换深色模式', 'CmdOrCtrl+Shift+D', 'dark'), { role: 'togglefullscreen', label: '全屏' }] },
    mac ? { label: '窗口', submenu: [{ role: 'minimize', label: '最小化' }, { role: 'zoom', label: '缩放' }] } : { label: '帮助', submenu: [{ role: 'about', label: '关于诗库' }] }
  ]));
}

const readKey = () => { try { const b = fs.readFileSync(KEY()); return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : ''; } catch { return ''; } };
const reply = fn => async (e, ...a) => { try { return { ok: true, value: await fn(...a) }; } catch (err) { return { ok: false, error: friendly(err) }; } };
const friendly = e => {
  const m = String(e?.message || e);
  if (/ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK_CHANGED|ERR_PROXY/.test(m)) return '无法联网，或找不到这个网站';
  if (/TimeoutError|aborted|ERR_TIMED_OUT|ERR_CONNECTION/.test(m + (e?.name || ''))) return '网站没有响应，请稍后再试';
  return m;
};

function wire() {
  // 自带的诗原样把文字递过去，到界面里再解析，比拆成几千个对象传快得多
  ipcMain.handle('lib:load', reply(() => { opened ||= store.load(); const r = { ...opened, base: fs.readFileSync(path.join(ROOT, 'base.json'), 'utf8'), hasKey: !!readKey(), canKey: safeStorage.isEncryptionAvailable() }; opened = null; return r; }));
  ipcMain.handle('lib:save', reply(lib => { store.save(lib); tint(lib); }));
  ipcMain.on('lib:save-now', (e, lib) => { try { store.save(lib); e.returnValue = true; } catch { e.returnValue = false; } });
  ipcMain.handle('page:fetch', reply((url, rendered) => rendered ? fetchRendered(url) : fetchDirect(url)));
  ipcMain.handle('ai:annotate', reply((poem, need) => annotate({ apiKey: readKey(), poem, need })));
  ipcMain.handle('ai:key', reply(k => {
    if (!k) { fs.rmSync(KEY(), { force: true }); return false; }
    if (!safeStorage.isEncryptionAvailable()) throw new Error('这台电脑的加密功能不可用，密钥未保存');
    fs.writeFileSync(KEY(), safeStorage.encryptString(k.trim()), { mode: 0o600 }); return true;
  }));
  ipcMain.handle('file:import', reply(async () => {
    const r = await dialog.showOpenDialog(win, { title: '导入', properties: ['openFile'], filters: [{ name: '数据文件', extensions: ['json'] }] });
    if (r.canceled) return null; return JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
  }));
  ipcMain.handle('file:export', reply(async (text, name) => {
    const r = await dialog.showSaveDialog(win, { title: '导出', defaultPath: path.join(app.getPath('documents'), name), filters: [/\.txt$/.test(name) ? { name: '文本文件', extensions: ['txt'] } : { name: '数据文件', extensions: ['json'] }] });
    if (r.canceled) return null; fs.writeFileSync(r.filePath, text); return r.filePath;
  }));
  ipcMain.handle('file:folder', reply(() => shell.openPath(DATA())));
  ipcMain.handle('open', reply(openOutside));
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!win && app.isReady()) createWindow(); });
app.whenReady().then(() => {
  store = new Store(DATA());
  session.defaultSession.setSpellCheckerLanguages([]); session.defaultSession.setSpellCheckerEnabled(false); // 语言不清空的话，一启动就会去谷歌下载英文拼写词典
  // 界面本身不需要联网，任何页面权限请求一律拒绝
  session.defaultSession.setPermissionRequestHandler((_, p, cb) => cb(p === 'clipboard-sanitized-write'));
  wire(); buildMenu(); createWindow();
});
