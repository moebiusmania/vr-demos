# Adding an experience

How to add a place next to the spinning cube, the toy train, the labyrinth and robot tag, so that it looks and behaves like part of the same app. Read [`style-guide.md`](style-guide.md) first; [`functional-description.md`](functional-description.md) says how the app behaves today.

## 1. Decide before building

Write down one line for each, and check the idea with the owner if they have not chosen it:

- **What is it, as a toy?** The labyrinth is not "a maze", it is picture books standing on a foam mat.
- **Where in the bedroom, and at what time?** Pick a spot no other place uses. Use `early`, `morning`, `dusk` or `night`; prefer the one that suits the mood over a new one.
- **What does the visitor do?** One simple thing, explained by looking at it. It must work with gaze and one button, because that is all a Cardboard viewer has.
- **Does the visitor stand still or walk?** This decides how it is built.

| | Stands still | Walks |
| --- | --- | --- |
| Copy from | `spinning-cube.ts`, `cube_stage()` | `labyrinth.ts`, `art/labyrinth.py` |
| Scenery | Path-traced panorama projected on simple geometry | Live models with occlusion in vertex colours |
| Lights in the app | Only for the moving toys | For everything |
| Files | `x-room.webp`, `x-set.webp`, `x.glb`, `x.hdr` | `x-room.webp` (far room), `x.glb`, `x.hdr` |

Prefer standing still: it looks best and costs the phone least. A panorama is only right from the point it was rendered from, so never let the visitor move in one.

The toy train is a third kind: the visitor travels on a fixed route through the whole room. It bakes the light of the full room onto a simplified copy (`art/ride.py`, route in `art/route.py`, stage in `train.ts`). Copy from it only for another ride; it takes the most work and the longest render.

Robot tag combines the two: the visitor walks, but the place never changes, so its light is baked like the train's (`art/fort.py`, stage in `robots.ts`). Copy from it for a place with a fixed layout to walk through. The layout is one JSON file (`src/robots/level.json`) that both Blender and the app read, so walls stop you exactly where you see them.

Use **one name everywhere**, as `train` does. (The cube is the exception: `cube` in the art and in links, `spinning-cube` in the code.)

## 2. Coordinates

| | Ahead | Up | Right | Unit |
| --- | --- | --- | --- | --- |
| Blender, inside a set | +Y | +Z | +X | VR metre |
| three.js | -Z | +Y | +X | VR metre |

- Blender `(x, y, z)` is three.js `(x, z, -y)`. The music box at `(0, 2.7, 0)` in `sets.py` is at `(0, 0, -2.7)` in the app.
- `room.stage(name, x, y, z, yaw)` puts the origin of a place in the bedroom. Its arguments are **real room metres** (the room is 4.8 × 5 m); everything inside the set is VR metres.
- The eye is at 1.6 m above that origin, in `build.py` (`EYE`) and in `backdrop.ts` (`EYE`). They must stay equal.
- Keep what matters 2 to 4 m ahead and between knee and eye height. Closer than about 1 m is tiring in stereo, and the lens hides the edges of the picture.

## 3. Build the art

For a place where the visitor stands still:

1. **`art/sets.py`**: write `x_stage()` returning a `Set`.
   - `s.group("SetThing", …)`: the main objects. Sharp, with true depth. Names must start with `Set`.
   - `s.prop("Thing", …)`: further props, drawn in the room picture.
   - `s.actor(…)`: toys that move. They leave shadows and bounced light in the render, but the app draws them, so place them **exactly** where the stage will.
2. **`art/build.py`**:
   - `scene_for`: add the set and its time of day. Unknown names fall through to the cube's desk, so a missing case renders the wrong place without an error.
   - `proxies`: add the outline of the surface the visitor stands on. Here too the default is the desk.
   - `TASKS`: add `x-proxies`, and `x` with `room`, `set` and `env`.
3. **`src/world/views.json`**: the crop for the `set` pass, in degrees (left, right, bottom, top). It must contain every `Set…` group with a little to spare; whatever falls outside is smeared.
4. **`art/build.sh`**: add the tasks to `ALL`, and `x-set` to the `hub-set | cube-set` line. `x-room` is already covered.

For a place to walk in, build the parts as `art/labyrinth.py` does (`tint` for colour, `occlude` for shading) and export them like `kit_models()`.

New characters go in `art/characters.py`, in `models()` and, for their moving parts, in `MOVING`. Then write a class in `src/world/cast.ts` that animates them, like `CubeToy`.

Try it as a quick draft first. Pictures land in `art/.render/`:

```sh
mkdir -p art/.render
blender -b --factory-startup --python-exit-code 1 -P art/build.py -- x-room --draft
```

Look at the draft before paying for the full render. `--draft` does not apply to `x-env` and `x-proxies`, which always write to `public/world/`. Then build the real files:

```sh
bun run art x-proxies x-env x-set x-room
```

## 4. Put its toy in the hub

The hub shows a small version of each place, with a sign.

1. In `hub()` in `art/sets.py`, add a `SetX` group with a `sign(…)`. Use a sign colour the others don't have.
2. In `src/stages/hub.ts`, add it to `toys`, with the same position converted to three.js.
3. **The hub is laid out for four**, about 40° apart, with the hint card low in the gap in the middle. `around(angle)` gives a toy its place, in `sets.py` as in `hub.ts`. A fifth one at this distance would have to stand behind the visitor: make room by moving all of them further away first. Keep them in left-to-right order in `toys`, because a flick of the stick steps through that list. Two more things to check:
   - The toy nearest to the middle of the view is picked, within `GAZE_CONE` (about 19° to each side).
   - `hub.set` in `views.json` covers 88° to each side; widen it if a toy goes further out.
   - All toys together must stay within the triangles of one frame. `proxies()` in `art/build.py` sets how many each toy's stand-in shape may have.
4. Rebuild the hub: `bun run art hub-proxies hub-env hub-set hub-room`. The start screen pictures leave the toys out, so they don't need it.

## 5. Write the stage

`src/stages/x.ts` exports `async function x(world: World): Promise<Stage>`. Start from `spinning-cube.ts`, and keep to this:

- Load everything with one `Promise.all`, from `src/world/assets.ts`.
- Set `scene.environment` **and** `scene.environmentRotation`. The previous place's values are still there.
- Add a `HomeToken`, and return `'hub'` when `input.back || (home.aimed && input.select)`. If the visitor moves, the token must stay put while they look down.
- Add `motes`, tinted like the light.
- Use `input` only. Never listen to keys, touches or gamepads directly.
- Multiply all motion by `dt`, and use `ease()` for anything that settles.
- If the visitor can see further than 120 m, raise `camera.far`, and put it back in `dispose()`.
- If the trigger, A and a tap mean different things, use `input.trigger`, `input.action` and `input.tap`, and decide what a press means in one tested function, like `src/robots/wish.ts`. Everywhere else `input.select` is enough.
- Give it sound: a function in `src/sound/places.ts` that the stage calls from `update()`, tested with a recording `Air` as the others are. Everything played through `world.sound` ends by itself when the visitor leaves.
- Set `reticle` with the real distance of the target, or the visitor sees two dots. Use `null` when there is nothing to aim at.
- To turn the visitor call `world.faceYaw()`; never rotate the head.
- `dispose()` must undo everything: textures, geometry, `scene.fog`, `renderer.shadowMap.enabled` and the rig's position. `release()` frees a whole group; pass it the shared characters so they survive.
- Put rules that need no scene (scoring, layout, collision) in their own folder under `src/`, with tests in `tests/`.

## 6. Register it

| File | What to add |
| --- | --- |
| `src/stages/stage.ts` | The name in `Place` |
| `src/world/director.ts` | The stage in `PLACES`, and its files in the `preload` chain in `go()`. If the place chooses its own starting direction, exclude it from `faceYaw(0)` as the labyrinth is |
| `src/world/director.ts` | Its music in `MUSIC`; for a new arrangement, add one to `SCORES` in `src/sound/music.ts` |
| `src/world/assets.ts` | Its files in `FILES` |
| `src/main.ts` | Its `?demo=` name in `DEMOS` |
| `docs/functional-description.md` | A section under "Places", and its link |
| `docs/style-guide.md` | A row in the table of places, and any new shared colour or character |
| `docs/reference/` | A screenshot |

## 7. Check it

```sh
bun test
bun run build
```

Then look at it. Compare with these, which show both eyes as they appear on the phone:

| Hub | Spinning cube |
| --- | --- |
| ![Hub](reference/hub.webp) | ![Spinning cube](reference/spinning-cube.webp) |

| Toy train | Labyrinth |
| --- | --- |
| ![Toy train](reference/train.webp) | ![Labyrinth](reference/labyrinth.webp) |

| Robot tag |
| --- |
| ![Robot tag](reference/robots.webp) |

The start screen is in [`reference/start-screen.webp`](reference/start-screen.webp).

To take such pictures without a phone, use Playwright with a simulated one. Install it outside the project (`npm i playwright-core` in a temporary folder), start `bun run dev`, and run this from that folder, with `CHROME` set to a Chrome or Chromium program:

```js
import { chromium } from 'playwright-core'

const demo = process.argv[2] ?? '' // cube, train, labyrinth, robots, or nothing for the hub
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-gpu', '--use-angle=vulkan', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true })
await context.addInitScript(() => { window.DeviceOrientationEvent = class { static requestPermission() { return Promise.resolve('granted') } } })
const page = await context.newPage()
page.on('pageerror', e => console.log('ERROR', e.message))
page.on('console', m => { if (m.type() === 'error') console.log('ERROR', m.text()) })

/** Turn the head: degrees to the left, degrees down. */
const look = (left, down) => page.evaluate(([left, down]) => {
  const upright = (window.orientation ?? 0) === 0
  const angles = upright ? { alpha: left, beta: 90 - down, gamma: 0 } : { alpha: left + 90, beta: 0, gamma: down - 90 }
  window.dispatchEvent(Object.assign(new Event('deviceorientation'), angles))
}, [left, down])

await page.goto(`https://localhost:5173/${demo && `?demo=${demo}`}`)
await page.waitForTimeout(1500)
await page.tap('#start')
await page.waitForTimeout(2500)
await look(0.1, 0) // only now: head tracking starts a moment after the tap
await page.waitForTimeout(300)
await page.touchscreen.tap(400, 200) // answers "Phone in the viewer?"
await page.waitForTimeout(4000)
for (const [name, left, down] of [['left', 90, 0], ['behind', 180, 0], ['right', 270, 0], ['ahead', 0.1, 0], ['down', 0.1, 58]]) {
  await look(left, down)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${demo || 'hub'}-${name}.png` })
}
await page.touchscreen.tap(400, 200) // looking down at the Home token: back to the hub
await page.waitForTimeout(3000)
await look(0.1, 0)
await page.waitForTimeout(500)
await page.screenshot({ path: `${demo || 'hub'}-after-home.png` })
await browser.close()
```

Go through the list:

- [ ] No errors in the console, and no wrong, stretched or missing scenery in any direction.
- [ ] The live toys sit exactly on their rendered shadows, and match the room's light.
- [ ] Lettering can be read in the stereo picture, not only in the render.
- [ ] The hub still works by gaze, and by stick alone, for every toy in turn.
- [ ] Home works by B, by looking down and pressing A, and by looking down and touching, with quick and slow presses.
- [ ] Going back and forth between the places several times leaves `renderer.info.memory` steady.
- [ ] Triangles per frame stay within the range in the style guide.
- [ ] The other places still look and work as before.
- [ ] It sounds right next to the other places, and falls silent when you leave.
- [ ] It has been tried on an iPhone in a viewer, or the owner has been told that it has not.

Pushing to `main` publishes the site, so only do that when the owner asks for it.
