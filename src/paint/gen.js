// Paint Pals – seeded maze generator. Pure logic (no three.js) so levels can be checked in node.
// A grey maze whose doors open in a colour chain: the red bucket opens the red door, behind which is
// the orange bucket for the orange door, and so on. Brushes hide in dead ends; all brushes open the
// rainbow exit. Painted walls (hiding spots) only use colours you can already have in that part.

export const COLORS = [
  { id: 'red',    name: 'Red',    hex: '#ff4b4b', door: 'R', wall: 'r', emoji: '🔴' },
  { id: 'orange', name: 'Orange', hex: '#ff9a2a', door: 'O', wall: 'o', emoji: '🟠' },
  { id: 'yellow', name: 'Yellow', hex: '#ffd93a', door: 'Y', wall: 'y', emoji: '🟡' },
  { id: 'green',  name: 'Green',  hex: '#4fd16a', door: 'G', wall: 'g', emoji: '🟢' },
  { id: 'blue',   name: 'Blue',   hex: '#3a9bff', door: 'B', wall: 'b', emoji: '🔵' },
  { id: 'purple', name: 'Purple', hex: '#a35cff', door: 'P', wall: 'p', emoji: '🟣' },
];
export const DOOR_CH = COLORS.map(c => c.door).join('');
export const WALL_CH = COLORS.map(c => c.wall).join('');
export const MAX_LEVEL = 40;

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function levelInfo(n) {
  return {
    cw: Math.min(5 + Math.floor(n * 0.45), 13),
    ch: Math.min(4 + Math.floor(n * 0.35), 10),
    doors: Math.min(1 + Math.floor(n / 2), 6),
    brushes: Math.min(3 + Math.floor(n / 2), 10),
    smudges: n >= 12 ? 2 : 1,
    smudgeSpeed: Math.min(4.4 + n * 0.08, 6.6),
  };
}

export function makeLevel(n) {
  const R = rng(n * 7919 + 13);
  const pick = a => a[Math.floor(R() * a.length)];
  const info = levelInfo(n);
  const { cw, ch } = info;
  const W = cw * 2 + 1, H = ch * 2 + 1;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const T = (cx, cy) => [cx * 2 + 1, cy * 2 + 1];
  const key = (cx, cy) => cy * cw + cx;
  // 1) perfect maze (depth-first)
  const adj = Array.from({ length: cw * ch }, () => []);
  const seen = new Set([0]); const stack = [[0, 0]];
  g[1][1] = '.';
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < cw && y < ch && !seen.has(key(x, y)));
    if (!nb.length) { stack.pop(); continue; }
    const [nx, ny] = pick(nb);
    seen.add(key(nx, ny)); adj[key(cx, cy)].push(key(nx, ny)); adj[key(nx, ny)].push(key(cx, cy));
    const [ax, ay] = T(cx, cy), [bx, by] = T(nx, ny);
    g[by][bx] = '.'; g[(ay + by) / 2][(ax + bx) / 2] = '.';
    stack.push([nx, ny]);
  }
  // 2) tree distances from the start; the exit is the farthest cell
  const dist = new Array(cw * ch).fill(-1), par = new Array(cw * ch).fill(-1);
  dist[0] = 0; const q = [0];
  while (q.length) { const c = q.shift(); for (const d of adj[c]) if (dist[d] < 0) { dist[d] = dist[c] + 1; par[d] = c; q.push(d); } }
  let exit = 0; dist.forEach((d, i) => { if (d > dist[exit]) exit = i; });
  const path = []; for (let c = exit; c >= 0; c = par[c]) path.unshift(c);
  // 3) colour doors spaced along the main path
  const k = Math.min(info.doors, Math.max(1, Math.floor((path.length - 1) / 3)));
  const doorEdges = new Map(); // "a-b" -> colour index
  const doorTiles = [];
  for (let i = 0; i < k; i++) {
    const at = Math.max(1, Math.min(path.length - 1, Math.round((i + 1) * (path.length - 1) / (k + 1))));
    const a = path[at - 1], b = path[at];
    doorEdges.set(`${Math.min(a, b)}-${Math.max(a, b)}`, i);
    const [ax, ay] = T(a % cw, Math.floor(a / cw)), [bx, by] = T(b % cw, Math.floor(b / cw));
    const dx = (ax + bx) / 2, dy = (ay + by) / 2;
    g[dy][dx] = COLORS[i].door; doorTiles.push({ x: dx, z: dy, color: i });
  }
  // 4) regions: how many doors you pass to reach each cell
  const region = new Array(cw * ch).fill(-1); region[0] = 0; const q2 = [0];
  while (q2.length) { const c = q2.shift(); for (const d of adj[c]) if (region[d] < 0) { region[d] = region[c] + (doorEdges.has(`${Math.min(c, d)}-${Math.max(c, d)}`) ? 1 : 0); q2.push(d); } }
  const deadEnds = []; for (let i = 0; i < cw * ch; i++) if (adj[i].length === 1 && i !== 0 && i !== exit) deadEnds.push(i);
  // 5) loops inside a region (never around a door) so there is always a way round the smudge
  const loops = Math.floor(cw * ch * 0.18);
  for (let tries = 0, made = 0; tries < loops * 20 && made < loops; tries++) {
    const cx = Math.floor(R() * cw), cy = Math.floor(R() * ch), horiz = R() < 0.5;
    const nx = cx + (horiz ? 1 : 0), ny = cy + (horiz ? 0 : 1);
    if (nx >= cw || ny >= ch) continue;
    const a = key(cx, cy), b = key(nx, ny);
    if (region[a] !== region[b] || adj[a].includes(b)) continue;
    const [ax, ay] = T(cx, cy), [bx, by] = T(nx, ny);
    g[(ay + by) / 2][(ax + bx) / 2] = '.'; made++;
  }
  // 6) buckets: colour i lives in region i (before door i)
  const used = new Set([0, exit]);
  const cellIn = (r, prefer) => {
    const opts = prefer.filter(c => region[c] === r && !used.has(c));
    const any = [...Array(cw * ch).keys()].filter(c => region[c] === r && !used.has(c));
    const c = opts.length ? pick(opts) : any.length ? pick(any) : null;
    if (c !== null) used.add(c);
    return c;
  };
  const buckets = [];
  for (let i = 0; i < k; i++) { const c = cellIn(i, deadEnds); const [x, z] = T(c % cw, Math.floor(c / cw)); buckets.push({ x, z, color: i }); }
  // 7) brushes spread over all regions, in dead ends where possible
  const brushes = [];
  for (let i = 0; i < info.brushes; i++) {
    const c = cellIn(i % (k + 1), deadEnds) ?? cellIn(Math.floor(R() * (k + 1)), deadEnds);
    if (c === null) continue;
    const [x, z] = T(c % cw, Math.floor(c / cw)); brushes.push({ x, z });
  }
  // 8) smudge start: farthest cell in region 1 (behind the first door), so the first part is calm
  const smudges = [];
  for (let s = 0; s < info.smudges; s++) {
    const r = Math.min(k, 1 + s);
    let best = -1; for (let i = 0; i < cw * ch; i++) if (region[i] === r && !used.has(i) && (best < 0 || dist[i] > dist[best] - (s ? 3 : 0))) best = i;
    if (best < 0) continue; used.add(best);
    const [x, z] = T(best % cw, Math.floor(best / cw)); smudges.push({ x, z });
  }
  // 9) painted walls (hiding spots) next to floor, using a colour you can hold there
  const tileRegion = (x, z) => {
    if (x % 2 === 1 && z % 2 === 1) return region[key((x - 1) / 2, (z - 1) / 2)];
    return null;
  };
  const nearRegion = (x, z) => {
    let r = null;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const tx = x + dx, tz = z + dz; if (tx < 0 || tz < 0 || tx >= W || tz >= H) continue;
      const rr = tileRegion(tx, tz); if (rr !== null) r = r === null ? rr : Math.min(r, rr);
    }
    return r;
  };
  const paintable = [];
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    if (g[z][x] !== '#') continue;
    const touchesFloor = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => g[z + dz][x + dx] === '.');
    const r = nearRegion(x, z);
    if (touchesFloor && r !== null) paintable.push({ x, z, r });
  }
  const want = Math.floor(paintable.length * 0.28);
  for (let i = 0; i < want && paintable.length; i++) {
    const p = paintable.splice(Math.floor(R() * paintable.length), 1)[0];
    const maxC = Math.min(p.r, k - 1);
    const c = R() < 0.6 ? maxC : Math.floor(R() * (maxC + 1));
    g[p.z][p.x] = COLORS[c].wall;
  }
  const [sx, sz] = T(0, 0), [ex, ez] = T(exit % cw, Math.floor(exit / cw));
  return { n, W, H, map: g.map(r => r.join('')), start: { x: sx, z: sz }, exit: { x: ex, z: ez }, buckets, brushes, smudges, doors: doorTiles, colors: k, info };
}

/** Floor-like tiles the player can stand on (doors depend on what's open). */
export const isWall = c => c === '#' || WALL_CH.includes(c);
export const isDoor = c => DOOR_CH.includes(c);

/** Proves a level can be finished: buckets in order, every brush, and the exit. */
export function checkLevel(L) {
  const owned = new Set(); let changed = true; let reach = new Set();
  const bfs = () => {
    const vis = new Set([`${L.start.x},${L.start.z}`]); const q = [[L.start.x, L.start.z]];
    while (q.length) {
      const [x, z] = q.shift();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz, c = L.map[nz]?.[nx]; const kk = `${nx},${nz}`;
        if (!c || vis.has(kk) || isWall(c)) continue;
        if (isDoor(c) && !owned.has(DOOR_CH.indexOf(c))) continue;
        vis.add(kk); q.push([nx, nz]);
      }
    }
    return vis;
  };
  while (changed) {
    changed = false; reach = bfs();
    for (const b of L.buckets) if (reach.has(`${b.x},${b.z}`) && !owned.has(b.color)) { owned.add(b.color); changed = true; }
  }
  const brushesOk = L.brushes.every(b => reach.has(`${b.x},${b.z}`));
  const exitOk = reach.has(`${L.exit.x},${L.exit.z}`);
  // every painted wall must use a colour whose bucket comes before it
  return { ok: brushesOk && exitOk && owned.size === L.colors, brushesOk, exitOk, colors: owned.size };
}
