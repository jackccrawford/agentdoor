// All sound is synthesized — no audio files. WebAudio only.
export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.combo = 0;
    this._comboReset = 0;
  }

  // Must be called from a user gesture (the Start click) to satisfy autoplay policy.
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.enabled = true;
    this._buildBed();
  }

  _buildBed() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(ctx.destination);
    // ease the bed in
    this.master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 3);

    // Low drone: two detuned oscillators through a slow lowpass.
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    lp.connect(this.master);

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.18;
    droneGain.connect(lp);

    [55, 55.4, 82.5].forEach((f) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(droneGain);
      o.start();
    });

    // Slow LFO opening/closing the filter — a tidal breathing.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start();

    // Filtered noise — the hiss of moving water.
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf; noise.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass'; nf.frequency.value = 480; nf.Q.value = 0.6;
    const ng = ctx.createGain(); ng.gain.value = 0.04;
    noise.connect(nf); nf.connect(ng); ng.connect(this.master);
    noise.start();

    this.lp = lp;
  }

  // Bright blip; pitch climbs with the collect combo.
  collect() {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (now > this._comboReset) this.combo = 0;
    this.combo = Math.min(this.combo + 1, 20);
    this._comboReset = now + 1.4;

    const o = ctx.createOscillator();
    o.type = 'triangle';
    const base = 520 + this.combo * 45;
    o.frequency.setValueAtTime(base, now);
    o.frequency.exponentialRampToValueAtTime(base * 1.5, now + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.22, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    o.connect(g); g.connect(this.master);
    o.start(now); o.stop(now + 0.24);
  }

  // Low downward thud on a predator hit.
  hit() {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(180, now);
    o.frequency.exponentialRampToValueAtTime(40, now + 0.4);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.5, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(now); o.stop(now + 0.5);
  }

  death() {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // fade the bed down to nothing
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0.0, now + 2.5);
  }

  revive() {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(0.0, now);
    this.master.gain.linearRampToValueAtTime(0.5, now + 2);
  }
}
