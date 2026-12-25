import {
  Color, DirectionalLight, Fog, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry,
  PointLight, Quaternion, RepeatWrapping, SRGBColorSpace, Vector3, type BufferGeometry,
} from 'three'
import { toWorldDelta } from '../input/move'
import { moveWithCollision } from '../maze/collision'
import { generateMaze, startYaw, wallSegments, type Maze, type Vec2, type Wall } from '../maze/generate'
import { mulberry32 } from '../maze/rng'
import { cellsInSight } from '../maze/sight'
import { solveMaze } from '../maze/solve'
import { Autowalk } from '../maze/walker'
import { labyrinthSound } from '../sound/places'
import { environment, model, picture } from '../world/assets'
import { surroundings, VIEWS } from '../world/backdrop'
import { HomeToken, StarToy } from '../world/cast'
import { burst, motes } from '../world/effects'
import { release, type Stage, type World } from './stage'

const SIZE = 10
const CELL = 2
const EXTENT = SIZE * CELL
const THICKNESS = 0.2
const RADIUS = 0.3
const SPEED = 2 // m/s
const TURN_SPEED = Math.PI // rad/s, when walking by itself
const GOAL_RADIUS = 0.8
const AUTOWALK_AFTER = 3 // s without movement input
const MAX_STEP = 0.1 // s; keeps one step shorter than a wall is thick, however slow the frame
const CHEER = 1 // s the star celebrates before the next maze
const HOME_DISTANCE = 0.95 // far enough to see without craning your neck
const HOME_RADIUS = 0.25

const CRAYONS = ['#ff5b4a', '#ffc42e', '#3f8cff', '#4cc38a', '#ff8fb0', '#9a72e8', '#1fc4bc', '#ff8a2b']
// The moonlit window sits beyond the far corner, so walking toward the moon is walking toward the star.
const ROOM_YAW = -3 * Math.PI / 4
const UP = new Vector3(0, 1, 0)

const VIEW_ANGLE = 0.9 // rad; covers the corners of an eye's picture
const PIECE_RADIUS = 1.65 // m; a sphere around any book or crayon

/** Copies of one shape, with the full list kept aside so that only those in view are drawn. */
interface Row { mesh: InstancedMesh; places: Float32Array; tints: Float32Array | null }
interface Level { maze: Maze; root: Group; rows: Row[]; walls: Wall[]; route: Vec2[]; yaw: number }

/** A maze of picture books on the bedroom floor, at night. */
export async function labyrinth(world: World): Promise<Stage> {
  const { renderer, scene, rig } = world
  const [room, foam, parts, light, star, home] = await Promise.all([
    picture('labyrinth-room.webp', renderer), picture('labyrinth-mat.webp', renderer, true), model('labyrinth.glb'),
    environment('labyrinth.hdr', renderer), StarToy.load(1), HomeToken.load(0.72),
  ])
  scene.environment = light
  scene.environmentRotation.set(0, ROOM_YAW, 0)
  scene.fog = new Fog('#1a2560', 5, 30)

  const root = new Group()
  const middle = new Vector3(EXTENT / 2, 0, EXTENT / 2)
  const far = surroundings(room, 34, VIEWS.labyrinth.room)
  far.position.copy(middle)
  far.rotation.y = ROOM_YAW
  root.add(far)

  foam.wrapS = foam.wrapT = RepeatWrapping
  foam.colorSpace = SRGBColorSpace
  foam.repeat.setScalar(EXTENT / (2 * CELL))
  foam.needsUpdate = true
  const floor = new Mesh(new PlaneGeometry(EXTENT, EXTENT).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: foam, roughness: 0.8 }))
  floor.position.copy(middle)
  floor.receiveShadow = true
  root.add(floor)

  const moon = new DirectionalLight('#a9c4ff', 5)
  moon.position.set(-0.3, 0.72, -1).applyAxisAngle(UP, ROOM_YAW).multiplyScalar(30).add(middle)
  moon.target.position.copy(middle)
  moon.castShadow = true
  moon.shadow.mapSize.set(3072, 2048)
  moon.shadow.radius = 2
  moon.shadow.autoUpdate = false // nothing that casts a shadow moves, so draw it once per maze
  moon.shadow.normalBias = 0.03
  // The moon shines along the maze's diagonal and from low down, so the maze looks wide and flat to it.
  Object.assign(moon.shadow.camera, { left: -14.6, right: 14.6, top: 9.7, bottom: -9.7, near: 5, far: 60 })
  renderer.shadowMap.enabled = true

  const lantern = new PointLight('#ffcf9a', 2.3, 7, 0.6) // carried, so nearby covers stay readable
  const starlight = new PointLight('#ffb84a', 4.5, 7, 1.5) // spills over the walls around the goal
  const dust = motes(260, new Vector3(EXTENT, 3.4, EXTENT), '#ffdf9a', 1.15)
  dust.points.position.copy(middle)
  const goal = new Vector3(EXTENT - CELL / 2, 1.4, EXTENT - CELL / 2)
  star.root.position.copy(goal)
  star.root.scale.setScalar(0.68)
  starlight.position.copy(goal)
  const confetti = burst(70, 1.5)
  confetti.points.position.copy(goal)
  root.add(confetti.points, moon, moon.target, lantern, starlight, star.root, home.root, dust.points)
  scene.add(root)

  const books = parts.children.filter((o): o is Mesh<BufferGeometry, MeshStandardMaterial> => o instanceof Mesh && o.name.startsWith('Book'))
  const crayon = parts.getObjectByName('Crayon') as Mesh<BufferGeometry, MeshStandardMaterial>

  const fromUrl = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10)
  let seed = Number.isFinite(fromUrl) ? fromUrl : Math.floor(Math.random() * 2 ** 31)
  let level: Level
  let walker: Autowalk
  let headOffset = 0
  let idle = 0
  let walking = false // the visitor has taken over
  let cheering = 0

  function build(): void {
    if (level) {
      level.root.removeFromParent()
      level.rows.forEach(r => r.mesh.dispose()) // the shapes are kept for the next maze
    }
    const maze = generateMaze(SIZE, SIZE, mulberry32(seed))
    const walls = wallSegments(maze, CELL)
    const rows = furnish(walls, books, crayon, mulberry32(seed ^ 0x5eed))
    level = { maze, root: new Group().add(...rows.map(r => r.mesh)), rows, walls, route: solveMaze(maze, CELL), yaw: startYaw(maze) }
    root.add(level.root)
    moon.shadow.needsUpdate = true
    walker = new Autowalk(level.route, SPEED, TURN_SPEED)

    rig.position.set(level.route[0].x, 0, level.route[0].z)
    world.faceYaw(level.yaw)
    headOffset = level.yaw - rig.rotation.y
    cheering = 0
    star.joy = 0
  }
  build()

  // The crickets are out there, behind the moonlit window.
  const noise = labyrinthSound(world.sound, goal, new Vector3(EXTENT + 6, 4, EXTENT + 6))
  home.onAim = () => world.sound.play('tick', { level: 0.5 })

  const stage: Stage = {
    reticle: null,
    update({ dt: elapsed, time, input, eye, gaze }) {
      const dt = Math.min(elapsed, MAX_STEP)
      const lookingDown = gaze.y < -0.5
      const pos = rig.position
      const before = { x: pos.x, z: pos.z }

      if (cheering > 0) {
        cheering -= elapsed
        if (cheering <= 0) world.blink(() => { seed++; build() })
      } else if (cheering === 0) {
        const move = input.hold && !home.aimed ? { strafe: 0, forward: 1 } : input.move
        if (move.strafe || move.forward) {
          walking = true
          const delta = toWorldDelta(move, Math.atan2(-gaze.x, -gaze.z), SPEED, dt)
          const next = moveWithCollision(pos, delta, level.walls, RADIUS, THICKNESS)
          pos.set(next.x, 0, next.z)
        } else if (!walking) {
          idle += elapsed
          if (idle >= AUTOWALK_AFTER && !lookingDown) { // stop, or the way home would slide past underfoot
            const pose = walker.step({ x: pos.x, z: pos.z, yaw: rig.rotation.y + headOffset }, dt)
            pos.set(pose.x, 0, pose.z)
            rig.rotation.y = pose.yaw - headOffset
          }
        }
        if (Math.hypot(pos.x - goal.x, pos.z - goal.z) < GOAL_RADIUS) {
          cheering = CHEER
          star.joy = 1
          confetti.fire(time)
          noise.win()
        }
      }
      noise.update(dt, Math.hypot(pos.x - before.x, pos.z - before.z))

      if (!lookingDown) { // waits wherever you would look down next, and stays put once you do
        const flat = Math.hypot(gaze.x, gaze.z) || 1
        const step = HOME_DISTANCE / 5 / flat // in short steps, so it stops at a wall instead of crossing it
        let spot: Vec2 = { x: pos.x, z: pos.z }
        for (let i = 0; i < 5; i++) spot = moveWithCollision(spot, { x: gaze.x * step, z: gaze.z * step }, level.walls, HOME_RADIUS, THICKNESS)
        home.root.position.set(spot.x, 0, spot.z)
        home.root.rotation.y = Math.atan2(-gaze.x, -gaze.z)
      }
      home.update(dt, eye, gaze, lookingDown)
      lantern.position.copy(eye).addScaledVector(gaze, 0.25).y -= 0.1
      star.update(dt)
      if (!moon.shadow.needsUpdate) drawInView(level, eye, gaze) // the shadows need every piece once
      dust.update(time)
      confetti.update(time)
      stage.reticle = lookingDown ? { onTarget: home.aimed, distance: 1.7 } : null
      return input.back || (home.aimed && input.select) ? 'hub' : null
    },
    dispose() {
      star.dispose()
      home.dispose()
      dust.dispose()
      confetti.dispose()
      moon.dispose()
      release(root, new Set([star.root, home.root, dust.points, confetti.points]))
      release(parts)
      foam.dispose()
      room.dispose()
      renderer.shadowMap.enabled = false
      scene.fog = null
      rig.position.set(0, 0, 0)
    },
  }
  return stage
}

/** Stand a random book on every wall and a crayon on every corner. */
function furnish(walls: Wall[], books: Mesh<BufferGeometry, MeshStandardMaterial>[], crayon: Mesh<BufferGeometry, MeshStandardMaterial>, rng: () => number): Row[] {
  const made: InstancedMesh[] = []
  const spots = books.map((): Matrix4[] => [])
  const one = new Vector3(1, 1, 1)
  const night = books.findIndex(b => b.name === 'Book_moon')
  let last = -1
  for (const w of walls) {
    let pick = Math.floor(rng() * books.length)
    if (pick === last) pick = (pick + 1) % books.length // never the same cover twice in a row
    if (Math.min(w.x1, w.x2, w.z1, w.z2) >= EXTENT - CELL) pick = night // the star hangs in a night sky
    last = pick
    const yaw = (w.x1 === w.x2 ? Math.PI / 2 : 0) + (rng() < 0.5 ? Math.PI : 0)
    const at = new Vector3((w.x1 + w.x2) / 2, 0, (w.z1 + w.z2) / 2)
    spots[pick].push(new Matrix4().compose(at, new Quaternion().setFromAxisAngle(UP, yaw), one))
  }
  const add = (mesh: InstancedMesh) => {
    mesh.castShadow = mesh.receiveShadow = true
    made.push(mesh)
    return mesh
  }
  books.forEach((book, i) => {
    if (!spots[i].length) return
    const mesh = add(new InstancedMesh(book.geometry, book.material, spots[i].length))
    spots[i].forEach((m, k) => mesh.setMatrixAt(k, m))
  })

  const corners = new Map<string, Vec2>()
  for (const w of walls) for (const [x, z] of [[w.x1, w.z1], [w.x2, w.z2]]) corners.set(`${x},${z}`, { x, z })
  const posts = add(new InstancedMesh(crayon.geometry, crayon.material, corners.size))
  let k = 0
  for (const { x, z } of corners.values()) {
    const height = 0.94 + rng() * 0.12
    posts.setMatrixAt(k, new Matrix4().compose(new Vector3(x, 0, z), new Quaternion().setFromAxisAngle(UP, rng() * 6), new Vector3(1, height, 1)))
    posts.setColorAt(k++, new Color(CRAYONS[Math.floor(rng() * CRAYONS.length)]))
  }
  return made.map(mesh => ({
    mesh, places: Float32Array.from(mesh.instanceMatrix.array), tints: mesh.instanceColor && Float32Array.from(mesh.instanceColor.array),
  }))
}

/** Most of the maze is behind you, off to the side or hidden by nearer books; leave that out. */
function drawInView({ maze, rows }: Level, eye: Vector3, gaze: Vector3): void {
  const middle = new Vector3()
  const cells = cellsInSight(maze, CELL, eye)
  // A wall belongs to the cells on both sides of it; just off its middle is inside one or the other.
  const inSight = (x: number, z: number) => [-0.1, 0.1].some(d => {
    const cx = Math.floor((x + d) / CELL), cz = Math.floor((z + d) / CELL)
    return cx >= 0 && cz >= 0 && cx < SIZE && cz < SIZE && cells.has(cz * SIZE + cx)
  })
  for (const { mesh, places, tints } of rows) {
    let shown = 0
    for (let i = 0; i < places.length / 16; i++) {
      middle.set(places[i * 16 + 12], 1.25, places[i * 16 + 14]).sub(eye)
      const distance = middle.length()
      if (distance > PIECE_RADIUS && middle.angleTo(gaze) > VIEW_ANGLE + Math.asin(PIECE_RADIUS / distance)) continue
      // Crayons (the tinted ones) stand taller than the books and show above them.
      if (!tints && !inSight(places[i * 16 + 12], places[i * 16 + 14])) continue
      mesh.instanceMatrix.array.set(places.subarray(i * 16, i * 16 + 16), shown * 16)
      if (tints) mesh.instanceColor!.array.set(tints.subarray(i * 3, i * 3 + 3), shown * 3)
      shown++
    }
    mesh.count = shown
    mesh.visible = shown > 0
    mesh.instanceMatrix.needsUpdate = true
    if (tints) mesh.instanceColor!.needsUpdate = true
  }
}
