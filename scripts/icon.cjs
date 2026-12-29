// electron scripts/icon.cjs：把 assets/icon.svg.html 渲染成 icon.png 和 icon.icns
const { app, BrowserWindow, nativeImage } = require('electron'); const fs = require('fs'), path = require('path');
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 1024, height: 1024, frame: false, transparent: true, webPreferences: { offscreen: true } }); w.setContentSize(1024, 1024);
  await w.loadFile(path.resolve('assets/icon.svg.html')); await w.webContents.executeJavaScript('document.fonts.ready.then(()=>new Promise(r=>setTimeout(r,500)))');
  const img = (await w.webContents.capturePage()).resize({ width: 1024, height: 1024 }); fs.writeFileSync('assets/icon.png', img.toPNG());
  const parts = [['icp4', 16], ['icp5', 32], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024], ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512]].map(([t, n]) => { const d = nativeImage.createFromBuffer(img.toPNG()).resize({ width: n, height: n, quality: 'best' }).toPNG(); const h = Buffer.alloc(8); h.write(t, 0, 'ascii'); h.writeUInt32BE(d.length + 8, 4); return Buffer.concat([h, d]); });
  const body = Buffer.concat(parts), head = Buffer.alloc(8); head.write('icns', 0, 'ascii'); head.writeUInt32BE(body.length + 8, 4); fs.writeFileSync('assets/icon.icns', Buffer.concat([head, body])); app.quit();
});
