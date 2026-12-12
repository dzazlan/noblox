// Cheddar Chase – level data.
// Each tile is TILE world units. Maps are built with a tiny stamping API so they
// stay readable and are shared by the game and by scripts/check-levels.mjs.
//
// Tile legend
//  #  wall                 .  floor               z  safe floor (mouse can't enter)
//  v  vent (player only)   P  pit (fill with plank)  ~  cheese goo (sends you back)
//  1 2 3  platforms above goo (heights 0.8 / 1.6 / 2.4)
//  R G B Y U  coloured key doors (red, green, blue, yellow, purple)
//  K  keypad door          E  exit gate            X  plank wall (needs axe)
//  H  loose wall panel (push to open, secret)       Q  secret door (secret key)
//  o  floating space platform (space zone only)

import CH1_MAP from './maps/ch1-map.js';

export const TILE = 4;
export const WALL_H = 7;
export const PLATFORM_H = { '1': 0.8, '2': 1.6, '3': 2.4 };
export const DOOR_KEYS = { R: 'red', G: 'green', B: 'blue', Y: 'yellow', U: 'purple', W: 'white', A: 'grey' };
// Doors opened by events instead of keys: D button door, L spawn large door, C red-cheese door, Z ??? door, g grey gate
export const FLAG_DOORS = { L: 'ch1done', C: 'redbutton', Z: 'spacedone', g: 'greybuttons' };
export const KEY_COLORS = {
  red: '#e8423a', green: '#38c75a', blue: '#3a7de8', yellow: '#f2c230', purple: '#9a4be8', secret: '#f5f0e0', white: '#f4f4f4', grey: '#8a8f96',
};

class Grid {
  constructor(w, h) {
    this.W = w; this.H = h;
    this.rows = Array.from({ length: h }, () => Array(w).fill('#'));
  }
  set(x, z, c) { if (x >= 0 && z >= 0 && x < this.W && z < this.H) this.rows[z][x] = c; return this; }
  rect(x0, z0, x1, z1, c = '.') { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, z, c); return this; }
  h(z, x0, x1, c = '.') { return this.rect(x0, z, x1, z, c); }
  v(x, z0, z1, c = '.') { return this.rect(x, z0, x, z1, c); }
  path(c, ...pts) { for (const [x, z, k] of pts) this.set(x, z, k ?? c); return this; }
  done() { return this.rows.map(r => r.join('')); }
}

// ---------------------------------------------------------------- Chapter 1
// Layout traced from the community map of the real Chapter 1 (Cheese Maze) and the
// Cheese Escape Wiki walkthrough. Main ending + the full secret ending live here, as in the original.
function chapter1() {
  return {
    id: 'ch1', num: 1, name: 'Chapter 1', title: 'The Cheese Maze',
    theme: 'cheese', map: CH1_MAP,
    styles: [
      { style: 'green', x0: 1, z0: 33, x1: 23, z1: 46 },                 // safe zone + spawn annex
      { style: 'factory', x0: 0, z0: 0, x1: 45, z1: 6 },                 // stone hallway, grey room
      { style: 'factory', x0: 36, z0: 4, x1: 55, z1: 15 },               // unknown room, lamps, white door
      { style: 'factory', x0: 36, z0: 22, x1: 55, z1: 27 },              // broken bridge
      { style: 'factory', x0: 56, z0: 24, x1: 83, z1: 38 },              // purple-key room, grey maze (vents)
      { style: 'carpet', x0: 56, z0: 38, x1: 74, z1: 41 },               // ??? hallway
      { style: 'green', x0: 33, z0: 36, x1: 34, z1: 39 },
    ],
    zones: [{ kind: 'space', x0: 56, z0: 0, x1: 83, z1: 23 }],
    spawn: [12, 37], code: '3842', cheeseNeeded: 9,
    exitNeeds: [],
    mice: [
      { x: 16, z: 23, color: '#9a7350', speed: 1 },
      { x: 81, z: 25, color: '#8a8f96', speed: 0.92, grey: true },        // Grey Maze Rat (neon red eyes)
    ],
    objects: [
      // --- 9 cheeses (on tables, like the original)
      { type: 'cheese', x: 29, z: 31, table: true },                        // near 2nd safe-zone exit, dead end
      { type: 'cheese', x: 4, z: 8, table: true },                          // next to the Green Key and the stairs
      { type: 'cheese', x: 37, z: 3, table: true },                         // stone hallway, end of the room
      { type: 'cheese', x: 26, z: 8, table: true },                         // after dropping down the hole
      { type: 'cheese', x: 52, z: 13, table: true, to: [52, 24], toMsg: 'Whoa! The cheese teleported you onto a broken bridge above the maze!' },
      { type: 'cheese', x: 10, z: 8, table: true },                         // small crevice
      { type: 'cheese', x: 53, z: 17, table: true },                        // parkour room balcony
      { type: 'cheese', x: 40, z: 4, table: true },                         // behind the Blue door, next to the green button
      { type: 'cheese', x: 35, z: 26, table: true },                        // behind the Button Door (30 s)
      // --- keys & items
      { type: 'key', color: 'green', x: 6, z: 10 },
      { type: 'plank', x: 26, z: 20 },                                      // the board, behind the Red door
      { type: 'key', color: 'red', x: 51, z: 13, table: true },
      { type: 'soda', x: 50, z: 13, table: true },                          // the cola in the unknown room
      { type: 'key', color: 'blue', x: 39, z: 24 },
      // --- stairs (truss), hole, portals
      { type: 'ladder', x: 7, z: 7, to: [10, 3], label: 'Climb the stairs' },
      { type: 'ladder', x: 9, z: 3, to: [6, 7], label: 'Climb down' },
      { type: 'drop', x: 24, z: 3, to: [23, 8], label: 'Large hole', wires: true },
      { type: 'portal', x: 35, z: 21, to: [39, 8], color: '#ffffff', label: 'White light' },
      { type: 'portal', x: 38, z: 8, to: [33, 21], color: '#ffffff', label: 'Back to the maze' },
      { type: 'clue', x: 40, z: 8, digit: 2 }, { type: 'clue', x: 41, z: 8, digit: 0 },   // jumbled code on the wall
      { type: 'clue', x: 42, z: 8, digit: 3 }, { type: 'clue', x: 43, z: 8, digit: 1 },
      { type: 'lamp', x: 41, z: 12 }, { type: 'lamp', x: 44, z: 12 }, { type: 'lamp', x: 47, z: 12 }, { type: 'lamp', x: 50, z: 12 },
      { type: 'floorlamp', x: 41, z: 13 }, { type: 'floorlamp', x: 44, z: 13 }, { type: 'floorlamp', x: 47, z: 13 }, { type: 'floorlamp', x: 50, z: 13 },
      { type: 'ladder', x: 38, z: 12, to: [43, 5], label: 'Climb the truss' },
      { type: 'ladder', x: 42, z: 5, to: [39, 12], label: 'Climb down' },
      { type: 'portal', x: 53, z: 12, to: [39, 18], color: '#ffffff', label: 'Glowing white door' },
      { type: 'portal', x: 53, z: 20, to: [52, 24], color: '#ffffff', label: 'Glowing white door' },
      { type: 'drop', x: 40, z: 25, to: [24, 35], label: 'Jump down into the maze' },
      { type: 'button', x: 41, z: 3, opens: [34, 26], timer: 30, label: 'Button Door' },
      // --- exit
      { type: 'exit', x: 31, z: 9 },
      // --- SECRET ENDING
      { type: 'key', color: 'white', x: 4, z: 42, table: true },
      { type: 'chapterdoor', x: 14, z: 42, to: 'ch2' },
      { type: 'key', color: 'yellow', x: 49, z: 5, table: true },
      { type: 'portal', x: 32, z: 38, to: [65, 25], color: '#ffffff', label: 'White light (vents)' },
      { type: 'portal', x: 64, z: 25, to: [12, 37], color: '#ffffff', label: 'White light (safe zone)' },
      ...[[79, 27], [69, 31], [81, 31], [73, 34], [77, 35], [67, 37]].map(([x, z]) => ({ type: 'gbutton', x, z })),
      { type: 'key', color: 'grey', x: 73, z: 31, table: true },
      { type: 'wallmap', x: 3, z: 3 },
      { type: 'redq', x: 10, z: 24, to: [59, 26] },
      { type: 'statrat', x: 62, z: 26 },
      { type: 'key', color: 'purple', x: 60, z: 27, table: true },
      { type: 'portal', x: 58, z: 25, to: [12, 37], color: '#ffffff', label: 'Exit' },
      { type: 'button', x: 1, z: 3, flag: 'redbutton', label: 'Red Cheese' },
      { type: 'redcheese', x: 8, z: 45 },
      { type: 'portal', x: 79, z: 3, to: [58, 40], color: '#ffffff', label: 'Neon passage', flag: 'spacedone' },
      { type: 'portal', x: 14, z: 45, to: [58, 40], color: '#ff3b3b', label: '???' },
      ...[[69, 39], [69, 40], [71, 39], [71, 40]].map(([x, z]) => ({ type: 'readycircle', x, z })),
      { type: 'boss', x: 69, z: 45 },
      // --- checkpoints
      { type: 'checkpoint', x: 11, z: 3 }, { type: 'checkpoint', x: 40, z: 8 }, { type: 'checkpoint', x: 39, z: 13 },
      { type: 'checkpoint', x: 38, z: 18 }, { type: 'checkpoint', x: 51, z: 25 }, { type: 'checkpoint', x: 59, z: 20 },
      { type: 'checkpoint', x: 59, z: 39 },
      // --- decoration
      { type: 'shelf', x: 2, z: 34 }, { type: 'shelf', x: 6, z: 34 }, { type: 'shelf', x: 10, z: 39 }, { type: 'shelf', x: 18, z: 34 },
      { type: 'crates', x: 21, z: 39 }, { type: 'crates', x: 3, z: 41 }, { type: 'shelf', x: 39, z: 2 },
      { type: 'mousehole', x: 23, z: 8 }, { type: 'mousehole', x: 9, z: 13 }, { type: 'mousehole', x: 23, z: 18 }, { type: 'mousehole', x: 27, z: 10 },
      { type: 'lamp', x: 12, z: 36 }, { type: 'lamp', x: 20, z: 3 }, { type: 'lamp', x: 33, z: 3 }, { type: 'lamp', x: 40, z: 3 },
      { type: 'lamp', x: 8, z: 42 }, { type: 'lamp', x: 64, z: 40 }, { type: 'lamp', x: 64, z: 45 }, { type: 'lamp', x: 74, z: 45 },
      { type: 'lamp', x: 73, z: 31 }, { type: 'lamp', x: 60, z: 26 }, { type: 'lamp', x: 4, z: 3 }, { type: 'lamp', x: 45, z: 24 },
      { type: 'lamp', x: 16, z: 23 }, { type: 'lamp', x: 30, z: 13 }, { type: 'lamp', x: 1, z: 20 }, { type: 'lamp', x: 30, z: 35 },
    ],
    objectives: [
      ['Find the Green Key (next to the stairs)', s => s.items.has('key:green') || s.opened.has('34,21')],
      ['Open the Green door and enter the code', s => s.opened.has('45,8')],
      ['Grab the Red Key and the cheese on the table', s => s.items.has('key:red') || s.opened.has('27,21')],
      ['Get the board from behind the Red door', s => s.items.has('plank') || s.flags.has('plank:43,24')],
      ['Fix the broken bridge and take the Blue Key', s => s.items.has('key:blue') || s.opened.has('38,3')],
      ['Open the Blue door and press the green button', s => s.opened.has('38,3')],
      ['Reach the Button Door within 30 seconds', s => s.taken.has(8)],
      ['Collect all 9 cheese', s => s.cheese.size >= 9],
      ['Escape through the exit door', s => s.done],
    ],
    secretObjectives: [
      ['Take the White Key from the spawn room', s => s.items.has('key:white') || s.opened.has('46,5')],
      ['Open the white door up the truss — Yellow Key', s => s.items.has('key:yellow') || s.opened.has('24,37')],
      ['Yellow door: press 6 green buttons in the vents', s => s.flags.has('greybuttons')],
      ['Take the Grey Key and open the Grey door', s => s.opened.has('6,3')],
      ['Find the red ? on a wall — Purple Key', s => s.items.has('key:purple') || s.opened.has('2,3')],
      ['Press the button behind the Purple door', s => s.flags.has('redbutton')],
      ['Take the Red Cheese… and let the rat catch you', s => s.flags.has('space')],
      ['Cross Space and defeat the Rat', s => s.flags.has('bossdown')],
    ],
  };
}

// ---------------------------------------------------------------- Chapter 2
function chapter2() {
  const g = new Grid(38, 30);
  g.rect(1, 1, 4, 4, 'z').set(5, 2, '.').set(2, 5, '.');
  g.h(2, 5, 23).h(7, 1, 23).h(12, 1, 23).h(17, 1, 23).h(22, 1, 23);
  g.v(2, 5, 22).v(7, 2, 22).v(12, 2, 22).v(17, 1, 22).v(22, 1, 22);
  g.rect(13, 13, 16, 16);                         // Holey Hall
  g.rect(3, 8, 6, 11);                            // Big hole room
  g.set(10, 7, '#').set(4, 12, '#').set(19, 17, '#').set(9, 22, '#').set(20, 7, '#').set(7, 19, '#');
  g.set(22, 14, '#').set(14, 2, '#');
  g.h(4, 8, 10).v(10, 3, 3);                      // branch to yellow key
  g.v(20, 18, 20).h(20, 18, 19);                  // dead-end clue nook
  g.h(9, 8, 10).v(9, 10, 10);
  g.v(14, 18, 20);
  // Yellow lock room (plank room)
  g.set(24, 2, 'Y').rect(25, 1, 34, 5);
  // Exit corridor
  g.h(7, 23, 33).set(34, 7, 'E').rect(35, 6, 36, 8);
  // Red lock room (portal to keypad island)
  g.set(24, 12, 'R').rect(25, 9, 34, 13);
  // Green lock room (portal to chase arena)
  g.set(24, 17, 'G').rect(25, 15, 34, 19);
  // Pit corridor → red key room
  g.v(2, 23, 26).h(26, 2, 10).rect(5, 26, 7, 26, 'P').rect(11, 24, 14, 28);
  // Chase arena (isolated, reached by portal)
  g.rect(17, 24, 23, 28).rect(19, 26, 21, 26, '#');
  // Keypad island (isolated, reached by portal)
  g.rect(26, 22, 29, 27).set(30, 24, 'K').rect(31, 22, 35, 27);

  return {
    id: 'ch2', num: 2, name: 'Chapter 2', title: 'The Swiss Maze',
    theme: 'cheese', map: g.done(),
    styles: [
      { style: 'green', x0: 0, z0: 0, x1: 5, z1: 5 }, { style: 'green', x0: 24, z0: 0, x1: 37, z1: 20 },
      { style: 'factory', x0: 25, z0: 21, x1: 37, z1: 29 }, { style: 'green', x0: 10, z0: 23, x1: 15, z1: 29 },
    ],
    spawn: [2, 2], code: '418265', cheeseNeeded: 7,
    exitNeeds: [],
    mice: [
      { x: 14, z: 14, color: '#8a6a4a', speed: 1.08 },
      { x: 20, z: 28, color: '#6a4a8a', speed: 1.25, arena: true },
    ],
    objects: [
      { type: 'cheese', x: 4, z: 9 }, { type: 'cheese', x: 20, z: 20 }, { type: 'cheese', x: 33, z: 4 },
      { type: 'cheese', x: 13, z: 27 }, { type: 'cheese', x: 34, z: 26 }, { type: 'cheese', x: 17, z: 24 },
      { type: 'cheese', x: 23, z: 28 },
      { type: 'key', color: 'yellow', x: 10, z: 3 },
      { type: 'plank', x: 30, z: 2 },
      { type: 'key', color: 'red', x: 12, z: 25 },
      { type: 'key', color: 'green', x: 33, z: 23 },
      { type: 'soda', x: 9, z: 10 },
      { type: 'clue', x: 1, z: 7, digit: 0 }, { type: 'clue', x: 14, z: 20, digit: 1 },
      { type: 'clue', x: 23, z: 22, digit: 2 }, { type: 'clue', x: 8, z: 4, digit: 3 },
      { type: 'clue', x: 17, z: 1, digit: 4 }, { type: 'clue', x: 1, z: 17, digit: 5 },
      { type: 'portal', x: 33, z: 11, to: [27, 25], color: '#ff5a5a', label: 'Red portal' },
      { type: 'portal', x: 26, z: 27, to: [32, 10], color: '#ff5a5a', label: 'Back' },
      { type: 'portal', x: 33, z: 17, to: [18, 25], color: '#5aff7a', label: 'Green portal', rage: true },
      { type: 'portal', x: 22, z: 25, to: [32, 16], color: '#5aff7a', label: 'Back' },
      { type: 'checkpoint', x: 23, z: 2 }, { type: 'checkpoint', x: 26, z: 23 },
      { type: 'checkpoint', x: 10, z: 26 }, { type: 'checkpoint', x: 23, z: 12 }, { type: 'checkpoint', x: 23, z: 17 },
      { type: 'shelf', x: 26, z: 5 }, { type: 'shelf', x: 28, z: 5 }, { type: 'shelf', x: 34, z: 13 },
      { type: 'crates', x: 25, z: 1 }, { type: 'crates', x: 11, z: 28 }, { type: 'crates', x: 31, z: 27 },
      { type: 'lamp', x: 14, z: 14 }, { type: 'lamp', x: 30, z: 3 }, { type: 'lamp', x: 30, z: 11 },
      { type: 'lamp', x: 30, z: 17 }, { type: 'lamp', x: 20, z: 26 }, { type: 'lamp', x: 33, z: 25 },
      { type: 'lamp', x: 2, z: 2 }, { type: 'lamp', x: 5, z: 10 }, { type: 'lamp', x: 7, z: 22 },
      { type: 'exit', x: 36, z: 7 },
    ],
    objectives: [
      ['Find the yellow key', s => s.items.has('key:yellow') || s.opened.has('24,2')],
      ['Get the plank from the yellow room', s => s.items.has('plank') || s.flags.has('plank:5,26')],
      ['Cross the pit to the red key', s => s.items.has('key:red') || s.opened.has('24,12')],
      ['Find all 6 code numbers on the walls', s => s.cluesSeen.size >= 6],
      ['Take the red portal and open the iron door', s => s.opened.has('30,24')],
      ['Take the green portal… and RUN!', s => s.flags.has('arena')],
      ['Collect all 7 cheese', s => s.cheese.size >= 7],
      ['Escape through the exit gate', s => s.done],
    ],
  };
}

// ---------------------------------------------------------------- Chapter 3
function chapter3() {
  const g = new Grid(52, 36);
  // Start: cheese obstacle course
  g.rect(1, 1, 3, 5, 'z').rect(4, 1, 12, 5, '~');
  g.path('1', [4, 3, '1'], [5, 3, '2'], [6, 3, '3'], [6, 2, '2'], [7, 2, '3'], [8, 2, '2'], [8, 3, '1'],
    [8, 4, '2'], [9, 4, '3'], [10, 4, '2'], [10, 3, '1'], [11, 3, '2'], [12, 3, '1']);
  g.rect(13, 1, 15, 5);
  // Factory hallways
  const cols = [3, 10, 20, 30, 38], rows = [9, 15, 21, 27, 33];
  for (const z of rows) g.h(z, 3, 38);
  for (const x of cols) g.v(x, 9, 33);
  g.set(15, 15, '#').set(25, 21, '#').set(3, 24, '#').set(30, 12, '#').set(6, 27, '#');
  g.set(38, 18, '#').set(20, 30, '#').set(34, 33, '#').set(3, 30, '#');
  // Rooms (inside lattice cells)
  g.rect(5, 11, 8, 13).set(4, 12, '.');            // A: locker room (axe)
  g.rect(12, 11, 18, 13).set(15, 10, 'X');         // B: plank wall
  g.rect(22, 11, 28, 13).set(25, 14, 'X');         // C: plank wall
  g.rect(32, 11, 36, 13).set(34, 10, '.');         // D
  g.rect(5, 17, 8, 19).set(4, 18, '.');            // E
  g.rect(12, 17, 18, 19).set(11, 18, '.');         // F
  g.rect(22, 17, 28, 19).set(25, 16, 'B');         // G: blue door
  g.rect(32, 17, 36, 19).set(31, 18, 'X');         // H: plank wall (secret key locker)
  g.rect(4, 22, 9, 26);                            // I: Cheese Wheel plaza
  g.rect(12, 23, 18, 25).set(15, 22, 'U');         // J: purple door
  g.rect(22, 23, 28, 25).set(21, 24, '.');         // K
  g.rect(32, 23, 36, 25).set(34, 22, 'E');         // L: exit gate → space teleporter
      g.rect(22, 29, 28, 31).set(25, 28, '.');         // O
  // Space (zone x 41–50): floating platforms, no walls
  g.rect(41, 29, 44, 32, 'o');
  g.path('o', [43, 27], [43, 25], [45, 25], [46, 25], [46, 23], [46, 22], [46, 20], [48, 20], [48, 18],
    [48, 17], [48, 15], [46, 15], [46, 13], [46, 12], [46, 10], [46, 8]);
  g.rect(44, 2, 49, 6, 'o');

  return {
    id: 'ch3', num: 3, name: 'Chapter 3', title: 'The Factory Depths',
    theme: 'factory', map: g.done(),
    styles: [
      { style: 'cheese', x0: 0, z0: 0, x1: 16, z1: 7 }, { style: 'green', x0: 4, z0: 16, x1: 9, z1: 20 },
      { style: 'green', x0: 4, z0: 28, x1: 19, z1: 32 }, { style: 'cheese', x0: 4, z0: 22, x1: 9, z1: 26 },
    ],
    spawn: [2, 3], code: null, cheeseNeeded: 10,
    exitNeeds: [],
    zones: [{ kind: 'space', x0: 40, z0: 0, x1: 51, z1: 35 }],
    mice: [
      { x: 20, z: 21, color: '#6b6f78', speed: 1.12 },
      { x: 30, z: 33, color: '#7a6b5a', speed: 1.05 },
    ],
    objects: [
      { type: 'cheese', x: 8, z: 4 }, { type: 'cheese', x: 16, z: 12 }, { type: 'cheese', x: 27, z: 12 },
      { type: 'cheese', x: 36, z: 13 }, { type: 'cheese', x: 13, z: 18 }, { type: 'cheese', x: 27, z: 18 },
      { type: 'cheese', x: 35, z: 18 }, { type: 'cheese', x: 7, z: 25 }, { type: 'cheese', x: 17, z: 24 },
      { type: 'cheese', x: 27, z: 30 },
      { type: 'drop', x: 15, z: 3, to: [3, 9], label: 'Slide down' },
      { type: 'locker', x: 5, z: 11, contains: 'axe' },
      { type: 'locker', x: 6, z: 11, contains: null },
      { type: 'locker', x: 8, z: 11, contains: 'note:Plank walls break with an axe. Some walls just need a push…' },
      { type: 'locker', x: 12, z: 11, contains: 'key:blue' },
      { type: 'locker', x: 22, z: 11, contains: null },
      { type: 'locker', x: 32, z: 11, contains: 'note:Lost a key in the far east room. — Night Guard' },
      { type: 'locker', x: 22, z: 17, contains: 'key:purple' },
      { type: 'locker', x: 36, z: 17, contains: null },
      { type: 'locker', x: 32, z: 17, contains: null },
      { type: 'locker', x: 12, z: 17, contains: null },
      { type: 'locker', x: 28, z: 29, contains: null },
      { type: 'soda', x: 25, z: 24 },
      { type: 'wheel', x: 6, z: 23 },
      { type: 'portal', x: 34, z: 25, to: [42, 31], color: '#c08bff', label: 'Teleporter to ???' },
      { type: 'orbitcheese', x: 46, z: 4 },
      { type: 'checkpoint', x: 3, z: 9 }, { type: 'checkpoint', x: 20, z: 15 },
      { type: 'checkpoint', x: 34, z: 23 }, { type: 'checkpoint', x: 42, z: 30 },
      { type: 'checkpoint', x: 13, z: 5 },
      { type: 'shelf', x: 12, z: 13 }, { type: 'shelf', x: 18, z: 11 }, { type: 'shelf', x: 32, z: 19 },
      { type: 'crates', x: 28, z: 23 }, { type: 'crates', x: 22, z: 31 }, { type: 'crates', x: 18, z: 19 },
      { type: 'lamp', x: 14, z: 3 }, { type: 'lamp', x: 15, z: 12 }, { type: 'lamp', x: 25, z: 12 },
      { type: 'lamp', x: 34, z: 12 }, { type: 'lamp', x: 25, z: 18 }, { type: 'lamp', x: 6, z: 24 },
      { type: 'lamp', x: 15, z: 24 }, { type: 'lamp', x: 34, z: 24 }, { type: 'lamp', x: 25, z: 30 },
      { type: 'lamp', x: 15, z: 30 }, { type: 'lamp', x: 3, z: 9 }, { type: 'lamp', x: 20, z: 27 },
    ],
    objectives: [
      ['Beat the cheese obstacle course', s => s.flags.has('slid')],
      ['Search the lockers for an axe', s => s.items.has('axe')],
      ['Smash plank walls to find the blue key', s => s.items.has('key:blue') || s.opened.has('25,16')],
      ['Open the blue door for the purple key', s => s.items.has('key:purple') || s.opened.has('15,22')],
      ['Collect all 10 cheese', s => s.cheese.size >= 10],
      ['Open the exit gate and take the teleporter', s => s.flags.has('space')],
      ['Reach the cheese in orbit!', s => s.done],
    ],
  };
}

export const CHAPTERS = [chapter1(), chapter2(), chapter3()];
export const getChapter = id => CHAPTERS.find(c => c.id === id);
