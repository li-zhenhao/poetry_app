import { contextBridge, ipcRenderer } from 'electron';
const call = async (ch, ...a) => { const r = await ipcRenderer.invoke(ch, ...a); if (!r.ok) throw new Error(r.error); return r.value; };
contextBridge.exposeInMainWorld('shiku', {
  load: () => call('lib:load'),
  save: lib => call('lib:save', lib),
  saveNow: lib => ipcRenderer.sendSync('lib:save-now', lib),
  fetchPage: (url, rendered) => call('page:fetch', url, rendered),
  annotate: (poem, need) => call('ai:annotate', poem, need),
  setKey: k => call('ai:key', k),
  importFile: () => call('file:import'),
  exportFile: (text, name) => call('file:export', text, name),
  openFolder: () => call('file:folder'),
  open: url => call('open', url),
  onMenu: fn => ipcRenderer.on('menu', (_, cmd, arg) => fn(cmd, arg))
});
