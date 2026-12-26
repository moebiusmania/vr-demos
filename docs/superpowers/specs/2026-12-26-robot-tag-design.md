# Robot tag: design

Draft of 2026-12-26, waiting for the owner's approval. Lines marked *(my call)* were not discussed; change any of them.

## Why

A familiar first-person shooter turned into something gentle enough for a child's bedroom. *(My reading; the owner has not said otherwise.)*

## Goals

- You hold a chunky toy gun on your right and shoot foam darts at robots, one per press.
- The level recalls the first level of Doom 2, built from toys and household things in this bedroom.
- Robots come in different colours and sizes, wander at random and are never hostile.
- A round has an ending, and then another one starts.
- Everything needed to finish works with a gamepad alone or with the viewer's button alone.

## Not goals

- No health, pickups, ammo, score, timer or difficulty.
- No enemies that chase, block or hurt you.
- No copy of Doom's map or art, or of Halo's gun: they are recalled by shape and mood, with no logos or markings. `style-guide.md` requires this.
- No change to how the cube, the train or the labyrinth play.

It fails if hitting a robot looks cruel, if walking and jumping make people queasy, if the last robot is a chore to find, or if somebody without a gamepad gets stuck.

## Approaches

| Approach | Trade-off |
| --- | --- |
| **Light baked into the level (chosen by the owner)** | As the train ride does. Best-looking and cheap for the phone. Robots only get a soft shadow underneath |
| Light calculated live | As the labyrinth does. Robots cast true moving shadows, but the room looks flatter and the phone works harder |
| Projected panorama | As the hub and the cube do. Ruled out: it is only right from one point, and here you walk |

For the ending, the owner chose **clear the level** over free play, where robots would get up again after a few seconds.

## The place

- **As a toy:** a fort of cardboard boxes and wooden blocks that a child built on the floor by the bedroom door, early in the morning. No other place uses this spot.
- **Light:** the sun of `morning` falls through the window onto the middle of the room and never reaches the door. So this place adds a time to `light_room()`: the same morning, with the sun lower, laying long warm beams across the corridor and the big room against cool blue sky light. *(my call)*
- **Name:** the sign says "Robot tag". The code, files and link use `robots` (`?demo=robots`).

```
┌───────────┐    ┌──────────────────┐
│ last room │    │ big room         │
│  (gold    ╞════╡   ┌──────────┐   │
│  button)  │door│   │ sunken   │   │
└───────────┘    │   │ middle   │   │
                 │   └──────────┘   │
                 └────────┐   ┌─────┘
         gaps looking out ┊   │ long
         into the bedroom ┊   │ corridor
                         ┌┘ ▲ └┐
                         └─────┘ start, one step up
```

The layout is from memory of the original; no map of it could be opened. The owner has seen this sketch.

| Part | Size in VR metres *(my call, ±20% while building)* | What is there |
| --- | --- | --- |
| Start | 5 × 4, floor 0.45 higher | Steps down into the corridor. You face along it |
| Corridor | 4 × 11 | Gaps in the left wall, from knee height up, onto the bedroom. Two low blocks |
| Big room | 14 × 11 | The middle is 0.45 lower, with steps on two sides. Low blocks around it |
| Last room | 6 × 6 | Behind a cardboard door. The gold button is on the far wall, at chest height |

- It is one fixed level. It has to fit the free floor between the teepee, the rocket, the rug and the bedroom door, about 30 × 22 VR metres; turn it to fit.
- Walls are about 2.5 m, as in the labyrinth, so the bedroom shows above them and through the gaps. The floor just outside the gaps needs real geometry, not only the far picture.
- You cannot leave the fort: the gaps stop you, but not your darts, and nor can you climb over the walls *(my call)*. From a block or in a jump you may see over them, so the bedroom around the fort must look right from eye heights up to about 2.6 m.
- **A cardboard sign at the start** says what to do *(my call)*, to be read before the first step:

  > Put the robots to sleep!
  > Stick or hold: walk
  > Trigger or tap: shoot
  > A: jump or open

- Every drop and rise has steps as well. Steps are shallow and your height glides over them.

## Controls

The owner chose the left stick, the right trigger and the A button. The rest completes the set.

| Action | Gamepad | Viewer button or touch | Keyboard |
| --- | --- | --- | --- |
| Walk | Left stick or D-pad | Hold | WASD or arrows |
| Shoot | Right trigger or right shoulder button | Quick tap | Enter or click |
| Interact | A, close to something usable and looking at it | Quick tap, likewise | Space |
| Jump | A, anywhere else | None | Space |
| Go home | B or menu, or A while aiming at the Home token | Tap while aiming at the token | Escape, Backspace, or Space at the token |

- One press is one dart. Holding the trigger does nothing more.
- One A press does one thing, in this order: home, interact, jump.
- One tap does one thing, in this order: shoot a robot under the dot, home, interact, shoot. So a small robot at your feet never sends you home by accident. The trigger always shoots. *(my call)*
- A touch of up to 0.35 s is a tap; a longer one walks, and letting go of it does nothing. At the Home token a slow press still counts, as in every other place. *(my call; to be tuned on the phone)*
- The gamepad's other buttons do nothing here. *(my call)*
- Other places keep their controls: there, A and the trigger both still confirm.
- You are never walked automatically.
- **Without head tracking** (motion access denied) you turn by dragging a finger, which only goes left and right. In that mode a dart finds a robot above or below the dot by itself, as in the original Doom, and the door and button only need to be faced. A gamepad alone cannot turn you then; that is an accepted limit, to be written in the functional description. *(my call)*

## What happens

1. The round starts at the start, facing the corridor, with ten robots: seven in the corridor and the big room, three in the last room *(my call)*.
2. Darts fly from the gun to the point you look at, in a straight line, fast but visible. They stick to whatever they hit; the oldest vanish after about 20.
3. One dart puts a robot of any size to sleep *(my call)*. It winds down, sits and closes its eyes. It looks sleepy, never broken, and stays there for the rest of the round.
4. The door opens with one interaction at any time, and stays open.
5. The gold button is dull while any robot is awake. Pressing it then makes a rattle, and every robot still awake hops and whirrs louder, which shows where they are *(my call)*.
6. When all are asleep the button lights up and a jingle plays. Pressing it sets off confetti; then the circle closes and a new round opens with other robots.

`?seed=N` fixes the robots of the first round, as it fixes the labyrinth's maze *(my call)*.

**Robots.** Wind-up tin toys, new characters by the rules of `style-guide.md`: three body shapes, heights from 0.6 to 1.9 m, in the toy colours except yellow, which means "press me". They walk slowly with pauses and turns, avoid walls, blocks, steps, doorways and each other, and stay on the floor they started on. They never approach you on purpose, and stop and turn if you are in the way. You cannot walk through one, awake or asleep, and none may end up where it closes off the way.

**The gun.** A foam dart blaster with a bulky rounded hood over a short barrel, the grip ahead of the magazine, and a dial with ∞ facing you where the ammo counter would be. Toy colours, no hand *(my call)*. It follows your gaze with a slight lag and kicks softly; the view itself never kicks. Hold it lower right, as far out as still looks held (0.6 to 0.9 m), clear of the reticle and inside what the lens shows in both eyes. It lifts when a wall is too close, so it never pokes through one, and drops out of sight only while you aim at the Home token. The token appears from about 40° down here, a little lower than in the labyrinth, so that you can shoot at small robots nearby.

**Jump.** Low and soft: about 0.55 m high and 0.6 s long. It gets you onto the low blocks (0.4 m) and straight out of the sunken middle. Nothing requires it.

**Reticle.** The usual dot opens into a ring over an awake robot in clear view, and over the door or button when you are close enough to use it.

## Sound

Made in the browser like all other sound, following the rules in `style-guide.md`.

- **Music:** the same tune, sneaky: plucked bass and wood block, not too fast.
- **Effects:** a soft pop per dart, a small thup where it lands, a spring winding down when a robot falls asleep, footsteps, a hop and its landing, cardboard sliding for the door, a clunk for the button, birds outside.
- Robots whirr from where they are. This is how you find the last one, so it must be possible to tell the direction. Keep it to the few nearest.

## The hub

Four toys instead of three, evenly spread in left-to-right order: spinning cube, toy train, labyrinth, robot tag. The new one is a small cardboard fort with a live little robot marching in front, and a sign in a colour the others don't use. The hub's picture has to be rendered again. The start screen pictures stay.

## Constraints

- Follow `docs/adding-an-experience.md` for registering the place, its files, documents and reference screenshot. Update `functional-description.md`, `style-guide.md` and `CLAUDE.md`.
- At most 250,000 triangles per frame for both eyes.
- Stereo settings stay as they are.
- Rules without a scene (collision, heights, jumping, wandering, darts, the round) go in their own folder under `src/` with tests.
- Art is built by the scripts in `art/`. The cloud machine has no Blender, but `bpy` 5.2 from PyPI is the same program. It has no graphics card, so renders are slow: check drafts first.

## Checks

- `bun test` and `bun run build` pass.
- Screenshots in every direction, from the start, the corridor, the big room and the last room, next to those in `docs/reference/`.
- A whole round played by gamepad alone, and by touch alone, in a simulated phone.
- The other three places still open and work from the new hub.
- **Not possible here:** trying it on an iPhone in a viewer. The owner has to check comfort of the gun, walking and jumping, the tap length, and frame rate. The documents will say it has not been done.

## Left to the builder

Exact sizes, speeds and positions, the look of the three robots, how the bake is organised and shares code with the train ride, sound recipes, and how the code is divided.
