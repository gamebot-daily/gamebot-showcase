# Tidekeeper

Sail full-screen 3D archipelago bays (`tk-prime18`): **PLAY** drops you into the 12-mission Campaign (Echo Armada 1–8 + Heist 1–4), **MISSIONS** opens the full mode drawer, and **DRYDOCK** spends Salvage Coins on permanent ship upgrades. Arcade: **Endless Reef**, **Daily Reef** (UTC seed + streak), and **Speedrun Gauntlet**.

## Heist Scenarios (1–4)

Chain your tides: each **Next Tide** banks your route as a golden Echo that replays your steering, cannons, wake boosts, and **Smoke Screens**. Hold the crank buoy(s) to lower the sea-chain gate, raid the northern vault, and sprint back to Port.

1. **Harbor Vault** – classic single-crank sea-chain heist (2 tides = Gold)
2. **Twin-Crank Strait** – golden bay requiring **both** West & East crank buoys held simultaneously (3 tides = Gold)
3. **Tidewall Vault** – overcast tidal causeway opens a center high-water shortcut mid-heist (2 tides = Gold)
4. **Lantern Run** – dusk lighthouse-beam maze with dual cranks & 4 patrols (3 tides = Gold)

## New Tactical Features
- **Smoke Screen (`E` / `Q` or Smoke button):** Drops a 4.5s billowing smoke cloud (`11s` cooldown) that hides you and your Echoes from gunboat lock-on. **Your Echoes replay your smoke drops on later loops!**
- **Heist Echo Wakes:** Draft behind your previous tides' golden wakes for a speed boost.

## Echo Armada (Levels 1–8)

Each loop lasts **20 seconds**. Your route becomes a golden Echo (up to 8) laying boost wakes and firing broadsides. Sunk gunboats and Signal Beacons stay cleared across loops.

1. **Harbor Shallows** – 5 gunboats in three depth bands
2. **Iron Strait** – 7 gunboats; clearing unlocks Boost Ramming
3. **Beacon Shoals** – 8 gunboats + 2 healing Signal Beacons
4. **Tidewall Causeway** – tidal barrier opens on high-water windows
5. **Ironclad Atoll** – armored hulls requiring Wake Boost Ramming to crack
6. **Twin Sluices** – dual tidal gates & beacons
7. **Lantern Labyrinth** – tight sea-arch channels & armor
8. **Dreadnought Reach** – full tidal fortress finale

## Arcade Modes
- **Endless Reef:** Escalating waves with persistent best score and wave tracking.
- **Speedrun Gauntlet:** Continuous 3-stage boss rush (**Harbor Shallows → Beacon Shoals → Dreadnought Reach**) with a live split timer and persistent fastest-clear record.

Cache: `tidekeeper-tk-prime18`. CrazyGames standalone zip: `npm run package:tidekeeper-cg`.

### QA script

```bash
cd games/tidekeeper
npm install
npx playwright install chromium
npm run test:armada
```