// Garden Grove – game data. Our own take on the "buy seeds, grow, harvest, sell" garden genre.
// Times are in real seconds; growth keeps going while the game is closed (timestamps).

export const RARITY = {
  common:    { name: 'Common',    color: '#a9b4be', stockChance: 1.0,  stock: [5, 20] },
  uncommon:  { name: 'Uncommon',  color: '#5bd16b', stockChance: 0.8,  stock: [3, 8] },
  rare:      { name: 'Rare',      color: '#4aa3ff', stockChance: 0.5,  stock: [2, 5] },
  epic:      { name: 'Epic',      color: '#b06bff', stockChance: 0.3,  stock: [1, 3] },
  legendary: { name: 'Legendary', color: '#ffc93c', stockChance: 0.15, stock: [1, 2] },
  mythical:  { name: 'Mythical',  color: '#ff6b9e', stockChance: 0.08, stock: [1, 2] },
  divine:    { name: 'Divine',    color: '#ff9a3c', stockChance: 0.03, stock: [1, 1] },
  prismatic: { name: 'Prismatic', color: '#7df9ff', stockChance: 0.01, stock: [1, 1] },
};

// shape: how the plant is drawn. multi: keeps producing fruit. fruits: max fruits on the plant.
export const CROPS = [
  { id: 'carrot',     name: 'Carrot',      rarity: 'common',    price: 10,       sell: 30,     grow: 25,   multi: false, weight: 0.25, shape: 'root',   color: '#ff8a1f', leaf: '#4caf50' },
  { id: 'strawberry', name: 'Strawberry',  rarity: 'common',    price: 50,       sell: 25,     grow: 40,   multi: true,  regrow: 20,  fruits: 5, weight: 0.3,  shape: 'bush',  color: '#e8323c', leaf: '#3f9a3f' },
  { id: 'blueberry',  name: 'Blueberry',   rarity: 'uncommon',  price: 300,      sell: 45,     grow: 60,   multi: true,  regrow: 30,  fruits: 6, weight: 0.2,  shape: 'bush',  color: '#3b5bd6', leaf: '#2f7d4a' },
  { id: 'tulip',      name: 'Orange Tulip',rarity: 'uncommon',  price: 500,      sell: 767,    grow: 60,   multi: false, weight: 0.05, shape: 'flower', color: '#ff8a1f', leaf: '#4caf50' },
  { id: 'tomato',     name: 'Tomato',      rarity: 'rare',      price: 700,      sell: 70,     grow: 90,   multi: true,  regrow: 40,  fruits: 5, weight: 0.45, shape: 'vine',  color: '#e53935', leaf: '#3f9a3f' },
  { id: 'daffodil',   name: 'Daffodil',    rarity: 'rare',      price: 900,      sell: 903,    grow: 90,  multi: false, weight: 0.16, shape: 'flower', color: '#ffe23f', leaf: '#4caf50' },
  { id: 'corn',       name: 'Corn',        rarity: 'rare',      price: 1200,     sell: 110,    grow: 120,  multi: true,  regrow: 50,  fruits: 3, weight: 1.9,  shape: 'stalk', color: '#ffd23f', leaf: '#6aa84f' },
  { id: 'watermelon', name: 'Watermelon',  rarity: 'epic',      price: 2500,     sell: 2708,   grow: 240,  multi: false, weight: 7,    shape: 'melon',  color: '#2e8b3a', leaf: '#4caf50' },
  { id: 'pumpkin',    name: 'Pumpkin',     rarity: 'epic',      price: 3000,     sell: 3069,   grow: 270,  multi: false, weight: 6,    shape: 'melon',  color: '#ff8a1f', leaf: '#4caf50' },
  { id: 'apple',      name: 'Apple',       rarity: 'legendary', price: 3250,     sell: 248,    grow: 360,  multi: true,  regrow: 90,  fruits: 6, weight: 2.8,  shape: 'tree',  color: '#e53935', leaf: '#3a8f3a' },
  { id: 'bamboo',     name: 'Bamboo',      rarity: 'legendary', price: 4000,     sell: 3610,   grow: 300,  multi: false, weight: 3.8,  shape: 'bamboo', color: '#8bc34a', leaf: '#8bc34a' },
  { id: 'coconut',    name: 'Coconut',     rarity: 'mythical',  price: 6000,     sell: 361,    grow: 600,  multi: true,  regrow: 150, fruits: 4, weight: 13,   shape: 'palm',  color: '#7a5230', leaf: '#3f9a3f' },
  { id: 'cactus',     name: 'Cactus',      rarity: 'mythical',  price: 15000,    sell: 3069,   grow: 600,  multi: true,  regrow: 180, fruits: 3, weight: 6.7,  shape: 'cactus', color: '#ff6b9e', leaf: '#3fa34d' },
  { id: 'dragonfruit',name: 'Dragon Fruit',rarity: 'mythical',  price: 50000,    sell: 4287,   grow: 900,  multi: true,  regrow: 240, fruits: 3, weight: 11,   shape: 'cactus', color: '#ff3fa0', leaf: '#5aa64a' },
  { id: 'mango',      name: 'Mango',       rarity: 'mythical',  price: 100000,   sell: 5866,   grow: 1200, multi: true,  regrow: 300, fruits: 5, weight: 14,   shape: 'tree',  color: '#ffb020', leaf: '#2f8a3a' },
  { id: 'grape',      name: 'Grape',       rarity: 'divine',    price: 850000,   sell: 7085,   grow: 1800, multi: true,  regrow: 420, fruits: 4, weight: 2.9,  shape: 'vine',  color: '#7b3fb0', leaf: '#4a8f3a' },
  { id: 'mushroom',   name: 'Mushroom',    rarity: 'divine',    price: 150000,   sell: 136278, grow: 1500, multi: false, weight: 25,   shape: 'shroom', color: '#e53935', leaf: '#f4efe0' },
  { id: 'pepper',     name: 'Pepper',      rarity: 'divine',    price: 1000000,  sell: 7220,   grow: 2400, multi: true,  regrow: 480, fruits: 5, weight: 5,    shape: 'bush',  color: '#d32f2f', leaf: '#3f9a3f' },
  { id: 'beanstalk',  name: 'Beanstalk',   rarity: 'prismatic', price: 10000000, sell: 25270,  grow: 3600, multi: true,  regrow: 600, fruits: 6, weight: 10,   shape: 'beanstalk', color: '#4caf50', leaf: '#2e7d32' },
];
export const crop = id => CROPS.find(c => c.id === id);

// Value = base × (weight / baseWeight)² × variant × (1 + Σ(mutation − 1))
export const VARIANTS = { gold: { name: 'Gold', mult: 20, color: '#ffd23f', chance: 0.01 }, rainbow: { name: 'Rainbow', mult: 50, color: '#ff6bd6', chance: 0.001 } };
export const MUTATIONS = {
  wet:      { name: 'Wet',      mult: 2,   color: '#5ab4ff' },
  chilled:  { name: 'Chilled',  mult: 2,   color: '#bfe9ff' },
  frozen:   { name: 'Frozen',   mult: 10,  color: '#8fd8ff' },
  shocked:  { name: 'Shocked',  mult: 100, color: '#fff36b' },
  moonlit:  { name: 'Moonlit',  mult: 2,   color: '#b9a6ff' },
  pollinated: { name: 'Pollinated', mult: 3, color: '#ffd23f' },
};

export function addMutation(fruit, m) {
  const ms = new Set(fruit.muts || []);
  if (ms.has(m) || ms.has('frozen') && (m === 'wet' || m === 'chilled')) return false;
  // Wet + Chilled = Frozen; only one of wet/chilled/frozen
  if ((m === 'wet' && ms.has('chilled')) || (m === 'chilled' && ms.has('wet'))) { ms.delete('wet'); ms.delete('chilled'); ms.add('frozen'); }
  else ms.add(m);
  fruit.muts = [...ms];
  return true;
}

export function fruitValue(f) {
  const c = crop(f.crop);
  const base = c.sell * Math.pow(f.weight / c.weight, 2);
  const variant = f.variant ? VARIANTS[f.variant].mult : 1;
  const mut = 1 + (f.muts || []).reduce((a, m) => a + (MUTATIONS[m].mult - 1), 0);
  return Math.max(1, Math.round(base * variant * mut));
}

export function rollFruit(cropId, rng = Math.random, luck = 1) {
  const c = crop(cropId);
  const r = rng();
  const weight = +(c.weight * (0.8 + r * 0.5 + (rng() < 0.02 ? 1.5 : 0))).toFixed(2);
  const v = rng();
  const variant = v < VARIANTS.rainbow.chance * luck ? 'rainbow' : v < VARIANTS.gold.chance * luck ? 'gold' : null;
  return { crop: cropId, weight, variant, muts: [] };
}

export const fruitLabel = f => [f.variant && VARIANTS[f.variant].name, ...(f.muts || []).map(m => MUTATIONS[m].name), crop(f.crop).name].filter(Boolean).join(' ');

// Weather events (rolled every 5 minutes, last ~2 minutes)
export const WEATHER = {
  sunny:   { name: 'Sunny',         icon: '☀️', growth: 1,   chance: 0.55 },
  rain:    { name: 'Rain',          icon: '🌧️', growth: 1.5, chance: 0.2,  mut: 'wet',     mutChance: 0.03 },
  storm:   { name: 'Thunderstorm',  icon: '⛈️', growth: 1.5, chance: 0.07, mut: 'wet',     mutChance: 0.03, lightning: true },
  snow:    { name: 'Snow',          icon: '❄️', growth: 1,   chance: 0.1,  mut: 'chilled', mutChance: 0.03 },
  night:   { name: 'Moonlit Night', icon: '🌙', growth: 1,   chance: 0.07, mut: 'moonlit', mutChance: 0.015 },
  rainbow: { name: 'Rainbow',       icon: '🌈', growth: 2,   chance: 0.01, luck: 25 },
};

// Gear
export const GEAR = [
  { id: 'can',       name: 'Watering Can',     price: 1000,   desc: 'Water a plant to make it grow faster (10 uses).', uses: 10, icon: '🚿' },
  { id: 'sprinkler', name: 'Sprinkler',        price: 20000,  desc: 'Place it: plants nearby grow 50% faster for 5 minutes.', icon: '💦', radius: 6, time: 300, growth: 1.5, luck: 1 },
  { id: 'gsprink',   name: 'Golden Sprinkler', price: 120000, desc: 'Plants nearby grow 2× faster and get Gold more often for 5 minutes.', icon: '✨', radius: 7, time: 300, growth: 2, luck: 3 },
  { id: 'egg',       name: 'Pet Egg',          price: 5000,   desc: 'Hatches into a garden pet that helps you.', icon: '🥚', hatch: 60 },
  { id: 'bed',       name: 'Bigger Garden',    price: 1000,   desc: 'Add another big planting bed (40 spots) to your garden.', icon: '🟫' },
];
export const BED_PRICES = [500, 5000, 40000, 300000]; // beds 5..8

export const PETS = [
  { id: 'bunny', name: 'Bunny', chance: 0.45, desc: 'Carrots and Strawberries sell for 50% more.', color: '#f2efe9' },
  { id: 'pup',   name: 'Puppy', chance: 0.35, desc: 'Digs up a free seed every 3 minutes.',       color: '#c08a52' },
  { id: 'bee',   name: 'Bee',   chance: 0.2,  desc: 'Sometimes pollinates fruit (Pollinated ×3).',  color: '#ffd23f' },
];

export const START = { coins: 100, seeds: { carrot: 0 }, beds: 4 };
export const MAX_BEDS = 8;

// Easy, fun ways to earn coins
export const QUESTS = [
  { type: 'harvest',   text: n => `Harvest ${n} crops`,            n: [3, 5, 8, 12] },
  { type: 'plant',     text: n => `Plant ${n} seeds`,              n: [2, 3, 5] },
  { type: 'coins',     text: n => `Pick up ${n} shiny coins`,      n: [3, 5, 8] },
  { type: 'butterfly', text: n => `Catch ${n} golden butterfl${n > 1 ? 'ies' : 'y'}`, n: [1, 2, 3] },
  { type: 'sell',      text: n => `Sell crops ${n} time${n > 1 ? 's' : ''}`, n: [1, 2] },
  { type: 'water',     text: n => `Water ${n} plants`,             n: [2, 4] },
];
