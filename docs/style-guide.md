# Style guide

Read this before adding or changing anything people see. To add a whole place, follow [`adding-an-experience.md`](adding-an-experience.md). The values live in the code; this says which ones to reuse and why. When the two disagree, the code wins: fix this file.

## The idea

You are the size of a toy in one child's bedroom. Every place is **the same room**, at another spot and time of day. The look is a modern animated feature film: chunky toys, soft edges, warm light, a little humour.

| Place | Spot | Time | Main light |
| --- | --- | --- | --- |
| Hub | On the rug | `dusk` | Orange sun, violet fill, lamp on |
| Toy train | Through the whole room | `dusk` | As in the hub |
| Spinning cube | On the desk | `morning` | Warm white sun, blue sky |
| Robot tag | On the floor, between the wardrobe and the rug | `early` | Low peach sun, pale blue sky |
| Labyrinth | On the floor | `night` | Blue moonlight, warm lantern and star |

A new demo picks a new spot in this room (bed, shelf, teepee, under the desk) and one of these times, or adds a time to `light_room()` in `art/room.py`. It does not get a new world such as space or a forest; build that out of toys instead, as the labyrinth is built out of picture books.

## Rules

- **Everything is a real toy or household thing.** Interface included: signs are painted cardboard taped to crayons, the way home is a wooden token. No floating panels, neon, holograms or plain geometric shapes.
- **Chunky and soft.** No sharp edges: use the rounded builders in `art/kit.py` (`rbox`, `rcyl`, `slab`, `ball`, `lathe`, `tube`, `torus`). Prefer few big shapes to fine detail.
- **Toy scale.** One metre in VR is 1/16 m in the room (`SCALE = 16`). Eyes are at 1.6 m, which is 10 cm above the rug. A crayon is taller than you.
- **Slightly imperfect.** Small random turns and offsets, always from a fixed seed (`kit.rnd`), so a rebuild gives the same picture.
- **Warm against cool.** Each place has one warm and one cool light. Shadows are blue or violet, never grey or black.
- **Original work only.** Everything is modelled by the scripts in `art/`. No downloaded or generated models, and no characters or logos from existing films or brands. The one exception is the notes of the tune, which are CC0; `src/sound/tune.ts` says where they come from.

## Colour

Toy colours are `TOYS` in `art/room.py`. Take from this list before inventing one. Paper on cardboard, as in robot tag's fort, uses paler versions of them.

| Colour | Hex | Used for |
| --- | --- | --- |
| Coral | `#ff5b4a` | Accents, the cube's hands and feet |
| Sun yellow | `#ffc42e` | Stars, trims, anything to press |
| Blue | `#2f7fd6` | Books, posts |
| Green | `#4cc38a` | Blocks, posts |
| Pink | `#ff8fb0` | Small accents |
| Violet | `#8a63d2` | Books, blocks |
| Teal | `#12b5ae` | The cube's body |
| Orange | `#ff8a2b` | Crayons |
| Cream | `#fff3dc` | Lettering and page text |
| Ink | `#33243d` | Dark details, in place of black |
| Plum | `#2a1436` | Page background and the closed iris |

Gold means "goal" or "press me". Keep it for that and for trims.

## Materials

Use the functions in `art/kit.py`: `plastic` (the default), `wood`, `fabric`, `cardboard`, and `material` for the rest. Reuse a material by its name when the thing already exists. Metal is only for small parts such as the wind-up key.

## Type and words

- Display: **Bagel Fat One**, for the title, buttons and all lettering inside VR (`kit.lettering`). Body: **Gabarito**, on the page only.
- Lettering in VR is modelled, thick and cream on a saturated colour (dark on bare cardboard). Give small letters an `inset` so their holes stay open, and check they can be read in the stereo view.
- Words are short, plain and in sentence case: "Look at a toy, press A or tap".

## Characters

The cast is **Cube** (a wind-up shape sorter), the **Star** that fell out of it, the **Home** token, the wooden train (**Engine** and **Wagon**) and the wind-up **robots** (**Box**, **Drum** and **Egg**), in `art/characters.py`. A robot can have any toy colour but yellow, which means "press me". New characters are toys too: about 1 m tall, facing -Y, standing on z = 0, with big eyes or a simple sleeping face. The train is a vehicle instead: it points along +Y and its wheels stand on z = 0. Parts that move are separate objects listed in `MOVING` (`art/build.py`) and are animated from `src/world/cast.ts`.

## Motion

- Things ease, never snap: use `ease()` from `src/world/effects.ts`. Whatever is picked lifts and swells slightly.
- Every place has slow dust in the light (`motes`), tinted to match it.
- Places change behind the iris. Never fade or cut.
- Nothing is hurt or broken. Robots that are hit sit down and sleep, and nobody is angry.
- Things the visitor holds may kick and sway; the view never does.
- Never move or turn the view unasked. There are two exceptions. The labyrinth walks by itself after a pause. The train moves the visitor, but only after they press, and even there the horizon stays level: turn the view with the track, never tip or roll it, and build no loops.

## Sound

Everything is made in the browser (`src/sound/`); there are no audio files.

- **Toys and household things here too:** wood, tin, small bells, a foam mat, a window with something behind it. No electronic beeps. Add a recipe to `waves.ts`.
- **One tune.** Every place plays "Cute Tune" its own way: other instruments, tempo and gaps (`SCORES` in `music.ts`). Flourishes are in the same key, D major.
- **Sound follows what is seen.** Base it on distance, speed or an event, never on a timer when something visible causes it, and place it where that thing is (`air.spot`).
- **Quiet.** The music stays just under the effects, and nothing the visitor hears often may stand out. The train and the labyrinth's night were toned down to this level on purpose.
- Vary the pitch of anything that repeats a little (`about()` in `places.ts`).

## Baked or live

- **The visitor stands still:** path-trace the place and project it, like the hub and the cube's desk. This is the best-looking option and the default.
- **The visitor walks, or the scene is random:** use live models with ambient occlusion in vertex colours, like the labyrinth. Distant room and light still come from a render.
- **The visitor travels on a fixed route, or walks through a place that never changes:** bake light and colour onto simplified models of the whole room, like the train ride and robot tag's fort. They need no lights in the app and look right from any point the visitor can reach, but not from elsewhere: what is never seen is left out.
- Moving toys are always live, lit by the `.hdr` of the same place plus lights that match the render.
- Both use the Khronos Neutral tone curve. Don't change it on one side only.

For scale, one frame (both eyes together) now draws at most 250,000 triangles in the hub, 148,000 at the desk, 249,000 in the labyrinth and 210,000 at the start of robot tag. Robot tag needs the most draw calls, about 430, because every robot is made of moving parts. Stay in that range. The train ride draws about 140,000 in a usual frame and goes over the limit, to 290,000, only for a visitor who looks straight back at the cube.

## Before you call it done

1. Put screenshots of the new place next to those in [`reference/`](reference/). It should look like the same film.
2. Look in every direction, including straight down and behind.
3. Check that it works with a gamepad alone and with touch alone, and that both B and the Home token lead back to the hub.
4. Listen to it, on the phone's speaker and with headphones.
5. Try it on an iPhone in a viewer, or say clearly that nobody has.
