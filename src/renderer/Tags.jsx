import { useState } from 'preact/hooks';
import { get, goFilter } from './state.js';
import { Dot, Icon, Picker, Pop, under } from './ui.jsx';
import { TIP, dimOf } from '../core/taxonomy.mjs';
import { countBy } from '../core/library.mjs';

const ROWS = ['themes', 'moods', 'styles', 'times', 'forms', 'dynasty', 'schools', 'images', 'tags'];
export function TagEditor({ value, onChange, why = {}, link }) {
  const [pop, setPop] = useState(null); 
  const opts = dim => { const d = dimOf(dim), used = [...countBy(get().lib.poems, dim)].sort((a, b) => b[1] - a[1]).map(x => x[0]), cur = [].concat(value[dim] || []); return [...new Set([...(d.preset || []), ...used])].filter(o => !cur.includes(o)); };
  return <><dl class="tags">{ROWS.map(dim => { const d = dimOf(dim), cur = [].concat(value[dim] || []).filter(Boolean);
    return <div key={dim}><dt>{d.name}</dt><dd>{cur.map(v => <span key={v} class="chip">{link ? <button type="button" title={`${TIP[v] ? `${TIP[v]}。` : ''}查看所有“${v}”`} onClick={() => goFilter(dim, v)}>{dim === 'moods' && <Dot mood={v} />}{v}</button> : <span>{dim === 'moods' && <Dot mood={v} />}{v}</span>}{!d.single && <button type="button" class="rm" aria-label={`移除${v}`} title="移除" onClick={() => onChange({ [dim]: cur.filter(x => x !== v) })}><Icon n="x" size={11} /></button>}</span>)}
      <button type="button" class="addtag" aria-label={d.single ? `修改${d.name}` : `添加${d.name}`} title={d.single ? `修改${d.name}` : `添加${d.name}`} onClick={e => setPop({ dim, at: under(e.currentTarget) })}><Icon n={d.single && cur.length ? 'edit' : 'plus'} size={13} /></button>{why[dim] && <small class="whyt">{why[dim]}</small>}</dd></div>; })}</dl>
    {pop && <Pop at={pop.at} onClose={() => setPop(null)}><Picker mood={pop.dim === 'moods'} hints={/^(themes|moods|styles)$/.test(pop.dim) ? TIP : undefined} allowNew={/^(schools|tags|forms)$/.test(pop.dim)} placeholder="搜索标签" options={opts(pop.dim)} onPick={v => { const single = dimOf(pop.dim).single; onChange({ [pop.dim]: single ? v : [...(value[pop.dim] || []), v] }); setPop(null); }} /></Pop>}</>;
}
