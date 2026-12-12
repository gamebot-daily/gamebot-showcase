/* Procedural WebAudio. No samples. A lowpassed noise bed thins out with depth. */

export function createAudio(save) {
  let ac = null;
  let master = null;
  let noiseBuf = null;
  let ambFilter = null;
  let drone = null;
  let lastDepthSend = -1;

  function init() {
    if (ac) {
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      ac = new Ctor();
      master = ac.createGain();
      master.gain.value = save.muted ? 0 : 0.55;
      master.connect(ac.destination);

      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const n = noiseBuf.getChannelData(0);
      for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

      const brown = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      const e = brown.getChannelData(0);
      let last = 0;
      for (let i = 0; i < e.length; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        e[i] = last * 3.2;
      }
      const amb = ac.createBufferSource();
      amb.buffer = brown;
      amb.loop = true;
      ambFilter = ac.createBiquadFilter();
      ambFilter.type = 'lowpass';
      ambFilter.frequency.value = 680;
      const g = ac.createGain();
      g.gain.value = 0.2;
      amb.connect(ambFilter);
      ambFilter.connect(g);
      g.connect(master);
      amb.start();

      drone = ac.createOscillator();
      drone.type = 'sine';
      drone.frequency.value = 86;
      const dg = ac.createGain();
      dg.gain.value = 0.045;
      drone.connect(dg);
      dg.connect(master);
      drone.start();
      if (ac.state === 'suspended') ac.resume().catch(() => {});
    } catch (err) {
      ac = null;
    }
  }

  function tone(f, dur, type, vol, slide, delay) {
    if (!ac) return;
    const t = ac.currentTime + (delay || 0);
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, f), t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise(dur, freq, vol, q, type, delay) {
    if (!ac || !noiseBuf) return;
    const t = ac.currentTime + (delay || 0);
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    const fl = ac.createBiquadFilter();
    fl.type = type || 'bandpass';
    fl.frequency.value = freq || 1000;
    fl.Q.value = q || 1;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(master);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }

  const sfx = {
    cast() { noise(0.35, 1800, 0.12, 1.5, 'highpass'); tone(500, 0.25, 'sine', 0.06, 0.5); },
    splash() { noise(0.6, 700, 0.32, 0.6, 'lowpass'); tone(220, 0.3, 'sine', 0.12, 0.4); },
    catch(n) {
      const f = 420 * Math.pow(1.122, Math.min(n || 1, 14));
      tone(f, 0.16, 'sine', 0.22, 1.5);
      tone(f * 2, 0.08, 'triangle', 0.06, 1, 0.03);
    },
    bump() { tone(140, 0.2, 'square', 0.1, 0.5); noise(0.15, 600, 0.16); },
    clank() { tone(980, 0.09, 'triangle', 0.16); tone(1460, 0.12, 'triangle', 0.07, 1, 0.02); noise(0.08, 4000, 0.12, 2, 'highpass'); },
    sting() { tone(320, 0.35, 'sawtooth', 0.1, 0.35); noise(0.2, 2500, 0.1, 3); },
    boom() { noise(0.9, 260, 0.55, 0.6, 'lowpass'); tone(90, 0.7, 'sine', 0.35, 0.3); },
    coin() { tone(1250, 0.05, 'square', 0.05); tone(1680, 0.09, 'square', 0.045, 1, 0.05); },
    toss() { noise(0.22, 1500, 0.07, 1, 'highpass'); },
    perfect(n) {
      const f = 660 * Math.pow(1.06, (n || 1) % 12);
      tone(f, 0.12, 'triangle', 0.16, 1.5);
      tone(f * 1.5, 0.16, 'sine', 0.09, 1, 0.05);
    },
    land() { noise(0.12, 400, 0.12, 1, 'lowpass'); },
    buy() { [523, 659, 784].forEach((f, i) => tone(f, 0.14, 'triangle', 0.12, 1, i * 0.07)); },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.14, 1, i * 0.09));
      tone(1568, 0.4, 'sine', 0.07, 1, 0.36);
    },
    zone() { tone(110, 1.1, 'sine', 0.16, 0.8); tone(165, 1.1, 'sine', 0.08, 0.8, 0.1); },
    click() { tone(700, 0.04, 'sine', 0.07); },
    reel() { tone(1800, 0.02, 'square', 0.02); },
    legend() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.28, 'triangle', 0.13, 1, i * 0.08)); },
    ping() { tone(880, 0.18, 'sine', 0.12, 1.8); tone(1320, 0.22, 'triangle', 0.06, 1.4, 0.04); },
    dash() { noise(0.18, 900, 0.14, 0.7, 'highpass'); tone(240, 0.16, 'sawtooth', 0.08, 1.8); },
    decoy() { tone(520, 0.2, 'sine', 0.1, 0.7); tone(780, 0.16, 'triangle', 0.05, 1.2, 0.05); },
    tick() { tone(980, 0.03, 'square', 0.03); },
    strain() { tone(110, 0.12, 'sawtooth', 0.05, 0.8); },
    snap() { noise(0.25, 400, 0.3, 0.5, 'lowpass'); tone(180, 0.2, 'square', 0.12, 0.4); },
    chest() { tone(660, 0.1, 'triangle', 0.12, 1.4); tone(880, 0.14, 'triangle', 0.1, 1.2, 0.06); tone(1180, 0.18, 'sine', 0.06, 1, 0.1); },
    claim() { [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'triangle', 0.1, 1, i * 0.06)); }
  };

  return {
    init,
    play(name, arg) {
      try { if (sfx[name]) sfx[name](arg); } catch (e) { /* a dropped blip should not stop the cast */ }
    },
    setMuted(m) {
      save.muted = !!m;
      if (master) master.gain.value = save.muted ? 0 : 0.55;
    },
    setDepth(meters) {
      if (!ac || !ambFilter) return;
      if (Math.abs(meters - lastDepthSend) < 3 && lastDepthSend >= 0) return;
      lastDepthSend = meters;
      const f = Math.max(140, 760 - Math.max(0, meters) * 0.5);
      ambFilter.frequency.setTargetAtTime(f, ac.currentTime, 0.28);
      if (drone) drone.frequency.setTargetAtTime(Math.max(40, 90 - Math.max(0, meters) * 0.035), ac.currentTime, 0.35);
    }
  };
}
