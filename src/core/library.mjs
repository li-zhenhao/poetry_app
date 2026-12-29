// 对诗库的各种改动。所有函数都返回新对象，不改动传入的数据，便于撤销。
import { poemKey, uid } from './text.mjs';
import { BLANK, normalizeUser } from './layer.mjs';
import { guessVolume, keyOf, nameOf } from './volumes.mjs';
import { fromShinang } from './shinang.mjs';

export const findDuplicate = (poems, p) => { const k = poemKey(p); return ((p.text || p.title) && poems.find(x => poemKey(x) === k)) || null; };
const patch = (lib, id, f) => ({ ...lib, poems: lib.poems.map(p => p.id === id ? { ...p, ...f(p) } : p) });

// 撤销一步：只把那一步动过的还原，在那之后做的别的改动都留着
export function undoStep(now, before, after) {
  if (now === after) return before; const out = { ...now }; for (const k in before) if (k !== 'poems' && before[k] !== after[k]) out[k] = before[k];
  if (before.poems === after.poems) return out;
  const was = new Map(before.poems.map(p => [p.id, p])), did = new Map(after.poems.map(p => [p.id, p]));
  out.poems = now.poems.filter(p => was.has(p.id) || !did.has(p.id)).map(p => {
    const a = was.get(p.id), b = did.get(p.id); if (!a || !b || a === b) return p; if (p === b) return a;
    const q = { ...p }; for (const k in a) if (a[k] !== b[k]) q[k] = a[k]; return q;
  });
  before.poems.forEach((p, i) => { if (!did.has(p.id)) out.poems.splice(i, 0, p); }); return out;
}

// —— 收藏 ——
export const isSaved = p => p.saved > 0;
export function savePoem(lib, id, on = true, folder = '') {
  return patch(lib, id, p => {
    if (!on) return { saved: 0, vol: '', volWhy: '', lists: [] };
    const g = p.vol ? {} : guessVolume(p, lib.volumes); return { saved: p.saved || Date.now(), ...(g.vol ? { vol: g.vol, volWhy: g.why } : {}), lists: folder ? [...new Set([...p.lists, folder])] : p.lists };
  });
}
export const inFolder = (lib, id, folder, on) => on ? savePoem(lib, id, true, folder) : patch(lib, id, p => ({ lists: p.lists.filter(x => x !== folder) }));
export const addFolder = (lib, name) => { const id = uid(); return { lib: { ...lib, folders: [...lib.folders, { id, name, createdAt: Date.now() }] }, id }; };
export const renameFolder = (lib, id, name) => ({ ...lib, folders: lib.folders.map(f => f.id === id ? { ...f, name } : f) });
export const removeFolder = (lib, id) => ({ ...lib, folders: lib.folders.filter(f => f.id !== id), poems: lib.poems.map(p => p.lists.includes(id) ? { ...p, lists: p.lists.filter(x => x !== id) } : p) });
// 改卷名；新名字已经有了就等于合并。to 为空表示去掉这一卷，诗还在收藏里。
export function renameVolume(lib, from, to) {
  const { volumes } = lib, a = volumes.find(v => v.name === from), b = volumes.find(v => v.name === to); if (!a || from === to) return lib;
  const next = !to || b ? volumes.filter(v => v !== a).map(v => v === b ? { ...b, keys: [...b.keys, ...a.keys] } : v) : volumes.map(v => v === a ? { ...a, name: to } : v);
  return { ...lib, volumes: next, poems: lib.poems.map(p => p.vol === from ? { ...p, vol: to, volWhy: '' } : p) };
}

export function removePoem(lib, id) { return { ...lib, poems: lib.poems.filter(p => p.id !== id), deleted: /^b\d+$/.test(id) ? [...new Set([...lib.deleted, id])] : lib.deleted, kept: { ...lib.kept, ...keepOf(lib, id) } }; }
const keepOf = (lib, id) => { const p = lib.poems.find(x => x.id === id); if (!p || !/^b\d+$/.test(id)) return {}; const e = {}; for (const k of ['saved', 'vol', 'volWhy', 'lists', 'highlights', 'myNote', 'tags']) if (Array.isArray(p[k]) ? p[k].length : p[k]) e[k] = p[k]; return Object.keys(e).length ? { [id]: { ...lib.kept?.[id], ...e } } : {}; };

// 填入各个部分。parts: { bg: '…', … }，replace 里列出的才覆盖已有内容。
export function applyParts(lib, id, parts, from, replace = []) {
  const p = lib.poems.find(x => x.id === id); if (!p) return lib; const notes = { ...p.notes }; let authors = lib.authors, hit = false;
  for (const [k, text] of Object.entries(parts)) {
    if (!text) continue; const old = k === 'bio' ? authors[p.author]?.bio : notes[k]?.text; if (old && (old === text || !replace.includes(k))) continue; hit = true;
    if (k !== 'bio') notes[k] = { text, ...from };
    else if (p.author !== '无名氏') { const { site, url, ...a } = authors[p.author] || {}; authors = { ...authors, [p.author]: { dynasty: p.dynasty, ...a, bio: text, ...from } }; }
  }
  return hit ? { ...lib, authors, poems: lib.poems.map(x => x.id === id ? { ...x, notes } : x) } : lib;
}

// —— 导入 ——
// 认得两种文件：诗库自己导出的备份，和诗囊的数据包。已有的诗只补空缺，不覆盖已经改过的内容。
export function importPack(lib, raw, base) {
  if (raw?.format === 'shiku') return importBackup(lib, normalizeUser(raw), base);
  if (!raw || !Array.isArray(raw.poems)) throw new Error('文件中没有诗歌数据');
  return importShinang(lib, raw);
}
const union = (a, b, key = x => x) => { const have = new Set(a.map(key)); return [...a, ...b.filter(x => !have.has(key(x)))]; };
function join(p, e, map) { // 把另一份里对同一首诗的收藏、标记、笔记并过来
  const q = { ...p, lists: union(p.lists, (e.lists || []).map(x => map.get(x) || x)), highlights: union(p.highlights, e.highlights || [], h => `${h.start}-${h.end}-${h.color || ''}${h.star ? 1 : 0}${h.bold ? 1 : 0}`), tags: union(p.tags, e.tags || []), links: union(p.links, e.links || [], l => l.url) };
  if (!p.saved && e.saved) q.saved = e.saved; for (const k of ['vol', 'volWhy', 'myNote', 'layout']) if (!p[k] && e[k]) q[k] = e[k];
  return q;
}
function importBackup(lib, u, base) {
  const folders = [...lib.folders], map = new Map(); for (const f of u.folders) { const old = folders.find(x => x.id === f.id || x.name === f.name); if (old) map.set(f.id, old.id); else { folders.push(f); map.set(f.id, f.id); } }
  const have = new Map(lib.poems.map(p => [p.id, p])), key = new Map(lib.poems.map(p => [poemKey(p), p])), out = new Map(); let added = 0, updated = 0; const fresh = [];
  for (const p of u.own) { const old = have.get(p.id) || key.get(poemKey(p)); if (old) { out.set(old.id, join(out.get(old.id) || old, p, map)); updated++; } else { fresh.push({ ...p, lists: p.lists.map(x => map.get(x) || x) }); added++; } }
  for (const [id, e] of Object.entries(u.edits)) { const old = have.get(id); if (!old) continue; const b = base?.byId.get(id); let q = join(out.get(id) || old, e, map); if (b) for (const [k, v] of Object.entries(e)) if (!(k in { lists: 1, highlights: 1, tags: 1, links: 1, notes: 1, seenAt: 1 }) && JSON.stringify(old[k]) === JSON.stringify(b[k])) q = { ...q, [k]: v }; if (e.notes) q = { ...q, notes: { ...Object.fromEntries(Object.entries(e.notes).filter(([, v]) => v)), ...q.notes, ...(b ? Object.fromEntries(Object.entries(e.notes).filter(([k, v]) => v && JSON.stringify(old.notes[k]) === JSON.stringify(b.notes[k]))) : {}) } }; out.set(id, q); updated++; }
  const authors = { ...lib.authors }; for (const [k, a] of Object.entries(u.authors)) if (!authors[k] || authors[k] === base?.authors[k]) authors[k] = a;
  return { lib: { ...lib, folders, authors, poems: [...fresh, ...lib.poems.map(p => out.get(p.id) || p)] }, added, updated };
}
// 诗库自己导出的数据文件带着收藏夹的名字：同名的放进去，没有的新建；这些名字在标签里也有一份（给诗囊看的），收回来时去掉
function importShinang(lib, raw) {
  const folders = [...lib.folders], folderOf = name => { let f = folders.find(x => x.name === name); if (!f) folders.push(f = { id: uid(), name, createdAt: Date.now() }); return f.id; };
  const key = new Map(lib.poems.map(p => [poemKey(p), p])), out = new Map(), fresh = [], now = Date.now(); let added = 0, updated = 0;
  for (const x of raw.poems) {
    if (!x || !(x.title || x.text)) continue; const q = fromShinang(x), names = Array.isArray(x.folders) ? x.folders.filter(n => typeof n === 'string' && n.trim()) : [], lists = names.map(folderOf); if (names.length) q.tags = q.tags.filter(t => !names.includes(t)); const k = keyOf(raw.volumes?.find(v => v.name === x.vol)?.name === x.vol ? x.vol : x.vol), vol = lib.volumes.some(v => v.name === x.vol) ? x.vol : nameOf(lib.volumes, k);
    const old = key.get(poemKey(q)), mine = { saved: q.createdAt || now, vol, volWhy: vol ? x.volWhy || '' : '' };
    if (old) { let n = join(out.get(old.id) || old, { ...q, ...mine, lists, highlights: old.text === q.text ? q.highlights : [] }, new Map()); const notes = { ...n.notes }; for (const [nk, v] of Object.entries(q.notes)) if (v?.text && !notes[nk]?.text) notes[nk] = v; if (!n.vol) { const g = guessVolume(n, lib.volumes); n = { ...n, vol: g.vol, volWhy: g.why }; } out.set(old.id, { ...n, notes }); updated++; }
    else { const p = { ...BLANK, ...q, ...mine, lists, id: uid(), createdAt: q.createdAt || now }; if (!p.vol) { const g = guessVolume(p, lib.volumes); p.vol = g.vol; p.volWhy = g.why; } fresh.push(p); key.set(poemKey(p), p); added++; }
  }
  const authors = { ...lib.authors }; for (const [n, a] of Object.entries(raw.authors || {})) if (a?.bio && !authors[n]?.bio) authors[n] = a;
  return { lib: { ...lib, folders, authors, poems: [...fresh, ...lib.poems.map(p => out.get(p.id) || p)] }, added, updated };
}

// —— 筛选 ——
export const valuesOf = (p, dim) => { if (dim === 'era') return p.period ? [p.dynasty, p.period] : [p.dynasty]; const v = p[dim]; return Array.isArray(v) ? v : v ? [v] : []; };
// filters: { dim: [值…] }；同一类里默认“有一个就行”，all 里列出的类要“同时都有”；不同的类之间都要满足
export function matches(p, filters, except, all = {}) {
  for (const dim in filters) { const vs = filters[dim]; if (dim === except || !vs.length) continue; const has = valuesOf(p, dim); if (all[dim] ? !vs.every(v => has.includes(v)) : !vs.some(v => has.includes(v))) return false; }
  return true;
}
export function countBy(poems, dim) { const m = new Map(); for (const p of poems) for (const v of valuesOf(p, dim)) if (v) m.set(v, (m.get(v) || 0) + 1); return m; }
