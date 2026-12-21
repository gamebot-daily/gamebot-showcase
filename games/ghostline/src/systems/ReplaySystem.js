/**
 * Records lightweight world snapshots during gameplay and plays back
 * the entire sector clear at unbroken 100% real-time speed (Katana ZERO / SUPERHOT effect).
 */
export class ReplaySystem {
  constructor() {
    this.frames = [];
    this.recording = false;
    this.playing = false;
    this.playTime = 0;
    this.sampleAccum = 0;
    this.maxDuration = 18;
  }

  startRecording() {
    this.frames = [];
    this.recording = true;
    this.playing = false;
    this.playTime = 0;
    this.sampleAccum = 0;
  }

  stopRecording() {
    this.recording = false;
  }

  capture(gameDt, state) {
    if (!this.recording) return;
    this.sampleAccum += gameDt;
    if (this.sampleAccum < 0.025) return;
    const elapsed = this.frames.length > 0 ? this.frames[this.frames.length - 1].t + this.sampleAccum : 0;
    this.sampleAccum = 0;

    this.frames.push({
      t: elapsed,
      px: state.player.x,
      pz: state.player.z,
      pyaw: state.player.yaw,
      dashing: state.player.dashTime > 0,
      echo: state.echo ? { x: state.echo.x, z: state.echo.z } : null,
      enemies: state.enemies.map((e) => ({
        id: e.id,
        x: e.x,
        z: e.z,
        y: e.y || 0,
        alive: e.alive
      }))
    });

    // Cap memory if level ran long
    while (this.frames.length > 0 && elapsed - this.frames[0].t > this.maxDuration) {
      this.frames.shift();
    }
  }

  startPlayback() {
    if (this.frames.length < 10) return false;
    const baseT = this.frames[0].t;
    for (const f of this.frames) f.t -= baseT;
    this.recording = false;
    this.playing = true;
    this.playTime = 0;
    return true;
  }

  stopPlayback() {
    this.playing = false;
  }

  getTotalDuration() {
    if (this.frames.length === 0) return 0;
    return this.frames[this.frames.length - 1].t;
  }

  stepPlayback(realDt) {
    if (!this.playing || this.frames.length === 0) return null;
    this.playTime += realDt * 1.15;
    const total = this.getTotalDuration();
    if (this.playTime >= total) {
      this.playing = false;
      return null;
    }

    // Find frame bracketing playTime
    let idx = 0;
    while (idx < this.frames.length - 1 && this.frames[idx + 1].t < this.playTime) {
      idx++;
    }
    return this.frames[idx];
  }
}
