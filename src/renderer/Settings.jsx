import { useState } from 'preact/hooks';
import { api, get, mutate, set, setting, toast } from './state.js';
import { Dialog, Icon, Seg } from './ui.jsx';
import { importPack } from '../core/library.mjs';
import { decompose } from '../core/layer.mjs';
import { ymd } from '../core/text.mjs';

export function takePack(raw) {
  let r; mutate(l => { r = importPack(l, raw, get().base); return r.added || r.updated ? r.lib : l; });
  toast([r.added && `新增 ${r.added} 首`, r.updated && `${r.updated} 首已存在，收藏和标记已合并`].filter(Boolean).join('，') || '文件中没有新内容');
}
export async function doImport() { try { const raw = await api.importFile(); if (raw) takePack(raw); } catch (e) { toast(`导入失败：${/JSON/.test(e.message) ? '无法读取这个文件' : e.message}`, { bad: true }); } }
export async function doExport() { try { const f = await api.exportFile(JSON.stringify(decompose(get().base, get().lib), null, 1), `诗库-我的数据-${ymd()}.json`); if (f) toast('已导出'); } catch (e) { toast(`导出失败：${e.message}`, { bad: true }); } }

export function Settings({ s, onClose }) {
  const { theme } = s.lib.settings, gone = s.lib.deleted.length; const [key, setKey] = useState('');
  const saveKey = async k => { try { set({ hasKey: await api.setKey(k) }); setKey(''); toast(k ? '密钥已加密保存在这台电脑上' : '已删除密钥'); } catch (e) { toast(e.message, { bad: true }); } };
  const back = () => mutate(l => { const have = new Set(l.poems.map(p => p.id)); return { ...l, deleted: [], poems: [...l.poems, ...s.base.poems.filter(p => l.deleted.includes(p.id) && !have.has(p.id)).map(p => l.kept?.[p.id] ? { ...p, ...l.kept[p.id], notes: { ...p.notes, ...l.kept[p.id].notes } } : p)] }; }, `已恢复 ${gone} 首`);
  return <Dialog title="设置" onClose={onClose}>
    <section class="set"><h3>外观</h3><Seg label="外观" options={[['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']]} value={theme} onPick={k => setting({ theme: k })} /></section>
    <section class="set"><h3>排序</h3><label class="ck"><input type="checkbox" checked={s.lib.settings.savedFirst !== false} onChange={e => setting({ savedFirst: e.currentTarget.checked })} />收藏的诗优先显示</label><p>例如按名气排序时，“家喻户晓”中先显示你收藏的诗，再显示其他诗。</p></section>
    <section class="set"><h3>我的数据</h3><p>收藏、标记、笔记和修改过的内容都保存在这台电脑上，不会改动诗库原有的内容。每天自动备份，保留最近 14 天。</p><div class="acts left"><button type="button" class="btn" onClick={doExport}>导出我的数据</button><button type="button" class="btn" onClick={doImport}>导入数据</button><button type="button" class="btn" onClick={() => api.openFolder()}>打开数据文件夹</button></div>{gone > 0 && <p class="note">已删除 {gone} 首诗。<button type="button" class="link" onClick={back}>全部恢复</button></p>}</section>
    <section class="set"><h3>补充资料</h3><p>为缺少创作背景、释义的诗批量补充资料。</p><div class="acts left"><button type="button" class="btn" onClick={() => set({ dialog: 'batch' })}>批量补充资料</button></div></section>
    <section class="set"><h3>AI 补全<small>可选，需联网</small></h3><p>填写 API 密钥后，可以让 Claude 自动补全缺少的资料。密钥需在 Anthropic 申请，按用量计费；使用时会把诗的正文发送给 Anthropic。不填写不影响其他功能。</p>
      {s.hasKey ? <div class="acts left"><span class="okk"><Icon n="check" size={15} />密钥已保存</span><button type="button" class="btn" onClick={() => saveKey('')}>删除密钥</button></div> : <div class="keyrow"><input class="field" type="password" autocomplete="off" placeholder="sk-ant-…" value={key} onInput={e => setKey(e.currentTarget.value)} disabled={!s.canKey} /><button type="button" class="btn" disabled={!key.trim()} onClick={() => saveKey(key)}>保存</button></div>}</section>
    <section class="set quiet"><p>原文取自公有领域文献，据 chinese-poetry 与 Werneror/Poetry 两个公开数据库整理校改。引用的古籍均注明书名和篇目，未注明出处的背景、释义和注释由 Claude 协助编写。正文字体为朱雀仿宋，生僻字使用思源宋体，均依 SIL OFL 1.1 授权使用。</p></section></Dialog>;
}
