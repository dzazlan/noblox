// All sounds are synthesised with WebAudio – no audio files.
export class Sound {
  constructor() { this.ctx = null; this.volume = 0.8; this.music = null; }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(this.ctx.destination);
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  tone(freq, dur, { type = 'sine', vol = 0.3, slide = 0, delay = 0, pan = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = g;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    o.connect(g); node.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, { vol = 0.3, freq = 1200, q = 1, type = 'lowpass', delay = 0, pan = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g);
    let node = g;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  cheese() { this.tone(660, 0.12, { type: 'triangle', vol: 0.25 }); this.tone(990, 0.2, { type: 'triangle', vol: 0.25, delay: 0.08 }); this.tone(1320, 0.25, { type: 'sine', vol: 0.15, delay: 0.16 }); }
  key() { [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.15, { type: 'square', vol: 0.07, delay: i * 0.07 })); }
  door() { this.noise(0.5, { vol: 0.35, freq: 300 }); this.tone(80, 0.4, { type: 'sawtooth', vol: 0.1, slide: -30 }); }
  locked() { this.tone(160, 0.15, { type: 'square', vol: 0.12 }); this.tone(120, 0.2, { type: 'square', vol: 0.12, delay: 0.12 }); }
  beep() { this.tone(1200, 0.07, { type: 'square', vol: 0.06 }); }
  good() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.18, delay: i * 0.08 })); }
  jump() { this.tone(300, 0.15, { type: 'sine', vol: 0.12, slide: 300 }); }
  step(v = 0.05) { this.noise(0.06, { vol: v, freq: 900 }); }
  thump(vol, pan) { this.tone(55, 0.25, { type: 'sine', vol: Math.min(0.6, vol), slide: -20, pan }); this.noise(0.12, { vol: vol * 0.4, freq: 200, pan }); }
  squeak() { this.tone(1400, 0.12, { type: 'sine', vol: 0.18, slide: 500 }); this.tone(1700, 0.14, { type: 'sine', vol: 0.15, slide: 400, delay: 0.14 }); this.tone(600, 0.25, { type: 'triangle', vol: 0.12, slide: -200, delay: 0.32 }); }
  smash() { this.noise(0.6, { vol: 0.5, freq: 900 }); this.noise(0.3, { vol: 0.3, freq: 3000, delay: 0.05 }); this.tone(90, 0.3, { type: 'square', vol: 0.15, slide: -40 }); }
  teleport() { this.tone(200, 0.6, { type: 'sine', vol: 0.2, slide: 1600 }); this.tone(400, 0.6, { type: 'triangle', vol: 0.1, slide: 2000, delay: 0.05 }); }
  fizz() { this.noise(0.8, { vol: 0.15, freq: 6000, type: 'highpass' }); this.tone(110, 0.35, { type: 'sawtooth', vol: 0.12, slide: -40, delay: 0.9 }); }
  splash() { this.noise(0.5, { vol: 0.3, freq: 600 }); this.tone(200, 0.4, { type: 'sine', vol: 0.15, slide: -150 }); }
  win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.2, delay: i * 0.13 })); }
  heartbeat(vol = 0.3) { this.tone(60, 0.12, { type: 'sine', vol }); this.tone(55, 0.14, { type: 'sine', vol: vol * 0.8, delay: 0.18 }); }
  ambience(on) {
    if (!this.ctx) return;
    if (on && !this.music) {
      const o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
      o1.type = 'sawtooth'; o1.frequency.value = 55; o2.type = 'sawtooth'; o2.frequency.value = 55.6;
      f.type = 'lowpass'; f.frequency.value = 180; g.gain.value = 0.04;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.master); o1.start(); o2.start();
      this.music = { o1, o2, g };
    } else if (!on && this.music) {
      this.music.o1.stop(); this.music.o2.stop(); this.music = null;
    }
  }
}
