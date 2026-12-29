import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { get, mutate, open, toast } from './state.js';
import { AutoText, Dialog, Icon } from './ui.jsx';
import { TagEditor } from './Tags.jsx';
import { grab } from './grab.js';
import { autoTag, pullTags } from '../core/tagger.mjs';
import { HINTS, PARTS, askNew, isAsk, parseWhole, pickParts } from '../core/parts.mjs';
import { GuideBox, NOT_REPLY, copyAsk } from './GuideBox.jsx';
import { applyParts, findDuplicate } from '../core/library.mjs';
import { newPoem } from '../core/layer.mjs';
import { guessVolume } from '../core/volumes.mjs';
import { locate, setMark } from '../core/highlight.mjs';
import { firstLine, uid } from '../core/text.mjs';

export const urlIn = t => { const m = /^\s*(?:\S{0,20}[\s：:])?(https?:\/\/[^\s"'<>，。]+)\s*$/.exec(t || ''); return m ? m[1] : null; };
const FIELDS = ['forms', 'themes', 'moods', 'styles', 'times', 'images', 'schools', 'dynasty'];
const ANON = '无名氏';
// 卷是从题材和情绪推出来的，那两样一改就重推；自己选过的不动
const withVol = d => { if (d.touched.vol) return { ...d, why: { ...d.why, vol: '' } }; const g = guessVolume(d, get().lib.volumes); return { ...d, vol: g.vol, why: { ...d.why, vol: g.why } }; };
// 风格猜不准，就看这位诗人在诗库里的诗多半是什么风格
const styleOf = a => { const m = {}; for (const p of get().lib.poems) if (p.author === a) for (const x of p.styles) m[x] = (m[x] || 0) + 1; return Object.keys(m).sort((x, y) => m[y] - m[x]).slice(0, 1); };
const tagged = p => { const t = autoTag(p); return { ...t, dynasty: t.dynasty || get().lib.authors[p.author]?.dynasty || '', styles: styleOf(p.author) }; };
function draftOf(r, given = {}) {
  const t = tagged(r), parts = { ...pickParts({ ...r.sections, bio: r.bio }), ...r.parts };
  return withVol({ title: r.title || (r.text ? firstLine(r.text).replace(/[，。？！；].*$/, '') : ''), guessed: !r.title, author: r.author || '', pre: r.pre || '', text: r.text, quote: r.quote || '', cipai: t.cipai, dynasty: t.dynasty, forms: t.forms, themes: t.themes, moods: t.moods, styles: t.styles, times: t.times, images: t.images, schools: t.schools, tags: [], why: t.why, ...given, touched: Object.fromEntries(Object.keys(given).map(k => [k, true])),
    parts, from: r.url ? { source: 'web', site: r.site, url: r.url } : { source: r.ai ? 'ai' : 'paste' }, knownBio: t.bio, url: r.url || '', site: r.site || '' });
}
const quoted = (d, text, old = []) => { const at = locate(text, d.quote); return at ? setMark(old, { start: at[0], end: at[1] }, { star: true }, text) : old; }; // 从名句页收来的，把那一句标出来
const linkOf = d => ({ id: uid(), title: d.site || '原网页', url: d.url });
// 把认好的一首写进诗库，返回这首诗
function collect(d) {
  const text = d.text.trim();
  const p = newPoem({ title: d.title.trim() || '无题', author: d.author.trim().replace(/^佚名$/, '') || ANON, dynasty: d.dynasty || '未知', pre: d.pre.trim(), text, saved: Date.now(), vol: d.vol, volWhy: d.why.vol || '', forms: d.forms, cipai: d.cipai, themes: d.themes, moods: d.moods, styles: d.styles, times: d.times, images: d.images, schools: d.schools, tags: d.tags, highlights: quoted(d, text), sourceUrl: d.url, links: d.url ? [linkOf(d)] : [] });
  mutate(l => { const n = applyParts({ ...l, poems: [p, ...l.poems] }, p.id, d.parts, d.from); return d.knownBio && !d.parts.bio ? applyParts(n, p.id, { bio: d.knownBio }, { source: 'claude' }) : n; });
  return p;
}
export function AddPoem({ onClose, initial = '' }) {
  const [raw, setRaw] = useState(initial), [d, setD] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [many, setMany] = useState(null), [want, setWant] = useState(''); const url = urlIn(raw), urls = manyUrls(raw), bare = raw.trim() && raw.trim().length <= 30 && !/https?:|[，。？！；：\n]/.test(raw.trim());
  const go = async () => {
    setErr(''); if (urls.length > 1) { setMany(urls); return; } if (!url) { if (isAsk(raw)) { setErr(NOT_REPLY); return; } const { rest, tags } = pullTags(raw); setD(draftOf(parseWhole(rest), tags)); return; }
    setBusy(true); try { const r = await grab(url); setD(draftOf(r)); } catch (e) { setErr(navigator.onLine ? e.message : '当前没有联网。可以先粘贴正文，以后再补充资料。'); } setBusy(false);
  };
  useEffect(() => { if (initial && urlIn(initial)) go(); }, []);
  // 改了题目、作者或正文，没有手动动过的标签跟着重算
  const change = patch => setD(x => { const n = { ...x, ...patch }; if (['title', 'author', 'text'].some(k => k in patch)) { const t = tagged({ ...n, dynasty: x.touched.dynasty ? n.dynasty : '' }); for (const k of FIELDS) if (!x.touched[k]) n[k] = t[k]; n.cipai = t.cipai; n.why = t.why; n.knownBio = t.bio; } return withVol(n); });
  const dup = useMemo(() => d && findDuplicate(get().lib.poems, d), [d?.title, d?.author, d?.text]);
  const mine = useMemo(() => [...new Set(get().lib.poems.flatMap(p => p.tags))], []);
  const save = () => { const p = collect(d); toast(`已添加《${p.title}》`); open(p.id); };
  const mergeInto = () => { mutate(l => applyParts({ ...l, poems: l.poems.map(x => { if (x.id !== dup.id) return x; const text = x.text || d.text; return { ...x, text, stub: false, highlights: quoted(d, text, x.highlights), links: d.url && !x.links.some(k => k.url === d.url) ? [...x.links, linkOf(d)] : x.links }; }) }, dup.id, d.parts, d.from)); toast('已合并到已有的诗'); open(dup.id); };
  if (many) return <Many urls={many} onClose={onClose} />;
  if (!d) return <Dialog title="添加诗歌" onClose={onClose} foot={<><span class="hint">{url || urls.length > 1 ? <><Icon n="net" size={14} />抓取网页需要联网</> : '直接粘贴正文，无需联网'}</span><button type="button" class="btn pri" disabled={!raw.trim() || busy} onClick={go}>{busy ? '正在抓取…' : urls.length > 1 ? `抓取 ${urls.length} 个网址` : url ? '抓取' : '识别'}</button></>}>
    <GuideBox label="要添加的诗" value={raw} onInput={t => { setRaw(t); setErr(''); }} tip={want ? [`《${want}》的提问已复制`, '粘贴给任意 AI，再把它的回答完整粘贴到这里'] : ['在这里粘贴诗歌，也可以粘贴整个网页的文字', '带有“注释”“译文”“赏析”等小标题时，会自动归类', '也可以粘贴网址，每行一个', '没有资料？输入题目，或点右下角复制提问，请 AI 代为整理']} ask={askNew(want)} onEnter={() => { if (raw.trim() && !busy) go(); }} />
    {bare && <p class="bare">只有题目？<button type="button" class="btn" onClick={async () => { const w = raw.trim().replace(/\s+/g, ' '); await copyAsk(askNew(w)); setWant(w); setRaw(''); }}><Icon n="copy" size={15} />复制提问（含题目）</button></p>}
    {err && <p class="err" role="alert">{err}</p>}</Dialog>;
  return <Dialog title="核对内容" wide onClose={onClose} foot={<><button type="button" class="btn" onClick={() => setD(null)}>上一步</button><span class="hint">添加后可随时修改和补充</span>{dup && <button type="button" class="btn" onClick={mergeInto}>合并到已有的诗</button>}<button type="button" class="btn pri" disabled={!d.text.trim()} onClick={save}>{dup ? '仍然添加' : '添加到诗库'}</button></>}>
    {d.from.source === 'ai' && <p class="dup">以下内容由 AI 生成，建议添加前核对正文、年代和前人评语。</p>}
    {dup && <p class="dup">诗库中已有《{dup.title}》（{dup.author}）。</p>}
    <div class="two"><label class="lab">题目{d.guessed && <small>未识别到题目，暂用首句</small>}<input class="field" value={d.title} onInput={e => change({ title: e.currentTarget.value, guessed: false })} /></label><label class="lab">作者<input class="field" value={d.author} placeholder="无名氏" onInput={e => change({ author: e.currentTarget.value.trim() })} /></label></div>
    {d.pre && <label class="lab">小序<AutoText min={1} value={d.pre} onInput={v => change({ pre: v })} /></label>}
    <label class="lab">正文<AutoText class="poemtext" min={5} placeholder="在这里粘贴正文" value={d.text} onInput={v => change({ text: v })} /></label>
    <DraftParts d={d} setD={setD} has={!!(d.knownBio || get().lib.authors[d.author]?.bio)} />
    <div class="autotag"><h3>自动标签<small>题材、情感、风格由程序推测，请核对</small></h3><label class="volpick">分卷<select value={d.vol} onChange={e => change({ vol: e.currentTarget.value, touched: { ...d.touched, vol: true } })}><option value="">未分卷</option>{get().lib.volumes.map(v => <option key={v.name} value={v.name}>{v.name}，{v.desc}</option>)}</select></label><TagEditor value={d} why={d.why} onChange={p => change({ ...p, touched: { ...d.touched, [Object.keys(p)[0]]: true } })} />{mine.length > 0 && <p class="mine">常用的自定标签：{mine.map(t => <button key={t} type="button" aria-pressed={d.tags.includes(t)} class={d.tags.includes(t) ? 'on' : ''} onClick={() => change({ tags: d.tags.includes(t) ? d.tags.filter(x => x !== t) : [...d.tags, t] })}>{t}</button>)}</p>}</div>
  </Dialog>;
}
// 六个部分认出了哪些；点开就能改，空着的也可以当场写
function DraftParts({ d, setD, has }) {
  const [on, setOn] = useState('');
  return <div class="dparts"><h3>诗歌资料<small>点击可查看和修改；缺少的可在添加后补充</small></h3><div class="st6">{PARTS.map(({ key, name }) => { const ok = !!d.parts[key]?.trim() || (key === 'bio' && has); return <button key={key} type="button" class={`${ok ? '' : 'no'} ${on === key ? 'on' : ''}`} aria-expanded={on === key} onClick={() => setOn(on === key ? '' : key)}><i />{name}</button>; })}</div>
    {on && <><AutoText key={on} min={3} autoFocus value={d.parts[on] || ''} placeholder={on === 'bio' && has ? '诗库中已有这位作者的介绍' : HINTS[on]} onInput={t => setD(x => ({ ...x, parts: { ...x.parts, [on]: t } }))} /></>}</div>;
}
// 一次贴了好几个网址：逐个抓，自动打标签收进来；已有的只补空缺
const manyUrls = t => { const ls = (t || '').split(/\n+/).map(l => l.trim()).filter(Boolean), us = ls.map(l => (/https?:\/\/[^\s"'<>，。]+/.exec(l) || [])[0]); return us.filter(Boolean).length > 1 && us.filter(Boolean).length >= ls.length * .5 ? [...new Set(us.filter(Boolean))] : []; };
function Many({ urls, onClose }) {
  const [st, setSt] = useState(urls.map(() => ({ s: 'wait' }))), stop = useRef(false), [done, setDone] = useState(false);
  const one = async (url, i) => {
    const put = x => setSt(a => a.map((y, j) => j === i ? x : y)); put({ s: 'run' });
    try { const d = draftOf(await grab(url)), dup = findDuplicate(get().lib.poems, d); if (!d.text) throw new Error('未识别到诗歌');
      if (dup) { const before = get().lib; mutate(l => applyParts(l, dup.id, d.parts, d.from)); put({ s: 'ok', id: dup.id, t: dup.title, note: get().lib === before ? '已存在' : '已存在，补充了缺少的资料' }); return true; }
      const p = collect(d); put({ s: 'ok', id: p.id, t: `${p.title}　${p.author}`, note: `分卷：${p.vol || '未分卷'}` }); return true; }
    catch (e) { put({ s: 'bad', note: navigator.onLine ? e.message : '没有联网' }); return false; }
  };
  const go = async only => { setDone(false); stop.current = false; for (let i = 0; i < urls.length && !stop.current; i++) { if (only && !only.includes(i)) continue; await one(urls[i], i); if (i < urls.length - 1 && !stop.current) await new Promise(r => setTimeout(r, window.shikuFast ? 50 : 4000)); } setDone(true); };
  useEffect(() => { go(); return () => { stop.current = true; }; }, []);
  const bad = st.map((x, i) => x.s === 'bad' ? i : -1).filter(i => i >= 0), ok = st.filter(x => x.s === 'ok').length;
  return <Dialog wide title="批量添加" onClose={onClose} foot={<><span class="hint">{done ? `成功 ${ok} 个${bad.length ? `，失败 ${bad.length} 个` : ''}` : '为避免被网站限制，每个网址间隔几秒'}</span>{done && bad.length > 0 && <button type="button" class="btn" onClick={() => go(bad)}>重试失败的</button>}<button type="button" class="btn pri" onClick={onClose}>{done ? '完成' : '停止'}</button></>}>
    <ul class="many">{urls.map((u, i) => <li key={u} class={st[i].s}><span>{st[i].t || u}</span><em>{st[i].s === 'run' ? '正在抓取…' : st[i].s === 'wait' ? '等待中' : st[i].note}</em>{st[i].id && done && <button type="button" onClick={() => open(st[i].id)}>打开</button>}</li>)}</ul></Dialog>;
}

