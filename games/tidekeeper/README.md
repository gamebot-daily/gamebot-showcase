# Tidekeeper

Sail four full-screen bays. Harbor Shallows (`tk-armada1`) starts from the mode menu: **Heist** (unchanged Sea-Chain puzzle) or **Echo Armada** (20-second combat loops).

The bay is about 180 by 220. Port is south, the crank buoy is mid-bay, and the sea-chain plus Harbor Vault sit in the far north. Two patrol gunboats cover different routes, so a clean run threads between them.

## Heist

Park on the crank buoy and tap **Next Tide**. The Echo holds the sea-chain while you sail through, grab the vault treasure, and beat the gunboats back to port. Two tides is a gold star, three silver, four bronze. A tide lasts about 55 seconds.

**Redo** drops only the tide you are on. **Reset** asks twice, then clears every Echo.

## Echo Armada

Each loop lasts **20 seconds** (countdown on the HUD). When it ends, your route becomes a golden Echo; up to **8** Echoes replay together and fire port/starboard broadsides. Five gunboats fight near port; sunk boats stay sunk across loops. Clear them all to win.

Cache: `tidekeeper-tk-armada1`.

### QA script

```bash
cd games/tidekeeper
npm install
npx playwright install chromium
npm run test:armada
```