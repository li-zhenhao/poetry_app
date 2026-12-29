// README 里的截图：先 npm run build，再 xvfb-run -a -s "-screen 0 1600x1100x24" node scripts/shots.mjs
import { launch } from '../test/drive.mjs';
const { app, page } = await launch(), out = 'docs/images';
const shot = async name => { await page.mouse.move(2, 400); await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}.png` }); };
const open = async q => { if (await page.locator('.reader').count()) await page.click('.rbar .ret'); await page.fill('.search input', q); await page.waitForTimeout(300); await page.locator('.slip').first().click(); await page.waitForSelector('.reader .poem'); };
const tap = i => page.locator('.poem .ln').nth(i).locator('[data-s]').first().click();
await shot('home');
await page.click('.fbtn:has-text("朝代")'); await page.click('.fpanel .opt:has-text("盛唐")'); await page.keyboard.press('Escape');
await page.click('.fbtn:has-text("题材")'); await page.click('.fpanel .opt:has-text("送别")'); await shot('filter'); await page.keyboard.press('Escape'); await page.click('text=全部清除');
await open('锦瑟'); await tap(1); await shot('line');
await page.keyboard.press('Escape'); await open('水调歌头 明月几时有'); await page.click('.rbar .sense'); await shot('senses'); await page.click('.rbar .sense');
await open('春江花月夜'); await page.click('.rbar >> text=竖排'); await page.waitForTimeout(300); await tap(2); await shot('vertical');
await app.close();
