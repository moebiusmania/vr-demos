# VR Demos PWA (Cardboard, iPhone) — Design

## Intent
A PWA hosting a series of VR demos viewed on an iPhone 14 (iOS 27) in a Google Cardboard viewer. Every demo renders side-by-side stereo. First demo: a spinning cube.

## Constraints
- iOS Safari has no WebXR `immersive-vr`: A-Frame's Enter-VR / Cardboard mode is unavailable, so stereo is rendered by us.
- DeviceOrientation needs HTTPS and `DeviceOrientationEvent.requestPermission()` from a user gesture.
- iPhone Safari lacks element Fullscreen API and `screen.orientation.lock()` (as of last known versions). Both must be feature-detected; fallback is installed standalone PWA + rotate-to-landscape hint.

## Approaches
1. **A-Frame + custom StereoEffect component (chosen)** — keeps A-Frame's declarative scenes for many demos; one shared component does stereo.
2. Pure three.js + StereoEffect — less abstraction, but user asked for A-Frame.
3. WebXR polyfill (cardboard-vr-display) — unmaintained, fragile with current A-Frame.

## Design
- Stack: Bun, Vite, TypeScript, `aframe`, `three` (StereoEffect from `three/examples`), `vite-plugin-pwa`, `@vitejs/plugin-basic-ssl` for HTTPS dev on LAN.
- `cardboard-stereo` A-Frame component: replaces scene render with three.js `StereoEffect`.
- `src/platform/`: small helpers, all feature-detected and invoked from the "Start" tap:
  - `requestOrientationPermission()` — DeviceOrientation permission (iOS) / no-op elsewhere.
  - `enterFullscreen()` — element Fullscreen API (incl. webkit prefix) if available.
  - `lockLandscape()` — `screen.orientation.lock('landscape')` if available; errors swallowed.
- Head tracking: A-Frame `look-controls` (consumes device orientation once permitted).
- Launcher `index.html`: list of demos. Each demo is its own HTML page (`demos/<name>/index.html`) with a Start overlay that runs the platform helpers, then shows the stereo scene; rotate-to-landscape hint when portrait.
- Manifest: `display: fullscreen` (falls back to standalone), `orientation: landscape`, dark theme.
- Demo 1 `spinning-cube`: lit cube rotating at ~2 m in front of the viewer, floor + sky.

## Non-goals (for now)
Lens distortion correction, gaze/controller input, IPD settings, tests beyond build + typecheck.

## Left to builder
Exact visuals, icons (simple generated SVG/PNG).
