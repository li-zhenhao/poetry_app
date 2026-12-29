// 从网页中提取诗。针对古诗文网、百度百科做了适配，其余网站走通用规则。
import { t2s, isHan, hanCount, nth } from './text.mjs';
import { normDynasty, DYNASTY_ALIAS } from './taxonomy.mjs';
import { AUTHOR_MAP } from './authors.mjs';
const BLOCK = /^(P|DIV|LI|TR|H[1-6]|SECTION|ARTICLE|BLOCKQUOTE|DD|DT|TABLE|UL|OL|CENTER)$/;
function textOf(node) {
  let out = '';
  const walk = n => {
    if (n.nodeType === 3) { out += n.nodeValue.replace(/[\s\u00a0]+/g, ' '); return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT|BUTTON|SELECT|SVG|IFRAME)$/i.test(n.tagName)) return;
    const tag = n.tagName.toUpperCase(); if (tag === 'BR') { out += '\n'; return; }
    const b = BLOCK.test(tag); if (b) out += '\n'; for (const c of n.childNodes) walk(c); if (b) out += '\n';
  };
  walk(node); return out.split('\n').map(l => l.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
const clean = s => s.replace(/[①-⑳⑴-⒇]|\[\d+(?:[-,，]\d+)*\]|［\d+］|[〔【\[(（]\d{1,2}[〕】\])）]/g, '').replace(/ +([，。？！；])/g, '$1').replace(/([，。？！；：]) +/g, '$1').replace(/([\u4e00-\u9fff]) +(?=[\u4e00-\u9fff])/g, '$1');
// 有的网页把注释序号直接写成数字混在正文里：“行路5悠悠6谁慰藉7”。只有从 1 开始挨个往上数时才当作序号去掉
const MARK = /(?<=[\u4e00-\u9fff，。？！；：、”’」』）])(\d{1,2})(?![\d年月日岁.．、：:])/g;
const unmark = s => { const t = s.replace(/[①-⑳⑴-⒇㉑-㉟]/g, ''), ns = [...t.matchAll(MARK)].map(m => +m[1]); return ns.length > 1 && ns[0] === 1 && ns.every((n, i) => !i || n >= ns[i - 1]) ? t.replace(MARK, '') : t; };
const PLAIN = s => s.replace(/[ \t]+/g, ' ').trim();
// 把连成一段的诗按句号断行；词保留上下片
function reflow(text) {
  text = unmark(text); const paras = clean(text).split(/\n+/).map(l => l.trim()).filter(Boolean);
  if (paras.some(p => /[a-z]{4}/i.test(p)) && !paras.some(p => /[\u4e00-\u9fff]{4}/.test(p))) return text.trim();
  if (!paras.some(p => /[。？！；]/.test(p))) return clean(text).split('\n').map(l => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const multi = paras.length > 1 && paras.filter(p => (p.match(/[。？！]/g) || []).length >= 2).length >= 2;
  const cut = p => p.replace(/([。？！][”’」』）]*)(?=[^”’」』）\n])/g, '$1\n');
  return paras.map(cut).join(multi ? '\n\n' : '\n').trim();
}
// 组诗：“其一”前面的是小序，每一首各自断行。不是组诗返回 null
function suite(ls, flow) {
  const all = ls.map(l => nth(l) ? `【${nth(l)}】` : l), i = all.findIndex(l => /^【其/.test(l)); if (i < 0) return null;
  const parts = all.slice(i).join('\n').split(/\n(?=【其)/).map(s => { const [h, ...b] = s.split('\n'), t = b.join('\n').trim(); return `${h}\n${flow(t)}`; });
  return { pre: all.slice(0, i).filter(Boolean).join('\n'), text: parts.join('\n\n') };
}
// 序文：第一段明显是散文
function splitPreface(raw) {
  const ps = raw.split(/\n+/).map(s => s.trim()).filter(Boolean); if (ps.length < 2) return ['', raw];
  const prose = p => { const c = p.split(/[，。？！；：、]/).map(x => [...x].filter(isHan).length).filter(Boolean); return c.length > 1 && new Set(c).size > 2; };
  const rest = ps.slice(1).join('\n');
  if (prose(ps[0]) && ps[0].length > 14 && /[（(]|序|作此|因赋|故作|时|也。$|月.*日/.test(ps[0]) && hanCount(rest) >= 20) return [ps[0].replace(/^[（(]|[）)]$/g, ''), rest];
  return ['', raw];
}
const secKey = h => /译文|翻译|白话|释义|诗意/.test(h) ? 'tr' : /注释|注解/.test(h) ? 'an' : /背景/.test(h) ? 'bg' : /名家|点评|评点|历代|后世|汇评|集评|辑评|评价|评论/.test(h) ? 'cm' : /赏析|鉴赏|简析|评析|解读/.test(h) ? 'ap' : /作者|简介|诗人/.test(h) ? 'bio' : null;
const push = (o, k, t) => { t = PLAIN(t); if (t && !(o[k] || '').includes(t)) o[k] = o[k] ? o[k] + '\n\n' + t : t; };

function gushiwen(doc, url) {
  const q = s => doc.querySelector(s), r = { sections: {} };
  if (/mingju\/juv_/.test(url)) {
    r.quote = q('#sonsyuanwen h1, .sons h1')?.textContent.trim() || '';
    const a = [...doc.querySelectorAll('a[href*="shiwenv_"]')][0]; if (a) r.followUrl = new URL(a.getAttribute('href'), url).href;
  }
  const box = q('[id^="zhengwen"]') || q('.sons'); if (!box) return null;
  const cs = box.querySelector('.contson'); if (!cs) return r.followUrl ? r : null;
  const src = box.querySelector('.source'); const title = (box.querySelector('h1') || src?.querySelector('a[href*="shiwenv_"]') || box.querySelector('b'))?.textContent.trim() || '';
  r.title = title.replace(/^《|》$/g, '').replace(/原文$/, '');
  r.author = src?.querySelector('a[href*="authorv"]')?.textContent.trim() || '';
  r.dynasty = normDynasty((/[〔\[（(]([^〕\]）)]+)[〕\]）)]/.exec(src?.textContent || '') || /出自([^\s《》]{1,4}代)/.exec(q('#sonsyuanwen')?.textContent || '') || [])[1]);
  const [pre, body] = splitPreface(clean(textOf(cs))); r.pre = pre; r.text = reflow(body);
  const seen = new Set();
  // 每一栏的标题在 .contyishang 里，正文有时在它里面，有时在旁边，所以按整块 .sons 取。
  // 长文有两份：一份截断的，带“展开阅读全文”；一份完整的，藏在页面里。只要完整的。
  const blocks = [...doc.querySelectorAll('.contyishang')].map(b => b.closest('.sons') || b).filter(b => !/展开阅读全文/.test(b.textContent));
  for (const b of new Set(blocks)) {
    const h = b.querySelector('h2')?.textContent.trim() || ''; if (!h || seen.has(h)) continue; seen.add(h);
    const t = textOf(b).replace(h, '').replace(/收起\s*$/, '').trim(); if (!t) continue;
    if (/译文/.test(h) && /注释/.test(h)) { const m = t.split(/\n?\s*注释\s*\n/); push(r.sections, 'tr', m[0].replace(/^\s*译文\s*/, '')); if (m[1]) push(r.sections, 'an', m.slice(1).join('\n')); }
    else { const k = secKey(h); if (k) push(r.sections, k, t.replace(/^\s*(译文|注释)\s*\n/, '')); }
  }
  for (const s of doc.querySelectorAll('.sonspic, .sons')) { const a = s.querySelector('a[href*="authorv"] b, p b'); if (a && r.author && a.textContent.trim() === r.author && !s.querySelector('.contson')) { const t = textOf(s).replace(/►[\s\S]*$/, '').split('\n').filter(l => l.length > 20)[0]; if (t) r.bio = t; break; } }
  r.webTags = [...(box.closest('.sons')?.querySelectorAll('.tag a') || [])].map(a => a.textContent.trim());
  r.site = '古诗文网'; return r;
}

function baike(doc) {
  const els = [...doc.querySelectorAll('[data-tag="paragraph"],[data-tag="header"]')]; if (!els.length) return null;
  const r = { sections: {}, site: '百度百科' }; const info = {};
  for (const dt of doc.querySelectorAll('dt')) { const k = dt.textContent.replace(/[\s\u00a0\u3000]/g, ''), v = dt.nextElementSibling?.textContent.replace(/\[[\d\-, ]+\]/g, '').trim(); if (v) info[k] ??= v; }
  r.title = (doc.querySelector('h1')?.textContent || doc.title).replace(/_百度百科.*$/, '').replace(/（[^）]*）$/, '').trim();
  r.author = (info['作者'] || info['原作者'] || '').split(/[、，\s（(]/)[0];
  const era = info['创作年代'] || info['作品年代'] || info['朝代'] || ''; r.dynasty = Object.keys(DYNASTY_ALIAS).filter(k => k.length > 1 && era.includes(k)).map(k => DYNASTY_ALIAS[k])[0] || '';
  let key = 'sum'; const buf = {};
  for (const e of els) {
    const t = e.textContent.replace(/\[[\d\-,，\s]+\]/g, '').replace(/播报|编辑/g, m => e.dataset?.tag === 'header' || e.getAttribute('data-tag') === 'header' ? '' : m).trim(); if (!t) continue;
    if (e.getAttribute('data-tag') === 'header') { key = /原文|全文|正文|作品内容|诗词内容/.test(t) ? 'text' : secKey(t) || (+e.getAttribute('data-level') > 1 ? key : 'other'); continue; }
    (buf[key] ||= []).push(textOf(e).replace(/\[[\d\-,，\s]+\]/g, '').trim());
  }
  let ls = unmark((buf.text || []).join('\n')).split('\n').map(clean).map(s => s.trim()).filter(Boolean);
  const bare = s => s.replace(/[^\u4e00-\u9fff]/g, ''); const tt = bare(r.title);
  ls = ls.filter(l => !/^按[：:]|^注[：:]|版本|一作/.test(l) && bare(l) !== tt && !(/^《.*》$/.test(l) && bare(l).includes(tt)) && !(bare(l).length <= tt.length + 4 && !/[，。]/.test(l) && (tt.includes(bare(l)) || bare(l).includes(tt))));
  const many = suite(ls, reflow), [pre, body] = splitPreface(ls.join('\n')); Object.assign(r, many || { pre, text: reflow(body) });
  for (const k of ['tr', 'an', 'bg', 'ap', 'cm', 'bio']) if (buf[k]) r.sections[k] = clean(buf[k].slice(0, 40).join('\n'));
  if (r.sections.bio) { r.bio = r.sections.bio.split('\n').filter(l => l.length > 14 || /[，。]/.test(l)).join('\n'); /* 不要图片下面的人名 */ delete r.sections.bio; }
  if (r.author.length > 6 && !AUTHOR_MAP.has(r.author)) r.author = '';
  return r.text ? r : null;
}

function guessAuthor(str) { for (const a of AUTHOR_MAP.keys()) if (a !== '佚名' && a.length > 1 && str.includes(a)) return a; return ''; }
function generic(doc, url) {
  const title0 = t2s(doc.title || ''); const r = { sections: {}, site: new URL(url).hostname.replace(/^www\./, '') };
  const cands = [];
  for (const el of doc.querySelectorAll('div,td,p,article,section,blockquote,pre,center')) {
    if (el.querySelectorAll('*').length > 400) continue; const t = textOf(el); const h = [...t].filter(isHan).length, la = (t.match(/[a-z]/gi) || []).length; if (h + la / 4 < 16 || h > 6000) continue;
    const ls = t.split('\n').map(s => s.trim()).filter(Boolean); const links = [...el.querySelectorAll('a')].reduce((a, x) => a + x.textContent.trim().length, 0);
    const cl = clean(t).split(/[，。？！；\n]/).map(x => [...x].filter(isHan).length).filter(Boolean); const reg = cl.filter(n => n === 5 || n === 7).length / (cl.length || 1);
    const shortL = ls.filter(l => l.length <= 26).length / ls.length; const verse = reg * 3 + (ls.length >= 4 ? shortL * 1.8 : 0);
    const cls = /content|poem|shici|text|article|body|contson|yuanwen/i.test((el.className || '') + ' ' + (el.id || '')) ? .5 : 0;
    cands.push({ el, t, s: verse + cls + Math.min(1, h / 120) - links / Math.max(1, t.length) * 4 - (/版权|登录|首页|上一|下一|评论|Copyright/.test(t) ? 1.2 : 0) });
  }
  cands.sort((a, b) => b.s - a.s || a.t.length - b.t.length); const best = cands[0]; if (!best || best.s < 1.2) return null;
  r.title = (doc.querySelector('h1')?.textContent.trim() || title0.split(/[_|｜\-—–]/)[0]).replace(/原文.*$|翻译.*$|^《|》.*$/g, '').replace(/\s+/g, '').trim();
  r.author = guessAuthor(title0) || guessAuthor(t2s(textOf(doc.body || doc.documentElement)).slice(0, 600));
  if (!r.author) r.author = /^\s*(?:作者|诗人)[：:]\s*(?:[〔\[（(【]?(?:先秦|两汉|魏晋|南北朝|唐|五代|宋|金|元|明|清|近现代|现代)[代朝]?[〕\]）)】]?[·•\s]*)?([\u4e00-\u9fff·]{2,8})\s*$/m.exec(t2s(textOf(doc.body || doc.documentElement)))?.[1] || '';
  if (/huhaitai\.com/.test(url)) { r.author = '海子'; r.title = title0.replace(/\s/g, ''); r.site = '海子诗全编'; }
  r.dynasty = AUTHOR_MAP.get(r.author)?.dynasty || normDynasty((/(先秦|两汉|魏晋|南北朝|唐代|宋代|元代|明代|清代|近现代)/.exec(title0) || [])[1]);
  let body = best.t.split('\n'); const drop = l => { const t = l.replace(/\s/g, ''); return [r.title, `《${r.title}》`, r.author].includes(t) || /^(作者|朝代|年代|诗人|体裁|出处|来源)[：:]/.test(t) || (r.author && t.length < 14 && !/[，。？！；]/.test(t) && t.replace(/[〔〕\[\]［］()（）【】·•：:]/g, '').replace(/^(先秦|两汉|魏晋|南北朝|唐|五代|宋|金|元|明|清|近现代|现代|当代)[代朝]?/, '') === r.author); }; while (body.length && (drop(body[0]) || !body[0])) body.shift();
  r.text = reflow(body.join('\n'));
  for (const h of doc.querySelectorAll('h2,h3,h4,strong,dt')) { const k = secKey(h.textContent.trim()); if (!k || k === 'bio' || h.textContent.length > 16) continue; const box = h.nextElementSibling || h.parentElement?.nextElementSibling; const t = box && textOf(box); if (t && t.length > 15 && t.length < 6000) push(r.sections, k, t); }
  return r;
}
export function extract(doc, url) {
  const host = new URL(url).hostname; let r = null;
  if (/gushiwen\.cn|guwendao\.net/.test(host)) r = gushiwen(doc, url);
  else if (/baike\.baidu\.com/.test(host)) r = baike(doc);
  r ||= generic(doc, url); if (!r) return null;
  if (r.title) r.title = r.title.replace(/\s+/g, ' '); r.author = t2s(r.author || ''); r.url = url; return r;
}
// 朝代须带括号、分隔符或单独成词，免得把《唐多令》《清平乐》的首字当成朝代
const DYN = '先秦|西汉|东汉|两汉|汉|三国|曹魏|西晋|东晋|魏晋|南朝|北朝|南北朝|隋|初唐|盛唐|中唐|晚唐|唐|五代|南唐|北宋|南宋|宋|金|元|明|清|近现代|现代|当代';
const DYN_RE = new RegExp(`[〔\\[（(【]\\s*(${DYN})[代朝]?\\s*[〕\\]）)】]|(?:^|\\s)(${DYN})[代朝]?\\s*(?:[·•:：.]|\\s|$)`);
// 从百度百科整页复制来的文字：扔掉导航、目录和页脚，把信息栏里的题目、作者放到最前面。别处来的原样返回
export function unpage(raw) {
  const t = String(raw || '').replace(/\r/g, ''), at = /(?:^|\n)(?:作品|诗词|诗歌)?(?:原文|全文)\s*\n?\s*播报/.exec(t); if (!at) return raw;
  const top = t.slice(0, at.index), val = k => (new RegExp(`(?:^|\\n)${k}\\s*\\n\\s*(.+)`).exec(top) || [])[1]?.replace(/\[[\d\-, ]+\]/g, '').trim() || '';
  const title = val('作品名称').replace(/^《|》$/g, ''), author = val('作\\s*者').split(/[、，\s（(]/)[0], era = val('创作年代') || val('朝代');
  const body = t.slice(at.index).replace(/\n(?:新手上路|词条图册|学术论文|参考资料)\s*\n[\s\S]*$/, '').split('\n').filter(l => !author || l.trim() !== author);
  return [...(title || author ? [title && `题目：${title}`, author && `作者：${author}${era ? `（${era}）` : ''}`].filter(Boolean) : [top]), ...body].join('\n'); // 没有信息栏，说明前面几行就是题目和作者
}
const MULTI = /[。？！].*[。？！]/; // 一行里不止一句
// 直接粘贴的文字：识别题目、作者、朝代、正文
export function parsePasted(raw) {
  // “静夜思 李白 床前明月光，……”挤在一行里：题目、作者先拆出来
  raw = raw.replace(/^\s*(\S{1,20})[ \u3000]+(?:[〔\[（(]\S{1,3}[〕\]）)][ \u3000]*)?(\S{2,5})[ \u3000]*((?:[〔\[（(]\S{1,3}[〕\]）)])?)[ \u3000]+(?=\S{2,}[，。？！；])/, (m, a, b, c) => AUTHOR_MAP.has(t2s(b)) ? `${a}\n${b}${c}\n` : m);
  const ls = raw.replace(/\r/g, '').split('\n').map(l => l.replace(/^[\s\u3000*•·]+|[\s\u3000]+$/g, '')); while (ls.length && !ls[0]) ls.shift(); while (ls.length && !ls[ls.length - 1]) ls.pop();
  const r = { title: '', author: '', dynasty: '', sections: {}, site: '' }; const verse = l => /[，。？！；]/.test(l) || l.length > 22; let i = 0;
  while (i < Math.min(4, ls.length)) {
    const l = ls[i]; if (!l) { i++; continue; } if (verse(l)) break;
    if (i > 0 && !r.title && !r.author && ls.slice(i).filter(Boolean).length < 3) break;
    const m = l.replace(/^[—\-–\s]+/, ''); const bk = /《\s*([^》]+?)\s*》/.exec(m); let rest = m; if (bk) { r.title = bk[1].replace(/\s+/g, ''); rest = m.replace(bk[0], ' '); }
    const dy = DYN_RE.exec(rest); let au = rest;
    if (dy) { r.dynasty = normDynasty(dy[1] || dy[2]); au = rest.replace(dy[0], ' '); }
    const words = au.replace(/[·•:：,，.]/g, ' ').split(/\s+/).filter(Boolean); const known = words.find(w => AUTHOR_MAP.has(t2s(w)));
    if (known) { r.author = t2s(known); const o = words.filter(w => w !== known).join(''); if (!r.title && o) r.title = o; }
    else if (r.title && !r.author && words.length === 1 && words[0].length <= 4) r.author = words[0]; else if (!r.title && words.length) r.title = au.replace(/\s+/g, ' ').trim(); else if (!words.length || bk) { } else break;
    i++;
  }
  const rest = ls.slice(i).join('\n').trim(); r.text = unmark(rest || raw.trim()); const many = suite(r.text.split('\n'), t => MULTI.test(t.split('\n')[0]) ? reflow(t) : t); if (many) Object.assign(r, many); if (!rest) { r.title = ''; r.author = ''; }
  if (!many && MULTI.test(r.text.split('\n')[0])) r.text = reflow(r.text);
  if (r.author && !r.dynasty) r.dynasty = AUTHOR_MAP.get(r.author)?.dynasty || '';
  return r;
}
