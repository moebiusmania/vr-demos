# Music and sound effects: design

Agreed on 2026-12-25.

## Why

Every place is silent. Sound should make the bedroom feel alive, without adding much to the download or anything to operate.

## Goals

- One tune in every place, played differently in each, so it still feels like one film.
- Sound effects that follow what happens: train speed, footsteps, where the star is.
- Everything is made in the browser with Web Audio. No audio files.
- Works offline, and with the gamepad alone or touch alone, as now.

## Not goals

- No volume or mute setting. The phone's volume buttons and silent switch do that.
- No voices, and no new demo.
- No change to how any place plays or looks. The one visible change is a "Sound" line on the start screen.

It fails if it gets annoying on repeat, drowns out the effects, or makes the frame rate worse.

## Approaches

| Approach | Trade-off |
| --- | --- |
| **CC0 notes, played by JS (chosen)** | A composed tune in about 2 KB that can be arranged per place. Other projects can use the same tune |
| An original tune, played by JS | Unique, but needs several rounds of listening by the owner |
| Recorded royalty-free tracks | 2.6 to 4.5 MB per track, and they cannot change with the place |

The tune is "Cute Tune" from [4 Music Box Tracks](https://opengameart.org/content/4-music-box-tracks) by Aureolus_Omicron, CC0. No credit is required; the source is noted in the code anyway. It is an exception to "original work only" in the style guide, which will say so.

## What is heard

| Place | Music | Sounds |
| --- | --- | --- |
| "Phone in the viewer?" sign | None | A chime when the press is accepted |
| Hub | Music box, relaxed | The little train clicking round, from where it is; a wooden tick when a toy is picked; a rattle when pressing at nothing |
| Spinning cube | Light and bright | Birds outside; a soft tick when the cube blinks |
| Toy train | Livelier | Whistle at the start; wheels and wind that follow the speed; ratchet on climbs; fanfare at the end |
| Labyrinth | Slow and sparse | Crickets; soft footsteps; a shimmer from the star's direction; a jingle on reaching it |

In every place, a press, the Home token and the closing and opening circle have a small sound.

- Music is quieter than the effects, fades with the circle, and pauses between repeats.
- Sounds with a position are placed around the listener's head, which follows the camera.
- Sounds are toys too: wood, tin, small bells. No electronic beeps.

## Constraints

- iOS only allows sound that is started from a tap. The Start tap does it, but motion access is still asked for first.
- The iPhone's silent switch mutes the app. That is kept, as the mute control.
- Sound stops while the app is in the background and resumes on return. iOS may leave it silent after that in a Home Screen app ([WebKit bug 291892](https://bugs.webkit.org/show_bug.cgi?id=291892)), so the app tries again on the next press.
- If Web Audio is missing or fails, everything else works as before.
- Everything a place starts is stopped when that place is left.

## Order of work

1. Build the instruments and the sounds, and render a short clip of each place.
2. The owner listens to the clips. Nothing is connected to the app before that.
3. Connect the sounds to the places, then update the functional description and the style guide.

Nobody has heard it on an iPhone until the owner does; the documents will say so.

## Left to the builder

Instrument recipes, exact levels and tempos, and how the code is divided.
