# Minecart

A brake-only physics game: a mine cart rolls down a generated track on inertia and the player
can only brake. Built on LittleJS 1.31 with its Box2D plugin, TypeScript, Vite, and shipped as a
PWA. UI languages are Czech and English.

## Commands

| Command        | What it does                                                     |
| -------------- | ---------------------------------------------------------------- |
| `pnpm dev`     | Dev server on http://localhost:5173, also reachable from the LAN |
| `pnpm check`   | Type-check, lint, format check, unit tests                       |
| `pnpm test`    | Vitest, pure modules only                                        |
| `pnpm build`   | Type-check and production build into `dist/`                     |
| `pnpm preview` | Serve the production build with the service worker               |
| `pnpm icons`   | Regenerate PWA icons from `public/favicon.svg`                   |

Run `pnpm check` before finishing a change.

## LittleJS

- Import from `littlejsengine` (ESM). The API reference that matches the installed version is
  `node_modules/littlejsengine/REFERENCE.md`, with `FAQ.md` next to it. Read the relevant section
  before using an engine API. The engine changes fast and memory of older versions is wrong.
- The official Claude Code plugin `littlejs@littlejs-ai` is declared in `.claude/settings.json`.
  Its skills assume the global script build, so in this project keep ESM imports and treat the
  bundled reference above as the source of truth.
- Rendering is Canvas2D only (`setGLEnable(false)`). Draw world geometry through `worldSpace()`
  in `src/render/canvas.ts`: meters, y up. HUD code draws in CSS pixels.
- Units: meters and seconds. Box2D velocities are per second, `ParticleEmitter` speeds are per
  frame, engine angles are clockwise, draw sizes are diameters.
- Box2D bodies, fixtures and joints cannot be created inside contact callbacks. Set a flag there
  and act in the next update, as `Cart.pendingCrash` does.
- The Box2D WASM files are served and emitted by the `box2dAssets` plugin in `vite.config.ts`.
  `index.html` loads `box2d.wasm.js` as a classic script on purpose.

## Layout

- `src/core`: math, seeded RNG, safe-area insets. No engine imports.
- `src/track`: `generator.ts` builds the track from a seed, `track.ts` streams it into Box2D.
- `src/cart`: `stats.ts` maps upgrade levels to physics, `cart.ts` is the Box2D cart,
  `ragdoll.ts` the rider after a crash, `cartRenderer.ts` the drawing.
- `src/environments`: palette, gravity and track tuning per environment. Only `meadow` exists.
- `src/progression`: save format, economy, storage adapter.
- `src/game`: `session.ts` is one run, `game.ts` the phase machine and UI wiring.
- `src/render`, `src/ui`, `src/audio`, `src/i18n`: drawing, LittleJS UI screens, ZzFX sounds, texts.
- `src/dev.ts`: dev-only tools, loaded only by the dev server.

## Rules that keep the project extensible

- `core`, `track/generator.ts`, `track/reference.ts`, `cart/stats.ts` and `progression` (except
  `storage.ts`) stay free of engine imports so they run in Vitest under Node.
- The generator must stay deterministic for a seed. It regulates the track against a reference
  cart: slope keeps the reference speed in a band, hazards cap it, and every capped hazard gets
  a posted speed limit. A new hazard needs a cap, or the track stops being fair.
- Tuning lives in `environments/meadow.ts`, `cart/stats.ts` and `progression/economy.ts`.
- A new environment is a new file in `src/environments` registered in `index.ts`. A new upgrade
  needs an id in `UPGRADE_IDS`, a stat in `cartStats`, a cost, texts in both languages and an icon.
- Changing the save shape means bumping `SAVE_VERSION` and migrating in `sanitizeSave`.
- All player-facing text goes through `t()` with keys in `src/i18n/cs.ts` and `en.ts`.

## Checking gameplay in a browser

The dev server exposes `window.minecart`:

- `minecart.simulate({ seed, policy, upgrades, maxSeconds })` runs a whole ride synchronously
  and returns distance, end reason and top speed. Policies: `never`, `always`, `pitch`,
  `cautious` (obeys posted limits and levels the cart in the air).
- `minecart.step(frames)` advances the engine manually, `minecart.game` is the `Game` instance.
- Open the page with `?sandbox` to skip loading and writing the save.

When driving the page through a browser automation tool, navigate with a raw `Page.navigate`
and a short sleep. Helpers that wait for the page to go idle time out, because the game never
stops rendering.
