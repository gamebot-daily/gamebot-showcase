/** Web Audio API synth for SHEAR */
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.35;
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
    f.frequency.value = 800;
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
    },
    footstep() {
      tone(80 + Math.random() * 40, 0.06, 'triangle', 0.08);
      noise(0.04, 0.04);
    },
    shearFlash() {
      tone(440, 0.15, 'sawtooth', 0.12);
      tone(880, 0.2, 'sine', 0.08, 12);
    },
    riftHum() {
      tone(120, 2.2, 'sine', 0.06);
    },
    snapSlam() {
      tone(55, 0.35, 'sine', 0.35);
      noise(0.12, 0.2);
    },
    subBassDrop() {
      tone(40, 0.5, 'sine', 0.4);
    },
    hitstop() {
      tone(30, 0.12, 'square', 0.25);
    },
    laserCharge() {
      tone(200, 0.3, 'sawtooth', 0.1);
    },
    laserSweep() {
      tone(320, 0.4, 'sawtooth', 0.12);
    },
    missileLaunch() {
      tone(150, 0.2, 'triangle', 0.15);
      noise(0.08, 0.1);
    },
    explosion() {
      noise(0.25, 0.25);
      tone(70, 0.3, 'sine', 0.2);
    },
    doorOpen() {
      tone(260, 0.2, 'sine', 0.1);
      tone(390, 0.25, 'sine', 0.08);
    },
    commsBeep() {
      tone(520, 0.05, 'square', 0.05);
    },
    downed() {
      tone(180, 0.6, 'sawtooth', 0.15);
    },
    cleared() {
      tone(330, 0.3, 'sine', 0.12);
      tone(440, 0.4, 'sine', 0.1);
      tone(550, 0.5, 'sine', 0.08);
    },
  };
}