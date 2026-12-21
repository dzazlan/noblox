// Sky Islands – an original island-hopping flight game. Data: islands, airports, aircraft, liveries.
// Units: metres, seconds. Forward is -Z for every aircraft model.

export const WORLD = 26000;          // the world is a square this many metres wide, centred on 0,0

// Islands: smooth hills. 'plateau' islands are flat at `elev` (airports sit on them).
export const ISLANDS = [
  { id: 'coral',  name: 'Coral Bay',       x: 0,     z: 0,     r: 3200, elev: 6,   plateau: true, peak: 60 },
  { id: 'palm',   name: 'Palm Key',        x: 7200,  z: -4600, r: 2000, elev: 4,   plateau: true, peak: 30 },
  { id: 'turtle', name: 'Turtle Island',   x: -6400, z: 4200,  r: 1300, elev: 3,   plateau: true, peak: 20 },
  { id: 'light',  name: 'Lighthouse Point', x: 8200, z: 6200,  r: 1900, elev: 5,   plateau: true, peak: 40 },
  { id: 'volcano', name: 'Volcano Island', x: -7000, z: -6800, r: 2600, elev: 0,   peak: 820, volcano: true },
  { id: 'atoll1', name: 'Lagoon Atoll',    x: 2600,  z: 7400,  r: 1500, elev: 2,   ring: true },
  { id: 'small1', x: -2600, z: -7600, r: 700, peak: 45 },
  { id: 'small2', x: 4200,  z: 2800,  r: 500, peak: 25 },
  { id: 'small3', x: -9800, z: 900,   r: 900, peak: 120 },
  { id: 'small4', x: 10800, z: -500,  r: 700, peak: 60 },
  { id: 'small5', x: -3500, z: 9800,  r: 600, peak: 30 },
];

// Airports. hdg = runway heading in radians (0 = towards -Z / north). len/wid in metres.
export const AIRPORTS = [
  { id: 'CBI', name: 'Coral Bay International', short: 'Coral Bay', island: 'coral', x: 0, z: 400, hdg: 0.35, len: 2800, wid: 50, elev: 6, size: 'large', tower: true, city: true },
  { id: 'PKA', name: 'Palm Key Airport', short: 'Palm Key', island: 'palm', x: 7200, z: -4600, hdg: 1.25, len: 1700, wid: 40, elev: 4, size: 'medium', tower: true },
  { id: 'LPA', name: 'Lighthouse Point Airfield', short: 'Lighthouse Pt', island: 'light', x: 8150, z: 6250, hdg: -0.5, len: 1400, wid: 35, elev: 5, size: 'medium', lighthouse: true },
  { id: 'TIS', name: 'Turtle Island Strip', short: 'Turtle Is.', island: 'turtle', x: -6400, z: 4200, hdg: 0.9, len: 750, wid: 25, elev: 3, size: 'small' },
  { id: 'LSB', name: 'Lagoon Seaplane Base', short: 'Lagoon Base', island: 'atoll1', x: 2600, z: 7400, hdg: 0, len: 0, wid: 0, elev: 0, size: 'water' },
  { id: 'VPH', name: 'Volcano Peak Heliport', short: 'Volcano Heli', island: 'volcano', x: -6150, z: -6100, hdg: 0, len: 0, wid: 0, elev: 0, size: 'heli' },
];

// Aircraft. Speeds in m/s. thrust = acceleration at full throttle (m/s²).
export const AIRCRAFT = [
  { id: 'trainer', cat: 'Light', name: 'Sky Trainer', emoji: '🛩️', kind: 'plane', shape: 'highwing', stall: 25, vmax: 72, thrust: 6, pitch: 1.2, roll: 2.4, rotate: 28, minRunway: 400, gearH: 1.3, size: 1, seats: 2, desc: 'Easy and slow. The best plane to learn on!' },
  { id: 'twinjet', cat: 'Airliners', name: 'Island Twinjet', emoji: '✈️', kind: 'plane', shape: 'jet2', stall: 58, vmax: 245, thrust: 4.6, pitch: 0.6, roll: 1.0, rotate: 70, minRunway: 1500, gearH: 2.7, size: 3.2, seats: 160, desc: 'A twin-engine airliner for 160 passengers.' },
  { id: 'bigjet', cat: 'Airliners', name: 'Cloud Jumbo', emoji: '🛫', kind: 'plane', shape: 'jet4', stall: 68, vmax: 255, thrust: 3.9, pitch: 0.45, roll: 0.75, rotate: 80, minRunway: 2400, gearH: 3.6, size: 5, seats: 400, desc: 'The biggest jet — four engines! Needs a long runway.' },
  { id: 'cargo', cat: 'Cargo', name: 'Cargo Lifter', emoji: '📦', kind: 'plane', shape: 'cargo', stall: 42, vmax: 165, thrust: 4, pitch: 0.7, roll: 1.0, rotate: 50, minRunway: 900, gearH: 2.6, size: 3, seats: 4, desc: 'Four propellers and a big belly for boxes.' },
  { id: 'float', cat: 'Amphibious', name: 'Float Hopper', emoji: '🌊', kind: 'plane', shape: 'float', water: true, stall: 28, vmax: 85, thrust: 5.5, pitch: 1.0, roll: 1.8, rotate: 32, minRunway: 500, gearH: 1.7, size: 1.6, seats: 19, desc: 'Lands on water or runways. Perfect for island hopping!' },
  { id: 'stunt', cat: 'Stunt', name: 'Loop Biplane', emoji: '🎪', kind: 'plane', shape: 'biplane', smoke: true, stall: 22, vmax: 98, thrust: 9, pitch: 2.4, roll: 4, rotate: 24, minRunway: 300, gearH: 1.3, size: 1, seats: 1, desc: 'Loops, rolls and coloured smoke trails!' },
  { id: 'heli', cat: 'Helicopters', name: 'Rescue Heli', emoji: '🚁', kind: 'heli', shape: 'heli', vmax: 70, gearH: 1.1, size: 1.4, seats: 6, minRunway: 0, desc: 'Goes straight up, hovers, and lands anywhere flat.' },
];
export const CATEGORIES = ['Airliners', 'Light', 'Cargo', 'Amphibious', 'Helicopters', 'Stunt'];

export const LIVERIES = [
  { id: 'sky',    name: 'Sky Blue',  body: '#f4f6fa', stripe: '#2f8cff', tail: '#2f8cff' },
  { id: 'sunset', name: 'Sunset',    body: '#fff4ea', stripe: '#ff7a3a', tail: '#ff4f6e' },
  { id: 'lagoon', name: 'Lagoon',    body: '#f2fbfa', stripe: '#16b8a6', tail: '#0d8f8a' },
  { id: 'coral',  name: 'Coral',     body: '#ffffff', stripe: '#ff6b8a', tail: '#ffb020' },
  { id: 'night',  name: 'Night',     body: '#2b3245', stripe: '#ffd23f', tail: '#ffd23f' },
  { id: 'jungle', name: 'Jungle',    body: '#eef6e8', stripe: '#3fa34d', tail: '#2c6e35' },
];
export const SMOKE_COLORS = ['#ffffff', '#ff4b4b', '#ffd23f', '#3a9bff', '#4fd16a', '#a35cff', '#ff8fb8'];

/** Which aircraft can start at (and land at) this airport. */
export function fits(ac, ap) {
  if (ap.size === 'water') return !!ac.water;
  if (ap.size === 'heli') return ac.kind === 'heli';
  if (ac.kind === 'heli') return true;
  return ap.len >= ac.minRunway;
}

// ---------------------------------------------------------------- terrain height (shared by mesh + physics)
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function noise(x, z) { return Math.sin(x * 0.0021 + Math.sin(z * 0.0013) * 2) * Math.cos(z * 0.0017 + Math.sin(x * 0.0011) * 2); }

/** Distance from (x,z) to a runway rectangle centre-line (0 inside). */
export function runwayLocal(ap, x, z) {
  const dx = x - ap.x, dz = z - ap.z;
  const fx = -Math.sin(ap.hdg), fz = -Math.cos(ap.hdg);   // runway direction (heading 0 = -Z)
  return { along: dx * fx + dz * fz, side: dx * -fz + dz * fx };
}

export function terrainHeight(x, z) {
  let h = -30;
  for (const is of ISLANDS) {
    const d = Math.hypot(x - is.x, z - is.z) / is.r;
    if (d > 1.15) continue;
    let ih;
    if (is.volcano) {
      ih = is.peak * Math.pow(Math.max(0, 1 - d), 1.6) - 25 * smooth(0, 0.12, 0.12 - d) - 6;
      ih = Math.max(ih, -30);
    } else if (is.ring) {
      const ring = Math.abs(d - 0.75);
      ih = 5 - ring * 60 + noise(x, z) * 2;      // a thin sandy ring around a lagoon
    } else if (is.plateau) {
      ih = is.elev + noise(x, z) * 6 * smooth(0.35, 0.7, d) + is.peak * Math.max(0, 0.4 - Math.abs(d - 0.55)) * smooth(0.45, 0.6, d);
      ih = d < 0.82 ? ih : is.elev - (d - 0.82) * (is.elev + 30) / 0.33;
    } else {
      ih = is.peak * Math.pow(Math.max(0, 1 - d), 1.4) + noise(x, z) * 4 - 5;
    }
    h = Math.max(h, ih);
  }
  // airports are perfectly flat around the runway and apron
  for (const ap of AIRPORTS) {
    if (ap.size === 'water') continue;
    if (ap.size === 'heli') { const d = Math.hypot(x - ap.x, z - ap.z); if (d < 260) { const t = smooth(110, 260, d); h = helipadElev() * (1 - t) + h * t; } continue; }
    const { along, side } = runwayLocal(ap, x, z);
    const ext = ap.len / 2 + 250, wide = ap.wid / 2 + 260;
    const k = Math.max(Math.abs(along) - ext, Math.abs(side) - wide);
    if (k < 200) { const t = smooth(0, 200, k); h = ap.elev * (1 - t) + h * t; if (k < 0) h = ap.elev; }
  }
  return h;
}
let _heli = null;
export function helipadElev() {
  if (_heli !== null) return _heli;
  const ap = AIRPORTS.find(a => a.size === 'heli'), is = ISLANDS.find(i => i.id === ap.island);
  const d = Math.hypot(ap.x - is.x, ap.z - is.z) / is.r;
  _heli = Math.round(is.peak * Math.pow(Math.max(0, 1 - d), 1.6) - 6);
  ap.elev = _heli;
  return _heli;
}
helipadElev();
