# VR Demos PWA (Cardboard) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PWA launcher + first stereoscopic demo (spinning cube) viewable in Cardboard on iPhone.

**Architecture:** Vite multi-page app. Shared `src/platform/*` helpers (orientation permission, fullscreen, orientation lock) and a shared `cardboard-stereo` A-Frame component that renders via three.js `StereoEffect`. Each demo is `demos/<name>/index.html` + `main.ts`.

**Tech Stack:** Bun 1.4, Vite, TypeScript, aframe, three, vite-plugin-pwa, @vitejs/plugin-basic-ssl, bun test (+ happy-dom where DOM needed).

**Spec:** `docs/superpowers/specs/2026-12-06-vr-demos-cardboard-design.md`

## Global Constraints
- No WebXR reliance; stereo always via `StereoEffect`.
- All platform APIs feature-detected; failures never throw out of helpers.
- Manifest: `display: "fullscreen"`, `orientation: "landscape"`, `background_color`/`theme_color` `#000000`.
- Dev server HTTPS on LAN (`host: true`).

## Review Focus
- Permission denied for DeviceOrientation → scene still starts (no tracking), no crash. (Task 1 test)
- `requestPermission` absent (Android/desktop) → resolves `'granted'`. (Task 1 test)
- Fullscreen / `screen.orientation.lock` absent or rejecting → resolve `false`, no throw. (Task 1 tests)
- Window resize / rotation → StereoEffect size updated. (Task 2: resize listener)
- Portrait orientation → rotate hint visible. (Task 2: CSS media query)

---

### Task 1: Scaffold + platform helpers

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `src/platform/orientation.ts`, `src/platform/fullscreen.ts`, `src/platform/start.ts`, `tests/platform.test.ts`

**Interfaces:**
- Produces:
  - `requestOrientationPermission(): Promise<'granted' | 'denied'>`
  - `enterFullscreen(el?: Element): Promise<boolean>`
  - `lockLandscape(): Promise<boolean>`
  - `startExperience(el?: Element): Promise<{ orientation: 'granted'|'denied'; fullscreen: boolean; locked: boolean }>` — calls all three; must be invoked inside a user gesture.

- [ ] Step 1: `bun init`, add deps `aframe three vite-plugin-pwa @vitejs/plugin-basic-ssl vite typescript @types/three happy-dom`.
- [ ] Step 2: Write tests: permission granted/denied/absent/throws; fullscreen absent → false, `webkitRequestFullscreen` used when standard missing; lock absent → false, lock rejects → false, lock resolves → true.
- [ ] Step 3: `bun test` → FAIL (modules missing).
- [ ] Step 4: Implement helpers.
- [ ] Step 5: `bun test` → PASS.

### Task 2: Stereo component + spinning cube demo + launcher + PWA

**Files:**
- Create: `src/components/cardboard-stereo.ts`, `src/styles.css`, `index.html`, `src/launcher.ts`, `demos/spinning-cube/index.html`, `demos/spinning-cube/main.ts`, `public/icon.svg`, `public/icon-192.png`, `public/icon-512.png`
- Modify: `vite.config.ts` (multi-page inputs, PWA manifest, basic-ssl)

**Interfaces:**
- Consumes: `startExperience` (Task 1).
- Produces: A-Frame component `cardboard-stereo` (schema `{ eyeSeparation: number = 0.064 }`) placed on `<a-scene>`; demo pages follow pattern: start overlay button → `startExperience()` → hide overlay.

- [ ] Step 1: Component: on `renderstart`, wrap `renderer.render` so scene render goes through `StereoEffect` (guard recursion with original render bound); update size on `resize`. Set `vr-mode-ui="enabled: false"` on scenes.
- [ ] Step 2: Demo: `<a-box>` at `0 1.6 -2` with `animation="property: rotation; to: 360 360 0; loop: true; dur: 6000; easing: linear"`, plane floor, sky, ambient+directional light, camera with `look-controls`.
- [ ] Step 3: Launcher lists demos; rotate hint via `@media (orientation: portrait)`.
- [ ] Step 4: `bunx tsc --noEmit` and `bun run build` → succeed; `dist/manifest.webmanifest` contains `"orientation":"landscape"`.
- [ ] Step 5: Run `bun run dev`, load demo in headless browser/curl over https → 200.
