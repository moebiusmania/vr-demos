import { DirectionalLight, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three'
import { environment, picture } from '../world/assets'
import { StarToy } from '../world/cast'
import { motes } from '../world/effects'
import { release, type Stage, type World } from './stage'

/**
 * First thing seen in stereo: a sign that stays in front of you while you fit the phone.
 * The press that answers it also wakes the gamepad (browsers hide it until then) and tells
 * the app which way you are facing.
 */
export async function ready(world: World): Promise<Stage> {
  const [card, light, star] = await Promise.all([
    picture('card.webp', world.renderer, true), environment('hub.hdr', world.renderer), StarToy.load(1),
  ])
  world.scene.environment = light
  world.scene.environmentRotation.set(0, 0, 0)

  const root = new Group()
  const sign = new Mesh(new PlaneGeometry(1.7, 0.85), new MeshBasicMaterial({ map: card, transparent: true, toneMapped: false }))
  sign.geometry.attributes.uv.array.forEach((_, i, uv) => { if (i % 2) uv[i] = 1 - uv[i] }) // the picture is stored top row first
  sign.position.set(0, -0.16, -2)
  const key = new DirectionalLight('#fff0dc', 2.2)
  key.position.set(-1, 1.2, 1.5)
  star.root.position.set(0, 0.62, -2)
  star.root.scale.setScalar(0.55)
  const dust = motes(70, new Vector3(6, 4, 5), '#ffcf8a')
  dust.points.position.set(0, -2, -2.5)
  root.add(sign, star.root, key, key.target, dust.points)
  world.camera.add(root)

  return {
    reticle: null,
    update({ dt, time, input }) {
      star.update(dt)
      dust.update(time)
      return input.select || input.back ? 'hub' : null
    },
    dispose() {
      star.dispose()
      dust.dispose()
      card.dispose()
      release(sign)
      root.removeFromParent()
    },
  }
}
