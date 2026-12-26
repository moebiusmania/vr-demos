# VR Demos: functional description

Status as of 2026-12-26, with robot tag. Covers behaviour and tech stack only; for the visual design see [`style-guide.md`](style-guide.md).

## 1. Purpose

VR Demos is a web app that hosts small VR scenes for an **iPhone in a Google Cardboard viewer**. iOS Safari does not support WebXR `immersive-vr`, so the app does the work a headset runtime would normally do: it renders side-by-side stereo, corrects for the viewer's lenses, and reads head rotation from the phone's motion sensors.

It is a static site with no backend, accounts or stored user data. It is published at <https://moebiusmania.github.io/vr-demos/>.

## 2. User flow

The app is a single page. Motion access is asked for once, at the start, and everything after that happens inside the viewer.

1. The **start screen** shows a Start button and a line each for motion access, full screen, sound and the gamepad.
2. Tapping **Start** runs these steps in order:
   1. Request motion-sensor permission. This comes first because iOS only accepts the request from a fresh tap.
   2. Turn on sound, in the same tap for the same reason.
   3. Request a screen wake lock, so the phone does not dim. It is requested again when the page returns to the foreground.
   4. Enter fullscreen.
   5. Lock the screen to landscape.
3. A **"Phone in the viewer?"** sign appears in stereo. The user fits the phone and presses any button, or taps. The direction they face at that moment becomes "ahead". The press also makes the gamepad visible to the browser.
4. The **hub** opens. The user picks a demo there, and returns there from every demo.

Features the browser lacks are skipped without an error. Where full screen is not available, the start screen suggests adding the page to the Home Screen. After Start, a phone held in portrait shows a hint to turn it sideways.

If motion access is denied, a message explains how to fix it and offers **Reload** or **Continue without head tracking**. In the second case the user looks around by dragging a finger. A gamepad cannot turn the view, so with a gamepad alone the user only ever faces one way.

Head tracking covers **rotation only**. Physically moving the head does not move the viewpoint.

Places change behind a closing and opening circle. If a download fails, the app tries again every 2 s.

### Controls

Everything after the start screen works with a gamepad alone or with touch alone.

| Action | Gamepad | Touch or viewer button | Keyboard |
| --- | --- | --- | --- |
| Pick a demo in the hub | Look at it, or push the left stick or D-pad sideways | Look at it | Look at it, or left/right arrow, A/D |
| Open, confirm | A, or any button not listed here | Tap; a slow press also counts | Enter, Space |
| Start the train | A, or any button not listed here | Tap | Enter, Space |
| Walk, in the labyrinth and in robot tag | Left stick or D-pad | Hold to walk forward | WASD, arrow keys |
| Shoot, in robot tag | Right trigger or shoulder button | Tap | Enter |
| Jump, in robot tag | A | Not available, and never needed | Space |
| Open the door or press the button, in robot tag | Look at it from close by and press A | Look at it from close by and tap | Space |
| Return to the hub | B or menu | Look down at the Home token and tap | Escape, Backspace |

The Home token also works with the gamepad's A button. A touch that moves more than 14 pixels is a drag and does not count as a press. On a computer, dragging with the mouse looks around.

### Links

| Parameter | Effect |
| --- | --- |
| `?demo=cube`, `?demo=train`, `?demo=labyrinth`, `?demo=robots` | Opens that demo after the "Phone in the viewer?" sign, instead of the hub |
| `?seed=N` | Fixes the labyrinth's maze, or the robots of robot tag (see below) |
| `?eyeSeparation=`, `?lensOffset=`, `?k1=`, `?k2=` | Lens tuning (see section 5) |

## 3. Places

The user is the size of a toy in a child's bedroom. Each place is the same room at another time of day.

### Hub

Four toys stand in a half circle, one for each demo: the spinning cube, the toy train, the labyrinth and robot tag. The picked one lifts and lights up. Pressing with nothing picked makes all toys move, to show what can be chosen. The user stands still. A small wind-up train keeps running round its track, and a robot marches round its fort.

### Spinning cube

A rotating toy cube in front of the user, who stands still. It is used to check that the stereo image fuses correctly. The cube blinks and its eyes follow the user. The only interaction is going home.

### Toy train

A rollercoaster ride through the whole bedroom at sunset, in a wagon behind a wind-up engine. The user presses once to set off and then only looks around.

| Aspect | Behaviour |
| --- | --- |
| Start | The train waits at the station until the user presses. Presses during the ride do nothing |
| Length | Exactly 3 minutes and about 574 m, from standstill to standstill |
| End | The train stops where it started, with confetti. Pressing again starts another ride |
| Speed | From about 1 m/s on the climbs to about 13 m/s at the bottom of the largest drop |
| View | The user moves and turns with the track. The horizon stays level: the wagon tips and leans, the view does not |
| Going home | B works at any time. The Home token lies on the floor of the wagon, and can be used while the user looks down about 30° or more. On the three steepest drops it is out of reach for a few seconds |

| Time | Place |
| --- | --- |
| 0:00 | Station on the rug, then round to the teddy |
| 0:15 | Up a ramp of books onto the bed, and over the quilt |
| 0:42 | Drop to the floor, through the teepee, and hops along the wall |
| 0:55 | Up and over the station to the desk |
| 1:20 | Slowly along the window |
| 1:36 | Dive between the bookshelf and the teddy |
| 1:45 | The long climb to the planets under the ceiling, almost to a stop |
| 2:22 | The largest drop, about 33 m, then one and a half turns around the cardboard rocket |
| 2:50 | Down over the rug and back into the station |

The cube from the first demo rides in the last wagon, behind the user.

### Labyrinth

A first-person maze. The goal is to reach a golden star in the opposite corner.

| Aspect | Behaviour |
| --- | --- |
| Maze | 10 × 10 cells of 2 m, randomly generated, with exactly one route between any two cells |
| Corridors | Run at least 4 cells before turning, where there is room. On average the route is about 34 cells long and turns every 4 |
| Reproducibility | `?seed=N` in the URL gives a fixed maze; each following maze uses the next seed. Mazes from before commit `a3ddb94` differ for the same seed |
| Movement | 2 m/s, relative to where the user is looking |
| Collision | The player slides along walls and cannot pass through them |
| Goal | Coming within 0.8 m of the star sets off a 1 s celebration, then a new maze with the player at the start |
| Autowalk | After 3 s without movement input, the player walks the solution route automatically, maze after maze |
| Going home | The Home token appears on the floor when the user looks down about 30° or more |

Autowalk pauses while the user looks down, so the Home token stays within reach, and continues when they look up. The first movement input turns it off until the user leaves the labyrinth. Holding a touch counts as movement, unless the user is aiming at the Home token.

### Robot tag

A cardboard fort on the bedroom floor, early in the morning. Ten wind-up robots are up too soon, and the user puts them back to sleep with a foam dart blaster. The robots only wander about: they never attack, chase or notice the user. There is no health, score, time limit or ammunition to collect.

| Aspect | Behaviour |
| --- | --- |
| Fort | A raised start, down three steps into a corridor with windows, a large room with a sunken middle, and a last room behind a door. The layout is always the same (`src/robots/level.json`) |
| Robots | Ten in every round: two in the corridor, five in the large room and three in the last. Three shapes, seven colours, 0.6 to 1.9 m tall. They walk, stop and turn at random, stay in their part of the fort and never block the way |
| Blaster | Held on the right. One press shoots one dart, as often as the user likes. The last 20 darts stay where they stuck, also on a robot that sits down. Close to a wall it tucks in and tips up, and right in front of one it drops out of sight |
| Aiming | The dart goes where the dot is. The ring around the dot shows that a robot, the door, the button or the Home token would be hit |
| A hit | The robot sits down, closes its eyes and sleeps until the round ends |
| Movement | 2 m/s, relative to where the user is looking. Steps are climbed by walking. A jump is 0.55 m high and gets the user onto the toy blocks |
| Collision | The user slides along walls, blocks and robots |
| Door | Opens upwards when used from up to 2.4 m away, and stays open. It is never locked |
| End | When all ten robots sleep, the button in the last room lights up. Pressing it brings confetti and, after about 3 s, a new round with ten other robots |
| Button pressed too early | The robots that are awake hop on the spot for 1.8 s, which also makes them easier to hear |
| Reproducibility | `?seed=N` gives the same ten robots, starting in the same places. Each following round uses the next seed |
| Going home | B, or the Home token, which appears on the floor when the user looks down about 40° or more |

With touch, a press of up to 0.35 s shoots or uses, and a longer one walks. Walking onto the Home token and letting go does not lead home; only a press that starts on it does. Without head tracking the aim snaps to a robot, door or button near the middle of the view.

## 4. Sound

Music and effects are made in the browser while the app runs. There are no audio files.

| Place | Music | Effects |
| --- | --- | --- |
| "Phone in the viewer?" sign | None | A chime when the press is accepted |
| Hub | Music box | The little train clicks round, from where it is. A tick when a toy is picked, a rattle when nothing was |
| Spinning cube | Glockenspiel, a little faster | Birds outside the window. A small tick when the cube blinks |
| Toy train | As in the hub at the station. Toy piano during the ride, with a shaker and wood block from the second round | Whistle at the start. Wheels, rolling and wind follow the speed. A ratchet on the climbs. Fanfare at the end |
| Labyrinth | Slow and low music box. Every note comes back twice, softer | A low hum and a breeze that come and go, crickets, now and then an owl. Footsteps while walking. The star shimmers from where it is, and a jingle plays when it is reached |
| Robot tag | Plucked strings, an octave lower, with a wood block | The three nearest robots whirr as they walk, louder when only two are left. A pop for each dart and a soft knock where it lands. A clockwork running down when a robot falls asleep. Footsteps, birds outside, a jingle when the last robot sleeps and a fanfare at the button |

- **Everywhere:** opening a toy, going home, aiming at the Home token and the closing and opening circle have a small sound.
- **The tune** is the same in every place: "Cute Tune" by Aureolus_Omicron (CC0). It repeats after 6 to 12 s of silence. During the ride it plays three times without a pause, which takes exactly the 3 minutes.
- **Direction:** the little train, the birds, the crickets, the owl, the star and the robots are placed around the user and stay put when the head turns. This is clearest with headphones. Walls do not muffle anything.
- **Echo:** a small room everywhere, and a much longer one in the labyrinth.
- **Volume:** the phone's volume buttons. The silent switch mutes the app; there is no setting of its own.
- **In the background** the sound stops, and it goes on when the app returns. If iOS refuses, the app tries again at the next press.

If the browser has no Web Audio, the app works the same in silence.

## 5. Stereo rendering and lens correction

### Status

**Implemented and used everywhere after the start screen.** On 2026-12-07 the image was confirmed to fuse into a single cube on an iPhone in a Cardboard viewer, using the default values below. That state is tagged `baseline-stereo-v1`.

The code was rewritten on 2026-12-25 with the same formula and defaults. The rewrite has been checked in desktop Chrome; a check on a device is not recorded yet.

### How it works

For every frame, and for each eye:

1. The scene is rendered from that eye's position into an off-screen texture with 4× multisampling.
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

Setting `k1` and `k2` to `0` turns the distortion off. All four can be overridden in the URL for tuning on the phone, for example:

```
/?demo=cube&lensOffset=0.08&k1=0.2&k2=0.05
```

Overrides apply to the hub and every demo until the page is loaded without them. They are not saved.

### Current limitations

- **One fixed profile.** The defaults were checked with one phone and viewer. There is no viewer selection, Cardboard QR code support or in-app calibration, so other combinations may need manual tuning.
- **Approximate values.** The coefficients are not derived from the viewer's lens data, and the camera's field of view is not matched to the lenses.
- **No chromatic aberration correction.** Colour fringing from the lenses is not compensated.
- **Reduced visible area.** The distortion shrinks the image, leaving black borders. With the defaults it fills about 81% of the height along the vertical axis through each lens centre.
- **No automated tests of the image.** Tests cover the bypass rule and the URL overrides only; distortion and alignment have to be checked by eye on a device.

## 6. Installation and offline use

The app is a PWA and can be added to the home screen, where it opens without browser controls.

The service worker is **network first**: it fetches the latest version and falls back to its cache if the network fails or takes longer than 3 s. Nothing is downloaded in advance, so only content already loaded through the service worker is available offline.

In practice the app opens offline **from the second online visit**: on the first one the page loads before the service worker takes over. A demo also needs its own files, which the app fetches in the background once the hub is open. `?demo=` links work offline too.

## 7. Tech stack

| Area | Technology |
| --- | --- |
| Language | TypeScript 7 |
| 3D and scenes | A-Frame 1.8 |
| Rendering | three.js, through `super-three` 0.184.0 (the build A-Frame expects), with custom GLSL shaders for lens correction |
| Browser APIs | DeviceOrientation, Fullscreen, Screen Orientation, Screen Wake Lock, Gamepad, Web Audio |
| Models and renders | Blender 5.2 (Cycles) Python scripts and ImageMagick; the output is committed |
| Build | Vite 8, as a single page |
| PWA | `vite-plugin-pwa` 2 (Workbox) |
| Package manager and tests | Bun 1.4 |
| CI and hosting | GitHub Actions: tests, type check and build, then deployment to GitHub Pages on every push to `main` |

The development server runs over HTTPS on the local network, because phones only expose motion sensors to secure pages.

### Code organisation

| Path | Responsibility |
| --- | --- |
| `index.html`, `src/main.ts` | Start screen, and the one A-Frame scene behind it |
| `src/stages/` | One file per place: the ready sign, the hub and each demo |
| `src/world/` | Moving between places, asset loading, characters, backdrops, effects |
| `src/stereo/` | Stereo rendering and lens correction |
| `src/input/` | Gamepad, touch and keyboard controls |
| `src/platform/` | Wrappers for browser features that may be missing |
| `src/sound/` | The tune, the recipes for every sound, what each place sounds like, and the Web Audio player |
| `src/ride/` | The train's timetable: where it is at any moment of the ride, independent of A-Frame |
| `src/robots/` | Robot tag's fort, movement, robots, aiming and rounds, independent of A-Frame |
| `src/maze/` | Maze generation, route solving, collision, autowalk and visibility, independent of A-Frame |
| `art/` | Blender scripts that build every model and render |
| `public/` | Icons, start screen images, models and renders |
| `tests/` | Unit tests for maze logic, the train's timetable and track, robot tag's rules, controls, sound, platform wrappers, the stereo bypass rule and lens overrides |

## 8. Open items

- **Device check of robot tag.** It has only been tried in desktop Chromium with software rendering, a simulated gamepad and simulated touch. Not known on an iPhone: the frame rate (it makes more draw calls than any other place), whether the blaster is comfortable to look at so close, whether jumping is comfortable, and whether the right trigger reports as button 7 on the owner's gamepad.
- **Device check of the sound.** It has been measured in desktop Chromium, and its owner has listened to recordings of it, but it has not been tried on an iPhone. Check the volume on the phone's speaker, the silent switch, and that sound returns after the app was in the background: for Home Screen apps there is a [reported iOS bug](https://bugs.webkit.org/show_bug.cgi?id=291892) that keeps it silent.
- **Device check of the toy train.** It has only been tried in desktop Chromium with software rendering. Comfort, frame rate and memory use on an iPhone are not known. Of all places it is the one most likely to cause motion sickness.
- **Device check of the 2026-12-25 rebuild.** Stereo comfort, frame rate and gamepad button mapping have not been recorded on a real iPhone. Tests so far used desktop Chrome with simulated touch, gamepad and motion sensors.
