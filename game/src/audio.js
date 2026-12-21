// audio.js — WebAudio sounds, exports a singleton `audio`.
// Methods: init, setThrottle, chime, thump, crash, fanfare, toggleMute, setWind.
// Engine hum + wind are continuous; one-shots are triggered by game.js.

const audio = {
  ctx: null, muted: false, ready: false,
  engineGain: null, engineFilter: null,
  windGain: null, windFilter: null,

  init() {
    if (this.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.ready = true; return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
    const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
    const o2 = this.ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 82;
    o1.connect(this.engineFilter); o2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    o1.start(); o2.start(); this.engineOsc = o1; this.engineOsc2 = o2;

    // Wind: looped filtered noise, gain follows speed.
    const len = 2 * this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 500; this.windFilter.Q.value = 0.6;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.master);
    src.start();
    this.ready = true;
  },

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  },

  // throttle in [0,1]
  setThrottle(t) {
    if (!this.ctx) return;
    const f = 55 + t * 95;
    this.engineOsc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(f * 1.5, this.ctx.currentTime, 0.05);
    this.engineFilter.frequency.setTargetAtTime(360 + t * 900, this.ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(0.02 + t * 0.10, this.ctx.currentTime, 0.08);
  },

  // speed roughly m/s
  setWind(v) {
    if (!this.ctx) return;
    const s = Math.min(1, v / 60);
    this.windFilter.frequency.setTargetAtTime(300 + s * 1400, this.ctx.currentTime, 0.1);
    this.windGain.gain.setTargetAtTime(s * 0.16, this.ctx.currentTime, 0.1);
  },

  // One-shot helper: freq glide / noise burst.
  tone(freq, endFreq, dur, type, vol, attack) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },

  chime() { this.tone(880, 1760, 0.35, 'sine', 0.25); this.tone(1318, 2636, 0.45, 'triangle', 0.12, 0.02); },
  thump() { this.tone(120, 40, 0.25, 'sine', 0.5); },
  crash() { this.tone(200, 30, 0.7, 'sawtooth', 0.5); this.tone(90, 25, 0.8, 'square', 0.3, 0.05); },
  fanfare() {
    const seq = [523, 659, 784, 1046];
    seq.forEach((f, i) => this.tone(f, f, 0.28, 'triangle', 0.2, i * 0.12));
    this.tone(1318, 1318, 0.5, 'sine', 0.14, seq.length * 0.12);
  },
};

export default audio;
