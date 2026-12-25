import { Group, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3, type ColorRepresentation, type Object3D, type Sprite } from 'three'
import type { Timetable } from '../ride/timetable'
import { character } from './assets'
import { contactShadow, ease, glow } from './effects'

const X = new Vector3(1, 0, 0)

/** Cube: spins without end, but keeps its eyes on you for as long as it can. */
export class CubeToy {
  readonly root = new Group()
  /** 0 calm, 1 arms up and hopping. */
  joy = 0
  onBlink: (() => void) | null = null
  private readonly body: Object3D
  private readonly pupils: Object3D[]
  private readonly arms: Object3D[]
  private readonly key: Object3D
  private readonly lids: { lid: Object3D; rest: Quaternion }[]
  private readonly look = { yaw: 0, pitch: 0 }
  private readonly viewer = new Vector3()
  private readonly turn = new Quaternion()
  private cheer = 0
  private clock = 0
  private blinkAt = 1.5

  static async load(speed: number): Promise<CubeToy> {
    return new CubeToy(await character('Cube'), speed)
  }

  private constructor(model: Object3D, private readonly speed: number) {
    const part = (name: string) => {
      const found = model.getObjectByName(name)
      if (!found) throw new Error(`Cube has no ${name}`)
      return found
    }
    this.body = model
    this.pupils = [part('PupilL'), part('PupilR')]
    this.arms = [part('ArmL'), part('ArmR')]
    this.key = part('Key')
    this.lids = [part('LidL'), part('LidR')].map(lid => ({ lid, rest: lid.quaternion.clone() }))
    this.root.add(model)
  }

  update(dt: number, eye: Vector3): void {
    this.clock += dt
    this.cheer = ease(this.cheer, this.joy, 9, dt)
    this.body.rotation.y += this.speed * dt
    this.key.rotation.y -= this.speed * 3.2 * dt

    const hop = Math.abs(Math.sin(this.clock * 6)) * this.cheer
    const squash = 1 + 0.02 * Math.sin(this.clock * 2.4) + 0.07 * this.cheer * Math.sin(this.clock * 12)
    this.body.position.y = hop * 0.1
    this.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash))
    this.arms.forEach((arm, i) => {
      const side = i === 0 ? -1 : 1
      arm.rotation.z = side * (0.12 * Math.sin(this.clock * 2.4 + i) + this.cheer * (1.75 + 0.35 * Math.sin(this.clock * 14)))
    })

    // Eyes lead the turn: they catch you early, hold on, and let go once you are out of sight.
    this.body.updateWorldMatrix(true, false)
    this.body.worldToLocal(this.viewer.copy(eye))
    const yaw = Math.atan2(this.viewer.x, this.viewer.z)
    const pitch = Math.atan2(this.viewer.y - 0.66, Math.hypot(this.viewer.x, this.viewer.z))
    const seen = Math.abs(yaw) < 1.9
    this.look.yaw = ease(this.look.yaw, seen ? MathUtils.clamp(yaw, -0.42, 0.42) : 0, 9, dt)
    this.look.pitch = ease(this.look.pitch, seen ? MathUtils.clamp(pitch, -0.3, 0.3) : 0, 9, dt)
    for (const pupil of this.pupils) pupil.rotation.set(-this.look.pitch, this.look.yaw, 0)

    const t = this.clock - this.blinkAt
    if (t > 0 && t <= dt) this.onBlink?.()
    if (t > 0.24) this.blinkAt = this.clock + 1.6 + Math.random() * 3.4
    const shut = t > 0 ? Math.sin(Math.min(1, t / 0.24) * Math.PI) : 0
    for (const { lid, rest } of this.lids) lid.quaternion.copy(rest).multiply(this.turn.setFromAxisAngle(X, shut * 1.95))
  }
}

/** The golden star: the labyrinth's marker, asleep and shining. */
export class StarToy {
  readonly root = new Group()
  /** 0 asleep, 1 spinning and flaring. */
  joy = 0
  private readonly halo: Sprite
  private readonly body: Object3D
  private flare = 0
  private clock = Math.random() * 10

  static async load(brightness: number): Promise<StarToy> {
    return new StarToy(await character('Star'), brightness)
  }

  private constructor(model: Object3D, private readonly brightness: number) {
    model.traverse(o => {
      if (!(o instanceof Mesh)) return
      o.material = (o.material as MeshStandardMaterial).clone()
      if (o.material.name !== 'star_gold') return
      // The brighter it shines, the less it takes from other lights, so it stays gold in the dark.
      o.material.color.multiplyScalar(1 - 0.8 * brightness)
      o.material.emissive.set('#ffb000')
      o.material.emissiveIntensity = 0.8 * brightness
    })
    this.body = model
    this.halo = glow('#ffb52e', 2.1, 0.45 * brightness)
    this.root.add(model, this.halo)
  }

  update(dt: number): void {
    this.clock += dt
    this.flare = ease(this.flare, this.joy, 7, dt)
    this.body.rotation.y += (1.5 + 14 * this.flare) * dt
    this.body.position.y = 0.07 * Math.sin(this.clock * 1.7)
    this.body.scale.setScalar(1 + 0.12 * this.flare)
    this.halo.scale.setScalar(2.1 + 0.12 * Math.sin(this.clock * 2.3) + 3.2 * this.flare)
    this.halo.material.opacity = this.brightness * (0.45 + 0.35 * this.flare)
  }

  dispose(): void {
    this.body.traverse(o => { if (o instanceof Mesh) (o.material as MeshStandardMaterial).dispose() })
    this.halo.material.dispose()
  }
}

const AXLE = 0.78 // m from the middle of a car to each pair of wheels
const WHEEL = 0.3 // m, radius

/** One car of the wooden train, standing on the track. Its root points along -z. */
export class Car {
  readonly root: Group = new Group()
  readonly up = new Vector3()
  readonly ahead = new Vector3()
  private readonly wheels: Object3D[]
  private readonly key: Object3D | undefined
  private readonly right = new Vector3()
  private readonly basis = new Matrix4()

  /** paint: another colour for the wagon's sides. */
  static async load(kind: 'Engine' | 'Wagon', paint?: ColorRepresentation): Promise<Car> {
    const model = await character(kind)
    let own: MeshStandardMaterial | null = null
    if (paint) model.traverse(o => {
      if (!(o instanceof Mesh) || (o.material as MeshStandardMaterial).name !== 'wagon_paint') return
      own ??= (o.material as MeshStandardMaterial).clone()
      own.color.set(paint)
      o.material = own
    })
    return new Car(model, own)
  }

  private constructor(model: Object3D, private readonly own: MeshStandardMaterial | null) {
    this.wheels = model.children.filter(o => o.name.startsWith('Wheel'))
    this.key = model.children.find(o => o.name.startsWith('Winder'))
    this.root.add(model)
  }

  /** Stand on the track with the middle this far along it. */
  place(track: Timetable, distance: number): void {
    const back = track.pose(distance - AXLE), front = track.pose(distance + AXLE)
    this.ahead.copy(front.at).sub(back.at).normalize()
    this.root.position.copy(front.at).add(back.at).multiplyScalar(0.5)
    const bank = (front.bank + back.bank) / 2
    this.right.set(-this.ahead.z, 0, this.ahead.x).normalize()
    this.up.crossVectors(this.right, this.ahead)
    this.right.applyAxisAngle(this.ahead, bank)
    this.up.applyAxisAngle(this.ahead, bank)
    this.root.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.right, this.up, this.ahead.clone().negate()))
  }

  /** travelled: metres since the last frame. The key keeps ticking round while the train waits. */
  roll(dt: number, travelled: number): void {
    for (const wheel of this.wheels) wheel.rotation.x -= travelled / WHEEL
    if (this.key) this.key.rotation.z += 0.5 * dt + 0.9 * travelled
  }

  /** Shapes and materials are shared with every other car, except a repainted one. */
  dispose(): void {
    this.own?.dispose()
  }
}

const AIM = Math.cos(0.25) // looking within this angle of the token's middle counts as aiming at it

/** The way home: a token on the floor. Look down at it, then press or tap. */
export class HomeToken {
  readonly root = new Group()
  aimed = false
  onAim: (() => void) | null = null
  private readonly model: Object3D
  private readonly shadow = contactShadow(0.46, 0.5)
  private readonly toward = new Vector3()
  private lift = 0
  private shown = 0

  static async load(size: number): Promise<HomeToken> {
    return new HomeToken(await character('Home'), size)
  }

  private constructor(model: Object3D, private readonly size: number) {
    this.model = model
    this.root.add(model, this.shadow)
    this.root.scale.setScalar(size)
  }

  /** visible: hide it while nobody is looking down, so it never gets in the way. */
  update(dt: number, eye: Vector3, gaze: Vector3, visible: boolean): void {
    const before = this.aimed
    this.aimed = visible && this.toward.copy(this.root.position).sub(eye).normalize().dot(gaze) > AIM
    if (this.aimed && !before) this.onAim?.()
    this.shown = ease(this.shown, visible ? 1 : 0, 10, dt)
    this.lift = ease(this.lift, this.aimed ? 1 : 0, 12, dt)
    this.root.visible = this.shown > 0.02
    this.root.scale.setScalar(this.size * this.shown)
    this.model.position.y = 0.02 + 0.12 * this.lift
    this.model.scale.setScalar(1 + 0.12 * this.lift)
  }

  dispose(): void {
    this.shadow.geometry.dispose()
    ;(this.shadow.material as MeshBasicMaterial).dispose()
  }
}
