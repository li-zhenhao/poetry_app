// node build.mjs          打包到 app/
// node build.mjs --mac    另外生成 macOS（Apple 芯片）应用
// node build.mjs --win    另外生成 Windows（64 位）安装程序，要先装 nsis
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const out = 'app', pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const common = { bundle: true, minify: true, legalComments: 'none', charset: 'utf8', logLevel: 'warning' };
await Promise.all([
  build({ ...common, entryPoints: ['src/main/main.mjs'], outfile: `${out}/main.cjs`, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'] }),
  build({ ...common, entryPoints: ['src/main/preload.js'], outfile: `${out}/preload.cjs`, platform: 'node', format: 'cjs', external: ['electron'] }),
  build({ ...common, entryPoints: ['src/renderer/app.jsx'], outfile: `${out}/app.js`, platform: 'browser', format: 'iife', target: 'chrome138', jsx: 'automatic', jsxImportSource: 'preact' }),
  build({ ...common, entryPoints: ['src/renderer/styles.css'], outfile: `${out}/styles.css`, external: ['*.woff2'] })
]);
for (const [from, to] of [['src/renderer/index.html', 'index.html'], ['assets/ZhuqueFangsong.woff2', 'ZhuqueFangsong.woff2'], ['assets/RareSerif.woff2', 'RareSerif.woff2'], ['data/base.json', 'base.json']]) fs.copyFileSync(from, path.join(out, to));
fs.writeFileSync(`${out}/package.json`, JSON.stringify({ name: 'shiku', productName: '诗库', version: pkg.version, main: 'main.cjs' }, null, 2));
console.log('app/', (fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1e6).toFixed(1), 'MB');
const pack = async opt => (await (await import('@electron/packager')).packager({ dir: out, out: 'release', name: '诗库', executableName: 'Shiku', appVersion: pkg.version, overwrite: true, asar: true, extraResource: ['assets/licenses.txt'], ...opt }))[0];
if (process.argv.includes('--mac')) {
  const dir = await pack({ platform: 'darwin', arch: 'arm64', appBundleId: 'local.shiku.app', appCategoryType: 'public.app-category.reference', icon: 'assets/icon.icns', extendInfo: { CFBundleDevelopmentRegion: 'zh_CN', CFBundleLocalizations: ['zh_CN'], LSMinimumSystemVersion: '12.0' }, appCopyright: '朱雀仿宋字体依 SIL OFL 1.1 授权' });
  // 只留中英文界面资源，减小体积
  for (const res of ['Frameworks/Electron Framework.framework/Versions/A/Resources', 'Resources'].map(p => path.join(dir, '诗库.app/Contents', p))) for (const f of fs.readdirSync(res)) if (f.endsWith('.lproj') && !/^(en|zh_CN)\.lproj$/.test(f)) fs.rmSync(path.join(res, f), { recursive: true });
  for (const f of ['LICENSE', 'LICENSES.chromium.html']) fs.renameSync(path.join(dir, f), path.join(dir, '诗库.app/Contents/Resources', f === 'LICENSE' ? 'LICENSE.electron.txt' : f));
  const { default: plist } = await import('plist'), info = path.join(dir, '诗库.app/Contents/Info.plist');
  fs.writeFileSync(info, plist.build({ ...plist.parse(fs.readFileSync(info, 'utf8')), CFBundleDisplayName: '诗库' }));
  // Apple 芯片要求程序至少有临时签名。在 Mac 上可改用 codesign --force --deep -s - 诗库.app
  if (process.env.RCODESIGN) execFileSync(process.env.RCODESIGN, ['sign', path.join(dir, '诗库.app')], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(dir);
}
if (process.argv.includes('--win')) {
  const dir = await pack({ platform: 'win32', arch: 'x64', icon: 'assets/icon.ico', win32metadata: { CompanyName: '诗库', FileDescription: '诗库', ProductName: '诗库', InternalName: 'Shiku', OriginalFilename: 'Shiku.exe' } });
  for (const f of fs.readdirSync(path.join(dir, 'locales'))) if (!/^(en-US|zh-CN)\.pak$/.test(f)) fs.rmSync(path.join(dir, 'locales', f));
  const exe = path.resolve(`release/Shiku-${pkg.version}-Windows-Setup.exe`);
  execFileSync('makensis', ['-V2', '-INPUTCHARSET', 'UTF8', `-DVERSION=${pkg.version}`, `-DSRC=${path.resolve(dir)}`, `-DOUT=${exe}`, `-DICON=${path.resolve('assets/icon.ico')}`, 'scripts/installer.nsi'], { stdio: 'inherit', env: { ...process.env, LC_ALL: 'C.UTF-8' } }); // 不设 UTF-8，makensis 读不了中文路径
  console.log(exe, (fs.statSync(exe).size / 1e6).toFixed(0), 'MB');
}
