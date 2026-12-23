export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(state) {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    if (!state.sector) return;

    const pad = 10;
    const w = state.sector.width;
    const d = state.sector.depth;
    const scale = Math.min((cw - pad * 2) / w, (ch - pad * 2) / d);
    const ox = cw * 0.5;
    const oz = ch * 0.5;

    const tx = (x) => ox + x * scale;
    const tz = (z) => oz + z * scale;

    // Arena floor outline
    ctx.fillStyle = '#091324';
    ctx.fillRect(tx(-w * 0.5), tz(-d * 0.5), w * scale, d * scale);
    ctx.strokeStyle = state.isLoud ? '#ff3355' : 'rgba(0, 240, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tx(-w * 0.5), tz(-d * 0.5), w * scale, d * scale);

    // Open abyss edges highlight
    const open = state.sector.openEdges || [];
    ctx.strokeStyle = '#ff1e7a';
    ctx.lineWidth = 2.5;
    if (open.includes('north')) { ctx.beginPath(); ctx.moveTo(tx(-w * 0.5), tz(-d * 0.5)); ctx.lineTo(tx(w * 0.5), tz(-d * 0.5)); ctx.stroke(); }
    if (open.includes('south')) { ctx.beginPath(); ctx.moveTo(tx(-w * 0.5), tz(d * 0.5)); ctx.lineTo(tx(w * 0.5), tz(d * 0.5)); ctx.stroke(); }
    if (open.includes('east'))  { ctx.beginPath(); ctx.moveTo(tx(w * 0.5), tz(-d * 0.5)); ctx.lineTo(tx(w * 0.5), tz(d * 0.5)); ctx.stroke(); }
    if (open.includes('west'))  { ctx.beginPath(); ctx.moveTo(tx(-w * 0.5), tz(-d * 0.5)); ctx.lineTo(tx(-w * 0.5), tz(d * 0.5)); ctx.stroke(); }

    // Walls & Glass
    for (const wall of state.walls) {
      if (wall.broken) continue;
      ctx.fillStyle = wall.type === 'glass' || wall.type === 'railing' ? '#4de2ff' : '#355075';
      ctx.fillRect(
        tx(wall.x - wall.w * 0.5),
        tz(wall.z - wall.d * 0.5),
        Math.max(2, wall.w * scale),
        Math.max(2, wall.d * scale)
      );
    }

    // Active Laser Gates
    for (const gate of state.laserGates) {
      if (!gate.active) continue;
      ctx.fillStyle = '#ff2a55';
      ctx.fillRect(
        tx(gate.x - gate.w * 0.5),
        tz(gate.z - gate.d * 0.5),
        Math.max(2, gate.w * scale),
        Math.max(2, gate.d * scale)
      );
    }

    // Props
    for (const p of state.props) {
      if (p.destroyed) continue;
      ctx.fillStyle =
        p.type === 'cryo_conduit' || p.type === 'cryo_canister' ? '#72e8ff' :
        p.type === 'volt_server' || p.type === 'data_vault' || p.type === 'data_cache' ? '#ffbe2e' :
        p.type === 'plasma_barrel' ? '#ff6a22' :
        p.type === 'hack_turret' ? (p.hacked ? '#00f0ff' : '#ffbe2e') :
        p.type === 'flight_recorder' ? '#ffe08a' :
        p.type === 'alarm' ? '#ff3355' : '#ff1e7a';
      ctx.beginPath();
      ctx.arc(tx(p.x), tz(p.z), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Plasma Wires
    for (const seg of state.wireSegments) {
      ctx.strokeStyle =
        seg.element === 'cryo' ? '#72e8ff' :
        seg.element === 'volt' ? '#ffbe2e' :
        seg.element === 'echo' ? '#c266ff' : '#00f0ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tx(seg.ax), tz(seg.az));
      ctx.lineTo(tx(seg.bx), tz(seg.bz));
      ctx.stroke();
    }

    // Extraction Lift
    if (state.extract) {
      ctx.strokeStyle = state.extractUnlocked ? '#2bff88' : 'rgba(43, 255, 136, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx(state.extract.x), tz(state.extract.z), 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Enemies
    for (const e of state.enemies) {
      if (!e.alive) continue;
      ctx.fillStyle =
        e.type === 'boss_archon' ? '#ff1e7a' :
        e.type === 'wire_cutter' ? '#2bff88' :
        e.type === 'sniper' ? '#ffbe2e' :
        e.type === 'link_twin' ? '#ff7b29' : '#ff3b6b';
      ctx.beginPath();
      ctx.arc(tx(e.x), tz(e.z), e.type === 'boss_archon' ? 5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Time-Echo Clone
    if (state.echo) {
      ctx.fillStyle = '#c970ff';
      ctx.beginPath();
      ctx.arc(tx(state.echo.x), tz(state.echo.z), 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(tx(state.player.x), tz(state.player.z), 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
