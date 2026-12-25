import { Color, DirectionalLight, Group, MathUtils, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three'
import { turnBetween } from '../maze/walker'
import { RIDE_TIME, Timetable, type RideData } from '../ride/timetable'
import { rideSound } from '../sound/places'
import { environment, model, picture } from '../world/assets'
import { EYE, painted } from '../world/backdrop'
import { Car, CubeToy, HomeToken } from '../world/cast'
import { burst, ease, motes } from '../world/effects'
import { release, type Stage, type World } from './stage'

const CAR_GAP = 2.9 // m between the middles of two cars
const VIEW = 230 // m: across the room and out of the window
const CHEER = 3 // s of joy once the train is back
const FLOOR = 0.59 // m above the rails, inside the wagon
const HOME_DOWN = 1.08 // rad below the horizon: where a visitor looking down finds the way home
const SUN = new Vector3(0.42, 0.4, -1).normalize() // as light_room() sets it at dusk
const KEY = new Vector3(-3, 8, 5) // m from the visitor
const luminance = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b

/** Sunset, in a wagon behind a wind-up engine: once round the whole bedroom, from floor to ceiling. */
export async function train(world: World): Promise<Stage> {
  const { renderer, scene, rig, camera } = world
  const [paint, wood, shapes, line, light, engine, wagon, tail, cube, home] = await Promise.all([
    picture('train-room.webp', renderer, true, 4), picture('train-track.webp', renderer, true, 4),
    model('train-room.glb'), model('train.glb'), environment('train.hdr', renderer),
    Car.load('Engine'), Car.load('Wagon'), Car.load('Wagon', '#4cc38a'), CubeToy.load(0), HomeToken.load(0.72),
  ])
  scene.environment = light
  scene.environmentRotation.set(0, 0, 0)
  const reach = camera.far
  camera.far = VIEW
  camera.updateProjectionMatrix()

  // The room and the track carry their own light, baked by art/ride.py.
  const path = JSON.parse(line.getObjectByName('Path')!.userData.ride) as RideData
  const track = new Timetable(path)
  const root = new Group()
  const room = painted(paint)
  wood.colorSpace = SRGBColorSpace
  wood.needsUpdate = true
  const rails = new MeshBasicMaterial({ map: wood, vertexColors: true })
  const props = new MeshBasicMaterial({ vertexColors: true })
  for (const m of [rails, props]) m.color.setScalar(path.brightest)
  for (const o of [...shapes.children, ...line.children]) {
    if (!(o instanceof Mesh)) continue
    o.material = o.name.startsWith('Room') ? room : o.name.startsWith('Track') ? rails : props
    root.add(o)
  }

  // The train is live. The light it gets is read off the track underneath it.
  const sun = new DirectionalLight('#ffa65c', 0)
  const shade = path.frames.map(([, , , , , r, g, b, direct]) => Math.max(0, luminance(new Color(r, g, b)) - 0.5 * direct))
  const usual = shade.reduce((a, b) => a + b) / shade.length
  // The same theatre light that the hub's toys get, dimmer: it keeps the colours of the train clear.
  const key = new DirectionalLight('#fff0dc', 0)
  const cars = [engine, wagon, tail]
  cube.root.position.set(0, 0.58, 0.05)
  cube.root.rotation.y = Math.PI // looking over your shoulder
  cube.root.scale.setScalar(0.85)
  tail.root.add(cube.root)
  const dust = motes(150, new Vector3(18, 12, 18), '#ffc98a')
  const confetti = burst(90, 2.2)
  root.add(...cars.map(c => c.root), home.root, sun, sun.target, key, key.target, dust.points, confetti.points)
  scene.add(root)

  let clock = -1 // s into the ride; negative while the train waits
  let travelled = 0
  let cheering = 0
  let heading: number | null = null

  /** Direction of the track around the wagon, a little ahead of it, without its small wiggles. */
  function headingAt(distance: number): number {
    const from = track.pose(distance - 1.5).at, to = track.pose(distance + 3).at
    return Math.atan2(from.x - to.x, from.z - to.z)
  }

  function settle(dt: number): void {
    cars.forEach((car, i) => car.place(track, travelled + (1 - i) * CAR_GAP))
    // You tip and lean with the wagon, but your horizon stays level: only the turns turn you.
    rig.position.copy(wagon.root.position).addScaledVector(wagon.up, EYE.y).sub(EYE)
    const now = headingAt(travelled)
    if (heading !== null) rig.rotation.y += turnBetween(heading, now)
    heading = now

    const { glow, sun: direct } = track.pose(travelled)
    const ambient = Math.min(2, Math.max(0, luminance(glow) - 0.5 * direct) / usual)
    sun.intensity = ease(sun.intensity, 4.5 * direct, 8, dt)
    scene.environmentIntensity = ease(scene.environmentIntensity, 0.9 + 0.9 * ambient, 5, dt)
    key.intensity = ease(key.intensity, 0.6 + 0.6 * ambient, 5, dt)
    sun.target.position.copy(rig.position)
    sun.position.copy(rig.position).addScaledVector(SUN, 10)
    key.target.position.copy(rig.position)
    key.position.copy(rig.position).add(KEY)
  }
  settle(1)

  const down = new Vector3(), across = new Vector3()
  /** The wagon tips but the view doesn't, so the token slides along the floor to stay where you look for it. */
  function placeHome(): void {
    down.set(-Math.sin(heading!) * Math.cos(HOME_DOWN), -Math.sin(HOME_DOWN), -Math.cos(heading!) * Math.cos(HOME_DOWN))
    across.crossVectors(wagon.ahead, wagon.up)
    const reach = (EYE.y - FLOOR) / Math.max(0.05, -down.dot(wagon.up))
    home.root.position.copy(wagon.root.position).addScaledVector(wagon.up, FLOOR)
      .addScaledVector(wagon.ahead, MathUtils.clamp(reach * down.dot(wagon.ahead), -0.3, 0.75))
      .addScaledVector(across, MathUtils.clamp(reach * down.dot(across), -0.35, 0.35))
  }

  const noise = rideSound(world.sound)
  home.onAim = () => world.sound.play('tick', { level: 0.5 })

  const stage: Stage = {
    reticle: null,
    update({ dt, time, input, eye, gaze }) {
      const lookingDown = gaze.y < -0.5
      const leave = input.back || (home.aimed && input.select)
      if (clock < 0 && input.select && !leave) {
        clock = 0
        noise.depart()
      }

      let step = 0
      if (clock >= 0) {
        clock += dt
        const now = track.distance(clock)
        step = now - travelled
        travelled = now
        if (clock >= RIDE_TIME) { // back where it started, ready to go again
          clock = -1
          travelled = 0
          cheering = CHEER
          confetti.points.position.copy(engine.root.position).setY(engine.root.position.y + 2)
          confetti.fire(time)
          noise.arrive()
        }
      }
      settle(dt)
      for (const car of cars) car.roll(dt, step)
      noise.update({ speed: dt > 0 ? step / dt : 0, climb: wagon.ahead.y, step })

      cheering = Math.max(0, cheering - dt)
      cube.joy = cheering > 0 || (clock > 0 && wagon.ahead.y < -0.3) ? 1 : 0
      cube.update(dt, eye)
      placeHome()
      home.root.quaternion.copy(wagon.root.quaternion)
      home.update(dt, eye, gaze, lookingDown)
      dust.update(time, eye)
      confetti.update(time)
      stage.reticle = lookingDown ? { onTarget: home.aimed, distance: 1.1 } : null
      return leave ? 'hub' : null
    },
    dispose() {
      home.dispose()
      dust.dispose()
      confetti.dispose()
      cars.forEach(c => c.dispose())
      release(root, new Set([...cars.map(c => c.root), home.root, dust.points, confetti.points]))
      paint.dispose()
      wood.dispose()
      camera.far = reach
      camera.updateProjectionMatrix()
      scene.environmentIntensity = 1
      rig.position.set(0, 0, 0)
    },
  }
  return stage
}
