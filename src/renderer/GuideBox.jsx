// 带灰字指南的输入框。框空着时右下角有“复制提问”：复制的是给 AI 看的完整格式，框里只写几行短的。
import { useRef } from 'preact/hooks';
import { toast } from './state.js';
import { AutoText, Icon } from './ui.jsx';

export const NOT_REPLY = '这是给 AI 的提问，请粘贴 AI 的回答。';
export const copyAsk = async ask => { await navigator.clipboard.writeText(ask); toast('已复制。粘贴给任意 AI，再把回答完整粘贴回来'); };
export function GuideBox({ value, onInput, tip, ask, onEnter, label, min = 7 }) {
  const box = useRef();
  return <div class="gbox" ref={box}>
    <AutoText class="drop" min={min} autoFocus aria-label={label} placeholder={tip.filter(Boolean).join('\n')} value={value} onInput={onInput} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onEnter?.(); }} />
    {!value && ask && <button type="button" class="btn gcopy" onClick={async () => { await copyAsk(ask); box.current?.querySelector('textarea').focus(); }}><Icon n="copy" size={15} />复制提问</button>}
  </div>;
}
