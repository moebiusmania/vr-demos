import { DynamicDrawUsage, Euler, Group, InstancedMesh, MathUtils, Matrix4, Mesh, Quaternion, Vector3, type Material, type Object3D } from 'three'
import { ease } from './effects'

const HELD = new Vector3(0.28, -0.365, -0.66) // m from your eyes to the grip
const SIZE = 0.85
const LAG = 20 // 1/s; how fast it follows your gaze
// The corners of its far end as you see it, held normally and tipped up, and what it needs to the right
// of your eyes. A wall that is nearer than that makes it tuck in, tip up, or go out of sight.
const TIP = [[0.19, -0.1, -1.1], [0.36, -0.1, -1.1], [0.36, -0.4, -1]].map(at => new Vector3(...at))
const TIP_UP = [[0.19, 0, -0.56], [0.36, 0, -0.56], [0.19, -0.6, -0.5], [0.36, -0.6, -0.5]].map(at => new Vector3(...at))
const RIGHT = [new Vector3(0.45, 0, 0)]
const BACK = 0.045, UP = 0.11 // m and rad of its kick; the view never kicks
const AWAY = 0.55 // m lower while it is out of sight

/** The foam dart blaster, held low on your right. */
export class Blaster {
  readonly root = new Group()
  private readonly mouth: Object3D
  private readonly facing = new Quaternion()
  private readonly tilt = new Quaternion()
  private readonly angles = new Euler()
  private readonly offset = new Vector3()
  private recoil = 0
  private raised = 0
  private tucked = 0
  private away = 1
  private started = false
  private clock = 0

  constructor(model: Object3D) {
    const mouth = model.getObjectByName('Aperture')
    if (!mouth) throw new Error('The blaster has no Aperture')
    this.mouth = mouth
    model.position.set(0, 0, 0)
    this.root.add(model)
    this.root.scale.setScalar(SIZE)
  }

  /** Where darts leave it. */
  muzzle(to: Vector3): Vector3 {
    this.root.updateWorldMatrix(true, true)
    return this.mouth.getWorldPosition(to)
  }

  kick(): void {
    this.recoil = 1
  }

  /** free: m from your eyes to what is next that way. walked: m since the last frame. */
  update(dt: number, eye: Vector3, view: Quaternion, free: (way: Vector3) => number, walked: number, hidden: boolean): void {
    this.clock += walked
    if (this.started) this.facing.slerp(view, 1 - Math.exp(-LAG * dt))
    else this.facing.copy(view)
    this.started = true
    // m missing to the worst of these corners, seen from your eyes
    const missing = (corners: Vector3[], tucked: number) => Math.max(...corners.map(at => {
      const far = this.offset.copy(at).setX(at.x - tucked).length()
      return far - free(this.offset.applyQuaternion(this.facing).normalize())
    }))
    this.recoil = ease(this.recoil, 0, 13, dt)
    this.tucked = ease(this.tucked, MathUtils.clamp(missing(RIGHT, 0), 0, 0.15), 9, dt)
    this.raised = ease(this.raised, MathUtils.clamp((missing(TIP, this.tucked) + 0.1) / 0.45, 0, 1), 9, dt)
    this.away = ease(this.away, hidden ? 1 : MathUtils.clamp((missing(TIP_UP, this.tucked) + 0.1) / 0.1, 0, 1), 10, dt)
    this.root.visible = this.away < 0.95

    this.offset.copy(HELD)
    this.offset.x -= this.tucked
    this.offset.y += 0.006 * Math.sin(this.clock * 7) - AWAY * this.away - 0.04 * this.raised
    this.offset.z += BACK * this.recoil + 0.3 * this.raised + 0.25 * this.away
    this.root.position.copy(eye).add(this.offset.applyQuaternion(this.facing))
    // A little to the left, toward what you are looking at.
    this.tilt.setFromEuler(this.angles.set(UP * this.recoil + 1.05 * this.raised, 0.05, 0))
    this.root.quaternion.copy(this.facing).multiply(this.tilt)
  }
}

const SPEED = 22 // m/s
const KEPT = 20
const DEPTH = 0.02 // m that the soft tip gives way

interface Flight { from: Vector3; end: () => Vector3; hit: () => void; holder: Object3D; flown: number }
/** Stuck: where it is, seen from what it sticks to. */
interface Dart { flight: Flight | null; holder: Object3D; place: Matrix4 }

/** The last twenty foam darts, in the air or sticking to something. */
export class Darts {
  readonly root: InstancedMesh
  private readonly darts: Dart[] = []
  private next = 0
  private readonly at = new Vector3()
  private readonly way = new Vector3()
  private readonly turn = new Quaternion()
  private readonly size = new Vector3(1, 1, 1)
  private readonly matrix = new Matrix4()

  constructor(dart: Mesh) {
    this.root = new InstancedMesh(dart.geometry, dart.material as Material, KEPT)
    this.root.instanceMatrix.setUsage(DynamicDrawUsage)
    this.root.frustumCulled = false
    this.root.count = 0
  }

  /** end: where it will hit, which may move. holder: what it sticks to then. */
  fire(from: Vector3, end: () => Vector3, holder: Object3D, hit: () => void): void {
    // An old dart may still have a hit to report: do it now rather than never.
    this.darts[this.next]?.flight?.hit()
    this.darts[this.next] = { flight: { from: from.clone(), end, hit, holder, flown: 0 }, holder, place: new Matrix4() }
    this.next = (this.next + 1) % KEPT
  }

  /** Take every dart away. */
  clear(): void {
    this.darts.length = this.next = 0
  }

  update(dt: number): void {
    this.darts.forEach((dart, i) => {
      if (dart.flight) this.fly(dart, dart.flight, dt)
      if (!dart.flight) this.matrix.multiplyMatrices(dart.holder.matrixWorld, dart.place)
      this.root.setMatrixAt(i, this.matrix)
    })
    this.root.count = this.darts.length
    this.root.instanceMatrix.needsUpdate = true
  }

  private fly(dart: Dart, flight: Flight, dt: number): void {
    const end = flight.end()
    const distance = this.way.copy(end).sub(flight.from).length()
    this.way.divideScalar(distance || 1)
    flight.flown += SPEED * dt
    const there = flight.flown >= distance
    this.at.copy(flight.from).addScaledVector(this.way, there ? distance + DEPTH : flight.flown)
    this.turn.setFromUnitVectors(AHEAD, this.way)
    this.matrix.compose(this.at, this.turn, this.size)
    if (!there) return
    dart.holder.updateWorldMatrix(true, false)
    dart.place.copy(dart.holder.matrixWorld).invert().multiply(this.matrix)
    dart.flight = null
    flight.hit()
  }

  dispose(): void {
    this.root.dispose()
    this.root.geometry.dispose()
    ;(this.root.material as Material).dispose()
  }
}

const AHEAD = new Vector3(0, 0, -1)
