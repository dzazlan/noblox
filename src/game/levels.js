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
import CH2_MAP from './maps/ch2-map.js';
import CH3_MAP from './maps/ch3-map.js';

export const TILE = 4;
export const WALL_H = 7;
export const PLATFORM_H = { '1': 0.8, '2': 1.6, '3': 2.4 };
export const DOOR_KEYS = { R: 'red', G: 'green', B: 'blue', Y: 'yellow', U: 'purple', W: 'white', A: 'grey', O: 'orange', N: 'silver' };
// Doors opened by events instead of keys: D button door, L spawn large door, C red-cheese door, Z ??? door, g grey gate
export const FLAG_DOORS = { L: 'ch1done', C: 'redbutton', Z: 'spacedone', g: 'greybuttons', h: 'spawnwall', k: 'lever', m: 'comp1', q: 'comp3', j: 'glowdoor', f: 'fireout' };
export const KEY_COLORS = {
  red: '#e8423a', green: '#38c75a', blue: '#3a7de8', yellow: '#f2c230', purple: '#9a4be8', secret: '#f5f0e0', white: '#f4f4f4', grey: '#8a8f96', orange: '#ff8a1f', silver: '#c9d1d9',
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
// The Emmental Cheese Maze. Laid out from published walkthroughs of the real chapter:
// no safe zone, L-shaped spawn hallway with a walled corner room, ladder + lever into the maze,
// a window to a secret room, ventilation zone, four lock rooms, wooden plank room, jump map,
// two walled rooms (30-second button), Broken Road, boss chase, keypad 129734.
function chapter2() {
  return {
    id: 'ch2', num: 2, name: 'Chapter 2', title: 'The Emmental Maze',
    theme: 'cheese', map: CH2_MAP,
    styles: [
      { style: 'factory', x0: 0, z0: 0, x1: 13, z1: 9 }, { style: 'green', x0: 13, z0: 0, x1: 19, z1: 4 },
      { style: 'factory', x0: 0, z0: 10, x1: 4, z1: 13 }, { style: 'factory', x0: 27, z0: 14, x1: 39, z1: 18 },
      { style: 'wood', x0: 12, z0: 30, x1: 17, z1: 35 }, { style: 'factory', x0: 47, z0: 29, x1: 59, z1: 39 },
      { style: 'green', x0: 31, z0: 22, x1: 35, z1: 25 }, { style: 'green', x0: 39, z0: 14, x1: 43, z1: 18 },
    ],
    spawn: [4, 2], code: '129734', cheeseNeeded: 7, noSafeZone: true,
    exitNeeds: [],
    mice: [
      { x: 23, z: 27, color: '#9a7350', speed: 1.12 },
      { x: 48, z: 3, color: '#9a7350', speed: 1.0, arena: true },
      { x: 48, z: 4, color: '#8a6a4a', speed: 0.95, arena: true },
    ],
    objects: [
      // spawn: ladder over the wall, lever opens the door into the maze
      { type: 'ladder', x: 2, z: 8, to: [3, 12], label: 'Climb the ladder' },
      { type: 'ladder', x: 1, z: 11, to: [2, 7], label: 'Climb back over' },
      { type: 'lever', x: 3, z: 11, flag: 'lever', label: 'Pull the lever' },
      // secret room (seen through the spawn window), reached by the secret passage portal in the vents
      { type: 'portal', x: 36, z: 15, to: [16, 2], color: '#ffffff', label: 'Secret passage' },
      { type: 'cheese', x: 18, z: 1, table: true },
      { type: 'key', color: 'yellow', x: 17, z: 3, table: true },
      { type: 'portal', x: 14, z: 3, to: [29, 16], color: '#ffffff', label: 'Back', redflash: true },
      // Broken Road: green key
      { type: 'key', color: 'green', x: 2, z: 14 },
      // yellow lock room = wooden plank room (blue key + cheese, drop to the walled room)
      { type: 'key', color: 'blue', x: 13, z: 34, table: true },
      { type: 'cheese', x: 16, z: 31, table: true },
      { type: 'drop', x: 16, z: 34, to: [21, 33], label: 'Drop down' },
      // green lock room -> boss chase
      { type: 'portal', x: 42, z: 16, to: [56, 3], color: '#5aff7a', label: 'Green portal', rage: true },
      { type: 'key', color: 'red', x: 49, z: 26, table: true },
      { type: 'cheese', x: 50, z: 25, table: true },
      { type: 'portal', x: 50, z: 26, to: [41, 16], color: '#5aff7a', label: 'Back' },
      ...[[51, 2], [53, 4], [57, 6], [57, 11], [55, 16], [51, 15], [49, 19], [50, 22]].map(([x, z]) => ({ type: 'crates', x, z, free: true })),
      // blue lock room = jump map; the button opens the walled room at spawn
      { type: 'button', x: 41, z: 40, flag: 'spawnwall', label: 'Spawn wall' },
      { type: 'portal', x: 40, z: 41, to: [28, 39], color: '#3a7de8', label: 'Back' },
      // walled rooms
      { type: 'cheese', x: 9, z: 5, table: true },
      { type: 'button', x: 5, z: 5, opens: [21, 35], timer: 30, label: 'Maze wall' },
      { type: 'cheese', x: 21, z: 37, table: true, flag: 'mazecheese' },
      // red lock room in the A-shaped corridor, cheese in front -> keypad room
      { type: 'cheese', x: 33, z: 26, table: true },
      { type: 'portal', x: 34, z: 23, to: [49, 34], color: '#ff5a5a', label: 'Red portal', scare: true },
      { type: 'clue', x: 48, z: 31, digit: 0 }, { type: 'clue', x: 50, z: 30, digit: 1 }, { type: 'clue', x: 52, z: 30, digit: 2 },
      { type: 'clue', x: 53, z: 32, digit: 3 }, { type: 'clue', x: 48, z: 37, digit: 4 }, { type: 'clue', x: 51, z: 38, digit: 5 },
      { type: 'statrat', x: 52, z: 31, hidden: true }, { type: 'statrat', x: 52, z: 37, hidden: true },
      { type: 'cheese', x: 57, z: 34, table: true },
      { type: 'portal', x: 48, z: 38, to: [30, 16], color: '#ffffff', label: 'Back toward the secret room' },
      { type: 'exit', x: 46, z: 43 },
      // checkpoints & decor
      { type: 'checkpoint', x: 3, z: 12 }, { type: 'checkpoint', x: 27, z: 16 }, { type: 'checkpoint', x: 49, z: 33 },
      { type: 'checkpoint', x: 30, z: 38 }, { type: 'checkpoint', x: 41, z: 15 },
      { type: 'shelf', x: 3, z: 2 }, { type: 'shelf', x: 11, z: 2 }, { type: 'crates', x: 2, z: 5 },
      { type: 'lamp', x: 6, z: 2 }, { type: 'lamp', x: 2, z: 6 }, { type: 'lamp', x: 16, z: 2 }, { type: 'lamp', x: 2, z: 12 },
      { type: 'lamp', x: 33, z: 16 }, { type: 'lamp', x: 41, z: 16 }, { type: 'lamp', x: 15, z: 32 }, { type: 'lamp', x: 21, z: 37 },
      { type: 'lamp', x: 33, z: 24 }, { type: 'lamp', x: 51, z: 34 }, { type: 'lamp', x: 57, z: 34 }, { type: 'lamp', x: 53, z: 3 },
      { type: 'lamp', x: 49, z: 22 }, { type: 'lamp', x: 35, z: 39 }, { type: 'lamp', x: 23, z: 27 }, { type: 'lamp', x: 11, z: 19 },
      { type: 'lamp', x: 39, z: 29 }, { type: 'lamp', x: 9, z: 41 }, { type: 'lamp', x: 43, z: 42 }, { type: 'lamp', x: 25, z: 13 },
    ],
    objectives: [
      ['Climb the ladder and pull the lever', s => s.flags.has('lever')],
      ['Find the secret passage in the vents — Yellow Key', s => s.items.has('key:yellow') || s.opened.has('14,30')],
      ['Cross the Broken Road — Green Key', s => s.items.has('key:green') || s.opened.has('39,16')],
      ['Yellow room (wooden plank room) — Blue Key', s => s.items.has('key:blue') || s.opened.has('29,39')],
      ['Green room portal… RUN! — Red Key', s => s.items.has('key:red') || s.opened.has('33,25')],
      ['Blue room jump map — press the button', s => s.flags.has('spawnwall')],
      ['Spawn walled room button — maze wall opens for 30 s', s => s.flags.has('mazecheese')],
      ['Red room portal — keypad code from the walls', s => s.opened.has('54,34')],
      ['Collect all 7 cheese and escape', s => s.done],
    ],
  };
}

// ---------------------------------------------------------------- Chapter 3
// Laid out from the published Chapter 3 walkthrough: 15 cheese, code door 1734, keycards,
// computers, toolbox, axe, fire extinguisher, rafters, cheese-count wall, cheese hallway, orbit.
function chapter3() {
  return {
    id: 'ch3', num: 3, name: 'Chapter 3', title: 'The Office Labyrinth',
    theme: 'factory', map: CH3_MAP,
    styles: [
      { style: 'cheese', x0: 0, z0: 0, x1: 16, z1: 6 }, { style: 'green', x0: 7, z0: 14, x1: 17, z1: 21 },
      { style: 'cheese', x0: 27, z0: 37, x1: 43, z1: 40 }, { style: 'green', x0: 21, z0: 11, x1: 29, z1: 19 },
    ],
    zones: [{ kind: 'space', x0: 46, z0: 0, x1: 55, z1: 41 }],
    spawn: [2, 3], code: '1734', cheeseNeeded: 15,
    exitNeeds: [],
    mice: [
      { x: 20, z: 10, color: '#9a7350', speed: 1.15 },
      { x: 44, z: 20, color: '#8a6a4a', speed: 1.05 },
    ],
    objects: [
      { type: 'drop', x: 15, z: 3, to: [4, 10], label: 'Drop down' },
      // the hole -> code door 1734 -> blue card + cheese
      { type: 'clue', x: 6, z: 15, digit: 0 }, { type: 'clue', x: 6, z: 18, digit: 1 }, { type: 'clue', x: 6, z: 21, digit: 2 }, { type: 'clue', x: 6, z: 24, digit: 3 },
      { type: 'key', color: 'blue', card: true, x: 5, z: 30, table: true },
      { type: 'cheese', x: 7, z: 30, table: true },
      // office
      { type: 'cheese', x: 15, z: 16, table: true },
      ...[[10, 16], [12, 16], [10, 19], [12, 19]].map(([x, z]) => ({ type: 'desk', x, z })),
      { type: 'locker', x: 16, z: 20, contains: ['cheese', 'soda'] },
      { type: 'key', color: 'red', card: true, x: 19, z: 14, table: true },        // behind the orange door
      { type: 'item', item: 'computerkey', label: 'Computer key', x: 20, z: 21, table: true }, // blue room
      // computer 1 (opposite the orange door) opens a closet
      { type: 'pc', x: 6, z: 26, needs: 'computerkey', flag: 'comp1' },
      { type: 'cheese', x: 9, z: 23, table: true },
      // path right from the hole: lockers with cheese + board, red door to the final cheese
      { type: 'locker', x: 14, z: 13, contains: ['cheese', 'board'] },
      { type: 'locker', x: 13, z: 13, contains: ['cheese'] },
      { type: 'cheese', x: 17, z: 12, table: true, to: [29, 38], toMsg: 'Whoa… a cheese hallway?' },
      // second blue door -> gap -> orange card + lockers
      { type: 'key', color: 'orange', card: true, x: 4, z: 16, table: true },
      { type: 'locker', x: 4, z: 17, contains: ['cheese'] },
      // orange door next to the keycode door: computer 2, broken computer 3, lockers
      { type: 'pc', x: 2, z: 25, needs: 'computerkey', flag: 'comp2' },
      { type: 'pc', x: 2, z: 27, needs: 'toolbox', after: 'comp2', flag: 'comp3', broken: true },
      { type: 'locker', x: 4, z: 25, contains: ['cheese'] },
      // plaza with the cheese-count wall
      { type: 'countwall', x: 25, z: 12 },
      { type: 'cheese', x: 18, z: 25, table: true },
      { type: 'locker', x: 21, z: 25, contains: ['toolbox', 'axe'] },
      { type: 'ladder', x: 19, z: 24, to: [31, 1], label: 'Climb the pillar' },
      { type: 'ladder', x: 30, z: 2, to: [20, 25], label: 'Climb down' },
      { type: 'cheese', x: 35, z: 1, table: true },                                // rafters
      { type: 'locker', x: 30, z: 15, contains: ['extinguisher'] },
      { type: 'cheese', x: 34, z: 15, table: true },
      // right path: plank wall -> lockers (key, board, cheese)
      { type: 'locker', x: 42, z: 13, contains: ['key:silver', 'board', 'cheese'] },
      // red door left of the plank wall: fire -> cheese
      { type: 'cheese', x: 37, z: 17, table: true },
      // red door inside the keycode room (silver key) -> gap -> cheese, then back to the very beginning
      { type: 'cheese', x: 12, z: 29, table: true, flag: 'ch3c13' },
      { type: 'endgame', x: 8, z: 29, after: 'ch3c13', to: [2, 3] },
      // cheese hallway (scripted) and the glowing door
      { type: 'scripted', x: 35, z: 38, to: [2, 3] },
      { type: 'statrat', x: 42, z: 38, hidden: true, facing: -Math.PI / 2 },
      { type: 'portal', x: 31, z: 17, to: [47, 37], color: '#ffffff', label: 'Glowing passage' },
      { type: 'orbitcheese', x: 51, z: 14 },
      // checkpoints & decor
      { type: 'checkpoint', x: 4, z: 10 }, { type: 'checkpoint', x: 24, z: 16 }, { type: 'checkpoint', x: 47, z: 37 }, { type: 'checkpoint', x: 6, z: 14 },
      { type: 'lamp', x: 14, z: 3 }, { type: 'lamp', x: 10, z: 10 }, { type: 'lamp', x: 30, z: 10 }, { type: 'lamp', x: 12, z: 17 }, { type: 'lamp', x: 25, z: 15 },
      { type: 'lamp', x: 6, z: 20 }, { type: 'lamp', x: 3, z: 26 }, { type: 'lamp', x: 19, z: 21 }, { type: 'lamp', x: 19, z: 15 }, { type: 'lamp', x: 20, z: 24 },
      { type: 'lamp', x: 34, z: 13 }, { type: 'lamp', x: 41, z: 13 }, { type: 'lamp', x: 37, z: 16 }, { type: 'lamp', x: 33, z: 1 }, { type: 'lamp', x: 35, z: 38 },
      { type: 'lamp', x: 44, z: 18 }, { type: 'lamp', x: 34, z: 26 }, { type: 'lamp', x: 7, z: 29 }, { type: 'lamp', x: 11, z: 29 },
    ],
    objectives: [
      ['Beat the obstacle course and drop into the hallway', s => s.flags.has('slid')],
      ['Through the hole: code door — Blue Card', s => s.items.has('key:blue') || s.opened.has('17,20')],
      ['Blue room — Computer Key', s => s.items.has('computerkey')],
      ['Hack the computers (hold Use until the screen turns green)', s => s.flags.has('comp1') && s.flags.has('comp2')],
      ['Find the axe, toolbox and fire extinguisher in lockers', s => s.items.has('axe') && s.items.has('toolbox') && s.items.has('extinguisher')],
      ['Repair the broken computer', s => s.flags.has('comp3')],
      ['Put out the fire behind the red door', s => s.flags.has('fireout')],
      ['Collect all 15 cheese', s => s.cheese.size >= 15],
      ['Go through the glowing door and reach the cheese in orbit', s => s.done],
    ],
  };
}


export const CHAPTERS = [chapter1(), chapter2(), chapter3()];
export const getChapter = id => CHAPTERS.find(c => c.id === id);
