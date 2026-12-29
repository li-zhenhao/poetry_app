// 我的收藏：左边是十卷和自己建的收藏夹。
import { useMemo, useState } from 'preact/hooks';
import { api, get, goBox, mutate, set, toast } from './state.js';
import { Acts, Btn, Icon, Pop, under } from './ui.jsx';
import { addFolder, inFolder, isSaved, removeFolder, renameFolder, renameVolume, savePoem } from '../core/library.mjs';
import { plain, poemPack, poemText } from '../core/shinang.mjs';
import { ymd } from '../core/text.mjs';

function Name({ value = '', placeholder, onSave, onClose }) { const [v, setV] = useState(value), ok = v.trim(); return <div class="nameit"><input class="field" autoFocus value={v} placeholder={placeholder} maxLength={16} onInput={e => setV(e.currentTarget.value)} onKeyDown={e => { if (e.isComposing) return; if (e.key === 'Enter' && ok) onSave(ok); if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} /><Acts off={!ok} onNo={onClose} onYes={() => onSave(ok)} /></div>; }
const Row = ({ name, n, tip, on, to, menu, onMenu }) => <li class={on ? 'on' : ''}><button type="button" class="facet" title={tip} aria-current={on ? 'true' : undefined} onClick={() => goBox(to)}><span>{name}</span><b>{n}</b></button>{menu && <button type="button" class="dots3" aria-label={`管理“${name}”`} title="重命名、删除" onClick={e => onMenu({ ...menu, at: under(e.currentTarget) })}><Icon n="more" size={15} /></button>}</li>;
export function MineSide({ s }) {
  const { lib, box } = s, mine = useMemo(() => lib.poems.filter(isSaved), [lib.poems]), [edit, setEdit] = useState(null);
  const shut = () => setEdit(null), vols = lib.volumes.map(v => ({ v, n: mine.filter(p => p.vol === v.name).length })), none = mine.filter(p => !p.vol).length;
  return <aside class="side"><ul class="top"><Row to={{}} name="全部收藏" n={mine.length} on={!box.vol && !box.list && s.view === 'mine'} /></ul>
    <section><h3>分卷</h3><ul>{vols.map(({ v, n }) => <Row key={v.name} to={{ vol: v.name }} name={v.name} n={n} tip={v.desc} on={box.vol === v.name && s.view === 'mine'} menu={{ vol: v.name }} onMenu={setEdit} />)}</ul>{none > 0 && <small>{none} 首未分卷</small>}</section>
    <section><h3>收藏夹<Btn icon="plus" label="新建收藏夹" onClick={e => setEdit({ add: true, at: under(e.currentTarget) })} /></h3><ul>{lib.folders.map(f => <Row key={f.id} to={{ list: f.id }} name={f.name} n={mine.filter(p => p.lists.includes(f.id)).length} on={box.list === f.id && s.view === 'mine'} menu={{ list: f.id, name: f.name }} onMenu={setEdit} />)}</ul>{!lib.folders.length && <small>可以新建多个收藏夹，一首诗可以放入多个收藏夹</small>}</section>
    {edit && <Pop at={edit.at} onClose={shut}>{edit.add ? <Name placeholder="收藏夹名称" onClose={shut} onSave={n => { let id; mutate(l => { const r = addFolder(l, n); id = r.id; return r.lib; }); goBox({ list: id }); shut(); }} />
      : edit.rename ? <Name value={edit.vol || edit.name} onClose={shut} onSave={n => { if (edit.vol) { const merge = lib.volumes.some(v => v.name === n) && n !== edit.vol; mutate(l => renameVolume(l, edit.vol, n), merge ? `已将“${edit.vol}”合并到“${n}”` : undefined); goBox({ vol: n }); } else mutate(l => renameFolder(l, edit.list, n)); shut(); }} />
        : <div class="menu"><button type="button" onClick={() => setEdit({ ...edit, rename: true })}>重命名{edit.vol && <small>与已有的卷同名时会合并</small>}</button><button type="button" onClick={() => { if (edit.vol) mutate(l => renameVolume(l, edit.vol, ''), `已删除分卷“${edit.vol}”，其中的诗仍在收藏中`); else mutate(l => removeFolder(l, edit.list), `已删除收藏夹“${edit.name}”，其中的诗仍在收藏中`); set({ box: {} }); shut(); }}>删除{edit.vol ? '分卷' : '收藏夹'}<small>其中的诗仍在“全部收藏”中</small></button></div>}</Pop>}
  </aside>;
}

// —— 收藏按钮：没收藏过就先收下，再弹出来挑收藏夹、改分卷 ——
export function SaveBtn({ p }) {
  const [at, setAt] = useState(null), [add, setAdd] = useState(false), { lib } = get(), on = isSaved(p);
  const click = e => { if (!on) mutate(l => savePoem(l, p.id)); setAt(under(e.currentTarget)); setAdd(false); };
  return <><Btn icon="star" fill={on ? 1 : undefined} class={`save ${on ? 'fav' : ''}`} onClick={click}>{on ? '已收藏' : '收藏'}</Btn>
    {at && <Pop at={at} onClose={() => setAt(null)} class="savep"><label class="lab">分卷<select value={p.vol} onChange={e => { const v = e.currentTarget.value; mutate(l => ({ ...l, poems: l.poems.map(x => x.id === p.id ? { ...x, vol: v, volWhy: '' } : x) })); }}><option value="">未分卷</option>{lib.volumes.map(v => <option key={v.name} value={v.name}>{v.name}，{v.desc}</option>)}</select>{p.volWhy && <small>{p.volWhy}，可修改</small>}</label>
      <div class="lab">收藏夹{lib.folders.map(f => <label key={f.id} class="ck"><input type="checkbox" checked={p.lists.includes(f.id)} onChange={e => mutate(l => inFolder(l, p.id, f.id, e.currentTarget.checked))} />{f.name}</label>)}{add ? <Name placeholder="收藏夹名称" onClose={() => setAdd(false)} onSave={n => { mutate(l => { const r = addFolder(l, n); return inFolder(r.lib, p.id, r.id, true); }); setAdd(false); }} /> : <button type="button" class="ck new" onClick={() => setAdd(true)}><Icon n="plus" size={14} />新建收藏夹</button>}</div>
      <button type="button" class="link" onClick={() => { mutate(l => savePoem(l, p.id, false), '已取消收藏'); setAt(null); }}>取消收藏</button></Pop>}</>;
}

// —— 复制和导出：一首诗的全部文字，或一批诗存成文件 ——
const file = (name, ext) => `${name.replace(/[\\/:*?"<>|]/g, '')}${ext}`;
const textOf = p => poemText(p, get().lib.authors[p.author]);
const partsIn = p => ['原文', p.notes.bg?.text && '创作背景', get().lib.authors[p.author]?.bio && p.author !== '无名氏' && '作者介绍', (p.notes.an?.text || p.notes.tr?.text) && '释义', p.notes.cm?.text && '点评'].filter(Boolean).join('、');
async function copyPoem(p) { await navigator.clipboard.writeText(textOf(p)); toast(`已复制${partsIn(p)}`); }
const copyBare = async p => { await navigator.clipboard.writeText(plain(p)); toast('已复制原文'); };
const store = async (text, name, n) => { try { const f = await api.exportFile(text, name); if (f) toast(n > 1 ? `已导出 ${n} 首` : '已导出'); } catch (e) { toast(`导出失败：${e.message}`, { bad: true }); } };
export const saveText = (poems, name) => store(poems.map(textOf).join('\n\n\n') + '\n', file(name, '.txt'), poems.length);
const savePack = (poems, name) => store(JSON.stringify(poemPack(poems, get().lib), null, 1), file(`${name}-${ymd()}`, '.json'), poems.length);
export function CopyBtn({ p }) {
  const [at, setAt] = useState(null), go = f => () => { setAt(null); f(); };
  return <span class="duo"><Btn icon="copy" title="复制这首诗的全部文字，包括原文、创作背景、作者介绍和释义" onClick={() => copyPoem(p)}>一键复制</Btn><Btn icon="down" label="更多复制和导出方式" onClick={e => setAt(under(e.currentTarget))} />{at && <Pop at={at} onClose={() => setAt(null)}><div class="menu"><button type="button" onClick={go(() => copyBare(p))}>仅复制原文</button><button type="button" onClick={go(() => saveText([p], p.title))}>导出为文本文件<small>包含原文、创作背景和释义</small></button><button type="button" onClick={go(() => savePack([p], p.title))}>导出为数据文件<small>包含标签和标记，可重新导入诗库</small></button></div></Pop>}</span>;
}
export function ExportBtn({ poems, name }) {
  const [at, setAt] = useState(null), go = f => () => { setAt(null); f(); };
  return <><Btn icon="send" onClick={e => setAt(under(e.currentTarget))}>导出 {poems.length} 首</Btn>{at && <Pop at={at} onClose={() => setAt(null)}><div class="menu"><button type="button" onClick={go(() => saveText(poems, name))}>导出为文本文件<small>包含每首诗的原文、创作背景和释义</small></button><button type="button" onClick={go(() => savePack(poems, name))}>导出为数据文件<small>包含标签和标记，可重新导入诗库</small></button></div></Pop>}</>;
}
