import type { Vec2 } from '../maze/generate'
import { turnBetween } from '../maze/walker'
import { RADIUS } from './body'
import { LEVEL, type Rect } from './level'

export type Zone = 'corridor' | 'big' | 'pit' | 'last'
export type Kind = 'Box' | 'Drum' | 'Egg'

export interface Robot { kind: Kind; colour: string; height: number; radius: number; zone: Zone }

/**
 * m between two robots, or a robot and a block. Wider than the visitor, so that robots who fall
 * asleep side by side never close off the way.
 */
export const CLEAR = 0.8
const POLITE = 0.6 // m left between a robot and the visitor
const SPEED = [0.3, 0.7], WALK = [2, 6], PAUSE = [0.5, 2] // m/s, s, s
const TURN = 1.6 // rad/s
const AHEAD = 0.6 // m that must be free before a robot sets off
const TRIES = 16

/** Where robots may stand, with all of their body: just inside the walls. */
export const ZONES: Record<Zone, Rect[]> = {
  corridor: [{ x1: -1.9, x2: 1.9, z1: -12.9, z2: -4.2 }],
  big: [ // round the sunken middle
    { x1: -10.9, x2: 2.9, z1: -16, z2: -13.1 }, { x1: -10.9, x2: 2.9, z1: -23.9, z2: -21 },
    { x1: -10.9, x2: -7.5, z1: -23.9, z2: -13.1 }, { x1: -0.5, x2: 2.9, z1: -23.9, z2: -13.1 },
  ],
  pit: [{ x1: -7.4, x2: -0.6, z1: -20.9, z2: -16.1 }],
  last: [{ x1: -16.9, x2: -11.1, z1: -21.4, z2: -15.6 }],
}

const { door, button } = LEVEL
/** Kept free: in front of the doorway, on both sides, and around the button. */
const KEEP: Rect[] = [
  { x1: door.x - 1.2, x2: door.x + 1.2, z1: door.z1, z2: door.z2 },
  { x1: button.x - 1.2, x2: button.x + 1.2, z1: button.z - 1.2, z2: button.z + 1.2 },
]
const OBSTACLES: Rect[] = [...LEVEL.blocks, ...LEVEL.ramps]

const distance = (r: Rect, x: number, z: number) => Math.hypot(Math.max(r.x1 - x, 0, x - r.x2), Math.max(r.z1 - z, 0, z - r.z2))

/** A wind-up robot on its own little way: it walks, stops, turns, and minds its own business. */
export class Wanderer {
  x = 0
  z = 0
  /** 0 looks along -z. */
  yaw: number
  /** m walked during the last step. */
  walked = 0
  asleep = false
  private heading: number
  private speed = 0
  private left = 0 // s of the walk or the pause
  private walking = false

  /** others: everyone who is already there, and whoever joins the list later. */
  constructor(readonly robot: Robot, private readonly random: () => number, private readonly others: readonly Wanderer[]) {
    this.yaw = this.heading = this.between(-Math.PI, Math.PI)
    const zones = ZONES[robot.zone]
    do {
      const zone = zones[Math.floor(random() * zones.length)]
      this.x = this.between(zone.x1, zone.x2)
      this.z = this.between(zone.z1, zone.z2)
    } while (!this.fits(this.x, this.z))
    this.left = this.between(0, PAUSE[1])
  }

  private between(least: number, most: number): number {
    return least + this.random() * (most - least)
  }

  private fits(x: number, z: number, visitor?: Vec2): boolean {
    const { radius, zone } = this.robot
    if (!ZONES[zone].some(r => x - radius >= r.x1 && x + radius <= r.x2 && z - radius >= r.z1 && z + radius <= r.z2)) return false
    if (KEEP.some(r => distance(r, x, z) < radius) || OBSTACLES.some(r => distance(r, x, z) < radius + CLEAR)) return false
    if (this.others.some(o => o !== this && Math.hypot(o.x - x, o.z - z) < radius + o.robot.radius + CLEAR)) return false
    if (!visitor) return true
    const near = Math.hypot(visitor.x - x, visitor.z - z)
    // Someone who came closer than that may be walked away from.
    return near >= radius + RADIUS + POLITE || near > Math.hypot(visitor.x - this.x, visitor.z - this.z)
  }

  step(dt: number, visitor: Vec2): void {
    this.walked = 0
    if (this.asleep) return
    const turn = turnBetween(this.yaw, this.heading)
    if (Math.abs(turn) > 1e-3) {
      this.yaw += Math.sign(turn) * Math.min(Math.abs(turn), TURN * dt)
      return
    }
    this.left -= dt
    if (this.walking) {
      const x = this.x - Math.sin(this.yaw) * this.speed * dt, z = this.z - Math.cos(this.yaw) * this.speed * dt
      if (this.left > 0 && this.fits(x, z, visitor)) {
        this.x = x
        this.z = z
        this.walked = this.speed * dt
        return
      }
      this.walking = false
      this.left = this.between(PAUSE[0], PAUSE[1])
    } else if (this.left <= 0) this.setOff(visitor)
  }

  /** Pick a direction with some room in it, or wait a little longer. */
  private setOff(visitor: Vec2): void {
    for (let i = 0; i < TRIES; i++) {
      const heading = this.between(-Math.PI, Math.PI)
      if (!this.fits(this.x - Math.sin(heading) * AHEAD, this.z - Math.cos(heading) * AHEAD, visitor)) continue
      this.heading = heading
      this.speed = this.between(SPEED[0], SPEED[1])
      this.left = this.between(WALK[0], WALK[1])
      this.walking = true
      return
    }
    this.left = PAUSE[0]
  }
}
