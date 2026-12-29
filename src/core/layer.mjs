// 诗库分两层：base 是随程序带来的诗，只读；user 是使用者自己的东西，单独存一个小文件。
// 打开时合成一个完整的诗库给界面用，存盘时只存和 base 不一样的地方，所以换新版程序不会丢任何改动。
import { reanchor } from './highlight.mjs';
import { defaultVolumes } from './volumes.mjs';
import { uid } from './text.mjs';

export const USER_VERSION = 1;
export const BLANK = {
  title: '', author: '', dynasty: '', period: '', pre: '', text: '', stub: false, forms: [], cipai: '', themes: [], moods: [], styles: [], times: [], images: [], schools: [], books: [], fame: 0, tags: [], notes: {}, links: [], sourceUrl: '',
  saved: 0, vol: '', volWhy: '', lists: [], highlights: [], myNote: '', seenAt: 0, layout: '', createdAt: 0
};
export const emptyUser = () => ({ format: 'shiku', version: USER_VERSION, own: [], edits: {}, authors: {}, deleted: [], folders: [], volumes: defaultVolumes(), settings: { theme: 'system', poemSize: 26 } });
export const newPoem = p => ({ ...BLANK, id: uid(), createdAt: Date.now(), ...p });

export function normalizeUser(raw) {
  if (!raw || raw.format !== 'shiku' || !Array.isArray(raw.own)) throw new Error('这个文件不是诗库的数据');
  const e = emptyUser();
  return { ...e, ...raw, version: USER_VERSION, own: raw.own.filter(p => p && (p.title || p.text)).map(p => ({ ...BLANK, ...p, id: String(p.id || uid()) })), edits: { ...raw.edits }, authors: { ...raw.authors }, deleted: raw.deleted || [], folders: raw.folders || [],
    volumes: Array.isArray(raw.volumes) && raw.volumes.length ? raw.volumes.map(v => ({ desc: '', ...v, keys: v.keys || [] })) : e.volumes, settings: { ...e.settings, ...raw.settings } };
}
// 笔记、作者按小项合并：使用者改过的那一项用使用者的，其余跟着 base 走
const over = (p, e) => { const q = { ...p, ...e }; if (e.notes) { q.notes = { ...p.notes, ...e.notes }; for (const k in q.notes) if (!q.notes[k]) delete q.notes[k]; } if (e.highlights && e.highlights.length) q.highlights = reanchor(e.highlights, q.text); return q; };
export function prepareBase(raw) { const poems = raw.poems.map(p => ({ ...BLANK, ...p })); return { rev: raw.rev, poems, authors: raw.authors, byId: new Map(poems.map(p => [p.id, p])) }; }
export function compose(base, user) {
  const gone = new Set(user.deleted), poems = [...user.own];
  for (const p of base.poems) if (!gone.has(p.id)) poems.push(user.edits[p.id] ? over(p, user.edits[p.id]) : p);
  return { ...user, own: undefined, edits: undefined, kept: user.edits, poems, authors: { ...base.authors, ...user.authors } };
}
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
export function diffPoem(p, b) {
  const e = {}; for (const k of Object.keys(p)) if (k !== 'notes' && k !== 'updatedAt' && !same(p[k], b[k])) e[k] = p[k];
  const n = {}; for (const k of new Set([...Object.keys(p.notes), ...Object.keys(b.notes)])) if (!same(p.notes[k], b.notes[k])) n[k] = p.notes[k] || null;
  if (Object.keys(n).length) e.notes = n; return e;
}
export function decompose(base, lib) {
  const own = [], edits = {}, gone = new Set(lib.deleted);
  for (const p of lib.poems) { const b = base.byId.get(p.id); if (!b) own.push(p); else if (p !== b) { const e = diffPoem(p, b); if (Object.keys(e).length) edits[p.id] = e; } }
  // 删掉的诗，以前的标记也留着，恢复时还在；新版里没有了的诗，改动同样不丢
  for (const [id, e] of Object.entries(lib.kept || {})) if (!edits[id] && (gone.has(id) || !base.byId.has(id))) edits[id] = e;
  const authors = {}; for (const [k, a] of Object.entries(lib.authors)) if (a !== base.authors[k] && !same(a, base.authors[k])) authors[k] = a;
  return { format: 'shiku', version: USER_VERSION, own, edits, authors, deleted: lib.deleted, folders: lib.folders, volumes: lib.volumes, settings: lib.settings };
}
