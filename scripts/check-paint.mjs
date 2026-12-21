import { makeLevel, makeChapter, checkLevel, MAX_LEVEL, CHAPTERS } from '../src/paint/gen.js';
let bad = 0;
for (let n = 1; n <= MAX_LEVEL; n++) {
  const L = makeLevel(n), r = checkLevel(L);
  if (!r.ok || L.brushes.length < 3 || !L.smudges.length) { bad++; console.log('level', n, JSON.stringify(r), 'brushes', L.brushes.length, 'smudges', L.smudges.length); }
}
for (const c of CHAPTERS) { const L = makeChapter(c.id); const r = checkLevel(L); if (!r.ok) bad++; console.log(`chapter ${c.id} ${c.name}: ${L.W}x${L.H}, ${L.buckets.length} colours, tools ${L.tools.map(t => t.tool).join('+')}, ${L.brushes.length} brushes, ${L.smudges.length} smudges, gates ${L.gates}/${c.gates.length} →`, r.ok ? 'OK' : JSON.stringify(r)); }
const L = makeChapter(1); console.log(L.map.join('\n')); console.log(JSON.stringify({ b: L.buckets, br: L.brushes, s: L.smudges, d: L.doors }));
console.log(bad ? `${bad} BAD levels` : `all ${MAX_LEVEL} levels can be finished`);
process.exit(bad ? 1 : 0);
