import test from 'node:test'; import assert from 'node:assert/strict';
import { alignLines, askFor, askNew, buildPrompt, isAsk, joinLines, missingParts, parseNotes, parseReply, parseWhole, pickParts, splitParts } from '../src/core/parts.mjs';
import { applyParts } from '../src/core/library.mjs'; import { compose, emptyUser, newPoem, prepareBase } from '../src/core/layer.mjs';
const emptyLibrary = () => compose(prepareBase({ rev: 1, poems: [], authors: {} }), emptyUser());
const text = '白日依山尽，黄河入海流。\n欲穷千里目，更上一层楼。';
test('句意：按原句对齐，按行数对齐，对不上就整段保留', () => {
  assert.deepEqual(alignLines('白日依山尽，黄河入海流｜太阳落山。\n欲穷千里目，更上一层楼。｜想看更远。', text).rows.map(r => r.t), ['太阳落山。', '想看更远。']);
  assert.deepEqual(alignLines('太阳落山，河水入海。\n想看更远，就再上一层。', text).rows.map(r => r.t), ['太阳落山，河水入海。', '想看更远，就再上一层。']);
  assert.equal(alignLines('太阳落山，河水入海。想看更远，就再上一层。', text).rows.length, 2);
  assert.deepEqual(alignLines('只有一段笼统的话。', text), { rows: [], loose: ['只有一段笼统的话。'] });
  const half = alignLines('白日依山尽｜太阳落山，\n黄河入海流｜河水入海。', text).rows; assert.equal(half[0].t, '太阳落山，河水入海。'); assert.equal(half[1].t, '');
  assert.equal(joinLines(alignLines('太阳落山。\n再上一层。', text).rows), '白日依山尽，黄河入海流。｜太阳落山。\n欲穷千里目，更上一层楼。｜再上一层。');
});
test('注释：认出拼音', () => assert.deepEqual(parseNotes('迥（jiǒng）：远。\n夹城：瓮城。\n单独一句说明'), [{ w: '迥', py: 'jiǒng', m: '远。' }, { w: '夹城', py: '', m: '瓮城。' }, { w: '', py: '', m: '单独一句说明' }]));
test('从网页上整段复制的文字里认出诗和各部分', () => {
  const r = parseWhole(`登鹳雀楼\n王之涣〔唐代〕\n${text}\n\n译文及注释\n译文\n夕阳依傍着西山慢慢地沉没。\n想看得更远，就要再上一层。\n注释\n穷：尽。\n创作背景\n诗人三十五岁时所作。\n赏析\n前两句写景。\n作者的视野很开阔。\n有用(12)\n名家点评\n“第一句好。”——某人《某书》\n作者简介：王之涣，字季凌。`);
  assert.equal(r.title, '登鹳雀楼'); assert.equal(r.author, '王之涣'); assert.equal(r.text, text);
  assert.deepEqual(Object.keys(r.parts).sort(), ['an', 'ap', 'bg', 'bio', 'cm', 'tr']); assert.equal(r.parts.an, '穷：尽。'); assert.equal(r.parts.bio, '王之涣，字季凌。'); assert.equal(r.parts.ap, '前两句写景。\n作者的视野很开阔。'); assert.equal(r.parts.tr.split('\n').length, 2);
});
test('认标题：各种写法；正文里提到“背景”不算', () => {
  const s = splitParts('## 1. 创作背景\n甲\n**【注释】**\n- 穷：尽\n【赏析】乙。这里说到创作背景很重要。\n三、句意：\n丙\n点评\n无'); assert.deepEqual(s, { bg: '甲', an: '穷：尽', ap: '乙。这里说到创作背景很重要。', tr: '丙' });
  assert.equal(parseWhole(`静夜思\n李白\n床前明月光，疑是地上霜。\n举头望明月，低头思故乡。`).author, '李白');
});
test('复制给 AI，再把回答拆回每一首', () => {
  const a = newPoem({ id: 'a1', title: '登鹳雀楼', author: '王之涣', text }), b = newPoem({ id: 'b2', title: '静夜思', author: '李白', text: '床前明月光，疑是地上霜。' });
  const q = buildPrompt([{ p: a, need: ['bg', 'tr'] }, { p: b, need: ['an'] }]); assert.match(q, /@@ a1《登鹳雀楼》/); assert.match(q, /要写的部分：创作背景、释义/); assert.ok(!q.includes('【赏析】'));
  const r = parseReply('好的，如下：\n```\n@@ a1《登鹳雀楼》\n【创作背景】\n不详。\n【句意】\n白日依山尽，黄河入海流。｜太阳落山。\n\n**@@ 错号《静夜思》**\n【注释】\n疑（yí）：好像\n@@ zz《没有这首》\n【注释】\n甲：乙\n```', [a, b]);
  assert.deepEqual(r.items.map(x => [x.p.id, Object.keys(x.parts)]), [['a1', ['tr']], ['b2', ['an']]]); assert.deepEqual(r.bad, ['没有这首']);
});
test('填入：默认只补空的，点名才覆盖；作者介绍共用', () => {
  const p = newPoem({ id: 'a', title: 't', author: '王之涣', text, notes: { bg: { text: '旧', source: 'self' } } }), q = newPoem({ id: 'b', title: 'u', author: '王之涣' }); let lib = { ...emptyLibrary(), poems: [p, q] };
  lib = applyParts(lib, 'a', { bg: '新', an: '甲：乙', bio: '字季凌' }, { source: 'ai' }); assert.equal(lib.poems[0].notes.bg.text, '旧'); assert.deepEqual(lib.poems[0].notes.an, { text: '甲：乙', source: 'ai' }); assert.equal(lib.authors['王之涣'].bio, '字季凌');
  assert.deepEqual(missingParts(lib.poems[1], lib.authors['王之涣']), ['bg', 'an', 'tr']); assert.equal(applyParts(lib, 'a', { bg: '新' }, { source: 'ai' }, ['bg']).poems[0].notes.bg.text, '新');
});
test('句意：重章叠句按先后各归各位', () => {
  const t = '投我以木瓜，报之以琼琚。\n匪报也，永以为好也！\n\n投我以木桃，报之以琼瑶。\n匪报也，永以为好也！', tr = '投我以木瓜，报之以琼琚。｜甲\n匪报也，永以为好也！｜乙\n投我以木桃，报之以琼瑶。｜丙\n匪报也，永以为好也！｜丁';
  assert.deepEqual(alignLines(tr, t).rows.map(r => r.t), ['甲', '乙', '丙', '丁']);
});

// 故意弄乱的文字：广告、角标、挤成一段、繁体、AI 自己的格式
const JYS = '床前明月光，疑是地上霜。\n举头望明月，低头思故乡。';
const MESSY = {
'网页整页复制，夹杂按钮和广告': `首页 诗文 名句 作者\n静夜思\n李白〔唐代〕\n${JYS}\n完善\n译文及注释\n译文\n明亮的月光洒在床前，好像地上泛起了一层霜。\n我抬起头来望着明月，低下头想起远方的家乡。\n注释\n①静夜思：静静的夜里产生的思绪。\n②疑：好像。\n③举头：抬头。\n展开阅读全文 ∨\n创作背景\n李白的《静夜思》创作于唐玄宗开元十四年（726年）九月十五日左右。\n赏析\n这首诗写的是在寂静的月夜思念家乡的感受。\n有用(1203)没用(88)\n猜您喜欢\n望庐山瀑布`,
'百科，带角标和“播报编辑”': `静夜思\n作者：李白\n作品原文\n播报\n编辑\n静夜思\n${JYS}\n注释译文\n播报\n编辑\n词句注释\n⑴疑：好像。[2]\n⑵举头：抬头。[2-3]\n白话译文\n明亮的月光洒在床前。[4]\n我抬头望月，低头思乡。\n创作背景\n播报\n编辑\n作于开元十四年。[5]\n作品鉴赏\n整体赏析\n这首诗写月夜思乡。[6]\n名家点评\n胡应麟《诗薮》：“妙绝古今。”\n作者简介\n李白（701—762），字太白。`,
'小标题和内容连在一行': `静夜思 李白\n${JYS}\n译文：月光照在床前，好像霜。抬头看月亮，低头想家。\n注释：疑：好像。举头：抬头。\n赏析：写月夜思乡。\n背景：客居扬州。`,
'全部挤成一段，没有换行': `静夜思 李白 床前明月光，疑是地上霜。举头望明月，低头思故乡。译文：月光照在床前。注释：疑：好像。赏析：写月夜思乡。`,
'标题带书名号或序号': `静夜思\n李白\n${JYS}\n一、《静夜思》译文\n月光照在床前。\n二、《静夜思》赏析\n写思乡。\n三、写作背景：\n客居扬州。`,
'繁体': `靜夜思\n李白\n床前明月光，疑是地上霜。\n舉頭望明月，低頭思故鄉。\n注釋\n疑：好像。\n譯文\n月光照在床前。\n賞析\n寫思鄉。\n創作背景\n客居揚州。`,
'没有小标题': `静夜思\n李白\n${JYS}\n这首诗写的是月夜思乡。李白当时客居扬州，月光照进屋里，他想起了家。`,
'GPT 自己的格式（没用我们的提问）': `# 《静夜思》李白\n\n## 📜 创作背景\n客居扬州时作。\n\n## 👤 作者简介\n李白，字太白。\n\n### 3. 注释\n- **疑**：好像。\n- **举头**：抬头。\n\n---\n\n**逐句翻译：**\n\n1. **床前明月光，疑是地上霜。**\n   月光照在床前，好像霜。\n\n**赏析**\n写思乡。\n\n如果你需要，我还可以帮你分析韵脚。`,
};

const want = { 正文: JYS, 题: '静夜思', 者: '李白' };
for (const [name, raw] of Object.entries(MESSY)) test('乱文字：' + name, () => {
  const r = parseWhole(raw); assert.equal(r.title.replace('靜', '静'), want.题); assert.equal(r.author, want.者);
  if (name.startsWith('没有')) { assert.deepEqual(r.parts, {}); assert.ok(r.text.startsWith(JYS)); return; }
  if (!name.startsWith('GPT')) assert.equal(r.text.replace(/[舉頭鄉]/g, c => ({ 舉: '举', 頭: '头', 鄉: '乡' })[c]), JYS); else assert.equal(r.text, '');
  assert.ok(r.parts.tr && r.parts.ap); assert.ok(!/有用|猜您|播报|\[\d|如果你需要|---|^[①⑴]/m.test(Object.values(r.parts).join('\n')));
  if (r.parts.an) assert.match(r.parts.an, /疑：好像/); if (r.parts.bio) assert.ok(!/^李白$/m.test(r.parts.bio));
});
test('乱文字：百度百科整页复制，从导航到页脚都在', () => {
  const r = parseWhole(`网页新闻贴吧知道\n百度首页\n登录\n首页\n秒懂百科\n夜雨\n播报讨论上传视频\n唐代白居易的诗作\n0有用+1\n《夜雨》是一首抒情诗。\n作品名称\n《夜雨》\n作    者\n白居易\n创作年代\n唐代\n目录\n1作品原文\n2注释译文\n▪作品注释\n3创作背景\n作品原文\n播报\n编辑\n夜雨\n我有所念人，隔在远远乡①。\n我有所感事，结在深深肠。 [1]\n注释译文\n播报\n编辑\n作品注释\n①乡：家乡。\n白话译文\n我有想念的人。\n创作背景\n播报\n编辑\n写于元和六年。 [2-3]\n名人点评\n某人：好诗。\n作者简介\n播报\n编辑\n白居易\n白居易，字乐天。\n新手上路\n成长任务\n©2026 Baidu`);
  assert.deepEqual([r.title, r.author, r.dynasty, r.text], ['夜雨', '白居易', '唐', '我有所念人，隔在远远乡。\n我有所感事，结在深深肠。']);
  assert.deepEqual(r.parts, { bg: '写于元和六年。', bio: '白居易，字乐天。', an: '乡：家乡。', tr: '我有想念的人。', cm: '某人：好诗。' });
});
test('句意：一句原文、一句意思轮着写也能对上', () => {
  const { rows, loose } = alignLines('床前明月光，疑是地上霜。\n月光照在床前。\n举头望明月，低头思故乡。\n译：抬头看月，低头想家。', JYS); assert.deepEqual(rows.map(r => r.t), ['月光照在床前。', '抬头看月，低头想家。']); assert.deepEqual(loose, []);
});

test('照说明写的整首诗：题目、作者、原文和各部分各归各位；说明本身贴回来不会当成内容', () => {
  const r = parseWhole('【题目】静夜思\n【作者】李白（唐代）\n【原文】\n' + JYS + '\n【赏析】\n写思乡。'); assert.deepEqual([r.title, r.author, r.dynasty, r.text, r.parts, r.ai], ['静夜思', '李白', '唐', JYS, { ap: '写思乡。' }, true]);
  const s = parseWhole('**【题目】**\n《静夜思》\n**【作者】**\n李白\n**【原文】**\n静夜思\n' + JYS + '\n【作者介绍】\n李白，字太白，唐代诗人。'); assert.deepEqual([s.title, s.author, s.text, s.parts.bio], ['静夜思', '李白', JYS, '李白，字太白，唐代诗人。']);
  const t = parseWhole('题目：静夜思\n作者：李白\n' + JYS); assert.deepEqual([t.title, t.author, t.text, t.ai], ['静夜思', '李白', JYS, false]);
  for (const q of [askNew(''), askNew('静夜思 李白'), askFor({ title: '静夜思', author: '李白', dynasty: '唐', text: JYS }, ['bg', 'cm'])]) { assert.ok(isAsk(q)); const o = splitParts(q); for (const k of ['bg', 'bio', 'an', 'ap']) assert.equal(o[k], undefined, k); }
  assert.ok(!/【赏析】/.test(askFor({ title: '静夜思', text: JYS }, ['bg'])));
  assert.deepEqual(pickParts({ ap: '写思乡。', cm: '无', bg: '' }), { ap: '写思乡。' }); // AI 说“无”的，不当成内容填进去
});
