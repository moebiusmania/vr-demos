import { Color, DirectionalLight, Group, MathUtils, Mesh, MeshStandardMaterial, Quaternion, Raycaster, Vector3, type Object3D } from 'three'
import { TAP } from '../input/controls'
import { toWorldDelta } from '../input/move'
import { moveWithCollision } from '../maze/collision'
import type { Vec2 } from '../maze/generate'
import { aim, RANGE, touches, type Target } from '../robots/aim'
import { Body } from '../robots/body'
import { blockAt, dartBoxes, groundAt, LEVEL, SHUTTER, solidWalls, THICKNESS, type Box } from '../robots/level'
import { Round } from '../robots/round'
import { wish } from '../robots/wish'
import { robotsSound, type Heard } from '../sound/places'
import { environment, model, picture } from '../world/assets'
import { painted } from '../world/backdrop'
import { Blaster, Darts } from '../world/blaster'
import { HomeToken, RobotToy } from '../world/cast'
import { burst, ease, glow, motes } from '../world/effects'
import { release, type Stage, type World } from './stage'

const SPEED = 2 // m/s, as in the labyrinth
const MAX_STEP = 0.1 // s a robot does at once, however slow the frame
const VIEW = 230 // m: across the room and out of the window
const REACH = 2.4 // m to the door or the button
const DOOR_TIME = 0.9, DOOR_FREE = 0.85 // s to slide up, and the share of it after which you can pass
const FUSS = 1.8 // s the robots hop when the button is pressed too early
const CHEER = 2.6 // s from the button to the next round
const LOOK_DOWN = -Math.sin(MathUtils.degToRad(40)) // from here on the way home shows
const HOME_DISTANCE = 0.95, HOME_RADIUS = 0.25 // m
const SAT = 0.82 // height of a robot that sits, as a share of its height

// As light_room() sets it early in the morning, seen from the fort.
const SUN = new Vector3(-1, 0.36, -0.05).normalize()
const WINDOW = new Vector3(-75, 24, -14) // where the birds are
const DULL = new Color('#a8937a'), GOLD = new Color('#ffab00')

const UP = new Vector3(0, 1, 0)

const { button: BUTTON } = LEVEL
const BUTTON_BOX: Box = { x1: BUTTON.x, x2: BUTTON.x + 0.25, y1: BUTTON.y - 0.5, y2: BUTTON.y + 0.5, z1: BUTTON.z - 0.5, z2: BUTTON.z + 0.5 }

interface Game { round: Round; toys: RobotToy[]; targets: Target[]; heard: Heard[] }

/** A round with other robots, ready to play. */
async function deal(seed: number): Promise<Game> {
  const round = new Round(seed)
  const toys = await Promise.all(round.robots.map(r => RobotToy.load(r.robot)))
  return {
    round, toys,
    targets: round.robots.map(({ robot }) => ({ x: 0, y: 0, z: 0, radius: robot.radius, height: robot.height })),
    heard: toys.map(t => ({ at: t.root.position, walked: 0, asleep: false, excited: false })),
  }
}

/** A cardboard fort early in the morning, full of wind-up robots that are up too soon. */
export async function robots(world: World): Promise<Stage> {
  const { renderer, scene, rig, camera } = world
  const fromUrl = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10)
  let seed = Number.isFinite(fromUrl) ? fromUrl : Math.floor(Math.random() * 2 ** 31)
  const [paint, around, shapes, toys, light, home, first] = await Promise.all([
    picture('robots-level.webp', renderer, true, 4), picture('robots-around.webp', renderer, true, 4),
    model('robots-level.glb'), model('robots.glb'), environment('robots.hdr', renderer), HomeToken.load(0.72), deal(seed),
  ])
  scene.environment = light
  scene.environmentRotation.set(0, 0, 0)
  const reach = camera.far
  camera.far = VIEW
  camera.updateProjectionMatrix()

  const part = (from: Object3D, name: string) => {
    const found = from.getObjectByName(name)
    if (!found) throw new Error(`The fort has no ${name}`)
    return found
  }

  // Fort and bedroom carry their own light, baked by art/fort.py.
  const root = new Group()
  const fort = painted(paint), room = painted(around)
  for (const o of [...shapes.children]) {
    if (!(o instanceof Mesh)) continue
    o.material = o.name.startsWith('Room') ? room : fort
    root.add(o)
  }
  const door = part(root, 'Door')

  const button = part(toys, 'Button')
  button.position.set(BUTTON.x, BUTTON.y, BUTTON.z)
  button.rotation.y = Math.PI / 2
  const push = part(button, 'Push'), pushAt = push.position.z
  const halo = glow('#ffc42e', 1.9, 0)
  halo.position.set(BUTTON.x + 0.45, BUTTON.y, BUTTON.z)
  const gold: MeshStandardMaterial[] = []
  push.traverse(o => { if (o instanceof Mesh && (o.material as MeshStandardMaterial).name === 'button_gold') gold.push(o.material as MeshStandardMaterial) })

  const blaster = new Blaster(part(toys, 'Blaster'))
  const darts = new Darts(part(toys, 'Dart') as Mesh)
  const sun = new DirectionalLight('#ffe2b8', 1.9)
  const dust = motes(150, new Vector3(16, 5, 16), '#ffe6bd')
  const confetti = burst(90, 1.8)
  confetti.points.position.set(BUTTON.x + 0.8, BUTTON.y + 0.3, BUTTON.z)
  root.add(button, halo, blaster.root, darts.root, home.root, sun, sun.target, dust.points, confetti.points)
  scene.add(root)

  let game = first
  let body = new Body(LEVEL.start.x, LEVEL.start.z)
  let walls = solidWalls(false), boxes = dartBoxes(false)
  let sliding = false // the door is on its way up, or has arrived
  let lift = 0 // 0 shut, 1 open
  let strolled = false
  let fuss = 0, pressed = 0, shine = 0
  let ending = 0 // s until the next round, once this one is won
  let next: Game | null = null

  function settle(): void {
    rig.position.set(body.x, body.y, body.z)
  }

  function open(fresh: Game): void {
    if (fresh !== game) {
      game.toys.forEach(t => { t.root.removeFromParent(); t.dispose() })
      game = fresh
      darts.clear()
    }
    root.add(...game.toys.map(t => t.root))
    body = new Body(LEVEL.start.x, LEVEL.start.z)
    settle()
    world.faceYaw(0)
    walls = solidWalls(false)
    boxes = dartBoxes(false)
    sliding = strolled = false
    lift = fuss = pressed = shine = ending = 0
    next = null
    door.position.y = 0
  }
  open(first)

  const noise = robotsSound(world.sound, WINDOW)
  home.onAim = () => world.sound.play('tick', { level: 0.5 })

  const ray = new Raycaster(), muzzle = new Vector3(), beside = new Vector3(), eyes = new Vector3(), view = new Quaternion()

  /** Where on robot i a dart ends that is shot at this point, seen from the robot. The rules know
   *  robots as cylinders; the dart has to stick to what you see. */
  function mark(i: number, eye: Vector3, at: Vector3): Vector3 {
    const { body: shape } = game.toys[i], target = game.targets[i]
    shape.updateWorldMatrix(true, true)
    ray.set(eye, muzzle.copy(at).sub(eye).normalize())
    let hit = ray.intersectObject(shape, true)[0]
    if (!hit) { // past an arm or between the legs: go for the belly
      ray.set(eye, muzzle.set(target.x, target.y + 0.45 * target.height, target.z).sub(eye).normalize())
      hit = ray.intersectObject(shape, true)[0]
    }
    return shape.worldToLocal((hit?.point ?? at).clone())
  }

  function shoot(eye: Vector3, gaze: Vector3, robot: number, distance: number): void {
    const at = eye.clone().addScaledVector(gaze, distance)
    blaster.muzzle(muzzle)
    const from = muzzle.clone()
    blaster.kick()
    noise.shoot()
    if (robot >= 0) {
      const { round, toys, targets } = game, toy = toys[robot], target = targets[robot]
      if (!world.tracking) at.set(target.x, target.y + 0.5 * target.height, target.z)
      const local = mark(robot, eye, at), now = new Vector3()
      darts.fire(from, () => toy.body.localToWorld(now.copy(local)), toy.body, () => {
        noise.stick(now)
        if (!round.sleep(robot)) return
        toy.asleep = true
        noise.sleep(now)
        if (!round.awake) noise.ready()
      })
    } else {
      const holder = lift < DOOR_FREE && touches(eye, gaze, SHUTTER, distance + 0.01, false) ? door : root
      darts.fire(from, () => at, holder, () => noise.stick(at))
    }
  }

  const stage: Stage = {
    reticle: null,
    update({ dt, time, input, eye, gaze }) {
      const { round, toys, targets, heard } = game
      const seen = aim(eye, gaze, boxes, targets, !world.tracking)
      const robot = seen.robot >= 0 && !round.robots[seen.robot].asleep
      const lookingDown = gaze.y < LOOK_DOWN
      const near = (box: Box) => touches(eye, gaze, box, Math.min(REACH, seen.distance + 0.3), !world.tracking)
      const atDoor = !sliding && near(SHUTTER), atButton = lift === 1 && !ending && near(BUTTON_BOX)

      const wanted = wish(input, { robot, home: home.aimed, usable: atDoor || atButton, strolled })
      if (input.resting >= TAP && wanted.walk.forward) strolled = true
      else if (!input.resting) strolled = false

      if (wanted.use && atDoor) {
        sliding = true
        noise.door()
      }
      if (wanted.use && atButton) {
        pressed = 1
        const outcome = round.press()
        if (outcome === 'early') {
          fuss = FUSS
          noise.early()
        }
        if (outcome === 'won') {
          confetti.fire(time)
          noise.win()
          ending = CHEER
          void deal(++seed).then(game => { next = game })
        }
      }
      if (wanted.jump && body.jump()) noise.jump()
      if (wanted.shoot) shoot(eye, gaze, seen.robot, seen.distance)

      const from = { x: body.x, z: body.z }
      const delta = toWorldDelta(wanted.walk, Math.atan2(-gaze.x, -gaze.z), SPEED, dt)
      if (body.step(delta, dt, walls, targets).landed) noise.land()
      eyes.copy(eye).sub(rig.position)
      settle()
      eyes.add(rig.position) // the blaster would tremble if it stayed a step behind
      const walked = Math.hypot(body.x - from.x, body.z - from.z)

      if (sliding && lift < 1) {
        const before = lift
        lift = Math.min(1, lift + dt / DOOR_TIME)
        door.position.y = (LEVEL.door.height - 0.12) * lift ** 2 * (3 - 2 * lift)
        if (before < DOOR_FREE && lift >= DOOR_FREE) {
          walls = solidWalls(true)
          boxes = dartBoxes(true)
        }
      }

      fuss = Math.max(0, fuss - dt)
      round.robots.forEach((r, i) => {
        r.step(Math.min(dt, MAX_STEP), body)
        const toy = toys[i], y = groundAt(r.x, r.z)
        toy.root.position.set(r.x, y, r.z)
        toy.root.rotation.y = r.yaw
        toy.root.visible = sliding || r.robot.zone !== 'last' // nobody can see behind the shut door
        toy.excited = fuss > 0 ? 1 : 0
        toy.update(dt, r.walked)
        Object.assign(heard[i], { walked: r.walked, asleep: r.asleep, excited: toy.excited > 0 })
        Object.assign(targets[i], { x: r.x, y, z: r.z, height: r.robot.height * (r.asleep ? SAT : 1) })
      })

      noise.update(dt, body.onGround ? walked : 0, eyes, heard)

      pressed = ease(pressed, 0, 5, dt)
      push.position.z = pushAt - 0.07 * pressed
      shine = ease(shine, round.awake ? 0 : 1, 3, dt)
      const pulse = 0.75 + 0.25 * Math.sin(time * 4)
      for (const m of gold) {
        m.color.lerpColors(DULL, GOLD, shine)
        m.emissive.copy(GOLD)
        m.emissiveIntensity = 0.55 * shine * pulse
      }
      halo.material.opacity = 0.7 * shine * pulse

      if (ending) {
        ending = Math.max(1e-6, ending - dt)
        if (ending < 1e-5 && next) {
          const fresh = next
          next = null
          world.blink(() => open(fresh))
        }
      }

      if (!lookingDown) { // waits wherever you would look down next, and stays put once you do
        const flat = Math.hypot(gaze.x, gaze.z) || 1
        let at: Vec2 = { x: body.x, z: body.z }
        for (let i = 0; i < 5; i++) at = moveWithCollision(at, { x: gaze.x / flat * HOME_DISTANCE / 5, z: gaze.z / flat * HOME_DISTANCE / 5 }, walls, HOME_RADIUS, THICKNESS)
        home.root.position.set(at.x, Math.max(groundAt(at.x, at.z), blockAt(at.x, at.z) ?? -1), at.z)
        home.root.rotation.y = Math.atan2(-gaze.x, -gaze.z)
      }
      home.update(dt, eye, gaze, lookingDown)

      // Free room where the blaster is, which is not quite where you look.
      beside.crossVectors(gaze, UP).normalize().multiplyScalar(0.25).addScaledVector(gaze, 0.9).normalize()
      const ahead = Math.min(seen.distance, aim(eyes, beside, boxes, targets, false).distance)
      blaster.update(dt, eyes, camera.getWorldQuaternion(view), ahead, walked, home.aimed)
      root.updateMatrixWorld()
      darts.update(dt)

      sun.target.position.copy(eyes)
      sun.position.copy(eyes).addScaledVector(SUN, 10)
      dust.update(time, eye)
      confetti.update(time)
      stage.reticle = { onTarget: robot || home.aimed || atDoor || atButton, distance: MathUtils.clamp(seen.distance, 0.4, RANGE / 2) }
      return wanted.home ? 'hub' : null
    },
    dispose() {
      game.toys.forEach(t => t.dispose())
      next?.toys.forEach(t => t.dispose())
      home.dispose()
      dust.dispose()
      confetti.dispose()
      halo.material.dispose()
      darts.dispose()
      sun.dispose()
      release(root, new Set([...game.toys.map(t => t.root), home.root, dust.points, confetti.points, halo, darts.root]))
      release(toys)
      paint.dispose()
      around.dispose()
      camera.far = reach
      camera.updateProjectionMatrix()
      rig.position.set(0, 0, 0)
    },
  }
  return stage
}
