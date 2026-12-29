import { useEffect, useMemo, useState } from 'preact/hooks';
import { api, ask, close, goFilter, mutate, open, patchPoem, set, setting, toast } from './state.js';
import { Acts, AutoText, Btn, Dialog, Icon, Pair, Seg, keyName, moodVar, under } from './ui.jsx';
import { Stage, layoutOf, pickLayout } from './Stage.jsx';
import { TagEditor } from './Tags.jsx';
import { Parts } from './Parts.jsx';
import { CopyBtn, SaveBtn } from './Mine.jsx';
import { fromWeb, webUrl } from './Fill.jsx';
import { glossOf } from '../core/rare.mjs';
import { suggest } from '../core/similar.mjs';
import { applyParts, removePoem } from '../core/library.mjs';
import { reanchor } from '../core/highlight.mjs';
import { uid } from '../core/text.mjs';

const Li = ({ o, why }) => <li style={moodVar(o.moods[0])}><button type="button" class="go" onClick={() => open(o.id)}><b>{o.title}</b>{why !== undefined && <small>{o.author}</small>}</button>{why && <p>{why}</p>}</li>;
function Nearby({ p, lib }) {
  const same = useMemo(() => p.author === '无名氏' ? [] : lib.poems.filter(x => x.author === p.author && x.id !== p.id).sort((a, b) => b.fame - a.fame), [p.id, lib.poems.length]), near = useMemo(() => p.text ? suggest(p, lib.poems) : [], [p.id, p.moods, p.themes, p.styles, lib.poems.length]);
  return <>{near.length > 0 && <section class="rail-sec"><header><h3>相近的诗</h3></header><ul class="rel">{near.map(x => <Li key={x.poem.id} o={x.poem} why={x.why} />)}</ul></section>}
    {same.length > 0 && <section class="rail-sec"><header><h3>{p.author}的诗</h3>{same.length > 6 && <button type="button" class="link" onClick={() => goFilter('author', p.author)}>全部 {same.length + 1} 首</button>}</header><ul class="rel plain">{same.slice(0, 6).map(o => <Li key={o.id} o={o} />)}</ul></section>}</>;
}
function Links({ p }) {
  const [form, setForm] = useState(null); const q = encodeURIComponent(p.title.replace(/[·・].*/, m => ' ' + m.slice(1)) + ' ' + p.author);
  const ok = form && /^https?:\/\/\S+\.\S+/.test(form.url.trim());
  const save = () => { const url = form.url.trim(); patchPoem(p.id, x => ({ links: [...x.links, { id: uid(), url, title: form.title.trim() || new URL(url).hostname.replace(/^www\./, '') }] })); setForm(null); };
  return <section class="rail-sec"><header><h3>外部链接</h3><span class="net"><Icon n="net" size={13} />打开时需联网</span><Btn icon="plus" label="添加链接" onClick={() => setForm({ url: '', title: '' })} /></header>
    <ul class="links">{p.links.map(l => <li key={l.id}><button type="button" class="go" title={l.url} onClick={() => api.open(l.url)}><Icon n="out" size={14} />{l.title}</button><Btn icon="x" label="删除链接" onClick={() => patchPoem(p.id, x => ({ links: x.links.filter(y => y.id !== l.id) }), '已删除链接')} /></li>)}</ul>
    {form && <div class="lform"><input class="field" autoFocus placeholder="https://" value={form.url} onInput={e => setForm({ ...form, url: e.currentTarget.value })} onKeyDown={e => e.key === 'Enter' && ok && save()} /><input class="field" placeholder="链接名称，如“叶嘉莹讲解”" value={form.title} onInput={e => setForm({ ...form, title: e.currentTarget.value })} onKeyDown={e => e.key === 'Enter' && ok && save()} /><Acts yes="添加" off={!ok} onNo={() => setForm(null)} onYes={save} /></div>}
    <p class="hunt">在其他网站搜索：{[['百度', `https://www.baidu.com/s?wd=${q}`], ['维基文库', `https://zh.wikisource.org/w/index.php?search=${q}`], ['必应', `https://cn.bing.com/search?q=${q}`]].map(([n, u]) => <button key={n} type="button" onClick={() => api.open(u)}>{n}</button>)}</p></section>;
}
const Marks = ({ p, onGo }) => { const hs = p.highlights.filter(h => h.note || h.lost || h.star); if (!hs.length) return null; return <section class="rail-sec"><header><h3>我的标记</h3></header><ul class="marks">{hs.map(h => <li key={h.id} class={h.color || ''}><button type="button" class="go" disabled={h.lost} onClick={() => onGo(h.start)}>{h.star && <Icon n="star" size={12} fill />}{h.quote.replace(/\n/g, ' ')}</button>{(h.lost || h.note) && <p>{h.lost ? '正文修改后，找不到这一句了。' : ''}{h.note}</p>}</li>)}</ul></section>; };

function EditPoem({ p, onClose }) {
  const [d, setD] = useState({ title: p.title, author: p.author, pre: p.pre, text: p.text }); const f = k => e => setD({ ...d, [k]: e?.currentTarget ? e.currentTarget.value : e });
  const save = () => { const text = d.text.replace(/\r/g, '').trim(); patchPoem(p.id, x => ({ ...d, title: d.title.trim() || x.title, author: d.author.trim() || '无名氏', pre: d.pre.trim(), text, stub: x.stub && !text, highlights: reanchor(x.highlights, text) })); onClose(); };
  return <Dialog title="修改原文" wide onClose={onClose} foot={<Pair onNo={onClose} onYes={save} />}>
    <div class="two"><label class="lab">题目<input class="field" value={d.title} onInput={f('title')} /></label><label class="lab">作者<input class="field" value={d.author} onInput={f('author')} /></label></div><label class="lab">小序<AutoText min={1} value={d.pre} onInput={f('pre')} /></label><label class="lab">正文<AutoText class="poemtext" min={8} value={d.text} onInput={f('text')} /></label></Dialog>;
}

export function Reader({ s, p, step, pos }) {
  const { lib } = s, st = lib.settings, layout = layoutOf(p, st), author = lib.authors[p.author], [edit, setEdit] = useState(false), [busy, setBusy] = useState(false), [at, setAt] = useState(s.openAt);
  useEffect(() => { document.querySelector('.reader')?.scrollTo(0, 0); setAt(s.openAt); setBusy(false); }, [p.id, s.openAt]);
  const hasUrl = !!webUrl(p), py = st.pinyin !== false, gloss = useMemo(() => p.text ? glossOf(p) : [], [p.text, p.notes.an?.text]), fill = () => set({ dialog: 'fill', fillId: p.id });
  const pull = async () => { setBusy(true); try { const r = await fromWeb(p, webUrl(p)); mutate(l => applyParts(l, p.id, r.parts, r.from)); toast(r.gotText ? '已抓取正文' : '网页中未识别到正文'); } catch (e) { toast(`抓取失败：${e.message}`, { bad: true }); } setBusy(false); };
  const drop = e => ask(under(e.currentTarget), `删除《${p.title}》？`, { yes: '删除', note: /^b\d+$/.test(p.id) ? '删除后可在“设置”中恢复，收藏和笔记会保留。' : '这是你自己添加的诗，删除后无法恢复。', run: () => { mutate(l => removePoem(l, p.id), `已删除《${p.title}》`); close(); } });
  return <div class="reader"><div class="rbar drag"><Btn icon="back" class="ret" onClick={close}>返回</Btn><span class="pos">{pos}</span><Btn icon="back" label={`上一首（${keyName('[')}）`} onClick={() => step(-1)} /><Btn icon="fwd" label={`下一首（${keyName(']')}）`} onClick={() => step(1)} /><span class="sp" />
      {p.text && <><Seg label="排版" options={[['h', '横排'], ['v', '竖排']]} value={layout} onPick={k => pickLayout(p, k)} />
        <button type="button" class={`btn sense ${st.expand ? 'on' : ''}`} aria-pressed={!!st.expand} title={st.expand ? '收起逐句释义' : '显示每一句的释义、生僻词和典故'} onClick={() => setting({ expand: !st.expand })}><Icon n="sense" size={16} />逐句释义</button><button type="button" class={`btn py ${py ? 'on' : ''}`} aria-pressed={py} title={py ? '隐藏生僻字注音' : '显示生僻字注音'} onClick={() => setting({ pinyin: !py })}>注音</button><button type="button" class="btn fs" aria-label="缩小字号" title="缩小字号" onClick={() => setting({ poemSize: Math.max(18, st.poemSize - 2) })}>字<sup>−</sup></button><button type="button" class="btn fs big" aria-label="放大字号" title="放大字号" onClick={() => setting({ poemSize: Math.min(44, st.poemSize + 2) })}>字<sup>+</sup></button></>}
      <Btn icon="edit" label="修改原文" onClick={() => setEdit(true)} /><Btn icon="trash" label="删除这首诗" onClick={drop} /><CopyBtn p={p} /><SaveBtn p={p} /></div>
    <div class="rgrid"><main style={moodVar(p.moods[0])}>
      {p.text ? <Stage key={p.id} p={p} layout={layout} size={st.poemSize} at={at} gloss={gloss} pinyin={py} expand={!!st.expand} /> : <div class="stage stubbed"><h2>{p.title}</h2><p class="who">{p.author}</p><p>这首诗仅保存了链接，没有正文。</p>{hasUrl && <div class="acts"><button type="button" class="btn pri" disabled={busy} onClick={pull}><Icon n="net" size={16} />{busy ? '正在抓取…' : '联网抓取正文'}</button></div>}<button type="button" class="btn" onClick={() => setEdit(true)}>粘贴正文</button></div>}
      {p.text && <p class="under">{st.expand ? '' : '点击诗句可查看释义、生僻词和典故；选中文字可做标记'}</p>}
      <Parts key={p.id} p={p} author={author} onFill={fill} />
    </main><aside class="rail"><section class="rail-sec"><header><h3>标签</h3></header><TagEditor link value={p} onChange={patch => patchPoem(p.id, patch)} />{p.books.length > 0 && <p class="books">收录于{p.books.map(b => <button key={b} type="button" onClick={() => goFilter('books', b)}>《{b}》</button>)}</p>}</section><Marks p={p} onGo={o => { setAt(null); setTimeout(() => setAt(o)); }} /><Nearby p={p} lib={lib} /><Links p={p} /></aside></div>
    {edit && <EditPoem p={p} onClose={() => setEdit(false)} />}</div>;
}
