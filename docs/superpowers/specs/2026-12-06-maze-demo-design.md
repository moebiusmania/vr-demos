# Maze Demo — Design

## Intent
Second Cardboard demo: procedurally generated labyrinth, untextured surfaces, navigable with WASD or a gamepad.

## Constraints
- Same stereo stack as demo 1 (`cardboard-stereo`, `demo-shell`).
- iPhone: WASD needs a Bluetooth keyboard; Gamepad API exposes a controller only after a button press post-load.
- Stereo renders the scene twice per frame → keep draw calls low.

## Approaches
1. **Custom locomotion component + merged wall mesh (chosen)** — gamepad + collision, one draw call for walls.
2. A-Frame `wasd-controls` + per-wall `<a-box>` entities — no gamepad, no collision, ~100+ draw calls.
3. Physics engine (aframe-physics-system) — heavy dependency for grid collision that is trivial to compute.

## Design
- `generateMaze(width, height, rng)` — recursive backtracker; perfect maze. Seeded RNG (`mulberry32`) from `?seed=` or random.
- Grid 10×10, cell 2 m, wall height 2.5 m, wall thickness 0.2 m.
- Walls merged into one `BufferGeometry` (`mergeGeometries`), `MeshStandardMaterial` flat colour; floor plane; sky colour.
- `maze-locomotion` component on camera rig: input = WASD/arrows + gamepad left stick (deadzone 0.15); forward = camera yaw; speed 2 m/s; collision = player circle (radius 0.3) vs wall segments, axis-separated so the player slides.
- Start cell (0,0), goal cell (w-1,h-1) with emissive marker; reaching goal (within 0.8 m) regenerates a new maze and resets player.
- Launcher link added.

## Non-goals
Textures, minimap, sound, gaze-walking.
