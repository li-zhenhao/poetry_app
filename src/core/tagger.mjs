// 离线自动打标签：按句式判断体裁，按作者表判断朝代和流派，按词语判断题材与情绪。
import { pinyin } from 'pinyin-pro';
import { t2s, clauses, bodyLines, hanCount, splitTitle, norm, firstLine } from './text.mjs';
import { AUTHOR_MAP } from './authors.mjs';
import { normDynasty } from './taxonomy.mjs';
import { imagesOf } from './images.mjs';
import { moodsIn, themesIn } from './shinang.mjs';
import CIPAI from './data/cipai.json' with { type: 'json' };
import AUTHOR_DYN from './data/author-dynasty.json' with { type: 'json' };
import KNOWN from './data/known-themes.json' with { type: 'json' };
const cipaiSet = new Set(CIPAI);
const YUEFU = /^(将进酒|行路难|蜀道难|关山月|塞[上下]曲|出塞|入塞|前出塞|后出塞|从军行|燕歌行|短歌行|长歌行|凉州词|子夜|长干[行曲]|白头吟|梁甫吟|陌上桑|木兰|敕勒歌|玉阶怨|乌夜啼|采莲曲|江南曲|善哉行|饮马长城窟|陇西行|少年行|古从军行|苦寒行|步出夏门|大墙上|猛虎行|杂曲|丽人行|兵车行|战城南|有所思|上邪|孔雀东南飞|竹枝词)/;

const W = (s, w = 1) => s.split(' ').map(x => [x, w]);
const THEME_LEX = {
  '送别': { title: /送|别|饯|留别|赠别/, words: [...W('送君 送客 别离 离别 长亭 灞陵 折柳 南浦 分手 送行 远行 离筵 离亭 阳关 归去 故人 孤帆 惜别 别后 送别 临别 此别 送归 相送', 2), ...W('行人 离人 离愁 扁舟 挥手')], base: 0 },
  '边塞': { title: /塞|从军|边|征|凉州|戍|军/, words: [...W('楼兰 玉门 胡马 胡天 征人 戍 烽火 烽 塞 沙场 单于 匈奴 燕然 羌笛 阴山 将军 大漠 瀚海 轮台 辕门 都护 交河 受降城 汉月 射雕 铁衣 金甲 胡骑', 2), ...W('战 弓 剑 刀 旌旗 马蹄 秋蓬 关山 鼓鼙')] },
  '思乡羁旅': { title: /客|旅|宿|泊|乡|归/, words: [...W('故乡 思乡 乡愁 家书 他乡 故园 乡思 望乡 旅馆 旅舍 归程 天涯 客舍 孤馆 羁旅 乡心 异乡 归期 乡书 乡国 故国 乡关', 2), ...W('客心 归雁 归 客 孤舟 漂泊 飘零 行人')] },
  '山水': { title: /山|江|湖|溪|瀑布|泛|游|登|望|洞庭|潭/, words: [...W('青山 山色 烟波 飞瀑 清泉 江流 松风 白云 沙鸥 碧水 湖光 江天 空山 翠微 晴川 云山 晓山 山峰', 1.4), ...W('山 江 云 溪 峰 舟 水 松')] },
  '田园隐逸': { title: /田|隐|村|园|山居|渔|归田|山家|闲居/, words: [...W('田园 桑麻 柴门 荆扉 农夫 田家 东篱 耕 锄 渔樵 隐 归卧 南山 茅屋 鸡犬 稻 采菊 牧童 村 柴扉 幽居 投闲 闲处 吾庐 林泉', 2), ...W('酒 竹 篱 闲')] },
  '咏物': { title: /咏|梅|柳|菊|兰|竹|蝉|雁|马|花|月|雪|琴|笛|荷|莲|桂|松|石灰|杨花/, words: W('梅花 杨花 落花 暗香 疏影 丹橘 寒蝉 琴 笛 芦管 桂') },
  '咏史怀古': { title: /怀古|咏史|行宫|故宫|台|陵|庙|祠|赤壁|金陵|乌江|隋宫|马嵬|蜀相/, words: [...W('六朝 秦宫 汉家 吴王 隋 玄宗 诸葛 孔明 曹操 周郎 项羽 孙权 刘备 仲谋 王谢 兴亡 兴衰 古来 英雄 前朝 陵阙 霸业 宫阙 古行宫 严陵', 2), ...W('千古 当年 旧时 古')] },
  '人生感悟': { title: /感|咏怀|自咏|偶|悟|遣怀|饮酒/, words: [...W('人生 百年 平生 浮生 万事 此心 世事 世路 荣辱 宠辱 富贵 功名 心安 逆旅 转头 一梦 老去 白头 何须 须臾 飘尘 飙尘 盛年 岁月 少年', 1.7), ...W('空 梦 老 醉')] },
  '感时怀旧': { title: /忆|怀|旧|重过|再过|暮春|秋兴|春残|有感/, words: [...W('当年 旧时 十年 往事 昔年 旧游 重来 故人 如梦 不见 前度 流年 时光 流水 物是人非 旧 忆 白发 鬓 老去 追忆', 1.4), ...W('落花 残 暮 夕阳')] },
  '家国忧思': { title: /感时|春望|书愤|示儿|哀|国|北征|登.*亭/, words: [...W('神州 中原 国破 山河 社稷 北伐 王师 胡尘 沦陷 忠 报国 乾坤 长安父老 遗民 干戈 战争 兵 海内 戎 丧乱 烽火 朝廷 恢复 平戎 天下', 1.8)] },
  '言志抒怀': { title: /言志|述怀|咏怀|感遇|书怀|入都|致酒|奉赠/, words: [...W('壮志 凌云 封侯 功名 丈夫 志 鸿鹄 报国 致君 尧舜 长风破浪 济 拏云 少年心事 不平 吴钩 青云 平生 骐骥 要路 怀才 本心 知音 儒冠', 1.8)] },
  '爱情相思': { title: /无题|相思|寄内|寄远|有所思|长相思/, words: [...W('相思 锦书 鸳鸯 双飞 佳人 罗裳 郎 妾 心有灵犀 红豆 同心 比翼 连理 青梅 竹马 幽会 眉头 情人 多情 薄情 伊人 君心 思量 所念 念人', 2), ...W('情 泪 梦 红')] },
  '闺怨': { title: /闺|宫词|怨|春思|秋思|行宫/, words: [...W('闺 良人 夫婿 妾 玉阶 罗帷 珠帘 翠帏 空房 捣衣 朱户 绣帘 春睡 宫女 长门 昭阳 梳头 云鬟 望夫 罗幕 残妆', 2)] },
  '友情': { title: /寄|赠|酬|答|和|怀.*[白甫]|访|过故人|逢/, words: [...W('故人 知己 友 相逢 相忆 同心 对床 知音 平生亲 旧情 忆君 思君 寄君 师友 良友 平安 吾兄 兄生', 1.8)] },
  '悼亡': { title: /悼|哭|遣悲怀|离思|挽|祭/, words: [...W('孤坟 亡 黄泉 同穴 死别 生死 营奠 坟 哭 九泉 遗', 1.7)] },
  '宴饮': { title: /宴|酒|饮|醉|会/, words: [...W('宴 樽 尊 金樽 美酒 饮 杯 醉 笙歌 琼筵 举杯 主人 筝 壶 斟 觞', 1.2)] },
  '讽喻': { title: /卖炭|石壕|兵车|丽人|轻肥|买花|悯农|古风|织妇/, words: [...W('赋税 催租 征税 官吏 苛 豺狼 朱门 权贵 县官 五侯 贵人 宦官 鸡狗 斗鸡 苦辛 谁知 可怜 不知 傅粉 隔江 商女', 1.3)] },
  '节令': { title: /元夕|元日|除夜|除夕|清明|寒食|七夕|中秋|重阳|九日|端午|立春|人日|上元|新年|元宵|春|秋|冬至/, words: [...W('重阳 茱萸 中秋 清明 寒食 元宵 七夕 乞巧 屠苏 除夕 端午 新正 上元 冬至', 2.4)] }
};
const MOOD_LEX = {
  '豪迈': W('长风 万里 千里 英雄 气吞 剑 丈夫 大江 天下 封侯 豪 一笑 高歌 沧海 吴钩 百尺 乾坤 斗酒 黄河 风云 壮', 1.2),
  '激越': W('雄鸡 怒 壮志 誓 拏云 冲天 长啸 奋 何不 呼 烈 直 破 必 定将 热血 平戎 整顿', 1.3),
  '悲愤': W('恨 不平 权贵 泪 傅粉 仰天 怒 神州 无人会 儒冠 误 何用 安用 战争 沉陆 小人 奸 吞声 愤 弃', 1.2),
  '沉郁': W('老病 多病 白头 涕泪 艰难 潦倒 国破 干戈 苦 丧乱 悲 圣朝 万方 残生 贫 忧 愁 辛', 1.1),
  '苍凉': W('西风 残照 夕阳 荒城 落日 白骨 黄沙 塞 霜 千古 古道 秋 寒 萧瑟 苍茫 暮 烟尘 汉家 关 落木 芦管 旧时', 1),
  '孤寂': W('孤 独 寂寞 无人 空 寥落 孤馆 孤灯 只影 夜 残灯 寒 冷 一身 无眠 不眠', 1.1),
  '怅惘': W('惘然 不见 无计 何处 难 恨 残 梦 落花 断肠 归期 回首 惆怅 闲愁 当时 依旧 空', 1),
  '缠绵': W('相思 双飞 情 泪 罗 妾 郎 眉 红 鸳鸯 锦书 柔 帘 香 春 玉 燕燕 佳人', 1),
  '惜时': W('流年 时光 春归 老 岁月 少年 白发 光阴 春残 苦短 秉烛 一世 奄忽 忽 逝 惜 及时 催人', 1.3),
  '如梦': W('梦 空 浮生 弹指 转头 一梦 浮云 幻 醒 往事 皆空 云烟', 1.3),
  '旷达': W('何妨 任 悠然 平生 一笑 万事 此心 何须 莫 自在 不须 亦 逍遥 心安 无穷 扁舟 逆旅', 1.1),
  '闲适': W('闲 醉 竹 睡 晚凉 小窗 茶 棋 园 菊 幽 悠 渔 鸥 随意 缓 管山', 1.1),
  '清远': W('月 清 云 松 泉 空山 秋水 钟 澄 江天 明月 烟 溪 琴 白云 碧 素 露 寒光', 1),
  '温厚': W('故人 相逢 灯火 春风 笑 家 相忆 兄弟 慈母 寸草 远 惜 君 人间 温 共', .9),
  '谐趣': W('儿童 偷 误入 笑 莫 管 戏 痴 宜 千万 借问 眉眼 稚子', 1.1)
};
const MOOD_FROM_THEME = { '送别': ['温厚', '怅惘'], '边塞': ['苍凉', '豪迈'], '思乡羁旅': ['孤寂', '苍凉'], '山水': ['清远'], '田园隐逸': ['闲适'], '咏史怀古': ['苍凉'], '人生感悟': ['旷达', '如梦'], '感时怀旧': ['怅惘', '惜时'], '家国忧思': ['沉郁', '悲愤'], '言志抒怀': ['激越', '豪迈'], '爱情相思': ['缠绵'], '闺怨': ['缠绵', '怅惘'], '悼亡': ['孤寂'], '宴饮': ['豪迈'], '讽喻': ['悲愤'] };
const MOOD_FROM_AUTHOR = { '杜甫': '沉郁', '辛弃疾': '豪迈', '苏轼': '旷达', '李白': '豪迈', '李商隐': '怅惘', '王维': '清远', '柳永': '缠绵', '李清照': '缠绵', '白居易': '闲适', '陆游': '悲愤', '李益': '苍凉', '姜夔': '清远', '纳兰性德': '缠绵', '李煜': '如梦', '海子': '孤寂', '陶渊明': '闲适', '孟浩然': '清远', '岑参': '豪迈', '高适': '苍凉', '晏殊': '惜时', '秦观': '缠绵' };

// 两个字的词，在五言、七言句里只认落在音步上的，免得把“前心安可忘”认成“心安”
const BEAT = { 4: [0, 2], 5: [0, 2, 3], 7: [0, 2, 4, 5] };
const count = (s, w) => { let n = 0; for (const c of s.split('，')) { let i = -1; while ((i = c.indexOf(w, i + 1)) >= 0) if (w.length !== 2 || !BEAT[c.length] || BEAT[c.length].includes(i)) n++; } return Math.min(n, 2); };
const score = (body, words) => words.reduce((a, [w, k]) => a + count(body, w) * k * (w.length > 1 ? 1.5 : .6), 0);

// 偶数句末字的声调：近体诗押平声韵
function rhymeIsPing(cl) {
  const ends = cl.filter((_, i) => i % 2 === 1).map(c => c[c.length - 1]);
  const tones = ends.map(c => Number((pinyin(c, { toneType: 'num', type: 'array' })[0] || '').slice(-1)));
  return tones.filter(t => t === 1 || t === 2).length >= ends.length * .6;
}

export function detectForm({ title = '', text = '', dynasty = '' }) {
  const body = bodyLines(text); if (!body.length) return { forms: [], why: '' };
  const raw = body.join('');
  const latin = (raw.match(/[a-z]/gi) || []).length;
  if (latin > raw.length * .5) return { forms: ['外国诗'], why: '以拉丁字母写成' };
  const cl = clauses(text), n = cl.length, lens = cl.map(c => [...c].length);
  const eq = lens.every(l => l === lens[0]), L = lens[0];
  const [head, sub] = splitTitle(t2s(title).replace(/[（(].*$/, ''));
  const plain = head.replace(/(其[一二三四五六七八九十]+|[一二三四五六七八九十]+首)$/, ''), bare = cipaiSet.has(plain) ? plain : plain.replace(/词$/, ''); // “金缕曲词二首”
  const modernish = (raw.match(/[的了着吗呢吧们这那]/g) || []).length;
  if (/近现代|当代/.test(dynasty) || !dynasty) if (!eq && modernish >= Math.max(3, n * .25)) return { forms: ['现代诗'], why: '白话句式，句长不拘' };
  if (cipaiSet.has(bare) && (sub || !eq || !/^[57]$/.test(L) || /宋|元|明|清|金|五代/.test(dynasty)) && !(YUEFU.test(bare) && eq)) {
    const c = Math.round(hanCount(text) / Math.max(1, (text.match(/【/g) || []).length)), kind = c <= 58 ? '小令' : c <= 90 ? '中调' : '长调';
    return { forms: ['词', kind], cipai: bare, why: `词牌《${bare}》，${c} 字，属${kind}` };
  }
  if (/赋$|赋（|赋序/.test(title)) return { forms: ['赋'], why: '题目为赋' };
  const pre = /先秦|两汉|魏晋|南北朝/.test(dynasty);
  const yf = YUEFU.test(t2s(title)) ? ['乐府'] : [];
  if (eq && (L === 5 || L === 7)) {
    const w = L === 5 ? '五言' : '七言', ping = rhymeIsPing(cl);
    if (/【/.test(text)) { const secs = text.split(/【[^】]*】/).map(s => clauses(s).length).filter(Boolean);
      if (secs.every(x => x === 4)) return { forms: [w + '绝句', ...yf], why: `组诗，每首四句，每句${L}字` };
      if (!pre && ping && secs.every(x => x === 8) && !yf.length) return { forms: [w + '律诗'], why: `组诗，每首八句，每句${L}字` };
      return { forms: [w + '古诗', ...yf], why: `组诗，每句${L}字` }; }
    if (n === 4) return { forms: pre ? [w + '古诗', ...yf] : [w + '绝句', ...yf], why: `四句，每句${L}字` };
    if (n === 8 && !pre && ping) return { forms: [w + '律诗'], why: `八句，每句${L}字，押平声韵` };
    if (!pre && ping && n > 8 && n % 2 === 0 && /韵/.test(title)) return { forms: ['排律'], why: `${n} 句，题中标明韵数` };
    return { forms: [w + '古诗', ...yf], why: `${n} 句，每句${L}字${ping ? '' : '，不押平声韵'}` };
  }
  if (eq && L === 4) return { forms: ['四言诗', ...yf], why: '每句四字' };
  if (/元/.test(dynasty) && !eq) return { forms: ['散曲'], why: '元代长短句' };
  if (/兮/.test(raw)) return { forms: ['楚辞'], why: '句中多用“兮”' };
  const seven = lens.filter(l => l === 7).length / n, five = lens.filter(l => l === 5).length / n;
  if (seven > .55) return { forms: ['七言古诗', ...yf], why: '以七言为主，间有长短句' };
  if (five > .55) return { forms: ['五言古诗', ...yf], why: '以五言为主，间有长短句' };
  if (/近现代|当代/.test(dynasty)) return { forms: ['现代诗'], why: '句长不拘' };
  return { forms: ['杂言古诗', ...yf], why: '句子长短不一' };
}

export function autoTag(poem, { useKnown = true } = {}) {
  const author = t2s((poem.author || '').trim()), info = AUTHOR_MAP.get(author);
  const why = {};
  let dynasty = normDynasty(poem.dynasty) || info?.dynasty || normDynasty(AUTHOR_DYN[author]) || '';
  if (dynasty && !normDynasty(poem.dynasty)) why.dynasty = `作者${author}为${dynasty}代人`.replace('代代', '代').replace('近现代代', '近现代');
  const form = detectForm({ ...poem, dynasty });
  if (form.why) why.forms = form.why;
  const title = t2s(poem.title || ''), body = clauses(t2s(poem.text || '')).join('，') , all = title + '，' + body;
  const size = Math.max(1, Math.sqrt(hanCount(poem.text) / 40));
  const ranked = Object.entries(THEME_LEX).map(([k, { title: re, words }]) => [k, (re.test(title) ? 2.6 : 0) + score(body, words) / size]).sort((a, b) => b[1] - a[1]);
  const known = useKnown ? KNOWN[norm(firstLine(poem.text)).slice(0, 7)] : null;
  let themes = known ? known.slice(0, 3) : ranked.filter(([, s], i) => s >= 2.4 && s >= ranked[0][1] * (i ? .55 : 0)).slice(0, 3).map(x => x[0]);
  if (!themes.length && ranked[0][1] > 1) themes = [ranked[0][0]];
  const mr = Object.fromEntries(Object.entries(MOOD_LEX).map(([k, w]) => [k, score(all, w) / size]));
  themes.forEach((t, i) => (MOOD_FROM_THEME[t] || []).forEach((m, j) => { mr[m] += 2 - i * .5 - j * .6; }));
  if (MOOD_FROM_AUTHOR[author]) mr[MOOD_FROM_AUTHOR[author]] += 1.4;
  const moods = body ? Object.entries(mr).sort((a, b) => b[1] - a[1]).filter(([, s], i) => s > 1.2 && i < 2).map(x => x[0]) : [];
  if (themes.length) why.themes = known ? '见于《唐诗三百首》等选本的通行分类' : themes.map(t => `${t}：${THEME_LEX[t].title.test(title) ? '题目' : '词语'}`).join('，');
  let schools = [...(info?.schools || [])];
  if (form.forms.includes('词')) {
    const soft = themes.some(t => ['爱情相思', '闺怨', '悼亡'].includes(t));
    schools = schools.filter(s => /派|体/.test(s) && !/诗派|山水|边塞|元白|温李/.test(s));
    if (soft && schools.includes('豪放派')) schools = ['婉约派'];
  } else schools = schools.filter(s => !['豪放派', '婉约派', '花间派', '格律派'].includes(s));
  if (schools.length) why.schools = `依作者${author}的通行归类`;
  // 词表沿用诗囊的分类，这里换成诗库的；“思乡羁旅”“咏史怀古”再按字面分开
  const fine = t => t === '思乡羁旅' ? (/乡|故园|归期|家书/.test(all) ? ['思乡'] : ['羁旅']) : t === '咏史怀古' ? (/怀古|故宫|台|陵|庙|墓|城/.test(title) ? ['怀古'] : ['咏史']) : t === '闺怨' ? (/宫/.test(all) ? ['宫怨'] : ['闺情']) : t === '田园隐逸' ? (/隐|归去|林泉|幽居/.test(all) ? ['隐逸'] : ['田园']) : themesIn([t]);
  const forms = form.forms.map(f => f === '楚辞' ? '楚辞体' : f);
  return { dynasty, forms, cipai: form.cipai || '', themes: [...new Set(themes.flatMap(fine))], moods: moodsIn(moods), schools, times: timesOf(title, body), images: body ? imagesOf(all) : [], why, bio: info?.bio || '' };
}
const TIME = [['元日', /元日|元旦|新正|正旦/], ['上元', /元夕|上元|元宵/], ['寒食清明', /清明|寒食/], ['上巳', /上巳|三月三/], ['端午', /端午|端阳|重五/], ['七夕', /七夕|乞巧/], ['中秋', /中秋/], ['重阳', /重阳|重九|九日|茱萸/], ['冬至', /冬至/], ['除夕', /除夜|除夕|守岁/], ['春', /春|桃花|杨花|柳絮|东风/], ['夏', /夏|蝉|荷|暑|梅子黄/], ['秋', /秋|雁|菊|落木|霜叶/], ['冬', /冬|雪|岁暮|寒梅|腊/], ['夜晚', /夜|月|烛|灯|星河/], ['黄昏', /夕阳|斜阳|落日|黄昏|日暮|薄暮/], ['清晨', /晓|晨|平明|朝日/]];
const timesOf = (title, body) => { const hit = TIME.filter(([, re]) => re.test(title)).map(x => x[0]), more = TIME.filter(([, re]) => (body.match(new RegExp(re, 'g')) || []).length > 1).map(x => x[0]); return [...new Set([...hit, ...more])].slice(0, 3); };
// 贴来的文字里自己写明了标签的（【题材】送别、边塞），照写的收，不再猜
const GIVEN = { 题材: 'themes', 情绪: 'moods', 情感: 'moods', 风格: 'styles', 时令: 'times', 分卷: 'vol', 体裁: 'forms', 标签: 'tags' };
export function pullTags(raw) {
  const tags = {}, rest = String(raw).replace(/^[ \t#*]*【?(题材|情绪|情感|风格|时令|分卷|体裁|标签)】?[ \t]*[：:]?[ \t]*\n?[ \t]*([^\n【]{1,60})(?:\n|$)/gm, (m, k, v) => {
    if (!/【|：|:/.test(m)) return m; const vs = v.split(/[、，,；;\s·/]+/).map(x => x.replace(/^[“"]|[”"。]$/g, '').trim()).filter(Boolean), key = GIVEN[k]; if (!vs.length || vs.some(x => x.length > 8)) return m;
    tags[key] = key === 'vol' ? vs[0] : key === 'themes' ? themesIn(vs) : key === 'moods' ? moodsIn(vs) : vs; return ''; });
  return { rest, tags };
}
