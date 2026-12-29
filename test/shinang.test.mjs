// 导出到诗囊：用诗囊自己的代码来收，看收进去的和给出去的是不是一样。诗囊源码的位置用 SHINANG_SRC 指定，没有就跳过。
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { compose, emptyUser, prepareBase } from '../src/core/layer.mjs';
import { addFolder, inFolder, savePoem } from '../src/core/library.mjs';
import { setMark } from '../src/core/highlight.mjs';
import { bodyLines, t2s } from '../src/core/text.mjs';
import { poemPack, poemText } from '../src/core/shinang.mjs';
const SRC = process.env.SHINANG_SRC, skip = !SRC || !fs.existsSync(SRC + '/src/core/parts.mjs');
const base = prepareBase(JSON.parse(fs.readFileSync('data/base.json', 'utf8'))); let lib = compose(base, emptyUser());
const pick = lib.poems.filter((p, i) => p.notes.tr || i % 12 === 0);

test('整理好的文字贴进诗囊的“收诗”，各部分都在', { skip }, async () => {
  const { parseWhole, alignLines, parseNotes } = await import(SRC + '/src/core/parts.mjs'); const bad = [];
  for (const p of pick) {
    const r = parseWhole(poemText(p, lib.authors[p.author])), t = r.text ?? r.poem?.text, w = [];
    if ((r.title || '') !== p.title) w.push(`题目 ${r.title}`); if (t2s(r.author || '') !== t2s(p.author === '无名氏' ? '佚名' : p.author)) w.push(`作者 ${r.author}`);
    if (bodyLines(t || '').join('') !== bodyLines(p.text).join('') || bodyLines(t).length > bodyLines(p.text).length + 3 || (/\n\n/.test(p.text) && !/\n\n/.test(t))) w.push(`正文 ${JSON.stringify(t)?.slice(0, 60)}`);
    const n = r.parts || r; if (p.notes.bg && n.bg !== p.notes.bg.text) w.push('背景'); if (p.notes.tr && !alignLines(n.tr, t).rows.length) w.push('句意'); if (p.notes.an?.text && parseNotes(n.an).filter(x => x.w).length !== parseNotes(p.notes.an?.text).filter(x => x.w).length) w.push('注释'); if (p.author !== '无名氏' && lib.authors[p.author]?.bio && !n.bio) w.push('作者介绍');
    if (w.length) bad.push(`${p.id} ${p.title}：${w.join('；')}`);
  }
  assert.equal(bad.length, 0, `${bad.length}/${pick.length}\n` + bad.slice(0, 25).join('\n'));
});
test('数据包导入诗囊，标签、分卷、标记、收藏夹都在', { skip }, async () => {
  const L = await import(SRC + '/src/core/library.mjs'); const X = await import(SRC + '/src/core/taxonomy.mjs');
  const f = addFolder(lib, '秋夜'); let l = f.lib; for (const p of pick) l = savePoem(l, p.id); l = inFolder(l, 'b1021', f.id, true);
  l = { ...l, poems: l.poems.map(p => p.id === 'b1021' ? { ...p, highlights: setMark(p.highlights, { start: 0, end: 8 }, { star: true, note: '高' }, p.text) } : p) };
  const pack = JSON.parse(JSON.stringify(poemPack(l.poems.filter(p => p.saved), l))), out = L.mergePack(L.emptyLibrary(), pack), got = (out.lib || out).poems;
  assert.equal(got.length, pick.length); const d = got.find(p => p.title === '登高'); assert.ok(d.tags.includes('秋夜')); assert.equal(d.highlights.length, 1); assert.equal(d.highlights[0].note, '高'); assert.ok(d.vol);
  const known = new Set([...(X.THEMES || []), ...(X.MOODS || [])]); if (known.size) for (const p of got) for (const t of [...p.themes, ...p.moods]) assert.ok(known.has(t), `诗囊没有这个标签：${t}`);
  for (const p of got) assert.ok(p.dynasty !== undefined);
});
