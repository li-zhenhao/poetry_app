// 标记：在正文的某一段上做记号。以正文字符偏移记录，同时保存原句，正文改动后可以重新定位。
// 一处标记可以同时有：star 收藏这一句，bold 加粗，color 上色，note 批注。几处标记可以互相重叠。
import { norm, uid } from './text.mjs';
export const markEmpty = h => !h.color && !h.bold && !h.star && !h.note;
// 给一段加上或去掉记号；同一段已经有标记就改它，改到什么都不剩就去掉
export function setMark(list, { start, end }, patch, text) {
  if (end <= start) return list; const at = list.findIndex(h => !h.lost && h.start === start && h.end === end);
  if (at < 0) { const h = { id: uid(), color: '', note: '', bold: false, star: false, createdAt: Date.now(), ...patch, start, end, quote: text.slice(start, end) }; return markEmpty(h) ? list : [...list, h].sort((a, b) => a.start - b.start || b.end - a.end); }
  const h = { ...list[at], ...patch }; return markEmpty(h) ? list.filter((_, i) => i !== at) : list.map((x, i) => i === at ? h : x);
}
// 盖住某个位置的标记里，范围最小的那一处
export const markAt = (list, pos) => list.filter(h => !h.lost && h.start <= pos && h.end > pos).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0] || null;
export function reanchor(list, text) {
  return list.flatMap(h => {
    if (text.slice(h.start, h.end) === h.quote) return [h];
    let best = -1, i = -1; while ((i = text.indexOf(h.quote, i + 1)) >= 0) if (best < 0 || Math.abs(i - h.start) < Math.abs(best - h.start)) best = i;
    return best < 0 ? [{ ...h, lost: true, start: -1, end: -1 }] : [{ ...h, lost: false, start: best, end: best + h.quote.length }];
  });
}
// 某一行 [ls, le) 按标记的边界切成小段，每段带着盖住它的那些标记
export function segments(list, ls, le, text) {
  const hs = list.filter(h => !h.lost && h.start < le && h.end > ls), cut = [...new Set([ls, le, ...hs.flatMap(h => [Math.max(h.start, ls), Math.min(h.end, le)])])].sort((a, b) => a - b), out = [];
  for (let i = 0; i + 1 < cut.length; i++) { const s = cut[i], e = cut[i + 1]; out.push({ s, t: text.slice(s, e), hs: hs.filter(h => h.start <= s && h.end >= e) }); }
  return out;
}
export function sentenceAt(text, pos) {
  const stop = /[，。？！；：\n,.?!;]/; let s = pos, e = pos;
  while (s > 0 && !stop.test(text[s - 1])) s--; while (e < text.length && !stop.test(text[e])) e++;
  if (e < text.length && text[e] !== '\n') e++;
  return [s, e];
}
// 在正文里找一句话的位置，忽略标点、换行和繁简差别；找不到返回 null
export function locate(text, quote) {
  const q = norm(quote); if (!q) return null; const map = []; let n = '';
  [...text].reduce((i, c) => { for (const x of norm(c)) { n += x; map.push(i); } return i + c.length; }, 0);
  const i = n.indexOf(q); if (i < 0) return null; let e = map[i + q.length - 1] + 1; if (/[，。？！；]/.test(text[e] || '')) e++;
  return [map[i], e];
}
