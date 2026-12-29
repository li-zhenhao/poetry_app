// 诗签墙和列表。诗很多，只画出眼前的那几排。
import { useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { memo } from 'preact/compat';
import { open } from './state.js';
import { Dot, moodVar } from './ui.jsx';
import { bodyLines, hanCount, splitTitle } from '../core/text.mjs';
import { clauseOf, markRange } from '../core/search.mjs';
import { descOf } from '../core/volumes.mjs';
import { plaques } from '../core/sort.mjs';

const headline = p => p.highlights.find(h => !h.lost && (h.star || h.color)) || null;
const cut = (t, n) => t.length > n ? t.slice(0, n) + '…' : t;
function Marked({ text, query }) { const r = query && markRange(text, query); return r ? <>{text.slice(0, r[0])}<mark class="hit">{text.slice(r[0], r[1])}</mark>{text.slice(r[1])}</> : text; }
export const atOf = (p, line) => { const i = line ? p.text.indexOf(line) : -1; return i < 0 ? null : i; };
// 签上写哪一句：标记过的优先，否则首句；题目已经用了首句的（许多词），写下一句
function says(p, sub) { const hl = headline(p); if (hl) return [hl.quote.split('\n')[0], hl]; const l = bodyLines(p.text)[0] || '', k = sub && l.startsWith(sub) && /^[，。？！、；：]/.test(l.slice(sub.length)) ? l.slice(sub.length + 1) : l; return [k || bodyLines(p.text)[1] || (p.stub ? '仅保存了链接' : ''), null]; }

// 只画看得见的行。高度固定的一排排，算出从哪一排画到哪一排
function useWindow(scroller, rowH, rows, over = 1) {
  const [w, set] = useState({ a: 0, b: 4 });
  useLayoutEffect(() => {
    const el = scroller.current; if (!el) return; let raf = 0;
    const f = () => { raf = 0; const a = Math.max(0, Math.floor(el.scrollTop / rowH) - over), b = Math.min(rows, Math.ceil((el.scrollTop + el.clientHeight) / rowH) + over); set(o => o.a === a && o.b === b ? o : { a, b }); }, on = () => { raf ||= requestAnimationFrame(f); };
    f(); el.addEventListener('scroll', on, { passive: true }); const ro = new ResizeObserver(on); ro.observe(el); return () => { el.removeEventListener('scroll', on); ro.disconnect(); cancelAnimationFrame(raf); };
  }, [rowH, rows]);
  return w;
}
function useCols(scroller, min, pad) { const [n, set] = useState(16); useLayoutEffect(() => { const el = scroller.current, f = () => set(Math.max(1, Math.floor((el.clientWidth - pad) / min))); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []); return n; }

// 诗签：颜色是情感，长短是篇幅。收藏过的，签头的孔是金色的。
const Slip = memo(function Slip({ p, line, query }) {
  const n = Math.max(20, hanCount(p.text)), h = Math.round(214 + Math.min(1, Math.log2(n / 20) / 4.2) * 126), [a, b] = splitTitle(p.title), [head, sub] = a === '诗经' ? [b, a] : [a, b], [say, hl] = says(p, a === '诗经' ? '' : sub), show = line ? clauseOf(line, query) : say;
  return <button type="button" class={`slip ${p.saved ? 'sv' : ''}`} style={{ ...moodVar(p.moods[0]), height: h }} onClick={() => open(p.id, atOf(p, line))} aria-label={`${p.title}，${p.author}`} title={`${p.title}　${p.author}${p.moods.length ? '　' + [...p.themes, ...p.moods].join('、') : ''}`}>
    <span class="cap" /><span class="txt"><span class="t">{head}{sub && <small>{sub}</small>}</span><span class="q"><span class={!line && hl?.color ? 'hl ' + hl.color : ''}><Marked text={cut(show, 24)} query={line && query} /></span></span></span><span class="by">{p.author}</span></button>;
}, (a, b) => a.p === b.p && a.line === b.line && a.query === b.query);

export function Wall({ list, hits, levels, front, query, volumes, scroller }) {
  const items = useMemo(() => plaques(list, levels, front), [list, levels.join(), front]);
  const cols = useCols(scroller, 72, 40), rows = Math.ceil(items.length / cols), { a, b } = useWindow(scroller, 372, rows);
  return <div class="wall" style={{ height: rows * 372 }}><div class="wgrid" style={{ top: a * 372, gridTemplateColumns: `repeat(${cols}, 1fr)` }}>{items.slice(a * cols, b * cols).map((x, i) => x.id ? <Slip key={x.id} p={x} line={hits?.get(x.id)} query={query} />
    : <div key={'g' + x.g + (a * cols + i)} class={`plaque ${x.by === 'mood' || x.by === 'vol' ? x.by : ''} ${x.sub ? 'sub' : ''}`} style={x.by === 'mood' ? moodVar(x.g) : undefined}><h2>{x.g}</h2>{x.by === 'vol' && descOf(volumes, x.g) && <p>{descOf(volumes, x.g)}</p>}<span>{x.n}</span></div>)}</div></div>;
}
export function List({ list, hits, query, scroller }) {
  const { a, b } = useWindow(scroller, 46, list.length, 6);
  return <ul class="rows" style={{ height: list.length * 46 }}>{list.slice(a, b).map((p, i) => { const line = hits?.get(p.id), [say] = says(p);
    return <li key={p.id} style={{ top: (a + i) * 46 }}><button type="button" class="row" onClick={() => open(p.id, atOf(p, line))}><i class="bar" style={moodVar(p.moods[0])} /><span class="t">{p.saved > 0 && <i class="knot" title="已收藏" />}{p.title}</span><span class="by">{p.author}<small>{p.period || p.dynasty}</small></span><span class="q"><Marked text={line || say} query={line && query} /></span><span class="tg">{[...p.themes, ...p.moods].slice(0, 3).join(' · ')}</span></button></li>; })}</ul>;
}

export function Quotes({ list }) {
  const all = list.flatMap(p => p.highlights.filter(h => !h.lost && (h.star || h.color || h.note)).map(h => ({ p, h }))).sort((a, b) => (b.h.createdAt || 0) - (a.h.createdAt || 0));
  if (!all.length) return <div class="empty"><h2>还没有摘句</h2><p>打开一首诗，点击喜欢的句子，再点星号收藏，就会出现在这里。</p></div>;
  return <div class="quotes">{all.map(({ p, h }) => <figure key={h.id} class={h.color || 'plainq'}><button type="button" onClick={() => open(p.id, h.start)}><blockquote>{h.quote.split('\n').map((l, i, a) => <p key={i}>{i === a.length - 1 ? l.replace(/[，；、]$/, '') : l}</p>)}</blockquote></button>{h.note && <p class="nt">{h.note}</p>}<figcaption><Dot mood={p.moods[0]} />{p.author}《{p.title}》</figcaption></figure>)}</div>;
}
