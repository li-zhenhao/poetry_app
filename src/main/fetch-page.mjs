// 取网页源码。先直接请求；若页面靠脚本生成内容，再用一个隐藏、隔离的窗口打开。
import { BrowserWindow, net, session } from 'electron';

function decodeHtml(buf, contentType = '') {
  const head = new TextDecoder('latin1').decode(buf.subarray(0, 4096));
  const cs = (/charset=["']?([\w-]+)/i.exec(contentType) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(head) || [])[1] || 'utf-8';
  try { return new TextDecoder(/^gb/i.test(cs) ? 'gb18030' : cs).decode(buf); } catch { return new TextDecoder('utf-8').decode(buf); }
}
export const isWeb = u => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
// 去掉程序名：中文字符不能放进请求头
const UA = () => session.defaultSession.getUserAgent().split(' ').filter(x => !/^(shiku|Electron)\//i.test(x) && /^[\x20-\x7e]+$/.test(x)).join(' ');

export async function fetchDirect(url) {
  if (!isWeb(url)) throw new Error('网址无效');
  const res = await net.fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000), credentials: 'omit', headers: { 'User-Agent': UA(), 'Accept-Language': 'zh-CN,zh;q=0.9', Accept: 'text/html,*/*;q=0.8' } });
  if (!res.ok) throw new Error(`网站返回 ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 12e6) throw new Error('网页内容过大');
  return { html: decodeHtml(buf, res.headers.get('content-type') || ''), url: res.url || url };
}

// 打开别人网页用的隔离环境：不给任何权限，也不下载东西
let cell; const jail = () => { if (!cell) { cell = session.fromPartition('fetch'); cell.setSpellCheckerLanguages([]); cell.setPermissionRequestHandler((_, p, cb) => cb(false)); cell.setPermissionCheckHandler(() => false); cell.on('will-download', e => e.preventDefault()); } return cell; };
export async function fetchRendered(url) {
  if (!isWeb(url)) throw new Error('网址无效');
  const win = new BrowserWindow({ show: false, width: 1100, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, session: jail(), images: false, webgl: false, spellcheck: false } });
  const wc = win.webContents; wc.setAudioMuted(true); wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e, to) => { if (!isWeb(to)) e.preventDefault(); });
  try {
    await Promise.race([win.loadURL(url, { userAgent: UA() }), new Promise((_, no) => setTimeout(() => no(new Error('网页响应超时')), 25000))]);
    await new Promise(r => setTimeout(r, 900));
    return { html: await wc.executeJavaScript('document.documentElement.outerHTML'), url: wc.getURL() };
  } finally { win.destroy(); }
}
