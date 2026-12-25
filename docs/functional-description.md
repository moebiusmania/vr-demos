# VR Demos: functional description

Status as of 2026-12-25, commit `e186ba4`. Covers behaviour and tech stack only; visual design is left out.

## 1. Purpose

VR Demos is a web app that hosts small VR scenes for an **iPhone in a Google Cardboard viewer**. iOS Safari does not support WebXR `immersive-vr`, so the app does the work a headset runtime would normally do: it renders side-by-side stereo, corrects for the viewer's lenses, and reads head rotation from the phone's motion sensors.

It is a static site with no backend, accounts or stored user data. It is published at <https://moebiusmania.github.io/vr-demos/>.

## 2. User flow

1. The user opens the **launcher** and picks a demo. Each demo is a separate page.
2. The demo loads behind a **Start overlay**, which also links back to the launcher.
3. Tapping **Start** runs these steps in order:
   1. Request motion-sensor permission. This comes first because iOS only accepts the request from a fresh tap.
   2. Request a screen wake lock, so the phone does not dim. It is requested again when the page returns to the foreground.
   3. Enter fullscreen.
   4. Lock the screen to landscape.
4. The overlay closes and the user puts the phone in the viewer.

Features the browser lacks are skipped without an error. If motion access is denied, the demo still runs without head tracking and a message explains how to fix it. A hint asks the user to rotate the phone when it is in portrait.

Head tracking covers **rotation only**. Physically moving the head does not move the viewpoint.

## 3. Demos

### Spinning cube

A rotating cube in front of the user, with head tracking and no other interaction. It is used to check that the stereo image fuses correctly.

### Labyrinth

A first-person maze. The goal is to reach a golden marker in the opposite corner.

| Aspect | Behaviour |
| --- | --- |
| Maze | 10 × 10 cells of 2 m, randomly generated, with exactly one route between any two cells |
| Reproducibility | `?seed=N` in the URL gives a fixed maze; each following maze uses the next seed |
| Controls | WASD, arrow keys, or a gamepad's left stick |
| Movement | 2 m/s, relative to where the user is looking |
| Collision | The player slides along walls and cannot pass through them |
| Goal | Coming within 0.8 m of the marker generates a new maze and returns the player to the start |
| Autowalk | After 3 s without movement input, the player walks the solution route automatically, maze after maze |

The first movement input turns autowalk off until the page is reloaded. The 3 s count starts when the scene starts running, not when Start is tapped, so autowalk can begin behind the overlay.

## 4. Stereo rendering and lens correction

### Status

**Implemented, enabled in both demos, and confirmed on a real device.** On 2026-12-07 the image was confirmed to fuse into a single cube on an iPhone in a Cardboard viewer, using the default values below. That state is tagged `baseline-stereo-v1`, and the stereo code has not changed since.

The original design spec (2026-12-06) lists lens correction as a non-goal. It was added afterwards, so the spec is out of date on this point.

### How it works

For every frame, and for each eye:

1. The scene is rendered from that eye's position into an off-screen texture.
2. The texture is drawn into that eye's half of the screen through a **barrel-distortion** shader. This is intended to cancel the opposite (pincushion) distortion added by the viewer's lenses.
3. The image and its distortion centre are shifted toward the middle of the screen, to line up with the lens.

The shader samples the eye texture at `r × (1 + k1·r² + k2·r⁴)`, where `r = 1` is half the screen height. Areas that fall outside the texture are black.

Stereo is bypassed for native WebXR sessions and for off-screen renders.

### Parameters

| Parameter | Default | Meaning |
| --- | --- | --- |
| `eyeSeparation` | `0.064` | Distance between the two virtual eyes, in metres |
| `lensOffset` | `0.05` | Shift of each eye's image toward the screen centre, as a fraction of one eye's width |
| `k1` | `0.3` | First distortion coefficient |
| `k2` | `0.1` | Second distortion coefficient |

Setting `k1` and `k2` to `0` turns the distortion off. All four can be overridden in a demo's URL for tuning on the phone, for example:

```
/demos/spinning-cube/?lensOffset=0.08&k1=0.2&k2=0.05
```

Overrides apply only to that page load. They are not saved or carried between pages.

### Current limitations

- **One fixed profile.** The defaults were checked with one phone and viewer. There is no viewer selection, Cardboard QR code support or in-app calibration, so other combinations may need manual tuning.
- **Approximate values.** The coefficients are not derived from the viewer's lens data, and the camera's field of view is not matched to the lenses.
- **No chromatic aberration correction.** Colour fringing from the lenses is not compensated.
- **Reduced visible area.** The distortion shrinks the image, leaving black borders. With the defaults it fills about 81% of the height along the vertical axis through each lens centre.
- **No antialiasing of the 3D scene.** The scenes request antialiasing, but it does not apply to the off-screen eye textures, which have no multisampling configured.
- **No automated tests of the image.** Tests cover the bypass rule only; distortion and alignment have to be checked by eye on a device.

## 5. Installation and offline use

The app is a PWA and can be added to the home screen, where it opens without browser controls.

The service worker is **network first**: it fetches the latest version and falls back to its cache if the network fails or takes longer than 3 s. Nothing is downloaded in advance, so only content already loaded through the service worker is available offline.

## 6. Tech stack

| Area | Technology |
| --- | --- |
| Language | TypeScript 7 |
| 3D and scenes | A-Frame 1.8 |
| Rendering | three.js, through `super-three` 0.184.0 (the build A-Frame expects), with custom GLSL shaders for lens correction |
| Browser APIs | DeviceOrientation, Fullscreen, Screen Orientation, Screen Wake Lock, Gamepad |
| Build | Vite 8, as a multi-page app with one HTML page per demo |
| PWA | `vite-plugin-pwa` 2 (Workbox) |
| Package manager and tests | Bun 1.4 |
| CI and hosting | GitHub Actions: tests, type check and build, then deployment to GitHub Pages on every push to `main` |

The development server runs over HTTPS on the local network, because phones only expose motion sensors to secure pages.

### Code organisation

| Path | Responsibility |
| --- | --- |
| `index.html` | Launcher |
| `demos/<name>/` | One page per demo, plus its A-Frame components |
| `src/demo-shell.ts` | Start flow shared by all demos |
| `src/components/` | Stereo rendering and lens correction |
| `src/platform/` | Wrappers for browser features that may be missing |
| `src/maze/` | Maze generation, route solving, collision and input, independent of A-Frame |
| `tests/` | Unit tests for maze logic, platform wrappers and the stereo bypass rule |

## 7. Other open items

- **Gyro probe page.** `probe/` is a temporary diagnostic page that checks whether iOS motion permission survives a page change. It is not linked from the launcher but is included in the production build. It is meant to be deleted once that question is answered.
