// Level checker: proves every chapter can be finished from its spawn point.
// Simulates a player who explores everything reachable, picks things up,
// opens what they can, and repeats until nothing changes.
// Chapters with a secret ending are checked twice: main ending, then the secret run
// (which, like the original game, needs the main ending done first).
import { CHAPTERS, DOOR_KEYS, FLAG_DOORS } from '../src/game/levels.js';
import { tileAt, playerPassable, mousePassable, pitGroupId, exitReady, newState, tileHeight, inZone } from '../src/game/rules.js';

let failures = 0;
const fail = (lvl, msg) => { failures++; console.error(`✗ ${lvl.id}: ${msg}`); };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function simulate(lvl, presetFlags = []) {
  const W = lvl.map[0].length, H = lvl.map.length;
  const st = newState();
  presetFlags.forEach(f => st.flags.add(f));
  let planks = 0; const grey = new Set();
  const nGrey = lvl.objects.filter(o => o.type === 'gbutton').length;
  const at = (o, x, z) => o.x === x && o.z === z;

  const neighbours = (x, z) => {
    const out = [];
    const c = tileAt(lvl, x, z);
    for (const [dx, dz] of DIRS) {
      const nx = x + dx, nz = z + dz;
      if (playerPassable(lvl, st, nx, nz)) {
        if (tileHeight(tileAt(lvl, nx, nz)) - tileHeight(c) <= 1.61) out.push([nx, nz]);
      } else if (tileAt(lvl, nx, nz) === 'p' && playerPassable(lvl, st, x + dx * 2, z + dz * 2)) {
        out.push([x + dx * 2, z + dz * 2]);   // jump over a one-tile gap
      } else if (c === 'o' || inZone(lvl, x, z, 'space')) {
        for (let s = 2; s <= 3; s++) { const jx = x + dx * s, jz = z + dz * s; if (tileAt(lvl, jx, jz) === 'o') { out.push([jx, jz]); break; } }
      }
    }
    for (const o of lvl.objects) {
      if (!at(o, x, z) || !Array.isArray(o.to)) continue;
      if (o.type === 'portal' && o.flag === undefined) out.push(o.to);
      else if (['portal', 'drop', 'ladder', 'redq', 'cheese', 'scripted', 'endgame'].includes(o.type)) out.push(o.to);
    }
    if (lvl.objects.some(o => o.type === 'readycircle' && at(o, x, z))) { const b = lvl.objects.find(o => o.type === 'boss'); out.push([b.x, b.z]); }
    return out;
  };

  let reach = new Set();
  for (let iter = 0; iter < 300; iter++) {
    const starts = [lvl.spawn];
    // holding the Red Cheese and getting caught by the rat sends you to Space
    if (st.items.has('redcheese')) { st.flags.add('space'); const cp = lvl.objects.find(o => o.type === 'checkpoint' && inZone(lvl, o.x, o.z, 'space')); if (cp) starts.push([cp.x, cp.z]); }
    reach = new Set(starts.map(s => s.join(',')));
    const q = [...starts];
    while (q.length) {
      const [x, z] = q.shift();
      for (const [nx, nz] of neighbours(x, z)) {
        const k = `${nx},${nz}`;
        if (!reach.has(k) && playerPassable(lvl, st, nx, nz)) { reach.add(k); q.push([nx, nz]); }
      }
    }
    let changed = false;
    const add = (set, v) => { if (!set.has(v)) { set.add(v); changed = true; } };
    lvl.objects.forEach((o, i) => {
      if (!reach.has(`${o.x},${o.z}`)) return;
      const give = what => {
        if (!what) return;
        if (Array.isArray(what)) return what.forEach((w, j) => giveOne(w, j));
        giveOne(what, 0);
      };
      const giveOne = (w, j) => {
        if (w === 'cheese') add(st.cheese, `L${i}`);
        else if (w === 'board') { if (!st.taken.has(`b${i}`)) { st.taken.add(`b${i}`); planks++; changed = true; } }
        else if (w.startsWith && !w.startsWith('note:')) add(st.items, w);
      };
      switch (o.type) {
        case 'cheese': add(st.cheese, i); if (o.flag) add(st.flags, o.flag); break;
        case 'key': add(st.items, 'key:' + o.color); break;
        case 'item': add(st.items, o.item); break;
        case 'lever': add(st.flags, o.flag); break;
        case 'pc': if (st.items.has(o.needs) && (!o.after || st.flags.has(o.after))) add(st.flags, o.flag); break;
        case 'scripted': add(st.flags, 'hallwaydone'); break;
        case 'plank': if (!st.taken.has(i)) { st.taken.add(i); planks++; changed = true; } break;
        case 'clue': add(st.cluesSeen, o.digit); break;
        case 'button':
          if (o.flag) add(st.flags, o.flag);
          else if (o.opens) add(st.opened, o.opens.join(','));
          else add(st.flags, 'button');
          break;
        case 'gbutton': if (!grey.has(i)) { grey.add(i); changed = true; } if (grey.size >= nGrey) add(st.flags, 'greybuttons'); break;
        case 'locker': give(o.contains); break;
        case 'redcheese': add(st.items, 'redcheese'); break;
        case 'portal': if (o.flag) add(st.flags, o.flag); break;
        case 'boss': add(st.flags, 'bossdown'); break;
        case 'exit': case 'orbitcheese': st.done = true; break;
        case 'computer': add(st.flags, 'secret'); break;
      }
    });
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const c = tileAt(lvl, x, z), k = `${x},${z}`;
      if (playerPassable(lvl, st, x, z)) continue;
      const adj = DIRS.some(([dx, dz]) => reach.has(`${x + dx},${z + dz}`));
      if (st.cheese.size >= lvl.cheeseNeeded && st.flags.has('hallwaydone')) add(st.flags, 'glowdoor');
      if (FLAG_DOORS[c] && st.flags.has(FLAG_DOORS[c])) { add(st.opened, k); continue; }
      if (!adj) continue;
      if (c === 'f' && st.items.has('extinguisher')) add(st.flags, 'fireout');
      const keyFor = DOOR_KEYS[c];
      if (keyFor && st.items.has('key:' + keyFor)) add(st.opened, k);
      if (c === 'K' && st.cluesSeen.size >= (lvl.code?.length ?? 99)) add(st.opened, k);
      if (c === 'X' && st.items.has('axe')) add(st.opened, k);
      if (c === 'Q' && st.items.has('secretkey')) add(st.opened, k);
      if (c === 'E' && exitReady(lvl, st)) add(st.opened, k);
      if (c === 'P' && planks > 0) { st.flags.add('plank:' + pitGroupId(lvl, x, z)); planks--; changed = true; }
    }
    if (!changed) break;
  }
  return { st, reach };
}

for (const lvl of CHAPTERS) {
  const W = lvl.map[0].length;
  lvl.map.forEach((r, i) => { if (r.length !== W) fail(lvl, `row ${i} has length ${r.length}, expected ${W}`); });
  for (const o of lvl.objects) {
    const c = tileAt(lvl, o.x, o.z);
    if (c === '#' && !['lamp'].includes(o.type)) fail(lvl, `${o.type} at ${o.x},${o.z} is inside a wall`);
    if (Array.isArray(o.to) && tileAt(lvl, o.to[0], o.to[1]) === '#') fail(lvl, `${o.type} at ${o.x},${o.z} teleports into a wall`);
  }
  for (const m of lvl.mice) if (!mousePassable(lvl, newState(), m.x, m.z)) fail(lvl, `mouse spawn ${m.x},${m.z} not walkable`);
  const total = lvl.objects.filter(o => o.type === 'cheese').length
    + lvl.objects.filter(o => o.type === 'locker' && [].concat(o.contains || []).includes('cheese')).length;
  if (total !== lvl.cheeseNeeded) fail(lvl, `has ${total} cheese but needs ${lvl.cheeseNeeded}`);
  const clues = lvl.objects.filter(o => o.type === 'clue');
  if (lvl.code && clues.length !== lvl.code.length) fail(lvl, `code has ${lvl.code.length} digits but ${clues.length} clues`);

  // ---- main ending
  const { st, reach } = simulate(lvl);
  const exitObj = lvl.objects.find(o => o.type === 'exit' || o.type === 'orbitcheese');
  if (st.cheese.size !== total) {
    const missing = lvl.objects.map((o, i) => [o, i]).filter(([o, i]) => (o.type === 'cheese' && !st.cheese.has(i)) || (o.type === 'locker' && [].concat(o.contains || []).includes('cheese') && !st.cheese.has(`L${i}`))).map(([o]) => `${o.type}@${o.x},${o.z}`);
    fail(lvl, `only ${st.cheese.size}/${total} cheese reachable; missing ${missing.join(' ')}`);
  }
  if (!reach.has(`${exitObj.x},${exitObj.z}`)) fail(lvl, 'exit not reachable');
  const hasSecretRun = lvl.objects.some(o => o.type === 'boss');
  const mainTypes = ['key', 'plank', 'clue', 'button', 'locker', 'soda', 'computer', 'pc', 'item', 'lever'];
  const unreached = lvl.objects.filter(o => mainTypes.includes(o.type) && !reach.has(`${o.x},${o.z}`));

  // ---- secret ending (needs main ending first)
  let secretOk = false;
  if (hasSecretRun) {
    const sec = simulate(lvl, ['ch1done']);
    for (const o of unreached) if (!sec.reach.has(`${o.x},${o.z}`)) fail(lvl, `${o.type}${o.color ? ' ' + o.color : ''} at ${o.x},${o.z} never reachable`);
    for (const t of ['gbutton', 'redcheese', 'statrat', 'readycircle', 'redq', 'wallmap'])
      for (const o of lvl.objects.filter(o => o.type === t)) if (!sec.reach.has(`${o.x},${o.z}`)) fail(lvl, `secret: ${t} at ${o.x},${o.z} not reachable`);
    secretOk = sec.st.flags.has('bossdown');
    if (!secretOk) fail(lvl, `secret ending (boss) not reachable; flags=${[...sec.st.flags]}`);
  } else {
    for (const o of unreached) fail(lvl, `${o.type} at ${o.x},${o.z} never reachable`);
    if (lvl.objects.some(o => o.type === 'computer') && !st.flags.has('secret')) fail(lvl, 'secret ending not reachable');
  }
  // Mice must never path into the spawn point
  const mreach = new Set(); const mq = lvl.mice.filter(m => !m.arena && !m.grey).map(m => [m.x, m.z]);
  mq.forEach(([x, z]) => mreach.add(`${x},${z}`));
  const allOpen = { ...st, opened: new Set([...st.opened]) };
  while (mq.length) {
    const [x, z] = mq.shift();
    for (const [dx, dz] of DIRS) {
      const nx = x + dx, nz = z + dz, k = `${nx},${nz}`;
      if (!mreach.has(k) && mousePassable(lvl, allOpen, nx, nz)) { mreach.add(k); mq.push([nx, nz]); }
    }
  }
  if (mreach.has(lvl.spawn.join(',')) && !lvl.noSafeZone) fail(lvl, 'mouse can reach the spawn point');
  console.log(`✓ ${lvl.id} "${lvl.title}": ${st.cheese.size}/${total} cheese, exit ${reach.has(`${exitObj.x},${exitObj.z}`) ? 'reachable' : 'NOT reachable'}${hasSecretRun ? `, secret ending ${secretOk ? 'reachable' : 'NOT reachable'}` : st.flags.has('secret') ? ', secret ending reachable' : ''}`);
}

if (failures) { console.error(`\n${failures} problem(s) found`); process.exit(1); }
console.log('\nAll chapters are completable.');
