// Shared rules about tiles – used by the game, the mouse AI and the level checker.
import { PLATFORM_H } from './levels.js';

export const tileAt = (lvl, x, z) => (z < 0 || z >= lvl.map.length || x < 0 || x >= lvl.map[0].length) ? '#' : lvl.map[z][x];

export const inZone = (lvl, x, z, kind) =>
  (lvl.zones || []).some(q => q.kind === kind && x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1);

export const tileHeight = ch => PLATFORM_H[ch] ?? 0;

/** Can the player stand on / walk through this tile given current progress? */
export function playerPassable(lvl, st, x, z) {
  const c = tileAt(lvl, x, z);
  const k = `${x},${z}`;
  switch (c) {
    case '.': case 'z': case 'v': case '1': case '2': case '3': case 'o': case 'H': return true;
    case 'P': return st.flags.has('plank:' + pitGroupId(lvl, x, z));
    case 'R': case 'G': case 'B': case 'Y': case 'U': case 'K': case 'E': case 'X': case 'Q': return st.opened.has(k);
    default: return false;
  }
}

/** Mouse can only walk plain floor and opened doors – never safe rooms, vents, goo, pits or platforms. */
export function mousePassable(lvl, st, x, z) {
  const c = tileAt(lvl, x, z);
  if (c === '.') return true;
  if ('RGBYUKEX'.includes(c) && c !== '' ) return st.opened.has(`${x},${z}`);
  return false;
}

/** All pit tiles connected to (x,z) share one id: the top-left tile of the group. */
const pitCache = new WeakMap();
export function pitGroupId(lvl, x, z) {
  let m = pitCache.get(lvl);
  if (!m) { m = new Map(); pitCache.set(lvl, m); }
  const key = `${x},${z}`;
  if (m.has(key)) return m.get(key);
  const seen = []; const stack = [[x, z]]; const vis = new Set([key]);
  while (stack.length) {
    const [a, b] = stack.pop(); seen.push([a, b]);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = `${a + dx},${b + dz}`;
      if (!vis.has(n) && tileAt(lvl, a + dx, b + dz) === 'P') { vis.add(n); stack.push([a + dx, b + dz]); }
    }
  }
  seen.sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  const id = `${seen[0][0]},${seen[0][1]}`;
  for (const [a, b] of seen) m.set(`${a},${b}`, id);
  return id;
}
export function pitGroupTiles(lvl, id) {
  const out = [];
  lvl.map.forEach((row, z) => [...row].forEach((c, x) => { if (c === 'P' && pitGroupId(lvl, x, z) === id) out.push([x, z]); }));
  return out;
}

/** Is the exit gate allowed to open? */
export function exitReady(lvl, st) {
  return st.cheese.size >= lvl.cheeseNeeded && lvl.exitNeeds.every(f => st.flags.has(f));
}

export function newState() {
  return {
    cheese: new Set(), items: new Set(), opened: new Set(), flags: new Set(),
    taken: new Set(), cluesSeen: new Set(), searched: new Set(), checkpoint: null, done: false,
  };
}
