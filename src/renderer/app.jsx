import { render } from 'preact';
import { createPortal } from 'preact/compat';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { api, boot, clearFilters, close, get, open, poemOf, results, set, setting, toast, useApp } from './state.js';
import { Ask, Btn, Icon } from './ui.jsx';
import { Chips, FilterBar, SortBox } from './Filters.jsx';
import { List, Quotes, Wall, atOf } from './Wall.jsx';
import { ExportBtn, MineSide, saveText } from './Mine.jsx';
import { Reader } from './Reader.jsx';
import { AddPoem, urlIn } from './AddPoem.jsx';
import { Batch, Fill } from './Fill.jsx';
import { Settings, doExport, doImport, takePack } from './Settings.jsx';
import { descOf } from '../core/volumes.mjs';

const dark = matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => { const t = get().lib?.settings.theme || 'system'; document.documentElement.dataset.theme = t === 'system' ? (dark.matches ? 'dark' : 'light') : t; };
dark.addEventListener('change', applyTheme);
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
const shut = () => set({ dialog: null });
const VIEWS = [['all', '诗库'], ['mine', '我的收藏'], ['quotes', '摘句']];
const go = v => set({ view: v, openId: null, ...(v === 'mine' ? { box: {} } : {}) });
const boxName = s => s.box.vol || s.lib.folders.find(f => f.id === s.box.list)?.name || '全部收藏';

// 只筛了一位诗人，或搜的就是一位诗人时，先介绍这个人
function Who({ s }) {
  const [more, setMore] = useState(false);
  const q = s.query.trim(), name = s.filters.author?.length === 1 ? s.filters.author[0] : s.lib.authors[q] ? q : '', a = name && s.lib.authors[name]; if (!a?.bio) return null;
  return <section class="whois"><h2>{name}</h2><div><p class="facts">{[a.period || a.dynasty, a.zi, a.years].filter(Boolean).join('，')}</p>{(more ? a.bio.split('\n') : a.bio.split('\n').slice(0, 1)).map((l, i, ls) => <p key={i}>{l}{!more && a.bio.includes('\n') && <button type="button" class="link" onClick={() => setMore(true)}>展开</button>}</p>)}</div></section>;
}

// 提示条要放进打开着的对话框里，否则对话框会挡住“撤销”；等界面更新完再看是哪个对话框，免得放进刚关掉的那个
function Toast({ t, dialog }) {
  const [host, setHost] = useState(document.body);
  useLayoutEffect(() => { setHost((dialog && [...document.querySelectorAll('dialog[open]')].pop()) || document.body); }, [t, dialog]);
  const show = el => { if (el?.isConnected && !el.matches(':popover-open')) el.showPopover(); };
  return t && host.isConnected && createPortal(<div class={`toast ${t.bad ? 'bad' : ''}`} role="status" popover="manual" ref={show}><span>{t.text}</span>{t.undo && <button type="button" onClick={t.undo}>撤销</button>}</div>, host);
}

function App() {
  const s = useApp(), search = useRef(), scroller = useRef();
  useEffect(() => { applyTheme(); }, [s.lib?.settings.theme]);
  useEffect(() => { scroller.current?.scrollTo(0, 0); }, [s.query, s.filters, s.both, s.sort, s.mineSort, s.hitSort, s.then, s.view, s.box, s.shape, s.seed]);
  const step = d => { const st = get(), l = results(st).list; if (!l.length) return; const i = l.findIndex(p => p.id === st.openId); open(l[(i + d + l.length) % l.length].id); };
  useEffect(() => {
    const cmd = { add: () => set({ dialog: 'add', seedText: '' }), find: () => { close(); setTimeout(() => { search.current?.focus(); search.current?.select(); }); }, view: go, shape: k => { set({ shape: k, openId: null }); setting({ shape: k }); }, settings: () => set({ dialog: 'settings' }), import: doImport, export: doExport, text: () => { const st = get(), l = st.openId ? [poemOf(st.lib, st.openId)] : results(st).list; if (st.view === 'all' && !st.openId && l.length > 500) toast('诗太多了，请先筛选，或在“我的收藏”里导出', { bad: true }); else if (l.length) saveText(l, st.openId ? l[0].title : st.view === 'mine' ? boxName(st) : '诗库选诗'); }, batch: () => set({ dialog: 'batch' }), step: d => get().openId && step(d), dark: () => setting({ theme: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark' }) };
    api.onMenu((c, a) => cmd[c]?.(a));
    addEventListener('keydown', e => { const m = e.metaKey || e.ctrlKey; if (m && e.key === 'k') { e.preventDefault(); cmd.find(); } else if (e.key === 'Escape' && !document.querySelector('dialog[open], .pop') && !typing()) { if (get().openId) close(); else { set({ query: '' }); clearFilters(); } } else if (e.key === '/' && !typing() && !document.querySelector('dialog[open]')) { e.preventDefault(); cmd.find(); } });
    addEventListener('paste', e => { if (typing() || document.querySelector('dialog[open]')) return; const t = e.clipboardData.getData('text'); if (urlIn(t) || /[\u4e00-\u9fff]{4}/.test(t)) set({ dialog: 'add', seedText: t }); });
    addEventListener('dragover', e => e.preventDefault());
    addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return; try { takePack(JSON.parse(await f.text())); } catch { toast('无法读取，这不是诗库的数据文件', { bad: true }); } });
  }, []);
  if (!s.lib) return <div class="loading">{s.failed || ''}</div>;
  const p = s.openId && poemOf(s.lib, s.openId), { list, hits, pool, fuzzy, levels, front } = results(s), mine = s.view === 'mine', quotes = s.view === 'quotes', i = p ? list.findIndex(x => x.id === p.id) : -1, any = Object.keys(s.filters).length > 0 || s.query.trim();
  return <div class="app"><div class="main" inert={!!p || undefined}>
      <div class="bar drag"><h1>诗库</h1><nav>{VIEWS.map(([k, n]) => <button key={k} type="button" class={s.view === k ? 'on' : ''} aria-current={s.view === k ? 'page' : undefined} onClick={() => go(k)}>{n}</button>)}</nav>
        <label class="search"><Icon n="search" size={17} /><input ref={search} value={s.query} spellcheck={false} placeholder="搜索诗句、题目、作者、标签或拼音首字母" aria-label="搜索" onInput={e => set({ query: e.currentTarget.value })} onKeyDown={e => { if (e.isComposing) return; if (e.key === 'Escape') { set({ query: '' }); e.currentTarget.blur(); } if (e.key === 'Enter' && list[0]) open(list[0].id, atOf(list[0], hits?.get(list[0].id))); }} />{s.query && <Btn icon="x" label="清空" onClick={() => { set({ query: '' }); search.current.focus(); }} />}</label>
        <Btn icon="plus" class="pri" onClick={() => set({ dialog: 'add', seedText: '' })}>添加诗歌</Btn><Btn icon="gear" label="设置" onClick={() => set({ dialog: 'settings' })} /></div>
      {!quotes && <div class="tools2"><FilterBar s={s} pool={pool} /><SortBox s={s} hit={!!hits} levels={levels} front={front} /></div>}
      <div class="head"><p class="count">{quotes ? '' : mine && !any ? `${boxName(s)}，${list.length} 首` : `${list.length} 首`}{fuzzy && list.length > 0 && <small>没有完全匹配的结果，以下是相近的诗</small>}{mine && s.box.vol && !any && <small>{descOf(s.lib.volumes, s.box.vol)}</small>}</p><Chips s={s} /><span class="sp" />{mine && list.length > 0 && <ExportBtn poems={list} name={boxName(s)} />}</div>
      <div class={`split ${mine ? 'withside' : ''}`}>{mine && <MineSide s={s} />}
        <div class={`content v-${quotes ? 'quotes' : s.shape}`} ref={scroller} key={s.shape + quotes}>{!quotes && !mine && <Who key={s.query + s.filters.author} s={s} />}{quotes ? <Quotes list={list} />
          : !list.length ? (mine && !any ? <div class="empty"><h2>{s.box.vol || s.box.list ? '这里还没有诗' : '还没有收藏'}</h2><p>打开一首诗，点击右上角的“收藏”，就会出现在这里。</p><button type="button" class="btn" onClick={() => go('all')}>浏览诗库</button></div> : s.sort === 'seen' && !any ? <div class="empty"><h2>还没有浏览记录</h2></div> : <div class="empty"><h2>没有找到相关的诗</h2><p>{Object.keys(s.filters).length ? '可以减少筛选条件，' : ''}换个关键词，或用拼音首字母搜索。</p><button type="button" class="btn" onClick={() => { set({ query: '' }); clearFilters(); }}>查看全部</button></div>)
            : s.shape === 'wall' ? <Wall list={list} hits={hits} levels={levels} front={front} query={s.query} volumes={s.lib.volumes} scroller={scroller} /> : <List list={list} hits={hits} query={s.query} scroller={scroller} />}</div></div></div>
    {p && <Reader s={s} p={p} step={step} pos={i >= 0 ? `${i + 1} / ${list.length}` : ''} />}
    {s.dialog === 'fill' && <Fill key={s.fillId} id={s.fillId} onClose={shut} />}{s.dialog === 'batch' && <Batch s={s} pool={list} onClose={shut} />}
    {s.dialog === 'add' && <AddPoem initial={s.seedText} onClose={shut} />}{s.dialog === 'settings' && <Settings s={s} onClose={shut} />}
    {s.ask && <Ask key={s.ask.text} a={s.ask} onClose={() => set({ ask: null })} />}
    <Toast t={s.toast} dialog={s.dialog} />
  </div>;
}
const from = new URLSearchParams(location.search); document.documentElement.dataset.platform = from.get('platform') || ''; document.documentElement.dataset.theme = from.get('theme') || (dark.matches ? 'dark' : 'light');
render(<App />, document.getElementById('app'));
api.load().then(r => { boot(r); if (r.notice) toast(r.notice, { bad: true }); }).catch(e => set({ failed: `诗库无法打开：${e.message}` }));
