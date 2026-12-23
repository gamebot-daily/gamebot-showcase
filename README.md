# Steve's Games

A public showcase of hobby games I'm building and learning from, with help from Grok Bot and Grok Build.

**Live site:** [https://gamebot-daily.github.io/gamebot-showcase/](https://gamebot-daily.github.io/gamebot-showcase/)

## What's here

Playable HTML5 mobile games, each on its own page:

- [Abyss Angler 3D](https://gamebot-daily.github.io/gamebot-showcase/games/abyss-angler/?v=aa3-p4) – a Three.js descent through six ocean zones, with currents, lure skills, legendary reel fights, seafloor traps, a treasure dive, and a 3D journal
- [Tidekeeper](https://gamebot-daily.github.io/gamebot-showcase/games/tidekeeper/?v=tk-armada17) – sail full-screen 3D bays across 4 time-loop Heist scenarios (dual-crank sync, tidal causeways, dusk labyrinths), an 8-level Echo Armada campaign, Endless Reef, and Speedrun Gauntlet, complete with Echo wakes and Smoke Screen stealth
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

Optional `harness` argument (when `games/<slug>/harness.config.json` exists):

```js
export async function run({ page, url, assert, screenshot, harness }) {
  // ... your smoke flow ...
  if (harness) await harness.runVisualChecks(page, assert);
}
```

### Opt-in visual / clarity checks (`harness.config.json`)

New checks are **off by default**. A game opts in by adding:

1. `games/<slug>/harness.config.json` — enable checks and tune thresholds.
2. `games/<slug>/harness-probes.mjs` (optional) — scene setup, touch capture driver, named `setup` hooks.
3. `games/<slug>/harness-baselines/*.png` — committed screenshot baselines (create with `--update-baselines`).

| Check | What it measures |
|--------|------------------|
| `hpPipAlignment` | Legacy single-pose pip check (superseded by `ghostlineHelipad` on GHOSTLINE). |
| `ghostlineHelipad` | Sector 1 helipad bundle: live AI tick HP pip alignment (390×844), material/screen character readability, floor palette scan, turret column silhouette + mesh aspect, orange playfield scan. Thresholds in `tests/lib/ghostline-harness-calibration.json`. |
| `minCharacterScreenHeight` | Minimum projected body height in px at the default phone viewport. |
| `characterFloorBrightness` | WebGL luma sample at character vs nearby floor (catches glowing-white / near-black blobs). |
| `clarityGuide` | Within the first N seconds, goal/guide selectors visible for at least `minTotalMs`. |
| `screenshotBaseline` | Playwright screenshot diff vs committed PNGs (`pixelmatch`; update only with `--update-baselines`). GHOSTLINE baseline pass/fail is **disabled** until approved mockup-v3 is committed. |

Audit GHOSTLINE harness metrics without full `npm test`:

```bash
node scripts/run-ghostline-harness-audit.mjs /path/to/checkout   # e.g. PR #62 worktree at 69fa46d
```

```bash
npm test -- ghostline
npm test -- --update-baselines ghostline   # refresh baselines deliberately
```

**GHOSTLINE** ships with a sample config; other games pass unchanged until they add one.

### Touch gameplay capture (artifact)

Record ~60s of real touch input plus a frame strip and WebM (when enabled in `harness.config.json`):

```bash
npm test -- --capture=60 ghostline
# or: npm run test:capture -- ghostline
```

Outputs under `test-artifacts/`: `<slug>-capture-60s.webm`, `<slug>-capture-frames/`, `<slug>-capture-final.png`.

### Branch / commit previews (GitHub Pages)

Each push to a **non-`main`** branch can publish a static preview of **that commit** under:

`https://gamebot-daily.github.io/gamebot-showcase/previews/<sanitized-branch>/`

Workflow: [`.github/workflows/pages-preview.yml`](.github/workflows/pages-preview.yml). It checks out `main` for the live site tree, copies the branch into `previews/<branch>/`, and deploys via GitHub Actions.

**Repo setting required:** GitHub → Settings → Pages → **Build and deployment → Source: GitHub Actions** (not “Deploy from branch `main`” alone). Until that is enabled, previews will not appear. On each feature-branch push, [`pages-preview.yml`](.github/workflows/pages-preview.yml) builds the merged site tree and uploads a CI artifact; run that workflow **manually** (*workflow_dispatch*, job `publish`) after Pages Actions is enabled to deploy. Use [`pages-main.yml`](.github/workflows/pages-main.yml) for `main`. Each preview deploy uploads `main` plus `previews/<branch>/`; re-push a branch to rebuild, then dispatch `publish` to refresh hosting.

Local helper:

```bash
npm run preview:url
```

Shows the preview URL for your current branch and commit. Each preview folder includes `.preview-commit` with the deployed SHA.

**Note:** If you previously relied on a third-party host (for example Surge) with sign-in on the build machine, that path is not required for these previews—only the GitHub Actions + Pages configuration above.
