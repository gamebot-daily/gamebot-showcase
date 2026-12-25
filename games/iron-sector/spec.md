# IRON SECTOR V1.1 — Combined Arms + Supply Management

## V1.1 additions
- **TNK** friendly tank + **E-TNK** enemy patrol tank (armor, hull-down on ridge).
- **ARTY** (22s CD) tap strike; **AIR** (32s CD) drag corridor CAS.
- **SUPPLY** custom HQ→drop route; **2** irreplaceable friendly supply trucks; **TRUCKS HOLD/ROLL**.

# IRON SECTOR V1 — Tactical RTS Core Loop

Phone-first portrait tactical sector (390×844, also 360×740 and landscape 844×390). Single-screen valley, no pan/zoom.

## Objective
1. **DESTROY HUB** — Northern mortar/drone hub (fog-hidden until spotted).
2. **EXTRACT SOUTH** — Move ≥1 surviving squad south of the central ridge.

## Squads (friendly, irreplaceable)
| Squad | Size | Notes |
|-------|------|-------|
| 1st Rifle | 5 | Sturdy in cover, medium range |
| 2nd Rifle | 5 | Mobile flanker |
| Recon | 3 | Fast, wide vision, woods stealth, truck ambush bonus |

## Systems
- **Cover / defilade:** Ridge, woods, ruins, trenches — 70% DR, `COVER` pill; exposed → `PINNED` under fire.
- **Fog of war:** LOS blocked by ridge and dense woods; muzzle flashes + `?` ghosts on hidden fire.
- **Supply:** Friendly trucks ~16s (Main/Back road); enemy ~14s (East Highway). Truck kills starve enemies (`NO AMMO` ~15–20s).
- **Trench:** 3 charges, max 3 active polylines; `TRENCH` draw mode.

## Debug
`window.__IRON_SECTOR__` — snapshot, `setTimeScale`, `getSquadScreenPos`, `getHubScreenPos`, `getEnemyTruckScreenPos`.

## Test
`npm run test:iron-sector`