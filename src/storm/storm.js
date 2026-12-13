// How Clouds Work – a gentle sandbox for getting comfortable with clouds, rain and thunder.
// Rub the storm cloud → it fills with sparkles → it glows and flashes from the inside (only ever
// up in the sky) → the air puffs → sound rings roll across glowing
// stepping stones → when they reach the cosy house the avatar sips cocoa or
// pets the cat. Simple captions explain each step; the child controls speed, loudness and when it flashes.
import * as THREE from 'three';

const SHAPES = {
  fish:   { name: 'a fish 🐟',   parts: [[0, 0, 0.75], [-0.45, 0, 0.6], [0.45, 0, 0.6], [1.1, -0.35, 0.35], [1.1, 0.35, 0.35]] },
  plane:  { name: 'a plane ✈️',  parts: [[-1, 0, 0.32], [-0.5, 0, 0.38], [0, 0, 0.4], [0.5, 0, 0.36], [0, -0.55, 0.3], [0.15, -0.9, 0.25], [0, 0.55, 0.3], [0.15, 0.9, 0.25], [0.95, -0.3, 0.25]] },
  turtle: { name: 'a turtle 🐢', parts: [[0, -0.1, 0.8], [-0.45, 0.05, 0.6], [0.45, 0.05, 0.6], [1.05, 0.05, 0.3], [-0.6, 0.55, 0.22], [0.55, 0.55, 0.22]] },
  heart:  { name: 'a heart 💛',  parts: [[-0.4, -0.2, 0.55], [0.4, -0.2, 0.55], [0, 0.15, 0.55], [-0.2, 0.45, 0.35], [0.2, 0.45, 0.35], [0, 0.7, 0.25]] },
  bunny:  { name: 'a bunny 🐰',  parts: [[0, 0.15, 0.7], [-0.45, 0.25, 0.5], [0.45, 0.25, 0.5], [0.7, -0.35, 0.4], [0.55, -0.95, 0.2], [0.85, -0.95, 0.2], [0.55, -0.7, 0.18], [0.85, -0.7, 0.18]] },
};
const SHAPE_ORDER = Object.keys(SHAPES);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class StormGame {
  constructor(app) {
    this.kind = 'storm';
    this.app = app; this.sound = app.sound;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#8fd3ff');
    this.camera = new THREE.PerspectiveCamera();
    this.paused = false; this.finished = false;
    this.t = 0;
    this.clouds = []; this.bolts = []; this.puffs = []; this.waves = []; this.drops = []; this.flowers = [];
    this.flash = 0; this.hum = 0; this.meter = 0; this.muffs = false; this.rainbow = 0; this.clear = false;
    this.reaction = null; this.reactT = 0; this.reactCycle = 0; this.catPet = 0;
    this.strikes = 0; this.vapor = [];
    this.mode = 'storm';
    this.slow = false; this.loud = 1; this.words = true;
    this.capQ = []; this.capT = 0; this.chip = -1;
    // beat mode: 8 stepping stones, a hopping light, and 5 drum clouds
    this.steps = Array.from({ length: 8 }, () => []); this.step = -1; this.stepT = 0; this.stepLen = 0.32; this.bounce = 0;
    this.pointers = new Map();
    this.buildDom();
    this.resize();
    for (let i = 0; i < 2; i++) this.addCloud(this.W * (0.2 + i * 0.3), this.H * (0.29 + i * 0.04));
    this.stormCloud = null;
    for (let i = 0; i < 6; i++) this.flowers.push({ x: rnd(0.46, 0.66), grow: 0.15, hue: ['#ff6b8a', '#ffd23f', '#b48aff', '#ff9a3c'][i % 4] });
    this.sound.unlock();
    this.caption('Hi! This is your sky. ☁️ Most clouds just float by. Move a cloud over the sea to fill it with water, or tap it to make a shape!', -1);
    this.caption('Did you know? Most clouds — even dark ones and rain clouds — never make thunder. 🌧️', -1);
    window.__storm = this;
  }

  // ---------------------------------------------------------------- DOM + input
  buildDom() {
    const el = document.createElement('div'); el.id = 'storm';
    el.innerHTML = `<canvas></canvas>
      <button class="sbtn home" aria-label="Home"><i></i>🏠</button>
      <button class="sbtn muffs" aria-label="Earmuffs">🎧</button>
      <button class="sbtn rainbow">🌈</button>
      <div class="sbot">
        <button class="sbtn ctl clearc">☁️<small>Remove clouds</small></button>
        <button class="sbtn ctl reset">🔄<small>Start over</small></button>
      </div>
      <button class="sbtn band" aria-label="Beat mode">🥁<small>Beat</small></button>
      <div class="scap"><div class="chips">
        <span>✨<small>Sparkles</small></span><span>⚡<small>Flash</small></span><span>💨<small>Air puff</small></span><span>〰️<small>Sound travels</small></span><span>🏠<small>Reaches home</small></span>
      </div><p></p></div>
      <div class="sctl">
        <button class="sbtn ctl slow">🐢<small>Slow</small></button>
        <button class="sbtn ctl loud">🔉<small>Medium</small></button>
        <button class="sbtn ctl words on">📖<small>Words</small></button>
        <button class="sbtn ctl stormc">⛈️<small>Storm cloud</small></button>
      </div>`;
    document.body.appendChild(el); this.el = el;
    this.cv = el.querySelector('canvas'); this.g = this.cv.getContext('2d');
    const home = el.querySelector('.home');
    let holdT = null;
    const startHold = e => { e.preventDefault(); home.classList.add('holding'); holdT = setTimeout(() => this.app.quitGame(), 900); };
    const stopHold = () => { home.classList.remove('holding'); clearTimeout(holdT); };
    home.addEventListener('pointerdown', startHold); home.addEventListener('pointerup', stopHold); home.addEventListener('pointerleave', stopHold); home.addEventListener('pointercancel', stopHold);
    el.querySelector('.muffs').addEventListener('pointerdown', e => { e.preventDefault(); this.toggleMuffs(); });
    el.querySelector('.rainbow').addEventListener('pointerdown', e => { e.preventDefault(); this.mode === 'band' ? this.clearBeat() : this.clearSky(); });
    const tap = (sel, fn) => el.querySelector(sel).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(); });
    tap('.slow', () => { this.slow = !this.slow; el.querySelector('.slow').classList.toggle('on', this.slow);
      this.stepLen = this.slow ? 0.5 : 0.32;
      this.caption(this.slow ? (this.mode === 'band' ? 'Slow beat. Nice and easy. 🐢' : 'Slow motion on! Now you can watch every step. 🐢') : (this.mode === 'band' ? 'Normal speed beat! 🐇' : 'Normal speed again. 🐇'), -1, true); });
    tap('.loud', () => { const L = [[0.5, '🔈', 'Soft'], [1, '🔉', 'Medium'], [1.6, '🔊', 'Big']]; const i = (L.findIndex(l => l[0] === this.loud) + 1) % 3; this.loud = L[i][0];
      const b = el.querySelector('.loud'); b.innerHTML = `${L[i][1]}<small>${L[i][2]}</small>`;
      this.caption(['Soft thunder. You chose quiet.', 'Medium thunder.', 'Big thunder! You chose loud. You can change it any time.'][i], -1, true); });
    tap('.stormc', () => this.toggleStormCloud());
    tap('.clearc', () => this.removeClouds());
    tap('.reset', () => this.startOver());
    tap('.words', () => { this.words = !this.words; el.querySelector('.words').classList.toggle('on', this.words); el.querySelector('.scap').classList.toggle('hide', !this.words); });
    el.querySelector('.band').addEventListener('pointerdown', e => { e.preventDefault(); this.setMode(this.mode === 'band' ? 'storm' : 'band'); });
    const cv = this.cv;
    cv.addEventListener('pointerdown', e => this.down(e));
    cv.addEventListener('pointermove', e => this.move(e));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(ev, e => this.up(e));
    this.onResize = () => this.resize(); addEventListener('resize', this.onResize);
  }
  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = innerWidth; this.H = innerHeight;
    this.cv.width = this.W * dpr; this.cv.height = this.H * dpr;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ground = this.H * 0.8; this.shore = this.W * 0.42;
    this.hx0 = this.W * 0.68; this.hx1 = this.W * 0.97; this.hTop = this.ground - this.H * 0.36;
    this.win = { x: this.hx0, y: this.hTop + this.H * 0.14 };
    const W = this.W, H = this.H;
    this.pads = [
      { id: 'crackle', x: W * 0.17, y: H * 0.34, r: H * 0.055, col: '#ffffff' },
      { id: 'rumble',  x: W * 0.3,  y: H * 0.27, r: H * 0.07,  col: '#dfe6f2' },
      { id: 'boom',    x: W * 0.46, y: H * 0.3,  r: H * 0.095, col: '#b8c4d8' },
      { id: 'rain',    x: W * 0.61, y: H * 0.24, r: H * 0.07,  col: '#c8dcf0' },
      { id: 'chime',   x: W * 0.74, y: H * 0.16, r: H * 0.055, col: '#ffe066', sun: true },
    ].map(p => ({ ...p, hit: 0, ice: Array.from({ length: 8 }, () => ({ x: rnd(-1, 1), y: rnd(-0.5, 0.5), vx: rnd(-1, 1), vy: rnd(-1, 1) })), seed: Math.random() * 10 }));
    this.stoneX = Array.from({ length: 8 }, (_, i) => W * 0.06 + i * (this.hx0 - 40 - W * 0.06) / 7);
  }
  /** Show a simple sentence at the top (queued so each one can be read). chip = story step 0-4 to light. */
  caption(text, chip = -1, now = false) {
    if (now) { this.capQ = []; this.capT = 0; }
    if (this.capQ.length && this.capQ[this.capQ.length - 1].text === text) return;
    this.capQ.push({ text, chip }); if (this.capQ.length > 4) this.capQ.shift();
  }
  updateCaption(dt) {
    this.capT -= dt;
    if (this.capT <= 0 && this.capQ.length) {
      const c = this.capQ.shift();
      this.el.querySelector('.scap p').textContent = c.text;
      const chips = this.el.querySelectorAll('.chips span');
      if (c.chip >= 0) chips.forEach((ch, i) => { ch.classList.toggle('on', i === c.chip); ch.classList.toggle('done', i < c.chip); });
      if (c.chip === 0) chips.forEach((ch, i) => ch.classList.toggle('done', false));
      this.capT = (this.slow ? 3.6 : 2.4) + c.text.length * 0.02;
    }
  }
  setMode(m) {
    this.mode = m; this.el.querySelector('.band').classList.toggle('on', m === 'band');
    this.waves = []; this.bolts = []; this.flash = 0;
    if (m === 'band') { this.step = -1; this.stepT = 0; this.caption('Beat time! 🥁 The yellow light hops along the stones. Tap a cloud and its sound goes on the stone the light is on.', -1, true); }
    else this.caption('Back to the sky! ☁️ Move a cloud over the sea to fill it with water, or tap ⛈️ for a storm cloud.', -1, true);
    this.el.querySelector('.chips').classList.toggle('hide', m === 'band');
    this.sound.tone(m === 'band' ? 520 : 390, 0.15, { type: 'triangle', vol: 0.1 });
  }
  clearBeat() {
    this.caption('All clear! 🌈 Make a new beat.', -1, true);
    this.steps = this.steps.map(() => []); this.rainbow = 0.01; this.beatRainbow = 1.6;
    this.sound.tone(660, 0.1, { type: 'sine', vol: 0.08 }); this.sound.tone(880, 0.15, { type: 'sine', vol: 0.08, delay: 0.1 });
  }
  padAt(p) { return this.pads.find(q => Math.hypot(p.x - q.x, (p.y - q.y) * 1.3) < q.r * 1.5); }
  stoneAt(p) { if (Math.abs(p.y - this.ground) > this.H * 0.06) return -1; return this.stoneX.findIndex(x => Math.abs(p.x - x) < this.W * 0.035); }
  hitPad(pad, record = true) {
    this.playDrum(pad.id); pad.hit = 0.35;
    if (record) this.caption({ boom: 'BOOM! The big thunder drum. A big flash makes a big boom.', rumble: 'Rumble… soft thunder. Far-away storms sound soft like this.', crackle: 'Crackle! Tiny sparks inside a little cloud.', rain: 'Pitter-patter! Rain falling from the cloud.', chime: 'Ting! The sunny chime. ☀️' }[pad.id], -1, true);
    if (pad.id === 'boom') { pad.sparks = Array.from({ length: 6 }, () => ({ a: rnd(-1, 1), b: rnd(-0.5, 0.5), c: rnd(-1, 1), d: rnd(-0.5, 0.5) })); this.waves.push({ x: pad.x, y: pad.y, r: 0, speed: this.W * 0.6, dist: 1e9, arrived: true, fade: 0.3, stones: [] }); this.flash = 0.08; this.bounce = 1; }
    if (pad.id === 'rumble') this.waves.push({ x: pad.x, y: pad.y, r: 0, speed: this.W * 0.3, dist: 1e9, arrived: true, fade: 0.5, stones: [] });
    if (pad.id === 'crackle') pad.sparks = Array.from({ length: 4 }, () => ({ a: rnd(-1, 1), b: rnd(-0.5, 0.5), c: rnd(-1, 1), d: rnd(-0.5, 0.5) }));
    if (pad.id === 'rain') for (let i = 0; i < 14; i++) this.drops.push({ x: pad.x + rnd(-pad.r, pad.r), y: pad.y + pad.r * 0.4 + rnd(0, 30), v: this.H * 1.1 });
    if (pad.id === 'chime') this.twinkle = 0.6;
    this.bounce = Math.max(this.bounce, 0.5);
    if (record && this.step >= 0) {
      // put it on the stone the light is on (or the next one, if we're late in the step)
      const k = this.stepT > this.stepLen * 0.6 ? (this.step + 1) % 8 : this.step;
      const st = this.steps[k];
      if (!st.includes(pad.id)) { st.push(pad.id); if (st.length > 3) st.shift(); }
      if (k !== this.step) pad.skipNext = k;
    }
  }
  playDrum(id) {
    const s = this.sound; if (!s.ctx || !s.noiseBuf) return;
    const ctx = s.ctx, t = ctx.currentTime, m = (this.muffs ? 0.45 : 1) * Math.min(1.4, this.loud);
    const noise = (type, f, q, peak, dur, attack = 0.005) => {
      const n = ctx.createBufferSource(); n.buffer = s.noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = this.muffs ? Math.min(f, 400) : f; fl.Q.value = q;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak * m, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.connect(fl); fl.connect(g); g.connect(s.master); n.start(t, rnd(0, 0.5)); n.stop(t + dur + 0.05);
    };
    const osc = (f0, f1, peak, dur, type = 'sine') => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(peak * m, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(s.master); o.start(t); o.stop(t + dur + 0.05);
    };
    if (id === 'boom') { osc(110, 45, 0.45, 0.45); noise('lowpass', 260, 0.7, 0.3, 0.5); }
    if (id === 'rumble') noise('lowpass', 320, 0.8, 0.22, 0.75, 0.06);
    if (id === 'crackle') noise('bandpass', 3200, 1.2, 0.18, 0.09);
    if (id === 'rain') { noise('highpass', 5000, 0.7, 0.12, 0.22, 0.02); }
    if (id === 'chime') { osc(1046, 1040, 0.1, 0.5); osc(1568, 1560, 0.06, 0.4); }
  }
  xy(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cloudAt(p) { for (let i = this.clouds.length - 1; i >= 0; i--) { const c = this.clouds[i]; if (c.leaving) continue; if (Math.abs(p.x - c.x) < c.r * (c.storm ? 1.6 : 1.3 + c.water * 0.6) && Math.abs(p.y - c.y) < c.r * 1.1) return c; } return null; }
  down(e) {
    e.preventDefault(); this.sound.unlock();
    const p = this.xy(e);
    if (this.mode === 'band') {
      const pad = this.padAt(p); if (pad) { this.hitPad(pad); return; }
      const k = this.stoneAt(p); if (k >= 0) { this.steps[k] = []; this.caption('You cleared that stone. Now it is quiet there.', -1, true); this.sound.tone(300, 0.06, { type: 'sine', vol: 0.06 }); return; }
      if (this.hitAvatar(p)) { this.toggleMuffs(); return; }
      if (this.hitCat(p)) { this.catPet = 1.4; this.purr(); }
      return;
    }
    const c = this.cloudAt(p);
    if (c) { try { this.cv.setPointerCapture(e.pointerId); } catch { /* ignore */ } this.pointers.set(e.pointerId, { c, last: p, start: p, moved: 0 }); c.held = true; c.jiggle = 1; this.sound.tone(520, 0.08, { type: 'sine', vol: 0.08 }); return; }
    // tap the avatar or earmuffs → toggle earmuffs; tap the cat → purr
    if (this.hitAvatar(p)) { this.toggleMuffs(); return; }
    if (this.hitCat(p)) { this.catPet = 1.4; this.purr(); this.caption('The kitty is not scared. Purr, purr. 🐱', -1, true); return; }
    // tap empty sky → a new cloud floats in
    if (p.y < this.ground - this.H * 0.25 && this.clouds.length < 3) { this.clear = false; this.addCloud(clamp(p.x, this.W * 0.1, this.W * 0.9), clamp(p.y, this.H * 0.26, this.H * 0.42), true); this.caption('Here comes a new cloud! ☁️ Take it over the sea to collect water, or tap it to make a shape.', -1, true); }
    else if (p.y < this.ground - this.H * 0.25) this.caption('That is enough clouds for now. ☁️', -1, true);
  }
  move(e) {
    const s = this.pointers.get(e.pointerId); if (!s) return;
    const p = this.xy(e), c = s.c;
    const d = Math.hypot(p.x - s.last.x, p.y - s.last.y);
    c.tx = clamp(c.tx + p.x - s.last.x, this.W * 0.02, c.storm ? this.hx0 - c.r * 1.6 : this.W * 0.98);   // the storm cloud never goes over the house
    c.ty = clamp(c.ty + p.y - s.last.y, this.H * 0.26, this.H * 0.42);
    s.last = p; s.moved += d;
    if (!c.storm) {
      c.jiggle = Math.min(1.5, c.jiggle + d / 160); c.shape = null;
      c.rubbed = (c.rubbed || 0) + d;
      if (c.rubbed > 250) {
        c.rubbed = 0;
        if (c.water > 0.3) { c.raining = true; this.caption('Squeeze! You squeezed the rain out of the cloud. 🌧️ Rain clouds never make thunder.', -1); }
        else this.caption('This cloud is too small to rain. Move it over the sea so it can collect water! 🌊', -1, true);
      }
    } else if (!c.striking) {
      const before = c.charge;
      c.charge = Math.min(1, c.charge + d / (this.W * 2.2));
      c.jiggle = Math.min(1.5, c.jiggle + d / 120);
      if (before < 0.05 && c.charge >= 0.05) this.caption('Rub, rub! The tiny ice bits inside the cloud bump together. Bumping makes sparkles. ✨', 0);
      if (before < 0.5 && c.charge >= 0.5) this.caption('The cloud is getting more sparkles… keep going!', 0);
      if (before < 1 && c.charge >= 1) this.caption('The cloud is FULL of sparkles! Tap the cloud when you are ready to make the flash. ⚡', 0, true);
    }
  }
  up(e) {
    const s = this.pointers.get(e.pointerId); if (!s) return;
    this.pointers.delete(e.pointerId); s.c.held = false;
    if (s.moved > 20 && (s.c.tx < this.W * 0.1 || s.c.tx > this.W * 0.92)) {   // dragged to the edge → float away
      const c = s.c; c.leaving = true; c.charge = 0; c.water = 0; c.tx = c.tx < this.W / 2 ? -c.r * 3 : this.W + c.r * 3;
      if (c === this.stormCloud) { this.stormCloud = null; this.el.querySelector('.stormc').classList.remove('on'); }
      this.caption('Bye-bye, cloud! ☁️', -1, true); return;
    }
    if (s.moved < 8 && !s.c.storm) {                    // tap an everyday cloud → it changes shape
      const c = s.c, i = c.shape ? (SHAPE_ORDER.indexOf(c.shape) + 1) % (SHAPE_ORDER.length + 1) : 0;
      c.shape = i < SHAPE_ORDER.length ? SHAPE_ORDER[i] : null; c.morph = 0;
      this.sound.tone(660 + i * 60, 0.12, { type: 'sine', vol: 0.08 });
      this.caption(c.shape ? `Look! The cloud looks like ${SHAPES[c.shape].name}` : 'Back to a fluffy cloud! ☁️', -1, true);
      return;
    }
    if (s.moved < 8 && !s.c.striking) {
      if (s.c.charge >= 1) { this.strike(s.c); return; }          // he decides when it flashes
      s.c.charge = Math.min(1, s.c.charge + 0.12); s.c.jiggle = 1.2;   // little taps add a bit too
      if (s.c.charge >= 1) this.caption('The cloud is FULL of sparkles! Tap the cloud when you are ready to make the flash. ⚡', 0, true);
    }
  }
  hitAvatar(p) { const a = this.avatarPos(); return Math.abs(p.x - a.x) < this.H * 0.07 && p.y > a.y - this.H * 0.2 && p.y < a.y + this.H * 0.02; }
  hitCat(p) { const c = this.catPos(); return Math.abs(p.x - c.x) < this.H * 0.07 && Math.abs(p.y - c.y) < this.H * 0.06; }
  avatarPos() { return { x: this.hx0 + (this.hx1 - this.hx0) * 0.42, y: this.ground - this.H * 0.06 }; }
  catPos() { return { x: this.hx0 + (this.hx1 - this.hx0) * 0.78, y: this.ground - this.H * 0.035 }; }

  addCloud(x, y, fromSide = false, storm = false) {
    const r = this.H * (storm ? 0.085 : rnd(0.07, 0.085));
    const c = { storm, water: 0, raining: false, shape: null, x: fromSide ? (x < this.W / 2 ? -r * 2 : this.W + r * 2) : x, y, tx: x, ty: y, r, charge: 0, jiggle: 0, held: false, striking: 0, ice: [], seed: Math.random() * 10, rainT: 0 };
    for (let i = 0; i < 14; i++) c.ice.push({ x: rnd(-1, 1), y: rnd(-0.5, 0.5), vx: rnd(-1, 1), vy: rnd(-1, 1) });
    this.clouds.push(c); this.sound.tone(700, 0.12, { type: 'sine', vol: 0.06 });
    return c;
  }
  removeClouds() {
    if (this.mode === 'band') { this.clearBeat(); return; }
    for (const c of this.clouds) { c.leaving = true; c.held = false; c.charge = 0; c.water = 0; c.raining = false; c.tx = c.x < this.W / 2 ? -c.r * 3 : this.W + c.r * 3; }
    this.stormCloud = null; this.el.querySelector('.stormc').classList.remove('on');
    this.pointers.clear(); this.drops = []; this.vapor = []; this.waves = []; this.bolts = []; this.puffs = [];
    this.sound.tone(520, 0.1, { type: 'sine', vol: 0.07 });
    this.caption('All the clouds floated away. ☁️ Tap the sky if you want one back.', -1, true);
  }
  startOver() {
    if (this.mode === 'band') this.setMode('storm');
    this.clouds = []; this.drops = []; this.vapor = []; this.toldVapor = false; this.waves = []; this.bolts = []; this.puffs = []; this.pointers.clear();
    this.stormCloud = null; this.clear = false; this.rainbow = 0; this.passedT = 0; this.passBow = 0; this.meter = 0; this.reaction = null; this.bloomed = false;
    this.steps = this.steps.map(() => []);
    for (const f of this.flowers) f.grow = 0.15;
    for (let i = 0; i < 2; i++) this.addCloud(this.W * (0.2 + i * 0.3), this.H * (0.29 + i * 0.04));
    if (this.muffs) this.toggleMuffs();
    this.slow = false; this.stepLen = 0.32; this.loud = 1;
    const el = this.el; el.querySelector('.slow').classList.remove('on'); el.querySelector('.stormc').classList.remove('on');
    el.querySelector('.loud').innerHTML = '🔉<small>Medium</small>';
    el.querySelectorAll('.chips span').forEach(ch => ch.classList.remove('on', 'done'));
    this.caption('Fresh start! ☁️ Move a cloud over the sea to fill it with water, or tap it to make a shape.', -1, true);
  }
  /** Every storm passes: the storm cloud drifts away, the sky stays sunny, and a rainbow shows. */
  passStorm() {
    const c = this.stormCloud; if (!c || c.leaving) return;
    c.leaving = true; c.passing = true; c.held = false; c.charge = 0; c.tx = this.W + c.r * 3;
    this.stormCloud = null; this.el.querySelector('.stormc').classList.remove('on');
    for (const [id, st] of this.pointers) if (st.c === c) this.pointers.delete(id);
    this.caption('The storm is passing… 🌤️ Storms always go away, and they go away quickly!', -1, true);
    this.passedT = 0.01;
  }
  toggleStormCloud() {
    const b = this.el.querySelector('.stormc');
    if (this.mode !== 'storm') return;
    if (this.stormCloud && !this.stormCloud.leaving) {
      const c = this.stormCloud; c.leaving = true; c.charge = 0; c.tx = this.W + c.r * 3; this.stormCloud = null; b.classList.remove('on');
      this.caption('Bye-bye, storm cloud! The sky is calm again. ☁️', -1, true);
    } else {
      this.clear = false;
      if (this.clouds.filter(c => !c.leaving).length >= 3) { const old = this.clouds.find(c => !c.storm && !c.leaving); if (old) { old.leaving = true; old.tx = -old.r * 3; } }
      const live = this.clouds.filter(c => !c.leaving);
      const spot = [0.45, 0.3, 0.2, 0.52].map(f => f * this.W).sort((a, b) => Math.min(...live.map(c => Math.abs(c.tx - b)), 1e9) - Math.min(...live.map(c => Math.abs(c.tx - a)), 1e9))[0];
      for (const o of live) if (!o.storm && Math.abs(o.tx - spot) < this.W * 0.17) o.tx = clamp(spot + Math.sign(o.tx - spot || -1) * this.W * 0.19, this.W * 0.1, this.W * 0.62);   // make room
      this.stormCloud = this.addCloud(spot, this.H * 0.34, true, true); b.classList.add('on');
      this.caption('This is a special storm cloud. ⛈️ Only storm clouds can make thunder. Rub it to fill it with sparkles.', -1, true);
      this.caption('Remember: most dark clouds and rain clouds never make thunder. They just bring rain. 🌧️', -1);
    }
  }
  toggleMuffs() {
    this.muffs = !this.muffs;
    this.sound.tone(this.muffs ? 440 : 660, 0.12, { type: 'triangle', vol: 0.1 });
    this.caption(this.muffs ? 'Earmuffs on! 🎧 Sounds are quieter now.' : 'Earmuffs off.', -1, true);
    if (this.muffs)
    this.el.querySelector('.muffs').classList.toggle('on', this.muffs);
  }
  clearSky() {
    this.clear = true; this.rainbow = 0.01; this.stormCloud = null; this.el.querySelector('.stormc').classList.remove('on');
    for (const c of this.clouds) { c.tx = c.x < this.W / 2 ? -c.r * 3 : this.W + c.r * 3; c.charge = 0; c.water = 0; c.raining = false; c.leaving = true; }
    this.sound.win(); this.caption('Clear sky! 🌈 The storm floated away. Tap the sky to bring a cloud back.', -1, true);
  }

  // ---------------------------------------------------------------- lightning & thunder
  strike(c) {
    c.striking = 0.5; c.glow = 0.6; this.strikes++; c.flashes = (c.flashes || 0) + 1;
    // the cloud only lights up from the inside, with little sparks jumping about — nothing comes down
    c.sparks = Array.from({ length: 7 }, () => ({ a: rnd(-1, 1), b: rnd(-0.5, 0.5), c: rnd(-1, 1), d: rnd(-0.5, 0.5) }));
    for (let i = 0; i < 4; i++) this.puffs.push({ x: c.x + rnd(-0.8, 0.8) * c.r, y: c.y + rnd(-0.3, 0.3) * c.r, life: 0.5 });
    const src = { x: c.x, y: c.y };
    this.flash = 0.18;
    this.caption('FLASH! ⚡ A big spark jumped inside the cloud, up in the sky. That light is lightning.', 1, true);
    this.caption('The spark makes the air super hot, so the air goes PUFF! 💨 That puff is the thunder sound.', 2);
    this.caption('Look at the stones! The sound is walking to the house, step by step. Light is super fast. Sound is slower. 〰️', 3);
    // sound rings start at the flash and roll towards the house
    const dist = Math.hypot(this.win.x - src.x, this.win.y - src.y);
    const stones = [];
    const gx0 = Math.min(src.x, this.hx0 - 30), gx1 = this.hx0 - 20, step = this.W * 0.075;
    for (let x = gx1; x > gx0 + step * 0.4; x -= step) stones.push({ x, lit: 0 });
    this.waves.push({ x: src.x, y: src.y, r: 0, speed: this.W * 0.2, dist, arrived: false, stones, near: dist < this.W * 0.3 });
    c.charge = 0;
  }
  arrive(w) {
    const outside = clamp(1 - w.dist / (this.W * 0.85), 0.18, 1);   // far = soft rumble, near = louder
    const inside = outside * 0.6 * (this.muffs ? 0.4 : 1);           // walls and earmuffs make it quieter
    this.meter = Math.max(this.meter, inside); this.meterOut = outside;
    this.hum = 1.2;
    this.thunder(outside, w.near);
    this.caption(outside < 0.4
      ? 'The sound reached the house. 🏠 It came from far away, so it is just a soft rumble.'
      : 'The sound reached the house. 🏠 Thunder is only sound. It can\'t hurt you. You are cosy inside.', 4, true);
    if (this.muffs) this.caption('Look at the meter: with earmuffs, it is even quieter inside. 🎧', 4);
    const sc = this.stormCloud;
    if (sc && sc.flashes >= 2) this.passStorm();
    else this.caption('Storms don\'t stay long. This one will float away soon. ⏳', -1);
    const reactions = ['cocoa', 'cat', 'window'];
    this.reaction = reactions[this.reactCycle++ % 3]; this.reactT = 2.4;
    if (this.reaction === 'cat') this.catPet = 1.6;
  }
  thunder(level, near) {
    const s = this.sound; if (!s.ctx || !s.noiseBuf) return;
    const ctx = s.ctx, t = ctx.currentTime;
    const gainMax = Math.min(0.7, 0.45 * level * this.loud * (this.muffs ? 0.45 : 1));
    const src = ctx.createBufferSource(); src.buffer = s.noiseBuf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = this.muffs ? 220 : near ? 420 : 300; lp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gainMax, t + (near ? 0.18 : 0.3));
    // rolling rumble
    for (let i = 1; i < 6; i++) g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainMax * (0.75 - i * 0.12) * rnd(0.7, 1.2)), t + 0.3 + i * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    src.connect(lp); lp.connect(g); g.connect(s.master); src.start(t); src.stop(t + 3);
  }
  purr() { for (let i = 0; i < 3; i++) this.sound.tone(180 + i * 10, 0.18, { type: 'sine', vol: 0.05, delay: i * 0.22 }); }

  // ---------------------------------------------------------------- update
  update(dt) {
    if (this.finished) return;
    this.updateCaption(dt);
    if (this.slow && this.mode === 'storm') dt *= 0.35;
    this.t += dt;
    if (this.mode === 'band') {
      this.stepT += dt;
      if (this.step < 0 || this.stepT >= this.stepLen) {
        this.stepT = this.step < 0 ? 0 : this.stepT - this.stepLen; this.step = (this.step + 1) % 8;
        for (const id of this.steps[this.step]) { const pad = this.pads.find(q => q.id === id); if (pad.skipNext === this.step) { pad.skipNext = undefined; continue; } this.hitPad(pad, false); }
        if (this.steps[this.step].length) this.reactBeat = 0.25;
      }
      for (const p of this.pads) { p.hit = Math.max(0, p.hit - dt); if (!p.hit) p.sparks = null; for (const b of p.ice) { b.x += b.vx * dt * (0.4 + p.hit * 8); b.y += b.vy * dt * (0.4 + p.hit * 8); if (Math.abs(b.x) > 1) b.vx *= -1; if (Math.abs(b.y) > 0.55) b.vy *= -1; } }
      this.bounce = Math.max(0, this.bounce - dt * 3); this.twinkle = Math.max(0, (this.twinkle || 0) - dt);
      this.beatRainbow = Math.max(0, (this.beatRainbow || 0) - dt); this.rainbow = Math.min(1, this.beatRainbow);
    }
    for (const c of (this.mode === 'storm' ? this.clouds : [])) {
      c.x += (c.tx - c.x) * Math.min(1, dt * (c.held ? 18 : 2.5));
      c.y += (c.ty - c.y) * Math.min(1, dt * (c.held ? 18 : 2.5));
      c.jiggle = Math.max(0, c.jiggle - dt * 1.5);
      for (const b of c.ice) { b.x += b.vx * dt * (0.3 + c.jiggle * 2.5); b.y += b.vy * dt * (0.3 + c.jiggle * 2.5); if (Math.abs(b.x) > 1) b.vx *= -1; if (Math.abs(b.y) > 0.55) b.vy *= -1; }
      if (c.glow) c.glow = Math.max(0, c.glow - dt);
      if (!c.glow) c.sparks = null;
      if (c.striking) c.striking = Math.max(0, c.striking - dt);
      // a full cloud waits for a tap
      // rain from charged clouds
      c.rainT -= dt;
      if (!c.storm && !c.leaving) {
        const overSea = c.x < this.shore;
        if (overSea && !c.raining && c.water < 1) {
          // evaporation: the sun warms the sea and tiny bits of water float up into the cloud
          c.water = Math.min(1, c.water + dt * 0.09);
          c.vapT = (c.vapT || 0) - dt;
          if (c.vapT <= 0) { c.vapT = 0.12; this.vapor.push({ x: c.x + rnd(-c.r, c.r) * 0.9, y: this.ground + 6, ty: c.y + c.r * 0.3, life: 1 }); }
          if (!this.toldVapor) { this.toldVapor = true; this.caption('The sun warms the sea. ☀️🌊 Tiny bits of water float up into the sky. That is called evaporation!', -1); this.caption('The water bits join the cloud, so the cloud gets bigger and bigger. ☁️', -1); }
        }
        if (c.water > 0.6 && !c.toldDark) { c.toldDark = true; this.caption('This cloud is getting dark because it is full of water. 💧 Dark clouds are just water. They do NOT make thunder!', -1); }
        if (c.water >= 1 && !c.raining) { c.raining = true; this.caption('The cloud is full and heavy with water drops. So… it rains! 🌧️', -1, true); this.caption('This is a rain cloud. Rain clouds just make rain — no thunder, no lightning. Just pitter-patter! 🌧️', -1); }
        if (c.raining) {
          c.water = Math.max(0, c.water - dt * 0.07);
          if (c.rainT <= 0) { c.rainT = 0.05; this.drops.push({ x: c.x + rnd(-c.r, c.r) * (0.8 + c.water * 0.5), y: c.y + c.r * 0.5, v: this.H * 0.9 }); }
          if (c.water < 0.12) { c.raining = false; c.toldDark = false; this.caption(c.x < this.shore ? 'The rain went back into the sea. 🌊 Now the cloud can collect water again — round and round!' : 'The cloud let go of its water, so now it is small again. ☁️ Take it back over the sea to fill it up!', -1); }
        }
      }
      if (c.storm && c.charge > 0.25 && c.rainT <= 0 && !c.leaving) { c.rainT = 0.05; this.drops.push({ x: c.x + rnd(-c.r, c.r), y: c.y + c.r * 0.5, v: this.H * 0.9 }); }
    }
    if (this.stormCloud) { const sc = this.stormCloud; sc.age = (sc.age || 0) + dt; if (sc.age > 25 && !sc.striking && !this.waves.some(w => !w.arrived)) this.passStorm(); }
    if (this.passedT) {
      this.passedT += dt;
      if (this.passedT > 2.5 && !this.clouds.some(c => c.passing)) {
        this.passedT = 0; this.passBow = 4;
        this.caption('All gone! ☀️🌈 See? Storms pass quickly, and the sun comes back.', -1);
        this.sound.tone(784, 0.15, { type: 'sine', vol: 0.07 }); this.sound.tone(1046, 0.2, { type: 'sine', vol: 0.07, delay: 0.15 });
      }
    }
    if (this.passBow > 0) { this.passBow -= dt; this.rainbow = Math.min(1, this.passBow, this.rainbow + dt); }
    this.clouds = this.clouds.filter(c => !(c.leaving && (c.x < -c.r * 2.5 || c.x > this.W + c.r * 2.5)));
    for (const c of this.clouds) if (c.shape) c.morph = Math.min(1, (c.morph || 0) + dt * 2.5);
    for (const v of this.vapor) { v.y += (v.ty - v.y) * Math.min(1, dt * 1.2) - dt * 20; v.life -= dt * 0.7; }
    this.vapor = this.vapor.filter(v => v.life > 0 && v.y > v.ty - 5);
    for (const d of this.drops) {
      d.y += d.v * dt;
      if (d.y >= this.ground - 2 && d.x > this.shore) { d.dead = true; for (const f of this.flowers) if (Math.abs(f.x * this.W - d.x) < this.W * 0.03) f.grow = Math.min(1, f.grow + 0.004); }
      if (d.y > this.ground + 10) d.dead = true;
    }
    this.drops = this.drops.filter(d => !d.dead);
    for (const b of this.bolts) b.life -= dt; this.bolts = this.bolts.filter(b => b.life > 0);
    for (const p of this.puffs) p.life -= dt; this.puffs = this.puffs.filter(p => p.life > 0);
    for (const w of this.waves) {
      w.r += w.speed * dt;
      for (const s of w.stones) if (!s.lit && w.r >= Math.abs(s.x - w.x)) { s.lit = 1; this.sound.tone(880 + (s.x / this.W) * 400, 0.06, { type: 'sine', vol: 0.05 }); }
      if (!w.arrived && w.r >= w.dist) { w.arrived = true; this.arrive(w); }
      if (w.arrived) w.fade = (w.fade || 0) + dt;
    }
    this.waves = this.waves.filter(w => !w.fade || w.fade < 1.4);
    this.flash = Math.max(0, this.flash - dt);
    if (this.splash) { this.splash.life -= dt; if (this.splash.life <= 0) this.splash = null; }
    this.hum = Math.max(0, this.hum - dt);
    this.meter = Math.max(0, this.meter - dt * 0.35);
    this.reactT = Math.max(0, this.reactT - dt); if (!this.reactT) this.reaction = null;
    this.catPet = Math.max(0, this.catPet - dt);
    if (this.mode === 'storm') {
      if (this.clear && this.clouds.length === 0) this.rainbow = Math.min(1, this.rainbow + dt * 0.6);
      else if (!this.clear && !(this.passBow > 0)) this.rainbow = Math.max(0, this.rainbow - dt);
    }
    this.draw();
  }

  // ---------------------------------------------------------------- drawing
  draw() {
    const g = this.g, W = this.W, H = this.H, gr = this.ground;
    const charge = this.clouds.reduce((a, c) => a + c.charge, 0) / 3;
    // sky (never dark — just a little greyer when clouds are full)
    const sky = g.createLinearGradient(0, 0, 0, gr);
    sky.addColorStop(0, '#6ec3ff'); sky.addColorStop(1, '#c8ecff');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // sun
    if (this.mode === 'storm') g.fillStyle = '#ffe066'; else g.fillStyle = 'rgba(0,0,0,0)';
    g.globalAlpha = 1; circle(g, W * 0.86, H * 0.17, H * 0.055); g.fill(); g.globalAlpha = 1;
    // rainbow
    if (this.rainbow > 0) {
      const cols = ['#ff5a5a', '#ff9a3c', '#ffd23f', '#7ed957', '#4aa3ff', '#8a5ae8'];
      g.lineWidth = H * 0.025; g.globalAlpha = this.rainbow;
      cols.forEach((c, i) => { g.strokeStyle = c; g.beginPath(); g.arc(W * 0.4, gr, H * 0.55 - i * H * 0.025, Math.PI, 0); g.stroke(); });
      g.globalAlpha = 1;
    }
    // sea + land
    g.fillStyle = '#3aa6d8'; g.fillRect(0, gr - 4, this.shore + 20, H - gr + 4);
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 3;
    for (let row = 0; row < 3; row++) { g.beginPath(); for (let x = 0; x <= this.shore; x += 10) g.lineTo(x, gr + 10 + row * 18 + Math.sin(x * 0.04 + this.t * 2 + row) * 4); g.stroke(); }
    g.fillStyle = '#f2dc9a'; g.beginPath(); g.moveTo(this.shore - 20, H); g.quadraticCurveTo(this.shore - 10, gr - 2, this.shore + 30, gr - 6); g.lineTo(W, gr - 6); g.lineTo(W, H); g.fill();
    g.fillStyle = '#7cc858'; g.beginPath(); g.moveTo(this.shore + 30, gr + 4); g.quadraticCurveTo(this.shore + 40, gr - 8, this.shore + 70, gr - 8); g.lineTo(W, gr - 8); g.lineTo(W, H); g.lineTo(this.shore + 30, H); g.fill();
    // flowers that grow in the rain
    for (const f of this.flowers) {
      const x = f.x * W, h = H * 0.07 * f.grow;
      g.strokeStyle = '#3a8a3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, gr - 6); g.lineTo(x, gr - 6 - h); g.stroke();
      g.fillStyle = f.hue; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + this.t * 0.3; circle(g, x + Math.cos(a) * 6 * f.grow + 0, gr - 6 - h + Math.sin(a) * 6 * f.grow, 5 * f.grow + 1); g.fill(); }
      g.fillStyle = '#fff3a0'; circle(g, x, gr - 6 - h, 3.5 * f.grow + 0.5); g.fill();
    }
    // stepping stones (visual beats between the flash and the sound)
    if (this.mode === 'band') this.drawBeatStones(g);
    const stones = this.waves.length ? this.waves[this.waves.length - 1].stones : [];
    const base = []; if (this.mode === 'storm') for (let x = this.hx0 - 20; x > this.W * 0.05; x -= W * 0.075) base.push(x);
    for (const x of base) {
      const s = stones.find(q => Math.abs(q.x - x) < 2);
      const lit = s && s.lit;
      g.fillStyle = lit ? '#ffe066' : '#c9c2b4'; if (lit) { g.shadowColor = '#ffe066'; g.shadowBlur = 18; }
      const y = x < this.shore ? gr + 4 : gr - 4;
      g.beginPath(); g.ellipse(x, y, W * 0.018, H * 0.012, 0, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    }
    // house
    this.drawHouse(g);
    // rain
    g.strokeStyle = 'rgba(80,140,220,.75)'; g.lineWidth = 2;
    for (const d of this.drops) { g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - 2, d.y + 9); g.stroke(); }
    // clouds
    for (const v of this.vapor) { g.fillStyle = `rgba(255,255,255,${0.7 * v.life})`; circle(g, v.x + Math.sin(v.y * 0.05) * 6, v.y, 3.5); g.fill(); }
    if (this.mode === 'storm') for (const c of this.clouds) this.drawCloud(g, c);
    else for (const p of this.pads) this.drawPad(g, p);
    // hot-air puffs + bolts
    for (const p of this.puffs) { const k = 1 - p.life / 0.5; g.fillStyle = `rgba(255,200,120,${0.5 * (1 - k)})`; circle(g, p.x, p.y, 6 + k * H * 0.05); g.fill(); }
    for (const b of this.bolts) {
      const a = Math.min(1, b.life / 0.2) * (0.7 + Math.random() * 0.3);
      g.strokeStyle = `rgba(255,250,200,${a})`; g.lineWidth = 7; g.shadowColor = '#fff6a0'; g.shadowBlur = 24; g.lineJoin = 'round';
      g.beginPath(); b.pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke();
      g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 3; g.stroke(); g.shadowBlur = 0;
    }
    // sound rings
    for (const w of this.waves) {
      for (let k = 0; k < 3; k++) {
        const r = w.r - k * W * 0.03; if (r <= 0) continue;
        const a = (w.fade ? Math.max(0, 1 - w.fade / 1.4) : 1) * (0.55 - k * 0.15);
        g.strokeStyle = `rgba(150,210,255,${a})`; g.lineWidth = 6 - k * 1.5;
        g.beginPath(); g.arc(w.x, w.y, r, Math.PI * 1.05, Math.PI * 2.0 - 0.05, false); g.stroke();
        g.beginPath(); g.arc(w.x, w.y, r, -0.3, 0.25); g.stroke();
      }
    }
    if (this.splash) { const k = 1 - this.splash.life / 0.6; g.strokeStyle = `rgba(255,255,255,${1 - k})`; g.lineWidth = 3; g.beginPath(); g.ellipse(this.splash.x, this.ground + this.H * 0.03, 10 + k * 40, 4 + k * 10, 0, 0, Math.PI * 2); g.stroke(); }
    if (this.words) this.drawLabels(g);
  }
  drawCloud(g, c) {
    const k = c.charge, j = c.jiggle;
    const col = c.storm ? mix('#eef2f8', '#cfd6e4', k) : mix('#ffffff', '#a7b1c3', c.water);
    const R = c.storm ? c.r : c.r * (0.75 + c.water * 0.55);
    const wob = (i) => Math.sin(this.t * 6 + i + c.seed) * j * 3;
    if (k >= 1) { g.shadowColor = '#ffe066'; g.shadowBlur = 30 + Math.sin(this.t * 20) * 10; }
    g.fillStyle = col;
    const fluffy = [[-0.9, 0.15, 0.55], [-0.4, -0.2, 0.7], [0.25, -0.3, 0.8], [0.85, 0.05, 0.6], [0, 0.25, 0.75]];
    let parts = fluffy;   // every cloud, storm cloud too, has the same normal fluffy shape
    if (c.shape) { const sh = SHAPES[c.shape].parts, m = c.morph || 0; parts = sh.map((p, i) => { const f = fluffy[i % fluffy.length]; return [f[0] + (p[0] - f[0]) * m, f[1] + (p[1] - f[1]) * m, f[2] + (p[2] - f[2]) * m]; }); }
    parts.forEach(([dx, dy, s2], i) => { circle(g, c.x + dx * R + wob(i), c.y + dy * R + wob(i + 3), s2 * R); g.fill(); });
    g.shadowBlur = 0;
    if (!c.storm) return;   // everyday clouds have no sparkles inside
    // flashing from the inside
    if (c.glow > 0) {
      const a = Math.min(1, c.glow / 0.3) * (0.6 + Math.random() * 0.4);
      const gl = g.createRadialGradient(c.x, c.y, 2, c.x, c.y, c.r * 1.5);
      gl.addColorStop(0, `rgba(255,250,210,${a})`); gl.addColorStop(0.6, `rgba(255,230,140,${a * 0.6})`); gl.addColorStop(1, 'rgba(255,230,140,0)');
      g.fillStyle = gl; circle(g, c.x, c.y, c.r * 1.5); g.fill();
      if (c.sparks) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 2.5; g.shadowColor = '#fff6a0'; g.shadowBlur = 12;
        for (const sp of c.sparks) { if (Math.random() < 0.4) continue; const x1 = c.x + sp.a * c.r * 0.8, y1 = c.y + sp.b * c.r * 0.6, x2 = c.x + sp.c * c.r * 0.8, y2 = c.y + sp.d * c.r * 0.6;
          g.beginPath(); g.moveTo(x1, y1); g.lineTo((x1 + x2) / 2 + rnd(-8, 8), (y1 + y2) / 2 + rnd(-8, 8)); g.lineTo(x2, y2); g.stroke(); }
        g.shadowBlur = 0; }
    }
    // ice bits bumping about inside, and sparkles collecting as it charges
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (const b of c.ice) { circle(g, c.x + b.x * c.r * 0.9, c.y + b.y * c.r * 0.7, 3); g.fill(); }
    const n = Math.floor(k * 16);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + c.seed, rr = (0.2 + (i % 4) * 0.18) * c.r;
      const x = c.x + Math.cos(a + this.t * 2) * rr, y = c.y + c.r * 0.25 + Math.sin(a * 1.7) * c.r * 0.2;
      g.fillStyle = i % 2 ? '#ffe066' : '#fff6c0'; star(g, x, y, 4 + Math.sin(this.t * 10 + i) * 1.5); g.fill();
    }
  }
  tag(g, text, x, y, bg = 'rgba(255,255,255,.88)') {
    g.font = `bold ${Math.round(this.H * 0.022)}px system-ui, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'center';
    const w = g.measureText(text).width + 18, h = this.H * 0.038;
    g.fillStyle = bg; roundRect(g, x - w / 2, y - h / 2, w, h, h / 2); g.fill();
    g.fillStyle = '#1a2a40'; g.fillText(text, x, y + 1); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  }
  drawLabels(g) {
    const H = this.H;
    this.tag(g, 'Your cosy house', (this.hx0 + this.hx1) / 2, this.hTop - H * 0.16);
    this.tag(g, 'Sound meter', this.hx0 + (this.hx1 - this.hx0) * 0.72, this.hTop + H * 0.02, 'rgba(255,255,255,.75)');
    if (this.mode === 'storm') {
      this.tag(g, 'Sound steps', this.W * 0.3, this.ground + H * 0.06);
      for (const c of this.clouds) {
        if (c.leaving) continue;
        const where = c.x < this.shore * 0.85 ? 'over the sea' : c.x > this.hx0 - this.W * 0.12 ? 'close to the house' : 'far away';
        const label = !c.storm ? (c.raining ? 'Raining 🌧️ · no thunder'
            : c.water > 0.6 ? 'Dark rain cloud · no thunder'
            : c.x < this.shore && c.water < 1 ? `Collecting water 💧 ${Math.round(c.water * 100)}%`
            : c.water > 0.3 ? 'Full of water · rub to squeeze' : 'Take me over the sea 🌊 · tap for shapes')
          : c.charge >= 1 ? 'Full! Tap me ⚡' : c.flashes ? 'Storm cloud · passing soon ⏳' : c.held ? `Storm cloud · ${where}` : c.charge > 0.05 ? `Sparkles: ${Math.round(c.charge * 100)}%` : 'Storm cloud · rub me';
        this.tag(g, label, c.x, c.y + c.r * (c.storm ? 1.0 : 0.85 + c.water * 0.45), c.charge >= 1 ? 'rgba(255,224,102,.95)' : 'rgba(255,255,255,.88)');
      }
    } else {
      const names = { crackle: 'Crackle', rumble: 'Rumble', boom: 'BOOM', rain: 'Rain', chime: 'Ting' };
      for (const p of this.pads) this.tag(g, names[p.id], p.x, p.y + p.r * (p.sun ? 1.9 : 1.05));
      this.tag(g, 'Beat stones — tap one to clear it', this.W * 0.3, this.ground + H * 0.06);
    }
  }
  drawBeatStones(g) {
    const gr = this.ground, H = this.H;
    const colors = { crackle: '#ffffff', rumble: '#9fb4d8', boom: '#4a6aa8', rain: '#4aa3ff', chime: '#ffd23f' };
    this.stoneX.forEach((x, i) => {
      const on = i === this.step, y = x < this.shore ? gr + 4 : gr - 4;
      if (on) { g.shadowColor = '#ffe066'; g.shadowBlur = 22; }
      g.fillStyle = on ? '#ffe066' : '#d9d2c4';
      g.beginPath(); g.ellipse(x, y - (on ? 3 : 0), this.W * 0.03, H * 0.018, 0, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
      this.steps[i].forEach((id, k) => { g.fillStyle = colors[id]; g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; circle(g, x, y - H * 0.04 - k * H * 0.035, H * 0.014); g.fill(); g.stroke(); });
    });
  }
  drawPad(g, p) {
    const k = p.hit / 0.35, sc = 1 + k * 0.12;
    if (p.sun) {
      const tw = this.twinkle || 0;
      g.fillStyle = '#ffe066'; if (tw) { g.shadowColor = '#fff6a0'; g.shadowBlur = 30 * tw; }
      circle(g, p.x, p.y, p.r * sc); g.fill(); g.shadowBlur = 0;
      g.strokeStyle = '#ffd23f'; g.lineWidth = 4;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + this.t * 0.4, r1 = p.r * 1.2, r2 = p.r * (1.45 + tw * 0.4); g.beginPath(); g.moveTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1); g.lineTo(p.x + Math.cos(a) * r2, p.y + Math.sin(a) * r2); g.stroke(); }
      return;
    }
    g.fillStyle = p.col;
    const parts = [[-0.9, 0.15, 0.55], [-0.4, -0.2, 0.7], [0.25, -0.3, 0.8], [0.85, 0.05, 0.6], [0, 0.25, 0.75]];
    parts.forEach(([dx, dy, s2], i) => { circle(g, p.x + dx * p.r * sc, p.y + dy * p.r * sc + Math.sin(this.t * 2 + i + p.seed) * 2, s2 * p.r * sc); g.fill(); });
    if (p.hit > 0 && (p.id === 'boom' || p.id === 'rumble')) {
      const a = k * (p.id === 'boom' ? 1 : 0.5);
      const gl = g.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r * 1.5); gl.addColorStop(0, `rgba(255,250,210,${a})`); gl.addColorStop(1, 'rgba(255,230,140,0)');
      g.fillStyle = gl; circle(g, p.x, p.y, p.r * 1.5); g.fill();
    }
    if (p.sparks) { g.strokeStyle = `rgba(255,240,150,${k})`; g.lineWidth = 2.5; g.shadowColor = '#fff6a0'; g.shadowBlur = 10;
      for (const sp of p.sparks) { const x1 = p.x + sp.a * p.r * 0.8, y1 = p.y + sp.b * p.r * 0.6, x2 = p.x + sp.c * p.r * 0.8, y2 = p.y + sp.d * p.r * 0.6; g.beginPath(); g.moveTo(x1, y1); g.lineTo((x1 + x2) / 2 + rnd(-6, 6), (y1 + y2) / 2 + rnd(-6, 6)); g.lineTo(x2, y2); g.stroke(); }
      g.shadowBlur = 0; }
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (const b of p.ice) { circle(g, p.x + b.x * p.r * 0.8, p.y + b.y * p.r * 0.6, 2.5); g.fill(); }
  }
  drawHouse(g) {
    const x0 = this.hx0, x1 = this.hx1, top = this.hTop, gr = this.ground - 8, H = this.H, wall = 12;
    // roof
    g.fillStyle = '#d0573a'; g.beginPath(); g.moveTo(x0 - 18, top + 4); g.lineTo((x0 + x1) / 2, top - H * 0.13); g.lineTo(x1 + 18, top + 4); g.closePath(); g.fill();
    // cut-away inside
    g.fillStyle = '#ffeacb'; g.fillRect(x0, top, x1 - x0, gr - top);
    g.fillStyle = 'rgba(255,200,150,.25)'; for (let x = x0 + 20; x < x1; x += 34) g.fillRect(x, top, 10, gr - top);
    g.fillStyle = '#c08a5a'; g.fillRect(x0, gr - 10, x1 - x0, 10);
    // walls (cut-away edges)
    g.fillStyle = '#ffffff'; g.fillRect(x0 - wall, top, wall, gr - top); g.fillRect(x1, top, wall, gr - top); g.fillRect(x0 - wall, top - 4, x1 - x0 + wall * 2, 10);
    // window in the wall facing the storm (always calm and still)
    const wy = this.win.y - H * 0.06, wh = H * 0.12;
    g.fillStyle = '#bfe8ff'; g.fillRect(x0 - wall, wy, wall, wh);
    g.strokeStyle = '#6a4a2a'; g.lineWidth = 3; g.strokeRect(x0 - wall, wy, wall, wh);
    // lamp glow
    const lx = x0 + (x1 - x0) * 0.15;
    const lg = g.createRadialGradient(lx, top + H * 0.12, 2, lx, top + H * 0.12, H * 0.16); lg.addColorStop(0, 'rgba(255,220,140,.6)'); lg.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = lg; g.fillRect(x0, top, x1 - x0, gr - top);
    g.strokeStyle = '#8a6a4a'; g.lineWidth = 3; g.beginPath(); g.moveTo(lx, gr - 10); g.lineTo(lx, top + H * 0.13); g.stroke();
    g.fillStyle = '#ffd99a'; g.beginPath(); g.moveTo(lx - 16, top + H * 0.13); g.lineTo(lx + 16, top + H * 0.13); g.lineTo(lx + 10, top + H * 0.09); g.lineTo(lx - 10, top + H * 0.09); g.fill();
    // sound meter on the wall: outside bars (pale) vs inside bars (lit)
    const mx = x0 + (x1 - x0) * 0.62, my = top + H * 0.05, bw = 10, bh = H * 0.018;
    g.fillStyle = 'rgba(0,0,0,.12)'; roundRect(g, mx - 10, my - 8, bw * 5 + 32, bh * 5 + 26, 10); g.fill();
    g.font = `${H * 0.03}px sans-serif`; g.textBaseline = 'top'; g.fillText(this.muffs ? '🎧' : '🔈', mx - 6, my + bh * 5 - H * 0.03);
    for (let i = 0; i < 5; i++) {
      const on = this.meter * 5 > i, wasOut = (this.meterOut || 0) * 5 > i && this.meter > 0.02;
      g.fillStyle = on ? ['#7ed957', '#6fd0a0', '#5ac0d8', '#4aa3ff', '#6a8cff'][i] : wasOut ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.35)';
      const h = bh * (i + 1);
      g.fillRect(mx + 22 + i * (bw + 3), my + bh * 5 - h + 10, bw, h);
    }
    // sofa
    const sx = x0 + (x1 - x0) * 0.25, sw = (x1 - x0) * 0.38, sy = gr - 10;
    g.fillStyle = '#ff8fb8'; roundRect(g, sx, sy - H * 0.09, sw, H * 0.06, 10); g.fill();
    g.fillStyle = '#ff6b9a'; roundRect(g, sx - 10, sy - H * 0.05, sw + 20, H * 0.05, 10); g.fill();
    // little table + cocoa
    const tx = sx + sw + 14;
    g.fillStyle = '#a8784a'; g.fillRect(tx, sy - H * 0.05, 30, 6); g.fillRect(tx + 12, sy - H * 0.05, 6, H * 0.05);
    this.drawAvatar(g);
    this.drawCat(g);
  }
  drawAvatar(g) {
    const H = this.H, a = this.avatarPos();
    const prof = this.app.profile?.avatar || {};
    const sway = this.mode === 'band' ? Math.sin(this.t * Math.PI / this.stepLen) * 3 : Math.sin(this.t * 1.5) * 2;
    const x = a.x + sway, y = a.y - (this.mode === 'band' ? (this.bounce || 0) * this.H * 0.015 : 0);
    const s = H * 0.032;
    // body (sitting)
    g.fillStyle = prof.shirt || '#2bb5a8'; g.fillRect(x - s, y - s * 3.4, s * 2, s * 2.2);
    g.fillStyle = prof.pants || '#3a4a8a'; g.fillRect(x - s, y - s * 1.3, s * 2.6, s * 0.9);
    // head (plain: dot eyes only)
    const hy = y - s * 5.2;
    g.fillStyle = prof.skin || '#f2c79a'; g.fillRect(x - s * 0.95, hy, s * 1.9, s * 1.9);
    g.fillStyle = prof.hair || '#5a3a20'; g.fillRect(x - s * 1.0, hy - s * 0.25, s * 2, s * 0.55);
    const look = this.reaction === 'window' ? -s * 0.35 : 0;
    g.fillStyle = '#1a1a1a'; circle(g, x - s * 0.4 + look, hy + s * 0.95, s * 0.13); g.fill(); circle(g, x + s * 0.4 + look, hy + s * 0.95, s * 0.13); g.fill();
    // arms + reactions
    g.strokeStyle = prof.shirt || '#2bb5a8'; g.lineWidth = s * 0.6; g.lineCap = 'round';
    const r = this.reaction, k = this.reactT > 0 ? Math.min(1, (2.4 - this.reactT) * 3, this.reactT * 3) : 0;
    g.beginPath(); g.moveTo(x + s * 0.8, y - s * 3);
    let mug = { x: this.hx0 + (this.hx1 - this.hx0) * 0.25 + (this.hx1 - this.hx0) * 0.38 + 28, y: y - H * 0.06 };
    if (r === 'cocoa') { const hx = x + s * 1.2 - k * s * 0.6, hyy = y - s * 2.4 - k * s * 1.9; g.lineTo(hx, hyy); mug = { x: hx, y: hyy - s * 0.5 }; }
    else if (r === 'cat') { const c = this.catPos(); g.lineTo(x + s * 1.6 + k * (c.x - x - s * 2.4), y - s * 2.2 + k * (c.y - y + s * 1.2)); }
    else if (r === 'window') { g.lineTo(x - s * 0.4, y - s * 5.2 + Math.sin(this.t * 10) * s * 0.4); }
    else g.lineTo(x + s * 1.4, y - s * 2);
    g.stroke();
    g.beginPath(); g.moveTo(x - s * 0.8, y - s * 3); g.lineTo(x - s * 1.3, y - s * 1.9); g.stroke(); g.lineCap = 'butt';
    // cocoa mug
    g.fillStyle = '#ffffff'; g.fillRect(mug.x - s * 0.35, mug.y - s * 0.6, s * 0.7, s * 0.6);
    g.fillStyle = '#7a4a2a'; g.fillRect(mug.x - s * 0.3, mug.y - s * 0.6, s * 0.6, s * 0.15);
    if (r === 'cocoa' && k > 0.5) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(mug.x - 3 + i * 6, mug.y - s * 0.7); g.quadraticCurveTo(mug.x + 4 + i * 6, mug.y - s * 1.1, mug.x - 2 + i * 6, mug.y - s * 1.5); g.stroke(); } }
    // earmuffs
    if (this.muffs) {
      g.strokeStyle = '#ff6b8a'; g.lineWidth = s * 0.3; g.beginPath(); g.arc(x, hy + s * 0.8, s * 1.15, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      g.fillStyle = '#ff8fb8'; circle(g, x - s * 1.1, hy + s * 1.0, s * 0.55); g.fill(); circle(g, x + s * 1.1, hy + s * 1.0, s * 0.55); g.fill();
      g.fillStyle = '#ffffff'; circle(g, x - s * 1.1, hy + s * 1.0, s * 0.3); g.fill(); circle(g, x + s * 1.1, hy + s * 1.0, s * 0.3); g.fill();
    }
  }
  drawCat(g) {
    const H = this.H, c = this.catPos(), s = H * 0.022;
    const happy = this.catPet > 0;
    g.fillStyle = '#f0a050';
    g.beginPath(); g.ellipse(c.x, c.y, s * 1.6, s * 1.0, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(c.x - s * 1.5, c.y - s * 0.9, s * 0.9, s * 0.8, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(c.x - s * 2.2, c.y - s * 1.4); g.lineTo(c.x - s * 1.9, c.y - s * 2.3); g.lineTo(c.x - s * 1.6, c.y - s * 1.5); g.fill();
    g.beginPath(); g.moveTo(c.x - s * 1.4, c.y - s * 1.5); g.lineTo(c.x - s * 1.1, c.y - s * 2.3); g.lineTo(c.x - s * 0.8, c.y - s * 1.3); g.fill();
    g.fillStyle = '#1a1a1a'; circle(g, c.x - s * 1.8, c.y - s * 0.95, s * 0.12); g.fill(); circle(g, c.x - s * 1.25, c.y - s * 0.95, s * 0.12); g.fill();
    g.strokeStyle = '#f0a050'; g.lineWidth = s * 0.45; g.lineCap = 'round';
    const sw = this.mode === 'band' ? Math.sin(this.t * Math.PI / this.stepLen) * 0.6 : Math.sin(this.t * (happy ? 8 : 2)) * (happy ? 0.6 : 0.3);
    g.beginPath(); g.moveTo(c.x + s * 1.4, c.y); g.quadraticCurveTo(c.x + s * 2.4, c.y - s * 0.4, c.x + s * 2.2 + Math.sin(sw) * s, c.y - s * 1.6); g.stroke(); g.lineCap = 'butt';
    if (happy) { g.font = `${s * 1.4}px sans-serif`; g.globalAlpha = Math.min(1, this.catPet); g.fillText('💛', c.x - s * 0.5, c.y - s * 2.8 - (1.6 - this.catPet) * s * 2); g.globalAlpha = 1; }
  }

  persist() {}
  resize2() {}
  dispose() {
    this.finished = true;
    removeEventListener('resize', this.onResize);
    this.el.remove();
    window.__storm = null;
  }
}

function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); }
function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, rr = i % 2 ? r * 0.4 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function mix(a, b, k) { const A = new THREE.Color(a), B = new THREE.Color(b); return '#' + A.lerp(B, clamp(k, 0, 1)).getHexString(); }
