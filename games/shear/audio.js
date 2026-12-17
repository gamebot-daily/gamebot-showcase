/* SHEAR audio — Web Audio cues. Silent while muted. */
(function (global) {
  'use strict';

  function create() {
    let ctx = null;
    let master = null;
    let muted = false;
    let slideOsc = null;
    let slideGain = null;
    let noiseBuf = null;

    function ensure() {
      if (ctx) return ctx;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.85;
      master.connect(ctx.destination);
      const len = (ctx.sampleRate * 0.2) | 0;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return ctx;
    }

    function alive() { return !muted && ctx && master; }

    function tone(type, freq, dur, peak, freqTo) {
      if (!alive()) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(1, freq), t);
      if (freqTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    function noise(dur, peak, filterType, freq) {
      if (!alive() || !noiseBuf) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(peak, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + dur + 0.02);
    }

    function stopSlide() {
      if (!slideOsc || !ctx) {
        slideOsc = null;
        slideGain = null;
        return;
      }
      const t = ctx.currentTime;
      try {
        slideGain.gain.cancelScheduledValues(t);
        slideGain.gain.setValueAtTime(Math.max(0.0001, slideGain.gain.value), t);
        slideGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        slideOsc.stop(t + 0.07);
      } catch (e) { /* already stopped */ }
      slideOsc = null;
      slideGain = null;
    }

    return {
      unlock: function () {
        const c = ensure();
        if (!c) return;
        if (c.state !== 'running') {
          try { c.resume(); } catch (e) { /* ignore */ }
        }
      },
      setMuted: function (m) {
        muted = !!m;
        if (muted) stopSlide();
        if (master) master.gain.value = muted ? 0 : 0.85;
      },
      toggleMuted: function () {
        this.setMuted(!muted);
        return muted;
      },
      isMuted: function () { return muted; },
      startSlide: function () {
        if (!alive()) return;
        if (slideOsc) return;
        const t = ctx.currentTime;
        slideOsc = ctx.createOscillator();
        slideGain = ctx.createGain();
        const lp = ctx.createBiquadFilter();
        slideOsc.type = 'sawtooth';
        slideOsc.frequency.value = 46;
        lp.type = 'lowpass';
        lp.frequency.value = 140;
        slideGain.gain.setValueAtTime(0.0001, t);
        slideGain.gain.exponentialRampToValueAtTime(0.07, t + 0.08);
        slideOsc.connect(lp);
        lp.connect(slideGain);
        slideGain.connect(master);
        slideOsc.start(t);
      },
      stopSlide: stopSlide,
      handle: function (name, data) {
        if (name === 'cut') {
          noise(0.07, 0.22, 'highpass', 2800);
          tone('sine', 1700, 0.11, 0.12, 2500);
        } else if (name === 'reject') {
          tone('square', 118, 0.13, 0.08, 70);
          tone('square', 78, 0.13, 0.05);
        } else if (name === 'slam') {
          stopSlide();
          tone('sine', 78, 0.42, 0.55, 30);
          noise(0.12, 0.2, 'lowpass', 240);
          const combo = data && data.combo ? data.combo : 0;
          if (combo >= 2 && alive()) {
            const notes = [523, 659, 784, 1046, 1318];
            const n = combo >= 5 ? 5 : combo;
            const t0 = ctx.currentTime;
            for (let i = 0; i < n; i++) {
              const o = ctx.createOscillator();
              const g = ctx.createGain();
              o.type = 'triangle';
              o.frequency.value = notes[i];
              const st = t0 + i * 0.07;
              g.gain.setValueAtTime(0.0001, st);
              g.gain.exponentialRampToValueAtTime(0.1, st + 0.02);
              g.gain.exponentialRampToValueAtTime(0.0001, st + 0.28);
              o.connect(g);
              g.connect(master);
              o.start(st);
              o.stop(st + 0.3);
            }
          }
        } else if (name === 'hurt') {
          noise(0.16, 0.35, 'bandpass', 220);
          tone('square', 96, 0.18, 0.14, 48);
        }
      }
    };
  }

  global.ShearAudio = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
