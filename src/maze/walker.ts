import type { Vec2 } from './generate'

export interface Pose extends Vec2 { yaw: number }

/** Signed shortest turn from one yaw to another, in (-π, π]. */
export function turnBetween(from: number, to: number): number {
  const d = (to - from) % (2 * Math.PI)
  return d > Math.PI ? d - 2 * Math.PI : d <= -Math.PI ? d + 2 * Math.PI : d
}

/**
 * Follows the solution route on its own. At a corner or dead end it first turns on the spot,
 * then walks; legs join cell centres, so they never touch a wall.
 */
export class Autowalk {
  private leg = 0

  constructor(private readonly route: Vec2[], private readonly speed: number, private readonly turnSpeed: number) {}

  step(pose: Pose, dt: number): Pose {
    const target = this.route[this.leg]
    if (!target) return pose
    const dx = target.x - pose.x, dz = target.z - pose.z
    const distance = Math.hypot(dx, dz), stride = this.speed * dt

    if (distance > 1e-6) {
      const turn = turnBetween(pose.yaw, Math.atan2(-dx, -dz))
      if (Math.abs(turn) > 1e-3) {
        return { ...pose, yaw: pose.yaw + Math.sign(turn) * Math.min(Math.abs(turn), this.turnSpeed * dt) }
      }
    }
    if (distance <= stride) {
      this.leg++
      return { ...pose, x: target.x, z: target.z }
    }
    return { ...pose, x: pose.x + (dx / distance) * stride, z: pose.z + (dz / distance) * stride }
  }
}
