// 和「诗囊」来往：把一首诗整理成能直接贴进诗囊“收诗”的文字，或把一批诗做成诗囊能导入的数据包；反过来也认得诗囊的数据包。
// 两边的标签体系不同，这里负责对照。
import { bodyLines } from './text.mjs';

const THEME = { 送别: '送别', 边塞: '边塞', 征役: '边塞', 羁旅: '思乡羁旅', 思乡: '思乡羁旅', 贬谪: '思乡羁旅', 山水: '山水', 即景: '山水', 登临: '山水', 风土: '山水', 田园: '田园隐逸', 隐逸: '田园隐逸', 闲居: '田园隐逸', 农事: '田园隐逸', 咏物: '咏物', 咏史: '咏史怀古', 怀古: '咏史怀古', 哲理: '人生感悟', 禅悦: '人生感悟', 感时: '感时怀旧', 忧国: '家国忧思', 战乱: '家国忧思', 言志: '言志抒怀', 不遇: '言志抒怀', 爱情: '爱情相思', 闺情: '闺怨', 宫怨: '闺怨', 美人: '爱情相思', 赠答: '友情', 怀人: '友情', 悼亡: '悼亡', 宴饮: '宴饮', 讽喻: '讽喻', 民生: '讽喻', 节日: '节令', 论艺: '论诗' };
const MOOD = { 豪情: '豪迈', 激愤: '悲愤', 恬淡: '闲适', 旷达: '旷达', 温情: '温厚', 爱慕: '缠绵', 思念: '缠绵', 孤寂: '孤寂', 惆怅: '怅惘', 哀伤: '沉郁', 悲凉: '苍凉', 忧思: '沉郁', 怨怼: '悲愤', 感悟: '旷达', 讥刺: '悲愤', 欢欣: '温厚', 敬慕: '温厚' };
const FORM = { 诗经: '四言诗', 楚辞体: '楚辞', 套数: '套曲', 戏曲: '散曲', 六言诗: '杂言古诗', 歌词: '现代诗' };
const uniq = a => [...new Set(a.filter(Boolean))];
const toForms = fs => uniq(fs.map(f => FORM[f] || f)).filter((f, _, a) => !(f === '四言诗' && a.includes('杂言古诗')));
const dyn = d => d === '近代' ? '近现代' : d || '未知';

// 诗囊的标签 → 诗库的标签
const BACK_T = { 思乡羁旅: ['羁旅'], 田园隐逸: ['田园'], 咏史怀古: ['咏史'], 人生感悟: ['哲理'], 感时怀旧: ['感时'], 家国忧思: ['忧国'], 言志抒怀: ['言志'], 爱情相思: ['爱情'], 闺怨: ['闺情'], 友情: ['赠答'], 节令: ['节日'], 论诗: ['论艺'] };
const BACK_M = { 豪迈: '豪情', 激越: '豪情', 悲愤: '激愤', 沉郁: '忧思', 苍凉: '悲凉', 怅惘: '惆怅', 缠绵: '爱慕', 惜时: '惆怅', 如梦: '感悟', 闲适: '恬淡', 清远: '恬淡', 温厚: '温情', 谐趣: '欢欣' };
const BACK_F = { 楚辞: '楚辞体', 套曲: '套数' };
export const themesIn = ts => uniq((ts || []).flatMap(t => BACK_T[t] || [t])), moodsIn = ms => uniq((ms || []).map(m => BACK_M[m] || m));
export function fromShinang(p) {
  const { vol, volWhy, fav, memo, stub, updatedAt, ...q } = p;
  return { ...q, author: q.author === '佚名' ? '无名氏' : q.author, dynasty: q.dynasty === '近现代' ? '近代' : q.dynasty, themes: themesIn(p.themes), moods: moodsIn(p.moods), forms: uniq((p.forms || []).map(f => BACK_F[f] || f)), tags: p.tags || [], notes: { ...(p.notes || {}) }, links: p.links || [], highlights: (p.highlights || []).map(h => ({ ...h, star: true })), myNote: p.myNote || '' };
}

// 诗囊的高亮不能重叠、都要有颜色：范围小的盖在上面，只加粗或只收藏的用藤黄
function flat(list) {
  const out = []; for (const h of [...list].filter(h => !h.lost).sort((a, b) => (a.end - a.start) - (b.end - b.start))) { if (out.some(x => x.start < h.end && x.end > h.start)) { const o = out.find(x => x.start < h.end && x.end > h.start); if (h.note && !o.note) o.note = h.note; continue; } out.push({ id: h.id, start: h.start, end: h.end, color: h.color || 'gold', note: h.note || '', quote: h.quote, createdAt: h.createdAt }); }
  return out.sort((a, b) => a.start - b.start);
}
export function packPoem(p, { folders = [] } = {}) {
  const notes = Object.fromEntries(['bg', 'an', 'tr', 'ap', 'cm'].filter(k => p.notes[k]?.text).map(k => [k, p.notes[k]]));
  const lists = folders.filter(f => p.lists.includes(f.id)).map(f => f.name);
  return { id: 'sk-' + p.id, title: p.title, author: p.author === '无名氏' ? '佚名' : p.author, dynasty: dyn(p.dynasty), pre: p.pre, text: p.text, stub: !p.text, vol: p.vol, volWhy: p.volWhy, forms: toForms(p.forms), cipai: p.cipai, themes: uniq(p.themes.map(t => THEME[t])), moods: uniq(p.moods.map(m => MOOD[m])), schools: p.schools,
    tags: uniq([...p.tags, ...lists]), ...(lists.length ? { folders: lists } : {}), highlights: flat(p.highlights), links: p.links, notes, memo: '', myNote: p.myNote, fav: false, sourceUrl: p.sourceUrl, layout: p.layout, createdAt: p.saved || p.createdAt || Date.now(), updatedAt: Date.now() };
}
const bioOf = a => a?.bio ? { dynasty: dyn(a.dynasty), years: a.years || '', zi: a.zi || '', schools: a.schools || [], bio: a.bio, source: a.source || 'claude', ...(a.site ? { site: a.site, url: a.url } : {}) } : null;
export function poemPack(poems, lib) {
  const authors = {}; for (const p of poems) { const b = bioOf(lib.authors[p.author]); if (b && p.author !== '无名氏') authors[p.author] = b; }
  return { format: 'shinang', version: 1, from: 'shiku', volumes: lib.volumes, poems: poems.map(p => packPoem(p, lib)), authors, relations: [], dismissed: [] };
}
// 诗囊看到第一行里不止一句，就会把全诗重新断行；把第一行先断开，后面的行就能原样保留
const oneFirst = t => { const [a, ...r] = t.split('\n'); return [/[。？！].*[。？！]/.test(a) ? a.replace(/([。？！][”’」』]?)(?=.)/g, '$1\n') : a, ...r].join('\n'); };
// 一首诗的全部文字，格式和诗囊“收诗”认的一样
export function poemText(p, author) {
  const a = author, who = p.author === '无名氏' ? '佚名' : p.author, out = [['题目', /》$/.test(p.title) ? `《${p.title}》` : p.title], ['作者', `${who}（${dyn(p.dynasty)}）`]];
  if (p.pre) out.push(['小序', p.pre]); out.push(['原文', oneFirst(p.text)]);
  if (p.notes.bg?.text) out.push(['创作背景', p.notes.bg.text]); if (a?.bio && who !== '佚名') out.push(['作者介绍', [[who, a.zi, a.years].filter(Boolean).join('，') + '。', a.bio].join('')]);
  if (p.notes.an?.text) out.push(['注释', p.notes.an.text]); if (p.notes.tr?.text) out.push(['句意', p.notes.tr.text]); if (p.notes.ap?.text) out.push(['赏析', p.notes.ap.text]); if (p.notes.cm?.text) out.push(['点评', p.notes.cm.text]);
  return out.map(([k, v]) => `【${k}】\n${v}`).join('\n');
}
// 一行里的句子摘出来带出处，给“复制”用
export const cite = (quote, p) => `${quote.replace(/\n/g, '').replace(/[，；、：]$/, '')}\n——${p.dynasty === '未知' ? '' : p.dynasty + ' · '}${p.author}《${p.title}》`;
export const plain = p => `${p.title}\n${p.author}（${p.dynasty}）\n${p.pre ? p.pre + '\n' : ''}\n${bodyLines(p.text).join('\n')}`;
