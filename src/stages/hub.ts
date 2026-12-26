import { DirectionalLight, Group, MathUtils, Mesh, Vector3, type ShaderMaterial } from 'three'
import { Focus } from '../input/focus'
import { COLOURS } from '../robots/round'
import { Timetable, type RideData } from '../ride/timetable'
import { hubSound } from '../sound/places'
import { environment, model, picture } from '../world/assets'
import { projected, surroundings, VIEWS } from '../world/backdrop'
import { Car, CubeToy, RobotToy, StarToy } from '../world/cast'
import { ease, motes } from '../world/effects'
import { release, type Place, type Stage, type World } from './stage'

const MINI = 0.24, MINI_TOP = 0.35 // the little ride's scale and height, as art/sets.py builds it
const TRAIN = -20 // degrees from straight ahead
const MINI_GAP = 2.75 // m of the real train between its engine and its wagon
const GAZE_CONE = Math.cos(0.33) // a toy is looked at within this angle of its middle
const BEAT = { x: 0, z: -0.1, radius: 0.36, height: 0.36 } // the circle a robot marches in, from the foot of its fort

/** Where art/sets.py puts a toy: degrees to the right of straight ahead, and m away. */
const around = (angle: number, far = 3.6) => new Vector3(far * Math.sin(MathUtils.degToRad(angle)), 0, -far * Math.cos(MathUtils.degToRad(angle)))

/** Golden hour on the rug. Four toys, each the way into a demo. */
export async function hub(world: World): Promise<Stage> {
  const { renderer, scene } = world
  const [room, front, shapes, light, cube, star, engine, wagon, robot] = await Promise.all([
    picture('hub-room.webp', renderer), picture('hub-set.webp', renderer), model('hub.glb'),
    environment('hub.hdr', renderer), CubeToy.load(0.55), StarToy.load(0.55),
    Car.load('Engine'), Car.load('Wagon'),
    RobotToy.load({ kind: 'Box', colour: COLOURS[0], height: 0.62, radius: 0.18 }),
  ])
  scene.environment = light
  scene.environmentRotation.set(0, 0, 0)

  const root = new Group()
  const far = projected(room)
  const shape = (name: string) => {
    const mesh = shapes.getObjectByName(name)
    if (!(mesh instanceof Mesh)) throw new Error(`hub.glb has no ${name}`)
    return mesh as Mesh
  }
  const paint = (name: string, material: ShaderMaterial) => {
    const mesh = shape(name)
    mesh.material = material
    return mesh
  }
  root.add(surroundings(room, 60), paint('Ground', far), paint('Mid', far), paint('SetHint', projected(front, VIEWS.hub.set)))

  // Each toy hangs from a pivot at its own foot, so picking one can lift and swell it.
  const toys = ([
    ['SetCube', 'spinning-cube', around(-62)],
    ['SetTrain', 'train', around(TRAIN, 4.4)],
    ['SetLabyrinth', 'labyrinth', around(20)],
    ['SetRobots', 'robots', around(62)],
  ] as [string, Place, Vector3][]).map(([name, place, foot]) => {
    const material = projected(front, VIEWS.hub.set)
    const mesh = paint(name, material)
    mesh.position.copy(foot).negate()
    const pivot = new Group().add(mesh)
    pivot.position.copy(foot)
    root.add(pivot)
    return { place, foot, pivot, material, middle: foot.clone().setY(1.25), picked: 0, nudge: 0 }
  })

  cube.root.position.set(0, 0.62, 0)
  cube.root.scale.setScalar(0.82)
  toys[0].pivot.add(cube.root)
  star.root.position.set(0.05, 1.28, 0.45)
  star.root.scale.setScalar(0.42)
  toys[2].pivot.add(star.root)

  const track = new Timetable(JSON.parse(shapes.getObjectByName('Path')!.userData.ride) as RideData)
  const little = new Group().add(engine.root, wagon.root)
  little.position.y = MINI_TOP
  little.rotation.y = MathUtils.degToRad(-TRAIN) // the set faces you
  little.scale.setScalar(MINI)
  toys[1].pivot.add(little)
  let travelled = 0, hurry = 1
  toys[3].pivot.add(robot.root)
  let marched = 0, haste = 1

  // The live toys share the theatre light the set was rendered with.
  const key = new DirectionalLight('#fff0dc', 1.9)
  key.position.set(-2.2, 5.6, 2.2)
  key.target.position.set(0, 0.9, -3.4)
  const sunset = new DirectionalLight('#ff9a4a', 1.4)
  sunset.position.set(3, 3, -8)
  const dust = motes(130, new Vector3(14, 5, 14), '#ffc98a')
  root.add(key, key.target, sunset, dust.points)
  scene.add(root)

  const focus = new Focus(toys.length)
  const toward = new Vector3()
  const noise = hubSound(world.sound), from = new Vector3()

  const stage: Stage = {
    reticle: { onTarget: false, distance: 3 },
    update({ dt, time, input, eye, gaze }) {
      const angles = toys.map(t => toward.copy(t.middle).sub(eye).normalize().dot(gaze))
      const best = angles.indexOf(Math.max(...angles))
      const gazed = angles[best] > GAZE_CONE ? best : -1
      const picked = focus.update(gazed, input.flick)

      toys.forEach((toy, i) => {
        toy.picked = ease(toy.picked, i === picked ? 1 : 0, 11, dt)
        toy.nudge = ease(toy.nudge, 0, 6, dt)
        const lift = toy.picked + 0.6 * toy.nudge
        toy.pivot.scale.setScalar(1 + 0.05 * lift)
        toy.pivot.position.y = 0.05 * lift
        toy.material.uniforms.gain.value.setScalar(1 + 0.16 * toy.picked)
      })
      cube.joy = picked === 0 ? 1 : 0
      star.joy = picked === 2 ? 0.35 : 0
      cube.update(dt, eye)
      star.update(dt)
      hurry = ease(hurry, picked === 1 ? 2 : 1, 3, dt)
      const step = hurry * track.pose(travelled).pace * dt
      travelled = (travelled + step) % track.length
      ;[engine, wagon].forEach((car, i) => {
        car.place(track, travelled - i * MINI_GAP)
        car.roll(dt, step)
      })
      haste = ease(haste, picked === 3 ? 1.8 : 1, 3, dt)
      const pace = 0.28 * haste * dt
      marched += pace / BEAT.radius
      robot.root.position.set(BEAT.x + BEAT.radius * Math.sin(marched), BEAT.height, BEAT.z + BEAT.radius * Math.cos(marched))
      robot.root.rotation.y = marched - Math.PI / 2
      robot.update(dt, pace)
      noise.update(picked, engine.root.getWorldPosition(from), step)
      dust.update(time)
      stage.reticle = { onTarget: gazed >= 0 && gazed === picked, distance: 3 }

      if (!input.select) return null
      if (picked >= 0) return toys[picked].place
      toys.forEach(t => { t.nudge = 1 }) // pressed at nothing: show what can be picked
      noise.nothing()
      return null
    },
    dispose() {
      star.dispose()
      engine.dispose()
      wagon.dispose()
      robot.dispose()
      dust.dispose()
      release(root, new Set([cube.root, star.root, little, robot.root, dust.points]))
      room.dispose()
      front.dispose()
    },
  }
  return stage
}
