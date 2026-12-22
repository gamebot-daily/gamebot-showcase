import { SECTORS, TOWER_TIERS, getSectorById } from '../config/levels.js';
import { CYBERWARE_CATALOG, pickRandomCyberware } from '../config/cyberware.js';
import { isTouchPrimary } from '../util/inputProfile.js';

export class Overlays {
  constructor() {
    this.backdrop = document.getElementById('overlay-backdrop');
    this.content = document.getElementById('overlay-content');
  }

  hide() {
    this.backdrop.classList.add('hidden');
    this.content.innerHTML = '';
    if (this.content) this.content.scrollTop = 0;
  }

  show() {
    this.backdrop.classList.remove('hidden');
    if (this.content) this.content.scrollTop = 0;
  }

  showTitle(callbacks) {
    this.show();
    const touch = isTouchPrimary();
    const controlsHtml = touch
      ? `
      <div class="controls-grid">
        <div class="ctrl-card">
          <strong>SLINGSHOT & TOUCH AIM</strong>
          Pull back anywhere on the arena to aim in slow-mo, release to dash; release inside the ring to cancel.
        </div>
        <div class="ctrl-card">
          <strong>ELEMENTAL VECTOR SNAP</strong>
          Cross your Plasma Wire to bisect everything inside. Weave near Cryo Conduits (freeze) or Volt Servers (electrify).
        </div>
        <div class="ctrl-card echo">
          <strong>NEW // TIME-ECHO & PHASE-SWAP</strong>
          Tap <b>TIME-ECHO</b> to spawn a violet Echo Clone that replays your last dashes and lays synced wire for Co-Op Snaps. Tap again to Phase-Swap positions!
        </div>
        <div class="ctrl-card">
          <strong>PARRY, EMP & GRAVITY KILLS</strong>
          Tap <b>BLADE PARRY</b> to deflect bolts; dash through shots to reflect them. Tap <b>EMP PULSE</b> for a shockwave. Knock hostiles off open skyscraper ledges!
        </div>
      </div>`
      : `
      <div class="controls-grid">
        <div class="ctrl-card">
          <strong>SLINGSHOT & WASD</strong>
          Pull back anywhere to aim in slow-mo, release to dash; release inside the ring to cancel. Use WASD to walk on desktop.
        </div>
        <div class="ctrl-card">
          <strong>ELEMENTAL VECTOR SNAP</strong>
          Cross your Plasma Wire to bisect everything inside. Weave near Cryo Conduits (freeze) or Volt Servers (electrify).
        </div>
        <div class="ctrl-card echo">
          <strong>NEW // TIME-ECHO & PHASE-SWAP [R]</strong>
          Press <b>R</b> to spawn a violet Echo Clone that replays your last dashes and lays synced wire for Co-Op Snaps. Press <b>R</b> again to Phase-Swap positions!
        </div>
        <div class="ctrl-card">
          <strong>PARRY, EMP & GRAVITY KILLS</strong>
          Tap <b>PARRY</b> or press <b>Q</b>/<b>F</b> for Blade Parry; dash through bolts to reflect them. Press <b>E</b> for EMP. Knock hostiles off open skyscraper ledges!
        </div>
      </div>`;

    this.content.innerHTML = `
      <div class="title-hero">
        <div class="title-kicker">MODULAR WEBGL2 // VITE + THREE.JS EDITION</div>
        <div class="title-main">GHOSTLINE 3D</div>
        <div class="title-sub">OVERDRIVE // 10 Sectors · 6-Tier Corporate Tower · Time-Echo & Phase-Swap · Elemental Plasma Wires</div>
      </div>

      <div class="btn-row">
        <button class="primary-btn" id="ov-campaign">START TOWER CAMPAIGN</button>
        <button class="ghost-btn" id="ov-select">SECTOR SELECT (ALL 10)</button>
        <button class="ghost-btn" id="ov-endless">ENDLESS OVERDRIVE</button>
      </div>
      ${controlsHtml}
    `;
    document.getElementById('ov-campaign').onclick = () => callbacks.onStartCampaign();
    document.getElementById('ov-select').onclick = () => this.showSectorSelect(callbacks);
    document.getElementById('ov-endless').onclick = () => callbacks.onStartEndless();
  }

  showSectorSelect(callbacks) {
    this.show();
    const cards = SECTORS.map((s) => `
      <div class="pick-card ${s.isBoss ? 'violet' : s.isShop ? 'gold' : ''}" data-sector="${s.id}">
        <div class="card-tag">${s.code} · TIER ${s.tier}</div>
        <div class="card-title">${s.name}</div>
        <div class="card-desc">${s.briefing}</div>
        <div class="card-footer">
          <span>${s.isShop ? 'SAFE CLINIC' : s.isBoss ? 'BOSS FIGHT' : `${s.enemies.length} HOSTILES`}</span>
          <span>${s.reward ? `+₵${s.reward}` : 'SHOP'}</span>
        </div>
      </div>
    `).join('');

    this.content.innerHTML = `
      <div class="title-hero">
        <div class="title-kicker">DIRECT DEPLOYMENT // SANDBOX ACCESS</div>
        <div class="title-main" style="font-size:32px">SELECT SECTOR</div>
      </div>
      <div class="cards-grid">${cards}</div>
      <div class="btn-row">
        <button class="ghost-btn" id="ov-back">BACK TO TITLE</button>
      </div>
    `;
    this.content.querySelectorAll('[data-sector]').forEach((el) => {
      el.onclick = () => callbacks.onLaunchSector(el.dataset.sector);
    });
    document.getElementById('ov-back').onclick = () => this.showTitle(callbacks);
  }

  showTowerMap(runState, onPickSector) {
    this.show();
    const tiersHtml = TOWER_TIERS.map((t) => {
      const nodesHtml = t.nodes.map((nid) => {
        const s = getSectorById(nid);
        const cleared = runState.clearedIds.includes(nid);
        const available = t.tier === runState.currentTier;
        const cls = `tower-node ${cleared ? 'cleared' : ''} ${available ? 'available' : ''} ${s.isBoss ? 'boss' : ''}`;
        return `
          <div class="${cls}" ${available ? `data-pick="${nid}"` : ''}>
            <div class="node-name">${s.name}</div>
            <div class="node-sub">${s.isShop ? 'BLACK-MARKET UPGRADES' : s.specialBonus ? 'DISABLES BOSS PYLON' : s.isBoss ? 'ARCHON-IX BOSS' : `PAYOUT ₵${s.reward}`}</div>
          </div>
        `;
      }).join('');
      return `
        <div class="tower-row">
          <div class="tier-num">${t.label}</div>
          <div class="tier-nodes">${nodesHtml}</div>
        </div>
      `;
    }).join('');

    this.content.innerHTML = `
      <div class="title-hero">
        <div class="title-kicker">CORPORATE TOWER INFILTRATION // CREDITS: ₵${runState.credits}</div>
        <div class="title-main" style="font-size:32px">CHOOSE NEXT ROUTE</div>
      </div>
      <div class="tower-tiers">${tiersHtml}</div>
    `;
    this.content.querySelectorAll('[data-pick]').forEach((el) => {
      el.onclick = () => onPickSector(el.dataset.pick);
    });
  }

  showCyberwareDraft(runState, summary, onPickMod, onContinue, replayOpts = {}) {
    const { hasReplay = false, onWatchReplay } = replayOpts;
    this.show();
    const picks = pickRandomCyberware(runState.ownedMods, 3);
    const cardsHtml = picks.map((m) => `
      <div class="pick-card ${m.accent}" data-mod="${m.id}">
        <div class="card-tag">${m.tag}</div>
        <div class="card-title">${m.name}</div>
        <div class="card-desc">${m.desc}</div>
        <div class="card-footer"><span>INSTALL FREE</span><span>ACTIVE IMMEDIATELY</span></div>
      </div>
    `).join('');

    this.content.innerHTML = `
      <div class="title-hero">
        <div class="title-kicker">SECTOR CLEARED // ${summary.ghostClear ? 'GHOST CLEAR BONUS +₵500' : 'EXTRACTION COMPLETE'}</div>
        <div class="title-main" style="font-size:32px">CYBERWARE DRAFT</div>
      </div>
      <div class="stats-row">
        <div class="stat-box"><div class="stat-val">${summary.score}</div><div class="stat-lbl">SECTOR SCORE</div></div>
        <div class="stat-box"><div class="stat-val">+₵${summary.earnedCredits}</div><div class="stat-lbl">CREDITS EARNED</div></div>
        <div class="stat-box"><div class="stat-val">${summary.snaps}</div><div class="stat-lbl">VECTOR SNAPS</div></div>
        <div class="stat-box"><div class="stat-val">${summary.gravityKills}</div><div class="stat-lbl">GRAVITY KILLS</div></div>
      </div>
      <div class="cards-grid">${cardsHtml || '<div class="stat-box">ALL CYBERWARE INSTALLED!</div>'}</div>
      <div class="btn-row">
        ${hasReplay ? '<button class="ghost-btn" id="ov-watch-replay">WATCH REPLAY</button>' : ''}
        ${picks.length === 0 ? '<button class="primary-btn" id="ov-cont">CONTINUE</button>' : ''}
      </div>
    `;

    this.content.querySelectorAll('[data-mod]').forEach((el) => {
      el.onclick = () => onPickMod(el.dataset.mod);
    });
    const watchBtn = document.getElementById('ov-watch-replay');
    if (watchBtn && onWatchReplay) watchBtn.onclick = () => onWatchReplay();
    const contBtn = document.getElementById('ov-cont');
    if (contBtn) contBtn.onclick = () => onContinue();
  }

  showRipperdoc(runState, onBuyMod, onHeal, onLeave) {
    this.show();
    const available = CYBERWARE_CATALOG.filter((m) => !runState.ownedMods.includes(m.id)).slice(0, 4);
    const cardsHtml = available.map((m) => {
      const canAfford = runState.credits >= m.cost;
      return `
        <div class="pick-card ${m.accent} ${canAfford ? '' : 'disabled'}" data-buy="${m.id}">
          <div class="card-tag">${m.tag}</div>
          <div class="card-title">${m.name}</div>
          <div class="card-desc">${m.desc}</div>
          <div class="card-footer"><span>COST: ₵${m.cost}</span><span>${canAfford ? 'BUY' : 'NEED CREDITS'}</span></div>
        </div>
      `;
    }).join('');

    const canHeal = runState.credits >= 200;
    this.content.innerHTML = `
      <div class="title-hero">
        <div class="title-kicker">SECTOR 09 // SAFE FLOOR</div>
        <div class="title-main" style="font-size:32px">BLACK-MARKET RIPPERDOC</div>
        <div class="title-sub">AVAILABLE CREDITS: <strong style="color:#ffbe2e">₵ ${runState.credits}</strong></div>
      </div>
      <div class="cards-grid">${cardsHtml}</div>
      <div class="btn-row">
        <button class="ghost-btn ${canHeal ? '' : 'disabled'}" id="rip-heal">FULL SHIELD REPAIR (₵200)</button>
        <button class="primary-btn" id="rip-leave">ASCEND TO PENTHOUSE</button>
      </div>
    `;

    this.content.querySelectorAll('[data-buy]').forEach((el) => {
      el.onclick = () => onBuyMod(el.dataset.buy);
    });
    document.getElementById('rip-heal').onclick = () => { if (canHeal) onHeal(); };
    document.getElementById('rip-leave').onclick = () => onLeave();
  }

  showPause(callbacks) {
    this.show();
    this.content.innerHTML = `
      <div class="title-hero">
        <div class="title-kicker">SYSTEM SUSPENDED</div>
        <div class="title-main" style="font-size:34px">PAUSED</div>
      </div>
      <div class="btn-row">
        <button class="primary-btn" id="p-resume">RESUME</button>
        <button class="ghost-btn" id="p-restart">RESTART SECTOR</button>
        <button class="ghost-btn" id="p-title">MAIN MENU</button>
      </div>
    `;
    document.getElementById('p-resume').onclick = () => callbacks.onResume();
    document.getElementById('p-restart').onclick = () => callbacks.onRestart();
    document.getElementById('p-title').onclick = () => callbacks.onTitle();
  }

  showEndScreen(victory, runState, callbacks) {
    this.show();
    this.content.innerHTML = `
      <div class="title-hero">
        <div class="title-kicker">${victory ? 'ORBITAL PENTHOUSE SECURED' : 'SIGNAL TERMINATED'}</div>
        <div class="title-main" style="font-size:38px">${victory ? 'HEIST COMPLETE' : 'FLATLINED'}</div>
        <div class="title-sub">${victory ? 'ARCHON-IX neutralized. Corporate mainframe extracted.' : 'Neural link severed. Reboot and adapt your route.'}</div>
      </div>
      <div class="stats-row">
        <div class="stat-box"><div class="stat-val">${Math.floor(runState.totalScore)}</div><div class="stat-lbl">TOTAL SCORE</div></div>
        <div class="stat-box"><div class="stat-val">₵ ${runState.credits}</div><div class="stat-lbl">CREDITS</div></div>
        <div class="stat-box"><div class="stat-val">${runState.ownedMods.length}</div><div class="stat-lbl">CYBERWARE</div></div>
      </div>
      <div class="btn-row">
        <button class="primary-btn" id="end-retry">${victory ? 'PLAY ENDLESS OVERDRIVE' : 'RETRY SECTOR'}</button>
        <button class="ghost-btn" id="end-title">MAIN MENU</button>
      </div>
    `;
    document.getElementById('end-retry').onclick = () => (victory ? callbacks.onStartEndless() : callbacks.onRestart());
    document.getElementById('end-title').onclick = () => callbacks.onTitle();
  }
}
