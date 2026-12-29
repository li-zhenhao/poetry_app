// 补内容。一首：贴文字、贴网址、用 AI。多首：勾选后复制给 AI 再贴回，或逐首自动补。
// 贴文字和自己写不需要网络，也不需要 AI。
import { useMemo, useState } from 'preact/hooks';
import { api, get, mutate, patchPoem, poemOf, set, toast } from './state.js';
import { AutoText, Dialog, Dot, Icon } from './ui.jsx';
import { grab } from './grab.js';
import { GuideBox, NOT_REPLY } from './GuideBox.jsx';
import { PARTS, askFor, buildPrompt, fromAI as looksAI, isAsk, hasPart, missingParts, parseReply, partName, pickParts, splitParts } from '../core/parts.mjs';
import { applyParts } from '../core/library.mjs';
import { MOODS, THEMES } from '../core/taxonomy.mjs';
import { uid } from '../core/text.mjs';

const authorOf = p => get().lib.authors[p.author];
const urlsIn = t => [...new Set((t || '').match(/https?:\/\/[^\s"'<>，。、]+/g) || [])];
export const webUrl = p => p.links.find(l => /gushiwen|guwendao|baike|huhaitai/.test(l.url))?.url || p.links[0]?.url || p.sourceUrl || '';
const offline = () => !navigator.onLine;

// 从一个网址取各部分；这首诗还没有正文时，顺便补上正文
export async function fromWeb(p, url) {
  const r = await grab(url); const fresh = poemOf(get().lib, p.id); if (!fresh) return {};
  if (!fresh.text && r.text) patchPoem(p.id, { text: r.text, pre: fresh.pre || r.pre || '', stub: false });
  if (!fresh.links.some(l => l.url === url)) patchPoem(p.id, x => ({ links: [...x.links, { id: uid(), title: r.site || '网页', url }] }));
  return { parts: pickParts({ ...r.sections, bio: r.bio }), from: { source: 'web', site: r.site, url: r.url }, gotText: !fresh.text && !!r.text };
}
async function fromAI(p, need) {
  const r = await api.annotate({ title: p.title, author: p.author, dynasty: p.dynasty, pre: p.pre, text: p.text }, need);
  patchPoem(p.id, x => ({ moods: x.moods.length ? x.moods : r.moods.filter(m => MOODS.includes(m)), themes: x.themes.length ? x.themes : r.themes.filter(t => THEMES.includes(t)) })); const parts = pickParts(r.parts); if (parts.bg && r.uncertain) parts.bg += `\n存疑：${r.uncertain}`; return { parts, from: { source: 'ai' } };
}

export function Fill({ id, onClose }) {
  const s = get(), p = poemOf(s.lib, id), author = authorOf(p); const need = missingParts(p, author, { extra: true });
  const [raw, setRaw] = useState(''), [got, setGot] = useState(null), [pick, setPick] = useState({}), [busy, setBusy] = useState(''), [err, setErr] = useState(''); const urls = urlsIn(raw), isUrl = urls.length === 1 && raw.trim() === urls[0], known = webUrl(p);
  const review = r => { const ks = PARTS.map(x => x.key).filter(k => r.parts[k]); if (!ks.length) { setErr(r.gotText ? '已抓取正文，网页中没有其他资料。' : '未识别到可用的资料。'); return; } setErr(''); setGot(r); setPick(Object.fromEntries(ks.map(k => [k, !hasPart(p, author, k)]))); };
  const run = (name, fn) => async () => { setErr(''); setBusy(name); try { review(await fn()); } catch (e) { setErr(offline() ? '当前没有联网。可以粘贴文字，或自己填写。' : e.message); } setBusy(''); };
  const read = () => { if (isAsk(raw)) { setErr(NOT_REPLY); return; } if (isUrl) return run('web', () => fromWeb(p, urls[0]))(); const one = parseReply(raw, [p]).items[0], parts = one?.parts || pickParts(splitParts(raw)); if (Object.keys(parts).length) review({ parts, from: { source: looksAI(raw) ? 'ai' : 'paste' } }); else setErr('ask'); };
  const whole = k => review({ parts: { [k]: raw.trim() }, from: { source: 'paste' } });
  const save = () => { const ks = Object.keys(pick).filter(k => pick[k]); mutate(l => applyParts(l, p.id, Object.fromEntries(ks.map(k => [k, got.parts[k].trim()])), got.from, ks), `已补充${ks.map(partName).join('、')}`); onClose(); };
  if (got) return <Dialog wide title="核对资料" onClose={onClose} foot={<><button type="button" class="btn" onClick={() => setGot(null)}>返回</button><span class="hint">未勾选的部分保持不变</span><button type="button" class="btn pri" disabled={!Object.values(pick).some(Boolean)} onClick={save}>保存</button></>}>
    <div class="got">{Object.keys(pick).map(k => <section key={k} class={pick[k] ? '' : 'off'}><label><input type="checkbox" checked={pick[k]} onChange={e => setPick({ ...pick, [k]: e.currentTarget.checked })} /><b>{partName(k)}</b><small>{hasPart(p, author, k) ? (pick[k] ? '将替换现有内容' : '已有内容，勾选后替换') : '目前为空'}</small></label><AutoText min={2} value={got.parts[k]} onInput={t => setGot({ ...got, parts: { ...got.parts, [k]: t } })} /></section>)}</div></Dialog>;
  return <Dialog wide title={`为《${p.title}》补充资料`} onClose={onClose} foot={<><span class="hint">{isUrl ? <><Icon n="net" size={14} />抓取网页需要联网</> : '粘贴文字无需联网'}</span><button type="button" class="btn pri" disabled={!raw.trim() || !!busy} onClick={read}>{busy === 'web' ? '正在抓取…' : isUrl ? '抓取' : '识别'}</button></>}>
    <Status p={p} author={author} />
    <GuideBox label="要补充的资料" value={raw} onInput={t => { setRaw(t); setErr(''); }} onEnter={() => { if (raw.trim() && !busy) read(); }} ask={p.text && askFor(p, need.length ? need : PARTS.map(x => x.key))} tip={[need.length ? `缺少：${need.map(partName).join('、')}` : '资料已齐全，也可以替换其中任意部分', '在这里粘贴文字，会自动归类；也可以粘贴网址', p.text && '', p.text && '没有资料？点右下角复制提问，请 AI 代为整理', p.text && '再把回答完整粘贴到这里']} />
    {err === 'ask' ? <div class="ask6"><p>没有识别到小标题，这段文字属于哪一部分？</p>{PARTS.map(x => <button key={x.key} type="button" class="btn" onClick={() => whole(x.key)}>{x.name}</button>)}</div> : err && <p class="err" role="alert">{err}</p>}
    {!raw.trim() && (known || p.text) && <div class="ways"><h3>联网获取</h3>
      {known && <div><p><b>从已保存的链接抓取</b>{(() => { try { return new URL(known).hostname; } catch { return ''; } })()}，需要联网</p><button type="button" class="btn" disabled={!!busy} onClick={run('known', () => fromWeb(p, known))}>{busy === 'known' ? '正在抓取…' : '抓取'}</button></div>}
      {p.text && <div><p><b>AI 补全</b>{s.hasKey ? (need.length ? `补全缺少的 ${need.length} 项：${need.map(partName).join('、')}` : '资料已齐全') : '需先在“设置”中填写 API 密钥'}</p>{s.hasKey ? <button type="button" class="btn" disabled={!!busy || !need.length} onClick={run('ai', () => fromAI(p, need))}>{busy === 'ai' ? '正在生成，约需一分钟…' : '开始生成'}</button> : <button type="button" class="btn" onClick={() => set({ dialog: 'settings' })}>打开设置</button>}</div>}</div>}
  </Dialog>;
}
const Status = ({ p, author }) => <div class="st6">{PARTS.map(({ key, name }) => <span key={key} class={hasPart(p, author, key) ? '' : 'no'}><i />{name}</span>)}</div>;

export function Batch({ s, pool, onClose }) {
  const { lib } = s, [only, setOnly] = useState('miss'), [sel, setSel] = useState(new Set()), [raw, setRaw] = useState(''), [run, setRun] = useState(null), [log, setLog] = useState({});
  const all = useMemo(() => pool.map(x => poemOf(lib, x.id)).filter(Boolean).map(p => ({ p, a: lib.authors[p.author], miss: missingParts(p, lib.authors[p.author], { extra: true }) })), [lib.poems, lib.authors, pool]);
  const list = all.filter(x => only === 'all' ? true : only === 'miss' ? x.miss.some(k => !PARTS.find(q => q.key === k).extra) : x.miss.includes(only)); const chosen = all.filter(x => sel.has(x.p.id));
  const toggle = id => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };
  const reply = useMemo(() => raw.trim() ? parseReply(raw, lib.poems) : null, [raw, lib.poems]);
  const news = reply ? reply.items.map(({ p, parts }) => ({ p, parts, add: Object.keys(parts).filter(k => !hasPart(p, lib.authors[p.author], k)) })) : [], total = news.reduce((n, x) => n + x.add.length, 0);
  const paste = () => { mutate(l => news.reduce((acc, x) => applyParts(acc, x.p.id, x.parts, { source: 'ai' }), l), `已为 ${news.filter(x => x.add.length).length} 首诗补充 ${total} 项资料`); setRaw(''); setSel(new Set()); };
  const each = async (kind, items) => {
    const stop = { on: false }; setRun({ kind, i: 0, n: items.length, stop }); let ok = 0;
    for (let i = 0; i < items.length && !stop.on; i++) { const { p, miss } = items[i]; setRun({ kind, i, n: items.length, stop }); try { const r = kind === 'ai' ? await fromAI(p, miss) : await fromWeb(p, webUrl(p)); const before = get().lib; mutate(l => applyParts(l, p.id, r.parts, r.from)); const hit = get().lib !== before || r.gotText; if (hit) ok++; setLog(x => ({ ...x, [p.id]: hit ? '已补充' : '没有新内容' })); } catch (e) { setLog(x => ({ ...x, [p.id]: e.message })); if (offline()) break; }
      if (kind === 'web' && i < items.length - 1 && !stop.on) await new Promise(r => setTimeout(r, 4000)); } // 放慢一点，免得网站拒绝
    setRun(null); toast(`共 ${items.length} 首，已补充 ${ok} 首`);
  };
  const withText = chosen.filter(x => x.p.text && x.miss.length), withUrl = chosen.filter(x => webUrl(x.p));
  return <Dialog wide title="批量补充资料" onClose={() => { if (run) run.stop.on = true; onClose(); }}>
    <p class="note">以下是当前筛选出的诗。如需更换范围，请先在诗库中筛选。</p><div class="bhead"><select value={only} onChange={e => { setOnly(e.currentTarget.value); setSel(new Set()); }} aria-label="筛选范围"><option value="miss">缺少背景、作者、注释或释义</option>{PARTS.map(x => <option key={x.key} value={x.key}>缺少{x.name}</option>)}<option value="all">全部</option></select><span>{list.length} 首</span><span class="sp" /><button type="button" class="btn" onClick={() => setSel(new Set(sel.size ? [] : list.slice(0, 8).map(x => x.p.id)))}>{sel.size ? '取消选择' : '选择前 8 首'}</button></div>
    {list.length ? <ul class="blist">{list.slice(0, 300).map(({ p, a }) => <li key={p.id}><label><input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} /><Dot mood={p.moods[0]} /><b>{p.title}</b><small>{p.author}</small></label>{log[p.id] ? <em>{log[p.id]}</em> : <Dots p={p} a={a} />}</li>)}</ul> : <p class="void">没有缺少资料的诗。</p>}
    {run ? <div class="brun"><p>{run.kind === 'ai' ? 'AI 正在生成' : '正在抓取网页'}：第 {run.i + 1} 首，共 {run.n} 首</p><progress max={run.n} value={run.i} /><button type="button" class="btn" onClick={() => { run.stop.on = true; }}>完成当前这首后停止</button></div>
      : <div class="bact">{s.hasKey && <button type="button" class="btn" disabled={!withText.length} onClick={() => each('ai', withText)}>AI 逐首补全</button>}<button type="button" class="btn" disabled={!withUrl.length} onClick={() => each('web', withUrl)}><Icon n="net" size={15} />从已保存的链接抓取</button></div>}
    <GuideBox label="AI 的回答" min={3} value={raw} onInput={setRaw} ask={withText.length ? buildPrompt(withText.map(x => ({ p: x.p, need: x.miss }))) : ''} tip={withText.length ? [`已选 ${withText.length} 首，共缺少 ${withText.reduce((n, x) => n + x.miss.length, 0)} 项`, '点右下角复制提问，请 AI 整理后把回答完整粘贴到这里'] : ['先在上方选择几首诗，再复制提问请 AI 整理', '把回答完整粘贴到这里，会自动对应到每一首']} />
    {reply && <div class="bres"><p>{isAsk(raw) ? NOT_REPLY : news.length ? `识别到 ${news.length} 首，可补充 ${total} 项。` : '未识别到内容。请粘贴完整的回答，包括以“@@”开头的几行。'}{reply.bad.length > 0 && `未能对应：${reply.bad.join('、')}。`}</p><button type="button" class="btn pri" disabled={!total || isAsk(raw)} onClick={paste}>保存</button></div>}
  </Dialog>;
}
const Dots = ({ p, a }) => <span class="dots" title={PARTS.map(x => `${x.name}${hasPart(p, a, x.key) ? '：有' : '：缺少'}`).join('，')}>{PARTS.map(x => <i key={x.key} class={hasPart(p, a, x.key) ? '' : 'no'} />)}</span>;

