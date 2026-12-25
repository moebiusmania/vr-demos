import { DirectionalLight, Group, Mesh, Vector3 } from 'three'
import { cubeSound } from '../sound/places'
import { environment, model, picture } from '../world/assets'
import { projected, surroundings, VIEWS } from '../world/backdrop'
import { CubeToy, HomeToken } from '../world/cast'
import { motes } from '../world/effects'
import { release, type Stage, type World } from './stage'

/** Bright morning on the desk. The cube turns; if it fuses into one toy, stereo works. */
export async function spinningCube(world: World): Promise<Stage> {
  const { renderer, scene } = world
  const [room, front, shapes, light, cube, home] = await Promise.all([
    picture('cube-room.webp', renderer), picture('cube-set.webp', renderer), model('cube.glb'),
    environment('cube.hdr', renderer), CubeToy.load(0.7), HomeToken.load(1),
  ])
  scene.environment = light
  scene.environmentRotation.set(0, 0, 0)

  const root = new Group()
  const far = projected(room)
  const near = projected(front, VIEWS.cube.set)
  for (const o of [...shapes.children]) {
    if (!(o instanceof Mesh)) continue
    o.material = o.name === 'SetMusicBox' ? near : far
    root.add(o)
  }
  root.add(surroundings(room, 60))

  cube.root.position.set(0, 0.48, -2.7)
  cube.root.scale.setScalar(1.3)
  home.root.position.set(0, 0, -0.92)

  // Same morning sun as the render, turned from room space into this place's space.
  const sun = new DirectionalLight('#fff0d0', 4.2)
  sun.position.set(1.17, 0.82, -0.11).multiplyScalar(5)
  const dust = motes(110, new Vector3(11, 5, 11), '#fff1cc')
  root.add(cube.root, home.root, sun, dust.points)
  scene.add(root)

  const noise = cubeSound(world.sound)
  cube.onBlink = () => noise.blink()
  home.onAim = () => world.sound.play('tick', { level: 0.5 })

  const stage: Stage = {
    reticle: null,
    update({ dt, time, input, eye, gaze }) {
      cube.update(dt, eye)
      dust.update(time)
      noise.update(dt)
      home.update(dt, eye, gaze, true)
      stage.reticle = gaze.y < -0.45 ? { onTarget: home.aimed, distance: 1.8 } : null
      return input.back || (home.aimed && input.select) ? 'hub' : null
    },
    dispose() {
      home.dispose()
      dust.dispose()
      release(root, new Set([cube.root, home.root, dust.points]))
      room.dispose()
      front.dispose()
    },
  }
  return stage
}
