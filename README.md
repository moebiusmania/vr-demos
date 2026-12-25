# VR Demos

Small VR demos for an iPhone in a Google Cardboard viewer, shipped as a PWA. You are the size of a toy in a child's bedroom: at dusk you pick a demo from the rug, in the morning you meet a wind-up cube on the desk, and at night you walk a labyrinth of picture books.

iOS Safari has no WebXR `immersive-vr`, so side-by-side stereo is rendered by this project instead of by A-Frame's VR mode. Head tracking comes from the phone's motion sensors.

**Live:** https://moebiusmania.github.io/vr-demos/

## Demos

| Demo | Description |
| --- | --- |
| Spinning cube | Stereo sanity check. A cube. It spins, and it watches you. |
| Labyrinth | Find the sleeping star. Stand still for three seconds and it walks for you; look down and it stops. |

## Usage

1. Open the site on an iPhone. Pair a gamepad first if you have one.
2. Tap **Start** and allow motion access. Full screen and keeping the screen awake are asked for with the same tap.
3. Put the phone in the viewer and press any gamepad button, or tap. The way you are facing becomes "ahead".

From here on the phone stays in the viewer.

| | Gamepad | Touch | Keyboard |
| --- | --- | --- | --- |
| Pick a toy | Look at it, or push the left stick sideways | Look at it | Look at it, or left and right arrows |
| Open it | A | Tap | Enter or Space |
| Walk | Left stick | Hold | WASD or arrows |
| Go home | B, or look down at the house and press A | Look down at the house and tap | Escape |

iPhone Safari cannot hide its toolbar for a web page. Add the page to your Home Screen to get the whole screen.

### Links

- `?demo=cube` and `?demo=labyrinth` open a demo straight after the start screen.
- `?seed=N` picks the first maze; each maze after it uses the next number.
- `?eyeSeparation=`, `?lensOffset=`, `?k1=` and `?k2=` tune the stereo for another viewer. The defaults, `0.064`, `0.05`, `0.3` and `0.1`, were confirmed on a real iPhone.

## Development

Requires [Bun](https://bun.sh).

```sh
bun install
bun run dev      # Vite dev server on the LAN over HTTPS (phones need it for motion sensors)
bun test         # unit tests for the pure logic in src/
bun run build    # typecheck + production build
```

CI runs the tests and build on every push to `main` and deploys `dist` to GitHub Pages. `BASE_PATH` sets Vite's `base` for the Pages subpath.

On a computer, drag with the mouse to look around.

## Structure

- `index.html`, `src/main.ts`: the start screen, and the one A-Frame scene behind it.
- `src/stages/`: one file per place: the ready sign, the hub and each demo.
- `src/world/`: the director that moves between places, asset loading, characters, backdrops, effects.
- `src/stereo/`: side-by-side rendering with lens correction.
- `src/input/`, `src/maze/`, `src/platform/`: controls, maze logic and browser features, without A-Frame.
- `art/`: every model and render, as Blender Python scripts. `docs/`: the functional description.

### Adding a demo

1. Write `src/stages/<name>.ts`, returning a `Stage`.
2. Register it in `PLACES` (`src/world/director.ts`), `Place` (`src/stages/stage.ts`) and `DEMOS` (`src/main.ts`), and list its files in `src/world/assets.ts`.
3. Give it a toy in the hub: a group in `art/sets.py`, and an entry in `toys` in `src/stages/hub.ts`.

### Rebuilding the art

The output is committed, so this is only needed after changing something in `art/`. It takes Blender 5.2, ImageMagick and, realistically, a GPU.

```sh
bun run art                  # everything
bun run art hub-set card     # only these
```

The hub and the cube's desk are path-traced panoramas projected onto simple geometry, so they look like film frames, keep real depth in each eye, and cost the phone one texture lookup per pixel. The labyrinth and the characters are live models.

## Stack

A-Frame 1.8, three.js (aliased to `super-three@0.184.0`, the build A-Frame expects), TypeScript, Vite. Fonts: Bagel Fat One and Gabarito, both under the SIL Open Font License.

## License

[MIT](LICENSE)
