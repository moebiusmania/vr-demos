import AFRAME from 'aframe'
import * as THREE from 'three'
import { moveWithCollision } from '../../src/maze/collision'
import { readInput, toWorldDelta } from '../../src/maze/input'

const euler = new THREE.Euler(0, 0, 0, 'YXZ')
const quat = new THREE.Quaternion()

interface MazeWorld {
  walls: import('../../src/maze/generate').Wall[]
  start: { x: number; z: number }
  startYaw: number
  goal: { x: number; z: number }
  path: { x: number; z: number }[]
  data: { thickness: number }
  regenerate(): void
}

/**
 * Walk the rig with WASD/arrows or a gamepad's left stick, toward where the head looks,
 * sliding along maze walls. Reaching the goal builds a new maze and returns to the start.
 * If no movement input arrives within `autoDelay` ms of loading, it walks the solution
 * route by itself, maze after maze, until the first input.
 */
AFRAME.registerComponent('maze-locomotion', {
  schema: {
    world: { type: 'selector', default: '#maze' },
    camera: { type: 'selector', default: '[camera]' },
    speed: { type: 'number', default: 2 },
    radius: { type: 'number', default: 0.3 },
    deadzone: { type: 'number', default: 0.15 },
    goalRadius: { type: 'number', default: 0.8 },
    turnSpeed: { type: 'number', default: Math.PI }, // rad/s the autowalk turns at corners
    autoDelay: { type: 'number', default: 3000 }, // ms without input before the autowalk starts
  },

  keys: new Set<string>(),
  idleMs: 0,
  manual: false,
  waypoint: 0,

  init() {
    this.keys = new Set()
    this.idleMs = 0
    this.manual = false // set by the first input; the autowalk never resumes
    this.waypoint = 0
    this.onKeyDown = this.onKeyDown.bind(this)
    this.onKeyUp = this.onKeyUp.bind(this)
    this.onBlur = this.onBlur.bind(this)
    this.resetToStart = this.resetToStart.bind(this)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    this.data.world.addEventListener('maze-ready', this.resetToStart)
    if (this.world()?.walls.length) this.resetToStart()
  },

  remove() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.data.world.removeEventListener('maze-ready', this.resetToStart)
  },

  onKeyDown(e: KeyboardEvent) { this.keys.add(e.code) },
  onKeyUp(e: KeyboardEvent) { this.keys.delete(e.code) },
  onBlur() { this.keys.clear() },

  world(): MazeWorld | undefined {
    return (this.data.world as AFRAME.Entity | null)?.components['maze-world'] as unknown as MazeWorld | undefined
  },

  resetToStart() {
    const world = this.world()
    if (!world) return
    this.el.object3D.position.set(world.start.x, 0, world.start.z)
    this.el.object3D.rotation.set(0, world.startYaw, 0) // face an open passage
    this.waypoint = 0
  },

  tick(_time: number, deltaMs: number) {
    const world = this.world()
    if (!world || !deltaMs) return
    const dt = Math.min(deltaMs / 1000, 0.1) // cap step so walls can't be skipped on slow frames

    const pads = navigator.getGamepads?.() ?? []
    const input = readInput(this.keys, pads, this.data.deadzone)
    const pos = this.el.object3D.position

    if (input.strafe || input.forward) {
      this.manual = true
      this.cameraObject().getWorldQuaternion(quat)
      euler.setFromQuaternion(quat)
      const delta = toWorldDelta(input, euler.y, this.data.speed, dt)
      const next = moveWithCollision({ x: pos.x, z: pos.z }, delta, world.walls, this.data.radius, world.data.thickness)
      pos.x = next.x
      pos.z = next.z
    } else if (!this.manual) {
      this.idleMs += deltaMs
      if (this.idleMs < this.data.autoDelay) return
      this.autowalk(world, dt)
    } else return

    if (Math.hypot(pos.x - world.goal.x, pos.z - world.goal.z) < this.data.goalRadius) world.regenerate()
  },

  cameraObject() {
    return this.data.camera.object3D as THREE.Object3D
  },

  /**
   * Step toward the next route waypoint; centre-to-centre legs never touch a wall. At a
   * corner (90°) or dead end (180°) it first turns on the spot to face the way it will walk.
   */
  autowalk(world: MazeWorld, dt: number) {
    const target = world.path[this.waypoint]
    if (!target) return
    const pos = this.el.object3D.position
    const dx = target.x - pos.x, dz = target.z - pos.z
    const dist = Math.hypot(dx, dz), step = this.data.speed * dt
    if (dist > 1e-6) {
      const rot = this.el.object3D.rotation
      const diff = THREE.MathUtils.euclideanModulo(Math.atan2(-dx, -dz) - rot.y + Math.PI, 2 * Math.PI) - Math.PI
      if (Math.abs(diff) > 1e-3) {
        rot.y += Math.sign(diff) * Math.min(Math.abs(diff), this.data.turnSpeed * dt)
        return
      }
    }
    if (dist <= step) {
      pos.x = target.x
      pos.z = target.z
      this.waypoint++
    } else {
      pos.x += (dx / dist) * step
      pos.z += (dz / dist) * step
    }
  },
})
