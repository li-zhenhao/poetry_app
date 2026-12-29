// 分卷：收藏进来的诗，每首归一卷，按读它的时候心里是什么处境来分。别的标签可以有很多个，卷只有一个。
// 十卷和「诗囊」一致，导出过去时卷名对得上。卷名存在用户自己的数据里，可以改名、合并、删除；keys 记住它对应哪几个原来的卷。
export const VOLUMES = [
  { key: 'zhiqi', name: '志气', desc: '想做成一番事，也守得住自己' },
  { key: 'buping', name: '不平', desc: '有才不得用，有话不能忍' },
  { key: 'jiaguo', name: '家国', desc: '战乱、边塞，放不下的天下' },
  { key: 'xingwang', name: '兴亡', desc: '在旧宫故垒前，看朝代和英雄过去' },
  { key: 'gulv', name: '孤旅', desc: '人在他乡，或独自面对长夜' },
  { key: 'jusan', name: '聚散', desc: '送别、重逢，写给朋友和家人的话' },
  { key: 'xiangsi', name: '相思', desc: '爱慕、等待，想念一个人' },
  { key: 'liunian', name: '流年', desc: '春去人老，好景留不住' },
  { key: 'qingjing', name: '清景', desc: '山水、月色、花木、琴声' },
  { key: 'xinan', name: '心安', desc: '看开了，在哪里都能安身' }
];
export const defaultVolumes = () => VOLUMES.map(({ key, name, desc }) => ({ name, desc, keys: [key] }));
export const keyOf = name => VOLUMES.find(v => v.name === name)?.key || '';
export const nameOf = (volumes, key) => (volumes || []).find(v => v.keys.includes(key))?.name || '';
export const descOf = (volumes, name) => (volumes || []).find(v => v.name === name)?.desc || '';
export const orderOf = volumes => name => { const i = (volumes || []).findIndex(v => v.name === name); return i < 0 ? 98 : i; };

// 题材 → [卷, 分量]。写景的题材分量轻，因为几乎每首诗里都有景；悼亡、爱情一旦出现就很确定。
const T = {
  山水: ['qingjing', .7], 即景: ['qingjing', .7], 咏物: ['qingjing', .5], 登临: ['qingjing', .4], 风土: ['qingjing', .6], 题画: ['qingjing', .8], 乐舞: ['qingjing', .7], 游仙: ['qingjing', .8], 节日: ['liunian', .4],
  田园: ['xinan', 1], 隐逸: ['xinan', 1.2], 闲居: ['xinan', 1.1], 禅悦: ['xinan', 1], 哲理: ['xinan', .9], 农事: ['xinan', .6],
  羁旅: ['gulv', 1.1], 思乡: ['gulv', 1.3], 贬谪: ['buping', 1.1], 边塞: ['jiaguo', 1.2], 征役: ['jiaguo', 1.1], 忧国: ['jiaguo', 1.4], 战乱: ['jiaguo', 1.3], 颂祭: ['jiaguo', .5],
  民生: ['buping', 1.2], 讽喻: ['buping', 1.1], 不遇: ['buping', 1.4], 叙事: ['buping', .2], 言志: ['zhiqi', 1.3], 论艺: ['zhiqi', .8],
  送别: ['jusan', 1.4], 赠答: ['jusan', .9], 怀人: ['jusan', 1.2], 亲情: ['jusan', 1.4], 宴饮: ['jusan', .5], 悼亡: ['xiangsi', 1.6], 爱情: ['xiangsi', 1.6], 闺情: ['xiangsi', 1.4], 宫怨: ['xiangsi', 1.2], 美人: ['xiangsi', 1],
  感时: ['liunian', 1.3], 咏史: ['xingwang', 1.4], 怀古: ['xingwang', 1.5]
};
const M = {
  豪情: 'zhiqi', 欢欣: 'qingjing', 激愤: 'buping', 恬淡: 'xinan', 旷达: 'xinan', 温情: 'jusan', 敬慕: 'xingwang', 爱慕: 'xiangsi', 思念: 'xiangsi', 孤寂: 'gulv', 惆怅: 'liunian',
  哀伤: 'liunian', 悲凉: 'gulv', 忧思: 'jiaguo', 怨怼: 'xiangsi', 感悟: 'xinan', 讥刺: 'buping'
};
const SOFT = { 激愤: 1.6, 恬淡: .7, 欢欣: .5, 思念: .5, 哀伤: .6, 敬慕: .5, 怨怼: .6 };
// 按题材和情感推一个最可能的卷。题材分量重，情感用来在两个题材之间做决定。
export function guessVolume({ themes = [], moods = [] }, volumes) {
  const s = {}, by = {}; const add = (k, w, why) => { if (!k) return; s[k] = (s[k] || 0) + w; (by[k] ||= []).push(why); };
  themes.slice(0, 3).forEach((t, i) => T[t] && add(T[t][0], [3, 2.4, 1.6][i] * T[t][1], t));
  moods.slice(0, 2).forEach((m, i) => add(M[m], [2, 1][i] * (SOFT[m] || 1), m));
  const best = Object.keys(s).sort((a, b) => s[b] - s[a])[0]; if (!best) return { vol: '', why: '' };
  const vol = volumes ? nameOf(volumes, best) : VOLUMES.find(v => v.key === best).name;
  return { vol, why: vol ? `按${by[best].map(x => `“${x}”`).join('和')}推的` : '' };
}
