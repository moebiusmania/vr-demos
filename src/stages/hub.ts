import { DirectionalLight, Group, Mesh, Vector3, type ShaderMaterial } from 'three'
import { Focus } from '../input/focus'
import { environment, model, picture } from '../world/assets'
import { projected, surroundings, VIEWS } from '../world/backdrop'
import { CubeToy, StarToy } from '../world/cast'
import { ease, motes } from '../world/effects'
import { release, type Place, type Stage, type World } from './stage'

const GAZE_CONE = Math.cos(0.4) // a toy is looked at within this angle of its middle

/** Golden hour on the rug. Two toys, each the way into a demo. */
export async function hub(world: World): Promise<Stage> {
  const { renderer, scene } = world
  const [room, front, shapes, light, cube, star] = await Promise.all([
    picture('hub-room.webp', renderer), picture('hub-set.webp', renderer), model('hub.glb'),
    environment('hub.hdr', renderer), CubeToy.load(0.55), StarToy.load(0.55),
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
    ['SetCube', 'spinning-cube', new Vector3(-1.5, 0, -3.15)],
    ['SetLabyrinth', 'labyrinth', new Vector3(1.5, 0, -3.15)],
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
  star.root.position.set(0.35, 1.28, 0.35)
  star.root.scale.setScalar(0.42)
  toys[1].pivot.add(star.root)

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

  const stage: Stage = {
    reticle: { onTarget: false, distance: 3 },
    update({ dt, time, input, eye, gaze }) {
      const angles = toys.map(t => toward.copy(t.middle).sub(eye).normalize().dot(gaze))
      const best = angles[0] > angles[1] ? 0 : 1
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
      star.joy = picked === 1 ? 0.35 : 0
      cube.update(dt, eye)
      star.update(dt)
      dust.update(time)
      stage.reticle = { onTarget: gazed >= 0 && gazed === picked, distance: 3 }

      if (!input.select) return null
      if (picked >= 0) return toys[picked].place
      toys.forEach(t => { t.nudge = 1 }) // pressed at nothing: show what can be picked
      return null
    },
    dispose() {
      star.dispose()
      dust.dispose()
      release(root, new Set([cube.root, star.root, dust.points]))
      room.dispose()
      front.dispose()
    },
  }
  return stage
}
