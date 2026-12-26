import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { Box3, Group, InstancedMesh, Matrix4, Mesh, Object3D, PerspectiveCamera, Scene, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Input } from '../src/input/controls'
import { dartBoxes } from '../src/robots/level'

// The real stage with the real models, played without a browser: only pictures are left out.

const g = globalThis as Record<string, unknown>
const saved = { document: g.document, location: g.location, self: g.self }
const load = async (name: string) => {
  const file = readFileSync(new URL(`../public/world/${name}`, import.meta.url))
  return (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '')).scene
}
let robots: typeof import('../src/stages/robots').robots

beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, name) => name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true })
  Object.assign(g, { document: { createElement: () => ({ getContext: () => pen }) }, location: { search: '?seed=7' }, self: g })
  const characters = await load('characters.glb')
  mock.module('../src/world/assets', () => ({
    picture: async () => new Texture(), environment: async () => new Texture(), model: load, preload: async () => {},
    character: async (name: string) => {
      const copy = characters.getObjectByName(name)!.clone(true)
      copy.position.set(0, 0, 0)
      copy.rotation.set(0, 0, 0)
      return copy
    },
  }))
  ;({ robots } = await import('../src/stages/robots'))
})
afterAll(() => {
  mock.restore()
  Object.assign(g, saved)
})

const IDLE: Input = { move: { strafe: 0, forward: 0 }, hold: false, flick: 0, select: false, back: false, trigger: false, action: false, tap: null, resting: 0 } as Input
const FORWARD = { move: { strafe: 0, forward: 1 } }

async function play() {
  const scene = new Scene(), rig = new Object3D(), head = new Object3D(), camera = new PerspectiveCamera(80, 1, 0.05, 120)
  head.position.y = 1.6
  head.rotation.order = 'YXZ'
  scene.add(rig.add(head.add(camera)))
  const nothing = () => {}, spot = { move: nothing, play: nothing, note: nothing }
  const world = {
    renderer: {}, scene, camera, rig, tracking: true, blink: nothing,
    sound: { play: nothing, phrase: nothing, spot: () => spot, loop: () => ({ set: nothing }), music: nothing },
    faceYaw: (yaw: number) => { rig.rotation.y = yaw - head.rotation.y },
  }
  const stage = await robots(world as never)
  const root = scene.children.find(o => o instanceof Group)!, eye = new Vector3(), gaze = new Vector3()
  let time = 0
  const see = () => {
    camera.updateWorldMatrix(true, false)
    camera.getWorldPosition(eye)
    camera.getWorldDirection(gaze)
  }
  const frame = (input: Partial<Input> = {}, times = 1) => {
    for (let i = 0; i < times; i++) {
      see()
      stage.update({ dt: 1 / 60, time: time += 1 / 60, input: { ...IDLE, ...input }, eye, gaze })
    }
  }
  const turn = (yaw: number, pitch = 0) => head.rotation.set(pitch, yaw - rig.rotation.y, 0)
  const look = (at: Vector3) => {
    see()
    const way = at.clone().sub(eye).normalize()
    turn(Math.atan2(-way.x, -way.z), Math.asin(way.y))
  }
  const walk = (x: number, z: number) => {
    for (let i = 0; i < 1500 && Math.hypot(rig.position.x - x, rig.position.z - z) > 0.06; i++) {
      look(new Vector3(x, rig.position.y + 1.6, z))
      frame(FORWARD)
    }
  }
  const darts = root.children.find(o => o instanceof InstancedMesh) as InstancedMesh
  const dart = (i: number) => {
    const at = new Matrix4()
    darts.getMatrixAt(i, at)
    return new Vector3().setFromMatrixPosition(at)
  }
  /** To the door of the last room, and open it. */
  const openDoor = () => {
    walk(0, -14.3)
    walk(-8.8, -14.8)
    walk(-9.2, -18.5)
    look(new Vector3(-10.78, 1.3, -18.5))
    frame()
    frame({ action: true })
    frame({}, 90)
  }
  frame()
  return { stage, root, rig, eye, frame, turn, look, walk, dart, openDoor }
}

describe('robot tag, played', () => {
  test('the dot rests on the sign you read first, and darts stick to it', async () => {
    const p = await play()
    p.look(new Vector3(0, 3.1, -1.85))
    p.frame()
    expect(p.stage.reticle!.distance).toBeCloseTo(p.eye.distanceTo(new Vector3(0, 3.1, -1.85)), 1)
    p.frame({ trigger: true })
    p.frame({}, 30)
    expect(p.dart(0).z).toBeCloseTo(-1.87, 1)
  })

  test('darts stick to the raised door and to the button', async () => {
    const p = await play()
    p.openDoor()
    p.look(new Vector3(-10.78, 2.3, -18.5))
    p.frame({ trigger: true })
    p.frame({}, 30)
    expect(p.dart(0).x).toBeCloseTo(-10.8, 1)
    p.look(new Vector3(-16.64, 1.25, -18.5))
    p.frame()
    for (let i = 0; i < 1200 && p.stage.reticle!.distance < 7; i++) p.frame() // a robot is in the way
    p.frame({ trigger: true })
    p.frame({}, 60)
    expect(p.dart(1).x).toBeGreaterThan(-16.7)
    expect(p.dart(1).x).toBeLessThan(-16.6)
  })

  test('a dart stays where it hit a robot when that nods off', async () => {
    for (const name of ['Head', 'Step']) {
      const p = await play()
      const model = (toy: Object3D) => toy.children.find(c => c.name.startsWith('Robot'))
      const [toy] = p.root.children.filter(o => model(o) && o.position.z > -13).toSorted((a, b) => b.position.z - a.position.z)
      const parts = model(toy)!.children.filter(c => c.name.startsWith(name))
      p.walk(0, -1.5)
      p.look(new Box3().setFromObject(parts[0]).getCenter(new Vector3()))
      p.frame({ trigger: true })
      let last = p.dart(0)
      for (let i = 0; i < 60; i++) { // until it lands
        p.frame()
        const now = p.dart(0), still = now.distanceTo(last) < 0.05
        last = now
        if (still) break
      }
      const gap = (part: Object3D) => new Box3().setFromObject(part).distanceToPoint(last)
      const [hit] = parts.toSorted((a, b) => gap(a) - gap(b))
      expect(gap(hit)).toBeLessThan(0.03)
      const before = hit.worldToLocal(last.clone())
      p.frame({}, 240)
      expect(hit.worldToLocal(p.dart(0)).distanceTo(before)).toBeLessThan(0.02)
    }
  })

  test('the blaster stays out of the walls, however close you are', async () => {
    const p = await play()
    const blaster = p.root.children.find(o => o.getObjectByName('Blaster'))!, points: { mesh: Mesh; at: Vector3 }[] = []
    blaster.traverse(o => {
      if (!(o instanceof Mesh)) return
      const { position } = o.geometry.attributes
      for (let i = 0; i < position.count; i += 7) points.push({ mesh: o, at: new Vector3().fromBufferAttribute(position, i) })
    })
    const boxes = dartBoxes(), v = new Vector3()
    const deepest = () => {
      if (!blaster.visible) return 0
      blaster.updateWorldMatrix(true, true)
      let deep = 0
      for (const { mesh, at } of points) {
        v.copy(at).applyMatrix4(mesh.matrixWorld)
        for (const b of boxes) deep = Math.max(deep, Math.min(v.x - b.x1, b.x2 - v.x, v.y - b.y1, b.y2 - v.y, v.z - b.z1, b.z2 - v.z))
      }
      return deep
    }
    const found: string[] = []
    for (const x of [1.1, 1.27, 1.4, 1.8]) { // the last one is as far as the wall lets you
      p.walk(0, -4.3)
      p.walk(x, -4.3)
      for (let yaw = -180; yaw < 180; yaw += 20) for (const pitch of [-0.4, 0, 0.3]) {
        p.turn(yaw * Math.PI / 180, pitch)
        p.frame({}, 45)
        const deep = deepest()
        if (deep > 0.01) found.push(`${(1.9 - p.rig.position.x).toFixed(2)} m away, turned ${yaw}°, up ${pitch}: ${(100 * deep).toFixed(0)} cm`)
      }
    }
    expect(p.rig.position.x).toBeGreaterThan(1.4)
    // It is out of sight only when there is no room for it.
    p.turn(0)
    p.frame({}, 60)
    expect(blaster.visible).toBe(true)
    expect(found).toEqual([])
  }, 30_000)
})
