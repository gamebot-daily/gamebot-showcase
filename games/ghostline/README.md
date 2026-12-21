# GHOSTLINE 3D: OVERDRIVE

A modular **Vite + Three.js** neo-noir kinetic stealth-action heist game featuring **Elemental Plasma Wires**, **Geometric Vector Snaps**, **Time-Echo & Phase-Swap**, **100% Speed Action Replays**, **10 Handcrafted Sectors**, a **6-Tier Branching Corporate Tower**, and **Endless Overdrive**.

## Quick Start

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Controls

| Input | Action |
| :--- | :--- |
| **Drag on Floor** | Slingshot aim (engages Chrono Bullet-Time) & release to Dash |
| **Tap / Click Floor** | Instant directional Dash |
| **WASD / Arrow Keys** | Tactical movement |
| **Space / Shift** | Hold Chrono Bullet-Time |
| **R / ECHO Button** | **1st Press:** Deploy **Time-Echo** (replays last dashes & lays synced Plasma Wire)<br>**2nd Press (while live):** **Phase-Swap** teleport to Echo position |
| **E / Right-Click** | EMP Pulse (stuns enemies, strips shields, disrupts locks) |
| **Q / WEB Button** | Toggle Auto-Snap vs. Manual Web-Weave mode |
| **F / SNAP Button** | Detonate tensioned Manual Web polygons |
| **C / CAM Button** | Cycle camera presets (`ACTION`, `CLOSE`, `WIDE`) |
| **Mouse Wheel / ±** | Continuous tactical zoom (`0.7x` – `1.5x`) |

## New Mechanics & Content

* **Time-Echo & Phase-Swap (`src/systems/EchoSystem.js`):** Every dash is buffered into a temporal ring. Triggering **Time-Echo** spawns a violet holographic clone that replays your last 2–3 dash segments, slicing hostiles and laying live Plasma Wire that merges directly into your `WireSystem` anchor graph for giant **Co-Op Echo Snaps**. Press `R` again while the clone is active to **Phase-Swap** across laser gates, sniper beams, or rooftop drops.
* **10 Handcrafted Sectors + 6-Tier Corporate Tower (`src/config/levels.js`):**
  1. *Skyline Helipad* — Rooftop infiltration & Gravity Kills
  2. *Obsidian Atrium* — Wide Vector Snaps & Cryo Conduits
  3. *Echo Corridor* — Twin laser-split halls designed for Time-Echo & Phase-Swap
  4. *Cryo-Vault 09* — Blade Parry, Power Nodes & Laser Gates
  5. *High-Voltage Server Farm* — Volt Servers, Wire-Cutters & Locked Data Vault
  6. *Maglev Skybridge* — Dual open-edge glass railings & Link-Twins
  7. *Security Command Hub* — Dual Alarm Relays; clearing weakens ARCHON-IX
  8. *Executive Glass Garden* — Shatterable glass conservatory & Cryo+Volt combos
  9. *Black-Market Ripperdoc* — Credit shop for Cyberware & shield/capacitor upgrades
  10. *Orbital Penthouse Sanctum* — **ARCHON-IX** 2-Phase Mech Boss
* **Real Post-Processing (`src/core/SceneManager.js`):** True `EffectComposer` with `UnrealBloomPass` and a custom GLSL `NoirPostShader` (bullet-time cyan desaturation warp, hitstop chromatic aberration split, vignette) with automatic fallback.

## Project Structure

```text
src/
├── main.js                # Entry point & bootstrap
├── styles.css             # Neo-noir HUD, minimap, CRT replay & tower map styles
├── config/
│   ├── constants.js       # Tuning values, colors, camera presets
│   ├── cyberware.js       # 10 build-defining Cyberware mods
│   └── levels.js          # 10 handcrafted sectors, 6-tier Tower Map & Endless generator
├── audio/
│   └── SoundEngine.js     # Layered Web Audio synthwave + low-pass bullet-time DSP
├── systems/
│   ├── Collision.js       # AABB, raycast, segment intersection & polygon math
│   ├── WireSystem.js      # Elemental Plasma Wires, Vector Snap solver & Web-Weave
│   ├── EchoSystem.js      # Time-Echo path recorder, clone playback & Phase-Swap
│   └── ReplaySystem.js    # Frame recorder & 100% speed cinematic VHS Action Replay
├── entities/
│   ├── MeshFactory.js     # Procedural PBR textures & articulated 3D entity rigs
│   └── EnemyAI.js         # AI for 7 enemy archetypes + ARCHON-IX boss
├── core/
│   ├── SceneManager.js    # Three.js WebGL2, Bloom/GLSL shaders, skyline, rain, camera
│   └── GameEngine.js      # Master loop, input, combat, billiards, parry & progression
└── ui/
    ├── HUD.js             # Diegetic HUD, Style Rank, alarm countdown & edge chevrons
    ├── Minimap.js         # Real-time 2D radar minimap
    └── Overlays.js        # Title, Sector Select, Tower Map, Ripperdoc & Cyberware draft
```
