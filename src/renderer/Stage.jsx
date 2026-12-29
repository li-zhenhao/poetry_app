// 正文区：竖排或横排。点一行，这一行的意思、生僻词和典故就在它旁边展开，像书里的夹注；同时可以收藏、加粗、上色、批注。
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { patchPoem, set, setting, toast } from './state.js';
import { Acts, AutoText, Btn, Dialog, Pair, Pop } from './ui.jsx';
import { isHeading, hanCount } from '../core/text.mjs';
import { markAt, segments, sentenceAt, setMark } from '../core/highlight.mjs';
import { alignLines, joinLines, parseNotes } from '../core/parts.mjs';
import { pinyinMarks } from '../core/rare.mjs';
import { cite } from '../core/shinang.mjs';

const COLORS = [['gold', '藤黄'], ['lotus', '藕荷'], ['bamboo', '竹青'], ['sky', '天青']];
// 平时横排；设成竖排后，现代诗、外国诗和很长的诗仍用横排，除非在那一首上单独改过
const unfit = p => /现代诗|外国诗|歌词|文|赋/.test(p.forms.join()) || hanCount(p.text) > 420 || /[a-z]{4}/i.test(p.text);
export const layoutOf = (p, st) => p.layout || (st.layout === 'v' && !unfit(p) ? 'v' : 'h');
export const pickLayout = (p, k) => { patchPoem(p.id, { layout: k === 'v' && unfit(p) ? 'v' : '' }); setting({ layout: k }); };

// 竖排时一联放不进一列，就在标点处换列，不把一个字孤零零甩到下一列
function pack(l, cap) {
  if (l.length <= cap) return [[0, l.length]]; const parts = l.match(/[^，。？！；：、,.?!;]+[，。？！；：、”’」』》,.?!;]*|[，。？！；：、,.?!;]+/g) || [l]; const out = []; let from = 0, len = 0;
  for (const x of parts) { if (len && len + x.length > cap) { out.push([from, from + len]); from += len; len = 0; } len += x.length; }
  out.push([from, from + len]); return out;
}
// 在一段里按注音的位置再切开；每一小段仍只有一个文字节点，选字不受影响
function cutMarks(g, marks) {
  const e = g.s + g.t.length, ms = marks.filter(m => m.s >= g.s && m.e <= e); if (!ms.length) return [g]; const out = []; let at = g.s;
  for (const m of ms) { if (m.s > at) out.push({ ...g, s: at, t: g.t.slice(at - g.s, m.s - g.s) }); out.push({ ...g, s: m.s, t: g.t.slice(m.s - g.s, m.e - g.s), py: m.py }); at = m.e; }
  if (at < e) out.push({ ...g, s: at, t: g.t.slice(at - g.s) }); return out;
}
function useWidth(ref) { const [w, set] = useState(0); useLayoutEffect(() => { const f = () => set(ref.current?.clientWidth || 0), o = new ResizeObserver(f); f(); o.observe(ref.current); return () => o.disconnect(); }, []); return w; }
function useHeight() { const [h, set] = useState(innerHeight); useEffect(() => { const f = () => set(innerHeight); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []); return h; }

// 正文由许多小段 <span data-s="起始位置"> 组成，下面几个函数在屏幕位置和正文位置之间换算
const spans = root => [...root.querySelectorAll('[data-s]')];
function posAt(el, e) { const c = document.caretPositionFromPoint?.(e.clientX, e.clientY), o = c && c.offsetNode === el.firstChild ? Math.min(c.offset, el.textContent.length - 1) : 0; return +el.dataset.s + o; }
const pieces = (all, s, e) => all.flatMap(x => { const o = +x.dataset.s, a = Math.max(0, s - o), b = Math.min(x.textContent.length, e - o); return b > a ? [{ t: x.firstChild, a, b }] : []; });
const toRange = ({ t, a, b }) => { const r = document.createRange(); r.setStart(t, a); r.setEnd(t, b); return r; };
function selectionRange(root) {
  const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return null; const r = sel.getRangeAt(0); if (!root.contains(r.commonAncestorContainer)) return null;
  let s = Infinity, e = -1;
  for (const el of spans(root)) { if (!r.intersectsNode(el)) continue; const o = +el.dataset.s, n = el.textContent.length, t = el.firstChild; const a = r.startContainer === t ? r.startOffset : 0, b = r.endContainer === t ? r.endOffset : n; if (b <= a) continue; s = Math.min(s, o + a); e = Math.max(e, o + b); }
  return e > s ? { s, e, rect: r.getBoundingClientRect() } : null;
}
const styleOf = hs => { const c = [...hs].reverse().find(h => h.color)?.color, note = hs.some(h => h.note); return `${c ? 'hl ' + c : ''}${hs.some(h => h.bold) ? ' bd' : ''}${hs.some(h => h.star) ? ' st' : ''}${note ? ' noted' : ''}`; };

// 一排记号按钮，作用在 [s, e) 这一段上
function MarkBar({ p, s, e, onNote, onEdit, onDone }) {
  const h = p.highlights.find(x => !x.lost && x.start === s && x.end === e), put = v => { patchPoem(p.id, q => ({ highlights: setMark(q.highlights, { start: s, end: e }, v, q.text) })); onDone?.(); };
  const copy = async () => { await navigator.clipboard.writeText(cite(p.text.slice(s, e), p)); onDone?.(); toast('已复制这一句及出处'); };
  return <div class="mbar" onMouseUp={x => x.stopPropagation()} onClick={x => x.stopPropagation()}><Btn icon="star" fill={h?.star ? 1 : undefined} class={h?.star ? 'fav' : ''} label={h?.star ? '取消收藏这一句' : '收藏这一句'} onClick={() => put({ star: !h?.star })} /><Btn icon="bold" class={h?.bold ? 'down' : ''} label={h?.bold ? '取消加粗' : '加粗'} onClick={() => put({ bold: !h?.bold })} />
    {COLORS.map(([c, n]) => <button key={c} type="button" class={`sw ${c} ${h?.color === c ? 'on' : ''}`} title={h?.color === c ? '去掉颜色' : n} aria-label={h?.color === c ? `去掉${n}` : `用${n}标出`} onClick={() => put({ color: h?.color === c ? '' : c })} />)}<Btn icon="note" class={h?.note ? 'down' : ''} label={h?.note ? '修改批注' : '添加批注'} onClick={x => onNote(x.currentTarget.getBoundingClientRect(), h?.note || '')} /><Btn icon="copy" label="复制这一句" onClick={copy} />{onEdit && <Btn icon="edit" label="修改这一句的释义" onClick={onEdit} />}</div>;
}

// 夹注
function Note({ p, on, title, sense, words, notes, bar, reveal, onFill, onEdit }) {
  const ref = useRef(); useLayoutEffect(() => { if (on && reveal) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }, [on, reveal]);
  if (!on && !sense && !words.length && !notes.length) return null;
  return <aside ref={ref} class={`jz ${on ? 'on' : ''}`}><div class="jt">{sense && <p class="yi">{sense}</p>}{words.map((w, i) => <p key={w.w + i} class="w"><b>{w.w}</b>{w.py && <small>{w.py}</small>}{w.m}</p>)}{notes.map(h => <p key={h.id} class="my">{h.note}</p>)}
    {!sense && on && !title && <p class="none">这一句暂无释义。<button type="button" onClick={onEdit}>自己填写</button><button type="button" onClick={onFill}>粘贴或联网补充</button></p>}</div>{on && bar}</aside>;
}

// 改一行的意思和词语
function EditLine({ p, row, line, sense, mine, onClose }) {
  const [t, setT] = useState(sense), [w, setW] = useState(mine.map(x => `${x.w}${x.py && !/[，\u4e00-\u9fff]/.test(x.py) ? `（${x.py}）` : ''}：${x.m}`).join('\n'));
  const save = () => {
    patchPoem(p.id, q => {
      const { rows, loose } = alignLines(q.notes.tr?.text, q.text), us = rows.length ? rows : q.text.split('\n').map(l => l.trim()).filter(l => l && !isHeading(l)).map(x => ({ q: x, t: '' }));
      const tr = [joinLines(us.map((r, i) => i === row ? { ...r, t: t.trim() } : r)), loose.join('\n')].filter(Boolean).join('\n');
      const gone = new Set(mine.map(x => x.w)), rest = (q.notes.an?.text || '').split('\n').filter(l => l.trim() && !gone.has(parseNotes(l)[0]?.w)), an = [...rest, ...w.split('\n').map(x => x.trim()).filter(Boolean)].join('\n');
      return { notes: { ...q.notes, tr: tr ? (tr === q.notes.tr?.text ? q.notes.tr : { text: tr, source: 'self' }) : undefined, an: an ? (an === q.notes.an?.text ? q.notes.an : { text: an, source: 'self' }) : undefined } };
    }); onClose();
  };
  return <Dialog title="这一行" onClose={onClose} foot={<Pair onNo={onClose} onYes={save} />}><p class="qline">{line}</p><label class="lab">意思<AutoText min={2} autoFocus value={t} onInput={setT} placeholder="用自己的话写出这一句的意思" /></label><label class="lab">词语和典故<AutoText min={3} value={w} onInput={setW} placeholder={'每行一条，拼音可省略\n例：觞（shāng）：酒杯'} /></label></Dialog>;
}

export function Stage({ p, layout, size, at, gloss = [], pinyin, expand }) {
  const root = useRef(), scroller = useRef(), [open, setOpen] = useState(null), [pop, setPop] = useState(null), [edit, setEdit] = useState(null); // open：点开的那一行和句子 { row, s, e }
  const { text } = p, rows = useMemo(() => { let off = 0, n = -1, head = ''; return text.split('\n').map(l => { const s = off; off += l.length + 1; const h = isHeading(l); if (h) head = l.replace(/[【】]/g, ''); else if (l) n++; return { l, s, h, n: h || !l ? -1 : n, head }; }); }, [text]), heads = rows.filter(r => r.h);
  const vh = useHeight(), per = size * 1.13, avail = Math.min(780, Math.max(430, vh - 134)), need = Math.max(Math.max(...rows.map(r => r.l.length)) * per + 98, Math.min(p.title.length, 16) * size * 1.63 + 98), high = Math.round(need <= avail ? Math.max(430, need) : avail), cap = Math.floor((high - 92) / per);
  const marks = useMemo(() => pinyin ? pinyinMarks(p, gloss) : [], [pinyin, gloss, text]), sense = useMemo(() => alignLines(p.notes.tr?.text, text), [p.notes.tr?.text, text]);
  const info = useMemo(() => rows.map(r => { if (r.n < 0) return null; const s = r.s, e = s + r.l.length, whole = r.head && !sense.rows.length && sense.loose.find(l => l.startsWith(r.head + '：')); return { sense: sense.rows[r.n]?.t || whole || '', words: gloss.filter(g => g.m && g.at.some(a => a >= s && a < e)), notes: p.highlights.filter(h => h.note && !h.lost && h.start >= s && h.start < e) }; }), [rows, sense, gloss, p.highlights]);
  // 正文里找不到的注释（多半是题目里的词），点题目时看
  const about = useMemo(() => gloss.filter(g => g.m && !g.at.length), [gloss]);
  const jump = (o, smooth) => { const el = spans(root.current).filter(x => +x.dataset.s <= o).pop(); if (el) el.scrollIntoView({ block: layout === 'v' ? 'nearest' : 'center', inline: 'center', behavior: smooth ? 'smooth' : 'instant' }); return el; };
  useLayoutEffect(() => { setPop(null); setOpen(null); if (scroller.current) scroller.current.scrollLeft = 0; if (at != null) { const el = jump(at); el?.closest('.ln')?.classList.add('flash'); const row = rows.findIndex(r => at >= r.s && at <= r.s + r.l.length); if (row >= 0 && rows[row].n >= 0) { const [s, e] = sentenceAt(text, Math.min(at, text.length - 1)); setOpen({ row, s, e }); } } }, [p.id, at, layout]);
  const done = () => { setPop(null); getSelection().removeAllRanges(); };
  const up = () => setTimeout(() => { const r = root.current && selectionRange(root.current); if (r) setPop({ s: r.s, e: r.e, at: { x: r.rect.left + r.rect.width / 2, top: r.rect.top, bottom: r.rect.bottom, above: true } }); });
  const click = e => {
    if (e.target.closest('.jz')) return; const el = e.target.closest('[data-s]'); if (!getSelection().isCollapsed) return; if (!el) { setOpen(null); return; }
    if (el.dataset.s === 't') return; const pos = posAt(el, e), row = rows.findIndex(r => pos >= r.s && pos <= r.s + r.l.length); if (row < 0 || rows[row].n < 0) return;
    const whole = e.detail === 2, h = !whole && markAt(p.highlights, pos), [s, en] = whole ? [rows[row].s, rows[row].s + rows[row].l.length] : h ? [h.start, h.end] : sentenceAt(text, pos);
    if (whole) getSelection().removeAllRanges(); setOpen(o => o && !whole && e.detail === 1 && o.row === row && o.s === s && o.e === en ? null : { row, s, e: en });
  };
  const saveNote = () => { patchPoem(p.id, q => ({ highlights: setMark(q.highlights, { start: pop.s, end: pop.e }, { note: pop.note.trim() }, q.text) })); done(); };
  useEffect(() => { const k = e => { if (e.key === 'Escape' && (pop || open) && !document.querySelector('dialog[open]')) { e.stopPropagation(); if (pop) done(); else setOpen(null); } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); }, [pop, open]);
  // 点中的句子淡淡标出来，有注的词下面画一道点线。都用 CSS 高亮，不改动正文的结构
  useEffect(() => {
    if (!window.Highlight || !root.current) return; const all = spans(root.current), sel = pop || open;
    CSS.highlights.set('word', new Highlight(...gloss.filter(g => g.m).flatMap(g => g.at.flatMap(a => pieces(all, a, a + g.w.length).map(toRange))))); if (sel && !p.highlights.some(h => h.color && !h.lost && h.start === sel.s && h.end === sel.e)) CSS.highlights.set('tap', new Highlight(...pieces(all, sel.s, sel.e).map(toRange))); else CSS.highlights.delete('tap');
    return () => { CSS.highlights.delete('tap'); CSS.highlights.delete('word'); };
  }, [open, pop, gloss, layout, size, high, marks, p.highlights, expand]);
  // 横排又全部展开时，地方够宽就把释义放在诗句右边，同一行对着看
  const wide = useWidth(scroller), long = Math.max(...rows.map(r => r.l.length)), side = expand && layout === 'h' && long * size * 1.05 + 300 <= wide;
  const equal = new Set(rows.filter(r => r.n >= 0).map(r => r.l.length)).size <= 2;
  const line = ({ l, s, h }, cont) => <p key={s} class={h ? 'ln head' : cont ? 'ln cont' : 'ln'}>{segments(p.highlights, s, s + l.length, text).flatMap(g => cutMarks(g, marks)).map(g => <span key={g.s} data-s={g.s} data-py={g.py} class={`${styleOf(g.hs)} ${g.py ? 'py' : ''}`}>{g.t}</span>)}</p>;
  const noteAt = (rect, note) => setPop({ s: open.s, e: open.e, noting: true, note, at: { x: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom, above: true } });
  const fill = () => set({ dialog: 'fill', fillId: p.id });
  const cur = edit !== null && rows[edit];
  return <div class={`stage ${layout}`} style={{ '--fs': size + 'px' }}>
    <div class="scroller" ref={scroller}><article ref={root} class={`poem ${equal ? 'even' : ''} ${expand ? 'all' : ''} ${side ? 'beside' : ''}`} onMouseUp={up} onClick={click} lang="zh" style={layout === 'v' ? { height: high } : undefined}>
      <header>{about.length ? <h2 class="can" title="查看题目中的词语" onClick={e => { e.stopPropagation(); setOpen(o => o?.row === -1 ? null : { row: -1, s: -1, e: -1 }); }}>{p.title}</h2> : <h2>{p.title}</h2>}<p class="who">{p.dynasty && !['未知', '外国'].includes(p.dynasty) && <small>{p.dynasty}</small>}{p.author}</p></header>
      {about.length > 0 && (open?.row === -1 || expand) && <Note p={p} on={open?.row === -1} title sense="" words={about} notes={[]} reveal={open?.row === -1} />}
      {p.pre && <p class="pre">{p.pre}</p>}
      <div class="body">{rows.flatMap((r, i) => { if (!r.l) return [<p key={r.s} class="gap" />]; const out = layout === 'v' ? pack(r.l, cap).map(([a, b], k) => line({ l: r.l.slice(a, b), s: r.s + a, h: r.h }, k > 0)) : [line(r)]; const on = open?.row === i;
        if (info[i] && (on || expand)) out.push(<Note key={'n' + i} p={p} on={on} {...info[i]} reveal={open && open.row + (expand ? 'e' : '')} onFill={fill} onEdit={() => setEdit(i)} bar={on && <MarkBar p={p} s={open.s} e={open.e} onNote={noteAt} onEdit={() => setEdit(i)} />} />); return out; })}</div>
    </article></div>
    {heads.length > 3 && <label class="jump">跳到 <select onChange={e => { jump(+e.currentTarget.value, true); }}>{heads.map(h => <option key={h.s} value={h.s}>{h.l.replace(/[【】]/g, '')}</option>)}</select></label>}
    {pop && <Pop at={pop.at} onClose={() => setPop(null)} class="hlpop">{pop.noting ? <div class="noting"><AutoText min={2} value={pop.note} placeholder="写下你对这一句的感受" autoFocus onInput={note => setPop({ ...pop, note })} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveNote(); }} /><Acts yes="保存批注" onNo={done} onYes={saveNote} /></div>
      : <MarkBar p={p} s={pop.s} e={pop.e} onDone={done} onNote={(r, note) => setPop({ ...pop, noting: true, note })} />}</Pop>}
    {cur && <EditLine p={p} row={cur.n} line={cur.l} sense={sense.rows[cur.n]?.t || ''} mine={info[edit].words.filter(w => !w.auto)} onClose={() => setEdit(null)} />}
  </div>;
}
