# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A PWA hosting small VR demos for an iPhone in a Google Cardboard viewer. iOS Safari has no WebXR `immersive-vr`, so side-by-side stereo is rendered by us, not by A-Frame's VR mode. Design rationale lives in `docs/superpowers/specs/`, with matching plans in `docs/superpowers/plans/`.

## Commands

Package manager and test runner is Bun.

- `bun run dev` — Vite dev server on the LAN over HTTPS (`basic-ssl`; HTTPS is required for DeviceOrientation on a phone)
- `bun run build` — `tsc --noEmit && vite build` (the typecheck is the only lint)
- `bun test` — all tests; single file: `bun test tests/maze.test.ts`; single case: `bun test -t "name"`

CI (`.github/workflows`) runs `bun test` then `bun run build` on push to `main` and deploys `dist` to GitHub Pages. `BASE_PATH` sets Vite's `base` for the Pages subpath.

## Token consumption

Use the `caveman` MCP tools and `rtk` whenever they are available, to reduce token consumption. Use `caveman_compress` on large text or tool-output payloads before they enter context. Prefix `bun`, `node` and `git` commands with `rtk` (e.g. `rtk bun test`, `rtk bun run build`, `rtk git status`) to get condensed output.

## Architecture

**Multi-page app, one HTML page per demo.** `index.html` is the launcher; each demo is `demos/<name>/index.html` plus a `main.ts`. Adding a demo requires three edits: the demo folder, an entry in `build.rollupOptions.input` in `vite.config.ts`, and a link in the root `index.html`. Otherwise it is missing from the production build.

**Shared shell (`src/`).**
- `demo-shell.ts` `mountDemo()` — every demo's `main.ts` calls it. It wires the `#start` overlay, whose tap runs `platform/start.ts` (gyro permission → fullscreen → landscape lock, in that order; iOS needs the permission request while the gesture is fresh). It then emits `deviceorientationpermissiongranted` so A-Frame's `look-controls` starts reading the gyro.
- `components/cardboard-stereo.ts` — A-Frame component that monkey-patches `renderer.render` to go through three.js `StereoEffect`. `stereo-guard.ts` decides when to bypass it (the effect's own per-eye calls, native XR presenting, render-target renders).
- `platform/` — feature-detected wrappers (Fullscreen, orientation lock/permission). Safari lacks several of these APIs, so failures must be swallowed rather than thrown.

**Demo code vs. pure logic.** A-Frame components live in `demos/<name>/` and are thin. Testable logic with no A-Frame dependency lives in `src/` (e.g. `src/maze/`: seeded RNG, perfect-maze generator, circle-vs-wall sliding collision, keyboard/gamepad input mapping). `tests/` covers `src/` only. The maze components `maze-world` and `maze-locomotion` talk through the `#maze` entity: `maze-locomotion` reads `walls`, `start` and `goal` off the `maze-world` component instance and resets on its `maze-ready` event. The maze accepts a `?seed=N` URL param.

**Three.js version.** `three` is aliased to `super-three@0.184.0`, the build A-Frame 1.8 expects. Import `three` and `three/examples/jsm/...` normally, but don't upgrade it independently of A-Frame.
