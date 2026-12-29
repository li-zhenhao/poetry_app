import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { MOOD_COLOR } from '../core/taxonomy.mjs';

const PATHS = {
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.2 16.2 21 21', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6 6 18', back: 'M14.5 5 7.5 12l7 7', fwd: 'M9.5 5l7 7-7 7',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM9 14.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z',
  wall: 'M3 4h18M6 4v13M6 17h0M10.5 4v9M15 4v15M19 4v11', list: 'M4 6h16M4 12h16M4 18h16', quotes: 'M5 5v14M9 7h11M9 12h11M9 17h7',
  edit: 'M4 20h4L19 9l-4-4L4 16v4z', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', out: 'M8 5H5v14h14v-3M13 5h6v6M19 5l-9 9',
  star: 'M12 4l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z', down: 'M6 9l6 6 6-6', check: 'M5 12.5l4.5 4.5L19 7.5', net: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', copy: 'M9 9h10v10H9zM5 15V5h10', note: 'M5 5h14v10l-4 4H5zM15 19v-4h4', more: 'M6 12h.01M12 12h.01M18 12h.01', send: 'M4 12h13M12 6l6 6-6 6M4 5v14', shuffle: 'M4 7h3l9 10h4M4 17h3l3-3.4M13 9.5 16 7h4M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5', bold: 'M8 5h5a3.4 3.4 0 0 1 0 6.8H8zM8 11.8h6a3.6 3.6 0 0 1 0 7.2H8z', sense: 'M4 6h16M4 10h9M4 15h16M4 19h9'
};
// 快捷键的写法：Mac 上是 ⌘[，别的电脑上是 Ctrl+[
export const keyName = k => (document.documentElement.dataset.platform === 'darwin' ? '⌘' : 'Ctrl+') + k;
export const Icon = ({ n, size = 18, fill }) => <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={PATHS[n]} /></svg>;
export const Btn = ({ icon, children, label, class: c = '', fill, ...p }) => <button type="button" class={`btn ${icon && !children ? 'only' : ''} ${c}`} title={label} aria-label={children ? undefined : label} {...p}>{icon && <Icon n={icon} size={children ? 16 : 18} fill={fill} />}{children}</button>;
export const moodVar = m => ({ '--mood': MOOD_COLOR[m] || '#7d8a8f' });
export const Dot = ({ mood }) => <i class="dot" style={moodVar(mood)} />;

// 一对按钮：取消，和要做的事。对话框的底栏用 Pair，正文里用 Acts
export const Pair = ({ onNo, onYes, yes = '保存', off }) => <><button type="button" class="btn" onClick={onNo}>取消</button><button type="button" class="btn pri" disabled={off} onClick={onYes}>{yes}</button></>;
export const Acts = p => <div class="acts"><Pair {...p} /></div>;
// 几选一的分段按钮
export const Seg = ({ label, options, value, onPick }) => <div class="seg" role="group" aria-label={label}>{options.map(([k, n]) => <button key={k} type="button" class={k === value ? 'on' : ''} aria-pressed={k === value} onClick={() => onPick(k)}>{n}</button>)}</div>;

export function Dialog({ title, onClose, children, wide, foot }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.open && d.close(); }, []);
  return <dialog ref={ref} class={wide ? 'wide' : ''} onCancel={e => { e.preventDefault(); onClose(); }} onMouseDown={e => { if (e.target === ref.current) onClose(); }}>
    <div class="dlg"><header><h2>{title}</h2><Btn icon="x" label="关闭" onClick={onClose} /></header><div class="dlg-body">{children}</div>{foot && <footer>{foot}</footer>}</div>
  </dialog>;
}

// 删之前的问话，出在按钮旁边。一打开先停在“取消”上，按回车、按 Esc、点别处都不会删
export function Ask({ a, onClose }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const d = ref.current; d.showModal(); const { width: w, height: h } = d.getBoundingClientRect(), m = 10, { at } = a;
    d.style.left = Math.max(m, Math.min(innerWidth - w - m, at.x)) + 'px'; d.style.top = (at.bottom + 8 + h > innerHeight - m ? Math.max(m, at.top - h - 8) : at.bottom + 8) + 'px';
    return () => d.open && d.close();
  }, []);
  return <dialog ref={ref} class="ask" role="alertdialog" aria-label={a.text} onCancel={e => { e.preventDefault(); onClose(); }} onMouseDown={e => { if (e.target === ref.current) onClose(); }}>
    <div><b>{a.text}</b>{a.note && <p>{a.note}</p>}<div class="acts"><button type="button" class="btn" onClick={() => onClose()}>取消</button><button type="button" class="btn del" onClick={() => { onClose(); a.run(); }}>{a.yes}</button></div></div>
  </dialog>;
}

export function AutoText({ value, onInput, min = 3, ...p }) {
  const ref = useRef(); const fit = () => { const t = ref.current; t.style.height = 'auto'; t.style.height = Math.max(min * 26 + 18, t.scrollHeight + 2) + 'px'; };
  useLayoutEffect(fit, [value]);
  return <textarea ref={ref} value={value} onInput={e => { onInput(e.currentTarget.value); fit(); }} {...p} />;
}

// 浮在页面上的小面板，点别处或按 Esc 关闭
export function Pop({ at, onClose, children, class: c = '', keep }) {
  const ref = useRef(); const [pos, setPos] = useState({ left: -9999, top: 0 });
  useLayoutEffect(() => {
    const b = ref.current.getBoundingClientRect(), m = 10; const left = Math.min(innerWidth - b.width - m, Math.max(m, at.x - (at.start ? 0 : b.width / 2)));
    let top = at.above ? at.top - b.height - 8 : at.bottom + 6; if (at.above && top < 8) top = at.bottom + 8; if (top + b.height > innerHeight - m) top = keep ? at.bottom + 6 : Math.max(58, at.top - b.height - 6);
    setPos({ left, top });
  }, [at]);
  useEffect(() => {
    const out = e => { if (!ref.current?.contains(e.target) && !(keep?.current && e.target.closest?.('.fbtn') && keep.current.contains(e.target))) onClose(); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    const t = setTimeout(() => addEventListener('mousedown', out)); addEventListener('keydown', key, true);
    return () => { clearTimeout(t); removeEventListener('mousedown', out); removeEventListener('keydown', key, true); };
  }, []);
  return <div ref={ref} class={`pop ${c}`} style={pos}>{children}</div>;
}
export const under = el => { const r = el.getBoundingClientRect(); return { x: r.left, start: true, top: r.top, bottom: r.bottom }; };

// 输入时给出候选的选择框
export function Picker({ options, onPick, placeholder, allowNew, mood, hints = {} }) {
  const [q, setQ] = useState(''), [i, setI] = useState(0); const ref = useRef(); useEffect(() => ref.current.focus(), []);
  const list = options.filter(o => o.includes(q.trim())); const canNew = allowNew && q.trim() && !options.includes(q.trim());
  const all = canNew ? [...list, q.trim()] : list;
  const key = e => { if (e.isComposing) return; if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(all.length - 1, i + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)); } else if (e.key === 'Enter' && all[i]) { e.preventDefault(); onPick(all[i]); } };
  return <div class={`picker ${Object.keys(hints).length ? 'wide' : ''}`}><input ref={ref} value={q} placeholder={placeholder} onInput={e => { setQ(e.currentTarget.value); setI(0); }} onKeyDown={key} />
    <ul>{all.map((o, j) => <li key={o}><button type="button" class={j === i ? 'on' : ''} onMouseEnter={() => setI(j)} onClick={() => onPick(o)}>{mood && <Dot mood={o} />}{canNew && j === all.length - 1 ? `新建“${o}”` : o}{hints[o] && <small>{hints[o]}</small>}</button></li>)}{!all.length && <li class="none">没有可选项</li>}</ul></div>;
}
