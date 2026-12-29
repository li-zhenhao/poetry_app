// 从网址取诗。先直接请求，认不出来再用隐藏窗口渲染一次；名句页会再跟到原诗页。
import { api } from './state.js';
import { extract } from '../core/extract.mjs';
const parse = html => new DOMParser().parseFromString(html, 'text/html');
async function one(url) {
  let first = null, err = null;
  for (const rendered of [false, true]) {
    try { const r = await api.fetchPage(url, rendered); const x = extract(parse(r.html), r.url); if (x?.text || x?.followUrl) return x; first ||= x; } catch (e) { err = e; }
  }
  if (!first && err) throw err; throw new Error('网页中未识别到诗歌，可以复制正文后直接粘贴');
}
export async function grab(url) {
  const r = await one(url); if (!r.followUrl) return r;
  // 名句页的译注是截断的，原诗页才完整
  try { return { ...await one(r.followUrl), quote: r.quote }; } catch (e) { if (r.text) return r; throw e; }
}
