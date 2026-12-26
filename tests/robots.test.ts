import { describe, expect, test } from 'bun:test'
import { Vector3 } from 'three'
import { TAP, type Input } from '../src/input/controls'
import { mulberry32 } from '../src/maze/rng'
import { aim, RANGE, touches, type Target } from '../src/robots/aim'
import { Body, JUMP_HEIGHT, JUMP_TIME, RADIUS } from '../src/robots/body'
import { castRobots, COLOURS, KINDS, Round } from '../src/robots/round'
import { CLEAR, Wanderer, ZONES } from '../src/robots/wander'
import { blockAt, dartBoxes, groundAt, LEVEL, RAISED, shutter, solidWalls, type Box } from '../src/robots/level'
import { wish, type Here } from '../src/robots/wish'

const contains = (b: Box, x: number, y: number, z: number) => x > b.x1 && x < b.x2 && y > b.y1 && y < b.y2 && z > b.z1 && z < b.z2

describe('the fort', () => {
  test('goes down from the start, and down again in the middle of the big room', () => {
    expect(groundAt(LEVEL.start.x, LEVEL.start.z)).toBe(0.45)
    expect(groundAt(0, -2.6)).toBeCloseTo(0.225)
    expect(groundAt(0, -8)).toBe(0)
    expect(groundAt(1, -20)).toBe(0)
    expect(groundAt(-3, -19)).toBe(-0.45)
    expect(groundAt(LEVEL.button.x + 0.5, LEVEL.button.z)).toBe(0)
    expect(groundAt(-8, -5)).toBe(-0.45) // the bedroom floor outside
  })
  test('has no hole: every edge of a floor is a wall or the next floor', () => {
    const walls = solidWalls(false)
    const walled = (x: number, z: number) => walls.some(w =>
      x > Math.min(w.x1, w.x2) - 0.11 && x < Math.max(w.x1, w.x2) + 0.11 && z > Math.min(w.z1, w.z2) - 0.11 && z < Math.max(w.z1, w.z2) + 0.11)
    const floored = (x: number, z: number) => LEVEL.floors.some(f => x > f.x1 && x < f.x2 && z > f.z1 && z < f.z2)
    const open: string[] = []
    for (const f of LEVEL.floors) {
      for (let x = f.x1 + 0.05; x < f.x2; x += 0.1) for (const z of [f.z1 - 0.05, f.z2 + 0.05]) if (!walled(x, z) && !floored(x, z)) open.push(`${f.name} ${x.toFixed(2)},${z}`)
      for (let z = f.z1 + 0.05; z < f.z2; z += 0.1) for (const x of [f.x1 - 0.05, f.x2 + 0.05]) if (!walled(x, z) && !floored(x, z)) open.push(`${f.name} ${x},${z.toFixed(2)}`)
    }
    expect(open).toEqual([])
  })
  test('only the doorway changes when the door opens', () => {
    const { x, z1, z2 } = LEVEL.door
    const across = (open: boolean) => solidWalls(open).filter(w => w.x1 === w.x2 && Math.abs(w.x1 - x) < 0.3 && Math.min(w.z1, w.z2) < (z1 + z2) / 2 && Math.max(w.z1, w.z2) > (z1 + z2) / 2)
    expect(across(false).length).toBe(1)
    expect(across(true).length).toBe(0)
    expect(solidWalls(false).length - solidWalls(true).length).toBe(1)
  })
  test('darts fly through the gaps, and nothing else', () => {
    const boxes = dartBoxes()
    const at = (x: number, y: number, z: number) => boxes.some(b => contains(b, x, y, z))
    const wall = LEVEL.walls.find(w => w.openings.length === 3)!
    for (const gap of wall.openings) {
      const middle = (gap.from + gap.to) / 2
      expect(at(wall.x1, 1.3, middle)).toBe(false)
      expect(at(wall.x1, 0.3, middle)).toBe(true) // below
      expect(at(wall.x1, 2.3, middle)).toBe(true) // above
    }
    const [first, second] = wall.openings.toSorted((a, b) => a.from - b.from)
    expect(at(wall.x1, 1.3, (first.to + second.from) / 2)).toBe(true)
    const door = [LEVEL.door.x + 0.15, 1, (LEVEL.door.z1 + LEVEL.door.z2) / 2] as const
    expect(at(...door)).toBe(true)
    expect(dartBoxes(RAISED).some(b => contains(b, ...door))).toBe(false)
  })
  test('blocks are low enough to jump on, and stop darts', () => {
    expect(LEVEL.blocks.length).toBe(6)
    for (const b of LEVEL.blocks) {
      const x = (b.x1 + b.x2) / 2, z = (b.z1 + b.z2) / 2
      expect(blockAt(x, z)).toBe(0.4)
      expect(groundAt(x, z)).toBe(0) // the floor under it
      expect(dartBoxes(RAISED).some(box => contains(box, x, 0.2, z))).toBe(true)
    }
    expect(blockAt(0, -4)).toBe(null)
  })
})

describe('the door', () => {
  const inDoorway = (z: number, raised: number) => dartBoxes(raised).filter(b => b.x1 < -10.5 && b.x2 > -11.2 && b.z1 < z && b.z2 > z && b.y1 < 1 && b.y2 > 1)
  test('hangs in front of the wall while it is shut, and is gone when it is open', () => {
    const [shutter, ...more] = inDoorway(-18.5, 0)
    expect(more).toEqual([])
    expect(shutter.x1).toBeCloseTo(-10.9)
    expect(shutter.x2).toBeCloseTo(-10.78)
    expect(inDoorway(-18.5, RAISED)).toEqual([])
  })
  test('stops darts wherever it is on its way up', () => {
    const eye = new Vector3(-9, 1.6, -18.5), at = (y: number, raised: number) => aim(eye, new Vector3(-10.78, y, -18.5).sub(eye).normalize(), dartBoxes(raised), [], false).distance
    const near = (y: number) => Math.hypot(1.78, y - 1.6)
    expect(at(0.6, 0)).toBeCloseTo(near(0.6))
    expect(at(0.6, 1)).toBeGreaterThan(near(0.6) + 1) // under it
    expect(at(1.3, 1)).toBeCloseTo(near(1.3))
    expect(at(2.3, RAISED)).toBeCloseTo(near(2.3)) // still hanging over the doorway
  })
  test('leaves the whole doorway free when it is open', () => {
    expect(shutter(RAISED).y1).toBeGreaterThanOrEqual(LEVEL.door.height)
  })
  test('keeps your face off it', () => {
    const body = new Body(-9, -18.5)
    for (let i = 0; i < 120; i++) body.step({ x: -2 / 60, z: 0 }, 1 / 60, solidWalls(false), [])
    expect(body.x).toBeGreaterThan(-10.78 + 0.25)
    for (let i = 0; i < 120; i++) body.step({ x: -2 / 60, z: 0 }, 1 / 60, solidWalls(true), [])
    expect(body.x).toBeLessThan(-12)
  })
})

describe('the button', () => {
  test('keeps your face off it', () => {
    const face = LEVEL.button.x + 0.26, body = new Body(-14, LEVEL.button.z)
    for (let i = 0; i < 300; i++) body.step({ x: -2 / 60, z: 0 }, 1 / 60, solidWalls(true), [])
    expect(body.x).toBeGreaterThan(face + 0.25)
    expect(body.x).toBeLessThan(face + 1) // but lets you come close
  })
})

describe('the visitor', () => {
  const shut = solidWalls(false)
  const at = (x: number, z: number) => new Body(x, z)
  /** Walk for so many seconds; returns the highest point of the way. */
  function walk(body: Body, vx: number, vz: number, seconds: number, dt = 1 / 60, others: { x: number; z: number; radius: number }[] = []): number {
    let top = body.y
    for (let t = 0; t < seconds - 1e-9; t += dt) {
      body.step({ x: vx * dt, z: vz * dt }, dt, shut, others)
      top = Math.max(top, body.y)
    }
    return top
  }

  for (const rate of [30, 60, 120]) {
    test(`jumps half a metre in 0.6 s at ${rate} frames a second`, () => {
      const body = at(0, -4)
      expect(body.jump()).toBe(true)
      let top = 0, frames = 0
      do {
        body.step({ x: 0, z: 0 }, 1 / rate, shut, [])
        top = Math.max(top, body.y)
        frames++
        if (!body.onGround) expect(body.jump()).toBe(false) // not again in the air
      } while (!body.onGround && frames < 1000)
      expect(Math.abs(top - JUMP_HEIGHT)).toBeLessThan(0.02)
      expect(Math.abs(frames / rate - JUMP_TIME)).toBeLessThanOrEqual(1 / rate + 1e-6)
      expect(body.y).toBe(0)
    })
  }
  test('says when it lands, once', () => {
    const body = at(0, -4)
    body.jump()
    let landings = 0
    for (let i = 0; i < 120; i++) if (body.step({ x: 0, z: 0 }, 1 / 60, shut, []).landed) landings++
    expect(landings).toBe(1)
  })
  test('glides down the steps from the start, and up again', () => {
    const body = at(0, 1.2)
    expect(body.y).toBe(0.45)
    let last = body.y
    for (let i = 0; i < 150; i++) {
      body.step({ x: 0, z: -2 / 60 }, 1 / 60, shut, [])
      expect(body.onGround).toBe(true)
      expect(Math.abs(body.y - last)).toBeLessThan(0.02)
      last = body.y
    }
    expect(body.y).toBe(0)
    walk(body, 0, 2, 2.5)
    expect(body.y).toBe(0.45)
  })
  test('needs a jump or the steps to get out of the sunken middle', () => {
    const body = at(-2, -18)
    expect(body.y).toBe(-0.45)
    walk(body, 0, 2, 3)
    expect(body.z).toBeLessThan(-16)
    expect(body.y).toBe(-0.45)
    body.jump()
    walk(body, 0, 2, 0.6)
    expect(body.z).toBeGreaterThan(-16)
    expect(body.y).toBeCloseTo(0)

    const climber = at(-4, -18)
    walk(climber, 0, 2, 2)
    expect(climber.z).toBeGreaterThan(-16)
    expect(climber.y).toBe(0)
  })
  test('falls into the sunken middle without a sudden drop', () => {
    const body = at(-2, -15.5)
    let last = body.y
    for (let i = 0; i < 60; i++) {
      body.step({ x: 0, z: -2 / 60 }, 1 / 60, shut, [])
      expect(last - body.y).toBeLessThan(0.07)
      last = body.y
    }
    expect(body.y).toBe(-0.45)
  })
  test('jumps on a block, and steps off it', () => {
    const { x1, x2, z2 } = LEVEL.blocks[0]
    const body = at((x1 + x2) / 2, z2 + 0.5)
    walk(body, 0, -2, 1)
    expect(body.z).toBeGreaterThan(z2 - 0.01) // too high to walk onto
    body.jump()
    walk(body, 0, -1, 0.7)
    expect(body.y).toBe(0.4)
    walk(body, -1, 0, 1.2)
    expect(body.y).toBe(0)
  })
  test('stays inside the fort, whatever the frame rate', () => {
    const random = mulberry32(5)
    const floors = LEVEL.floors.filter(f => f.name !== 'last')
    for (const from of [[0, 1], [0, -8], [-4, -18.5], [2, -20]]) {
      const body = at(from[0], from[1])
      for (let i = 0; i < 2000; i++) {
        const dt = random() < 0.3 ? 0.25 : random() * 0.05, way = random() * 2 * Math.PI
        if (random() < 0.2) body.jump()
        body.step({ x: 2 * dt * Math.cos(way), z: 2 * dt * Math.sin(way) }, dt, shut, [])
        expect(floors.some(f => body.x > f.x1 && body.x < f.x2 && body.z > f.z1 && body.z < f.z2)).toBe(true)
        expect(body.y).toBeGreaterThan(groundAt(body.x, body.z) - 0.2 - 1e-9)
      }
    }
    const fast = at(0, -4)
    for (let i = 0; i < 40; i++) fast.step({ x: 0.5, z: 0 }, 0.25, shut, [])
    expect(fast.x).toBeLessThan(2 - 0.1 - RADIUS + 1e-6)
    expect(fast.x).toBeGreaterThan(2 - 0.1 - RADIUS - 0.11)
  })
  test('cannot walk through a robot, but can always walk away from one', () => {
    const robot = { x: 0, z: -6, radius: 0.4 }
    const body = at(0, -4.5)
    walk(body, 0, -2, 2, 1 / 60, [robot])
    expect(body.z).toBeGreaterThan(-6 + 0.4 + RADIUS - 0.01)
    const touched = at(0, -5.5) // already closer than it could have walked
    walk(touched, 0, 2, 0.5, 1 / 60, [robot])
    expect(touched.z).toBeGreaterThan(-4.6)
  })
})

describe('the robots', () => {
  const nobody = { x: 0, z: 1.2 }
  const apart = (a: Wanderer, b: Wanderer) => Math.hypot(a.x - b.x, a.z - b.z) - a.robot.radius - b.robot.radius
  const live = (round: Round, seconds: number, each: () => void = () => {}, visitor = nobody) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      round.robots.forEach(r => r.step(1 / 30, visitor))
      each()
    }
  }

  test('are ten, of every kind, small and tall, in many colours, none of them yellow', () => {
    for (let seed = 0; seed < 50; seed++) {
      const cast = castRobots(seed)
      expect(cast.length).toBe(10)
      expect(['corridor', 'big', 'pit', 'last'].map(z => cast.filter(r => r.zone === z).length)).toEqual([2, 4, 1, 3])
      expect(new Set(cast.map(r => r.kind)).size).toBe(KINDS.length)
      const heights = cast.map(r => r.height)
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(0.6)
      expect(Math.min(...heights)).toBeLessThan(0.8)
      expect(Math.max(...heights)).toBeLessThanOrEqual(1.9)
      expect(Math.max(...heights)).toBeGreaterThan(1.6)
      for (const c of COLOURS) expect(cast.filter(r => r.colour === c).length).toBeLessThanOrEqual(2)
    }
    expect(COLOURS).not.toContain('#ffc42e')
  })
  test('are the same for the same seed only', () => {
    expect(castRobots(7)).toEqual(castRobots(7))
    expect(castRobots(7)).not.toEqual(castRobots(8))
  })
  test('wander about their own part of the fort, and keep their distance', () => {
    for (const seed of [1, 2, 3]) {
      const round = new Round(seed)
      const way = round.robots.map(() => 0)
      live(round, 60, () => {
        round.robots.forEach((r, i) => {
          way[i] += r.walked
          expect(r.walked * 30).toBeLessThan(0.75)
          expect(ZONES[r.robot.zone].some(z => r.x - r.robot.radius > z.x1 - 0.01 && r.x + r.robot.radius < z.x2 + 0.01 && r.z - r.robot.radius > z.z1 - 0.01 && r.z + r.robot.radius < z.z2 + 0.01)).toBe(true)
          for (const o of round.robots.slice(i + 1)) if (apart(r, o) < CLEAR - 0.01) throw new Error(`${i} is ${apart(r, o)} m from another`)
        })
      })
      for (const metres of way) expect(metres).toBeGreaterThan(2)
    }
  })
  test('stop for a visitor who stands in the way', () => {
    const round = new Round(4), visitor = { x: 0, z: -7.5 }
    const near = () => Math.min(...round.robots.map(r => Math.hypot(r.x - visitor.x, r.z - visitor.z) - r.robot.radius))
    const before = near()
    live(round, 60, () => expect(near()).toBeGreaterThanOrEqual(Math.min(before, RADIUS + 0.55)), visitor)
  })
  test('one that sleeps stays where it is', () => {
    const round = new Round(5), first = round.robots[0]
    round.sleep(0)
    const { x, z } = first
    live(round, 5)
    expect([first.x, first.z, first.walked]).toEqual([x, z, 0])
  })
  test('never close off the way, however many of them fall asleep wherever they are', () => {
    expect(CLEAR).toBeGreaterThan(2 * RADIUS)
    for (let seed = 0; seed < 20; seed++) {
      const robots = crowd(mulberry32(seed))
      expect(robots.length).toBeGreaterThan(12)
      expect(reaches(robots)).toBe(true)
    }
  })
  test('leave the doorway and the button free', () => {
    const { door, button } = LEVEL
    for (let seed = 0; seed < 40; seed++) {
      for (const { x, z, robot } of crowd(mulberry32(seed))) {
        // As wide as the doorway, and more than a metre deep on both sides of it.
        const aside = Math.max(door.z1 - z, z - door.z2, 0), away = Math.max(Math.abs(x - door.x) - 1.1, 0)
        expect(Math.hypot(away, aside)).toBeGreaterThan(robot.radius - 0.001)
        expect(Math.hypot(x - button.x, z - button.z) - robot.radius).toBeGreaterThan(2 * RADIUS)
      }
    }
  })
  test('never close off the way in a real round', () => {
    for (let seed = 0; seed < 30; seed++) {
      const round = new Round(seed), random = mulberry32(seed)
      for (let i = 0; i < 10; i++) {
        live(round, 6 * random())
        round.sleep(i)
      }
      expect(reaches(round.robots)).toBe(true)
    }
  })
})

/** As many wide robots as the fort holds, which is more than ever play. */
function crowd(random: () => number): Wanderer[] {
  const robots: Wanderer[] = []
  for (const zone of ['corridor', 'big', 'last'] as const) {
    for (;;) {
      let draws = 0
      const patient = () => {
        if (++draws > 600) throw new Error('full')
        return random()
      }
      try { robots.push(new Wanderer({ kind: 'Box', colour: '', height: 1.9, radius: 0.551, zone }, patient, robots)) } catch { break }
    }
  }
  return robots
}

/** Whether the visitor can walk, without jumping, from the start to within reach of the button. */
function reaches(robots: Wanderer[]): boolean {
  const STEP = 0.1, walls = solidWalls(true)
  const fits = (x: number, z: number) => !robots.some(r => Math.hypot(r.x - x, r.z - z) < RADIUS + r.robot.radius)
    && !walls.some(w => x > Math.min(w.x1, w.x2) - 0.4 && x < Math.max(w.x1, w.x2) + 0.4 && z > Math.min(w.z1, w.z2) - 0.4 && z < Math.max(w.z1, w.z2) + 0.4)
  const height = (x: number, z: number) => Math.max(groundAt(x, z), blockAt(x, z) ?? -1)
  const seen = new Set(['0,12']), queue: [number, number][] = [[0, 12]]
  while (queue.length) {
    const [i, k] = queue.shift()!
    if (Math.hypot(i * STEP - LEVEL.button.x, k * STEP - LEVEL.button.z) < 1) return true
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (i + di) * STEP, z = (k + dk) * STEP, key = `${i + di},${k + dk}`
      if (seen.has(key) || !fits(x, z) || height(x, z) - height(i * STEP, k * STEP) > 0.2) continue
      seen.add(key)
      queue.push([i + di, k + dk])
    }
  }
  return false
}

describe('the round', () => {
  test('is won by the button once everyone sleeps, and only once', () => {
    const round = new Round(3)
    expect(round.awake).toBe(10)
    expect(round.press()).toBe('early')
    for (let i = 0; i < 9; i++) expect(round.sleep(i)).toBe(true)
    expect(round.sleep(4)).toBe(false) // a second dart changes nothing
    expect(round.awake).toBe(1)
    expect(round.press()).toBe('early')
    round.sleep(9)
    expect(round.awake).toBe(0)
    expect(round.press()).toBe('won')
    expect(round.press()).toBe('over')
  })
})

describe('aiming', () => {
  const boxes = dartBoxes()
  const robot = (x: number, z: number, height = 1, y = 0): Target => ({ x, y, z, height, radius: 0.29 * height })
  const eye = new Vector3(0, 1.6, -4)
  const toward = (from: Vector3, x: number, y: number, z: number) => new Vector3(x, y, z).sub(from).normalize()

  test('hits the near side of a robot', () => {
    const target = robot(0, -9)
    const found = aim(eye, toward(eye, 0, 0.5, -9), boxes, [target], false)
    expect(found.robot).toBe(0)
    const flat = found.distance * 5 / Math.hypot(5, 1.1)
    expect(flat).toBeGreaterThan(5 - 0.29 - 0.08)
    expect(flat).toBeLessThan(5 - 0.29 + 0.01)
  })
  test('stops at walls, the floor, and the end of its range', () => {
    expect(aim(eye, new Vector3(1, 0, 0), boxes, [], false)).toEqual({ robot: -1, distance: expect.closeTo(1.9) })
    expect(aim(eye, new Vector3(0, -1, 0), boxes, [], false)).toEqual({ robot: -1, distance: expect.closeTo(1.6) })
    expect(aim(eye, new Vector3(0, 1, 0), boxes, [], false)).toEqual({ robot: -1, distance: RANGE })
  })
  test('finds the floor of the sunken middle, not the one that is missing there', () => {
    const over = new Vector3(-4, 1.6, -18.5)
    expect(aim(over, new Vector3(0, -1, 0), boxes, [], false).distance).toBeCloseTo(2.05)
  })
  test('stops at the sides of the sunken middle', () => {
    const inside = new Vector3(-4, 1.15, -18.5)
    for (const [x, z] of [[-0.5, -18.5], [-4, -21], [-7.5, -20.5], [-6, -16]]) {
      expect(aim(inside, toward(inside, x, -0.2, z), boxes, [], false).distance).toBeCloseTo(Math.hypot(x + 4, 1.35, z + 18.5))
    }
  })
  test('stops at the sign and at the button', () => {
    const start = new Vector3(0, 2.05, 1.2), last = new Vector3(-13, 1.6, -18.5)
    for (const x of [-2, 0, 2]) expect(aim(start, toward(start, x, 3.1, -1.85), boxes, [], false).distance).toBeCloseTo(Math.hypot(x, 1.05, 3.05))
    expect(aim(last, toward(last, -16.64, 1.25, -18.5), boxes, [], false).distance).toBeCloseTo(Math.hypot(3.64, 0.35))
  })
  test('lands on a ramp, not inside it', () => {
    const above = new Vector3(0, 2.05, 1), spot = new Vector3(0, groundAt(0, -2.2), -2.2)
    expect(aim(above, toward(above, spot.x, spot.y, spot.z), boxes, [], false).distance).toBeCloseTo(above.distanceTo(spot))
  })
  test('reaches the bedroom floor through a gap', () => {
    const at = new Vector3(0, 1.6, -4.75)
    const found = aim(at, toward(at, -2, 1.2, -4.75), boxes, [], false)
    expect(found.distance).toBeGreaterThan(8)
    expect(found.distance).toBeLessThan(12)
  })
  test('a wall in front saves a robot behind it', () => {
    const behind = robot(5, -4)
    expect(aim(eye, toward(eye, 5, 0.5, -4), boxes, [behind], false).robot).toBe(-1)
  })
  test('a block hides a robot that is lower than the line of sight, not a tall one', () => {
    const block = LEVEL.blocks[0], x = (block.x1 + block.x2) / 2
    const low = new Vector3(x, 0.5, block.z2 + 2)
    const tall = robot(x, block.z1 - 1, 1.5), small = robot(x, block.z1 - 1, 0.3)
    expect(aim(low, toward(low, x, 0.7, block.z1 - 1), boxes, [tall], false).robot).toBe(0)
    expect(aim(low, toward(low, x, 0.1, block.z1 - 1), boxes, [small], false).robot).toBe(-1)
  })
  test('the nearer of two robots is hit', () => {
    expect(aim(eye, toward(eye, 0, 0.5, -9), boxes, [robot(0, -9, 1.8), robot(0, -6.5, 1.8)], false).robot).toBe(1)
  })
  test('forgives a near miss, but not a wide one', () => {
    expect(aim(eye, toward(eye, 0.33, 0.5, -9), boxes, [robot(0, -9)], false).robot).toBe(0)
    expect(aim(eye, toward(eye, 0.5, 0.5, -9), boxes, [robot(0, -9)], false).robot).toBe(-1)
  })
  test('without head tracking a level look finds small robots, and only then', () => {
    const level = new Vector3(0, 0, -1), small = robot(0.2, -9, 0.6)
    expect(aim(eye, level, boxes, [small], false).robot).toBe(-1)
    const found = aim(eye, level, boxes, [small], true)
    expect(found.robot).toBe(0)
    const middle = new Vector3(0.2, 0.3, -9).distanceTo(eye)
    expect(found.distance).toBeLessThan(middle - small.radius + 0.01)
    expect(found.distance).toBeGreaterThan(middle - small.radius - 0.1)
    expect(aim(eye, level, boxes, [robot(2, -9, 0.6)], true).robot).toBe(-1) // too far to the side
    expect(aim(eye, new Vector3(1, 0, 0), boxes, [robot(5, -4, 0.6)], true).robot).toBe(-1) // behind the wall
  })
})

describe('what a press means', () => {
  const idle: Input = { move: { strafe: 0, forward: 0 }, hold: false, flick: 0, select: false, back: false, trigger: false, action: false, tap: null, resting: 0 }
  const nothing: Here = { robot: false, home: false, usable: false, strolled: false }
  const done = (input: Partial<Input>, here: Partial<Here> = {}) => {
    const { walk, ...rest } = wish({ ...idle, ...input }, { ...nothing, ...here })
    return Object.entries(rest).filter(([, on]) => on).map(([name]) => name).join()
  }

  test('B goes home, the trigger always shoots', () => {
    expect(done({ back: true }, { robot: true })).toBe('home')
    expect(done({ trigger: true })).toBe('shoot')
    expect(done({ trigger: true }, { home: true, usable: true })).toBe('shoot')
  })
  test('A goes home, uses, or jumps, in that order', () => {
    expect(done({ action: true }, { home: true, usable: true, robot: true })).toBe('home')
    expect(done({ action: true }, { usable: true, robot: true })).toBe('use')
    expect(done({ action: true }, { robot: true })).toBe('jump')
  })
  test('a tap shoots a robot at your feet before it takes you home', () => {
    expect(done({ tap: 'quick' }, { robot: true, home: true, usable: true })).toBe('shoot')
    expect(done({ tap: 'quick' }, { home: true, usable: true })).toBe('home')
    expect(done({ tap: 'quick' }, { usable: true })).toBe('use')
    expect(done({ tap: 'quick' })).toBe('shoot')
  })
  test('a slow press only takes you home, and not at the end of a walk', () => {
    expect(done({ tap: 'slow' }, { home: true })).toBe('home')
    expect(done({ tap: 'slow' }, { home: true, robot: true })).toBe('')
    expect(done({ tap: 'slow' }, { home: true, strolled: true })).toBe('')
    expect(done({ tap: 'slow' }, { usable: true })).toBe('')
  })
  test('does one thing at a time, whatever is around', () => {
    const flags = [false, true]
    for (const robot of flags) for (const home of flags) for (const usable of flags) for (const strolled of flags) {
      for (const press of [{ trigger: true }, { action: true }, { tap: 'quick' }, { tap: 'slow' }, { back: true }] as const) {
        expect(done(press, { robot, home, usable, strolled }).split(',').length).toBe(1)
      }
    }
  })
  test('nothing pressed, nothing done', () => {
    expect(done({}, { robot: true, home: true, usable: true })).toBe('')
  })
  test('walks with the stick, and ahead while a finger rests', () => {
    const walk = (input: Partial<Input>, here: Partial<Here> = {}) => wish({ ...idle, ...input }, { ...nothing, ...here }).walk
    const move = { strafe: 0.5, forward: -0.5 }
    expect(walk({ move })).toEqual(move)
    expect(walk({ resting: TAP - 0.01 })).toEqual({ strafe: 0, forward: 0 })
    expect(walk({ resting: TAP + 0.01 })).toEqual({ strafe: 0, forward: 1 })
    expect(walk({ resting: 2 }, { home: true })).toEqual({ strafe: 0, forward: 0 })
  })
})

describe('reaching for something', () => {
  const box = { x1: -1, x2: 1, z1: -5, z2: -4.8, y1: 1, y2: 2 }
  const ahead = new Vector3(0, 0, -1), low = new Vector3(0, -1, -0.5).normalize()
  test('works from close by, looking at it', () => {
    expect(touches(new Vector3(0, 1.6, -3), ahead, box, 2, false)).toBe(true)
    expect(touches(new Vector3(0, 1.6, -2), ahead, box, 2, false)).toBe(false) // too far
    expect(touches(new Vector3(0, 1.6, -3), low, box, 2, false)).toBe(false) // looking at the floor
    expect(touches(new Vector3(0, 1.6, -3), new Vector3(1, 0, 0), box, 2, false)).toBe(false)
  })
  test('without head tracking it is enough to face it', () => {
    const high = { ...box, y1: 0.2, y2: 0.5 }
    expect(touches(new Vector3(0, 1.6, -3), ahead, high, 2, false)).toBe(false)
    expect(touches(new Vector3(0, 1.6, -3), ahead, high, 2, true)).toBe(true)
    expect(touches(new Vector3(0, 1.6, -3), new Vector3(1, 0, 0), high, 2, true)).toBe(false)
  })
})
