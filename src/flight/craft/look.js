// Sky Islands aircraft – materials (physically based), the sky reflection map, and original airline liveries.
import * as THREE from 'three';

// ------------------------------------------------------------------ environment (reflections)
const envCache = new WeakMap();
/** A soft island-sky environment for reflections on glass and metal: blue sky, bright horizon, sea below, a sun. */
export function skyEnvironment(renderer) {
  if (!renderer) return null;
  if (envCache.has(renderer)) return envCache.get(renderer);
  const sc = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP;
      void main(){
        float y = vP.y;
        vec3 zen = vec3(0.23,0.50,0.92), hor = vec3(0.86,0.93,1.0), sea = vec3(0.30,0.33,0.34), sand = vec3(0.62,0.64,0.62);
        vec3 c = y > 0.0 ? mix(hor, zen, pow(y, 0.55)) : mix(sand, sea, pow(-y, 0.4));
        vec3 sun = normalize(vec3(0.45, 0.7, 0.35));
        c += vec3(1.0,0.95,0.85) * pow(max(dot(vP, sun), 0.0), 220.0) * 6.0;
        c += vec3(1.0,0.97,0.9) * pow(max(dot(vP, sun), 0.0), 12.0) * 0.25;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  sc.add(new THREE.Mesh(geo, mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(sc, 0.02).texture;
  pm.dispose(); geo.dispose(); mat.dispose();
  envCache.set(renderer, tex);
  return tex;
}

// ------------------------------------------------------------------ materials
const cache = new Map();
/** Shared physically based materials. Painted parts take vertex colours (baked AO). */
export function baseMats() {
  if (cache.has('base')) return cache.get('base');
  const S = (c, o) => new THREE.MeshStandardMaterial({ color: c, vertexColors: true, ...o });
  const m = {
    alu: S('#c8ccd2', { metalness: 0.85, roughness: 0.28 }),          // bare aluminium (inlet lips, leading edges)
    metal: S('#9aa0a8', { metalness: 0.8, roughness: 0.38 }),
    darkMetal: S('#4a4f57', { metalness: 0.7, roughness: 0.45 }),
    exhaust: S('#5d5650', { metalness: 0.75, roughness: 0.55 }),
    chrome: S('#eef1f4', { metalness: 1, roughness: 0.1 }),           // oleo struts
    rubber: S('#1d1e21', { metalness: 0, roughness: 0.9 }),
    gearPaint: S('#e9ebee', { metalness: 0.15, roughness: 0.5 }),
    bay: S('#8d939b', { metalness: 0.3, roughness: 0.7 }),
    duct: S('#2b2f35', { metalness: 0.4, roughness: 0.6 }),
    fan: S('#7d848c', { metalness: 0.95, roughness: 0.25 }),
    walkway: S('#33373d', { metalness: 0.1, roughness: 0.8 }),
    interior: S('#3a3f47', { metalness: 0.05, roughness: 0.85 }),
    seat: S('#22262c', { metalness: 0.05, roughness: 0.8 }),
    rotor: S('#2a2d32', { metalness: 0.3, roughness: 0.55 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#0e1a28', metalness: 0.15, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.7 }),
    canopy: new THREE.MeshPhysicalMaterial({ color: '#7fa6c4', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.32, clearcoat: 1, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#dfe8f0', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1 }),
    navR: new THREE.MeshBasicMaterial({ color: '#ff2a2a' }), navG: new THREE.MeshBasicMaterial({ color: '#2aff6a' }),
    navW: new THREE.MeshBasicMaterial({ color: '#ffffff' }), beacon: new THREE.MeshBasicMaterial({ color: '#ff3b2a' }),
    flame: new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  cache.set('base', m);
  return m;
}
/** Painted surface with a canvas texture (livery). */
export function paint(tex, o = {}) {
  return new THREE.MeshPhysicalMaterial({ map: tex, vertexColors: true, metalness: 0.05, roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.22, ...o });
}
export function paintColor(c, o = {}) {
  return new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, metalness: 0.05, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25, ...o });
}

// ------------------------------------------------------------------ airlines (original)
export const AIRLINES = {
  sky: { name: 'SKYWAY ISLANDS', logo: 'bird', belly: '#d9dee6', font: 'italic 800' },
  sunset: { name: 'SUNSET AIR', logo: 'sun', belly: '#ffe3cc', font: '800' },
  lagoon: { name: 'LAGOON AIRWAYS', logo: 'wave', belly: '#d2efec', font: '700' },
  coral: { name: 'CORAL WINGS', logo: 'flower', belly: '#e8e8ec', font: 'italic 700' },
  night: { name: 'MIDNIGHT EXPRESS', logo: 'star', belly: '#1d2331', font: '800' },
  jungle: { name: 'PALM LEAF AIR', logo: 'leaf', belly: '#dce8d2', font: '700' },
};
export const airlineOf = liv => AIRLINES[liv.id] || AIRLINES.sky;

/** Draw an airline logo centred at (0,0), roughly fitting in a circle of radius s. Symmetric, so it reads on both sides. */
export function drawLogo(x, kind, s, liv) {
  x.save();
  const fg = liv.id === 'night' ? '#ffd23f' : '#ffffff', ac = liv.stripe;
  x.fillStyle = fg; x.strokeStyle = fg; x.lineCap = 'round'; x.lineJoin = 'round';
  if (kind === 'sun') {
    x.beginPath(); x.arc(0, s * 0.15, s * 0.45, Math.PI, 0); x.fill();
    x.lineWidth = s * 0.07; for (let i = 0; i < 9; i++) { const a = Math.PI + (i + 0.5) / 9 * Math.PI; x.beginPath(); x.moveTo(Math.cos(a) * s * 0.56, s * 0.15 + Math.sin(a) * s * 0.56); x.lineTo(Math.cos(a) * s * 0.74, s * 0.15 + Math.sin(a) * s * 0.74); x.stroke(); }
    x.fillRect(-s * 0.8, s * 0.27, s * 1.6, s * 0.08); x.fillRect(-s * 0.55, s * 0.45, s * 1.1, s * 0.07);
  } else if (kind === 'wave') {
    x.lineWidth = s * 0.13;
    for (const dy of [-0.3, 0.05, 0.4]) { x.beginPath(); for (let i = 0; i <= 24; i++) { const t = i / 24, px = (t - 0.5) * s * 1.6, py = (dy + Math.sin(t * Math.PI * 2) * 0.12) * s; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
  } else if (kind === 'flower') {
    for (let i = 0; i < 6; i++) { x.save(); x.rotate(i * Math.PI / 3); x.beginPath(); x.ellipse(0, -s * 0.45, s * 0.2, s * 0.38, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
    x.fillStyle = ac; x.beginPath(); x.arc(0, 0, s * 0.2, 0, Math.PI * 2); x.fill();
  } else if (kind === 'star') {
    x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.38 : s * 0.85, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fill();
  } else if (kind === 'leaf') {
    x.beginPath(); x.moveTo(0, s * 0.85); x.bezierCurveTo(s * 0.9, s * 0.2, s * 0.5, -s * 0.6, 0, -s * 0.9); x.bezierCurveTo(-s * 0.5, -s * 0.6, -s * 0.9, s * 0.2, 0, s * 0.85); x.fill();
    x.strokeStyle = liv.tail; x.lineWidth = s * 0.07; x.beginPath(); x.moveTo(0, s * 0.85); x.lineTo(0, -s * 0.7); x.stroke();
    for (let i = 0; i < 4; i++) { const y = s * (0.45 - i * 0.3); x.beginPath(); x.moveTo(0, y); x.lineTo(s * 0.4 - i * s * 0.05, y - s * 0.25); x.moveTo(0, y); x.lineTo(-s * 0.4 + i * s * 0.05, y - s * 0.25); x.stroke(); }
  } else { // bird: two swept wings
    x.beginPath(); x.moveTo(0, s * 0.25);
    x.quadraticCurveTo(s * 0.35, -s * 0.35, s * 0.95, -s * 0.45); x.quadraticCurveTo(s * 0.45, -s * 0.05, 0, s * 0.55);
    x.quadraticCurveTo(-s * 0.45, -s * 0.05, -s * 0.95, -s * 0.45); x.quadraticCurveTo(-s * 0.35, -s * 0.35, 0, s * 0.25); x.fill();
  }
  x.restore();
}

/**
 * Fuselage livery painter. The fuselage UV is u = along the body (0 nose → 1 tail) and v = angle / 2π
 * (0 bottom, .25 right side, .5 top, .75 left side). Helpers here take metres along the body and
 * heights as angles so the art lands where the geometry is.
 */
export class Painter {
  constructor(loft, W = 2048, H = 512) {
    this.loft = loft; this.W = W; this.H = H; this.L = loft.z1 - loft.z0;
    this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H; this.x = this.c.getContext('2d');
  }
  px(z) { return (z - this.loft.z0) / this.L * this.W; }
  py(a) { return (1 - a / (Math.PI * 2)) * this.H; }
  /** Angle on the right side whose skin is at height y (relative to the section centre line) at station z. */
  angleAt(z, y) { const T = this.loft.T(z), B = this.loft.B(z), yc = (T + B) / 2, h = (T - B) / 2; return Math.PI - Math.acos(Math.max(-1, Math.min(1, (y - yc) / h))); }
  /** Horizontal band (both sides) between heights y0..y1 (as angles from the right side), from z0 to z1. */
  band(z0, z1, a0, a1, color) {
    const x = this.x; x.fillStyle = color;
    x.fillRect(this.px(z0), this.py(a1), this.px(z1) - this.px(z0), this.py(a0) - this.py(a1));
    const b0 = Math.PI * 2 - a1, b1 = Math.PI * 2 - a0;
    x.fillRect(this.px(z0), this.py(b1), this.px(z1) - this.px(z0), this.py(b0) - this.py(b1));
  }
  /** Fill everything below angle a (both sides) – a belly colour. */
  belly(a, color) { const x = this.x; x.fillStyle = color; x.fillRect(0, this.py(a), this.W, this.H - this.py(a)); x.fillRect(0, 0, this.W, this.py(Math.PI * 2 - a)); }
  /** Rounded outline (door, hatch) on one side: centre z, centre angle a, width (m), height (m). */
  outline(z, a, w, h, opt = {}) {
    const x = this.x, R = (this.loft.T(z) - this.loft.B(z)) / 2, ha = h / R;
    const X0 = this.px(z - w / 2), X1 = this.px(z + w / 2), Y0 = this.py(a + ha / 2), Y1 = this.py(a - ha / 2);
    x.strokeStyle = opt.color || 'rgba(20,24,30,0.45)'; x.lineWidth = opt.lw || 2;
    x.beginPath(); x.roundRect(X0, Y0, X1 - X0, Y1 - Y0, Math.min(X1 - X0, Y1 - Y0) * (opt.r ?? 0.18)); x.stroke();
    if (opt.fill) { x.fillStyle = opt.fill; x.fill(); }
    if (opt.handle) { x.fillStyle = 'rgba(20,24,30,0.5)'; x.fillRect(X0 + (X1 - X0) * 0.18, (Y0 + Y1) / 2 - 2, (X1 - X0) * 0.22, 4); }
    if (opt.port) { x.fillStyle = '#1a2533'; const cx = (X0 + X1) / 2, cy = Y0 + (Y1 - Y0) * 0.28; x.beginPath(); x.ellipse(cx, cy, (X1 - X0) * 0.17, (Y1 - Y0) * 0.09, 0, 0, Math.PI * 2); x.fill(); }
  }
  /** Same outline on both sides (mirrored angle). */
  outline2(z, a, w, h, opt) { this.outline(z, a, w, h, opt); this.outline(z, Math.PI * 2 - a, w, h, opt); }
  /** Text on the side of the body reading correctly from outside. side: +1 right, -1 left. */
  text(str, z, a, size, side, font = '800', color = '#1b2a44') {
    const x = this.x; x.save();
    const R = (this.loft.T(z) - this.loft.B(z)) / 2, pxPerM = this.W / this.L, pyPerM = this.H / (Math.PI * 2 * R);
    const aa = side > 0 ? a : Math.PI * 2 - a;
    x.translate(this.px(z), this.py(aa));
    x.scale(side > 0 ? -1 : 1, side > 0 ? 1 : -1);          // right side: +u runs to the viewer's left; left side: v runs downwards
    x.scale(1, pyPerM / pxPerM);                             // keep letters the right shape on the skin
    x.font = `${font} ${size * pxPerM}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
    x.fillText(str, 0, 0); x.restore();
  }
  logo(kind, z, a, size, side, liv) {
    const x = this.x; x.save();
    const R = (this.loft.T(z) - this.loft.B(z)) / 2, pxPerM = this.W / this.L, pyPerM = this.H / (Math.PI * 2 * R);
    const aa = side > 0 ? a : Math.PI * 2 - a;
    x.translate(this.px(z), this.py(aa)); x.scale(side > 0 ? -1 : 1, side > 0 ? 1 : -1); x.scale(1, pyPerM / pxPerM);
    drawLogo(x, kind, size * pxPerM, liv); x.restore();
  }
  /** Faint panel lines around the body at these stations. */
  panelLines(zs, color = 'rgba(30,36,44,0.12)') { const x = this.x; x.fillStyle = color; for (const z of zs) x.fillRect(this.px(z) - 0.75, 0, 1.5, this.H); }
  texture() { const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.ClampToEdgeWrapping; return t; }
}

/** Wing / stabiliser texture: u = chord loop (0 upper TE · .5 LE · 1 lower TE), v = span. */
export function wingTexture(opt = {}) {
  const W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = opt.color || '#d4d8de'; x.fillRect(0, 0, W, H);
  if (opt.lower) { x.fillStyle = opt.lower; x.fillRect(W * 0.5, 0, W * 0.5, H); }
  // bare-metal leading edge
  if (opt.leMetal !== false) { const g = x.createLinearGradient(W * 0.42, 0, W * 0.58, 0); g.addColorStop(0, 'rgba(170,176,186,0)'); g.addColorStop(0.3, '#b7bdc6'); g.addColorStop(0.7, '#b7bdc6'); g.addColorStop(1, 'rgba(170,176,186,0)'); x.fillStyle = g; x.fillRect(W * 0.42, 0, W * 0.16, H); }
  // panel lines: spanwise at spars, chordwise ribs
  x.fillStyle = 'rgba(40,46,56,0.16)';
  for (const u of [0.12, 0.3, 0.42, 0.58, 0.7, 0.88]) x.fillRect(W * u - 1, 0, 2, H);
  for (let i = 1; i < (opt.ribs || 9); i++) x.fillRect(0, H * i / (opt.ribs || 9) - 1, W, 2);
  if (opt.walkway) { x.fillStyle = 'rgba(30,33,38,0.55)'; x.fillRect(W * 0.16, 0, W * 0.012, H * 0.28); x.fillRect(W * 0.36, 0, W * 0.012, H * 0.28); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Fin texture with the airline colour and logo on both sides. */
export function finTexture(liv, opt = {}) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = liv.tail; x.fillRect(0, 0, W, H);
  if (opt.band) { x.fillStyle = liv.stripe; x.fillRect(0, H * (1 - opt.band), W, H * 0.06); }
  x.fillStyle = 'rgba(0,0,0,0.12)'; for (const u of [0.16, 0.34, 0.66, 0.84]) x.fillRect(W * u - 1, 0, 2, H);
  const al = airlineOf(liv);
  for (const u of [0.25, 0.75]) {
    x.save(); x.translate(W * u, H * (1 - (opt.logoV ?? 0.55)));
    x.scale(-1, 1);                  // on both faces canvas-right runs towards the trailing edge = the viewer's left
    x.scale(1, (opt.aspect ?? 1));
    drawLogo(x, al.logo, H * (opt.logoSize ?? 0.3), liv); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
