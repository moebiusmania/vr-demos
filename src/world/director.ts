import { Color, Vector3 } from 'three'
import { Controls } from '../input/controls'
import { hub } from '../stages/hub'
import { labyrinth } from '../stages/labyrinth'
import { ready } from '../stages/ready'
import { robots } from '../stages/robots'
import { spinningCube } from '../stages/spinning-cube'
import type { Score } from '../sound/music'
import type { Sound } from '../sound/sound'
import type { Place, Stage, World } from '../stages/stage'
import { train } from '../stages/train'
import { IRIS_OPEN, type LensStereoEffect } from '../stereo/lens-stereo-effect'
import { preload } from './assets'
import { Reticle } from './reticle'

const PLACES: Record<Place, (world: World) => Promise<Stage>> = { ready, hub, 'spinning-cube': spinningCube, train, labyrinth, robots }
const MUSIC: Record<Place, Score | null> = { ready: null, hub: 'hub', 'spinning-cube': 'cube', train: 'hub', labyrinth: 'labyrinth', robots: 'robots' }
const CLOTH = 0.15, PRESS = 0.35 // how loud the circle and a press are
const OPEN_TIME = 0.75, CLOSE_TIME = 0.4 // s
const RETRY = 2000 // ms between attempts when a download fails

const NIGHT = '#2a1436', LAMP = '#ffc42e'

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** Runs one place at a time and moves between them behind a closing and opening iris. */
export class Director {
  private stage: Stage | null = null
  private place: Place = 'ready'
  private readonly controls: Controls
  private readonly reticle = new Reticle()
  private readonly eye = new Vector3()
  private readonly gaze = new Vector3()
  private busy = false
  private loading = false
  private openness = 0
  private opening = false
  private onShut: (() => void) | null = null
  private clock = 0
  private readonly backdrop = new Color(NIGHT)
  private readonly world: World
  private readonly sound: Sound

  /** first: where the "phone in the viewer" sign leads, once; after that everything goes by the hub. */
  constructor(world: Omit<World, 'blink' | 'faceYaw'> & { sound: Sound }, private readonly head: { rotation: { y: number } }, private readonly effect: LensStereoEffect, private first: Place) {
    this.world = {
      ...world,
      faceYaw: yaw => { world.rig.rotation.y = yaw - head.rotation.y },
      blink: change => void this.behindIris(async () => change()),
    }
    this.sound = world.sound
    this.controls = new Controls(world.renderer.domElement)
    world.scene.background = this.backdrop
    world.scene.add(this.reticle.root)
    effect.iris = 0
  }

  begin(): void {
    void this.go('ready')
  }

  private async go(place: Place): Promise<void> {
    this.sound.leave()
    this.place = place
    await this.behindIris(async () => {
      this.stage?.dispose() // before loading, so two panoramas never sit in memory together
      this.stage = null
      this.world.rig.rotation.y = -this.head.rotation.y
      this.loading = true
      this.backdrop.set(LAMP)
      while (!this.stage) {
        try {
          this.stage = await PLACES[place](this.world)
        } catch (error) {
          console.error(`Could not open ${place}, trying again`, error)
          await pause(RETRY)
        }
      }
      this.loading = false
      this.backdrop.set(NIGHT)
      if (place !== 'labyrinth') this.world.faceYaw(0)
      this.sound.enter(MUSIC[place])
    })
    if (place === 'hub') void preload('spinning-cube').then(() => preload('labyrinth')).then(() => preload('robots')).then(() => preload('train'))
  }

  private async behindIris(change: () => Promise<void>): Promise<void> {
    if (this.busy) return
    this.busy = true
    this.opening = false
    if (this.openness > 0) {
      this.sound.signal('shut', CLOTH)
      await new Promise<void>(resolve => { this.onShut = resolve })
    }
    await change()
    this.sound.signal('open', CLOTH)
    this.opening = true
    this.busy = false
  }

  update(dt: number): void {
    this.clock += dt
    this.moveIris(Math.min(dt, 0.05))
    const input = this.controls.read()
    if (input.select || input.back) this.sound.wake()
    const { camera } = this.world
    camera.updateWorldMatrix(true, false)
    camera.getWorldPosition(this.eye)
    camera.getWorldDirection(this.gaze)
    this.sound.update(camera.matrixWorldInverse)
    const next = this.stage?.update({ dt: Math.min(dt, 0.25), time: this.clock, input: this.busy ? { ...input, select: false, back: false, trigger: false, action: false, tap: null } : input, eye: this.eye, gaze: this.gaze })
    camera.updateWorldMatrix(true, false)
    camera.getWorldPosition(this.eye) // the stage may have moved you
    const aim = this.stage?.reticle
    this.reticle.update(dt, this.eye, this.gaze, !!aim, !!aim?.onTarget, aim?.distance ?? 3)
    if (next && !this.busy) {
      this.sound.signal(this.place === 'ready' ? 'chime' : next === 'hub' ? 'home' : 'press', PRESS)
      void this.go(next === 'hub' ? this.first : next)
      this.first = 'hub'
    }
  }

  private moveIris(dt: number): void {
    this.openness = Math.max(0, Math.min(1, this.openness + (this.opening ? dt / OPEN_TIME : -dt / CLOSE_TIME)))
    if (this.openness === 0 && this.onShut) {
      this.onShut()
      this.onShut = null
    }
    const eased = this.openness ** 2 * (3 - 2 * this.openness)
    // While a place loads there is nothing to see but the lamp-coloured backdrop, through a small
    // breathing hole: enough to say the app is alive.
    this.effect.iris = this.loading ? 0.05 + 0.02 * Math.sin(this.clock * 5) : eased * IRIS_OPEN
  }
}
