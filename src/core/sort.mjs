// 排序。叠两层：先按名气，同一档里再按时代……纯函数，不碰界面。
import { DYNASTIES, MOODS, PERIODS, fameName } from './taxonomy.mjs';
import { orderOf } from './volumes.mjs';
import { hanCount } from './text.mjs';

export const SORT_NAME = { '': '相关度', fame: '名气', era: '年代', author: '诗人', mood: '情感', title: '标题拼音', length: '字数', random: '随机', seen: '最近浏览', added: '最近添加', vol: '分卷', saved: '最近收藏' };
// 这几样同一档里有许多首，后面才需要再排一层
const GROUPED = new Set(['fame', 'era', 'author', 'mood', 'vol']), USUAL = { fame: 'era', era: 'author', author: 'fame', mood: 'era', vol: 'era' };
// 第一层定了，第二层还能选什么。诗人本来就是按年代排的，先按了诗人就不必再按时代
export const nextOf = first => GROUPED.has(first) ? ['era', 'author', 'fame', 'mood', 'title', 'length', 'random'].filter(k => k !== first && !(k === 'era' && first === 'author')) : [];
// 第一层加上自己选的第二层；没选过的用平常的排法
export function levelsOf(first, pick) { const l = nextOf(first); return l.length ? [first, l.includes(pick) ? pick : USUAL[first]] : [first]; }
// 收藏的能不能排到前面：按时间排的和随便翻翻的，插进来就乱了
export const canFront = levels => !['', 'random', 'seen', 'added', 'saved'].includes(levels[0]);

const years = s => { const m = /(前)?\D{0,2}(\d{2,4})/.exec(s || ''); return m ? (m[1] ? -1 : 1) * m[2] : 9999; };
const PERIOD_AT = Object.fromEntries(Object.values(PERIODS).flatMap(l => l.map((x, i) => [x, i])));
const place = l => { const m = new Map(l.map((x, i) => [x, i])); return x => m.get(x) ?? -1; }, dynastyAt = place(DYNASTIES), moodAt = place(MOODS);
const eraOf = p => dynastyAt(p.dynasty) * 10 + (PERIOD_AT[p.period] ?? 9); // 说不清是哪一期的，排在这一朝的最后
// 诗人按朝代、分期、生年排成一列，得出名次
let rankFor = null, rank = new Map();
function authorRank(lib) {
  if (rankFor?.a === lib.authors && rankFor.n === lib.poems.length) return rank; const seen = new Map();
  for (const p of lib.poems) if (!seen.has(p.author + p.dynasty)) seen.set(p.author + p.dynasty, [eraOf(p), p.author === '无名氏' ? -9999 : years(lib.authors[p.author]?.years)]);
  rank = new Map([...seen].sort(([, a], [, b]) => a[0] - b[0] || a[1] - b[1]).map(([k], i) => [k, i])); rankFor = { a: lib.authors, n: lib.poems.length }; return rank;
}
const at = p => +(p.id.slice(1)) || 0, book = p => p.forms.includes('诗经') ? at(p) : 0;
const hash = (s, n) => { let h = n * 2654435761 >>> 0; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
const lens = new WeakMap(), lenOf = p => lens.get(p) ?? (lens.set(p, hanCount(p.text)), lens.get(p));
const collator = new Intl.Collator('en');
export function sorter(lib, levels, { seed = 1, front = false } = {}) {
  const r = authorRank(lib), who = p => r.get(p.author + p.dynasty) ?? 1e6, vol = orderOf(lib.volumes);
  const by = {
    fame: (a, b) => b.fame - a.fame, era: (a, b) => eraOf(a) - eraOf(b), author: (a, b) => who(a) - who(b), mood: (a, b) => moodAt(a.moods[0]) - moodAt(b.moods[0]), vol: (a, b) => (a.vol ? vol(a.vol) : 99) - (b.vol ? vol(b.vol) : 99),
    title: (a, b) => collator.compare(a.py || a.title, b.py || b.title), length: (a, b) => lenOf(a) - lenOf(b), random: (a, b) => hash(a.id, seed) - hash(b.id, seed), seen: (a, b) => b.seenAt - a.seenAt, added: (a, b) => b.createdAt - a.createdAt, saved: (a, b) => b.saved - a.saved
  };
  const all = levels.map(k => by[k]); if (front && canFront(levels)) all.splice(GROUPED.has(levels[0]) ? 1 : 0, 0, (a, b) => (b.saved > 0) - (a.saved > 0));
  all.push(by.author, (a, b) => book(a) - book(b), by.fame, (a, b) => at(a) - at(b)); // 都选完了还分不出的
  return (a, b) => { for (const f of all) { const d = f(a, b); if (d) return d; } return 0; };
}

// ---- 分段：每一层从哪里换了一档，墙上挂一块牌子 ----
const day = t => t ? new Date(t).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' }) : '';
const KEY = { vol: p => p.vol || '未分卷', era: p => p.period || p.dynasty, author: p => p.author, mood: p => p.moods[0] || '未标情感', fame: p => fameName(p.fame) || '自己添加的', saved: p => day(p.saved), added: p => day(p.createdAt), seen: p => day(p.seenAt) };
const runs = (list, f) => { const out = []; let k; for (const p of list) { const x = f(p); if (!out.length || x !== k) out.push({ k: k = x, l: [] }); out.at(-1).l.push(p); } return out; };
// 返回诗和牌子混在一起的一列。牌子：{ g 名称, n 几首, by 按什么分的, sub 是不是第二层 }。一段里不到 MANY 首的，不再细分
const MANY = 30;
export function plaques(list, levels, front) {
  const [a, b] = levels, g = KEY[a], f2 = b !== 'author' && KEY[b], out = [];
  for (const [i, { k, l }] of (g ? runs(list, g) : [{ k: '', l: list }]).entries()) {
    if (k && (a !== 'author' || l.length > 1 || !i)) out.push({ g: k, n: l.length, by: a });
    if (l.length < MANY || (!front && !f2)) { out.push(...l); continue; }
    let n = 0; if (front) while (n < l.length && l[n].saved > 0) n++; const rest = l.slice(n);
    if (n) out.push({ g: '我收藏的', n, by: 'saved', sub: true }, ...l.slice(0, n)); if (!rest.length) continue;
    if (f2) for (const r of runs(rest, f2)) out.push({ g: r.k, n: r.l.length, by: b, sub: true }, ...r.l); else { if (n) out.push({ g: '其他', n: rest.length, by: '', sub: true }); out.push(...rest); }
  }
  return out;
}
