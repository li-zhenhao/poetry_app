// 使用者自己的数据存成一个 JSON 文件，和随程序带来的诗分开。先写临时文件再改名，写到一半断电也不会损坏；每天留一份备份。
import fs from 'node:fs';
import path from 'node:path';
import { emptyUser, normalizeUser } from '../core/layer.mjs';
import { ymd } from '../core/text.mjs';

const KEEP = 14;
// Windows 上文件可能正被杀毒软件扫着，换不了名，等一下再试
function swap(from, to) { for (let i = 0; ; i++) { try { return fs.renameSync(from, to); } catch (e) { if (i >= 8 || !/^(EPERM|EACCES|EBUSY)$/.test(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40); } } }
export class Store {
  constructor(dir) { this.dir = dir; this.file = path.join(dir, 'mine.json'); this.backups = path.join(dir, 'backups'); }

  load() {
    fs.mkdirSync(this.backups, { recursive: true });
    if (!fs.existsSync(this.file)) return { user: emptyUser(), notice: '' };
    try { return { user: normalizeUser(JSON.parse(fs.readFileSync(this.file, 'utf8'))), notice: '' }; } catch { /* 往下，从备份恢复 */ }
    fs.renameSync(this.file, path.join(this.dir, `mine.损坏-${Date.now()}.json`));
    for (const f of this.listBackups()) { try { const user = normalizeUser(JSON.parse(fs.readFileSync(path.join(this.backups, f), 'utf8'))); this.save(user); return { user, notice: `数据文件无法读取，已从备份 ${f.replace('.json', '')} 恢复。原文件保留在数据文件夹中。` }; } catch { /* 试下一份 */ } }
    return { user: emptyUser(), notice: '数据文件无法读取，也没有可用的备份，已新建数据文件。原文件保留在数据文件夹中。' };
  }

  save(user) {
    if (user?.format !== 'shiku' || !Array.isArray(user.own)) throw new Error('数据不完整，未保存');
    this.backupToday();
    const tmp = this.file + '.tmp', fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, JSON.stringify(user)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    swap(tmp, this.file);
  }

  // 当天第一次写入前，留下上一次的内容
  backupToday(now = new Date()) {
    if (!fs.existsSync(this.file)) return;
    const to = path.join(this.backups, `${ymd('-', now)}.json`); if (fs.existsSync(to)) return;
    fs.copyFileSync(this.file, to);
    for (const f of this.listBackups().slice(KEEP)) fs.unlinkSync(path.join(this.backups, f));
  }
  listBackups() { return fs.existsSync(this.backups) ? fs.readdirSync(this.backups).filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().reverse() : []; }
}
