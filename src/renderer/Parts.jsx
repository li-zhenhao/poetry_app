// 诗的下面：创作背景和作者介绍并排，有评语和赏析才显示，最后是自己的笔记。注释和句意在正文那一行旁边，不在这里重复。
import { useState } from 'preact/hooks';
import { api, get, mutate, patchPoem } from './state.js';
import { Acts, AutoText, Btn } from './ui.jsx';
import { HINTS, partName } from '../core/parts.mjs';

const SRC = { ai: 'AI 生成', self: '自己填写', paste: '粘贴的资料' };
const srcOf = (n, k) => k === 'cm' && n?.source === 'ai' ? 'AI 生成，引用前请核对' : n?.source === 'web' ? `摘自${n.site || '网页'}` : SRC[n?.source] || '';
const Quote = ({ l }) => { const m = /^(.+?)\s*[—–-]{1,2}\s*([^—–]+)$/.exec(l); return m ? <blockquote><p>{m[1]}</p><cite>{m[2]}</cite></blockquote> : <p>{l}</p>; };
// 整行都是“原话”——《书名》的，按引文排，其余按段落排
const Paras = ({ t }) => t.split(/\n+/).filter(Boolean).map((l, i) => /^“.+”——[^—]+$/.test(l) ? <Quote key={i} l={l} /> : <p key={i}>{l}</p>);

function Part({ k, name, value = '', hint, src, url, onSave, onClear, empty, onFill, children }) {
  const [draft, setDraft] = useState(null), edit = () => setDraft(value), has = !!value;
  return <section class="sec" id={'part-' + k}><header><h3>{name}</h3>{has && src && <span class="src">{url ? <button type="button" onClick={() => api.open(url)}>{src}</button> : src}</span>}<span class="tools">{draft === null && <Btn icon="edit" label={`${has ? '修改' : '填写'}${name}`} onClick={edit} />}{draft === null && has && onClear && <Btn icon="trash" label={`清空${name}`} onClick={onClear} />}</span></header>
    {draft !== null ? <div><AutoText value={draft} onInput={setDraft} autoFocus placeholder={hint} /><Acts onNo={() => setDraft(null)} onYes={() => { onSave(draft.trim()); setDraft(null); }} /></div>
      : has ? children || <Paras t={value} /> : <p class="void">{empty || '暂无。'}{onFill && <><button type="button" onClick={edit}>自己填写</button><button type="button" onClick={onFill}>粘贴或联网补充</button></>}</p>}</section>;
}
export function Parts({ p, author, onFill }) {
  const note = k => { const v = p.notes[k], name = partName(k), put = (x, undo) => patchPoem(p.id, q => ({ notes: { ...q.notes, [k]: x } }), undo);
    return { k, name, value: v?.text, src: srcOf(v, k), url: v?.url, hint: HINTS[k], onFill, onSave: text => put(text ? { text, source: 'self' } : undefined), onClear: () => put(undefined, `已清空${name}`) }; };
  const saveBio = bio => mutate(l => ({ ...l, authors: { ...l.authors, [p.author]: { ...(l.authors[p.author] || { dynasty: p.dynasty }), bio, source: 'self', url: undefined, site: undefined } } }), bio ? undefined : '已清空作者介绍');
  const anon = p.author === '无名氏', facts = author && [author.zi, author.years].filter(Boolean).join('，'), others = get().lib.poems.filter(x => x.author === p.author).length - 1;
  return <div class="secs">
    <Part {...note('bg')} />
    <Part k="bio" name={partName('bio')} value={anon ? '' : author?.bio} src={srcOf(author)} url={author?.url} onSave={saveBio} onClear={() => saveBio('')} onFill={anon ? undefined : onFill} empty={anon ? '作者不可考。' : ''} hint={HINTS.bio + (others > 0 ? `\n同时用于这位作者的另外 ${others} 首诗` : '')}>{author?.bio && <>{facts && <p class="facts"><b>{p.author}</b>{facts}</p>}<Paras t={author.bio} /></>}</Part>
    {p.notes.ap?.text && <div class="wide"><Part {...note('ap')} /></div>}
    {p.notes.cm?.text && <div class="wide"><Part {...note('cm')}>{p.notes.cm.text.split(/\n+/).filter(Boolean).map((l, i) => <Quote key={i} l={l} />)}</Part></div>}
    <div class="wide"><Part k="my" name="我的笔记" value={p.myNote} onSave={t => patchPoem(p.id, { myNote: t })} empty={<>记录在哪里读到这首诗、为什么喜欢。</>} /></div>
  </div>;
}
