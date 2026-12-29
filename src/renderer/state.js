import { useEffect, useReducer } from 'preact/hooks';
import { indexPoem, notesOf, search } from '../core/search.mjs';
import { compose, decompose, prepareBase } from '../core/layer.mjs';
import { isSaved, matches, undoStep } from '../core/library.mjs';
import { canFront, levelsOf, sorter } from '../core/sort.mjs';
import { t2s } from '../core/text.mjs';

export const api = window.shiku;
// view：all 诗库，mine 我的收藏，quotes 摘句。box：收藏里正在看的那一格，{ vol } 或 { list }，空着就是全部
let state = { base: null, lib: null, view: 'all', shape: 'wall', sort: 'fame', mineSort: 'vol', hitSort: '', then: {}, seed: 1, filters: {}, both: {}, query: '', box: {}, openId: null, openAt: null, order: null, dialog: null, ask: null, toast: null, hasKey: false, canKey: true };
const subs = new Set();
export const get = () => state;
export function set(patch) { state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }; subs.forEach(f => f()); }
export function useApp() { const [, f] = useReducer(x => x + 1, 0); useEffect(() => { subs.add(f); f(); /* 订阅之前可能已经变过一次 */ return () => subs.delete(f); }, []); return state; }
export function boot(r) { const base = prepareBase(JSON.parse(r.base)), lib = compose(base, r.user), v = lib.settings; set({ base, lib, hasKey: r.hasKey, canKey: r.canKey, shape: v.shape || 'wall', sort: v.sort || 'fame', then: v.then || {} }); requestIdleCallback(() => warm(lib)); }

// ---- 保存 ----
let timer = 0, dirty = false;
async function flush() {
  clearTimeout(timer); if (!dirty) return; dirty = false;
  try { await api.save(decompose(state.base, state.lib)); } catch (e) { dirty = true; toast(`保存失败：${e.message}`, { bad: true }); }
}
addEventListener('beforeunload', () => { if (dirty) api.saveNow(decompose(state.base, state.lib)); });

// ---- 改动与撤销 ----
let toastTimer = 0;
export function toast(text, { undo, bad } = {}) { clearTimeout(toastTimer); set({ toast: { text, undo, bad } }); toastTimer = setTimeout(() => set({ toast: null }), undo || bad ? 8000 : 3200); }
export function mutate(fn, undoText) {
  const before = state.lib, lib = fn(before); if (lib === before) return;
  set({ lib }); dirty = true; clearTimeout(timer); timer = setTimeout(flush, 350);
  if (undoText) toast(undoText, { undo: () => { set({ lib: undoStep(state.lib, before, lib), toast: null }); dirty = true; flush(); } });
}
// 删东西之前再问一次。at 是按钮的位置，问话就出在它旁边；run 是点了“确定”才做的事
export const ask = (at, text, { note, yes = '删除', run }) => set({ ask: { at, text, note, yes, run } });
export const patchPoem = (id, patch, undoText) => mutate(lib => ({ ...lib, poems: lib.poems.map(p => p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p) }), undoText);
export const setting = patch => mutate(lib => ({ ...lib, settings: { ...lib.settings, ...patch } }));

// ---- 导航 ----
// 读诗的时候，翻页的先后照打开那一刻的样子，不因为收藏了、看过了就跳动
export function open(id, at = null) { const order = state.openId ? state.order : results(state).list.map(p => p.id); set({ openId: id, openAt: at, order, dialog: null }); patchPoem(id, { seenAt: Date.now() }); }
export const close = () => set({ openId: null, openAt: null });
export function toggleFilter(dim, values, { only } = {}) {
  const vs = [].concat(values);
  set(s => { const cur = s.filters[dim] || [], all = vs.every(v => cur.includes(v)), next = only ? vs : all ? cur.filter(v => !vs.includes(v)) : [...new Set([...cur, ...vs])], filters = { ...(only ? {} : s.filters), [dim]: next }; if (!next.length) delete filters[dim]; return { filters }; });
}
export const clearFilters = () => set({ filters: {}, both: {} });
export const goFilter = (dim, v) => { set({ openId: null, query: '', view: 'all', both: {} }); toggleFilter(dim, v, { only: true }); };
export const goBox = box => set({ view: 'mine', box, openId: null });

// ---- 检索结果 ----
const cache = new WeakMap(), maps = new WeakMap();
const indexed = (p, a) => { let c = cache.get(p); if (!c || c.a !== a) cache.set(p, c = { a, ix: indexPoem(p, a) }); return c.ix; };
// 第一屏出来以后，趁空闲把检索要用的备好，头一次搜索就不会顿一下
function warm(lib) {
  t2s('詩'); let i = 0; const ps = lib.poems, go = t => { while (i < ps.length && t.timeRemaining() > 1) { const p = ps[i++]; notesOf(indexed(p, lib.authors[p.author])); } if (i < ps.length) requestIdleCallback(go); }; requestIdleCallback(go);
}
const byId = lib => { let m = maps.get(lib.poems); if (!m) maps.set(lib.poems, m = new Map(lib.poems.map(p => [p.id, p]))); return m; };
export const poemOf = (lib, id) => byId(lib).get(id);
const boxed = (s, p) => s.box.vol ? p.vol === s.box.vol : s.box.list ? p.lists.includes(s.box.list) : true;
function find(s) {
  const { lib, query, filters } = s, mine = s.view !== 'all'; let pool = mine ? lib.poems.filter(p => s.view === 'quotes' ? p.highlights.length : isSaved(p) && boxed(s, p)) : lib.poems, hits = null, fuzzy = false;
  if (query.trim()) { const r = search(pool.map(p => indexed(p, lib.authors[p.author])), query); if (r) { pool = r.map(x => poemOf(lib, x.id)); hits = new Map(r.map(x => [x.id, x.line])); fuzzy = !!r[0]?.fuzzy; } }
  const sort = hits ? s.hitSort : s.view === 'mine' ? s.mineSort : s.sort, levels = levelsOf(sort, s.then[sort]), front = s.view === 'all' && lib.settings.savedFirst !== false && canFront(levels);
  const list = pool.filter(p => matches(p, filters, null, s.both) && (sort !== 'seen' || mine || p.seenAt)); if (!hits || sort) list.sort(sorter(lib, levels, { seed: s.seed, front }));
  return { pool, hits, fuzzy, levels, front, list };
}
// 条件没变就用上次的结果。读诗的时候墙在后面看不见，不重新找，只把那一刻的先后换成最新的诗
const keep = f => { let on, r; return (s, on2) => { if (!on || on2.some((x, i) => x !== on[i])) { r = f(s); on = on2; } return r; }; };
const wall = keep(find), reading = keep(s => { const m = byId(s.lib); return { ...back, list: s.order.map(id => m.get(id)).filter(Boolean) }; });
let back = null;
export function results(s) {
  if (s.openId && s.order) return reading(s, [s.lib, s.order]);
  return back = wall(s, [s.lib, s.query, s.filters, s.both, s.sort, s.mineSort, s.hitSort, s.then, s.view, s.box, s.seed]);
}
