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
  data: { thickness: number }
  regenerate(): void
}

/**
 * Walk the rig with WASD/arrows or a gamepad's left stick, toward where the head looks,
 * sliding along maze walls. Reaching the goal builds a new maze and returns to the start.
 */
AFRAME.registerComponent('maze-locomotion', {
  schema: {
    world: { type: 'selector', default: '#maze' },
    camera: { type: 'selector', default: '[camera]' },
    speed: { type: 'number', default: 2 },
    radius: { type: 'number', default: 0.3 },
    deadzone: { type: 'number', default: 0.15 },
    goalRadius: { type: 'number', default: 0.8 },
  },

  keys: new Set<string>(),

  init() {
    this.keys = new Set()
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
  },

  tick(_time: number, deltaMs: number) {
    const world = this.world()
    if (!world || !deltaMs) return
    const dt = Math.min(deltaMs / 1000, 0.1) // cap step so walls can't be skipped on slow frames

    const pads = navigator.getGamepads?.() ?? []
    const input = readInput(this.keys, pads, this.data.deadzone)
    if (!input.strafe && !input.forward) return

    this.data.camera.object3D.getWorldQuaternion(quat)
    euler.setFromQuaternion(quat)
    const delta = toWorldDelta(input, euler.y, this.data.speed, dt)

    const pos = this.el.object3D.position
    const next = moveWithCollision({ x: pos.x, z: pos.z }, delta, world.walls, this.data.radius, world.data.thickness)
    pos.x = next.x
    pos.z = next.z

    if (Math.hypot(pos.x - world.goal.x, pos.z - world.goal.z) < this.data.goalRadius) world.regenerate()
  },
})
