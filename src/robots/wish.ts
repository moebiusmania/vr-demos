import { TAP, type Input } from '../input/controls'
import type { Move } from '../input/move'

/** What the visitor is looking at. */
export interface Here {
  robot: boolean
  /** The Home token. */
  home: boolean
  /** The door or the button, close enough to touch. */
  usable: boolean
  /** The finger that is on the screen, or just left it, has been walking. */
  strolled: boolean
}
export interface Wish { home: boolean; use: boolean; shoot: boolean; jump: boolean; walk: Move }

/** What a press means in the fort. One press only ever does one thing. */
export function wish(input: Input, { robot, home, usable, strolled }: Here): Wish {
  const done = { home: false, use: false, shoot: false, jump: false }
  if (input.back) done.home = true
  else if (input.trigger) done.shoot = true
  else if (input.action) done[home ? 'home' : usable ? 'use' : 'jump'] = true
  // A small robot can stand right where the token lies: the robot was meant.
  else if (input.tap === 'quick') done[robot ? 'shoot' : home ? 'home' : usable ? 'use' : 'shoot'] = true
  else if (input.tap === 'slow' && home && !robot && !strolled) done.home = true
  const strolling = input.resting >= TAP && !home
  return { ...done, walk: strolling ? { strafe: 0, forward: 1 } : input.move }
}
