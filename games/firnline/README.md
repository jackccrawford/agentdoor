# Firnline

A first-person alpine skiing prototype. One continuous run, with distance as the score. Carve to control speed, find a line through rocks and trees, and follow a run that bends and narrows as you descend.

Firnline uses Three.js, WebGL 2, and Vite. It is an independent game with a working title and an early approach to realistic rendering. It is ready for a hosted prototype review; further art, accessibility, and device-performance work remains before a commercial launch.

## Run locally

From a checkout of this repository:

```sh
npm ci --include=dev
npm run dev
```

Open [http://127.0.0.1:4190/](http://127.0.0.1:4190/). Use a browser with WebGL 2 and hardware acceleration available.

The deployment check used **Node.js 26.3.1 and npm 11.16.0**. The pinned Vite package requires Node `^20.19.0 || >=22.12.0`. Pin a maintained Node version in the build environment and use the committed `package-lock.json`. Development dependencies are required to build; Node is only needed at build time.

| Control                  | Action                                |
| ------------------------ | ------------------------------------- |
| Left/right arrows or A/D | Carve                                 |
| Down arrow, S, or Space  | Brake                                 |
| Up arrow or W            | Tuck                                  |
| P or Escape              | Pause/resume                          |
| Mouse                    | Hold on the slope and move left/right |
| Touch                    | Hold the steering or brake buttons    |

Sound starts off. Enable it with the Sound button. Graphics and camera-movement settings are available from the title screen.

## Build and preview

```sh
npm test
npm run build
npm run preview
```

The build produces `dist/`. The local production preview defaults to [http://127.0.0.1:4191/](http://127.0.0.1:4191/).

The dev and preview servers bind to loopback. Deploy the built files to a static web host; `vite preview` is a local verification tool, not the production service. See [Vite's static deployment guide](https://vite.dev/guide/static-deploy.html).

## Deploy

The application needs static hosting over HTTPS. There is no application server, database, API key, or required environment variable.

| Host setting                      | Value                       |
| --------------------------------- | --------------------------- |
| Project root                      | Repository root             |
| Framework preset, if requested    | Vite                        |
| Install command                   | `npm ci --include=dev`      |
| Build command                     | `npm test && npm run build` |
| Publish directory                 | `dist`                      |
| Public path                       | `/`                         |
| Application environment variables | None                        |

Choose the host, domain, and release commit in the deployment system. Hosting can use a private source repository. No provider-specific deployment configuration is committed yet.

### Paths and serving

Deploy the **entire contents of `dist/` at the domain root**. The loader requests `/assets/fir.glb` and `/assets/*.jpg`, fonts use `/assets/`, and the home link points to `/`.

A project subpath such as `/firnline/` requires changes to those paths as well as Vite's base setting. The current build is intended for a dedicated domain or subdomain at `/`.

Serve JavaScript, CSS, fonts, images, and the GLB with appropriate content types. Missing asset requests should return a real 404, rather than falling back to `index.html`. There are no additional client-side routes to rewrite. All gameplay assets are bundled and served from the same origin.

### Cache policy

| Files                                                                          | Suggested `Cache-Control`             |
| ------------------------------------------------------------------------------ | ------------------------------------- |
| `/` and `/index.html`                                                          | `no-cache`                            |
| Vite-generated JS/CSS with content hashes in their names                       | `public, max-age=31536000, immutable` |
| Fixed-name assets: `fir.glb`, snow/rock JPGs, fonts, credits, and license text | `no-cache`                            |

`no-cache` permits storage but requires revalidation. **Do not apply immutable caching to all of `/assets/`**: the model and textures keep their filenames when their contents change.

Publish HTML and assets together as one release. Keep the previous complete artifact available for rollback. When replacing a release, ensure fixed-name assets revalidate through the CDN. If the host removes old hashed bundles immediately, verify that open tabs and subsequent reloads still work during promotion.

## Release checks

Run these against the hosted staging URL before promotion:

- The title screen, snow, rocks, trees, fonts, and ski tips load. There are no failed asset requests or uncaught browser errors.
- Arrow keys/A-D steer in both directions. Releasing a turn returns toward the fall line. Braking slows the skier, and releasing the brake allows acceleration, including after stopping in deep snow.
- Continue beyond the opening and across several 320-meter terrain sections. Check bends, narrowing paths, obstacle visibility, and rendering hitches.
- Hitting a rock or tree ends the run. **Go again** starts at zero and accepts controls immediately.
- P/Escape, the Pause button, and switching away from the tab pause play. Distance stays fixed while paused, and resuming restores input.
- A new longest completed run remains after reload on the same origin. Confirm that the best-run display and speeds use meters and km/h respectively.
- Sound toggles correctly. Check the graphics options, reduced camera movement, touch controls, and rotation on the target devices.

Validate the browsers and actual phones intended for release. A resized desktop viewport does not establish mobile GPU performance.

### Verified baseline

The first playable baseline is commit `4c54655143e3ba79429fc5961d1e74eec2c3d5ba` on `codex/first-descent`.

A clean checkout was verified on **2026-09-05** with the toolchain above: `npm ci --include=dev`, all eight physics/course tests, and `npm run build` passed. The production preview served all 12 output files byte-for-byte. Local browser checks covered loading, pause, frozen distance, crash, and retry. Hosted staging and target-device checks remain part of the deployment handoff.

Vite currently reports a bundle-size warning: the main JavaScript bundle is about 660 KB minified, around 172 KB gzipped. Bundled models, textures, and fonts total about 13 MB before transfer compression. The build succeeds, but download time and GPU performance still need measurement on the release targets.

## Rollback

Promote the previous **complete `dist/` artifact**, including its HTML, hashed bundles, and fixed-name assets. Use the same cache revalidation/purge procedure as a forward deployment, then repeat the loading, control, and restart checks.

If the prior artifact is unavailable, rebuild its recorded commit with the matching lockfile and build toolchain in a separate checkout. Avoid changing a working development checkout to perform rollback. There are no server-side migrations or application data stores to restore.

Keep the public origin stable if local score continuity matters. Scores are scoped to the browser and origin; moving to another domain, scheme, or port does not transfer them.

## Data and current limits

The game stores a best run in browser `localStorage` under `firnline.best.v1`:

```json
{ "distance": 119, "topSpeed": 52 }
```

`distance` is whole meters; `topSpeed` is the top km/h from that same best-distance run. A record is written when a crash ends a run that exceeds the previous best distance. Active runs and settings are held in memory. Clearing site data removes the record, and storage failures do not prevent play.

There are no accounts, shared leaderboard, purchases, analytics calls, or score uploads in the application. Browser records can be edited locally and are unsuitable as trusted competitive scores. Any future shared leaderboard will need its own validation and data design.

Physics is a game simulation of gravity, drag, carving, and braking. The mountain is procedural, with recycled terrain sections and distance-based tree detail. Rendering, long-session profiling, accessibility, and a broader device matrix are ongoing prototype work. WebGL context-loss recovery has not been verified on target devices.

## Source layout

| Path                          | Purpose                                                                |
| ----------------------------- | ---------------------------------------------------------------------- |
| `src/main.js`                 | Input, menus, game states, fixed-step loop, and local best run         |
| `src/course.js`               | Deterministic terrain, path width, bends, and obstacles                |
| `src/physics.js`              | Slope-aware movement and swept collision detection                     |
| `src/world.js`                | Three.js scene, terrain recycling, tree detail, skis, and snow effects |
| `src/audio.js`                | Procedural wind and carving audio                                      |
| `src/style.css`, `index.html` | Interface and responsive controls                                      |
| `test/physics.test.js`        | Course and physics regression checks                                   |
| `public/assets/`              | Bundled models, textures, fonts, and attribution                       |

### Optional asset preparation

Normal builds use the committed `public/assets/fir.glb`. They do not download models from an external service.

To regenerate the fir asset, download the **1K glTF version of Fir Sapling Medium** and all of its referenced files from the asset source below. Keep its relative file structure, then run from the repository root:

```sh
node scripts/prepare-tree.mjs /path/to/fir_sapling_medium_1k.gltf
```

The script selects one variant, creates near/far geometry, and overwrites `public/assets/fir.glb`. Review the result in-game before committing it. Raw source models are not required by CI or the deployed site.

## Assets and licensing

| Asset                                 | Source                                                                        | License                   |
| ------------------------------------- | ----------------------------------------------------------------------------- | ------------------------- |
| Snow surfaces                         | [Snow 02 — Poly Haven](https://polyhaven.com/a/snow_02)                       | CC0-1.0                   |
| Rock surfaces                         | [Rock Boulder Dry — Poly Haven](https://polyhaven.com/a/rock_boulder_dry)     | CC0-1.0                   |
| Fir model, simplified and snow-shaded | [Fir Sapling Medium — Poly Haven](https://polyhaven.com/a/fir_sapling_medium) | CC0-1.0                   |
| Barlow / Barlow Condensed             | [Jeremy Tribby's Barlow fonts](https://github.com/jpt/barlow)                 | SIL Open Font License 1.1 |

See [asset credits](public/assets/credits.json), the bundled [font license](public/assets/OFL.txt), and [Poly Haven's asset license](https://polyhaven.com/license). Dependency licenses remain applicable to their respective packages.

**The license for the original game code is undecided.** There is currently no project-level `LICENSE` file. The asset licenses above apply to those assets, not to the original game code. Making the repository visible publicly is a separate decision from selecting an open-source license; see [GitHub's repository licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository).

Before changing repository visibility, review the intended code license, bundled asset notices, and commit-author identity. The `private: true` field in `package.json` prevents npm publication; it does not control Git hosting visibility.
