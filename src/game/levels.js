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

export const TILE = 4;
export const WALL_H = 7;
export const PLATFORM_H = { '1': 0.8, '2': 1.6, '3': 2.4 };
export const DOOR_KEYS = { R: 'red', G: 'green', B: 'blue', Y: 'yellow', U: 'purple' };
export const KEY_COLORS = {
  red: '#e8423a', green: '#38c75a', blue: '#3a7de8', yellow: '#f2c230', purple: '#9a4be8', secret: '#f5f0e0',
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
function chapter1() {
  const g = new Grid(32, 26);
  g.rect(1, 1, 4, 4, 'z').set(5, 2, '.').set(2, 5, '.');
  // corridor lattice of the green maze
  g.h(2, 5, 18).h(6, 1, 18).h(10, 1, 18).h(14, 1, 19);
  g.v(2, 5, 14).v(6, 2, 14).v(10, 2, 14).v(14, 2, 14).v(18, 1, 14);
  g.rect(10, 6, 14, 10);           // Shelf Hall landmark
  g.h(8, 3, 4);                    // dead end (cheese)
  g.h(12, 7, 8).v(8, 11, 12);      // little loop with a clue
  g.v(16, 3, 5);                   // dead end (green key)
  g.set(12, 2, '#').set(6, 4, '#').set(16, 10, '#').set(4, 6, '#');
  g.v(4, 1, 1, '#');
  // Green room
  g.rect(21, 1, 29, 5).set(19, 3, '.').set(20, 3, 'G');
  // Keypad storage room
  g.rect(21, 8, 29, 12).set(19, 10, '.').set(20, 10, 'K');
  // Red door → obstacle course over cheese goo
  g.set(20, 14, 'R');
  g.rect(21, 14, 30, 24, '~').rect(21, 14, 22, 15, '.');
  g.path('1', [23, 15, '1'], [24, 15, '2'], [25, 15, '1'], [26, 15, '2'], [27, 15, '3'], [28, 15, '2'],
    [28, 16, '1'], [28, 17, '2'], [28, 18, '2'], [27, 18, '1'], [26, 18, '2'], [25, 18, '3'], [24, 18, '2'],
    [24, 19, '1'], [24, 20, '2'], [24, 21, '1'], [25, 21, '1'], [26, 21, '1']);
  g.rect(27, 21, 30, 24);
  // Pit corridor → blue key room
  g.v(2, 15, 19).h(19, 2, 10).rect(6, 19, 8, 19, 'P').rect(11, 17, 14, 21);
  // Blue door → exit hall → exit gate
  g.set(17, 15, 'B').rect(16, 16, 19, 21).set(17, 22, 'E').rect(16, 23, 19, 24);

  return {
    id: 'ch1', num: 1, name: 'Chapter 1', title: 'The Green Maze',
    theme: 'cheese', map: g.done(),
    styles: [
      { style: 'green', x0: 0, z0: 0, x1: 5, z1: 5 }, { style: 'green', x0: 9, z0: 5, x1: 15, z1: 11 },
      { style: 'green', x0: 20, z0: 0, x1: 31, z1: 13 }, { style: 'green', x0: 10, z0: 16, x1: 20, z1: 25 },
      { style: 'factory', x0: 20, z0: 13, x1: 31, z1: 25 },
    ],
    spawn: [2, 2], code: '5172', cheeseNeeded: 9,
    exitNeeds: ['button'],
    mice: [{ x: 14, z: 12, color: '#5f8a4a', speed: 1 }],
    objects: [
      { type: 'cheese', x: 4, z: 8 }, { type: 'cheese', x: 18, z: 1 }, { type: 'cheese', x: 8, z: 12 },
      { type: 'cheese', x: 12, z: 8 }, { type: 'cheese', x: 28, z: 4 }, { type: 'cheese', x: 28, z: 11 },
      { type: 'cheese', x: 12, z: 18 }, { type: 'cheese', x: 28, z: 18 }, { type: 'cheese', x: 28, z: 24 },
      { type: 'key', color: 'green', x: 16, z: 5 },
      { type: 'plank', x: 26, z: 3 },
      { type: 'key', color: 'red', x: 24, z: 9 },
      { type: 'key', color: 'blue', x: 13, z: 20 },
      { type: 'soda', x: 6, z: 3 },
      { type: 'clue', x: 1, z: 10, digit: 0 }, { type: 'clue', x: 8, z: 6, digit: 1 },
      { type: 'clue', x: 16, z: 14, digit: 2 }, { type: 'clue', x: 23, z: 1, digit: 3 },
      { type: 'button', x: 30, z: 22, label: 'exit gate' },
      { type: 'portal', x: 30, z: 24, to: [18, 14], color: '#59d1ff', label: 'Back to the maze' },
      { type: 'checkpoint', x: 19, z: 3 }, { type: 'checkpoint', x: 21, z: 14 },
      { type: 'checkpoint', x: 10, z: 19 }, { type: 'checkpoint', x: 16, z: 16 },
      { type: 'shelf', x: 11, z: 7 }, { type: 'shelf', x: 13, z: 9 }, { type: 'shelf', x: 13, z: 7 },
      { type: 'shelf', x: 22, z: 12 }, { type: 'shelf', x: 26, z: 12 }, { type: 'shelf', x: 29, z: 8 },
      { type: 'shelf', x: 21, z: 5 }, { type: 'crates', x: 22, z: 8 }, { type: 'crates', x: 11, z: 21 },
      { type: 'lamp', x: 12, z: 8 }, { type: 'lamp', x: 25, z: 3 }, { type: 'lamp', x: 25, z: 10 },
      { type: 'lamp', x: 17, z: 18 }, { type: 'lamp', x: 2, z: 2 }, { type: 'lamp', x: 28, z: 22 },
      { type: 'lamp', x: 6, z: 14 },
      { type: 'exit', x: 17, z: 24 },
    ],
    objectives: [
      ['Find the green key', s => s.items.has('key:green') || s.opened.has('20,3')],
      ['Open the green door', s => s.opened.has('20,3')],
      ['Find all 4 code numbers on the walls', s => s.cluesSeen.size >= 4],
      ['Open the keypad door', s => s.opened.has('20,10')],
      ['Use the plank to cross the pit', s => s.flags.has('plank:6,19')],
      ['Open the red door and beat the goo course', s => s.flags.has('button')],
      ['Press the button', s => s.flags.has('button')],
      ['Collect all 9 cheese', s => s.cheese.size >= 9],
      ['Open the blue door and escape!', s => s.done],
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
  g.rect(5, 17, 8, 19).set(4, 18, 'H');            // E: lamp room (secret, loose panel)
  g.rect(12, 17, 18, 19).set(11, 18, '.');         // F
  g.rect(22, 17, 28, 19).set(25, 16, 'B');         // G: blue door
  g.rect(32, 17, 36, 19).set(31, 18, 'X');         // H: plank wall (secret key locker)
  g.rect(4, 22, 9, 26);                            // I: Cheese Wheel plaza
  g.rect(12, 23, 18, 25).set(15, 22, 'U');         // J: purple door
  g.rect(22, 23, 28, 25).set(21, 24, '.');         // K
  g.rect(32, 23, 36, 25).set(34, 22, 'E');         // L: exit gate → space teleporter
  g.rect(5, 29, 8, 29).set(8, 30, 'Q').set(8, 31, '.'); // M: secret corridor (isolated)
  g.rect(12, 29, 18, 31);                          // N: computer room (isolated)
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
      { type: 'locker', x: 36, z: 17, contains: 'secretkey' },
      { type: 'locker', x: 32, z: 17, contains: null },
      { type: 'locker', x: 12, z: 17, contains: null },
      { type: 'locker', x: 28, z: 29, contains: null },
      { type: 'soda', x: 25, z: 24 },
      { type: 'wheel', x: 6, z: 23 },
      { type: 'crack', x: 3, z: 18 },
      { type: 'colorlamp', x: 6, z: 18 },
      { type: 'drop', x: 8, z: 19, to: [5, 29], label: 'Jump into the hole', secret: true },
      { type: 'portal', x: 8, z: 31, to: [12, 30], color: '#ffffff', label: 'Teleporter', secret: true },
      { type: 'computer', x: 15, z: 31 },
      { type: 'portal', x: 34, z: 25, to: [42, 31], color: '#c08bff', label: 'Teleporter to ???' },
      { type: 'orbitcheese', x: 46, z: 4 },
      { type: 'checkpoint', x: 3, z: 9 }, { type: 'checkpoint', x: 20, z: 15 },
      { type: 'checkpoint', x: 34, z: 23 }, { type: 'checkpoint', x: 42, z: 30 },
      { type: 'checkpoint', x: 5, z: 29 }, { type: 'checkpoint', x: 13, z: 5 },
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
