# Tidekeeper

Sail full-screen 3D archipelago bays (`tk-armada16`) from the mode menu: **Heist** (Sea-Chain vault puzzle), **Echo Armada** (an 8-level 20-second combat-loop campaign), and **Endless** (escalating waves with saved high scores).

## Heist · Harbor Vault

Park on the crank buoy and tap **Next Tide**. Your golden Echo holds the sea-chain open while you sail through, grab the vault treasure, and beat the patrol gunboats back to port. Two tides earns a Gold Star, three Silver, four Bronze (best star saved locally).

**Redo** drops only the tide you are on. **Reset** asks twice, then clears every Echo.

## Echo Armada (Levels 1–8)

Each loop lasts **20 seconds** (countdown on the HUD). When it ends, your route becomes a golden Echo; up to **8** Echoes replay together, lay boost wakes, and fire port/starboard broadsides. Sunk gunboats and Signal Beacons stay cleared across loops.

1. **Harbor Shallows** – 5 gunboats in three depth bands
2. **Iron Strait** – 7 gunboats; clearing unlocks Boost Ramming
3. **Beacon Shoals** – 8 gunboats + 2 healing Signal Beacons
4. **Tidewall Causeway** – tidal barrier opens on high-water windows
5. **Ironclad Atoll** – armored hulls requiring Wake Boost Ramming to crack
6. **Twin Sluices** – dual tidal gates & beacons
7. **Lantern Labyrinth** – tight sea-arch channels & armor
8. **Dreadnought Reach** – full tidal fortress finale

Best loop counts are saved per level and shown on the mode menu.

## Endless Reef

Survive escalating waves of gunboats and beacons with persistent best score and best wave tracking.

Cache: `tidekeeper-tk-armada16`.

### QA script

```bash
cd games/tidekeeper
npm install
npx playwright install chromium
npm run test:armada
```