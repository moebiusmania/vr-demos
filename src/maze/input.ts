import type { Vec2 } from './collision'

export interface MoveInput { strafe: number; forward: number }
export interface GamepadLike { connected: boolean; axes: readonly number[] }

const FORWARD = ['KeyW', 'ArrowUp'], BACK = ['KeyS', 'ArrowDown']
const LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight']
const any = (keys: ReadonlySet<string>, codes: string[]) => codes.some(c => keys.has(c))

/** Combine keyboard and the first connected gamepad's left stick; result length ≤ 1. */
export function readInput(keys: ReadonlySet<string>, pads: readonly (GamepadLike | null)[], deadzone: number): MoveInput {
  let strafe = (any(keys, RIGHT) ? 1 : 0) - (any(keys, LEFT) ? 1 : 0)
  let forward = (any(keys, FORWARD) ? 1 : 0) - (any(keys, BACK) ? 1 : 0)

  const pad = pads.find(p => p?.connected)
  if (pad && pad.axes.length >= 2) {
    const sx = pad.axes[0], sy = -pad.axes[1] // stick up is negative Y
    if (Math.hypot(sx, sy) >= deadzone) { strafe += sx; forward += sy }
  }

  const len = Math.hypot(strafe, forward)
  if (len > 1) { strafe /= len; forward /= len }
  return { strafe: strafe || 0, forward: forward || 0 }
}

/** Input → world-space XZ displacement for a camera yaw (A-Frame/three: forward is −Z at yaw 0). */
export function toWorldDelta(input: MoveInput, yaw: number, speed: number, dt: number): Vec2 {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), step = speed * dt
  return {
    x: (-sin * input.forward + cos * input.strafe) * step,
    z: (-cos * input.forward - sin * input.strafe) * step,
  }
}
