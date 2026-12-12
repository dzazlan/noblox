// Pawprint Clinic – game data. A cosy evening-shift animal clinic (kid-friendly, nothing scary).

export const SPECIES = {
  puppy:   { name: 'Puppy',   color: '#c98d52', ears: 'flop',  tail: 'wag',   size: 1.0 },
  kitten:  { name: 'Kitten',  color: '#f0a050', ears: 'point', tail: 'long',  size: 0.9 },
  bunny:   { name: 'Bunny',   color: '#f4f0ea', ears: 'long',  tail: 'puff',  size: 0.9 },
  piglet:  { name: 'Piglet',  color: '#f6b6c2', ears: 'small', tail: 'curl',  size: 1.0 },
  duck:    { name: 'Duckling', color: '#ffd84a', ears: 'none', tail: 'puff',  size: 0.85, beak: '#ff9a2a' },
  hamster: { name: 'Hamster', color: '#e8b070', ears: 'round', tail: 'none',  size: 0.75 },
  turtle:  { name: 'Turtle',  color: '#7cc46a', ears: 'none',  tail: 'none',  size: 0.9, shell: '#4a8a3a' },
  lamb:    { name: 'Lamb',    color: '#ffffff', ears: 'flop',  tail: 'puff',  size: 0.95, fluffy: true },
};
// what a pretender REALLY is (shown in photo / security camera)
export const SNEAKS = {
  raccoon: { name: 'Raccoon', color: '#8a8a92', ears: 'round', tail: 'stripe', size: 1.0, stripe: '#3a3a40' },
  fox:     { name: 'Fox',     color: '#e8742a', ears: 'point', tail: 'bushy',  size: 1.0, tip: '#ffffff' },
  goose:   { name: 'Goose',   color: '#f2f2f2', ears: 'none',  tail: 'puff',   size: 1.05, beak: '#ff8a1a' },
};

export const NAMES = ['Biscuit', 'Pip', 'Mochi', 'Peanut', 'Daisy', 'Waffles', 'Pebble', 'Noodle', 'Toffee', 'Bean', 'Cookie', 'Sunny', 'Button', 'Maple', 'Pudding', 'Ziggy', 'Coco', 'Olive', 'Jelly', 'Nugget', 'Poppy', 'Tiki', 'Muffin', 'Sprout', 'Kiwi', 'Bubbles', 'Hazel', 'Pickle', 'Lulu', 'Rolo'];

export const ITEMS = {
  honey:   { icon: '🍯', name: 'Honey syrup', color: '#ffb020' },
  bandage: { icon: '🩹', name: 'Bandage',     color: '#ffcf9a' },
  ice:     { icon: '🧊', name: 'Ice pack',    color: '#8fd8ff' },
  cream:   { icon: '🧴', name: 'Cream',       color: '#f2f2ff' },
  tea:     { icon: '🍵', name: 'Warm tea',    color: '#8fd06a' },
  teddy:   { icon: '🧸', name: 'Teddy',       color: '#b07840' },
};
export const SYMPTOMS = {
  sneezy: { icon: '🤧', name: 'Sneezy',    item: 'honey' },
  paw:    { icon: '🐾', name: 'Sore paw',  item: 'bandage' },
  hot:    { icon: '🥵', name: 'Too hot',   item: 'ice' },
  itchy:  { icon: '😣', name: 'Itchy fur', item: 'cream' },
  tummy:  { icon: '🤢', name: 'Tummy ache', item: 'tea' },
  nervous:{ icon: '😟', name: 'Nervous',   item: 'teddy' },
};
export const FIX_TOOLS = [
  { id: 'sponge', icon: '🧽', name: 'Sponge' }, { id: 'cream', icon: '🧴', name: 'Cream' }, { id: 'plaster', icon: '🩹', name: 'Plaster' },
  { id: 'brush', icon: '🪮', name: 'Comb' }, { id: 'bow', icon: '🎀', name: 'Bow' }, { id: 'sticker', icon: '⭐', name: 'Brave sticker' },
];

// rooms: x centre of each room (north side of the hallway)
export const ROOMS = [
  { id: 1, x: 0,   kind: 'check', label: 'Room 1' },
  { id: 2, x: 8,   kind: 'check', label: 'Room 2' },
  { id: 3, x: 16,  kind: 'check', label: 'Room 3' },
  { id: 4, x: 24,  kind: 'check', label: 'Room 4' },
  { id: 5, x: -8,  kind: 'xray',  label: 'X-ray', from: 2, color: '#4aa3ff' },
  { id: 6, x: -16, kind: 'heart', label: 'Heart Room', from: 3, color: '#ff6b8a' },
  { id: 7, x: -24, kind: 'fix',   label: 'Fix-it Room', from: 4, color: '#ffb020' },
];

// pretender tells, unlocked by shift
export const TELLS = [
  { id: 'zipper',  from: 1, how: 'look',   hint: 'It has a zipper — it\'s a costume!' },
  { id: 'shoes',   from: 1, how: 'look',   hint: 'Animals don\'t wear sneakers!' },
  { id: 'mismatch',from: 1, how: 'look',   hint: 'Its ears don\'t match!' },
  { id: 'photo',   from: 2, how: 'photo',  hint: 'The photo shows who it really is!' },
  { id: 'camera',  from: 3, how: 'camera', hint: 'The camera shows who it really is!' },
];

export const UPGRADES = [
  { id: 'scanner', icon: '🔬', name: 'Quick scanner', desc: 'Scans finish faster', price: [80, 200, 450] },
  { id: 'skates',  icon: '🛼', name: 'Roller shoes',  desc: 'Walk faster', price: [100, 260, 520] },
  { id: 'chairs',  icon: '🛋️', name: 'Comfy chairs',  desc: 'Patients wait longer happily', price: [90, 220, 480] },
  { id: 'cocoa',   icon: '☕', name: 'Big cocoa mug', desc: 'You get sleepy slower', price: [70, 180, 400] },
  { id: 'bell',    icon: '🔔', name: 'Lucky bell',    desc: 'More coins from every patient', price: [150, 380, 800] },
];
export const UNIFORMS = [
  { id: 'teal',   name: 'Teal scrubs',   shirt: '#2bb5a8', pants: '#1f8a80', price: 0 },
  { id: 'blue',   name: 'Blue scrubs',   shirt: '#3a7de8', pants: '#2a5ab0', price: 60 },
  { id: 'pink',   name: 'Pink scrubs',   shirt: '#ff8fb8', pants: '#d0628a', price: 60 },
  { id: 'purple', name: 'Purple scrubs', shirt: '#8a5ae8', pants: '#6040b0', price: 120 },
  { id: 'gold',   name: 'Gold scrubs',   shirt: '#ffcc33', pants: '#c89a10', price: 500 },
  { id: 'white',  name: 'Doctor coat',   shirt: '#f4f4f4', pants: '#3a4a6a', price: 1000 },
];

export function shiftConfig(n) {
  return {
    patients: Math.min(4 + n * 2, 22),
    pretenderChance: n === 1 ? 0.3 : Math.min(0.45, 0.3 + n * 0.02),
    maxWaiting: Math.min(1 + Math.ceil(n / 2), 4),
    spawnEvery: Math.max(9, 18 - n),
    patience: Math.max(80, 150 - n * 6),          // seconds a patient waits happily
    special: n >= 2,
    ambulance: n >= 4,
    puddles: n >= 2,
    hints: n <= 2,                                 // glowing shelf hint for little learners
  };
}

export function newClinicState() {
  return { v: 1, shift: 1, coins: 0, stars: {}, best: 0, upgrades: {}, uniform: 'teal', owned: ['teal'], helped: 0, spotted: 0 };
}
