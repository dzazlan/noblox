// Procedural canvas textures – no image files needed, everything is original.
import * as THREE from 'three';

let seed = 1234;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

function toTex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function noise(ctx, w, h, amount, alpha = 0.08) {
  for (let i = 0; i < amount; i++) {
    const v = rnd() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * rnd()})`;
    const s = 1 + rnd() * 3;
    ctx.fillRect(rnd() * w, rnd() * h, s, s);
  }
}

function cheeseHoles(ctx, w, h, n, minR, maxR, flat = 1) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = minR + rnd() * (maxR - minR);
    for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      const cx = x + dx, cy = y + dy;
      const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25 * flat, r * 0.1, cx, cy, r);
      g.addColorStop(0, '#b8621c'); g.addColorStop(0.75, '#d0802a'); g.addColorStop(1, '#e09a36');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(cx, cy, r, r * flat, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,230,140,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx, cy, r, r * flat, 0, 0.2, Math.PI * 0.9); ctx.stroke();
    }
  }
}

export function makeTextures() {
  seed = 1234;
  const T = {};
  // Cheese wall (one tile = 4 wide × 7 tall → 256 × 448)
  {
    const [c, x] = canvas(256, 448);
    x.fillStyle = '#eab43a'; x.fillRect(0, 0, 256, 448);
    const g = x.createLinearGradient(0, 0, 0, 448); g.addColorStop(0, 'rgba(255,220,120,0.25)'); g.addColorStop(1, 'rgba(120,70,0,0.25)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 448);
    cheeseHoles(x, 256, 448, 9, 10, 34, 1.15);
    noise(x, 256, 448, 1500, 0.06);
    T.cheeseWall = toTex(c);
  }
  {
    const [c, x] = canvas(256, 256);
    x.fillStyle = '#e8b23c'; x.fillRect(0, 0, 256, 256);
    cheeseHoles(x, 256, 256, 6, 12, 30, 0.45);
    noise(x, 256, 256, 1200, 0.05);
    T.cheeseFloor = toTex(c);
  }
  // Green industrial wall – painted metal panels, rivets, grime
  {
    const [c, x] = canvas(256, 448);
    x.fillStyle = '#2f5b38'; x.fillRect(0, 0, 256, 448);
    for (let i = 0; i < 2; i++) {
      x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 3; x.strokeRect(6 + i * 128, 6, 116, 436);
      x.strokeStyle = 'rgba(140,220,150,0.12)'; x.lineWidth = 2; x.strokeRect(9 + i * 128, 9, 110, 430);
      for (let r = 0; r < 8; r++) {
        x.fillStyle = 'rgba(10,30,15,0.6)';
        x.beginPath(); x.arc(16 + i * 128, 20 + r * 58, 3, 0, 7); x.arc(112 + i * 128, 20 + r * 58, 3, 0, 7); x.fill();
      }
    }
    const g = x.createLinearGradient(0, 300, 0, 448); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,15,5,0.55)');
    x.fillStyle = g; x.fillRect(0, 300, 256, 148);
    x.fillStyle = '#1d3a24'; x.fillRect(0, 404, 256, 44);
    noise(x, 256, 448, 2200, 0.08);
    T.greenWall = toTex(c);
  }
  {
    const [c, x] = canvas(256, 256);
    x.fillStyle = '#29452d'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.08})`; x.beginPath(); x.ellipse(rnd() * 256, rnd() * 256, 10 + rnd() * 40, 6 + rnd() * 20, rnd() * 3, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2; x.strokeRect(1, 1, 254, 254);
    noise(x, 256, 256, 3000, 0.1);
    T.greenFloor = toTex(c);
  }
  // Factory – grey concrete with hazard stripe
  {
    const [c, x] = canvas(256, 448);
    x.fillStyle = '#5b636b'; x.fillRect(0, 0, 256, 448);
    for (let r = 0; r < 4; r++) { x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, r * 112); x.lineTo(256, r * 112); x.stroke(); }
    x.save(); x.beginPath(); x.rect(0, 392, 256, 30); x.clip();
    for (let i = -2; i < 14; i++) { x.fillStyle = i % 2 ? '#e0b028' : '#222'; x.beginPath(); x.moveTo(i * 24, 422); x.lineTo(i * 24 + 24, 392); x.lineTo(i * 24 + 48, 392); x.lineTo(i * 24 + 24, 422); x.fill(); }
    x.restore();
    noise(x, 256, 448, 4000, 0.1);
    T.factoryWall = toTex(c);
  }
  {
    const [c, x] = canvas(256, 256);
    x.fillStyle = '#4c5258'; x.fillRect(0, 0, 256, 256);
    noise(x, 256, 256, 5000, 0.12);
    x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 2; x.strokeRect(1, 1, 254, 254);
    T.factoryFloor = toTex(c);
  }
  // Ceiling
  {
    const [c, x] = canvas(128, 128);
    x.fillStyle = '#1a1c1a'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#0c0d0c'; x.lineWidth = 4; x.strokeRect(0, 0, 128, 128);
    noise(x, 128, 128, 600, 0.08);
    T.ceiling = toTex(c);
  }
  // Cheese goo
  {
    const [c, x] = canvas(256, 256);
    const g = x.createRadialGradient(128, 128, 10, 128, 128, 180); g.addColorStop(0, '#ffcc33'); g.addColorStop(1, '#ff9a12');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(255,240,170,${0.2 + rnd() * 0.3})`; x.beginPath(); x.arc(rnd() * 256, rnd() * 256, 3 + rnd() * 12, 0, 7); x.fill(); }
    T.goo = toTex(c);
  }
  // Wood planks
  {
    const [c, x] = canvas(256, 256);
    for (let i = 0; i < 4; i++) {
      x.fillStyle = ['#9a6a3a', '#8c5e32', '#a5743f', '#94653a'][i]; x.fillRect(0, i * 64, 256, 62);
      x.fillStyle = '#4a2e14'; x.fillRect(0, i * 64 + 62, 256, 2);
      for (let k = 0; k < 18; k++) { x.strokeStyle = 'rgba(70,40,15,0.35)'; x.beginPath(); const y = i * 64 + rnd() * 60; x.moveTo(0, y); x.bezierCurveTo(80, y + 4, 160, y - 4, 256, y + rnd() * 4); x.stroke(); }
      x.fillStyle = '#333'; x.beginPath(); x.arc(14, i * 64 + 31, 4, 0, 7); x.arc(242, i * 64 + 31, 4, 0, 7); x.fill();
    }
    T.wood = toTex(c);
  }
  // Metal
  {
    const [c, x] = canvas(128, 128);
    const g = x.createLinearGradient(0, 0, 128, 128); g.addColorStop(0, '#8a9198'); g.addColorStop(1, '#5c636a');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 60; i++) { x.strokeStyle = 'rgba(255,255,255,0.06)'; x.beginPath(); const y = rnd() * 128; x.moveTo(0, y); x.lineTo(128, y); x.stroke(); }
    T.metal = toTex(c);
  }
  // Space sky
  {
    const [c, x] = canvas(1024, 512);
    x.fillStyle = '#05040f'; x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 900; i++) { const b = rnd(); x.fillStyle = `rgba(255,255,${200 + b * 55},${0.3 + b * 0.7})`; x.fillRect(rnd() * 1024, rnd() * 512, b > 0.95 ? 2 : 1, b > 0.95 ? 2 : 1); }
    const n = x.createRadialGradient(700, 200, 10, 700, 200, 260); n.addColorStop(0, 'rgba(150,80,220,0.35)'); n.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = n; x.fillRect(0, 0, 1024, 512);
    const t = toTex(c, false); t.mapping = THREE.EquirectangularReflectionMapping;
    T.space = t;
  }
  return T;
}

/** Painted code number on a wall – digit plus dots that show its place in the code. */
export function clueTexture(digit, position, length) {
  const [c, x] = canvas(256, 256);
  x.clearRect(0, 0, 256, 256);
  x.fillStyle = 'rgba(20,10,0,0.0)'; x.fillRect(0, 0, 256, 256);
  x.font = 'bold 170px "Comic Sans MS", "Chalkboard SE", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.strokeStyle = 'rgba(0,0,0,0.6)'; x.strokeText(digit, 128, 108);
  x.fillStyle = '#ff3b3b'; x.fillText(digit, 128, 108);
  const gap = 200 / length;
  for (let i = 0; i < length; i++) {
    x.beginPath(); x.arc(28 + gap / 2 + i * gap - 0, 222, 11, 0, 7);
    x.fillStyle = i === position ? '#ff3b3b' : 'rgba(255,255,255,0.75)'; x.fill();
    x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,0.6)'; x.stroke();
  }
  return toTex(c, false);
}

export function textTexture(lines, { w = 512, h = 256, bg = '#111', fg = '#7dff8a', font = 'bold 44px monospace' } = {}) {
  const [c, x] = canvas(w, h);
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 56));
  return toTex(c, false);
}

export function faceTexture(skin = '#f5c99b') {
  const [c, x] = canvas(128, 128);
  x.fillStyle = skin; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#1b1b1b';
  x.beginPath(); x.ellipse(44, 54, 7, 11, 0, 0, 7); x.ellipse(84, 54, 7, 11, 0, 0, 7); x.fill();
  x.strokeStyle = '#1b1b1b'; x.lineWidth = 6; x.lineCap = 'round';
  x.beginPath(); x.arc(64, 72, 22, 0.25 * Math.PI, 0.75 * Math.PI); x.stroke();
  return toTex(c, false);
}

/** Hairline cracks for the secret loose wall panel. */
export function crackTexture() {
  const [c, x] = canvas(256, 448);
  x.clearRect(0, 0, 256, 448);
  x.strokeStyle = 'rgba(10,10,10,0.75)'; x.lineWidth = 3; x.lineCap = 'round';
  const crack = (sx, sy, len, ang) => {
    x.beginPath(); x.moveTo(sx, sy);
    let px = sx, py = sy;
    for (let i = 0; i < len; i++) { ang += (rnd() - 0.5) * 0.9; px += Math.cos(ang) * 14; py += Math.sin(ang) * 14; x.lineTo(px, py); if (rnd() < 0.15) crack(px, py, 4, ang + (rnd() - 0.5) * 2); }
    x.stroke();
  };
  x.strokeRect(6, 40, 244, 402);
  crack(128, 200, 12, -1.2); crack(128, 200, 10, 1.9); crack(128, 200, 8, 0.3);
  return toTex(c, false);
}

export function carpetTexture() {
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#9e1b22'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = '#e8c45a'; x.lineWidth = 6; x.strokeRect(14, -10, 228, 276);
  for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  return toTex(c);
}

/** The map painted on the wall of the Grey Room: a miniature of the level with labels. */
export function wallMapTexture(lvl, labels) {
  const W = lvl.map[0].length, H = lvl.map.length, s = 6;
  const [c, x] = canvas(56 * s, 42 * s);
  x.fillStyle = '#e9e4d4'; x.fillRect(0, 0, c.width, c.height);
  for (let z = 0; z < Math.min(H, 42); z++) for (let i = 0; i < Math.min(W, 56); i++) {
    const ch = lvl.map[z][i];
    if (ch === '#') continue;
    x.fillStyle = ch === 'z' ? '#9fd08a' : '#e9b23a';
    x.fillRect(i * s, z * s, s, s);
  }
  x.font = 'bold 13px sans-serif';
  for (const [t, px, pz, col] of labels) {
    x.fillStyle = col || '#111'; x.fillRect(px * s - 2, pz * s - 2, s + 4, s + 4);
    x.fillStyle = '#111'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeText(t, px * s + 8, pz * s + 5); x.fillText(t, px * s + 8, pz * s + 5);
  }
  return toTex(c, false);
}

export function questionTexture() {
  const [c, x] = canvas(256, 256);
  x.clearRect(0, 0, 256, 256);
  x.font = 'bold 200px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#e01818'; x.fillText('?', 128, 136);
  return toTex(c, false);
}
