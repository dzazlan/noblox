import { makeLevel, checkLevel, MAX_LEVEL } from '../src/paint/gen.js';
let bad = 0;
for (let n = 1; n <= MAX_LEVEL; n++) {
  const L = makeLevel(n), r = checkLevel(L);
  if (!r.ok || L.brushes.length < 3 || !L.smudges.length) { bad++; console.log('level', n, JSON.stringify(r), 'brushes', L.brushes.length, 'smudges', L.smudges.length); }
}
const L = makeLevel(1); console.log(L.map.join('\n')); console.log(JSON.stringify({ b: L.buckets, br: L.brushes, s: L.smudges, d: L.doors }));
console.log(bad ? `${bad} BAD levels` : `all ${MAX_LEVEL} levels can be finished`);
process.exit(bad ? 1 : 0);
