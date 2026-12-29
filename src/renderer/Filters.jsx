// 顶上的筛选条：每一类一个按钮，点开是分好组的选项，数字随其他条件变化，可以连选。
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { clearFilters, get, set, setting, toggleFilter } from './state.js';
import { Btn, Dot, Icon, Pop, Seg, under } from './ui.jsx';
import { BOOKS, DYNASTIES, FAMES, FORM_GROUPS, MOOD_GROUPS, PERIODS, STYLE_GROUPS, THEME_GROUPS, TIME_GROUPS, TIP, dimOf, fameName } from '../core/taxonomy.mjs';
import { IMAGE_GROUPS } from '../core/images.mjs';
import { countBy, matches } from '../core/library.mjs';
import { SORT_NAME, nextOf } from '../core/sort.mjs';
import { norm } from '../core/text.mjs';

const BAR = ['era', 'forms', 'themes', 'moods', 'styles', 'author', 'images', 'times', 'schools', 'cipai', 'books', 'fame'];
const BOTH = new Set(['themes', 'moods', 'styles', 'images', 'times']); // 一首诗可以有好几个的，才谈得上“同时满足”
const names = g => g.map(([n, l]) => [n, l.map(x => x[1])]);
const GROUPS = { forms: FORM_GROUPS, themes: names(THEME_GROUPS), moods: names(MOOD_GROUPS), styles: names(STYLE_GROUPS), times: names(TIME_GROUPS), images: IMAGE_GROUPS.map(([n, l]) => [n, l.map(x => x.name)]) };
const nameOfValue = (dim, v) => dim === 'fame' ? fameName(v) : dim === 'lists' ? get().lib.folders.find(f => f.id === v)?.name || v : v;

function Opt({ dim, v, n, on, label, tip }) { return <button type="button" class={`opt ${on ? 'on' : ''} ${n ? '' : 'zero'}`} aria-pressed={on} title={tip || TIP[v]} onClick={() => toggleFilter(dim, v)}>{dim === 'moods' && <Dot mood={v} />}{label || v}<b>{n || 0}</b></button>; }
function Group({ dim, name, vals, m, cur, all }) {
  const have = vals.filter(v => m.has(v) || cur.includes(v)); if (!have.length) return null; const whole = have.every(v => cur.includes(v));
  return <div class="grp"><button type="button" class={`gl ${whole ? 'on' : ''}`} title={`${whole ? '取消全选' : '全选'}“${name}”类`} disabled={all} onClick={() => toggleFilter(dim, have)}>{name}</button><div>{have.map(v => <Opt key={v} dim={dim} v={v} n={m.get(v)} on={cur.includes(v)} />)}</div></div>;
}
function Panel({ dim, s, pool }) {
  const cur = s.filters[dim] || [], all = !!s.both[dim], [q, setQ] = useState(''), box = useRef();
  const left = useMemo(() => pool.filter(p => matches(p, s.filters, all ? null : dim, s.both)), [pool, s.filters, s.both]), m = useMemo(() => countBy(left, dim), [left, dim]);
  useEffect(() => { box.current?.querySelector('input')?.focus(); }, []);
  let body; const n = norm(q);
  if (GROUPS[dim]) body = GROUPS[dim].map(([g, vs]) => <Group key={g} {...{ dim, m, cur, all }} name={g} vals={vs} />);
  else if (dim === 'era') body = DYNASTIES.filter(d => m.has(d) || cur.includes(d)).map(d => <div key={d} class="grp era"><Opt dim={dim} v={d} n={m.get(d)} on={cur.includes(d)} /><div>{(PERIODS[d] || []).filter(x => m.has(x) || cur.includes(x)).map(x => <Opt key={x} dim={dim} v={x} n={m.get(x)} on={cur.includes(x)} />)}</div></div>);
  else if (dim === 'fame') body = <div class="col">{FAMES.map(([v, name, tip]) => <div key={v}><Opt dim={dim} v={v} label={name} n={m.get(v)} on={cur.includes(v)} tip={tip} /><small>{tip}</small></div>)}</div>;
  else if (dim === 'books') body = <div class="flat">{BOOKS.filter(b => m.has(b) || cur.includes(b)).map(v => <Opt key={v} dim={dim} v={v} n={m.get(v)} on={cur.includes(v)} />)}</div>;
  else if (dim === 'author') {
    const by = new Map(), anon = m.has('无名氏') || cur.includes('无名氏'); for (const p of left) { if (p.author === '无名氏') continue; const g = by.get(p.dynasty) || by.set(p.dynasty, new Set()).get(p.dynasty); g.add(p.author); }
    const hit = a => { if (!n) return true; const py = s.lib.authors[a]?.py || ''; return a.includes(q.trim()) || (/^[a-z]+$/.test(n) && (py.replace(/ /g, '').startsWith(n) || py.split(' ').map(x => x[0]).join('').startsWith(n))); };
    body = DYNASTIES.filter(d => by.has(d)).map(d => { const as = [...by.get(d)].filter(hit).sort((a, b) => m.get(b) - m.get(a)); return as.length ? <div key={d} class="grp"><span class="gl">{d}</span><div>{(n ? as : as.slice(0, 24)).map(a => <Opt key={a} dim={dim} v={a} n={m.get(a)} on={cur.includes(a)} />)}{!n && as.length > 24 && <small class="rest">还有 {as.length - 24} 位，可在上方搜索</small>}</div></div> : null; });
    if (anon && hit('无名氏')) body.unshift(<div key="anon" class="grp"><span class="gl">佚名</span><div><Opt dim={dim} v="无名氏" n={m.get('无名氏')} on={cur.includes('无名氏')} /></div></div>);
  } else { const vs = [...new Set([...cur, ...m.keys()])].filter(v => !n || v.includes(q.trim())).sort((a, b) => (m.get(b) || 0) - (m.get(a) || 0)); body = <div class="flat">{vs.slice(0, 140).map(v => <Opt key={v} dim={dim} v={v} n={m.get(v)} on={cur.includes(v)} />)}</div>; }
  const find = dim === 'author' || dim === 'cipai';
  return <div class={`fpanel p-${dim}`} ref={box}>{find && <label class="ffind"><Icon n="search" size={15} /><input value={q} spellcheck={false} placeholder={dim === 'author' ? '搜索姓名或拼音首字母' : '搜索词牌名'} onInput={e => setQ(e.currentTarget.value)} /></label>}<div class="fbody">{body}</div>
    {(BOTH.has(dim) || cur.length > 0) && <footer>{BOTH.has(dim) && <Seg label="多选时" options={[['any', '满足任意一个'], ['all', '同时满足']]} value={all ? 'all' : 'any'} onPick={k => set({ both: { ...s.both, [dim]: k === 'all' } })} />}<span class="sp" />{cur.length > 0 && <button type="button" class="link" onClick={() => toggleFilter(dim, cur)}>清除此类</button>}</footer>}</div>;
}
export function FilterBar({ s, pool }) {
  const [on, setOn] = useState(null), bar = useRef();
  return <div class="fbar" ref={bar} role="toolbar" aria-label="筛选">{BAR.map(k => { const cur = s.filters[k] || [], open = on?.dim === k; return <button key={k} type="button" class={`fbtn ${cur.length ? 'has' : ''} ${open ? 'open' : ''}`} aria-expanded={open} onClick={e => { if (open) { setOn(null); return; } const r = e.currentTarget.getBoundingClientRect(); setOn({ dim: k, at: { x: r.left, start: true, top: r.top, bottom: r.bottom } }); }}>{dimOf(k).name}{cur.length > 0 && <b>{cur.length}</b>}<Icon n="down" size={12} /></button>; })}
    {on && <Pop key={on.dim} at={on.at} onClose={() => setOn(null)} class="fpop" keep={bar}><Panel dim={on.dim} s={s} pool={pool} /></Pop>}</div>;
}

// 排序：按钮上写着两层，点开各选一样
const ALL = ['fame', 'era', 'author', 'mood', 'title', 'length', 'random', 'seen', 'added'], MINE = ['vol', 'saved', 'fame', 'era', 'author', 'mood'], HIT = ['', ...ALL.slice(0, 6)]; // HIT：搜字词时
export function SortBox({ s, hit, levels, front }) {
  const [at, setAt] = useState(null), box = useRef(), mine = s.view === 'mine', first = levels[0], wash = () => set({ seed: Math.floor(Math.random() * 1e6) });
  const pick = (i, k) => {
    if (k === 'random') wash();
    if (i) { const then = { ...s.then, [first]: k }; set({ then }); setting({ then }); }
    else if (hit) set({ hitSort: k }); else if (mine) set({ mineSort: k }); else { set({ sort: k }); if (k !== 'random' && k !== 'seen') setting({ sort: k }); }
  };
  const rows = [hit ? HIT : mine ? MINE : ALL, nextOf(first)], title = levels.map(k => SORT_NAME[k]).join(' › ');
  return <div class="sort" ref={box}><button type="button" class={`fbtn ${at ? 'open' : ''}`} aria-expanded={!!at} title={title} onClick={e => setAt(at ? null : under(e.currentTarget))}><small>排序</small>{SORT_NAME[first]}{levels[1] && <><Icon n="fwd" size={10} />{SORT_NAME[levels[1]]}</>}<Icon n="down" size={12} /></button>{levels.includes('random') && <Btn icon="shuffle" label="重新随机" onClick={wash} />}
    {at && <Pop at={at} onClose={() => setAt(null)} class="fpop" keep={box}><div class="fpanel p-sort"><div class="fbody">{rows.map((l, i) => l.length > 0 && <div key={i} class="grp"><span class="gl">{['主排序', '次排序'][i]}</span><div>{l.map(k => <button key={k} type="button" class={`opt ${levels[i] === k ? 'on' : ''}`} aria-pressed={levels[i] === k} onClick={() => pick(i, k)}>{SORT_NAME[k]}</button>)}</div></div>)}</div>{front && <footer><small>{levels[1] ? '主排序的每一组内，收藏的诗排在前面' : '收藏的诗排在前面'}，可在“设置”中关闭</small></footer>}</div></Pop>}
    <div class="seg ic" role="group" aria-label="显示方式">{[['wall', '卡片'], ['list', '列表']].map(([k, n]) => <button key={k} type="button" class={s.shape === k ? 'on' : ''} aria-pressed={s.shape === k} title={n + '视图'} aria-label={n + '视图'} onClick={() => { set({ shape: k }); setting({ shape: k }); }}><Icon n={k} size={16} /></button>)}</div></div>;
}
export function Chips({ s }) {
  const on = Object.entries(s.filters).flatMap(([d, vs]) => vs.map(v => [d, v])); if (!on.length) return null;
  return <>{on.map(([d, v]) => <button key={d + v} type="button" class="fchip" title="移除此条件" onClick={() => toggleFilter(d, v)}>{nameOfValue(d, v)}<Icon n="x" size={12} /></button>)}{on.length > 1 && <button type="button" class="link" onClick={clearFilters}>全部清除</button>}</>;
}
