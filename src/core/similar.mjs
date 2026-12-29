// 相近的诗：情感最重，其次题材、风格、共同的意象。
const share = (a, b) => a.filter(x => b.includes(x));
let df = null, dfFor = null;
function rarity(poems) { if (dfFor === poems.length) return df; df = {}; for (const p of poems) for (const w of p.images) df[w] = (df[w] || 0) + 1; dfFor = poems.length; return df; }
export function suggest(poem, poems, { limit = 5, min = 6 } = {}) {
  const f = rarity(poems), idf = w => Math.log((poems.length + 1) / (f[w] || 1)), out = [];
  for (const p of poems) {
    if (p.id === poem.id) continue; const m = share(poem.moods, p.moods); if (!m.length) continue;
    const t = share(poem.themes, p.themes), s = share(poem.styles, p.styles); if (!t.length && !s.length) continue; const i = share(poem.images, p.images), w = share(poem.times, p.times);
    let v = m.length * 2.2 + (poem.moods[0] === p.moods[0] ? 1 : 0) + t.length * 2 + (poem.themes[0] === p.themes[0] ? .8 : 0) + s.length * 1.2 + (poem.styles[0] === p.styles[0] ? .5 : 0) + w.length * .8 + Math.min(3, i.reduce((x, k) => x + idf(k), 0) * .4) + p.fame * .5;
    if (p.author === poem.author) v -= 1.5; // 同一位诗人的另外列
    if (v >= min) out.push({ p, v, m, t, s, i });
  }
  const seen = {}; return out.sort((a, b) => b.v - a.v).filter(x => (seen[x.p.author] = (seen[x.p.author] || 0) + 1) <= 2).slice(0, limit).map(({ p, m, t, i }) => ({ poem: p, why: [t.length && `同写${t.join('、')}`, `都有${m.join('、')}`, i.length && `都写到${i.sort((x, y) => idf(y) - idf(x)).slice(0, 2).join('、')}`].filter(Boolean).join('，') }));
}
