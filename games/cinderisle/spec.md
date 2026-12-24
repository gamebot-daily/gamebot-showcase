# CINDERISLE V1 Game Spec

Status: approved by Steve on Dec 24, 2026 (spec + angled 3/4 diorama mockup).
Approved mockup: /workspace/cinderisle/mockup-angled-390x844.png (play screen, 390x844)
Visual checklist: /workspace/cinderisle/visual-checklist.md
Planned home: gamebot-daily/gamebot-showcase, games/cinderisle/ (single prototype branch until phone-approved).

Pitch: You are the volcano of a small island. The sea keeps eating the coast. You erupt to push new land into the sea, and the same lava can bury the villages you are trying to save.

## 1. Engine and controls

- Engine: stylized **Three.js 3D miniature diorama** (vendored locally, no CDN) over the existing **2D grid simulation** (pressure, cracks, bleed, burst, lava flow, ridges, basalt new land, sea erosion, village burial, timer, win/lose). Adults, mobile touch first. No 3D physics engine.
- View: **elevated 3/4 angled diorama** (~45-50 degree camera elevation, fov ~38) with **90-degree camera orbit** via a bottom-left circular rotate button (4 views: 0, 90, 180, 270 degrees, smoothly animated). The island and volcano stay upright; the camera orbits. Touch/pointer is raycast onto the island plane so aiming stays accurate from every angle. Why: gives real silhouettes for the sculpted volcano cone, terraced slopes, coastal cliffs, and cottages while keeping one-thumb drag-to-aim clean and unobstructed.
- Viewports: target 390x844 portrait. Also must work at 360x740. Landscape 844x390: the island sits centered and fully visible, HUD stays on top, pressure meter on the right edge, rotate button bottom-left. Portrait is the main layout.
- Minimum tap size: 44x44 CSS px for every tappable thing, including cracks, mute button, and rotate button.

One thumb controls:
- **Touch down** anywhere on the play area (not on a crack, not on the HUD, not on the rotate button): aiming starts. A dotted amber line with an arrow tip runs from the crater toward your finger in the current rotated view.
- **Drag**: the aim line follows your finger's direction from the crater. You can drag anywhere; the finger does not need to be on the crater.
- **Hold**: keep your finger down while pressure rises. The pressure decides how far the flow will go. The line's length and brightness show reach.
- **Release**: erupt from the crater along the aim line. Lifting the finger is the only way to fire the crater.
- **Bleed a crack**: tap a warning crack (touch and lift within 0.3 s, moving less than 12 px). The crack vents right away and sends a short flow down that flank, where the crack points, not where you aimed. Pressure drops by 40.
- **Bleed while aiming**: if you are holding an aim and slide your finger onto a crack, the crack highlights. Release there to bleed it instead of firing the crater.
- **Rotate view**: tap the bottom-left circular rotate button (44x44 CSS px) to snap-rotate the island 90 degrees so you can inspect and aim cleanly at any flank.
- Touch down on a crack and drag more than 12 px away: treated as a normal crater aim, no bleed.
- Cancel: there is no cancel. Every release fires something. This keeps it to one decision per touch.

## 2. Art and presentation

- Style: elevated 3/4 stylized miniature diorama (inspired by Bad North, Dorfromantik, Townscaper). Crisp directional upper-left sunlight, beveled rock facets, layered coastal cliffs, terraced slopes, and high craft (never flat or primitive).
- Palette:
  - Sea: deep teal-to-indigo ocean with turquoise shallows and crisp white scalloped surf foam along every coast.
  - Slopes: rich mossy and olive green terraced slopes; rocky/sandy coastal cliffs.
  - Volcano: sculpted dark charcoal rock cone with terraced ridges, glowing orange-gold magma caldera, and subtle rising smoke wisps.
  - Lava: bright molten orange with a yellow core and dark cooling crust edges. Glowing means hot and moving.
  - New land: jagged matte black basalt plates. Matte means cooled and solid. White steam plume where lava meets the sea.
  - Crack warning: jagged glowing orange split on the flank with a clean orange chevron warning badge above it.
  - Village: miniature stone-and-timber cottages with pitched terracotta/timber roofs, small wooden docks, and warm golden lit windows/lanterns. Lit means safe; a buried village goes dark grey with lanterns out.
  - Aim line: bright dotted amber line with an amber arrow tip.
- Readability at phone size: lava, cracks, aim line, and village lanterns are the only bright warm accents, so danger reads instantly against cool teal sea and green slopes.

## 3. The 60-second core loop

- **Every 5 to 10 seconds** pressure climbs into the decision zone. You drag to aim, hold, and release to erupt, or tap a crack to bleed.
- **Risk and reward**: an early release (low pressure) is short and easy to aim, and cools on land into a ridge. A long hold makes a long, fast flow that crosses the coast to make new land, but past the CRACK line (65%) the mountain shakes and a crack opens on a flank, often near a village. Bleed the crack to stay safe and lose most of the blast, or hold for a sea-reaching eruption and risk a flank burst through a village.
- **The island remembers (V1)**: lava that reaches the sea cools into black basalt new land. A fast high-pressure flow makes a narrow tongue. A slow low-pressure flow that stops on land piles into a ridge that later flows split around or are blocked by. The sea eats thin new land (tongues) twice as fast as old land, so land you made can wash away unless you feed it again.
- **Why minute 5 is deeper than minute 1**:
  - Minute 1: smooth slopes, no ridges, no new land. You learn aim, hold, release, and rotate, and reach the sea easily.
  - Minute 3: first ridges and tongues change where flows go. Cracks start opening on flanks.
  - Minute 5: the sea has taken beaches, tongues you made are thinning, and ridges split your flows. You aim to bounce flows around your own ridges, choose which coast to feed, and handle cracks near villages that now sit close to the shore.
- One screen, one island. No levels, no chapters.

V1 scope choice:
- **In V1**: pressure loop, aim, 90-degree snap rotation, cracks and bleeding, new land from lava meeting sea, tongues and ridges, ridges steering later flows, sea erosion (faster on thin new land), 2 villages.
- **Parking List**: ash and ash bridges, village migration onto new land, fields, quiet-time events.

## 4. One unforgettable moment

Around minute 4, the west beach is almost gone and the west village sits on a narrow strip below the left flank. Pressure passes CRACK and a crack opens on that same left flank, above the village, glowing with its warning badge. Instead of bleeding it, you aim the crater to the southeast, hold, and release through the crater. The main flow runs down, hits an old ridge, splits around it, and pours into the sea on both sides of the black shelf on the lower right. Steam covers the lower coast for about 2 seconds. When it clears, the shelf is still there, two new arms of black land have closed around a small bay, the west crack has gone quiet because the eruption dropped the pressure, and the west village's lanterns are still lit.

## 5. Layout limits (390x844 portrait)

- Safe areas: respect env(safe-area-inset-*). Keep all HUD at least 8 px inside the safe area.
- **Top HUD bar**: sleek dark-translucent rounded bar, one row, height 44 px, top at safe area + 8 px, side margins 12 px.
  - Left: "CINDERISLE", longest label 10 characters.
  - Center: timer "5:00" counting down, longest 4 characters.
  - Right: "Land 100%", longest 9 characters. Then a mute button 44x44.
  - No wrapping, no clipping.
- **Pressure meter**: vertical glass tube on the right edge, ~22-24 px wide, ~240-280 px tall, right margin 12 px plus room for tick labels, vertically centered on the island. Tick labels "MAX" (near top) and "CRACK" (at 65%), each under 6 characters, 11 px text, to the right of the tube. "PRESSURE" label under the tube. Never covers land that holds a village or a crack.
- **Rotate button**: bottom-left, circular dark-translucent button with crisp rotate-arrows icon, at least 44x44 CSS px, bottom at safe area + 16 px, left at safe area + 14 px.
- **Hint pill**: bottom center, one line, "Drag to aim. Hold. Release to erupt." (33 characters), height 40 px max, bottom at safe area + 16 px, clear of the bottom-left rotate button. Hides after the first eruption. When a crack first appears, it shows once: "Tap the crack to bleed pressure." (32 characters).
- **Warning badge** above a crack: ~28-32 px, does not cover the village or the crater.
- **End card** (win or lose): centered, max width min(340 px, 92vw), "Play again" button at least 48 px tall.
- **Non-overlap rules**: HUD bar, meter, rotate button, hint pill, and end card never overlap each other. The island's right edge stays left of the meter. Nothing tappable is smaller than 44x44. Villages are never drawn under the HUD.
- Landscape 844x390: HUD bar stays 44 px, meter on right edge, rotate button bottom-left, hint pill bottom-center, island scaled to fit cleanly between them.

## 6. Session end and starting tuning

Session: one 5:00 run.
- **Win**: timer reaches 0:00 with at least 1 village still standing.
- **Lose**: both villages buried by lava, or Land falls below 40%.
- Score on the end card: Land % and villages saved. Best score saved on the device.

Starting values (tuning proposal, to adjust after Steve's phone test):
- Pressure: 0 to 100. Rises on its own at 7 per second, so 0 to 100 takes about 14 s. After any eruption or bleed, pressure starts again from what is left.
- Crack warning: at pressure 65 a crack appears on a flank, showing for at least 3 s before it can burst.
- Burst: if pressure reaches 100 while a crack is open, the crack bursts on its own down its flank. If pressure reaches 100 with no crack open, the crater overflows in a random direction.
- Bleed: tap a crack to vent, pressure drops by 40, flow from the crack is short (about 90 px in world space) and goes down that flank.
- Flow reach from the crater, measured in island world space (island radius from crater to coast is about 150 world units):
  - Release under pressure 30: about 70 units, slow and thick, stops on land and piles a ridge.
  - Pressure 30 to 64: about 120 units, may reach the beach.
  - Pressure 65 to 89: about 180 units, crosses the beach into the sea if aimed at the coast.
  - Pressure 90 to 100: about 220 units, fast, but a crack is open and may burst.
- Flow width: high-pressure flow 10 units (narrow tongue), low-pressure flow 22 units (ridge).
- New land: each time lava enters the sea it adds land; a sea-reaching eruption adds about 2 to 4% Land.
- Sea erosion: Land drops 0.25% every 3 s on old coast, and thin new land (tongues) loses tiles twice as fast. Ridges and wide shelves erode at the normal rate.
- Start: Land 100%, 2 villages (west slope and southeast slope), pressure 0.
- Lava touching a village tile buries it.

## 7. Done-List (V1, pass/fail)

1. Loads at 390x844 with 0 console, page or network errors, and the play screen matches the approved angled 3/4 diorama mockup and visual checklist.
2. Drag aims, hold shows reach, release erupts from the crater in the aimed direction, all with real touch events and one thumb; tapping the bottom-left rotate button snap-rotates the island 90 degrees cleanly and aiming stays accurate in every rotation.
3. Pressure rises on its own; past 65 a warning crack appears on a flank; tapping the crack bleeds it and drops pressure by 40; reaching 100 with an open crack bursts it down its flank.
4. Lava that reaches the sea makes black basalt new land with steam; a low-pressure flow that stops on land makes a ridge that later flows go around.
5. The sea shrinks the coast over time, and thin new land shrinks faster than old land.
6. A village touched by lava is buried; the run ends in a win at 5:00 with a village standing, or a loss when both villages are buried or Land drops below 40%; Play again restarts cleanly.
7. HUD, meter, rotate button, hint pill, and end card follow the layout limits with no overlap or clipping at 390x844, 360x740, and 844x390.
8. The repo's reusable npm test harness passes with real touch events, and a preview of the exact commit plus a first-60-seconds touch capture is ready for Steve's phone test.

Fun and depth checks (pass/fail, answered by Steve on his phone):
- Did you ever choose to hold past the CRACK line on purpose?
- Did a ridge or tongue you made change where a later flow went?
- Did the unforgettable moment happen, or come close, in a normal run?

## 8. Parking List

- Ash after big blasts, ash smothering fields, ash cooling lava into bridges.
- Villages moving onto fresh flat land you made.
- More islands, larger island, chapters.
- Sound and music beyond simple eruption and steam sounds.
- Landscape polish beyond fitting the screen.
- Best-score sharing, daily island seeds.
- Shop, stars, unlocks: none, by design.