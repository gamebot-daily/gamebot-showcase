# Steve's Games

A public showcase of hobby games I'm building and learning from, with help from Grok Bot and Grok Build.

**Live site:** [https://gamebot-daily.github.io/gamebot-showcase/](https://gamebot-daily.github.io/gamebot-showcase/)

## What's here

Playable HTML5 mobile games, each on its own page:

- [Abyss Angler 3D](https://gamebot-daily.github.io/gamebot-showcase/games/abyss-angler/?v=aa3-p4) – a Three.js descent through six ocean zones, with currents, lure skills, legendary reel fights, seafloor traps, a treasure dive, and a 3D journal
- [Tidekeeper](https://gamebot-daily.github.io/gamebot-showcase/games/tidekeeper/?v=tk-armada16) – sail four full-screen bays. In Harbor Shallows, chain your tides: a golden Echo holds the sea-gate while you run the vault, or fight through 8 Echo Armada levels plus Endless Reef. The tide still opens reefs, and gold still buys the next chart, faster sails, a bigger hold, and a shallower hull
- [Orbit Golf](https://gamebot-daily.github.io/gamebot-showcase/games/orbit-golf/) – space mini golf with planet gravity
- [Kagenawa](https://gamebot-daily.github.io/gamebot-showcase/games/kagenawa/) – ink-rope ninja swing platformer
- [Starlight Flippers](https://gamebot-daily.github.io/gamebot-showcase/games/starlight-flippers/) – art-deco neon pinball
- [Riverwright](https://gamebot-daily.github.io/gamebot-showcase/games/riverwright/) – terrain-sculpting water strategy
- [Crux](https://gamebot-daily.github.io/gamebot-showcase/games/crux/) – turn-based bouldering puzzle
- [Quench](https://gamebot-daily.github.io/gamebot-showcase/games/quench/) – a retro handheld light puzzle: flip a light and its neighbors, switch them all off. 50 levels, hints, par and stars, installable on iOS and Android
- [Hammer & House](https://gamebot-daily.github.io/gamebot-showcase/games/hammer-and-house/) – pocket curling vs AI

Plus screenshot pages (the apps themselves are not playable or downloadable here):

- [Little Buddy](https://gamebot-daily.github.io/gamebot-showcase/little-buddy.html) – a toddler chore companion for Android, with guided routines, a parent-approved star jar, and learning games for ages 3 to 7
- [VaultDial](https://gamebot-daily.github.io/gamebot-showcase/vaultdial.html) – a tactical blueprint heist game for Android: plan the job, sneak the floorplan, and crack the vault
- [The Static](https://gamebot-daily.github.io/gamebot-showcase/the-static.html) – a moody night-time narrative game I'm building in Godot. Act 1 is playable locally (cellar, flooded basement, diner, ridge). Act 2 is planned at Blackwood Lake

The source for Little Buddy, VaultDial, and The Static is private and is not in this repository.

## About this repo

This is a static site. GitHub Pages serves the `main` branch from the root folder. The daily games are self-contained HTML files. Nothing here is a product launch, just work I want to show.

These games are original work by Steve. Please don't re-upload them as your own.

## Mobile smoke tests (Playwright)

Cloud Agents and local dev can run a headless mobile-touch smoke pass over the playable games. The GitHub Pages site is unchanged; tests only spin up a temporary static server on your machine.

```bash
npm install
npx playwright install chromium   # first time only
npm test                          # all folders under games/ with game.html or index.html
npm test -- tidekeeper            # one or more slugs
npm test -- tidekeeper quench
```

The runner (`tests/run.mjs`) serves the repo root, opens each game in mobile Chromium (390×844, touch enabled, SwiftShader WebGL), and fails on `console.error`, uncaught errors, failed same-origin requests, HTTP ≥ 400, missing layout (visible canvas or main UI), or horizontal page overflow. Screenshots land in `test-artifacts/` (gitignored).

### Per-game `smoke.test.mjs`

Optional file: `games/<slug>/smoke.test.mjs`. Export a default async function:

```js
export async function run({ page, url, assert, screenshot }) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  // Use page.touchscreen.tap(x, y) for real touch input.
  await screenshot('my-game.png'); // saved under test-artifacts/
  assert.ok(true, 'optional custom checks');
}
```

If the file is absent, the harness taps a visible **Start** / **Play** button when present, waits briefly, and captures `test-artifacts/<slug>.png`. See `games/tidekeeper/smoke.test.mjs` for a full example.
