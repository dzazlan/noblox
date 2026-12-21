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
// kid-friendly tool doors: each tool opens one kind of blocked way
export const TOOLS = {
  key:      { name: 'Golden key',   emoji: '🔑', door: 'K', doorName: 'locked door',     hint: 'This door is locked. Find the golden key 🔑' },
  sponge:   { name: 'Sponge',       emoji: '🧽', door: 'W', doorName: 'grey goo wall',   hint: 'Sticky grey goo! A sponge 🧽 could wash it away.' },
  hammer:   { name: 'Toy hammer',   emoji: '🔨', door: 'X', doorName: 'cardboard boxes', hint: 'A wall of cardboard boxes. A toy hammer 🔨 could knock it down.' },
  scissors: { name: 'Scissors',     emoji: '✂️', door: 'T', doorName: 'ribbon gate',     hint: 'Ribbons everywhere! Scissors ✂️ could cut them.' },
};
export const TOOL_CH = Object.values(TOOLS).map(t => t.door).join('');
export const CHAPTERS = [
  { id: 1, name: 'The Grey Gallery', emoji: '🖼️', theme: 'gallery', seed: 101, cw: 8, ch: 6, rooms: 3, brushes: 6, smudges: 1, speed: 4.4,
    gates: [{ color: 0 }, { color: 1 }, { tool: 'key' }, { color: 2 }],
    story: 'The art gallery has lost all its colours! Smudge, a grumpy grey blob, likes everything grey. Find the paint, open the colour doors, and bring back 6 brushes to paint it bright again.' },
  { id: 2, name: 'The Crayon Factory', emoji: '🖍️', theme: 'factory', seed: 202, cw: 10, ch: 8, rooms: 4, brushes: 8, smudges: 1, speed: 4.8,
    gates: [{ color: 0 }, { tool: 'sponge' }, { color: 1 }, { color: 2 }, { tool: 'hammer' }, { color: 3 }],
    story: 'Smudge got into the crayon factory and the machines went grey! Use paint and your tools — a sponge for goo and a toy hammer for boxes — and find 8 brushes.' },
  { id: 3, name: 'Rainbow Tower', emoji: '🌈', theme: 'tower', seed: 303, cw: 12, ch: 9, rooms: 5, brushes: 10, smudges: 2, speed: 5.1,
    gates: [{ color: 0 }, { tool: 'key' }, { color: 1 }, { color: 2 }, { tool: 'scissors' }, { color: 3 }, { tool: 'sponge' }, { color: 4 }, { color: 5 }],
    story: 'The Rainbow Tower holds every colour in the world — and two Smudges are trying to make it grey! Collect all six colours and 10 brushes to light up the rainbow.' },
  { id: 4, name: "Smudge's Cloud Castle", emoji: '🏰', theme: 'castle', seed: 404, cw: 13, ch: 10, rooms: 6, brushes: 12, smudges: 2, speed: 5.3,
    gates: [{ color: 0 }, { tool: 'key' }, { color: 1 }, { tool: 'sponge' }, { color: 2 }, { tool: 'hammer' }, { color: 3 }, { tool: 'scissors' }, { color: 4 }, { color: 5 }],
    story: 'This is where Smudge lives — a big grey castle in the clouds! Use every colour and every tool to find 12 brushes and paint the whole castle like a rainbow.' },
];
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
  const info = levelInfo(n);
  const gates = Array.from({ length: info.doors }, (_, i) => ({ color: i }));
  return buildMaze({ n, seed: n * 7919 + 13, cw: info.cw, ch: info.ch, gates, brushes: info.brushes, smudges: info.smudges, speed: info.smudgeSpeed, rooms: Math.floor(n / 4), safeStart: false });
}

/** A chapter: tries seeds from def.seed until the maze is long enough for all its gates and checks out. */
const chapterCache = new Map();
export function makeChapter(id) {
  if (chapterCache.has(id)) return chapterCache.get(id);
  const def = CHAPTERS.find(c => c.id === id);
  for (let s = def.seed; s < def.seed + 500; s++) {
    const L = buildMaze({ n: id, seed: s, cw: def.cw, ch: def.ch, gates: def.gates, brushes: def.brushes, smudges: def.smudges, speed: def.speed, rooms: def.rooms, safeStart: true, strict: true });
    if (L && checkLevel(L).ok) { L.chapter = def; chapterCache.set(id, L); return L; }
  }
  throw new Error('no valid layout for chapter ' + id);
}

export function buildMaze(o) {
  const R = rng(o.seed);
  const pick = a => a[Math.floor(R() * a.length)];
  const info = { smudgeSpeed: o.speed };
  const { cw, ch } = o;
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
  if (o.strict && path.length - 1 < o.gates.length * 3) return null;
  const gates = o.gates.slice(0, Math.max(1, Math.floor((path.length - 1) / 3)));
  const k = gates.length;
  const doorEdges = new Map(); // "a-b" -> colour index
  const doorTiles = [];
  for (let i = 0; i < k; i++) {
    const at = Math.max(1, Math.min(path.length - 1, Math.round((i + 1) * (path.length - 1) / (k + 1))));
    const a = path[at - 1], b = path[at];
    doorEdges.set(`${Math.min(a, b)}-${Math.max(a, b)}`, i);
    const [ax, ay] = T(a % cw, Math.floor(a / cw)), [bx, by] = T(b % cw, Math.floor(b / cw));
    const dx = (ax + bx) / 2, dy = (ay + by) / 2;
    const gt = gates[i];
    g[dy][dx] = gt.tool ? TOOLS[gt.tool].door : COLORS[gt.color].door; doorTiles.push({ x: dx, z: dy, ...gt });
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
  // 5b) rooms: open rectangles of cells that are all in the same region
  const roomCells = new Set();
  for (let t = 0, made = 0; t < 200 && made < (o.rooms || 0); t++) {
    const rw = 2 + Math.floor(R() * 2), rh = 2;
    const x0 = Math.floor(R() * (cw - rw + 1)), y0 = Math.floor(R() * (ch - rh + 1));
    const cells = []; for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) cells.push(key(x, y));
    if (cells.some(c => region[c] !== region[cells[0]] || roomCells.has(c) || c === 0)) continue;
    for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) {
      const [tx, ty] = T(x, y);
      if (x + 1 < x0 + rw) g[ty][tx + 1] = '.';
      if (y + 1 < y0 + rh) g[ty + 1][tx] = '.';
      if (x + 1 < x0 + rw && y + 1 < y0 + rh) g[ty + 1][tx + 1] = '.';
    }
    cells.forEach(c => roomCells.add(c)); made++;
  }
  // 6) items: the bucket or tool for gate i lives in region i (before gate i)
  const used = new Set([0, exit]);
  const cellIn = (r, prefer) => {
    const opts = prefer.filter(c => region[c] === r && !used.has(c));
    const any = [...Array(cw * ch).keys()].filter(c => region[c] === r && !used.has(c));
    const c = opts.length ? pick(opts) : any.length ? pick(any) : null;
    if (c !== null) used.add(c);
    return c;
  };
  const buckets = [], tools = [];
  for (let i = 0; i < k; i++) {
    const c = cellIn(i, deadEnds); if (c === null) return null;
    const [x, z] = T(c % cw, Math.floor(c / cw));
    if (gates[i].tool) tools.push({ x, z, tool: gates[i].tool }); else buckets.push({ x, z, color: gates[i].color });
  }
  // 7) brushes spread over all regions, in dead ends where possible
  const brushes = [];
  for (let i = 0; i < o.brushes; i++) {
    const c = cellIn(i % (k + 1), deadEnds) ?? cellIn(Math.floor(R() * (k + 1)), deadEnds);
    if (c === null) continue;
    const [x, z] = T(c % cw, Math.floor(c / cw)); brushes.push({ x, z });
  }
  // 8) smudge start: farthest cell in region 1 (behind the first door), so the first part is calm
  const smudges = [];
  for (let s = 0; s < o.smudges; s++) {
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
    const avail = gates.slice(0, p.r + 1).filter(gt => gt.color !== undefined).map(gt => gt.color);
    if (!avail.length) continue;
    const c = R() < 0.6 ? avail[avail.length - 1] : pick(avail);
    g[p.z][p.x] = COLORS[c].wall;
  }
  const [sx, sz] = T(0, 0), [ex, ez] = T(exit % cw, Math.floor(exit / cw));
  if (o.safeStart) g[sz][sx] = ':';           // the start tile is a safe spot Smudge never enters
  const n = o.n;
  return { tools, n, W, H, map: g.map(r => r.join('')), start: { x: sx, z: sz }, exit: { x: ex, z: ez }, buckets, brushes, smudges, doors: doorTiles, colors: buckets.length, gates: k, info };
}

/** Floor-like tiles the player can stand on (doors depend on what's open). */
export const isWall = c => c === '#' || WALL_CH.includes(c);
export const isToolDoor = c => TOOL_CH.includes(c);
export const isDoor = c => DOOR_CH.includes(c);

/** Proves a level can be finished: buckets in order, every brush, and the exit. */
export function checkLevel(L) {
  const owned = new Set(), toolsGot = new Set(); let changed = true; let reach = new Set();
  const bfs = () => {
    const vis = new Set([`${L.start.x},${L.start.z}`]); const q = [[L.start.x, L.start.z]];
    while (q.length) {
      const [x, z] = q.shift();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz, c = L.map[nz]?.[nx]; const kk = `${nx},${nz}`;
        if (!c || vis.has(kk) || isWall(c)) continue;
        if (isDoor(c) && !owned.has(DOOR_CH.indexOf(c))) continue;
        if (isToolDoor(c) && !toolsGot.has(Object.keys(TOOLS).find(t => TOOLS[t].door === c))) continue;
        vis.add(kk); q.push([nx, nz]);
      }
    }
    return vis;
  };
  while (changed) {
    changed = false; reach = bfs();
    for (const b of L.buckets) if (reach.has(`${b.x},${b.z}`) && !owned.has(b.color)) { owned.add(b.color); changed = true; }
    for (const t of L.tools || []) if (reach.has(`${t.x},${t.z}`) && !toolsGot.has(t.tool)) { toolsGot.add(t.tool); changed = true; }
  }
  const brushesOk = L.brushes.every(b => reach.has(`${b.x},${b.z}`));
  const exitOk = reach.has(`${L.exit.x},${L.exit.z}`);
  // every painted wall must use a colour whose bucket comes before it
  const toolsOk = (L.tools || []).every(t => toolsGot.has(t.tool));
  return { ok: brushesOk && exitOk && owned.size === L.colors && toolsOk, brushesOk, exitOk, toolsOk, colors: owned.size };
}
