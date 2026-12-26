# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A PWA hosting small VR demos for an iPhone in a Google Cardboard viewer. iOS Safari has no WebXR `immersive-vr`, so side-by-side stereo is rendered by us, not by A-Frame's VR mode. You are toy-sized in a child's bedroom, seen at four times of day. `docs/functional-description.md` describes the behaviour.

**Before adding or changing anything visible** (a demo, model, sign, character, colour, page styling), read `docs/style-guide.md` and follow it. New demos are new spots in the same bedroom, built by the scripts in `art/`; to add one, follow `docs/adding-an-experience.md` step by step. Compare screenshots with the existing places before calling it done, and update `docs/functional-description.md` when behaviour changes.

## Commands

Package manager and test runner is Bun.

- `bun run dev` — Vite dev server on the LAN over HTTPS (`basic-ssl`; HTTPS is required for DeviceOrientation on a phone)
- `bun run build` — `tsc --noEmit && vite build` (the typecheck is the only lint)
- `bun test` — all tests; single file: `bun test tests/maze.test.ts`; single case: `bun test -t "name"`

CI (`.github/workflows`) runs `bun test` then `bun run build` on push to `main` and deploys `dist` to GitHub Pages. `BASE_PATH` sets Vite's `base` for the Pages subpath.

## Token consumption

Use the `caveman` MCP tools and `rtk` whenever they are available, to reduce token consumption. Use `caveman_compress` on large text or tool-output payloads before they enter context. Prefix `bun`, `node` and `git` commands with `rtk` (e.g. `rtk bun test`, `rtk bun run build`, `rtk git status`) to get condensed output.

## Architecture

**One page, one A-Frame scene.** iOS grants motion access per page load, so everything after the start screen happens without navigation. `src/main.ts` runs the start screen, whose tap runs `platform/start.ts` (motion permission first, while the gesture is fresh, then wake lock, fullscreen, landscape), then creates the `Director`.

**Director and stages.** `world/director.ts` runs one `Stage` at a time (`stages/ready.ts` → `hub.ts` → a demo and back), ticked by the `stage-director` A-Frame component. It reads the controls once per frame and swaps stages behind an iris, disposing the old one before loading the next so two panoramas never share GPU memory. A stage's `update()` returns the place to go to, or null.

**Rig and head.** `#rig` is the body (position, yaw), `#head` the camera, turned only by `look-controls`. To face the visitor somewhere use `world.faceYaw()`, which corrects for where the head already points. Never rotate the head.

**A-Frame 1.8 traps.** `look-controls` must be added after the permission is settled (`main.ts`): on iOS it otherwise throws while the page loads and head tracking stays dead. A-Frame also resets `xr-mode-ui`, `device-orientation-permission-ui` and `keyboard-shortcuts` on the scene during startup, so they are switched off from code; in `index.html` it has no effect.

**Stereo (`src/stereo/`).** `cardboard-stereo.ts` patches `renderer.render` to go through `LensStereoEffect`; `guard.ts` decides when to bypass it. The defaults in `tuning.ts` were confirmed on a device (tag `baseline-stereo-v1`): don't change them without testing on one. Eye targets are flagged `isXRRenderTarget` so three.js tone-maps into them.

**Baked and live.** The hub and the cube's desk are path-traced panoramas projected onto proxy meshes from the eye point (`world/backdrop.ts`): no lights, no tone mapping. This only looks right from `EYE`, so the visitor doesn't walk there. The labyrinth, the characters and the Home token are live models with vertex-colour shading, lit by an `.hdr` of the same room. The train ride is a third kind (`art/ride.py`): the visitor moves through the whole room, so its light is baked onto simplified models, as a texture for the room and vertex colours for the track; whatever the route never shows is cut away. After changing the route in `art/route.py`, rebuild `train`, which also writes the path the app follows into `train.glb`. Robot tag's fort (`art/fort.py`) is baked the same way, from `src/robots/level.json`, which the app also walks through: change the layout there, then rebuild `robots-level`. Its robots, blaster, darts and button are live. All of it uses the Khronos Neutral tone curve, so it matches.

**Art (`art/`).** `art/build.sh [task…]` renders everything into `public/`. Crop angles are shared with the app through `src/world/views.json`. World data is in place-local metres; Blender (x, y, z) is three.js (x, z, -y).

**Sound (`src/sound/`).** No audio files: `waves.ts` computes every sound, `music.ts` arranges one tune per place, `places.ts` decides what a place sounds like, and only `sound.ts` touches Web Audio. The director opens and closes a place's sound with the iris; stages just call `world.sound`. The context must be created inside the Start tap, after motion was asked for. Never set `navigator.audioSession`: the silent switch is the mute control.

**Pure logic** lives in `src/maze/`, `src/ride/`, `src/robots/`, `src/input/` and `src/platform/`, and `tests/` covers it. `tests/robots-stage.test.ts` also plays the whole robot tag stage with its real models, without a browser. Platform wrappers feature-detect and swallow failures, because Safari lacks several of these APIs.

**Three.js version.** `three` is aliased to `super-three@0.184.0`, the build A-Frame 1.8 expects. Import `three` and `three/examples/jsm/...` normally, but don't upgrade it independently of A-Frame.
