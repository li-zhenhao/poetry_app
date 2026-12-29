// 把随程序一起发出去的别人的东西列成一份许可说明：assets/licenses.txt。用到的开源代码、原文数据库、字体都要附上各自的许可。
// 用法：node scripts/licenses.mjs。换了依赖、字体或数据来源后重新生成。
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path';
const opt = { bundle: true, write: false, metafile: true, logLevel: 'error' }, seen = new Set();
for (const r of await Promise.all([build({ ...opt, entryPoints: ['src/main/main.mjs'], platform: 'node', external: ['electron'], outdir: 'x' }), build({ ...opt, entryPoints: ['src/renderer/app.jsx'], jsx: 'automatic', jsxImportSource: 'preact', outdir: 'x' })])) for (const f in r.metafile.inputs) { const m = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(f); if (m) seen.add(m[1]); }
const out = [], put = (name, what, text) => out.push(`${'='.repeat(72)}\n${name}\n${what}\n${'='.repeat(72)}\n\n${text.trim()}\n`), own = f => fs.readFileSync(path.join('assets', f), 'utf8');
put('chinese-poetry', '诗词原文（公有领域作品的整理数据）　https://github.com/chinese-poetry/chinese-poetry', own('licenses/chinese-poetry.txt'));
put('Werneror/Poetry', '诗词原文（公有领域作品的整理数据）　https://github.com/Werneror/Poetry', own('licenses/werneror-poetry.txt'));
put('朱雀仿宋 Zhuque Fangsong', '正文字体　https://github.com/TrionesType/zhuque', own('OFL.txt'));
put('思源宋体 Noto Serif SC', '生僻字字体　https://github.com/notofonts/noto-cjk', own('OFL-NotoSerifSC.txt'));
for (const d of [...seen].sort()) {
  const p = JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')), files = fs.readdirSync(d).filter(f => /^(licen[cs]e|notice|third.party)/i.test(f) && fs.statSync(path.join(d, f)).isFile()), more = path.join(d, 'LICENSES'), extra = fs.existsSync(more) ? fs.readdirSync(more).map(f => path.join('LICENSES', f)) : [];
  if (!files.length) console.log('没有附许可文件：', p.name, p.license);
  put(`${p.name} ${p.version}`, `许可：${p.license}`, [...files, ...extra].map(f => fs.readFileSync(path.join(d, f), 'utf8').trim()).join('\n\n----\n\n') || `${p.license} License. ${typeof p.author === 'string' ? p.author : p.author?.name || ''}`);
}
fs.writeFileSync('assets/licenses.txt', `诗库用到的第三方代码、数据和字体，以及它们的许可。Electron 和 Chromium 的许可见 LICENSES.chromium.html。\n\n${out.join('\n\n')}`.replace(/\r/g, ''));
console.log('assets/licenses.txt', out.length, '项');
