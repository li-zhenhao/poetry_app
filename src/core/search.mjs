// 检索：原文、题目、作者、标签、笔记；繁简通用；拼音全拼或首字母；记错一两个字也能找到。
// 诗库自带的诗已经是简体，拼音也事先算好了，建索引不用再转换，三四千首在瞬间完成。
import { pinyin } from 'pinyin-pro';
import { norm, bodyLines, isHan } from './text.mjs';
import { formGroup } from './taxonomy.mjs';
// 口语里的叫法对应到标签
const SYN = { 告别: '送别', 离别: '送别', 分别: '送别', 历史: '咏史', 爱国: '忧国', 励志: '言志', 抒怀: '言志', 乡愁: '思乡', 想家: '思乡', 相思: '爱情', 友情: '赠答', 友谊: '赠答', 田园诗: '田园', 写景: '即景', 风景: '山水', 喝酒: '宴饮', 饮酒: '宴饮', 讽刺: '讽喻', 悲伤: '哀伤', 伤感: '哀伤', 孤独: '孤寂', 寂寞: '孤寂', 洒脱: '旷达', 豁达: '旷达', 惆怅: '惆怅', 喜悦: '欢欣', 开心: '欢欣', 愤怒: '激愤', 豪迈: '豪情', 闲适: '恬淡', 宫词: '宫怨', 闺怨: '闺情', 元宵: '上元', 清明: '寒食清明', 寒食: '寒食清明', 春节: '元日', 新年: '元日', 绝句: '绝句', 楚辞: '楚辞体', 离骚: '楚辞体', 元曲: '曲', 宋词: '宋词' };
const strip = q => q.replace(/(诗词|诗歌|诗)$/, '');
const synOf = q => [SYN[q], SYN[strip(q)], strip(q)].filter(x => x && x !== q && x.length > 1);
const era = p => { const c = (p.forms || []).some(f => formGroup(f) === '词'), d = p.dynasty; return [c && d ? d + '词' : '', !c && d ? d + '诗' : '', /^[明清]$/.test(d) ? (c ? '明清词' : '明清诗') : '', d ? d + '代' : ''].filter(Boolean); };
const py = s => pinyin(s, { toneType: 'none', type: 'array', nonZh: 'removed', v: true });
const pyPair = s => { const h = [...s].filter(isHan).join(''); if (!h) return ['', '']; const a = py(h); return [a.join(''), a.map(x => x[0] || '').join('')]; };
const ready = s => { const a = s.split(' '); return [a.join(''), a.map(x => x[0] || '').join('')]; };
// 自带的诗：去掉标点就行，不必再转简体
const bare = s => (s || '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
export function indexPoem(p, author) {
  const own = !p.pi, n = own ? norm : bare, L = bodyLines(p.text).map(raw => ({ raw, n: n(raw) }));
  return {
    p, id: p.id, fame: p.fame || 0, title: n(p.title), author: n(p.author), lines: L, body: L.map(l => l.n).join(''), pre: n(p.pre),
    tags: [p.vol, p.period, ...p.moods, ...p.themes, ...p.forms, ...p.styles, ...p.times, ...p.schools, ...p.books, ...p.tags, p.dynasty, p.cipai, ...p.forms.map(formGroup), ...era(p)].filter(Boolean),
    images: p.images, notes: null, a: author, pt: p.py ? ready(p.py) : pyPair(p.title), pa: author?.py ? ready(author.py) : pyPair(p.author), pi: p.pi || ''
  };
}
// 背景、释义里的字，查两个字以上的词才用得到
export const notesOf = ix => ix.notes ??= bare([ix.p.myNote, ...ix.p.highlights.map(h => h.note), ...Object.values(ix.p.notes).map(n => n?.text), ix.a?.zi].filter(Boolean).join(' '));
const lcs = (a, b) => { const d = new Uint16Array(b.length + 1); for (const x of a) { let prev = 0; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = x === b[j - 1] ? prev + 1 : Math.max(d[j], d[j - 1]); prev = t; } } return d[b.length]; };
function one(ix, q, latin, syn) {
  let s = 0, line = null;
  if (latin) { // 拼音：题目、作者、诗句
    if (q.length < 2) return { s, line }; const [f, i] = ix.pt, [af, ai] = ix.pa;
    if (af === q || ai === q) s = 60; else if (q.length >= 3 && af.startsWith(q)) s = 52;
    if (i === q || f === q) s = Math.max(s, 66); else if (i.startsWith(q) || (q.length >= 4 && f.startsWith(q))) s = Math.max(s, 58); else if (q.length >= 3 && (i.includes(q) || (q.length >= 5 && f.includes(q)))) s = Math.max(s, 48);
    if (q.length >= 3) { if (!ix.pi && ix.lines.length) ix.pi = ix.lines.map(l => pyPair(l.raw)[1]).join(' '); const at = ix.pi.indexOf(q); if (at >= 0) { const k = ix.pi.slice(0, at).split(' ').length - 1; s = Math.max(s, at === 0 || ix.pi[at - 1] === ' ' ? 56 : 46); line = ix.lines[k]?.raw; } }
    if (ix.title.includes(q) || ix.body.includes(q)) s = Math.max(s, 64); return { s, line };
  }
  if (ix.title === q) s = 120; else if (ix.title.startsWith(q)) s = 95; else if (ix.title.includes(q)) s = 80;
  if (ix.author === q) s = Math.max(s, 92); else if (q.length > 1 && ix.author.includes(q)) s = Math.max(s, 70);
  if (ix.tags.includes(q)) s = Math.max(s, 75); else if (syn.some(x => ix.tags.includes(x))) s = Math.max(s, 74); else if (ix.images.includes(q)) s = Math.max(s, 54);
  if (ix.body.includes(q)) { const hit = ix.lines.find(l => l.n.includes(q)); if (hit) { s = Math.max(s, hit.n.startsWith(q) ? 72 : 66); line = hit.raw; } else { s = Math.max(s, 64); line = ix.lines.find(l => l.n && q.startsWith(l.n.slice(0, 4)))?.raw || null; } }
  if (!s && ix.pre.includes(q)) s = 40;
  if (!s && q.length > 1 && notesOf(ix).includes(q)) s = 30;
  return { s, line };
}
const tokens = q => String(q).trim().split(/[\s,，。；;、？！]+/).map(norm).filter(Boolean);
export function search(index, query) {
  const toks = tokens(query); if (!toks.length) return null; const T = toks.map(q => [q, /^[a-z]+$/.test(q), synOf(q)]);
  const out = [];
  for (const ix of index) {
    let total = 0, line = null, ok = true;
    for (const [q, latin, syn] of T) { const r = one(ix, q, latin, syn); if (!r.s) { ok = false; break; } total += r.s; line ||= r.line; }
    if (ok) out.push({ id: ix.id, score: total / toks.length + ix.fame * 2, line, fuzzy: false });
  }
  if (!out.length) { // 模糊：允许记错字、漏字。先看有没有几个字相同，再细算
    const q = toks.join(''), cs = [...q], len = cs.length;
    if (len >= 4 && !/^[a-z]+$/.test(q)) for (const ix of index) {
      let n = 0; for (const c of cs) if (ix.body.includes(c) || ix.title.includes(c)) n++; if (n < len * .6) continue;
      let best = 0, line = null;
      for (const l of [...ix.lines, { raw: null, n: ix.title }]) { if (l.n.length < len * .6) continue; const r = lcs(q, l.n) / len; if (r > best) { best = r; line = l.raw; } }
      if (best >= .6) out.push({ id: ix.id, score: best * 50 + ix.fame, line, fuzzy: true });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}
// 在一行原文里标出命中的字
export function markRange(raw, query) {
  const map = []; let n = ''; [...raw].forEach((c, i) => { const x = norm(c); if (x) { n += x; for (const _ of x) map.push(i); } });
  for (const q of tokens(query)) { const i = n.indexOf(q); if (i >= 0) return [map[i], map[i + q.length - 1] + 1]; }
  return null;
}
// 命中的那一行往往是一联，取含有命中字的那一句，签子上放得下
export function clauseOf(line, query) { const r = markRange(line, query); if (!r) return line; const ps = line.match(/[^，。？！；：]+[，。？！；：”]*/g) || [line]; let at = 0; for (const p of ps) { if (r[0] < at + p.length) return r[1] <= at + p.length ? p : line; at += p.length; } return line; }
