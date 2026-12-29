// 启动真正的 Electron 窗口，供界面测试使用。数据放在临时目录，不碰真实诗库。
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
export async function launch({ dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shiku-')), env = {}, args = [], width = 1320, height = 860 } = {}) {
  const app = await _electron.launch({ args: ['app', '--no-sandbox', ...args], env: { ...process.env, SHIKU_DATA: dir, ...env } });
  const page = await app.firstWindow(); const errors = [];
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [width, height]);
  await page.waitForSelector('.slip, .empty', { timeout: 8000 }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(950);
  return { app, page, dir, errors };
}
