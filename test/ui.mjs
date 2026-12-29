// 在真正的窗口里把主要功能走一遍：xvfb-run -a node test/ui.mjs [a|b|c] [截图目录]
// a 找诗、读诗、做标记；b 收诗、补内容、批量；c 收藏夹、导出导入、最小窗口。三段互不依赖，可以各开一个 xvfb 同时跑。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launch } from './drive.mjs';

const only = process.argv[2] || 'abc', shots = process.argv[3];

// 假网站：一个像古诗文网的页面，一个靠脚本生成的页面，其余 404
const PAGE = `<html><head><meta charset="utf-8"><title>雪后望西湖原文、翻译及赏析_张三古诗_古诗文网</title></head><body><div class="sons" id="sonsyuanwen"><h1>雪后望西湖</h1><p class="source"><a href="/authorv_1.aspx">张三</a><a>〔清代〕</a></p><div class="contson" id="contson1">雪压孤山路，湖平一鹭飞。<br />何人敲晚钟，寒月上柴扉。</div></div><div class="sons"><div class="contyishang"><h2>译文及注释</h2><p><strong>译文</strong><br />雪压住了孤山的路，湖面平静，一只白鹭飞过。</p><p><strong>注释</strong><br />孤山：在西湖边。</p></div></div><div class="sons"><div class="contyishang"><h2>创作背景</h2><p>某年冬天雪后所作。</p></div></div></body></html>`;
const SCRIPTED = `<html><head><meta charset="utf-8"><title>夜雨怀人_李四_某站</title></head><body><div id="r"></div><script>setTimeout(()=>{r.innerHTML='<h1>夜雨怀人</h1><p>作者：李四</p><div class="poem"><p>夜雨敲窗竹，孤灯照客眠。</p><p>故人千里外，应亦未安然。</p></div>'},100)</script></body></html>`;
const PASTE = `晚过溪桥
王五〔宋代〕
溪桥人去晚烟生，流水无声月自明。
一夜梅花开未了，隔篱犹有读书声。

译文
溪桥上的人走了，晚烟升起；流水没有声音，月亮自己明亮。
一夜里梅花还没有开完，隔着篱笆还有读书的声音。

注释
犹：还。

创作背景
作者住在溪边时所作。`;
const web = http.createServer((q, s) => {
  s.setHeader('content-type', 'text/html');
  if (q.url.includes('shiwenv')) s.end(PAGE); else if (q.url.includes('js')) s.end(SCRIPTED); else { s.statusCode = 404; s.end('no'); }
});
await new Promise(r => web.listen(0, '127.0.0.1', r));

const { app, page, dir, errors } = await launch({ args: ['--no-proxy-server', `--host-resolver-rules=MAP * 127.0.0.1:${web.address().port}`] });
page.setDefaultTimeout(4000);
let failed = 0, n = 0, part = 'a';
const shot = async name => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.waitForTimeout(150); await page.screenshot({ path: path.join(shots, `${part}${String(++n).padStart(2, '0')}-${name}.png`) }); } };
const step = async (name, fn) => {
  if (!only.includes(part)) return;
  try { await fn(); console.log('✓', name); } catch (e) {
    failed++; console.log('✗', name, '\n   ', String(e.message).split('\n').slice(0, 8).join('\n    ')); await shot('FAIL');
    await page.keyboard.press('Escape'); await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  }
};
const mine = async () => { await page.waitForTimeout(1200); return JSON.parse(fs.readFileSync(path.join(dir, '我的数据', 'mine.json'))); };
const count = async () => Number(/(\d+) 首/.exec(await page.locator('.head .count').innerText())?.[1]);
const home = async () => { if (await page.locator('.reader').count()) await page.click('.rbar .ret'); };
const find = async q => { await home(); await page.fill('.search input', q); await page.waitForTimeout(250); };
const openPoem = async q => { await find(q); await page.locator('.slip').first().click(); await page.waitForSelector('.reader .poem'); };
const title = () => page.locator('.poem h2').innerText();
const tap = async i => { await page.locator('.poem .ln').nth(i).locator('[data-s]').first().click(); await page.waitForSelector('.jz.on'); };
const copied = () => app.evaluate(({ clipboard }) => clipboard.readText());

await step('检索：诗句、拼音首字母、作者', async () => {
  const all = await count(); assert.ok(all > 3000);
  await find('停车坐爱枫林晚'); assert.equal(await count(), 1);
  await find('cqmyg'); assert.match(await page.locator('.slip').first().innerText(), /静夜思/);
  await find('李清照'); assert.ok(await count() > 20); assert.ok(await page.locator('.whois').isVisible());
});
await step('筛选：朝代和题材取交集，全部清除后恢复', async () => {
  await find(''); const all = await count();
  await page.click('.fbtn:has-text("朝代")'); await page.click('.fpanel .opt:has-text("盛唐")'); await page.keyboard.press('Escape'); const a = await count();
  await page.click('.fbtn:has-text("题材")'); await page.click('.opt:has-text("送别")'); await page.keyboard.press('Escape'); const b = await count();
  assert.ok(b > 0 && b < a && a < all, `${all} ${a} ${b}`); await page.click('text=全部清除'); assert.equal(await count(), all);
});
await step('点一行，看意思、生僻词和典故；再点收起', async () => {
  await openPoem('锦瑟'); await tap(1); const t = await page.locator('.jz.on').innerText(); assert.match(t, /庄/); assert.match(t, /望帝|杜鹃/);
  await page.keyboard.press('Escape'); assert.equal(await page.locator('.jz.on').count(), 0);
});
await step('重章叠句：每一章都有自己的意思', async () => {
  for (const [q, lines] of [['黍离', 12], ['木瓜 诗经', 6]]) {
    await openPoem(q); if (!await page.locator('.rbar .sense.on').count()) await page.click('.rbar .sense'); await page.waitForTimeout(200);
    const got = await page.locator('.poem .yi').count(); assert.ok(got >= lines, `${q} ${got}`); await shot(q);
  }
  await page.click('.rbar .sense');
});
await step('长词分片：中间空一行', async () => { await openPoem('兰陵王 柳阴直'); assert.equal(await page.locator('.poem .gap').count(), 2); await shot('兰陵王'); });
await step('长篇：离骚、孔雀东南飞每一行都有意思', async () => {
  for (const q of ['离骚', '孔雀东南飞']) { await openPoem(q); await page.click('.rbar .sense'); await page.waitForTimeout(400); const [ln, yi] = [await page.locator('.poem .ln').count(), await page.locator('.poem .yi').count()]; assert.equal(yi, ln, q); await shot(q); await page.click('.rbar .sense'); }
});
await step('标记：收藏一句、加粗、上色、批注，都存进我的数据', async () => {
  await openPoem('锦瑟'); await tap(3); await page.click('.jz.on [aria-label="收藏这一句"]'); await page.click('.jz.on [aria-label="加粗"]'); await page.click('.jz.on .sw.lotus');
  await page.click('.jz.on [aria-label="添加批注"]'); await page.fill('.hlpop textarea', '第一次读懂'); await page.click('text=保存批注');
  const h = Object.values((await mine()).edits).find(e => e.highlights).highlights[0]; assert.ok(h.star && h.bold && h.color === 'lotus' && h.note === '第一次读懂'); assert.ok(await page.locator('.marks').isVisible());
});
await step('一键复制：原文、背景、作者、释义都在', async () => { await page.click('.rbar >> text=一键复制'); await page.waitForTimeout(150); const t = await copied(); for (const x of ['锦瑟无端五十弦', '李商隐', '【创作背景】', '【作者介绍】']) assert.ok(t.includes(x), x); });
await step('改一行的意思；清空背景后撤销', async () => {
  await openPoem('登鹳雀楼 王之涣'); await tap(1); await page.click('.jz.on [aria-label="修改这一句的释义"]'); await page.fill('dialog textarea >> nth=0', '我自己的说法'); await page.click('dialog footer .pri'); await page.waitForTimeout(150);
  assert.match(await page.locator('.jz.on').innerText(), /我自己的说法/); await page.click('#part-bg [aria-label="清空创作背景"]'); assert.ok(await page.locator('#part-bg .void').isVisible()); await page.click('.toast button'); assert.equal(await page.locator('#part-bg .void').count(), 0);
});
await step('横排、竖排切换；上一首、下一首', async () => { await page.click('.rbar >> text=竖排'); assert.ok(await page.locator('.stage.v').count()); await page.click('.rbar >> text=横排'); await home(); await find('杜甫'); await page.locator('.slip').first().click(); const a = await title(); await page.click('[aria-label^="下一首"]'); await page.waitForTimeout(150); assert.notEqual(await title(), a); await page.click('[aria-label^="上一首"]'); await page.waitForTimeout(150); assert.equal(await title(), a); });
await step('拿掉一首要再确认：回车、Esc、点别处都不会删；确认后还能撤销', async () => { await find(''); const k = await count(); await openPoem('锦瑟');
  const bin = '[aria-label="删除这首诗"]', asked = () => page.locator('dialog.ask').count(), still = async () => { assert.equal(await asked(), 0); assert.equal(await page.locator('.reader .poem').count(), 1); };
  await page.click(bin); assert.match(await page.locator('dialog.ask').innerText(), /锦瑟[\s\S]*恢复/); await shot('再次确认'); await page.keyboard.press('Enter'); await still();
  await page.click(bin); await page.keyboard.press('Escape'); await still(); await page.click(bin); await page.mouse.click(300, 600); await still(); await page.click(bin); await page.click('dialog.ask >> text=取消'); await still(); await page.dblclick(bin); await still();
  await page.click(bin); await page.click('dialog.ask .del'); assert.equal(await page.locator('.reader').count(), 0); await find(''); assert.equal(await count(), k - 1); await page.click('.toast button'); await page.waitForTimeout(200); assert.equal(await count(), k); });
await step('排序两层，再按标签筛选；收藏的在前，可以关掉；读诗时翻页不乱', async () => {
  const names = () => page.locator('.slip').evaluateAll(l => l.map(e => e.getAttribute('aria-label'))), same = (t, label) => [...t.replace(/\s/g, '')].every(c => label.includes(c)), pop = '.sort .fbtn', opt = (i, t) => page.click(`.p-sort .grp >> nth=${i} >> .opt:has-text("${t}")`), signs = async () => (await page.locator('.plaque').allInnerTexts()).map(t => t.replace(/\s+/g, ' '));
  await find(''); assert.match(await page.locator(pop).innerText(), /名气[\s\S]*年代/); const was = await names(); assert.match((await signs()).slice(0, 2).join(), /家喻户晓.*,先秦/);
  await page.click(pop); assert.equal(await page.locator('.p-sort .grp').count(), 2); await opt(1, '情感'); await shot('排序'); await page.click(pop); assert.equal(await page.locator('.p-sort').count(), 0); assert.notDeepEqual(await names(), was);
  await page.click(pop); await opt(0, '标题拼音'); assert.equal(await page.locator('.p-sort .grp').count(), 1); await opt(0, '名气'); assert.match(await page.locator(pop).innerText(), /情感/); await opt(1, '年代'); await page.keyboard.press('Escape'); assert.deepEqual(await names(), was);
  await page.click('.fbtn:has-text("题材")'); await page.click('.opt:has-text("送别")'); await page.keyboard.press('Escape'); const sent = await names(), sign = await signs(); assert.match(sign[0], /家喻户晓/); assert.match(await page.locator(pop).innerText(), /名气/); await shot('排好序再筛');
  await page.locator('.slip').nth(4).click(); const now = await title(); await page.click('.rbar .save'); await page.keyboard.press('Escape'); await page.click('.rbar [aria-label^="下一首"]'); await page.waitForTimeout(150); const nx = await title(); await page.click('.rbar [aria-label^="上一首"]'); await page.waitForTimeout(150); assert.equal(await title(), now); assert.ok(same(now, sent[4]) && same(nx, sent[5]), sent[5] + nx);
  await home(); assert.equal((await names())[0], sent[4]); assert.match((await signs())[1], /我收藏的 1/); await shot('收藏的在前');
  await page.click('[aria-label="设置"]'); await page.click('dialog >> text=收藏的诗优先显示'); await page.keyboard.press('Escape'); assert.deepEqual(await names(), sent); assert.equal((await mine()).settings.savedFirst, false);
  await page.click('[aria-label="设置"]'); await page.click('dialog >> text=收藏的诗优先显示'); await page.keyboard.press('Escape'); assert.equal((await names())[0], sent[4]); await page.click('.fbtn:has-text("题材")'); await page.click('.opt:has-text("送别")'); await page.keyboard.press('Escape');
});

part = 'b';
await step('收诗：整段粘贴，自动分好各部分、打好标签', async () => {
  await find(''); const k = await count(); await page.click('.bar .pri'); await page.fill('dialog textarea', PASTE); await shot('收诗'); await page.click('dialog footer .pri'); await page.waitForSelector('.dparts');
  assert.equal(await page.inputValue('dialog .field >> nth=0'), '晚过溪桥'); assert.equal(await page.inputValue('dialog .field >> nth=1'), '王五'); await shot('收诗-看一眼'); await page.click('dialog footer .pri'); await page.waitForSelector('.reader');
  const p = (await mine()).own[0]; assert.equal(p.title, '晚过溪桥'); assert.equal(p.dynasty, '宋'); assert.ok(p.forms.includes('七言绝句'), p.forms.join()); assert.ok(p.notes.tr && p.notes.an && p.notes.bg);
  await tap(0); assert.match(await page.locator('.jz.on').innerText(), /晚烟升起/); await shot('收好了'); await find(''); assert.equal(await count(), k + 1);
});
await step('收诗：贴网址抓取', async () => {
  await page.click('.bar .pri'); await page.fill('dialog textarea', 'http://www.gushiwen.cn/shiwenv_9.aspx'); await page.click('dialog footer .pri'); await page.waitForSelector('.autotag', { timeout: 20000 });
  assert.equal(await page.inputValue('dialog .field >> nth=0'), '雪后望西湖'); await page.click('dialog footer .pri'); await page.waitForSelector('.reader'); const p = (await mine()).own[0]; assert.equal(p.author, '张三'); assert.match(p.notes.bg.text, /雪后/); assert.equal(p.notes.bg.source, 'web'); assert.equal(p.links.length, 1);
});
await step('诗库里已有的，会提醒，可以并过去', async () => {
  await home(); const own = (await mine()).own.length; await page.click('.bar .pri'); await page.fill('dialog textarea', '登鹳雀楼\n王之涣\n白日依山尽，黄河入海流。\n欲穷千里目，更上一层楼。\n\n赏析\n站得高才看得远。'); await page.click('dialog footer .pri');
  assert.ok(await page.locator('.dup').isVisible()); await page.click('text=合并到已有的诗'); const m = await mine(); assert.equal(m.own.length, own); assert.equal(Object.values(m.edits)[0].notes.ap.text, '站得高才看得远。');
});
await step('一次贴好几个网址，没成的说明原因', async () => {
  await home(); await page.evaluate(() => { window.shikuFast = true; }); await page.click('.bar .pri'); await page.fill('dialog textarea', 'http://www.gushiwen.cn/shiwenv_9.aspx\nhttp://poem.test/js\nhttp://poem.test/none'); await page.click('dialog footer .pri');
  await page.waitForSelector('text=重试失败的', { timeout: 45000 }); assert.equal(await page.locator('.many .ok').count(), 2); assert.equal(await page.locator('.many .bad').count(), 1); await shot('逐个收'); await page.click('dialog footer .pri'); assert.ok((await mine()).own.some(p => p.title === '夜雨怀人' && p.author === '李四'));
});
await step('补内容：贴带小标题的文字，勾选后填入', async () => {
  await openPoem('夜雨怀人'); await page.click('#part-bg >> text=粘贴或联网补充'); await page.waitForTimeout(150); await shot('补内容'); await page.fill('dialog textarea', '【创作背景】\n客中夜雨所作。\n【赏析】\n语浅情深。'); await page.click('dialog footer .pri'); await page.waitForSelector('.got'); assert.equal(await page.locator('.got section').count(), 2);
  await page.click('dialog footer .pri'); const p = (await mine()).own.find(x => x.title === '夜雨怀人'); assert.match(p.notes.bg.text, /客中/); assert.match(p.notes.ap.text, /语浅/);
});
await step('批量补：复制提问，回答整段贴回，各归各的', async () => {
  await find('夜雨怀人'); await page.click('[aria-label="设置"]'); await shot('设置'); await page.click('dialog button:has-text("批量补充资料")'); await page.waitForSelector('.blist'); await page.click('.blist li:has-text("夜雨怀人") input'); await page.click('.gcopy'); await page.waitForTimeout(200); const q = await copied(); assert.match(q, /夜雨敲窗竹/);
  const tag = /@@ ?\S*《夜雨怀人》/.exec(q)[0]; await page.fill('dialog .gbox textarea', `好的。\n${tag}\n【句意】\n夜雨敲窗竹，孤灯照客眠。｜夜里雨点敲着窗外的竹子，孤灯照着睡觉的客人。\n故人千里外，应亦未安然。｜老朋友在千里之外，应该也没有睡安稳。`); await page.waitForSelector('text=识别到 1 首'); await shot('批量'); await page.click('.bres .pri');
  assert.match((await mine()).own.find(x => x.title === '夜雨怀人').notes.tr.text, /睡安稳/); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
});
await step('收诗：没网、没有资料也能只收正文', async () => { await find(''); await page.click('.bar .pri'); await page.fill('dialog textarea', '春风吹又绿，夜雨听还生。\n欲寄江南信，无人问姓名。'); await page.click('dialog footer .pri'); await page.waitForSelector('.dparts'); await page.click('dialog footer .pri'); await page.waitForSelector('.reader'); const p = (await mine()).own[0]; assert.equal(p.author, '无名氏'); assert.match(p.title, /春风吹又绿/); });

part = 'c';
await step('收藏：分卷，新建收藏夹，重命名', async () => {
  for (const q of ['春望 杜甫', '登高 杜甫', '水调歌头 明月几时有']) { await openPoem(q); await page.click('.rbar .save'); await page.waitForSelector('.savep'); if (q.startsWith('春望')) { await page.click('text=新建收藏夹'); await page.fill('.savep .field', '一读再读'); await page.keyboard.press('Enter'); } else await page.click('.savep .ck:has-text("一读再读") input'); await page.keyboard.press('Escape'); }
  await home(); await page.click('nav >> text=我的收藏'); await page.fill('.search input', ''); await page.waitForTimeout(200); assert.equal(await page.locator('.slip').count(), 3); await page.click('.side >> text=一读再读'); await page.waitForTimeout(150); assert.equal(await page.locator('.slip').count(), 3); await shot('收藏夹');
});
const saveAs = f => app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, f);
await step('导出：文本文件打开就能读', async () => { const f = path.join(dir, '一读再读.txt'); await saveAs(f); await page.click('text=/导出 \\d+ 首/'); await page.click('text=导出为文本文件'); await page.waitForTimeout(400); const t = fs.readFileSync(f, 'utf8'); for (const x of ['国破山河在', '风急天高猿啸哀', '明月几时有', '【创作背景】']) assert.ok(t.includes(x), x); });
await step('导出数据文件，拿掉收藏后再导入，收藏回来', async () => {
  const f = path.join(dir, 'pack.json'); await saveAs(f); await page.click('text=/导出 \\d+ 首/'); await page.click('text=导出为数据文件'); await page.waitForTimeout(400); assert.ok(fs.existsSync(f));
  await page.locator('.slip').first().click(); await page.click('.rbar .save'); await page.click('text=取消收藏'); await home(); await page.waitForTimeout(150); assert.equal(await page.locator('.slip').count(), 2);
  await page.click('[aria-label="设置"]'); await page.click('dialog >> text="导入数据"'); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(150); assert.equal(await page.locator('.slip').count(), 3); assert.equal((await mine()).folders.length, 1);
});
await step('标签：去掉一个，加一个自定的，按它能搜到', async () => { await page.click('nav >> text="诗库"'); await openPoem('春望 杜甫'); const before = await page.locator('.rail .chip').count(); await page.locator('.rail [aria-label^="移除"]').first().click(); assert.equal(await page.locator('.rail .chip').count(), before - 1); await page.click('.rail [aria-label="添加自定标签"]'); await page.fill('.picker input', '战乱里读'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); assert.ok(Object.values((await mine()).edits).some(e => e.tags?.includes('战乱里读'))); await find('战乱里读'); assert.equal(await count(), 1); });
await step('摘句、列表、深色', async () => { await find(''); await page.click('nav >> text=摘句'); await page.waitForTimeout(300); await shot('摘句'); await page.click('nav >> text="诗库"'); await page.click('.seg.ic button[title=列表视图]'); await page.waitForTimeout(300); await shot('列表'); await page.click('.seg.ic button[title=卡片视图]'); await page.click('[aria-label=设置]'); await page.click('text=深色'); await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark'); await page.click('[aria-label=设置]'); await page.click('text=浅色'); await page.keyboard.press('Escape'); });
await step('最小窗口：没有横向溢出，按钮都点得到', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(980, 620)); await page.waitForTimeout(400);
  const over = () => page.evaluate(() => [...document.querySelectorAll('.bar > *, .tools2 *, .head > *, .rbar > *, .rail, .secs')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.className || e.tagName));
  await find(''); assert.deepEqual(await over(), []); await shot('窄-诗库'); await page.click('.sort .fbtn'); await page.waitForTimeout(150); assert.ok(await page.locator('.fpanel').evaluate(e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight; })); await shot('窄-排序'); await page.keyboard.press('Escape'); await page.click('.fbtn:has-text("题材")'); await page.waitForTimeout(150); assert.ok(await page.locator('.fpanel').evaluate(e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight; })); await shot('窄-筛选'); await page.keyboard.press('Escape');
  await openPoem('水调歌头 明月几时有'); assert.deepEqual(await over(), []); await shot('窄-读诗'); await page.click('.rbar .sense'); await page.waitForTimeout(200); await shot('窄-逐句释义'); await page.click('.rbar .sense'); await page.click('.rbar >> text=竖排'); await page.waitForTimeout(250); await tap(2); await shot('窄-竖排'); await page.click('.rbar >> text=横排'); await home(); await page.click('nav >> text=我的收藏'); await page.waitForTimeout(150); assert.deepEqual(await over(), []); await shot('窄-收藏');
});
await step('关掉再开，收藏和标记都在', async () => { const m = await mine(); assert.equal(m.folders.length, 1); assert.equal(Object.values(m.edits).filter(e => e.saved).length, 3); });

const real = errors.filter(e => !/404|ERR_/.test(e)); if (real.length) { failed++; console.log('✗ 控制台报错\n   ', [...new Set(real)].slice(0, 5).join('\n    ')); }
await app.close(); web.close(); console.log(failed ? `${failed} 处没过` : '全部通过'); process.exit(failed ? 1 : 0);
