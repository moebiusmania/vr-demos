import { moveWithCollision } from '../maze/collision'
import type { Vec2, Wall } from '../maze/generate'
import { blockAt, groundAt, THICKNESS } from './level'

export const RADIUS = 0.3 // m
export const STEP_UP = 0.2 // m you can climb without a jump
export const JUMP_HEIGHT = 0.55 // m
export const JUMP_TIME = 0.6 // s, from the floor back to it
const GRAVITY = 8 * JUMP_HEIGHT / JUMP_TIME ** 2
const TAKE_OFF = GRAVITY * JUMP_TIME / 2 // m/s
const GLIDE = 3 // m/s up or down a small rise, so that the view never snaps
const TICK = 1 / 60, STRIDE = 0.1 // s and m: longer steps are cut up, however slow the frame

export interface Round extends Vec2 { radius: number }

/** The visitor's body: feet at y. It slides along walls, glides over steps, falls and jumps. */
export class Body {
  y: number
  onGround = true
  private rise = 0 // m/s

  constructor(public x: number, public z: number) {
    this.y = this.support(x, z)
  }

  /** What feet would stand on here. */
  private support(x: number, z: number): number {
    return Math.max(groundAt(x, z), blockAt(x, z) ?? -Infinity)
  }

  /** False in the air: there is nothing to push off from. */
  jump(): boolean {
    if (!this.onGround) return false
    this.onGround = false
    this.rise = TAKE_OFF
    return true
  }

  step(delta: Vec2, dt: number, walls: Wall[], others: readonly Round[]): { landed: boolean } {
    const pieces = Math.max(1, Math.ceil(dt / TICK - 1e-6), Math.ceil(Math.hypot(delta.x, delta.z) / STRIDE - 1e-6))
    let landed = false
    for (let i = 0; i < pieces; i++) {
      // One axis at a time, to slide along whatever is in the way.
      this.move({ x: delta.x / pieces, z: 0 }, walls, others)
      this.move({ x: 0, z: delta.z / pieces }, walls, others)
      if (this.fall(dt / pieces)) landed = true
    }
    return { landed }
  }

  private move(delta: Vec2, walls: Wall[], others: readonly Round[]): void {
    const next = moveWithCollision(this, delta, walls, RADIUS, THICKNESS)
    if (this.support(next.x, next.z) - this.y > STEP_UP) return
    const near = (from: Vec2, o: Round) => Math.hypot(from.x - o.x, from.z - o.z)
    if (others.some(o => near(next, o) < RADIUS + o.radius && near(next, o) < near(this, o))) return
    this.x = next.x
    this.z = next.z
  }

  /** Returns true when the feet have just come down. */
  private fall(dt: number): boolean {
    const ground = this.support(this.x, this.z)
    if (this.onGround) {
      if (this.y - ground <= STEP_UP) {
        this.y += Math.max(-GLIDE * dt, Math.min(GLIDE * dt, ground - this.y))
        return false
      }
      this.onGround = false
      this.rise = 0
    }
    this.y += this.rise * dt - GRAVITY * dt * dt / 2
    this.rise -= GRAVITY * dt
    if (this.y > ground || this.rise > 0) return false
    this.onGround = true
    this.y = Math.max(this.y, Math.min(ground, this.y + GLIDE * dt)) // caught a little below a block's edge: glide up
    if (ground - this.y < GLIDE * dt) this.y = ground
    return true
  }
}
