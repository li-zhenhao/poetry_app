// 使用者自己的那一层：收藏、收藏夹、分卷、修改、删除、导出再导入
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { compose, decompose, emptyUser, newPoem, normalizeUser, prepareBase } from '../src/core/layer.mjs';
import { addFolder, importPack, inFolder, removeFolder, removePoem, renameVolume, savePoem, undoStep } from '../src/core/library.mjs';
import { setMark } from '../src/core/highlight.mjs';
import { poemPack } from '../src/core/shinang.mjs';
const raw = JSON.parse(fs.readFileSync(new URL('../data/base.json', import.meta.url))), base = prepareBase(raw), fresh = () => compose(base, emptyUser());
const get = (lib, id) => lib.poems.find(p => p.id === id), edit = (lib, id, f) => ({ ...lib, poems: lib.poems.map(p => p.id === id ? { ...p, ...f(p) } : p) }), again = lib => compose(base, normalizeUser(JSON.parse(JSON.stringify(decompose(base, lib)))));
const A = base.poems.find(p => p.title === '登高' && p.author === '杜甫').id, B = base.poems.find(p => p.title === '锦瑟').id;
function mine() {
  let lib = savePoem(fresh(), A), f = addFolder(lib, '一读再读'); lib = inFolder(f.lib, B, f.id, true);
  lib = edit(lib, A, p => ({ highlights: setMark(p.highlights, { start: 0, end: 5 }, { color: 'gold', star: true }, p.text), myNote: '我的话', notes: { ...p.notes, bg: { text: '我改的背景', source: 'self' } } }));
  return { lib: { ...lib, poems: [newPoem({ id: 'own1', title: '自己收的', author: '某人', dynasty: '清', text: '一二三四五，六七八九十。', saved: 1 }), ...lib.poems] }, f: f.id };
}
test('什么都没动时，自己的那一层是空的', () => { const u = decompose(base, fresh()); assert.deepEqual([u.own, u.edits, u.authors, u.deleted], [[], {}, {}, []]); });
test('存盘只存改动，再打开一模一样', () => {
  const { lib, f } = mine(), u = decompose(base, lib); assert.deepEqual(Object.keys(u.edits).sort(), [A, B].sort()); assert.ok(JSON.stringify(u).length < 8000);
  const b = again(lib), p = get(b, A); assert.ok(p.saved && p.vol); assert.equal(p.notes.bg.text, '我改的背景'); assert.equal(p.notes.tr.text, base.byId.get(A).notes.tr.text); assert.equal(p.highlights[0].quote, p.text.slice(0, 5)); assert.deepEqual(get(b, B).lists, [f]); assert.equal(b.poems[0].title, '自己收的');
});
test('换了新版自带的诗：没改过的跟着新版走，改过的留着，标记跟着正文移', () => {
  const { lib } = mine(), next = prepareBase({ ...raw, rev: 2, poems: raw.poems.map(p => p.id === A ? { ...p, text: '（新）\n' + p.text, notes: { ...p.notes, bg: { text: '新版背景' }, cm: { text: '新版点评' } } } : p) });
  const p = get(compose(next, decompose(base, lib)), A); assert.equal(p.notes.bg.text, '我改的背景'); assert.equal(p.notes.cm.text, '新版点评'); assert.equal(p.text.slice(p.highlights[0].start, p.highlights[0].end), p.highlights[0].quote);
});
test('收藏夹和分卷：删夹不删诗，改卷名、并卷，取消收藏', () => {
  const { lib, f } = mine(), a = removeFolder(lib, f); assert.deepEqual([a.folders.length, get(a, B).lists, get(a, B).saved > 0], [0, [], true]);
  const v = get(lib, A).vol, r = renameVolume(lib, v, '我的卷'); assert.equal(get(r, A).vol, '我的卷'); const o = lib.volumes.find(x => x.name !== v).name; assert.equal(get(renameVolume(lib, v, o), A).vol, o);
  const s = get(savePoem(lib, A, false), A); assert.deepEqual([s.saved, s.vol, s.lists], [0, '', []]);
});
test('删掉自带的诗，再打开还是不在，笔记和标记留着', () => { const b = again(removePoem(mine().lib, A)); assert.equal(get(b, A), undefined); assert.equal(decompose(base, b).edits[A].myNote, '我的话'); });
test('备份导入到另一台电脑：诗、收藏夹、标记都在；再导一次不会重复', () => {
  const { lib } = mine(), file = JSON.parse(JSON.stringify(decompose(base, lib))); const one = importPack(fresh(), file, base).lib, two = importPack(one, file, base).lib;
  for (const x of [one, two]) { assert.equal(x.poems.length, lib.poems.length); assert.equal(x.folders.length, 1); assert.deepEqual(get(x, B).lists, [x.folders[0].id]); assert.equal(get(x, A).highlights.length, 1); assert.equal(get(x, A).notes.bg.text, '我改的背景'); }
});
test('导出的数据文件可以再导入，收藏和标记带得过去', () => {
  const { lib } = mine(), pack = JSON.parse(JSON.stringify(poemPack(lib.poems.filter(p => p.saved), lib))); assert.equal(pack.poems.length, 3);
  const { lib: to, added } = importPack(fresh(), pack, base); assert.equal(added, 1); assert.ok(get(to, A).saved && get(to, B).saved); assert.equal(get(to, A).highlights.length, 1); assert.equal(get(to, A).myNote, '我的话');
});
test('不认识的文件：说清楚，不动原来的数据', () => { for (const x of [null, {}, { format: 'shiku' }, []]) assert.throws(() => importPack(fresh(), x, base)); });

test('数据文件带着收藏夹：换一台电脑导入，收藏夹还在，不会变成标签', () => {
  const a = compose(prepareBase(raw), emptyUser()), p = a.poems.find(x => x.fame === 3), made = addFolder(a, '一读再读'), from = inFolder(made.lib, p.id, made.id, true);
  const pack = JSON.parse(JSON.stringify(poemPack([from.poems.find(x => x.id === p.id)], from))), { lib } = importPack(compose(prepareBase(raw), emptyUser()), pack, prepareBase(raw)), q = lib.poems.find(x => x.id === p.id);
  assert.deepEqual(lib.folders.map(f => f.name), ['一读再读']); assert.deepEqual(q.lists, [lib.folders[0].id]); assert.ok(!q.tags.includes('一读再读')); assert.ok(q.saved);
});
test('撤销只还原那一步，之后做的别的改动不受影响', () => {
  const { lib, f } = mine(), C = base.poems[7].id, ids = l => l.poems.map(p => p.id);
  const cut = removePoem(lib, A); assert.equal(undoStep(cut, lib, cut), lib); // 中间什么都没做，原样退回
  const later = savePoem(edit(cut, B, () => ({ myNote: '后来写的' })), C), back = undoStep(later, lib, cut);
  assert.deepEqual(ids(back), ids(lib)); assert.equal(get(back, A), get(lib, A)); assert.equal(get(back, B).myNote, '后来写的'); assert.ok(get(back, C).saved); assert.deepEqual([back.deleted, back.kept], [lib.deleted, lib.kept]);
  const gone = removeFolder(lib, f), noted = undoStep(edit(gone, B, () => ({ myNote: '后来写的' })), lib, gone); assert.equal(noted.folders.length, 1); assert.deepEqual([get(noted, B).lists, get(noted, B).myNote], [[f], '后来写的']);
  const added = { ...lib, poems: [newPoem({ id: 'own2', title: '新添的', text: '甲乙丙丁戊。' }), ...lib.poems] }; assert.deepEqual(ids(undoStep(savePoem(added, C), lib, added)), ids(lib));
});
