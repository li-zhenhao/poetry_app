import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { parseHTML } from 'linkedom';
import { indexPoem, markRange, search } from '../src/core/search.mjs';
import { locate, reanchor, segments, sentenceAt, setMark } from '../src/core/highlight.mjs';
import { suggest } from '../src/core/similar.mjs';
import { extract, parsePasted } from '../src/core/extract.mjs';
import { alignLines, parseWhole } from '../src/core/parts.mjs';
import { poemText } from '../src/core/shinang.mjs';
import { imagesOf } from '../src/core/images.mjs';
import { autoTag } from '../src/core/tagger.mjs';
import { prepareBase } from '../src/core/layer.mjs';
import { DYNASTIES, MOODS, STYLES, THEMES } from '../src/core/taxonomy.mjs';
import { canFront, levelsOf, nextOf, plaques, sorter } from '../src/core/sort.mjs';
const lib = prepareBase(JSON.parse(fs.readFileSync(new URL('../data/base.json', import.meta.url))));
const ix = lib.poems.map(p => indexPoem(p, lib.authors[p.author]));
const found = q => (search(ix, q) || []).map(r => lib.byId.get(r.id)), top = q => found(q)[0];
const doc = h => parseHTML(h).document;

test('检索：题目、作者、标签、诗句、繁体、拼音、多词、记错字', () => {
  for (const q of ['致酒行', '少年心事当拏云', '雄雞一聲天下白', 'zhijiuxing', '少年心事当凌云']) assert.equal(top(q)?.title, '致酒行', q);
  assert.equal(top('水调歌头 明月几时有').author, '苏轼'); assert.equal(top('登高 杜甫').title, '登高');
  assert.ok(found('李商隐').slice(0, 40).every(p => p.author === '李商隐')); assert.ok(found('送别').slice(0, 20).every(p => p.themes.includes('送别') || /送别/.test(p.title)));
  assert.equal(search(ix, '   '), null); assert.deepEqual(search(ix, '完全不存在的句子啊啊'), []);
});
test('自带的诗：编号不重、作者都在、标签都认得、逐句释义行行对得上', () => {
  assert.equal(new Set(lib.poems.map(p => p.id)).size, lib.poems.length); let noted = 0;
  for (const p of lib.poems) {
    assert.ok(p.text && p.title && (p.author === '无名氏' || lib.authors[p.author]), p.id); assert.ok(p.dynasty === '未知' || DYNASTIES.includes(p.dynasty), p.id + p.dynasty);
    for (const [k, all] of [['themes', THEMES], ['moods', MOODS], ['styles', STYLES]]) for (const x of p[k]) assert.ok(all.includes(x), `${p.id} ${k} ${x}`);
    if (p.notes.tr) { noted++; const { rows, loose } = alignLines(p.notes.tr.text, p.text); assert.ok(rows.length && rows.every(r => r.t) && !loose.length, `${p.id} ${p.title}`); }
  }
  assert.ok(noted > 250);
});
test('分类自查：名气、朝代、题材、情感、风格样样有，体裁和字数、词牌、节日和季节对得上', () => {
  const han = s => s.replace(/（[^）]*）/g, '').replace(/[^\u3400-\u9fff\u{20000}-\u{3ffff}]/gu, ''), N = { 五言绝句: 20, 七言绝句: 28, 五言律诗: 40, 七言律诗: 56 };
  const FEST = { 元日: '春', 人日: '春', 上元: '春', 上巳: '春', 寒食清明: '春', 端午: '夏', 七夕: '秋', 中秋: '秋', 重阳: '秋', 冬至: '冬', 除夕: '冬' };
  for (const p of lib.poems) {
    const id = `${p.id} ${p.title}`, n = [...han(p.text)].length, is = f => p.forms.includes(f);
    assert.ok([1, 2, 3].includes(p.fame), id); assert.ok(p.forms.length && p.dynasty !== '未知', id);
    for (const k of ['themes', 'moods', 'styles']) { assert.ok(p[k].length, `${id} 缺 ${k}`); assert.equal(new Set(p[k]).size, p[k].length, `${id} ${k} 重复`); }
    for (const [f, len] of Object.entries(N)) if (is(f)) assert.equal(n, len, `${id} ${f}`);
    if (is('词')) { assert.ok(p.cipai && p.title.startsWith(p.cipai), id); assert.ok(is(n <= 58 ? '小令' : n <= 90 ? '中调' : '长调'), `${id} ${n}字`); }
    if (['先秦', '两汉', '魏晋', '南北朝'].includes(p.dynasty)) assert.ok(!p.forms.some(f => /绝句|律诗|^词$/.test(f)), id);
    for (const t of p.times) if (FEST[t]) assert.ok(p.times.includes(FEST[t]), `${id} ${t}`);
    const [x, ...y] = p.title.split('·'); assert.ok(!y.some(z => z.length > 4 && z.slice(0, 4) === x.slice(0, 4)), `${id} 题目重复`);
  }
});
test('意象：只认真写到的东西，不认同字的词', () => {
  for (const [t, x] of [['仿佛若有光', '寺钟'], ['一片冰心在玉壶', '酒'], ['谁云圣达节', '云'], ['瀚海阑干百丈冰', '湖海'], ['瀚海阑干百丈冰', '楼台'], ['不辞长作岭南人，成红杜鹃花', '杜鹃'], ['细柳营前叶漫新', '柳'], ['艰难苦恨繁霜鬓', '霜露']]) assert.ok(!imagesOf(t).includes(x), t + x);
  for (const [t, x] of [['白云深处有人家', '云'], ['姑苏城外寒山寺', '寺钟'], ['苔枝缀玉', '梅'], ['又闻子规啼夜月', '杜鹃'], ['柳边人歇待船归', '柳'], ['一夜征人尽望乡，受降城外月如霜', '霜露']]) assert.ok(imagesOf(t).includes(x), t + x);
});
test('引文：每一条都写明了出处，引号成对', () => {
  for (const p of lib.poems) for (const l of `${p.notes.bg?.text || ''}\n${p.notes.cm?.text || ''}`.split('\n').filter(l => /^“.*——/.test(l))) { assert.match(l, /——.*《.+》/, p.id + l); assert.equal(l.split('“').length, l.split('”').length, p.id + l); assert.equal(l.split('‘').length, l.split('’').length, p.id + l); }
});
test('一键复制的文字，再贴回“收诗”，题目、作者、正文、背景、句意都在', () => {
  const bad = []; for (const p of lib.poems.filter((p, i) => p.notes.tr || i % 25 === 0)) {
    const r = parseWhole(poemText(p, lib.authors[p.author])), h = s => (s || '').replace(/[^\p{L}]/gu, '');
    if (r.title !== p.title || h(r.text) !== h(p.text) || (p.notes.bg && r.parts.bg !== p.notes.bg.text) || (p.notes.tr && !alignLines(r.parts.tr, r.text).rows.every(x => x.t))) bad.push(p.id + p.title);
  }
  assert.deepEqual(bad, []);
});
test('检索：标出命中位置', () => { const r = '雄鸡一声天下白。'; const [a, b] = markRange(r, '天下'); assert.equal(r.slice(a, b), '天下'); });
test('标记：一段上叠加收藏、加粗、上色，去干净就没了，正文变了还能找回', () => {
  const t = '白日依山尽，黄河入海流。\n欲穷千里目，更上一层楼。';
  let l = setMark([], { start: 0, end: 12 }, { color: 'gold' }, t); l = setMark(l, { start: 0, end: 12 }, { bold: true, star: true }, t); l = setMark(l, { start: 6, end: 12 }, { color: 'sky' }, t);
  assert.deepEqual(l.map(h => [h.start, h.end, h.color, h.bold, h.star]), [[0, 12, 'gold', true, true], [6, 12, 'sky', false, false]]);
  assert.equal(segments(l, 0, 12, t).map(s => s.t).join(''), t.slice(0, 12)); assert.equal(setMark(l, { start: 6, end: 12 }, { color: '' }, t).length, 1);
  assert.deepEqual(reanchor(l, '登鹳雀楼\n' + t).map(h => h.start), [5, 11]); assert.ok(reanchor(l, '别的字').every(h => h.lost));
  assert.equal(t.slice(...locate(t, '黃河入海流 欲穷千里目')), '黄河入海流。\n欲穷千里目，'); assert.equal(locate(t, '没有'), null);
  const [s, e] = sentenceAt(t, 8); assert.equal(t.slice(s, e), '黄河入海流。');
});
test('相近的诗：都有理由，不推荐自己', () => { const p = top('登高 杜甫'), a = suggest(p, lib.poems); assert.ok(a.length); assert.ok(a.every(x => x.why && x.poem.id !== p.id)); });
// 结构照 2026 年 12 月古诗文网（古文岛）的真实网页写成，文字是自拟的
const HEAD = t => `<div style="height:30px"><h2><span style="float:left">${t}</span></h2><a href="javascript:PlayFanyi(1)"><img></a></div>`;
const MORE = `<div style="text-align:center"><a href="javascript:fanyiShow(1)">展开阅读全文 ∨</a></div>`;
const GSW = `<html><head><title>致酒行原文、翻译及赏析、拼音版及朗读_李贺古诗_古文岛_原古诗文网</title></head><body>
<div class="sons sonsyuanwen" id="sonsyuanwen"><div class="cont"><div class="yizhu"><img></div><div id="zhengwen6931"><h1 style="font-size:20px">致酒行</h1> <p class="source"> <a href="/authorv.aspx?name=x"> 李贺 </a> <a href="/shiwens/default.aspx?cstr=x">〔唐代〕</a> </p> <div class="contson" id="contson6931"> 零落栖迟一杯酒，主人奉觞客长寿。<br>主父西游困不归，家人折断门前柳。<br>我有迷魂招不得，雄鸡一声天下白。<br>少年心事当拏云，谁念幽寒坐呜呃。 </div></div></div><div class="tool"></div><div class="tag"> <a>怀才不遇</a> <a>饮酒</a> </div></div>
<div id="fanyi1" class="sons"><div class="contyishang"><div style="position:absolute"></div>${HEAD('译文及注释')}<p><strong>译文</strong><br>我潦倒穷困，截断的</p>${MORE}</div></div>
<div id="fanyiquan1" class="sons" style="display:none;"><div class="contyishang">${HEAD('译文及注释')}<p><strong>译文</strong><br>我潦倒漂泊，唯有借酒消愁。</p> <p><strong>注释</strong><br>奉觞：举杯敬酒。<br>迷魂：<a href="/a">宋玉</a>曾作《招魂》。</p><div><a href="javascript:x">收起</a></div></div></div>
<div class="sons"><div class="contyishang">${HEAD('创作背景')}<p> 此诗当作于元和初年。 </p></div></div>
<div class="sons"><div class="contyishang">${HEAD('简析')}<p> 自拟的简析。</p></div></div>
<div class="sonspic"><div class="cont"><p><a href="/authorv_74.aspx"><b>李贺</b></a></p><p>李贺，字长吉，唐代河南福昌人，家居福昌昌谷，后世称李昌谷。<a>► 233篇诗文</a></p></div></div></body></html>`;
test('抓取：古诗文网诗页', () => {
  const r = extract(doc(GSW), 'https://www.gushiwen.cn/shiwenv_abc.aspx');
  assert.equal(r.title, '致酒行'); assert.equal(r.author, '李贺'); assert.equal(r.dynasty, '唐');
  assert.equal(r.text.split('\n').length, 4); assert.match(r.sections.tr, /唯有借酒消愁/); assert.doesNotMatch(r.sections.tr, /展开|奉觞|截断/); assert.equal(r.sections.an, '奉觞：举杯敬酒。\n迷魂：宋玉曾作《招魂》。'); assert.match(r.sections.ap, /自拟/); assert.match(r.sections.bg, /元和/); assert.match(r.bio, /字长吉/); assert.deepEqual(r.webTags, ['怀才不遇', '饮酒']);
});
test('抓取：古诗文网名句页，认出摘句、小序和原诗网址', () => {
  const r = extract(doc(`<html><head><title>"诸君傅粉涂脂，问南北战争都不知。"全诗赏析_古文岛</title></head><body><div class="sons" id="sonsyuanwen"><div class="cont"><h1>诸君傅粉涂脂，问南北战争都不知。</h1><p>出自宋代<a href="/authorv_69.aspx">陈人杰</a>的《<a href="/shiwenv_ff9.aspx">沁园春·记上层楼</a>》</p><div class="contson" id="contson7b"> </div></div></div>
<div class="sons" id="sonsyuanwen"><div class="cont"><div id="zhengwenff9"><h2><span>原文</span></h2><p class="source"> <a href="/authorv_69.aspx"> 陈人杰 </a> 《<a href="/shiwenv_ff9.aspx">沁园春·记上层楼</a>》 </p><div class="contson" id="contsonff9"><p>予弱冠之年，随牒江东漕闱，尝与友人暇日命酒层楼。酒酣，大书东壁，以写胸中之勃郁。时嘉熙庚子秋季下浣也。</p><p>记上层楼，与岳阳楼，酾酒赋诗。望长山远水，荆州形胜，夕阳枯木，六代兴衰。扶起仲谋，唤回玄德，笑杀景升豚犬儿。归来也，对西湖叹息，是梦耶非？<br><span>诸君傅粉涂脂，问南北战争都不知。</span>恨孤山霜重，梅凋老叶；平堤雨急，柳泣残丝。</p></div></div></div></div>
<div id="fanyi5" class="sons"><div class="contyishang"><div></div><div><h2><span>译文及注释</span></h2></div></div><p>译文<br>截断的</p><div><a href="javascript:x">展开阅读全文 </a></div></div></body></html>`), 'https://www.guwendao.net/mingju/juv_7b.aspx');
  assert.equal(r.quote, '诸君傅粉涂脂，问南北战争都不知。'); assert.equal(r.followUrl, 'https://www.guwendao.net/shiwenv_ff9.aspx'); assert.equal(r.title, '沁园春·记上层楼'); assert.equal(r.author, '陈人杰'); assert.equal(r.dynasty, '宋'); assert.match(r.pre, /^予弱冠/); assert.match(r.text, /^记上层楼/); assert.match(r.text, /\n诸君傅粉/); assert.equal(r.sections.tr, undefined);
});
test('抓取：百度百科', () => {
  const P = t => `<div data-tag="paragraph">${t}</div>`, H = (t, l = 1) => `<div data-tag="header" data-level="${l}"><h2>${t}</h2>播报编辑</div>`;
  const r = extract(doc(`<html><head><title>偶书（唐代刘叉诗作）_百度百科</title></head><body><h1>偶书</h1><dl><dt>作&nbsp;&nbsp;&nbsp;&nbsp;者</dt><dd>刘叉</dd><dt>创作年代</dt><dd>中唐</dd></dl>${P('《偶书》是唐代诗人刘叉的作品。')}${H('作品原文')}${P('偶书<sup>[1]</sup>')}${P('日出扶桑一丈高，人间万事细如毛。')}${P('野夫怒见不平处，磨损胸中万古刀。[1-2]')}${H('注释译文')}${H('词句注释', 2)}${P('⑴扶桑：神话中的树名。')}${H('白话译文', 2)}${P('太阳升起一丈高。')}${H('创作背景')}${P('刘叉生活在中唐。')}${H('名家点评')}${P('某人《某书》：此诗奇绝。')}</body></html>`), 'https://baike.baidu.com/item/x/1');
  assert.equal(r.title, '偶书'); assert.equal(r.author, '刘叉'); assert.equal(r.dynasty, '唐'); assert.equal(r.text, '日出扶桑一丈高，人间万事细如毛。\n野夫怒见不平处，磨损胸中万古刀。'); assert.match(r.sections.an, /扶桑/); assert.match(r.sections.tr, /太阳/); assert.match(r.sections.bg, /中唐/); assert.match(r.sections.cm, /奇绝/);
});
test('抓取：百度百科的组词，正文里混着数字序号、前面有小序', () => {
  const P = t => `<div data-tag="paragraph"><span>${t}</span></div>`, H = (t, l = 1) => `<div data-tag="header" data-level="${l}"><h2>${t}</h2></div>`;
  const r = extract(doc(`<html><head><title>金缕曲词二首_百度百科</title></head><body><h1>金缕曲词二首</h1><dl><dt>作&nbsp;&nbsp;者</dt><dd>顾贞观</dd><dt>创作年代</dt><dd>清代</dd></dl>${H('作品原文')}${P('金缕曲词二首')}${P('寄吴汉槎1宁古塔，以词代书2，丙辰3冬寓京师千佛寺，冰雪中作')}${P('其一')}${P('季子4平安否？便归来，平生万事，那堪回首！行路5悠悠6谁慰藉7，母老家贫子幼。')}${P('泪痕莫滴牛衣11透，数天涯，依然骨肉12，几家能够？<sup data-tag="ref"> [1]</sup>')}${P('其二')}${P('我亦飘零久17！十年来18，深恩负尽，死生师友。')}${H('注释译文')}${H('白话译文', 2)}${P('其一')}${P('你平安吗？')}${P('别再流泪。')}${P('其二')}${P('我也漂泊很久了。')}${H('作者简介')}${P('<div><span>顾贞观</span></div>顾贞观，字华峰，清代词人，江苏无锡人。')}</body></html>`), 'https://baike.baidu.com/item/x/2');
  assert.equal(r.pre, '寄吴汉槎宁古塔，以词代书，丙辰冬寓京师千佛寺，冰雪中作');
  assert.equal(r.text, '【其一】\n季子平安否？\n便归来，平生万事，那堪回首！\n行路悠悠谁慰藉，母老家贫子幼。\n泪痕莫滴牛衣透，数天涯，依然骨肉，几家能够？\n\n【其二】\n我亦飘零久！\n十年来，深恩负尽，死生师友。');
  assert.equal(r.bio, '顾贞观，字华峰，清代词人，江苏无锡人。'); assert.deepEqual(alignLines(r.sections.tr, r.text), { rows: [], loose: ['其一：你平安吗？别再流泪。', '其二：我也漂泊很久了。'] });
  assert.deepEqual(autoTag(r).forms.slice(0, 1), ['词']); assert.equal(autoTag(r).cipai, '金缕曲');
  assert.equal(parsePasted('某诗\n1989年的春天，\n我读过3本书。').text.includes('3本'), true); // 正文里本来就有的数字不动
});
test('抓取：一般网页', () => {
  const r = extract(doc(`<html><head><title>登鹳雀楼_王之涣_某诗词站</title></head><body><nav><a>首页</a><a>登录</a></nav><h1>登鹳雀楼</h1><p>作者：王之涣</p><div class="poem-content"><p>白日依山尽，黄河入海流。</p><p>欲穷千里目，更上一层楼。</p></div><h2>译文</h2><p>夕阳依傍着西山慢慢地沉没，滔滔黄河朝着东海汹涌奔流。</p><footer>版权所有</footer></body></html>`), 'https://example.com/p/1');
  assert.equal(r.title, '登鹳雀楼'); assert.equal(r.author, '王之涣'); assert.equal(r.text, '白日依山尽，黄河入海流。\n欲穷千里目，更上一层楼。'); assert.match(r.sections.tr, /夕阳/);
  assert.equal(extract(doc('<html><head><title>x</title></head><body><p>hello</p></body></html>'), 'https://example.com/'), null);
});
test('粘贴：几种常见写法', () => {
  const a = parsePasted('致酒行\n李贺〔唐代〕\n零落栖迟一杯酒，主人奉觞客长寿。主父西游困不归，家人折断门前柳。'); assert.equal(a.title, '致酒行'); assert.equal(a.author, '李贺'); assert.equal(a.dynasty, '唐'); assert.equal(a.text.split('\n').length, 2);
  const b = parsePasted('《晚晴》唐·李商隐\n\n深居俯夹城，春去夏犹清。\n天意怜幽草，人间重晚晴。'); assert.equal(b.title, '晚晴'); assert.equal(b.author, '李商隐'); assert.match(b.text, /^深居/);
  assert.equal(parsePasted('唐多令·惜别\n吴文英\n何处合成愁。离人心上秋。纵芭蕉、不雨也飕飕。').title, '唐多令·惜别');
  assert.equal(parsePasted('山居秋暝\n王维\n空山新雨后，天气晚来秋。\n明月松间照，清泉石上流。').author, '王维');
  assert.equal(parsePasted('宋 苏轼 《定风波》\n莫听穿林打叶声，何妨吟啸且徐行。').author, '苏轼');
  const c = parsePasted('海子\n面朝大海\n从明天起\n做一个幸福的人\n喂马、劈柴，周游世界'); assert.equal(c.author, '海子');
  const d = parsePasted('寻芳不觉醉流霞，倚树沉眠日已斜。\n客散酒醒深夜后，更持红烛赏残花。'); assert.equal(d.title, ''); assert.match(d.text, /^寻芳/);
});
test('自动标签：给出依据', () => { const t = autoTag({ title: '登鹳雀楼', author: '王之涣', text: '白日依山尽，黄河入海流。\n欲穷千里目，更上一层楼。' }); assert.deepEqual(t.forms, ['五言绝句']); assert.equal(t.dynasty, '唐'); assert.ok(t.why.forms); });
test('两层排序：第一层分好档，档里按第二层；收藏的只在自己那一档里提前', () => {
  assert.deepEqual(levelsOf('fame'), ['fame', 'era']); assert.deepEqual(levelsOf('fame', 'mood'), ['fame', 'mood']); assert.deepEqual(levelsOf('author', 'era'), ['author', 'fame']); assert.deepEqual(levelsOf('title', 'era'), ['title']);
  for (const k of ['fame', 'era', 'author', 'mood', 'vol']) assert.ok(!nextOf(k).includes(k)); assert.ok(!canFront(['seen']) && !canFront(['']) && canFront(['title']));
  const L = { authors: lib.authors, volumes: [], poems: lib.poems.map(p => ({ ...p, saved: 0, seenAt: 0 })) }, by = (lv, o) => [...L.poems].sort(sorter(L, lv, o)), ids = l => l.map(p => p.id).join();
  const plain = by(['fame', 'era']); let i = 0; for (const f of [3, 2, 1]) { let d = -1; for (; plain[i]?.fame === f; i++) { const x = DYNASTIES.indexOf(plain[i].dynasty); assert.ok(x >= d, plain[i].title); d = x; } } assert.equal(i, plain.length);
  const moods = by(['fame', 'mood']).filter(p => p.fame === 3).map(p => MOODS.indexOf(p.moods[0])); assert.ok(moods.every((m, j) => !j || m >= moods[j - 1]));
  const liked = [plain[700], plain[300], plain[1200], plain.at(-1)]; for (const p of liked) p.saved = 5; const front = by(['fame', 'era'], { front: true });
  assert.deepEqual(front.slice(0, 2).map(p => p.title), [liked[1].title, liked[0].title]); const n3 = plain.filter(p => p.fame === 3).length, n2 = plain.filter(p => p.fame === 2).length; assert.equal(front[n3], liked[2]); assert.equal(front[n3 + n2], liked[3]);
  assert.equal(ids(front.filter(p => !p.saved)), ids(plain.filter(p => !p.saved))); assert.equal(ids(by(['fame', 'era'])), ids(plain)); // 其余的次序不变；关掉就和原来一样
  const w = plaques(front, ['fame', 'era'], true); assert.deepEqual(w.slice(0, 2).map(x => [x.g, x.n]), [['家喻户晓', n3], ['我收藏的', 2]]); assert.equal(w.filter(x => x.id).length, front.length);
});
