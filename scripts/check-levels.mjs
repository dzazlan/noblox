// Level checker: proves every chapter can be finished from its spawn point.
// Simulates a player who explores everything reachable, picks things up,
// opens what they can, and repeats until nothing changes.
import { CHAPTERS } from '../src/game/levels.js';
import { tileAt, playerPassable, mousePassable, pitGroupId, exitReady, newState, tileHeight, inZone } from '../src/game/rules.js';

let failures = 0;
const fail = (lvl, msg) => { failures++; console.error(`✗ ${lvl.id}: ${msg}`); };

for (const lvl of CHAPTERS) {
  const W = lvl.map[0].length, H = lvl.map.length;
  lvl.map.forEach((r, i) => { if (r.length !== W) fail(lvl, `row ${i} has length ${r.length}, expected ${W}`); });

  // Every object must sit on a non-wall tile (space zone excepted for decor).
  for (const o of lvl.objects) {
    const c = tileAt(lvl, o.x, o.z);
    if (c === '#' && !['lamp'].includes(o.type)) fail(lvl, `${o.type} at ${o.x},${o.z} is inside a wall`);
    if (o.to && tileAt(lvl, o.to[0], o.to[1]) === '#') fail(lvl, `${o.type} at ${o.x},${o.z} teleports into a wall`);
  }
  for (const m of lvl.mice) if (!mousePassable(lvl, newState(), m.x, m.z)) fail(lvl, `mouse spawn ${m.x},${m.z} not walkable`);

  const st = newState();
  const total = lvl.objects.filter(o => o.type === 'cheese').length;
  if (total !== lvl.cheeseNeeded) fail(lvl, `has ${total} cheese but needs ${lvl.cheeseNeeded}`);
  const clues = lvl.objects.filter(o => o.type === 'clue');
  if (lvl.code && clues.length !== lvl.code.length) fail(lvl, `code has ${lvl.code.length} digits but ${clues.length} clues`);
  let planks = 0;

  const neighbours = (x, z) => {
    const out = [];
    const c = tileAt(lvl, x, z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (playerPassable(lvl, st, nx, nz)) {
        const up = tileHeight(tileAt(lvl, nx, nz)) - tileHeight(c);
        if (up <= 1.61) out.push([nx, nz]);
      } else if (c === 'o' || inZone(lvl, x, z, 'space')) {
        // low-gravity jumps over up to 2 empty tiles
        for (let s = 2; s <= 3; s++) {
          const jx = x + dx * s, jz = z + dz * s;
          if (tileAt(lvl, jx, jz) === 'o') { out.push([jx, jz]); break; }
        }
      }
    }
    for (const o of lvl.objects) if ((o.type === 'portal' || o.type === 'drop') && o.x === x && o.z === z) out.push(o.to);
    return out;
  };

  let reach = new Set();
  for (let iter = 0; iter < 200; iter++) {
    // flood fill
    reach = new Set([lvl.spawn.join(',')]);
    const q = [lvl.spawn];
    while (q.length) {
      const [x, z] = q.shift();
      for (const [nx, nz] of neighbours(x, z)) {
        const k = `${nx},${nz}`;
        if (!reach.has(k) && playerPassable(lvl, st, nx, nz)) { reach.add(k); q.push([nx, nz]); }
      }
    }
    let changed = false;
    // pick things up
    lvl.objects.forEach((o, i) => {
      if (!reach.has(`${o.x},${o.z}`) || st.taken.has(i)) return;
      const give = what => {
        if (!what) return;
        if (what === 'axe') st.items.add('axe');
        else if (what === 'secretkey') st.items.add('secretkey');
        else if (what.startsWith('key:')) st.items.add(what);
      };
      switch (o.type) {
        case 'cheese': st.cheese.add(i); st.taken.add(i); changed = true; break;
        case 'key': st.items.add('key:' + o.color); st.taken.add(i); changed = true; break;
        case 'plank': planks++; st.taken.add(i); changed = true; break;
        case 'clue': st.cluesSeen.add(o.digit); st.taken.add(i); changed = true; break;
        case 'button': st.flags.add('button'); st.taken.add(i); changed = true; break;
        case 'locker': give(o.contains); st.taken.add(i); changed = true; break;
        case 'exit': case 'orbitcheese': st.done = true; break;
        case 'computer': st.flags.add('secret'); break;
      }
    });
    // open things next to reachable tiles
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const c = tileAt(lvl, x, z), k = `${x},${z}`;
      if (playerPassable(lvl, st, x, z)) continue;
      const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => reach.has(`${x + dx},${z + dz}`));
      if (!adj) continue;
      const keyFor = { R: 'red', G: 'green', B: 'blue', Y: 'yellow', U: 'purple' }[c];
      if (keyFor && st.items.has('key:' + keyFor)) { st.opened.add(k); changed = true; }
      if (c === 'K' && st.cluesSeen.size >= (lvl.code?.length ?? 99)) { st.opened.add(k); changed = true; }
      if (c === 'X' && st.items.has('axe')) { st.opened.add(k); changed = true; }
      if (c === 'Q' && st.items.has('secretkey')) { st.opened.add(k); changed = true; }
      if (c === 'E' && exitReady(lvl, st)) { st.opened.add(k); changed = true; }
      if (c === 'P' && planks > 0) { st.flags.add('plank:' + pitGroupId(lvl, x, z)); planks--; changed = true; }
    }
    if (!changed) break;
  }

  // Report
  const exitObj = lvl.objects.find(o => o.type === 'exit' || o.type === 'orbitcheese');
  const ok = st.cheese.size === total && reach.has(`${exitObj.x},${exitObj.z}`);
  if (st.cheese.size !== total) {
    const missing = lvl.objects.map((o, i) => [o, i]).filter(([o, i]) => o.type === 'cheese' && !st.cheese.has(i)).map(([o]) => `${o.x},${o.z}`);
    fail(lvl, `only ${st.cheese.size}/${total} cheese reachable; missing ${missing.join(' ')}`);
  }
  if (!reach.has(`${exitObj.x},${exitObj.z}`)) fail(lvl, 'exit not reachable');
  const unreached = lvl.objects.filter(o => ['key', 'plank', 'clue', 'button', 'locker', 'soda', 'computer'].includes(o.type) && !reach.has(`${o.x},${o.z}`));
  for (const o of unreached) fail(lvl, `${o.type} at ${o.x},${o.z} never reachable`);
  if (lvl.objects.some(o => o.type === 'computer') && !st.flags.has('secret')) fail(lvl, 'secret ending not reachable');
  // Mice must never be able to path into the spawn room
  const mreach = new Set();
  const mq = lvl.mice.filter(m => !m.arena).map(m => [m.x, m.z]);
  mq.forEach(([x, z]) => mreach.add(`${x},${z}`));
  while (mq.length) {
    const [x, z] = mq.shift();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz, k = `${nx},${nz}`;
      if (!mreach.has(k) && mousePassable(lvl, st, nx, nz)) { mreach.add(k); mq.push([nx, nz]); }
    }
  }
  if (mreach.has(lvl.spawn.join(','))) fail(lvl, 'mouse can reach the spawn point');
  if (ok) console.log(`✓ ${lvl.id} "${lvl.title}": ${total} cheese, exit reachable, ${st.opened.size} doors/gates opened${st.flags.has('secret') ? ', secret ending reachable' : ''}`);
}

if (failures) { console.error(`\n${failures} problem(s) found`); process.exit(1); }
console.log('\nAll chapters are completable.');
