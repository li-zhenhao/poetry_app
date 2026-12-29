// 生成 data/base.json：原文（data/text）＋标签（data/tags）＋作者（data/authors-*.txt）＋精讲（data/notes/*.txt）
import fs from 'node:fs';
import { pinyin } from 'pinyin-pro';
import { fixText } from './norm.mjs';
import { imagesOf } from '../src/core/images.mjs';
import { CODE, DYNASTIES, TIMES } from '../src/core/taxonomy.mjs';
import { detectForm } from '../src/core/tagger.mjs';
import CIPAI_LIST from '../src/core/data/cipai.json' with { type: 'json' };
import { AUTHOR_MAP } from '../src/core/authors.mjs';
const rd = f => fs.readFileSync(f, 'utf8'), rows = f => rd(f).split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
const warn = (...a) => console.log('!', ...a);

// —— 作者 ——
const authors = {};
for (const f of ['data/authors-1.txt', 'data/authors-2.txt']) for (const l of rows(f)) {
  const p = l.split('|'), name = p[0].replace(/（.*$/, ''), old = AUTHOR_MAP.get(name) || {}, [dynasty, period = ''] = p[1].split('/');
  const long = p.length > 2;
  authors[name] = { dynasty: period === '近代' ? '近代' : dynasty, period: period === '近代' ? '' : period, years: (long && p[2]) || old.years || '', zi: (long && p[3]) || old.zi || '', bio: (long && p.at(-1)) || old.bio || '', schools: long && p.at(-2) && p.length > 5 && p.at(-2) !== p[3] ? p.at(-2).split('、') : old.schools || [] };
}
for (const f of fs.readdirSync('data').filter(f => /^bios.*\.txt$/.test(f))) for (const b of rd('data/' + f).split(/^@/m).slice(1)) { const [h, ...t] = b.trim().split('\n'); if (!authors[h.trim()]) { warn('作者长介绍对不上', h); continue; } authors[h.trim()].bio = t.join('\n').trim(); }
const SCHOOL = { 初唐四杰: '初唐四杰', 边塞诗派: '边塞诗派', 山水田园诗派: '山水田园诗派', 浪漫主义: '', 现实主义: '', 晚唐温李: '温李', 小李杜: '小李杜' };
const CI_SCHOOL = new Set(['豪放派', '婉约派', '花间派', '格律派', '南唐词', '阳羡词派', '浙西词派', '常州词派', '云间派', '苏门四学士']);
const EXTRA_SCHOOL = { 李煜: ['南唐词'], 冯延巳: ['南唐词'], 温庭筠: ['花间派', '温李'], 韦庄: ['花间派'], 李商隐: ['温李', '小李杜'], 杜牧: ['小李杜'], 王维: ['山水田园诗派'], 孟浩然: ['山水田园诗派'], 李贺: ['韩孟诗派', '长吉体'], 贾岛: ['韩孟诗派'], 韩愈: ['韩孟诗派'], 孟郊: ['韩孟诗派'], 元稹: ['元白诗派', '新乐府'], 白居易: ['元白诗派', '新乐府'], 张籍: ['张王乐府'], 陆游: ['中兴四大诗人'], 杨万里: ['中兴四大诗人', '诚斋体'], 范成大: ['中兴四大诗人'], 欧阳修: ['宋诗革新', '婉约派'], 王安石: ['宋诗革新'], 黄庭坚: ['江西诗派', '苏门四学士'], 秦观: ['婉约派', '苏门四学士'], 刘克庄: ['江湖诗派', '豪放派'], 高启: ['吴中四杰'], 袁枚: ['性灵派', '乾隆三大家'], 赵翼: ['性灵派', '乾隆三大家'], 关汉卿: ['元曲四大家'], 马致远: ['元曲四大家'], 吴伟业: ['梅村体'], 陶渊明: ['山水田园诗派'], 谢灵运: ['元嘉体', '山水田园诗派'], 谢朓: ['永明体'], 何逊: ['永明体'], 岑参: ['边塞诗派'], 高适: ['边塞诗派'], 王昌龄: ['边塞诗派'], 王之涣: ['边塞诗派'], 李颀: ['边塞诗派'], 辛弃疾: ['豪放派'], 苏轼: ['豪放派', '宋诗革新'], 陈亮: ['豪放派'], 姜夔: ['格律派'], 吴文英: ['格律派'], 张炎: ['格律派'], 周邦彦: ['格律派', '婉约派'], 柳永: ['婉约派'], 晏殊: ['婉约派'], 晏几道: ['婉约派'], 李清照: ['婉约派'], 贺铸: ['婉约派'], 庾信: ['徐庾体'], 屈原: ['楚辞'], 陆机: ['太康诗风'], 阮籍: ['正始之音'], 嵇康: ['正始之音'], 秋瑾: ['南社'], 黄景仁: [], 龚自珍: [], 唐寅: ['吴中四才子'], 文徵明: ['吴中四才子'], 徐祯卿: ['吴中四才子', '前七子'], 陈子昂: ['初唐诗风革新'], 张孝祥: ['豪放派'], 蒋捷: ['宋末四大家'], 王沂孙: ['格律派', '宋末四大家'], 周密: ['格律派', '宋末四大家'] };
for (const [n, s] of Object.entries(EXTRA_SCHOOL)) if (authors[n]) authors[n].schools = s;
for (const a of Object.values(authors)) a.schools = [...new Set(a.schools.map(s => SCHOOL[s] ?? s).filter(Boolean))];
const schoolsFor = (name, isCi, dyn) => { const s = authors[name]?.schools || []; return s.filter(x => isCi ? CI_SCHOOL.has(x) || x === '宋末四大家' : !CI_SCHOOL.has(x) || x === '苏门四学士' && dyn === '宋'); };

// —— 原文 ——
const poems = new Map();
for (const d of JSON.parse(rd('data/text/db.json'))) poems.set(d.id, { id: d.id, author: d.a, era: d.era, raw: d.title, lines: d.lines, src: d.src, frm: d.frm });
let cur = null;
for (const l of rows('data/text/fix.txt')) {
  if (l[0] === '@') { const [id, rest = ''] = [Number(l.slice(1).split(' ')[0]), l.slice(1).split(' ').slice(1).join(' ')]; const old = poems.get(id) || { id, src: [] };
    cur = { ...old, lines: [], fixed: true }; if (rest) { const [a, e, t, tag] = rest.split('|'); Object.assign(cur, { author: a, era: e, raw: t, title: t, tag }); } poems.set(id, cur); } else cur.lines.push(l);
}
for (const p of poems.values()) p.lines = p.lines.reduce((o, l) => (/^[，。；、]/.test(l) && o.length ? o[o.length - 1] += l : o.push(l), o), []);
for (const l of rows('data/text/sub.txt')) { const m = /^(\d+) (.+?)→(.*)$/.exec(l); const p = m && poems.get(Number(m[1])); if (!p) continue; const n = p.lines.map(x => x.replaceAll(m[2], m[3])); if (n.join() === p.lines.join()) warn('替换没有对上', l); p.lines = n; }

// 有些行末漏了标点（多是《九歌》）；“曰”字断在行末的，和下一行接起来
for (const p of poems.values()) p.lines = p.lines.reduce((o, l) => (/曰$/.test(o.at(-1) || '') ? o[o.length - 1] += '：' + l : o.push(l), o), []).map(l => /[\u3400-\u9fff]$/.test(l) && !/曰$/.test(l) ? l + '。' : l);

// —— 标签 ——
for (const f of fs.readdirSync('data/tags').sort()) for (const l of rows('data/tags/' + f)) {
  const p = l.split(' '), id = Number(p[0]), q = poems.get(id); if (!q) { warn('标签对不上', l); continue; }
  if (p[1] === 'x') { if (!q.tag) poems.delete(id); continue; }
  if (f === 'shijing.txt') { q.tag = p.slice(2, 7).join(' '); q.title = p[1]; continue; }
  for (const x of p.slice(6)) if (x[0] === '=') { if (!q.title) q.title = x.slice(1); } else if (x[0] === '@') q.author = x.slice(1);
  if (!q.tag) q.tag = p.slice(1, 6).join(' ');
}

const CIPAI = new Set(CIPAI_LIST), TITLE = {}, PRE = {}, FORMS = {};
for (const l of rows('data/text/title.txt')) { const i = l.indexOf(' '), [t, pre] = l.slice(i + 1).split('|'); TITLE[l.slice(0, i)] = t; if (pre) PRE[l.slice(0, i)] = pre; }
for (const l of rows('data/text/forms.txt')) { const [k, ids] = l.split('：'); for (const i of ids.split(' ')) FORMS[i] = k.split('、'); }
const ERA = { 汉: '两汉', 近现代: '近代' };
const GONG = /^(【[^】]*】|(双调|越调|中吕|南吕|仙吕|正宫|正官|黄钟|商调|大石调|小石调|般涉调|越角|高平)[・·\s]*)/;
const ZITI = /^(杂曲歌辞|相和歌辞|鼓吹曲辞|横吹曲辞|清商曲辞|琴曲歌辞|舞曲歌辞|杂歌谣辞|新乐府辞|郊庙歌辞|近代曲辞|乐府杂曲)$/;
const N = '[一二三四五六七八九十○百]+';
function cleanTitle(raw) {
  let t = raw.replace(/\s*\/\s.*$/, '').replace(/[。，]$/, '').trim();
  if (raw.includes('/') || /^([^·]{2,})·\1/.test(t)) t = t.replace(/·/g, ' ');
  let s = t.split(/\s+/).filter(Boolean).filter(x => x !== '/');
  if (ZITI.test(s[0]) && s.length > 1) { s.shift(); if (new RegExp(`^其${N}$`).test(s[0]) && s[1]) s = [...s.slice(1), s[0]]; if (/^鼓吹曲辞$/.test(s[0])) s.shift(); }
  if (raw.includes('/') && s.length > 1 || s.length > 1 && s[1].startsWith(s[0].slice(0, 2)) && !new RegExp(`^其${N}$`).test(s[1])) s = s.length > 2 || /其/.test(s[1]) ? s.slice(1) : [s[0]];
  if (s.length > 1 && s[1].startsWith(s[0].replace(new RegExp(`·?(其${N}|${N}首)$`), ''))) s = s.length > 2 || /其/.test(s[1]) ? s.slice(1) : [s[0]];
  if (new RegExp(`^其${N}$`).test(s[0]) && s[1]) s = [...s.slice(1), s[0]];
  return s.join('·').replace(/，?并(序|引|叙)(?=·|$)/, '').replace(GONG, '').replace(/、$/, '');
}
const py1 = s => pinyin(s.replace(/[^\u4e00-\u9fff]/g, ''), { toneType: 'none', type: 'array' }).join(' ');
// 节日自带季节：标了上元、清明，筛“春”也能找到
const FEST = { 春: ['元日', '人日', '上元', '寒食清明', '上巳'], 夏: ['端午'], 秋: ['七夕', '中秋', '重阳'], 冬: ['冬至', '除夕'] };
const season = t => { const has = new Set(t); for (const [s, l] of Object.entries(FEST)) if (l.some(x => has.has(x))) has.add(s); return TIMES.filter(x => has.has(x)); };
const BOOK = { 唐诗三百首: '唐诗三百首', 宋词三百首: '宋词三百首', 千家诗: '千家诗', 花间集: '花间集', 诗经: '诗经', 楚辞: '楚辞' };
const out = [], cnt = { forms: {}, dyn: {} };
for (const p of [...poems.values()].sort((a, b) => a.id - b.id)) {
  if (!p.tag) { warn('没有标签', p.id, p.author, p.raw); continue; }
  let author = p.author.replace(/（.*$/, ''); if (/^(两汉乐府|佚名|无名|南朝民歌|北朝民歌|敦煌曲子)$/.test(author)) author = '无名氏'; if (author === '车?') author = '傅玄'; if (author === '耿𣲗') author = '耿湋'; if (author === '释志南' || author === '僧志南') author = '志南'; if (author === '曹叡') author = '曹睿';
  const A = authors[author]; if (!A) { warn('没有作者资料', author, p.id); continue; }
  const dynasty = A.dynasty || ERA[p.era] || p.era; if (!DYNASTIES.includes(dynasty)) warn('朝代', dynasty, p.id);
  const lines = p.lines.map(l => fixText(l).replace(/^[\s\u00a0]+|[\s\u00a0]+$/g, '').replace(/。。+/g, '。').replace(/？。/g, '？')).filter(Boolean);
  const text = lines.join('\n'), yuan = dynasty === '元' || dynasty === '明' && /朝天子/.test(p.title || p.raw);
  const [th, mo, st, ti, fm] = p.tag.split(' ');
  let base = p.title || cleanTitle(p.raw); base = fixText(base).replace(/\//g, '／');
  // 词牌：贺铸等“别名・本名”取本名，“江神子／江城子”取后者
  if (/・/.test(base) && !yuan) { const [a, b] = base.split('・'); base = b.replace(/^自度曲$/, a) + (base.includes('·') && !b.includes('·') ? '' : ''); }
  base = base.replace(/^([^·]+)／([^·]+)/, (m, a, b) => b);
  let form = detectForm({ title: base.replace(/^诗经·/, ''), text, dynasty: dynasty === '近代' ? '清' : dynasty });
  let forms = form.forms, cipai = form.cipai || '';
  if (p.id <= 305) { forms = ['诗经']; if (lines.join('').replace(/[^\u4e00-\u9fff]/g, '').length) { const js = text.split(/[^\u3400-\u9fff]+/).filter(Boolean); forms.push(js.filter(s => s.length === 4).length >= js.length * .65 ? '四言诗' : '杂言古诗'); } base = '诗经·' + base; }
  else if (p.id <= 331 || author === '屈原') forms = ['楚辞体'];
  if (forms[0] === '楚辞' && !/先秦|两汉/.test(dynasty)) forms = ['七言古诗'];
  if (FORMS[p.id]) forms = [...FORMS[p.id], ...forms.includes('乐府') && !FORMS[p.id].includes('词') ? ['乐府'] : []];
  forms = forms.map(f => ({ 楚辞: '楚辞体', 小令: '小令', 散曲: '散曲' })[f] || f);
  if (cipai && !yuan) { // 没有副题的词，用首句当副题，好认
    const sub = base.split('·').slice(1).filter(x => !new RegExp(`^其${N}$`).test(x) && !/^(三首|五首|六首|七首|其.*)$/.test(x)).join('·').replace(/^(大石|小石|商调|黄钟|高平|正宫|般涉|亦名夏州|自注.*)$/, '').replace(/^正宫/, '');
    const head = base.split('·')[0].replace(/词?[一二三四五六七八九十]+首$/, ''); base = head + '·' + (sub || lines[0].replace(/[（].*?）/g, '').split(/[，。？！、；：]/)[0]);
  }
  if (TITLE[p.id]) { base = TITLE[p.id]; const h = base.split('·')[0]; if (cipai && CIPAI.has(h)) cipai = h; }
  if (forms.includes('词') && !cipai) { const h = base.split('·')[0]; if (CIPAI.has(h)) cipai = h; else warn('词没有词牌', p.id, base); }
  const map = (k, s) => s === '-' ? [] : [...s].map(c => CODE[k][c === '爱' && k === 'moods' ? '慕' : c === '含' ? '蓄' : c] || (warn('代号', k, c, p.id), ''));
  const isCi = forms.includes('词'), sc = author === '无名氏' ? (dynasty === '两汉' ? [/古诗十九首/.test(base) ? '古诗十九首' : '汉乐府'] : dynasty === '南北朝' ? [/企喻|折杨柳|杨白花|敕勒|琅琊|捉搦|陇头|木兰|幽州|地驱|李波|慕容|隔谷/.test(base) ? '北朝民歌' : '南朝民歌'] : dynasty === '五代' ? ['敦煌曲子词'] : []) : schoolsFor(author, isCi, dynasty);
  const books = [...new Set([...(p.src || []).map(s => BOOK[s]).filter(Boolean), .../古诗十九首/.test(base) ? ['古诗十九首'] : [], ...p.frm === '纳兰词' ? ['纳兰词'] : []])];
  if (forms.some(f => /五言古诗|七言古诗|杂言古诗|四言诗/.test(f)) && (sc.includes('汉乐府') || /民歌/.test(sc.join())) && !forms.includes('乐府')) forms.push('乐府');
  const o = { id: 'b' + p.id, title: base, author, dynasty, period: author === '无名氏' ? (dynasty === '宋' ? '' : sc[0] === '北朝民歌' ? '北朝' : sc[0] === '南朝民歌' ? '南朝' : '') : A.period, forms: [...new Set(forms)], cipai, themes: map('themes', th), moods: map('moods', mo), styles: map('styles', st), times: season(map('times', ti)), schools: sc, images: imagesOf(text.replace(/（[^）]*）/g, '')), books, fame: Math.max(Number(fm) || 1, books.includes('唐诗三百首') ? 2 : 1), text, ...PRE[p.id] && { pre: PRE[p.id] }, py: py1(base).slice(0, 80) };
  for (const f of o.forms) cnt.forms[f] = (cnt.forms[f] || 0) + 1; cnt.dyn[dynasty] = (cnt.dyn[dynasty] || 0) + 1; out.push(o);
}

// 词的分片：上片多少字。行尾正好落在这里、全篇字数也对得上，才空一行
const PIAN = Object.fromEntries('水调歌头48/95 念奴娇49/100 酹江月49/100 满江红47/93 沁园春56/114 贺新郎57/116 金缕曲57/116 水龙吟52/102 庆宫春51/102 浣溪沙21/42 摊破浣溪沙24/48 山花子24/48 蝶恋花30/60 鹊踏枝30/60 菩萨蛮24/44 鹧鸪天28/55 采桑子22/44 丑奴儿22/44 玉楼春28/56 木兰花28/56 南乡子28/56 清平乐22/46 虞美人28/56 踏莎行29/58 点绛唇20/41 西江月25/50 卜算子22/44 浪淘沙27/54 浪淘沙令27/54 卖花声27/54 齐天乐51/102 高阳台49/100 生查子20/40 长相思18/36 瑞鹤仙52/102 定风波30/62 小重山令30/58 画堂春24/47 醉桃源24/47 秋波媚24/48 百字令49/100 醉落魄28/57 一丛花39/78 双双燕48/98 绮罗香52/104 凤凰台上忆吹箫47/95 解语花49/100 应天长50/98 忆旧游52/102 归朝欢52/104 鹤冲天43/84 画堂春24/47 忆帝京34/76 月下笛50/99 眉妩50/103 大江东去49/100 夜行船28/56 青衫湿24/48 昼夜乐52/98 法曲献仙音42/92 琵琶仙49/100 霓裳中序第一51/101 瑞鹧鸪28/56 惜分飞25/50 蓦山溪41/82 曲游春50/102 玉京秋47/95 瑶花慢50/102 过秦楼57/111 拜星月慢51/104 尉迟杯50/105 夜飞鹊慢50/106 薄幸53/108 帝台春48/97 湘春夜月51/102 安公子53/106 霜叶飞54/111 千秋岁引38/82 六么令46/94 思远人26/51 新荷叶47/94 思佳客28/55 于中好28/55 思佳客令28/55 琐寒窗49/99 谢池春33/66 望湘人55/107 征招47/95 湘月49/100 尾犯45/94 多丽70/139 青门饮53/106 小梅花57/114 梅花引57/114 汉宫春48/96 摸鱼儿57/116 木兰花慢50/101 江城子35/70 江神子35/70 青玉案33/67 渔家傲31/62 满庭芳48/95 鹊桥仙28/56 减字木兰花22/44 谒金门21/45 永遇乐52/104 八声甘州46/97 夜游宫29/57 眼儿媚24/48 一剪梅30/60 行香子32/66 人月圆24/48 更漏子23/46 诉衷情令23/44 诉衷情23/44 破阵子31/62 相见欢18/36 乌夜啼18/36 风入松38/76 阮郎归24/47 御街行39/78 洞仙歌34/83 好事近22/45 烛影摇红48/96 疏影54/110 唐多令30/60 祝英台近37/77 柳梢青24/49 忆秦娥21/46 望海潮53/107 苏幕遮31/62 少年游25/50 千秋岁35/71 小重山30/58 声声慢49/97 朝中措24/48 桂枝香49/101 扬州慢50/98 暗香49/97 醉花阴26/52 武陵春24/48 雨霖铃51/103 天仙子34/68 钗头凤30/60 南歌子26/52 喜迁莺51/103 渡江云51/100 天香51/96 石州慢51/102 汉宫春48/96 忆少年21/46 解连环53/106 霜天晓角21/43 解佩令33/66 醉花间19/41 一斛珠28/57 感皇恩34/67 淡黄柳29/65 六州歌头70/143 翠楼吟50/101 风流子56/110 长亭怨慢50/97 花犯49/102 三姝媚50/99 八归58/115 一萼红53/108 燕山亭48/99 玉蝴蝶50/99 南浦53/105 东风第一枝50/100 宴清都51/102 六丑72/140 醉太平19/38'.split(' ').map(x => { const [, n, a, b] = /^(\D+)(\d+)\/(\d+)$/.exec(x); return [n, [+a, +b]]; }));
const han = s => s.replace(/（[^）]*）/g, '').replace(/[^\u3400-\u9fff\u{20000}-\u{3ffff}]/gu, '').length;
function splitPian(o) {
  const L = PIAN[o.cipai], ls = o.text.split('\n'); if (ls.length < 2 || ls.includes('') || !o.forms.includes('词')) return 0; const ns = ls.map(han), h = ns.length / 2; if (h % 1 === 0 && h > 1 && ns.slice(0, h).join() === ns.slice(h).join() && !/三台|莺啼序|戚氏/.test(o.cipai)) return h; if (!L) return 0; const all = ns.reduce((a, b) => a + b, 0); if (Math.abs(all - L[1]) > 4) return 0;
  let s = 0, best = 0, gap = 99; ns.forEach((n, i) => { s += n; if (i < ns.length - 1 && Math.abs(s - L[0]) < gap) { gap = Math.abs(s - L[0]); best = i + 1; } });
  if (gap > (all === L[1] ? 0 : 1)) return 0; return best;
}
// 浣溪沙原来两句一行，把上下片的句子接在了一起，重排成 二句／一句，空行，二句／一句
for (const o of out) if (o.cipai === '浣溪沙') {
  const ls = o.text.split('\n'); if (ls.length !== 3 || ls.some(l => han(l) !== 14)) continue; const cl = ls.map(l => /^(.{7}[，。？！、；])(.+)$/.exec(l)); if (cl.some(x => !x)) continue;
  o.text = [ls[0], cl[1][1], cl[1][2] + cl[2][1], cl[2][2]].map(l => l.replace(/，$/, '。')).join('\n');
}
// 按词谱推不出来的，分片写在 data/text/split.txt 里：在那几个字前面空一行，字在行中间就从那里断开
const SPLIT = {}; for (const l of rows('data/text/split.txt')) { const [id, ...k] = l.split(/ (?=[^ ])/); SPLIT['b' + id] = k; }
for (const o of out) if (SPLIT[o.id]) {
  const ls = o.text.split('\n').filter(Boolean), t = [], left = [...SPLIT[o.id]];
  ls.forEach(l => { const seg = []; let rest = l; for (let k; (k = left.length ? rest.indexOf(left[0]) : -1) >= 0; left.shift()) { if (k) { seg.push(rest.slice(0, k)); rest = rest.slice(k); } seg.push(''); if (rest === l && !t.length) warn('分片在第一行', o.id); if (rest.indexOf(left[0], 1) >= 0 || left.length > 1 && rest.includes(left[1])) { left.shift(); break; } } t.push(...seg, rest); });
  if (left.length) warn('分片没有对上', o.id, left); o.text = t.join('\n');
}
// “*庾（yǔ）信 南朝诗人”：只注了词里的一个字，显示时整个词一起注音，注过的字用手写的读音。
const whole = (a, p) => {
  const m = /^([^ ]*?（[^）]*）[^ ]+) (.+)$/.exec(a); if (!m) return null; const w = m[1].replace(/（[^）]*）/g, ''); if (/[^\u3400-\u9fff]/.test(w) || !(p.text + p.title + p.author).includes(w)) return null;
  const py = pinyin(w, { type: 'array' }); let at = 0; for (const [, t, r] of m[1].matchAll(/([^（]+)（([^）]*)）/g)) { at += [...t].length; const rs = r.trim().split(/\s+/); rs.forEach((x, i) => { py[at - rs.length + i] = x; }); }
  if (process.argv.includes('-v')) console.log('整词', w, py.join(' ')); return [a, `${w}（${py.join(' ')}）`, m[2]];
};
let pian = 0; const nopian = {};
for (const o of out) { const k = splitPian(o); if (!k) { if (o.forms.includes('词') && !o.text.includes('\n\n') && o.text.length > 48) (nopian[o.cipai] ||= []).push(o.id); continue; } const ls = o.text.split('\n'); ls.splice(k, 0, ''); o.text = ls.join('\n'); pian++; }
if (process.argv.includes('-v')) console.log('分片', pian, '没分', JSON.stringify(nopian));
// —— 精讲 ——
const byId = new Map(out.map(o => [o.id, o])), stat = { bg: 0, tr: 0, an: 0, cm: 0, ap: 0 };
if (fs.existsSync('data/notes')) for (const f of fs.readdirSync('data/notes').sort()) for (const b of rd('data/notes/' + f).split(/^@/m).slice(1)) {
  const ls = b.split('\n').map(l => l.trim()).filter(Boolean), p = byId.get('b' + ls[0].split(' ')[0]); if (!p) { warn('精讲对不上', f, ls[0]); continue; }
  const bg = [], tr = [], an = [], cm = [], ap = [], cut = [];
  for (const l of ls.slice(1)) { if (l[0] === '-') tr.push(l.slice(1).trim()); else if (l[0] === '*') an.push(l.slice(1).trim()); else if (l === '|') cut.push(tr.length); else if (l[0] === '^') ap.push(l.slice(1).trim()); else if (l[0] === '~') cm.push(l.slice(1).trim()); else if (l[0] === '!') { const [a, c] = l.slice(1).replaceAll('/', '\n').split('→'); if (!p.text.includes(a)) warn('改字没有对上', p.id, l); p.text = p.text.replace(a, c); } else if (l[0] === '=') p.title = l.slice(1).trim(); else bg.push(l); }
  if (cut.length) { const nt = []; p.text.split('\n').filter(Boolean).forEach((l, i) => { if (cut.includes(i)) nt.push(''); nt.push(l); }); p.text = nt.join('\n'); }
  const body = p.text.split('\n').filter(Boolean), n = body.length; if (tr.length && tr.length !== n) warn(`句意 ${tr.length} 行，正文 ${n} 行`, p.id, p.title);
  const notes = p.notes ||= {}; const put = (k, t) => { if (t) { notes[k] = { text: t, source: 'claude' }; stat[k]++; } };
  put('bg', bg.join('\n')); if (tr.length === n) put('tr', body.map((l, i) => l + '｜' + tr[i]).join('\n'));
  for (const a of an) { const w = a.split(/[ （]/)[0], has = x => p.text.includes(x) || p.title.includes(x) || p.author.includes(x); if (!has(w) && !w.split('、').some(has)) warn('注释的词不在正文里', p.id, p.title, a.slice(0, 14)); }
  put('an', an.map(a => { const m = whole(a, p) || /^([^ （]+(?:（[^）]*）)?) ?(.+)$/.exec(a); return m[1] + '：' + m[2]; }).join('\n')); put('cm', cm.join('\n')); put('ap', ap.join('\n'));
}
// —— 引文 —— 都在原书电子本里核对过。> 史料，接在创作背景后面；~ 点评。编号大的文件盖过编号小的，00 是自动取的，只在没有别的点评时用。
const nest = q => { let d = 0; return q.replace(/[“‘”’]/g, c => '“‘'.includes(c) ? '“‘'[d++ % 2] : '”’'[--d % 2]); };
const refs = {};
for (const f of fs.readdirSync('data/refs').filter(f => /^\d/.test(f)).sort()) for (const b of rd('data/refs/' + f).split(/^@/m).slice(1)) {
  const [id, ...ls] = b.split('\n').map(l => l.trim()).filter(Boolean), r = refs[id] ||= {}, of = c => ls.filter(l => l[0] === c).map(l => nest(l.slice(1).trim()));
  if (!byId.has('b' + id)) { warn('引文对不上', f, id); continue; }
  if (of('>').length) r.bg = of('>'); if (of('~').length) { r.cm = of('~'); r.auto = f.startsWith('00'); }
}
for (const [id, r] of Object.entries(refs)) {
  const n = byId.get('b' + id).notes ||= {}, add = (k, t) => { if (!n[k]) stat[k]++; n[k] = { text: t, source: 'claude' }; };
  if (r.bg) add('bg', [n.bg?.text, ...r.bg].filter(Boolean).join('\n')); if (r.cm && !(r.auto && n.cm)) add('cm', r.cm.join('\n'));
}
for (const l of rd('data/refs/authors.txt').split('\n').filter(Boolean)) { const [a, k, q] = l.split('|'); if (!authors[a]) { warn('作者引文对不上', a); continue; } authors[a].bio = [authors[a].bio, nest(`“${q}”——${k}`)].filter(Boolean).join('\n'); }
for (const o of out) o.pi = o.text.split('\n').filter(Boolean).map(l => pinyin(l.replace(/[^\u3400-\u9fff\u{20000}-\u{3ffff}]/gu, ''), { toneType: 'none', type: 'array', v: true }).map(x => /^[a-z]/.test(x) ? x[0] : '').join('')).join(' ');
const used = new Set(out.map(o => o.author));
const A2 = Object.fromEntries(Object.entries(authors).filter(([n]) => used.has(n)).map(([n, a]) => [n, { ...a, source: 'claude', py: py1(n) }]));
fs.writeFileSync('data/base.json', JSON.stringify({ rev: Number(process.env.REV || 1), poems: out, authors: A2 }));
if (process.argv.includes('-v')) console.log(cnt);
console.log('诗', out.length, '作者', Object.keys(A2).length, '精讲', stat, (fs.statSync('data/base.json').size / 1e6).toFixed(1) + 'MB');
