# VR Demos

Small VR demos for an iPhone in a Google Cardboard viewer, shipped as a PWA.

iOS Safari has no WebXR `immersive-vr`, so side-by-side stereo is rendered by this project instead of by A-Frame's VR mode. Head tracking comes from the device gyro (DeviceOrientation).

**Live:** https://moebiusmania.github.io/vr-demos/

## Demos

| Demo | Description |
| --- | --- |
| Spinning cube | Stereo sanity check. A cube. It spins. |
| Labyrinth | Lantern in hand, find the golden marker. Accepts `?seed=N` for a reproducible maze. |

## Usage

Open the site on an iPhone, pick a demo, tap the start overlay (this grants gyro access, enters fullscreen and locks landscape), then put the phone in the viewer.

## Development

Requires [Bun](https://bun.sh).

```sh
bun install
bun run dev      # Vite dev server on the LAN over HTTPS (needed for DeviceOrientation on a phone)
bun test         # unit tests for the pure logic in src/
bun run build    # typecheck + production build
```

CI runs the tests and build on every push to `main` and deploys `dist` to GitHub Pages. `BASE_PATH` sets Vite's `base` for the Pages subpath.

## Structure

- `index.html`: launcher page.
- `demos/<name>/`: one page plus `main.ts` per demo.
- `src/`: shared shell (`demo-shell.ts`), the `cardboard-stereo` A-Frame component, platform wrappers, and testable logic such as `src/maze/`.
- `docs/superpowers/`: design specs and implementation plans.

### Adding a demo

1. Create `demos/<name>/index.html` and `main.ts`, calling `mountDemo()`.
2. Add it to `build.rollupOptions.input` in `vite.config.ts`.
3. Link it from the root `index.html`.

## Stack

A-Frame 1.8, three.js (aliased to `super-three@0.184.0`, the build A-Frame expects), TypeScript, Vite.

## License

[MIT](LICENSE)
