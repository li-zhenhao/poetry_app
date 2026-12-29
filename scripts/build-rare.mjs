// 由小字典生成 src/core/data/rare.json。用法：node scripts/build-rare.mjs <一级常用字表.json>
// 不给字表时沿用现有的常用字，只重做字典。
import fs from 'node:fs'; import { pinyin } from 'pinyin-pro';
const OUT = 'src/core/data/rare.json', old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : { common: '' };
const body = f => fs.readFileSync(f, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#'));
const base = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2])) : [...old.common];
const dict = {}, warn = [];
for (const f of fs.readdirSync('data').filter(f => /^glossary-\d+\.txt$/.test(f)).sort()) for (const l of body('data/' + f)) {
  const [w, ...rest] = l.split(/\s+/), n = [...w].length, py = rest.slice(0, n).join(' '), m = rest.slice(n).join(' ');
  if (!m || !/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹḿ ]+$/.test(py)) { warn.push('格式 ' + l); continue; }
  const all = n === 1 ? pinyin(w, { multiple: true, type: 'array' }) : [pinyin(w)]; if (!all.includes(py)) warn.push(`读音 ${w} ${py} / ${all.join('、')}`);
  if (dict[w]) warn.push('重复 ' + w); dict[w] = [py, m];
}
// 小字典里收了的单字，就当作要注音的字；其余一般认得的字不注
const common = [...new Set([...base, ...body('data/glossary-common.txt').join('')])].filter(c => !dict[c]).join('');
fs.writeFileSync(OUT, JSON.stringify({ common, dict }));
console.log(Object.keys(dict).length, '条字典，常用字', [...common].length); console.log(warn.join('\n'));
