import type { Vec2 } from '../maze/generate'

export interface Move { strafe: number; forward: number }
export interface PadLike {
  connected: boolean
  axes: readonly number[]
  buttons: readonly { pressed: boolean }[]
}

const KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
}
const STICK_DEADZONE = 0.15
/** Standard gamepad button numbers of the directional pad. */
export const DPAD = { up: 12, down: 13, left: 14, right: 15 }

/** Keyboard, the left stick or directional pad of the first connected gamepad, and a held touch. Length ≤ 1. */
export function readMove(keys: ReadonlySet<string>, pads: readonly (PadLike | null)[], touchHeld: boolean): Move {
  const down = (codes: string[]) => (codes.some(c => keys.has(c)) ? 1 : 0)
  let strafe = down(KEYS.right) - down(KEYS.left)
  let forward = down(KEYS.forward) - down(KEYS.back) + (touchHeld ? 1 : 0)

  const pad = pads.find(p => p?.connected)
  if (pad) {
    const [x = 0, y = 0] = pad.axes
    if (Math.hypot(x, y) >= STICK_DEADZONE) {
      strafe += x
      forward -= y // stick up is negative
    }
    const pressed = (button: number) => (pad.buttons[button]?.pressed ? 1 : 0)
    strafe += pressed(DPAD.right) - pressed(DPAD.left)
    forward += pressed(DPAD.up) - pressed(DPAD.down)
  }
  const length = Math.max(1, Math.hypot(strafe, forward))
  return { strafe: strafe / length || 0, forward: forward / length || 0 }
}

/** Movement relative to where the head looks, as a world-space step. Yaw 0 looks along -z. */
export function toWorldDelta(move: Move, yaw: number, speed: number, dt: number): Vec2 {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), step = speed * dt
  return {
    x: (cos * move.strafe - sin * move.forward) * step,
    z: (-sin * move.strafe - cos * move.forward) * step,
  }
}
