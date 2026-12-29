import { Converter } from 'opencc-js/t2cn';
let conv; // 字表较大，第一次用到时才建
export const t2s = s => s ? (conv ||= Converter({ from: 't', to: 'cn' }))(s) : '';
const HAN = /[\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{3ffff}]/u;
export const isHan = c => HAN.test(c);
// 检索用：转简体、去标点空格、小写
export const norm = s => t2s(String(s || '')).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export const isHeading = l => /^【.*】$/.test(l.trim());
// 组诗里单独一行的“其一”“【其二】”，返回“其一”；不是就返回空
export const nth = l => (/^[【〔]?(其[一二三四五六七八九十]+)[】〕]?$/.exec(l.trim()) || [])[1] || '';
export const lines = text => (text || '').split('\n').map(l => l.trim());
export const bodyLines = text => lines(text).filter(l => l && !isHeading(l));
export const clauses = text => bodyLines(text).join('\n').split(/[，。？！；：,.?!;:\n]+/).map(c => [...c].filter(isHan).join('')).filter(Boolean);
export const hanCount = text => [...bodyLines(text).join('')].filter(isHan).length;
export const firstLine = text => (bodyLines(text)[0] || '');
export const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID().slice(0, 13) : Math.random().toString(36).slice(2, 12));
export const splitTitle = t => { const m = /^([^·・]{2,7})[·・](.+)$/.exec(t || ''); return m ? [m[1], m[2]] : [t || '', '']; };
// 认是不是同一首。诗的对象从不就地改动，算过一次就记着
const keys = new WeakMap();
export const poemKey = p => { let k = keys.get(p); if (k === undefined) keys.set(p, k = norm(p.author) + '|' + (norm(firstLine(p.text)).slice(0, 10) || norm(p.title))); return k; };
export const ymd = (sep = '', d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join(sep);
