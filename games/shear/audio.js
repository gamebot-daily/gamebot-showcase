/** Web Audio procedural synth for SHEAR 2D */
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let humNode = null;

  function ensure() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.38;
    master.connect(ctx.destination);
    return ctx;
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, detune = 0) {
    if (muted) return;
    const c = ensure();
    if (c.state === 'suspended') c.resume();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.linearRampToValueAtTime(vol, c.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g);
    g.connect(master);
    o.start();
    o.stop(c.currentTime + dur + 0.05);
  }

  function noise(dur, vol = 0.15) {
    if (muted) return;
    const c = ensure();
    if (c.state === 'suspended') c.resume();
    const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.value = vol;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1200;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start();
  }

  return {
    resume() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    setMuted(m) {
      muted = m;
      if (humNode) {
        try {
          humNode.stop();
        } catch (_) {
          /* ignore */
        }
        humNode = null;
      }
    },
    shearSlice() {
      tone(520, 0.08, 'sawtooth', 0.14);
      noise(0.06, 0.12);
    },
    slowMoHum() {
      if (muted) return;
      const c = ensure();
      if (humNode) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = 62;
      g.gain.value = 0.06;
      o.connect(g);
      g.connect(master);
      o.start();
      humNode = o;
    },
    stopHum() {
      if (humNode) {
        try {
          humNode.stop();
        } catch (_) {
          /* ignore */
        }
        humNode = null;
      }
    },
    weldSnap(comboPitch = 0) {
      const base = 48 + comboPitch * 18;
      tone(base, 0.4, 'sine', 0.38);
      tone(base * 2, 0.22, 'sine', 0.14);
      noise(0.1, 0.22);
    },
    coreChime() {
      tone(660, 0.12, 'sine', 0.12);
      tone(990, 0.18, 'sine', 0.1);
    },
    hitThud() {
      tone(90, 0.2, 'square', 0.18);
      noise(0.08, 0.14);
    },
    hitstop() {
      tone(30, 0.12, 'square', 0.25);
    },
    shearFlash() {
      tone(440, 0.15, 'sawtooth', 0.12);
    },
    snapSlam() {
      tone(55, 0.35, 'sine', 0.35);
    },
    riftHum() {
      tone(120, 2.2, 'sine', 0.06);
    },
    downed() {
      tone(180, 0.6, 'sawtooth', 0.15);
    },
    boostSurge() {
      tone(280, 0.15, 'sawtooth', 0.12);
      tone(420, 0.25, 'sine', 0.14);
    },
    crackedShatter() {
      noise(0.12, 0.2);
      tone(120, 0.08, 'square', 0.1);
    },
    voidKill() {
      tone(200, 0.2, 'sawtooth', 0.16);
      tone(400, 0.15, 'sine', 0.12);
    },
    clutchShear() {
      tone(520, 0.18, 'sine', 0.2);
      tone(780, 0.25, 'sine', 0.14);
    },
    victoryFanfare() {
      tone(523, 0.25, 'sine', 0.14);
      tone(659, 0.25, 'sine', 0.12);
      tone(784, 0.4, 'sine', 0.16);
    },
  };
}