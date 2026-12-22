/**
 * Procedural Layered Synthwave + Bullet-Time DSP Web Audio Engine
 * Zero external audio assets required.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicFilter = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.started = false;
    this.step = 0;
    this.tempoTimer = 0;
    this.intensity = 0; // 0 = Ghost Phase, 1 = Loud / High Combo
    this.bulletTimeFactor = 0; // 0 = normal, 1 = full slow-mo
  }

  init() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.42;
    this.master.connect(this.ctx.destination);

    this.musicFilter = this.ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 1800;
    this.musicFilter.Q.value = 2.4;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.24;
    this.musicFilter.connect(this.musicGain);
    this.musicGain.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.65;
    this.sfxGain.connect(this.master);

    this.started = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  update(dt, isBulletTime, isLoud, combo) {
    if (!this.started || !this.ctx || this.muted) return;
    const targetBt = isBulletTime ? 1 : 0;
    this.bulletTimeFactor += (targetBt - this.bulletTimeFactor) * Math.min(1, dt * 10);

    const targetInt = isLoud ? 1 : Math.min(1, combo / 5);
    this.intensity += (targetInt - this.intensity) * Math.min(1, dt * 4);

    const baseCutoff = 900 + this.intensity * 2600;
    const cutoff = baseCutoff * (1 - this.bulletTimeFactor * 0.78);
    this.musicFilter.frequency.setTargetAtTime(Math.max(220, cutoff), this.ctx.currentTime, 0.05);

    const stepInterval = 0.135 * (1 + this.bulletTimeFactor * 0.45);
    this.tempoTimer += dt;
    if (this.tempoTimer >= stepInterval) {
      this.tempoTimer -= stepInterval;
      this._triggerMusicStep(this.step++);
    }
  }

  _triggerMusicStep(step) {
    const now = this.ctx.currentTime;
    const bassNotes = [55, 55, 65.41, 55, 73.42, 65.41, 49, 55];
    const note = bassNotes[step % bassNotes.length];

    // Sub-bass pulse
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(note * (1 - this.bulletTimeFactor * 0.18), now);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.musicFilter);
    osc.start(now);
    osc.stop(now + 0.15);

    // Kick on 4-on-the-floor when intensity > 0.25
    if (this.intensity > 0.25 && step % 4 === 0) {
      const k = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      k.type = 'sine';
      k.frequency.setValueAtTime(120, now);
      k.frequency.exponentialRampToValueAtTime(34, now + 0.11);
      kg.gain.setValueAtTime(0.45 * this.intensity, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      k.connect(kg);
      kg.connect(this.musicFilter);
      k.start(now);
      k.stop(now + 0.13);
    }

    // Dark arpeggio shimmer in loud/high combo
    if (this.intensity > 0.5 && step % 2 === 1) {
      const arp = [220, 261.63, 329.63, 392, 329.63, 293.66];
      const a = this.ctx.createOscillator();
      const ag = this.ctx.createGain();
      a.type = 'triangle';
      a.frequency.setValueAtTime(arp[step % arp.length], now);
      ag.gain.setValueAtTime(0.09 * this.intensity, now);
      ag.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      a.connect(ag);
      ag.connect(this.musicFilter);
      a.start(now);
      a.stop(now + 0.11);
    }
  }

  _tone(freqStart, freqEnd, duration, type = 'sine', vol = 0.25) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noise(duration, vol = 0.25, filterFreq = 2200) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = filterFreq;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playDash() {
    this._tone(480, 140, 0.14, 'sawtooth', 0.22);
    this._noise(0.11, 0.16, 1800);
  }

  playBounce(combo = 1) {
    const base = 320 + Math.min(8, combo) * 65;
    this._tone(base, base * 1.45, 0.08, 'triangle', 0.24);
  }

  playSlash(combo = 1) {
    const p = 700 + Math.min(8, combo) * 90;
    this._tone(p, 160, 0.12, 'sawtooth', 0.28);
    this._noise(0.08, 0.24, 3400);
  }

  playParry() {
    this._tone(1680, 2400, 0.16, 'sine', 0.34);
    this._tone(940, 1920, 0.18, 'triangle', 0.22);
  }

  playVectorSnap(isCoopEcho = false) {
    this._tone(140, 32, 0.42, 'sawtooth', 0.45);
    this._tone(isCoopEcho ? 1320 : 980, 220, 0.28, 'triangle', 0.34);
    this._noise(0.22, 0.32, 1600);
  }

  playEchoDeploy() {
    this._tone(260, 880, 0.22, 'sine', 0.3);
    this._tone(520, 1180, 0.18, 'triangle', 0.2);
  }

  playPhaseSwap() {
    this._tone(1280, 280, 0.16, 'sine', 0.34);
    this._tone(340, 1480, 0.18, 'sawtooth', 0.22);
  }

  playEmp() {
    this._tone(280, 44, 0.36, 'sine', 0.42);
    this._noise(0.24, 0.24, 700);
  }

  playBarrelBoom() {
    this._tone(90, 28, 0.48, 'sawtooth', 0.5);
    this._tone(180, 52, 0.32, 'sine', 0.38);
    this._noise(0.32, 0.36, 420);
    this._tone(920, 340, 0.14, 'triangle', 0.22);
  }

  playGlass() {
    this._noise(0.18, 0.34, 4800);
    this._tone(1900, 740, 0.12, 'triangle', 0.16);
  }

  playCryo() {
    this._tone(1400, 2200, 0.2, 'sine', 0.26);
    this._noise(0.16, 0.2, 5200);
  }

  playVolt() {
    this._tone(640, 180, 0.1, 'square', 0.22);
    this._noise(0.09, 0.18, 3200);
  }

  playGravityKill() {
    this._tone(540, 85, 0.38, 'sine', 0.3);
  }

  playAlarm() {
    this._tone(780, 520, 0.22, 'square', 0.24);
  }

  playHit() {
    this._tone(160, 48, 0.24, 'sawtooth', 0.42);
    this._noise(0.18, 0.3, 600);
  }

  playShoot() {
    this._tone(620, 240, 0.08, 'square', 0.14);
  }
}
