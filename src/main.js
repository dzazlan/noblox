import './style.css';
import * as THREE from 'three';
import { makeTextures } from './engine/textures.js';
import { Input } from './engine/input.js';
import { Sound } from './engine/audio.js';
import * as M from './engine/models.js';
import { CHAPTERS, getChapter } from './game/levels.js';
import { newState } from './game/rules.js';
import { Game } from './game/game.js';
import { GardenGame, newGardenState } from './garden/garden.js';
import { Net, cleanName } from './net/net.js';
import { ClinicGame } from './clinic/clinic.js';
import { StormGame } from './storm/storm.js';
import { PaintGame } from './paint/paint.js';
import { FlightGame } from './flight/flight.js';
import { AIRPORTS as F_AP, AIRCRAFT as F_AC, LIVERIES as F_LIV, CATEGORIES as F_CAT, fits as fFits } from './flight/data.js';
import { MAX_LEVEL as PAINT_MAX, CHAPTERS as PAINT_CH } from './paint/gen.js';
import { newClinicState, UPGRADES as CUP, UNIFORMS, shiftConfig, ROOMS as CROOMS } from './clinic/data.js';
import { CROPS, RARITY, GEAR, PETS, BED_PRICES, START as GSTART, MAX_BEDS, crop as cropOf, fruitValue, fruitLabel } from './garden/data.js';
import { load, save, remove, DEFAULT_PROFILE, DEFAULT_PROGRESS, unpackState } from './save.js';
import { icon } from './ui/icons.js';

const $ = s => document.querySelector(s);
const h = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtGrow = s => s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1).replace('.0', '')} h`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

class App {
  async init() {
    this.canvas = $('#c');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.textures = makeTextures();
    this.ui = {
      hud: $('#hud'), counters: $('#counters'), toast: $('#toast'), prompt: $('#prompt'), vignette: $('#vignette'),
      joy: $('#joy'), knob: $('#knob'), jump: $('#btnJump'), use: $('#btnUse'), run: $('#btnRun'), pause: $('#btnPause'),
      caught: $('#caught'), screens: $('#screens'), bossbar: $('#bossbar'),
    };
    this.ui.jump.innerHTML = icon('jump'); this.ui.run.innerHTML = icon('run'); this.ui.pause.innerHTML = icon('pause');
    this.ui.use.querySelector('i').innerHTML = icon('hand');
    this.input = new Input(this.canvas, this.ui);
    this.sound = new Sound();
    this.net = new Net();
    this.net.on((ev, d) => { if (ev === 'status') { this.netDetail = d.detail || ''; if (d.detail && d.status === 'error') this.lastNetError = d.detail; } });
    const unlock = () => this.sound.unlock();
    addEventListener('touchstart', unlock, { passive: true }); addEventListener('mousedown', unlock); addEventListener('keydown', unlock);

    this.profile = await load('profile', null) || structuredClone(DEFAULT_PROFILE);
    this.profile.settings = { ...DEFAULT_PROFILE.settings, ...this.profile.settings };
    if (this.profile.settings.friendly !== 2) { this.profile.settings.scare = 'gentle'; this.profile.settings.friendly = 2; this.saveProfile(); }
    this.profile.avatar = { ...DEFAULT_PROFILE.avatar, ...this.profile.avatar };
    this.progress = await load('progress', null) || structuredClone(DEFAULT_PROGRESS);
    this.gardenState = await load('garden', null);
    this.clinicState = await load('clinic', null);
    this.paintState = await load('paint', null) || { unlocked: 1, stars: {} };
    this.paintState.chapters = this.paintState.chapters || {};
    this.flightLog = await load('flight', null) || { flights: 0, landings: 0, butter: 0, visited: [] };
    this.runs = {};
    for (const c of CHAPTERS) this.runs[c.id] = await load('run:' + c.id, null);
    this.applySettings();
    this.sessionStart = performance.now();

    this.buildHubScene();
    this.showHub();
    if (import.meta.env.VITE_START === 'storm') this.startStorm();
    addEventListener('resize', () => this.resize());
    // iOS: stop pinch-zoom & double-tap zoom
    document.addEventListener('gesturestart', e => e.preventDefault());
    let last = 0; document.addEventListener('touchend', e => { const n = Date.now(); if (n - last < 300 && !e.target.closest('input,button,[data-a]')) e.preventDefault(); last = n; }, { passive: false });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      this.saveProgress();
      if (this.game && !this.game.finished) { this.game.persist(); if (!this.game.paused) this.togglePause(); }
    });
    addEventListener('pagehide', e => { this.saveProgress(); if (this.game && !this.game.finished) this.game.persist(); if (!e.persisted) this.net.leave(true); });

    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  applySettings() {
    this.sound.setVolume(this.profile.settings.volume);
    this.input.sensitivity = this.profile.settings.sensitivity;
  }
  saveProfile() { save('profile', this.profile); }
  saveProgress() { save('progress', this.progress); }
  saveGarden(st) { this.gardenState = st; save('garden', JSON.parse(JSON.stringify(st))); }
  saveClinic(st) { this.clinicState = st; save('clinic', JSON.parse(JSON.stringify(st))); }
  saveRun(id, packed) { this.runs[id] = packed; save('run:' + id, packed); }
  addCheese() { this.progress.cheeseTotal = (this.progress.cheeseTotal || 0) + 1; }

  resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    if (this.game) this.game.resize();
    this.hubCam.aspect = innerWidth / innerHeight; this.hubCam.updateProjectionMatrix();
  }

  frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    this.input.update();
    if (this.game) {
      this.game.update(dt);
      this.renderer.render(this.game.scene, this.game.camera);
      this.checkPlayLimit();
    } else {
      this.hubT = (this.hubT || 0) + dt;
      this.hubAvatar.rotation.y = Math.sin(this.hubT * 0.6) * 0.6;
      M.animateAvatar(this.hubAvatar, 0, true, dt);
      this.hubMouse.position.x = 6 + Math.sin(this.hubT * 0.4) * 1.2;
      this.hubMouse.rotation.y = -0.6 + Math.sin(this.hubT * 0.5) * 0.2;
      this.hubCheese.forEach((c, i) => { c.rotation.y += dt; c.position.y = 2 + Math.sin(this.hubT * 2 + i) * 0.3; });
      this.renderer.render(this.hubScene, this.hubCam);
    }
  }

  checkPlayLimit() {
    const lim = this.profile.settings.playLimit;
    if (!lim || this.limitShown) return;
    if ((performance.now() - this.sessionStart) / 60000 >= lim) {
      this.limitShown = true;
      if (!this.game.paused) this.togglePause();
      this.screen(`<div class="screen dim fadein"><div class="panel endcard" style="margin-top:12vh"><div class="big">⏰</div><h2>Time for a break!</h2><p>You've played for ${lim} minutes. Your progress is saved.</p><button class="btn" data-a="quit">Back to Little Worlds</button></div></div>`,
        { quit: () => this.quitGame() });
    }
  }

  // ------------------------------------------------------------------ hub 3D backdrop
  buildHubScene() {
    const s = new THREE.Scene();
    s.background = new THREE.Color('#0b1a10'); s.fog = new THREE.Fog('#0b1a10', 14, 40);
    this.hubCam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
    this.hubCam.position.set(0, 4.2, 13); this.hubCam.lookAt(1.2, 2.4, 0);
    s.add(new THREE.HemisphereLight('#ffeec0', '#0a1a0a', 1.2));
    const d = new THREE.DirectionalLight('#fff', 1.4); d.position.set(4, 10, 6); d.castShadow = true; s.add(d);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(18, 40), new THREE.MeshLambertMaterial({ map: this.textures.greenFloor })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    this.textures.greenFloor.repeat.set(1, 1); s.add(floor);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 9, 40, 1, true), new THREE.MeshLambertMaterial({ map: this.textures.cheeseWall, side: THREE.BackSide }));
    wall.position.y = 4.5; s.add(wall);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.3, 0.6, 32), new THREE.MeshStandardMaterial({ color: '#30d158', roughness: 0.5 })); ped.position.set(-2.5, 0.3, 0); ped.receiveShadow = true; s.add(ped);
    this.hubAvatar = M.makeAvatar(this.profile.avatar); this.hubAvatar.position.set(-2.5, 0.6, 0); this.hubAvatar.scale.setScalar(1.5); s.add(this.hubAvatar);
    this.hubMouse = M.makeMouse('#9a7350'); this.hubMouse.position.set(6, 0, -5); this.hubMouse.scale.setScalar(1.2); s.add(this.hubMouse);
    this.hubCheese = [];
    for (let i = 0; i < 5; i++) { const c = M.makeCheese(1); c.position.set(-6 + i * 3.4, 2, -3 - (i % 2) * 2); s.add(c); this.hubCheese.push(c); }
    const pl = new THREE.PointLight('#ffcf6a', 40, 20, 1.3); pl.position.set(0, 6, 3); s.add(pl);
    this.hubScene = s;
  }
  refreshHubAvatar() {
    this.hubScene.remove(this.hubAvatar);
    this.hubAvatar = M.makeAvatar(this.profile.avatar); this.hubAvatar.position.set(-2.5, 0.6, 0); this.hubAvatar.scale.setScalar(1.5);
    this.hubScene.add(this.hubAvatar);
  }

  // ------------------------------------------------------------------ screens
  screen(html, actions = {}) {
    const el = h(html);
    this.ui.screens.innerHTML = ''; this.ui.screens.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      this.sound.unlock(); this.sound.beep();
      const fn = actions[b.dataset.a]; if (fn) fn(b.dataset.v, b);
    });
    return el;
  }
  clearScreens() { this.ui.screens.innerHTML = ''; }
  /** Two-tap confirm (dialogs like confirm() are blocked in some embeds). */
  twoTap(btn, label, fn) {
    if (btn.dataset.armed) return fn();
    btn.dataset.armed = '1'; const old = btn.textContent; btn.textContent = label;
    setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = old; } }, 3000);
  }

  showHub() {
    this.ui.hud.classList.add('hidden');
    const done = Object.keys(this.progress.completed).length;
    this.screen(`<div class="screen fadein"><div class="hubwrap">
      <div></div>
      <div>
        <h1 class="logo">Little <em>Worlds</em></h1>
        <p class="sub">Your own safe game world — no chat, no strangers, just play.</p>
        <div class="row">
          <button class="gamecard cheese" data-a="cheddar">
            <h2>🧀 Cheddar Chase</h2>
            <p>Collect the cheese. Find the keys. Escape the giant mouse!</p>
            <p style="margin-top:6px;font-size:14px">${done}/3 chapters · ${this.progress.secret ? '🔓 secret found' : '🔒 secret ending'} · ${this.progress.cheeseTotal || 0} cheese collected</p>
            <span class="btn play" style="display:inline-block">▶ Play</span>
          </button>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="gamecard garden" data-a="garden">
            <h2>🌱 Garden Grove</h2>
            <p>Buy seeds, grow fruit and veg, harvest rare mutated crops. Your garden keeps growing while you're away!</p>
            <p style="margin-top:6px;font-size:14px">${this.gardenState ? `🪙 ${this.gardenState.coins.toLocaleString()} · ${this.gardenState.plants.length} plants growing` : 'New!'}</p>
            <span class="btn play" style="display:inline-block">▶ Play</span>
          </button>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="gamecard flight" data-a="flight">
            <h2>✈️ Sky Islands</h2>
            <p>Be a pilot! Pick an airport and a plane, start the engine, take off, and fly between the islands. Land gently for ⭐⭐⭐.</p>
            <p style="margin-top:6px;font-size:14px">${this.flightLog.landings ? `🛬 ${this.flightLog.landings} landings · 🗺️ ${this.flightLog.visited.length}/${F_AP.length} airports` : 'New!'}</p>
            <span class="btn play" style="display:inline-block">▶ Play</span>
          </button>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="gamecard paint" data-a="paint">
            <h2>🎨 Paint Pals</h2>
            <p>Paint the grey maze back to colour! Open colour doors, hide by your colour from Smudge, and find every brush.</p>
            <p style="margin-top:6px;font-size:14px">${Object.keys(this.paintState.chapters).length ? `${Object.values(this.paintState.chapters).filter(c => c.done).length}/${PAINT_CH.length} chapters painted` : 'New!'}</p>
            <span class="btn play" style="display:inline-block">▶ Play</span>
          </button>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="gamecard storm" data-a="storm">
            <h2>☁️ How Clouds Work</h2>
            <p>Play with clouds, watch the rain cycle, and learn how thunder works from a cosy house. Make thunder beats too! 🥁</p>
            <span class="btn play" style="display:inline-block">▶ Play</span>
          </button>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="gamecard clinic" data-a="clinic">
            <h2>🐾 Pawprint Clinic</h2>
            <p>Work the evening shift at a cosy animal clinic. Help sick animals feel better — and spot the sneaky pretenders in costumes!</p>
            <p style="margin-top:6px;font-size:14px">${this.clinicState ? `Shift ${this.clinicState.shift} · 🪙 ${this.clinicState.coins.toLocaleString()} · ${this.clinicState.helped || 0} animals helped` : 'New!'}</p>
            <span class="btn play" style="display:inline-block">▶ Play</span>
          </button>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="btn yellow" data-a="avatar">👕 My Avatar</button>
          <button class="btn alt" data-a="parents">🔒 Grown-ups</button>
        </div>
        <div class="row" style="margin-top:14px">
          <div class="gamecard soon"><h2 style="font-size:20px">More worlds coming soon…</h2><p>Each new game will appear here.</p></div>
        </div>
      </div></div></div>`, {
      cheddar: () => this.showChapters(),
      garden: () => this.startGarden(),
      clinic: () => this.showClinicStart(),
      storm: () => this.startStorm(),
      paint: () => this.showPaintMenu(),
      flight: () => this.showAirports(),
      avatar: () => this.showAvatar(),
      parents: () => this.showParentGate(),
    });
  }

  unlocked(id) {
    if (id === 'ch1') return true;
    if (id === 'ch2') return !!this.progress.completed.ch1;
    if (id === 'ch3') return !!this.progress.completed.ch2;
    return false;
  }

  showChapters() {
    const cards = CHAPTERS.map(c => {
      const ok = this.unlocked(c.id), best = this.progress.completed[c.id], run = this.runs[c.id];
      const meta = !ok ? `🔒 Finish Chapter ${c.num - 1} to unlock` : best ? `⭐ Escaped in ${fmtTime(best.time)}` : 'Not escaped yet';
      const cont = run ? `<button class="btn small" data-a="cont" data-v="${c.id}">▶ Continue (${run.cheese.length}/${c.cheeseNeeded} 🧀)</button>` : '';
      return `<div class="chap ${ok ? '' : 'locked'}"><div class="num">${c.name}</div><h3>${c.title}</h3><div class="meta">${meta}<br>${c.cheeseNeeded} cheese to find</div>
        <div class="btns">${ok ? cont + `<button class="btn ${run ? 'alt' : ''} small" data-a="new" data-v="${c.id}">${run ? '↺ Start over' : '▶ Play'}</button>` : ''}</div></div>`;
    }).join('');
    const sec = this.progress.secret
      ? `<div class="chap secret"><div class="num">Secret Ending</div><h3>🐀 Defeat the Rat</h3><div class="meta">You beat the Rat boss! The golden crown is yours (see My Avatar).</div><div class="btns"><button class="btn small" data-a="new" data-v="ch1">Play Chapter 1 again</button></div></div>`
      : `<div class="chap secret"><div class="num">Secret Ending</div><h3>???</h3><div class="meta">${this.progress.completed.ch1 ? 'Go back into Chapter 1… a large door in the spawn room has opened.' : 'Escape Chapter 1 first. Then look around the spawn room…'}</div></div>`;
    this.screen(`<div class="screen dim fadein">
      <div class="back"><button class="btn alt small" data-a="back">← Back</button></div>
      <h1 class="logo" style="font-size:44px;margin-top:10px">🧀 Cheddar <em>Chase</em></h1>
      <p class="sub">Grab every cheese, unlock the doors and escape. Don't let the giant mouse catch you!</p>
      <div class="chapters">${cards}${sec}</div>
      <p class="note" style="margin-top:18px">Controls — iPad: joystick (left), jump (right), drag the right side to look, tap the yellow button to use things. Computer: WASD to move, mouse to look, Space to jump, E to use, Shift to run.</p>
    </div>`, {
      back: () => this.showHub(),
      cont: id => this.startChapter(id, true),
      new: id => this.startChapter(id, false),
    });
  }

  showAvatar() {
    const A = this.profile.avatar;
    const sw = (key, colors) => `<div class="swatches">${colors.map(c => `<button class="swatch ${A[key] === c ? 'on' : ''}" style="background:${c}" data-a="set" data-v="${key}|${c}"></button>`).join('')}</div>`;
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${A[key] === v ? 'on' : ''}" data-a="set" data-v="${key}|${v}">${l}</button>`).join('')}</div>`;
    this.screen(`<div class="screen fadein"><div class="hubwrap"><div></div><div class="panel">
      <h2>👕 My Avatar</h2>
      <div class="field"><label>Skin</label>${sw('skin', ['#f5c99b', '#e0ac69', '#c68642', '#8d5524', '#5a3a22', '#ffe0bd', '#ffdd55'])}</div>
      <div class="field"><label>Shirt</label>${sw('shirt', ['#2b2f3a', '#e8423a', '#3a7de8', '#38c75a', '#f2c230', '#9a4be8', '#ff8fc8', '#ffffff'])}</div>
      <div class="field"><label>Pants</label>${sw('pants', ['#1c1f26', '#2a4a8a', '#3a6a2a', '#6a4a2a', '#888888', '#d0d0d0'])}</div>
      <div class="field"><label>Hair</label>${seg('hair', [['swoop', 'Swoop'], ['spiky', 'Spiky'], ['bun', 'Bun'], ['cap', 'Cap'], ['none', 'None']])}</div>
      <div class="field"><label>Hair colour</label>${sw('hairColor', ['#7a4a22', '#1a1a1a', '#e8c070', '#c0502a', '#ffffff', '#3a7de8'])}</div>
      ${this.progress.secret ? `<div class="field"><label>Secret reward</label>${seg('crown', [[true, '👑 Golden crown'], [false, 'No crown']])}</div>` : '<p class="note">🔒 A secret reward is hidden somewhere in Cheddar Chase…</p>'}
      <button class="btn" data-a="done">Done</button>
    </div></div></div>`, {
      set: v => { const [k, val] = v.split('|'); A[k] = val === 'true' ? true : val === 'false' ? false : val; this.saveProfile(); this.refreshHubAvatar(); this.showAvatar(); },
      done: () => this.showHub(),
    });
  }

  showParentGate() {
    const el = this.screen(`<div class="screen dim fadein"><div class="panel" style="margin-top:10vh;text-align:center">
      <h2>🔒 Grown-ups only</h2><p>Press and hold the button for 3 seconds.</p>
      <button class="btn hold" id="holdBtn"><span class="fill"></span><span style="position:relative">Hold to open</span></button>
      <p class="note" style="margin-top:14px">This is a simple lock so little hands don't change settings by accident. It is not a password.</p>
      <button class="btn alt small" data-a="back">← Back</button></div></div>`, { back: () => this.showHub() });
    const b = el.querySelector('#holdBtn'), fill = b.querySelector('.fill');
    let t0 = 0, raf = 0;
    const tick = () => { const p = (performance.now() - t0) / 3000; fill.style.width = Math.min(100, p * 100) + '%'; if (p >= 1) { cancel(); this.showParents(); } else raf = requestAnimationFrame(tick); };
    const start = e => { e.preventDefault(); t0 = performance.now(); raf = requestAnimationFrame(tick); };
    const cancel = () => { cancelAnimationFrame(raf); fill.style.width = '0'; };
    b.addEventListener('touchstart', start, { passive: false }); b.addEventListener('mousedown', start);
    for (const ev of ['touchend', 'touchcancel', 'mouseup', 'mouseleave']) b.addEventListener(ev, cancel);
  }

  showParents() {
    const S = this.profile.settings;
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(S[key]) === String(v) ? 'on' : ''}" data-a="set" data-v="${key}|${v}">${l}</button>`).join('')}</div>`;
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>⚙️ Grown-ups</h2>
      <div class="field"><label>Mouse speed</label>${seg('difficulty', [['easy', '🐢 Easy (slow mouse)'], ['normal', '🙂 Normal'], ['hard', '😈 Hard']])}</div>
      <div class="field"><label>Scare level when caught</label>${seg('scare', [['gentle', '😊 Gentle (default)'], ['spooky', '👀 Close-up of the mouse']])}</div>
      <div class="field"><label>Play time reminder</label>${seg('playLimit', [[0, 'Off'], [20, '20 min'], [40, '40 min'], [60, '60 min']])}</div>
      <div class="field"><label>Volume</label><input type="range" min="0" max="1" step="0.05" value="${S.volume}" id="vol"></div>
      <div class="field"><label>Camera sensitivity</label><input type="range" min="0.4" max="2" step="0.1" value="${S.sensitivity}" id="sens"></div>
      <p class="note">Everything stays on this device: saves are kept in the browser (IndexedDB). There are no accounts, no chat, no ads and no online players. Clearing website data in Safari will erase saves.</p>
      <div class="row"><button class="btn" data-a="back">Done</button><button class="btn warn small" data-a="reset">Erase all progress</button></div>
    </div></div>`, {
      set: v => { const [k, val] = v.split('|'); S[k] = isNaN(+val) ? val : +val; this.saveProfile(); this.limitShown = false; this.showParents(); },
      back: () => this.showHub(),
      reset: (v, b) => this.twoTap(b, 'Tap again to erase everything', () => {
        this.progress = structuredClone(DEFAULT_PROGRESS); this.saveProgress();
        for (const c of CHAPTERS) { this.runs[c.id] = null; remove('run:' + c.id); }
        this.gardenState = null; remove('garden');
        this.clinicState = null; remove('clinic');
        this.paintState = { unlocked: 1, stars: {}, chapters: {} }; remove('paint');
        this.flightLog = { flights: 0, landings: 0, butter: 0, visited: [] }; remove('flight');
        this.profile.avatar.crown = false; this.saveProfile(); this.refreshHubAvatar(); this.showParents();
      }),
    });
    $('#vol').addEventListener('input', e => { S.volume = +e.target.value; this.applySettings(); this.saveProfile(); });
    $('#sens').addEventListener('input', e => { S.sensitivity = +e.target.value; this.applySettings(); this.saveProfile(); });
  }

  // ------------------------------------------------------------------ game flow
  startChapter(id, resume) {
    const lvl = getChapter(id);
    const st = resume && this.runs[id] ? unpackState(this.runs[id]) : newState();
    if (!resume) { this.runs[id] = null; remove('run:' + id); }
    this.clearScreens();
    if (this.game) this.game.dispose();
    this.input.reset(); this.input.enabled = true;
    this.game = new Game(this, lvl, st);
    this.ui.hud.classList.remove('hidden');
    this.sound.unlock(); this.sound.ambience(true);
    this.game.toast(`${lvl.name}: ${lvl.title}`, 3);
    if (!resume) { const gm = this.game; setTimeout(() => this.game === gm && gm.toast(`Find all ${lvl.cheeseNeeded} cheese and escape!`, 3), 3100); }
  }

  togglePause() {
    const g = this.game; if (!g) return;
    g.paused = !g.paused;
    if (g.paused) {
      if (document.exitPointerLock) document.exitPointerLock();
      if (g.kind === 'garden') this.showGardenPause(); else if (g.kind === 'clinic') this.showClinicPause(); else if (g.kind === 'paint') this.showPaintPause(); else if (g.kind === 'flight') this.showFlightPause(); else this.showPause();
    } else { this.gardenPauseOpen = false; this.clearScreens(); this.input.reset(); }
  }

  showPause() {
    const g = this.game, lvl = g.lvl, st = g.state;
    const objs = lvl.objectives.map(([t, f], i) => { const d = f(st); return `<li class="${d ? 'done' : ''}"><b>${d ? '✓' : i + 1}</b>${esc(t)}</li>`; }).join('');
    const secretList = lvl.secretObjectives && this.progress.completed[lvl.id]
      ? `<div class="field"><label>🔒 Secret ending</label><ul class="obj">${lvl.secretObjectives.map(([t, f], i) => { const d = f(st); return `<li class="${d ? 'done' : ''}"><b>${d ? '✓' : i + 1}</b>${esc(t)}</li>`; }).join('')}</ul></div>` : '';
    const code = lvl.code ? `<div class="field"><label>Code numbers found</label><div class="codeview">${lvl.code.split('').map((c, i) => st.cluesSeen.has(i) ? c : '_').join(' ')}</div></div>` : '';
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>⏸ Paused — ${lvl.name}: ${lvl.title}</h2>
      <p>🧀 ${st.cheese.size}/${lvl.cheeseNeeded} · ⏱ ${fmtTime(g.time)}</p>
      <div class="field"><label>Goals</label><ul class="obj">${objs}</ul></div>
      ${code}
      ${secretList}
      <div class="row">
        <button class="btn" data-a="resume">▶ Resume</button>
        <button class="btn yellow small" data-a="unstuck">🚩 I'm stuck (back to checkpoint)</button>
        <button class="btn alt small" data-a="restart">↺ Restart chapter</button>
        <button class="btn alt small" data-a="quit">🏠 Save & quit</button>
      </div>
    </div></div>`, {
      resume: () => this.togglePause(),
      unstuck: () => { g.respawn(); this.togglePause(); },
      restart: (v, b) => this.twoTap(b, 'Tap again to restart', () => this.startChapter(lvl.id, false)),
      quit: () => this.quitGame(),
    });
  }

  // ------------------------------------------------------------------ Pawprint Clinic
  clinic() { if (!this.clinicState) this.clinicState = newClinicState(); return this.clinicState; }
  showClinicStart() {
    if (this.game) { this.game.dispose(); this.game = null; }
    const st = this.clinic(), n = st.shift, cfg = shiftConfig(n);
    const news = {
      1: ['Check in sick animals at the front desk', 'Spot pretenders: zippers 🤐, sneakers 👟 or ears that don\'t match', 'Scan 🔬, then bring the right item from the shelves'],
      2: ['NEW: 📷 Photo camera — some pretenders only show up in photos!', 'NEW: 🦴 X-ray room memory game', 'Watch out for spilled water 💧'],
      3: ['NEW: 📺 Security camera — another way to spot pretenders', 'NEW: 💓 Heart room — tap the hearts, skip the clouds'],
      4: ['NEW: 🛠️ Fix-it room', 'NEW: 🚑 Ambulance patients — help them fast for double coins!'],
    }[n] || [`${cfg.patients} patients tonight`, 'Every shift brings a few more patients'];
    const stars = Object.values(st.stars).reduce((a, b) => a + b, 0);
    this.screen(`<div class="screen dim fadein"><div class="panel endcard clinicstart">
      <div class="big">🐾</div><h2>Pawprint Clinic — Shift ${n}</h2>
      <p>${cfg.patients} patients are on their way. 🪙 ${st.coins.toLocaleString()} · ⭐ ${stars}</p>
      <ul class="obj">${news.map((t, i) => `<li><b>${i + 1}</b>${t}</li>`).join('')}</ul>
      <p class="note">Getting sleepy 🥱? Drink cocoa ☕ in the Cocoa Corner.</p>
      <div class="row"><button class="btn" data-a="go">▶ Start shift</button><button class="btn yellow" data-a="shop">🛍️ Clinic shop</button>${n > 1 ? '<button class="btn alt small" data-a="how">❓ How to play</button>' : ''}<button class="btn alt small" data-a="home">🏠 Home</button></div>
    </div></div>`, { go: () => this.startClinic(), shop: () => this.showClinicShop(), how: () => this.showClinicHelp(), home: () => this.showHub() });
  }
  // ------------------------------------------------------------------ Sky Islands
  saveFlight(lb) { this.flightLog = lb; save('flight', JSON.parse(JSON.stringify(lb))); }
  showAirports() {
    if (this.game) { this.game.dispose(); this.game = null; }
    const icon = { large: '🛫', medium: '🛬', small: '🛩️', water: '🌊', heli: '🚁' };
    const sizeName = { large: 'Big airport — every plane', medium: 'Medium airport', small: 'Small airstrip', water: 'Seaplane base (water)', heli: 'Heliport on the volcano' };
    const lb = this.flightLog;
    const cards = F_AP.map(ap => `<button class="apcard" data-a="ap" data-v="${ap.id}"><span class="em">${icon[ap.size]}</span><b>${ap.name}</b><small>${ap.id} · ${sizeName[ap.size]}${ap.len ? ` · ${ap.len} m runway` : ''}</small>${lb.visited.includes(ap.id) ? '<i>✅ visited</i>' : ''}</button>`).join('');
    this.screen(`<div class="screen dim fadein"><div class="panel flightpanel">
      <h2>✈️ Sky Islands — choose an airport</h2>
      <p>🛬 ${lb.landings} landings · ⭐ ${lb.butter} butter landings · 🗺️ ${lb.visited.length}/${F_AP.length} airports visited</p>
      <div class="apgrid">${cards}</div>
      <div class="row"><button class="btn alt small" data-a="how">❓ How to fly</button><button class="btn alt small" data-a="home">🏠 Home</button></div>
    </div></div>`, { ap: v => this.showHangar(v), how: () => this.showFlightHelp(), home: () => this.showHub() });
  }
  showHangar(apId, cat, acId, livId) {
    const ap = F_AP.find(a => a.id === apId);
    const usable = F_AC.filter(a => fFits(a, ap));
    const cats = F_CAT.filter(c => usable.some(a => a.cat === c));
    cat = cat && cats.includes(cat) ? cat : cats[0];
    const list = usable.filter(a => a.cat === cat);
    acId = acId && list.some(a => a.id === acId) ? acId : list[0].id;
    livId = livId || 'sky';
    const ac = F_AC.find(a => a.id === acId);
    const blocked = F_AC.filter(a => !fFits(a, ap)).map(a => a.name);
    this.screen(`<div class="screen dim fadein"><div class="panel flightpanel">
      <h2>🛠️ Hangar — ${ap.short}</h2>
      <div class="cattabs">${cats.map(c => `<button class="ctab ${c === cat ? 'on' : ''}" data-a="cat" data-v="${c}">${c}</button>`).join('')}</div>
      <div class="acrow">${list.map(a => `<button class="accard ${a.id === acId ? 'on' : ''}" data-a="ac" data-v="${a.id}"><span class="em">${a.emoji}</span><b>${a.name}</b><small>${a.desc}</small><i>${a.kind === 'heli' ? 'Helicopter' : `${a.seats} seats · needs ${a.minRunway || 0} m`}</i></button>`).join('')}</div>
      <div class="field"><label>Livery</label><div class="livrow">${F_LIV.map(l => `<button class="liv ${l.id === livId ? 'on' : ''}" data-a="liv" data-v="${l.id}" style="background:linear-gradient(135deg, ${l.body} 0 45%, ${l.stripe} 45% 70%, ${l.tail} 70%)"><small>${l.name}</small></button>`).join('')}</div></div>
      ${blocked.length ? `<p class="note">Too big for this airport: ${blocked.join(', ')}. Try Coral Bay International for every plane.</p>` : ''}
      <div class="row"><button class="btn" data-a="go">✈️ Spawn ${ac.name}</button><button class="btn alt small" data-a="back">◀ Airports</button></div>
    </div></div>`, {
      cat: v => this.showHangar(apId, v, null, livId), ac: v => this.showHangar(apId, cat, v, livId), liv: v => this.showHangar(apId, cat, acId, v),
      go: () => this.startFlight({ airport: apId, aircraft: acId, livery: livId }), back: () => this.showAirports(),
    });
  }
  showFlightHelp(back) {
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>❓ How to fly</h2>
      <ul class="obj">
        <li><b>1</b>Tap 🔑 <b>Engine</b>, then slide the <b>Throttle</b> (right side) up.</li>
        <li><b>2</b>Steer on the ground with the stick (left). When the screen says so, pull the stick up to take off.</li>
        <li><b>3</b>In the air: stick left/right to turn, up/down to climb or dive. Tap ⚙️ <b>Gear</b> to put the wheels up.</li>
        <li><b>4</b>🅰️ <b>Alt hold</b> keeps your height. 🎥 changes the camera. Drag the screen to look around.</li>
        <li><b>5</b>To land: line up with a runway, gear down ⚙️, flaps 2 🪶, slow down, and come down gently. Then hold 🛑 <b>Brake</b>.</li>
        <li><b>6</b>Too steep, too fast, wheels up, or a plane in the water = a puff of smoke and you start again. Seaplanes can land on water!</li>
        <li><b>7</b>Helicopter: throttle is up/down (50% hovers), stick moves you around, rudder buttons turn.</li>
      </ul>
      <button class="btn" data-a="back">◀ Back</button></div></div>`, { back: () => back ? back() : this.showAirports() });
  }
  startFlight(opts) {
    this.clearScreens();
    if (this.game) this.game.dispose();
    this.input.reset(); this.input.enabled = true;
    this.lastFlight = opts;
    this.game = new FlightGame(this, { ...opts, logbook: this.flightLog });
    this.ui.hud.classList.remove('hidden');
    this.sound.unlock(); this.sound.ambience(false);
  }
  showFlightPause() {
    const g = this.game, inv = !!this.profile.settings.flightInvert;
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>⏸ ${g.ac.emoji} ${g.ac.name}</h2>
      <p>🛬 ${g.logbook.landings} landings · ⭐ ${g.logbook.butter} butter · ✈️ ${g.logbook.flights} flights between airports</p>
      <div class="field"><label>Stick</label><div class="seg">
        <button class="${inv ? '' : 'on'}" data-a="inv" data-v="0">Push up = climb</button><button class="${inv ? 'on' : ''}" data-a="inv" data-v="1">Push up = dive (like real planes)</button></div></div>
      <div class="row"><button class="btn" data-a="resume">▶ Resume</button><button class="btn alt small" data-a="reset">↺ Back to ${g.ap.short}</button><button class="btn alt small" data-a="hangar">🛠️ Change plane</button><button class="btn alt small" data-a="airports">🗺️ Airports</button><button class="btn alt small" data-a="how">❓ How to fly</button></div>
    </div></div>`, {
      resume: () => this.togglePause(), inv: v => { this.profile.settings.flightInvert = v === '1'; this.saveProfile(); this.showFlightPause(); },
      reset: () => { g.reset(); this.togglePause(); }, hangar: () => this.showHangar(g.ap.id, g.ac.cat, g.ac.id, g.liv.id), airports: () => this.showAirports(),
      how: () => this.showFlightHelp(() => this.showFlightPause()),
    });
  }

  // ------------------------------------------------------------------ Paint Pals
  savePaint() { save('paint', JSON.parse(JSON.stringify(this.paintState))); }
  showPaintMenu() {
    if (this.game) { this.game.dispose(); this.game = null; }
    const st = this.paintState;
    const cards = PAINT_CH.map((c, i) => {
      const done = st.chapters[c.id]?.done, open = i === 0 || st.chapters[PAINT_CH[i - 1].id]?.done, stars = st.chapters[c.id]?.stars || 0;
      return `<button class="chcard paintch ${open ? '' : 'locked'} t-${c.theme}" data-a="${open ? 'ch' : 'locked'}" data-v="${c.id}">
        <div class="em">${open ? c.emoji : '🔒'}</div><b>Chapter ${c.id}</b><span>${c.name}</span>
        <small>${done ? '⭐'.repeat(stars) + ' painted!' : open ? `🖌️ ${c.brushes} brushes` : 'Finish the chapter before'}</small></button>`;
    }).join('');
    this.screen(`<div class="screen dim fadein"><div class="panel paintpanel">
      <h2>🎨 Paint Pals</h2>
      <p>The world has lost its colours. Grab paint, open colour doors, hide from Smudge — and paint it bright again!</p>
      <div class="chrow">${cards}</div>
      <div class="row"><button class="btn yellow" data-a="bonus">🎲 Bonus mazes</button><button class="btn alt small" data-a="how">❓ How to play</button><button class="btn alt small" data-a="home">🏠 Home</button></div>
    </div></div>`, { ch: v => this.showPaintIntro(+v), locked: () => { this.sound.locked(); }, bonus: () => this.showPaintLevels(), how: () => this.showPaintHelp(), home: () => this.showHub() });
  }
  showPaintIntro(id) {
    const c = PAINT_CH.find(x => x.id === id);
    const tools = [...new Set(c.gates.filter(g => g.tool).map(g => g.tool))];
    const TOOLNAMES = { key: '🔑 golden key → locked door', sponge: '🧽 sponge → grey goo wall', hammer: '🔨 toy hammer → cardboard boxes', scissors: '✂️ scissors → ribbon gate' };
    this.screen(`<div class="screen dim fadein"><div class="panel endcard">
      <div class="big">${c.emoji}</div><h2>Chapter ${c.id}: ${c.name}</h2>
      <p>${c.story}</p>
      <ul class="obj">
        <li><b>🪣</b>${c.gates.filter(g => g.color !== undefined).length} colours to find</li>
        ${tools.map(t => `<li><b>🧰</b>${TOOLNAMES[t]}</li>`).join('')}
        <li><b>🖌️</b>${c.brushes} brushes, then the rainbow exit 🌈</li>
        <li><b>🟢</b>The green circle at the start is a safe spot — Smudge never comes in</li>
      </ul>
      <div class="row"><button class="btn" data-a="go">▶ Start</button><button class="btn alt small" data-a="back">◀ Back</button></div>
    </div></div>`, { go: () => this.startPaint({ chapter: id }), back: () => this.showPaintMenu() });
  }
  showPaintLevels() {
    if (this.game) { this.game.dispose(); this.game = null; }
    const st = this.paintState;
    const cells = Array.from({ length: PAINT_MAX }, (_, i) => i + 1).map(n => {
      const open = n <= st.unlocked, stars = st.stars[n] || 0;
      return `<button class="plv ${open ? '' : 'locked'} ${n === st.unlocked ? 'next' : ''}" data-a="${open ? 'lv' : 'locked'}" data-v="${n}"><b>${open ? n : '🔒'}</b><small>${open ? '⭐'.repeat(stars) || '·' : ''}</small></button>`;
    }).join('');
    this.screen(`<div class="screen dim fadein"><div class="panel paintpanel">
      <h2>🎲 Bonus mazes</h2>
      <p>Extra paint mazes! Each one has more colours, more brushes and a bigger maze.</p>
      <div class="plgrid">${cells}</div>
      <div class="row"><button class="btn" data-a="lv" data-v="${st.unlocked}">▶ Play maze ${st.unlocked}</button><button class="btn alt small" data-a="back">◀ Chapters</button></div>
    </div></div>`, { lv: v => this.startPaint({ level: +v }), locked: () => this.sound.locked(), back: () => this.showPaintMenu() });
  }
  showPaintHelp() {
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>❓ How to play Paint Pals</h2>
      <ul class="obj">
        <li><b>1</b>The maze has lost its colours. Find a paint bucket 🪣 and tap the button to pick it up.</li>
        <li><b>2</b>Walk up to a door of the same colour and it opens. Behind it is the next colour!</li>
        <li><b>3</b>Picking up a colour brings back all the walls of that colour.</li>
        <li><b>4</b>Smudge 🩶 is a grey blob who likes things grey. Stand still next to a wall that matches your paint and you blend in — Smudge can't see you!</li>
        <li><b>5</b>If Smudge reaches you, splat — you go back to your last paint bucket. No problem!</li>
        <li><b>6</b>Some ways are blocked by things you need a tool for: a 🔑 key for locked doors, a 🧽 sponge for grey goo, a 🔨 toy hammer for boxes, ✂️ scissors for ribbons.</li>
        <li><b>7</b>The green circle at the start is a safe spot. Smudge never goes there.</li>
        <li><b>8</b>Find every brush 🖌️, then walk through the rainbow exit 🌈. You keep your brushes even if you get splatted.</li>
      </ul>
      <button class="btn" data-a="back">◀ Back</button></div></div>`, { back: () => this.showPaintMenu() });
  }
  startPaint(opts) {
    this.clearScreens();
    if (this.game) this.game.dispose();
    this.input.reset(); this.input.enabled = true;
    this.game = new PaintGame(this, opts);
    this.ui.hud.classList.remove('hidden');
    this.sound.unlock(); this.sound.ambience(false);
  }
  showPaintPause() {
    const g = this.game;
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>⏸ ${g.chapter ? `${g.chapter.emoji} ${g.chapter.name}` : `Bonus maze ${g.n}`}</h2>
      <p>🖌️ ${g.got.size}/${g.brushes.length} brushes · 🩶 ${g.splats} splats</p>
      <div class="field"><label>Quick help</label><ul class="obj">
        <li><b>1</b>Pick up paint 🪣, then walk into the door of the same colour.</li>
        <li><b>2</b>Hide from Smudge by standing still next to a wall of your colour.</li>
        <li><b>3</b>Find every brush, then go to the rainbow exit 🌈.</li>
      </ul></div>
      <div class="row"><button class="btn" data-a="resume">▶ Resume</button><button class="btn alt small" data-a="restart">↺ Restart</button><button class="btn alt small" data-a="levels">🎨 Paint Pals menu</button></div>
    </div></div>`, { resume: () => this.togglePause(), restart: (v, b) => this.twoTap(b, 'Tap again to restart', () => this.startPaint(g.opts)), levels: () => this.showPaintMenu() });
  }
  paintWin(g, r) {
    if (document.exitPointerLock) document.exitPointerLock();
    const st = this.paintState;
    if (g.chapter) {
      const id = g.chapter.id, prev = st.chapters[id] || {};
      st.chapters[id] = { done: true, stars: Math.max(prev.stars || 0, r.stars) };
      this.savePaint();
      const nextCh = PAINT_CH.find(c => c.id === id + 1);
      this.screen(`<div class="screen dim fadein"><div class="panel endcard">
        <div class="big">🌈</div><h2>${g.chapter.name} is bright again!</h2>
        <div class="stars">${[1, 2, 3].map(i => `<span class="${i <= r.stars ? 'on' : ''}">⭐</span>`).join('')}</div>
        <p>🖌️ All ${g.brushes.length} brushes · ⏱ ${Math.floor(r.time / 60)}:${String(r.time % 60).padStart(2, '0')} · 🩶 ${r.splats} splats</p>
        ${nextCh ? `<p>🔓 Chapter ${nextCh.id}: ${nextCh.name} is open!</p>` : '<p>🎉 You painted every chapter! Try the 🎲 bonus mazes.</p>'}
        ${r.stars < 3 ? '<p class="note">Tip: finish without getting splatted for 3 stars ⭐⭐⭐ — hide next to walls of your colour!</p>' : ''}
        <div class="row">${nextCh ? `<button class="btn" data-a="next">▶ Chapter ${nextCh.id}</button>` : ''}<button class="btn alt small" data-a="menu">🎨 Paint Pals menu</button></div>
      </div></div>`, { next: () => this.showPaintIntro(nextCh.id), menu: () => this.showPaintMenu() });
      return;
    }
    st.stars[g.n] = Math.max(st.stars[g.n] || 0, r.stars);
    if (g.n >= st.unlocked && g.n < PAINT_MAX) st.unlocked = g.n + 1;
    this.savePaint();
    const next = Math.min(g.n + 1, PAINT_MAX);
    this.screen(`<div class="screen dim fadein"><div class="panel endcard">
      <div class="big">🌈</div><h2>Bonus maze ${g.n} painted!</h2>
      <div class="stars">${[1, 2, 3].map(i => `<span class="${i <= r.stars ? 'on' : ''}">⭐</span>`).join('')}</div>
      <p>🖌️ All ${g.brushes.length} brushes · ⏱ ${Math.floor(r.time / 60)}:${String(r.time % 60).padStart(2, '0')} · 🩶 ${r.splats} splats</p>
      ${r.stars < 3 ? '<p class="note">Tip: finish without getting splatted for 3 stars ⭐⭐⭐ — hide next to walls of your colour!</p>' : ''}
      <div class="row">${g.n < PAINT_MAX ? `<button class="btn" data-a="next">▶ Maze ${next}</button>` : ''}<button class="btn alt small" data-a="again">↺ Again</button><button class="btn alt small" data-a="levels">🎲 Mazes</button></div>
    </div></div>`, { next: () => this.startPaint({ level: next }), again: () => this.startPaint({ level: g.n }), levels: () => this.showPaintLevels() });
  }
  startStorm() {
    this.clearScreens();
    if (this.game) this.game.dispose();
    this.input.reset(); this.input.enabled = false;
    this.sound.unlock(); this.sound.ambience(false);
    this.ui.hud.classList.add('hidden');
    this.game = new StormGame(this);
  }
  showClinicHelp() {
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>❓ How to play Pawprint Clinic</h2>
      <ul class="obj">
        <li><b>1</b>Stand behind the front desk. When an animal is at the window, look closely, take a 📷 photo or check the 📺 camera.</li>
        <li><b>2</b>Real animal? Tap ✅ Check in. Sneaky pretender (a raccoon, fox or goose in a costume)? Tap 🚪 Not today!</li>
        <li><b>3</b>Go to the patient's room and tap 🔬 Scan. Stay next to the bed until it finishes.</li>
        <li><b>4</b>The bubble shows what's wrong. Get the right item from the Supplies shelves — the chart shows what helps.</li>
        <li><b>5</b>Special rooms have games: copy the lights in the X-ray, tap hearts in the Heart Room, use tools in order in the Fix-it Room.</li>
        <li><b>6</b>If a pretender sneaks in, chase it and tap 🙌 to shoo it home. Mop puddles 🧽 and look for a lost kitten 🐱 for bonus coins!</li>
      </ul>
      <button class="btn" data-a="back">◀ Back</button></div></div>`, { back: () => this.showClinicStart() });
  }
  startClinic() {
    this.clearScreens();
    if (this.game) this.game.dispose();
    this.input.reset(); this.input.enabled = true;
    this.game = new ClinicGame(this, this.clinic());
    this.ui.hud.classList.remove('hidden');
    this.sound.unlock(); this.sound.ambience(false);
  }
  showClinicPause() {
    const g = this.game, t = g.tally;
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>⏸ Pawprint Clinic — Shift ${g.shift}</h2>
      <p>✅ ${t.helped} helped · 🕵️ ${t.spotted} pretenders spotted · 🐾 ${g.patientsLeft()} patients left</p>
      <div class="field"><label>Quick help</label><ul class="obj">
        <li><b>1</b>Front desk: look closely, then ✅ Check in or 🚪 Not today!</li>
        <li><b>2</b>In the room: 🔬 Scan, then bring the item from the Supplies shelves (see the chart).</li>
        <li><b>3</b>Sleepy? ☕ Cocoa Corner, left of the desk.</li>
      </ul></div>
      <p class="note">Leaving now starts this shift over next time. Your coins and upgrades are saved.</p>
      <div class="row"><button class="btn" data-a="resume">▶ Resume</button><button class="btn alt small" data-a="quit">🏠 Quit shift</button></div>
    </div></div>`, { resume: () => this.togglePause(), quit: (v, b) => this.twoTap(b, 'Tap again to quit', () => this.quitGame()) });
  }
  showClinicEnd(g, t) {
    if (document.exitPointerLock) document.exitPointerLock();
    const st = this.clinicState;
    this.screen(`<div class="screen dim fadein"><div class="panel endcard">
      <div class="big">${t.why === 'sleepy' ? '😴' : '🎉'}</div>
      <h2>${t.why === 'sleepy' ? 'You got too sleepy!' : `Shift ${g.shift} complete!`}</h2>
      <div class="stars">${[1, 2, 3].map(i => `<span class="${i <= t.stars ? 'on' : ''}">⭐</span>`).join('')}</div>
      <ul class="obj tally">
        <li><b>✅</b>${t.helped} animals feel better</li>
        <li><b>🕵️</b>${t.spotted} pretenders spotted at the desk</li>
        ${t.caught ? `<li><b>🙌</b>${t.caught} sneaky pretenders shooed out</li>` : ''}
        ${t.oops ? `<li><b>💛</b>${t.oops} little mix-ups</li>` : ''}
        ${t.missed ? `<li><b>😴</b>${t.missed} got tired of waiting</li>` : ''}
        <li><b>🪙</b>+${t.coins} coins (shift bonus ${t.shiftBonus})</li>
      </ul>
      ${t.why === 'sleepy' ? '<p class="note">Tip: drink cocoa ☕ when the sleepy meter gets low. Try this shift again!</p>' : ''}
      <div class="row"><button class="btn" data-a="next">${t.why === 'sleepy' ? '↺ Try again' : `▶ Shift ${st.shift}`}</button><button class="btn yellow" data-a="shop">🛍️ Shop</button><button class="btn alt small" data-a="home">🏠 Home</button></div>
    </div></div>`, { next: () => this.startClinic(), shop: () => this.showClinicShop(), home: () => this.quitGame() });
  }
  showClinicShop() {
    if (this.game) { this.game.dispose(); this.game = null; }
    const st = this.clinic();
    const ups = CUP.map(u => { const lvl = st.upgrades[u.id] || 0, price = u.price[lvl];
      return `<div class="shopitem"><span class="em">${u.icon}</span><div><b>${u.name}</b> ${'●'.repeat(lvl)}${'○'.repeat(u.price.length - lvl)}<small>${u.desc}</small></div>${price === undefined ? '<span class="tag">MAX</span>' : `<button class="btn small ${st.coins >= price ? '' : 'locked'}" data-a="up" data-v="${u.id}">🪙 ${price}</button>`}</div>`; }).join('');
    const unis = UNIFORMS.map(u => { const own = st.owned.includes(u.id), on = st.uniform === u.id;
      return `<div class="shopitem"><span class="swatch" style="background:linear-gradient(${u.shirt} 60%, ${u.pants} 60%)"></span><div><b>${u.name}</b></div>${on ? '<span class="tag">WEARING</span>' : own ? `<button class="btn small alt" data-a="wear" data-v="${u.id}">Wear</button>` : `<button class="btn small ${st.coins >= u.price ? '' : 'locked'}" data-a="buyu" data-v="${u.id}">🪙 ${u.price}</button>`}</div>`; }).join('');
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>🛍️ Clinic shop</h2><p>🪙 ${st.coins.toLocaleString()} coins</p>
      <div class="field"><label>Upgrades</label>${ups}</div>
      <div class="field"><label>Uniforms</label>${unis}</div>
      <button class="btn" data-a="back">◀ Back</button></div></div>`, {
      up: id => { const u = CUP.find(x => x.id === id), lvl = st.upgrades[id] || 0, price = u.price[lvl]; if (price === undefined || st.coins < price) { this.sound.locked(); return; } st.coins -= price; st.upgrades[id] = lvl + 1; this.saveClinic(st); this.sound.good(); this.showClinicShop(); },
      buyu: id => { const u = UNIFORMS.find(x => x.id === id); if (st.coins < u.price) { this.sound.locked(); return; } st.coins -= u.price; st.owned.push(id); st.uniform = id; this.saveClinic(st); this.sound.good(); this.showClinicShop(); },
      wear: id => { st.uniform = id; this.saveClinic(st); this.showClinicShop(); },
      back: () => this.showClinicStart(),
    });
  }

  // ------------------------------------------------------------------ Garden Grove
  startGarden() {
    this.clearScreens();
    if (this.game) this.game.dispose();
    this.input.reset(); this.input.enabled = true;
    if (!this.gardenState) this.gardenState = newGardenState();
    this.game = new GardenGame(this, this.gardenState);
    this.ui.hud.classList.remove('hidden');
    this.sound.unlock(); this.sound.ambience(false);
  }

  showGardenPause() {
    const g = this.game, st = g.state, net = this.net;
    this.gardenPauseOpen = true;
    const nm = esc(this.profile.name && this.profile.name !== 'Player' ? this.profile.name : '');
    const players = net.roster.map(r => `<li><b>${r.slot + 1}</b>${esc(r.name)}${r.id === net.myId ? ' (you)' : ''}${r.slot === 0 ? ' 🏠 host' : ''}</li>`).join('');
    const mp = `<div class="field"><label>👨‍👩‍👧 Play together (family only)</label>
      ${net.online ? `<div class="mp-code">Room code: <b>${net.code}</b></div><p class="note">${net.role === 'host' ? 'Tell your family this number. They open Garden Grove → ⏸ → Join and type it in.' : 'You are in the room. Your gardens are side by side!'}</p><ul class="obj">${players}</ul><button class="btn warn small" data-a="leave">Leave room</button>`
      : net.status === 'starting' || net.status === 'joining' ? `<p>Connecting… ⏳</p>${net.status === 'joining' && this.netDetail ? `<p class="note">${esc(this.netDetail)}</p>` : ''}<button class="btn alt small" data-a="leave">Cancel</button>`
      : `${net.status === 'error' ? `<p class="mp-err">⚠️ ${esc(this.lastNetError || 'Could not connect.')}</p>` : ''}
        <div class="row"><input id="mpname" class="mp-in" maxlength="14" placeholder="Your name" value="${nm}"></div>
        <div class="row" style="margin-top:8px"><button class="btn" data-a="host">🏠 Host a room</button>
        <input id="mpcode" class="mp-in code" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="Code"><button class="btn yellow" data-a="join">Join</button></div>
        <p class="note">Only people with your code can join. No chat — just waves and emotes. Up to 4 gardens side by side.</p>`}
    </div>`;
    const pets = st.pets.length ? `<div class="field"><label>Your pets</label><div class="seg">${st.pets.map(id => { const p = PETS.find(q => q.id === id); return `<button class="${st.pet === id ? 'on' : ''}" data-a="pet" data-v="${id}">${p.name}</button>`; }).join('')}</div><p class="note">${PETS.find(q => q.id === st.pet)?.desc || ''}</p></div>` : '';
    this.screen(`<div class="screen dim fadein"><div class="panel">
      <h2>⏸ Garden Grove</h2>
      <p>🪙 ${st.coins.toLocaleString()} · 🌱 ${st.plants.length} plants · 🧺 ${st.inventory.length} in your basket · ⭐ ${st.stats.harvested} harvested</p>
      ${mp}
      ${pets}
      <div class="field"><label>How to play</label><ul class="obj">
        <li><b>1</b>Buy seeds at the 🌱 SEEDS stall (new stock every 5 minutes)</li>
        <li><b>2</b>Pick a seed in the bar at the bottom, stand on your garden beds and tap the yellow button to plant</li>
        <li><b>3</b>When a plant is grown, walk up to it and harvest. Bushes and trees keep making more fruit!</li>
        <li><b>4</b>Sell your basket at the 💰 SELL stall. Gold ×20, Rainbow ×50, Wet ×2, Frozen ×10, Shocked ×100!</li>
        <li><b>5</b>Your garden keeps growing even when the game is closed 🌙</li>
        <li><b>6</b>Easy coins: open your 🎁 daily gift by the gate, grab ✨ shiny coins, catch 🦋 golden butterflies and finish ⭐ quests</li>
      </ul></div>
      <div class="row"><button class="btn" data-a="resume">▶ Resume</button><button class="btn alt small" data-a="quit">🏠 Save & quit</button></div>
    </div></div>`, {
      resume: () => { this.gardenPauseOpen = false; this.togglePause(); },
      quit: () => { this.gardenPauseOpen = false; this.net.leave(); this.quitGame(); },
      pet: id => { g.equipPet(id); this.showGardenPause(); },
      host: () => { this.saveName(); this.net.host(this.netMe()); this.showGardenPause(); },
      join: () => {
        const code = (document.getElementById('mpcode')?.value || '').trim();
        if (!/^\d{4}$/.test(code)) { g.toast('Type the 4-digit room code'); return; }
        this.saveName(); this.net.join(code, this.netMe()); this.showGardenPause();
      },
      leave: () => { this.net.leave(); this.showGardenPause(); },
    });
  }
  saveName() { const v = document.getElementById('mpname')?.value; if (v !== undefined) { this.profile.name = cleanName(v); this.saveProfile(); } }
  netMe() { return { name: cleanName(this.profile.name), avatar: this.profile.avatar }; }

  openGardenPanel(g, which) {
    g.paused = true; g.shopOpen = which; this.gardenPauseOpen = false;
    if (document.exitPointerLock) document.exitPointerLock();
    const close = () => { g.shopOpen = null; this.clearScreens(); g.paused = false; this.input.reset(); g.hudSig = null; };
    const st = g.state;
    const head = (title) => `<div class="gp-head"><h2>${title}</h2><div class="gp-coins">🪙 ${st.coins.toLocaleString()}</div><button class="btn alt small" data-a="close">✕ Close</button></div>`;
    if (which === 'seeds') {
      g.syncShop();
      const t = g.restockIn();
      const cards = CROPS.map(c => {
        const r = RARITY[c.rarity], n = g.stock[c.id];
        return `<div class="gp-card ${n ? '' : 'out'}" style="--rc:${r.color}">
          <div class="gp-dot" style="background:${c.color}"></div>
          <div class="gp-info"><b>${c.name}</b><small style="color:${r.color}">${r.name} · ${c.multi ? 'keeps fruiting' : 'single harvest'}</small><small>Grows in ${fmtGrow(c.grow)} · sells ~🪙${c.sell.toLocaleString()}</small></div>
          <div class="gp-buy"><span>🪙 ${c.price.toLocaleString()}</span><button class="btn small ${st.coins >= c.price && n ? '' : 'alt'}" data-a="buy" data-v="${c.id}" ${n ? '' : 'disabled'}>${n ? `Buy (${n} left)` : 'Sold out'}</button>${st.seeds[c.id] ? `<small>You have ${st.seeds[c.id]}</small>` : ''}</div></div>`;
      }).join('');
      this.screen(`<div class="screen dim fadein"><div class="panel gp">${head('🌱 Seed Shop')}<p class="note">New seeds arrive in <b id="restock">${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b>. Rare seeds don't show up often!</p><div class="gp-grid">${cards}</div></div></div>`, {
        close, buy: id => { g.buySeed(id); this.openGardenPanel(g, 'seeds'); },
      });
    } else if (which === 'gear') {
      const cards = GEAR.map(it => {
        const price = it.id === 'bed' ? BED_PRICES[st.beds - GSTART.beds] : it.price;
        const maxed = it.id === 'bed' && st.beds >= MAX_BEDS;
        return `<div class="gp-card"><div class="gp-em">${it.icon}</div><div class="gp-info"><b>${it.name}</b><small>${it.desc}</small>${it.id === 'bed' ? `<small>Beds: ${st.beds}/${MAX_BEDS}</small>` : `<small>You have ${it.id === 'can' ? (st.gear.can || 0) + ' uses' : st.gear[it.id] || 0}</small>`}</div>
          <div class="gp-buy">${maxed ? '<span>Max!</span>' : `<span>🪙 ${price.toLocaleString()}</span><button class="btn small ${st.coins >= price ? '' : 'alt'}" data-a="buy" data-v="${it.id}">Buy</button>`}</div></div>`;
      }).join('');
      const pets = `<div class="field"><label>Pets you can hatch</label><div class="gp-pets">${PETS.map(p => `<div><b>${p.name}</b> ${Math.round(p.chance * 100)}% — ${p.desc}</div>`).join('')}</div></div>`;
      this.screen(`<div class="screen dim fadein"><div class="panel gp">${head('🧰 Gear Shop')}<div class="gp-grid">${cards}</div>${pets}</div></div>`, {
        close, buy: id => { g.buyGear(id); this.openGardenPanel(g, 'gear'); },
      });
    } else {
      const groups = new Map();
      for (const f of st.inventory) { const k = fruitLabel(f); const e = groups.get(k) || { f, n: 0, v: 0 }; e.n++; e.v += g.sellValue(f); groups.set(k, e); }
      const total = [...groups.values()].reduce((a, e) => a + e.v, 0);
      const rows = [...groups.entries()].sort((a, b) => b[1].v - a[1].v).map(([k, e]) => `<div class="gp-row"><i class="gp-dot sm" style="background:${e.f.variant === 'gold' ? '#ffd23f' : e.f.variant === 'rainbow' ? 'linear-gradient(90deg,#f44,#fd3,#4d4,#4af,#a4f)' : cropOf(e.f.crop).color}"></i><span>${esc(k)}</span><b>×${e.n}</b><span class="v">🪙 ${e.v.toLocaleString()}</span></div>`).join('') || '<p class="note">Your basket is empty. Harvest some crops!</p>';
      this.screen(`<div class="screen dim fadein"><div class="panel gp">${head(which === 'sell' ? '💰 Sell Stall' : '🧺 Your Basket')}
        <div class="gp-list">${rows}</div>
        <div class="row" style="margin-top:14px;align-items:center"><b style="font-size:22px">Total: 🪙 ${total.toLocaleString()}</b>${which === 'sell' ? `<button class="btn yellow" data-a="sell" ${st.inventory.length ? '' : 'disabled'}>Sell everything</button>` : '<span class="note">Take it to the 💰 SELL stall to get coins.</span>'}</div>
      </div></div>`, {
        close, sell: () => { g.sellAll(); this.openGardenPanel(g, 'sell'); },
      });
    }
    clearInterval(this.restockTimer);
    if (which === 'seeds') this.restockTimer = setInterval(() => { const el = document.getElementById('restock'); if (!el) return clearInterval(this.restockTimer); const t = g.restockIn(); el.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; if (t >= 299) this.openGardenPanel(g, 'seeds'); }, 1000);
  }

  quitGame() {
    if (this.game) { if (!this.game.finished) this.game.persist(); this.game.dispose(); }
    this.game = null; this.sound.ambience(false);
    this.saveProgress();
    if (document.exitPointerLock) document.exitPointerLock();
    this.showHub();
  }

  openKeypad(code, seen, done) {
    const g = this.game; g.paused = true;
    if (document.exitPointerLock) document.exitPointerLock();
    let entry = '';
    const hint = code.split('').map((c, i) => seen.has(i) ? c : '?').join(' ');
    const el = this.screen(`<div class="screen dim fadein"><div class="keypad">
      <div class="scr" id="kscr">${'_'.repeat(code.length)}</div>
      <div class="hint">Numbers you found: <b>${hint}</b><br>Look for red numbers painted on the walls!</div>
      <div class="grid">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-a="d" data-v="${n}">${n}</button>`).join('')}
        <button class="clr" data-a="clr">✕</button><button data-a="d" data-v="0">0</button><button class="ok" data-a="ok">✓</button></div>
      <div style="text-align:center;margin-top:12px"><button class="btn alt small" data-a="close">Close</button></div>
    </div></div>`, {
      d: v => { if (entry.length < code.length) entry += v; show(); },
      clr: () => { entry = ''; show(); },
      ok: () => {
        if (entry === code) { this.sound.good(); close(); done(true); g.toast('Correct code! The door opens.'); }
        else { this.sound.locked(); const s = el.querySelector('#kscr'); s.classList.add('bad'); s.textContent = 'WRONG'; setTimeout(() => { s.classList.remove('bad'); entry = ''; show(); }, 700); }
      },
      close: () => close(),
    });
    const show = () => { el.querySelector('#kscr').textContent = (entry + '_'.repeat(code.length)).slice(0, code.length); };
    const onKey = e => { if (/^\d$/.test(e.key)) { entry = (entry + e.key).slice(0, code.length); show(); } if (e.key === 'Enter') el.querySelector('.ok').click(); if (e.key === 'Backspace') { entry = entry.slice(0, -1); show(); } if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    const close = () => { removeEventListener('keydown', onKey); this.clearScreens(); g.paused = false; this.input.reset(); };
  }

  showNote(text) {
    const g = this.game; g.paused = true;
    this.screen(`<div class="screen dim fadein"><div class="panel" style="margin-top:14vh;max-width:460px;background:#f4ecd0;color:#3a2a10;font-family:'Comic Sans MS','Chalkboard SE',cursive">
      <h2>📝 A note</h2><p style="font-size:20px">${esc(text)}</p><button class="btn" data-a="ok">OK</button></div></div>`, {
      ok: () => { this.clearScreens(); g.paused = false; this.input.reset(); },
    });
  }

  onChapterComplete(lvl, res) {
    const prev = this.progress.completed[lvl.id];
    const wasLocked = !this.unlocked(CHAPTERS[lvl.num]?.id);
    if (!res.secret) {
      if (!prev || res.time < prev.time) this.progress.completed[lvl.id] = { time: res.time, at: Date.now() };
    } else {
      this.progress.secret = true; this.profile.avatar.crown = true; this.saveProfile();
    }
    this.saveProgress();
    this.runs[lvl.id] = null; remove('run:' + lvl.id);
    if (document.exitPointerLock) document.exitPointerLock();
    const next = CHAPTERS[lvl.num];
    setTimeout(() => {
      if (res.secret) {
        const el = this.screen(`<div class="screen dim fadein"><div class="panel endcard">
          <h2>🏆 SECRET ENDING — Defeat The Rat</h2>
          <div class="terminal" id="term"></div>
          <div class="big">👑</div><p><b>Reward unlocked: the Golden Cheese Crown!</b><br>It's now on your avatar.</p>
          <button class="btn" data-a="home">Back to Little Worlds</button></div></div>`, { home: () => this.quitGame() });
        const msg = `You touched the glowing orb...\n\nThe Rat is defeated - for now.\nYou found every hidden key, fed it\nthe Red Cheese, crossed Space and won.\nVery few players ever get this far.\n\nBut the cheese maze goes deeper...\nChapter 2 is waiting.\n\nThanks for playing!`;
        let i = 0; const t = el.querySelector('#term');
        const type = () => { if (!t.isConnected) return; t.textContent = msg.slice(0, i++); if (i <= msg.length) setTimeout(type, 28); };
        type();
        return;
      }
      const stars = (res.time < 300 ? 3 : res.time < 600 ? 2 : 1);
      this.screen(`<div class="screen dim fadein"><div class="panel endcard">
        <div class="big">🎉</div><h2>You escaped ${lvl.name}!</h2>
        <div class="stars">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
        <p>⏱ ${fmtTime(res.time)} · 🧀 ${res.cheese}/${lvl.cheeseNeeded}${res.drank ? ' · 🥤 burp!' : ''}</p>
        ${next && wasLocked ? `<p><b>🔓 ${next.name} unlocked: ${next.title}!</b></p>` : ''}
        ${lvl.id === 'ch3' && !this.progress.secret ? '<p class="note">Psst… there is a secret ending hidden in this chapter. Did you search every locker?</p>' : ''}
        <div class="row" style="justify-content:center">
          ${next ? `<button class="btn" data-a="next">▶ ${next.name}</button>` : ''}
          <button class="btn alt" data-a="home">🏠 Menu</button>
        </div></div></div>`, {
        next: () => this.startChapter(next.id, false),
        home: () => this.quitGame(),
      });
    }, 900);
  }
}

const app = new App();
window.__app = app;
app.init().catch(err => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;display:grid;place-items:center;background:#111;color:#fff;font:18px sans-serif;padding:20px;text-align:center">Sorry — this device couldn't start the 3D game.<br><small>${esc(err.message)}</small></div>`);
});
