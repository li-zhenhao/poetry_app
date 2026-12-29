// 生僻字：离线注音，小字典里有的连意思一起给。common 是不需要注音的常用字。
import { pinyin } from 'pinyin-pro';
import { isHan } from './text.mjs';
import { parseNotes } from './parts.mjs';
import DATA from './data/rare.json' with { type: 'json' };
const COMMON = new Set(DATA.common), DICT = DATA.dict, LONG = Math.max(...Object.keys(DICT).map(w => [...w].length));
const isRare = c => isHan(c) && !COMMON.has(c);
const lookup = w => DICT[w] ? { w, py: DICT[w][0], m: DICT[w][1] } : null;

// 正文里的生僻字词，按出现次序；同一个词合成一条，at 是它出现的每个位置
function rareWords(text) {
  const out = new Map(), add = (e, i) => { const o = out.get(e.w); if (o) o.at.push(i); else out.set(e.w, { ...e, at: [i] }); };
  for (let i = 0; i < text.length;) {
    const c = String.fromCodePoint(text.codePointAt(i)); let hit = null;
    if (isHan(c)) for (let n = LONG; n >= 2 && !hit; n--) { const w = [...text.slice(i, i + n * 2)].slice(0, n).join(''); if ([...w].length === n) hit = lookup(w); }
    if (!hit && isRare(c)) hit = lookup(c) || { w: c, py: readAt(text, i, c), m: '' };
    if (hit) { add(hit, i); i += hit.w.length; } else i += c.length;
  }
  return [...out.values()];
}
function readAt(text, i, c) {
  const a = text.lastIndexOf('\n', i) + 1, b = text.indexOf('\n', i), line = text.slice(a, b < 0 ? undefined : b); const list = pinyin(line, { type: 'array' });
  return list[[...line.slice(0, i - a)].length] || pinyin(c);
}
const finds = (text, w) => { const r = []; let i = -1; while (w && (i = text.indexOf(w, i + 1)) >= 0) r.push(i); return r; };
// 这首诗要解释的词，依次取自：手写的注释；小字典里的生僻字（auto）。
// at 是词在正文里的位置。长词出现几次就标几次，单字只标第一处，免得同一个字在别的意思上也被解释。
export function glossOf(p) {
  const text = p.text || '', mine = parseNotes(p.notes?.an?.text).filter(e => e.w).map(e => { const key = e.w.replace(/[…\.]+.*$/, ''); let at = finds(text, key); if (!at.length && /[、\s]/.test(key)) at = key.split(/[、\s]+/).flatMap(w => finds(text, w).slice(0, 1)); return { ...e, at: [...e.w].length > 1 ? at : at.slice(0, 1) }; }), rare = rareWords(text);
  for (const e of mine) if (!e.py) { const r = rare.filter(x => e.w.includes(x.w)); if (r.length) e.py = r.map(x => x.w === e.w ? x.py : `${x.w} ${x.py}`).join('，'); }
  const told = new Set(mine.flatMap(e => [...e.w]));
  const extra = rare.filter(r => ![...r.w].every(c => told.has(c))).map(r => ({ ...r, auto: true }));
  const pos = e => e.at.length ? e.at[0] : 1e9; return [...mine, ...extra].map((e, i) => ({ ...e, i })).sort((a, b) => pos(a) - pos(b) || a.i - b.i);
}
// 正文里要标音的位置：[{ s, e, py }]，不重叠
export function pinyinMarks(p, gloss) {
  const out = []; const put = (s, w, py) => { const e = s + w.length; if (!out.some(m => m.s < e && m.e > s)) out.push({ s, e, py }); };
  for (const g of gloss) if (!g.auto && g.py && !/[，\u4e00-\u9fff]/.test(g.py) && [...g.w].length <= 3) g.at.forEach(s => put(s, g.w, g.py));
  for (const r of rareWords(p.text || '')) r.at.forEach(s => put(s, r.w, r.py));
  return out.sort((a, b) => a.s - b.s);
}
