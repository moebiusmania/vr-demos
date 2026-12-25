import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { RIDE_TIME, Timetable, type RideData } from '../src/ride/timetable'

/** A flat circle of 100 m, ridden slowly on one half and fast on the other. */
const COUNT = 200, LENGTH = 100, RADIUS = LENGTH / (2 * Math.PI)
const circle: RideData = {
  length: LENGTH, brightest: 1,
  frames: Array.from({ length: COUNT }, (_, i) => {
    const a = (2 * Math.PI * i) / COUNT
    return [RADIUS * Math.cos(a), 0, -RADIUS * Math.sin(a), i < COUNT / 2 ? 2 : 6, 0.1, 1, 0.5, 0.25, i < COUNT / 2 ? 1 : 0]
  }),
}

/** What the app really ships: the path travels inside train.glb. */
function shipped(): RideData {
  const file = readFileSync(new URL('../public/world/train.glb', import.meta.url))
  const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string; extras?: { ride: string } }[] }
  return JSON.parse(json.nodes.find(n => n.name === 'Path')!.extras!.ride)
}

for (const [name, data] of [['a circle', circle], ['the shipped ride', shipped()]] as const) {
  describe(`timetable of ${name}`, () => {
    const ride = new Timetable(data)

    test('goes round once in exactly three minutes', () => {
      expect(RIDE_TIME).toBe(180)
      expect(ride.distance(0)).toBe(0)
      expect(ride.distance(RIDE_TIME - 0.5)).toBeLessThan(data.length)
      expect(ride.distance(RIDE_TIME)).toBeCloseTo(data.length, 6)
    })
    test('stays put before the start and after the end', () => {
      expect(ride.distance(-3)).toBe(0)
      expect(ride.distance(RIDE_TIME + 1000)).toBeCloseTo(data.length, 6)
    })
    test('never stops or runs back on the way', () => {
      for (let t = 1; t < RIDE_TIME; t += 0.1) expect(ride.distance(t)).toBeGreaterThan(ride.distance(t - 0.1))
    })
    test('sets off and stops gently', () => {
      expect(ride.distance(0.25)).toBeLessThan(0.1)
      expect(data.length - ride.distance(RIDE_TIME - 0.25)).toBeLessThan(0.1)
    })
    test('has no seam where the loop closes', () => {
      const end = ride.pose(data.length), start = ride.pose(0), before = ride.pose(-0.01)
      expect(end.at.distanceTo(start.at)).toBeLessThan(1e-6)
      expect(before.at.distanceTo(start.at)).toBeLessThan(0.02)
      expect(before.ahead.angleTo(start.ahead)).toBeLessThan(0.01)
    })
  })
}

describe('pose', () => {
  const ride = new Timetable(circle)
  test('is on the track, looking along it', () => {
    for (const d of [0, 12.34, 49.9, 77.7]) {
      const { at, ahead } = ride.pose(d)
      const a = d / RADIUS
      expect(at.distanceTo(new Vector3(RADIUS * Math.cos(a), 0, -RADIUS * Math.sin(a)))).toBeLessThan(0.01)
      expect(ahead.angleTo(new Vector3(-Math.sin(a), 0, -Math.cos(a)))).toBeLessThan(0.01)
    }
  })
  test('carries the banking and the light along', () => {
    const sunny = ride.pose(25), shady = ride.pose(75)
    expect(sunny.bank).toBeCloseTo(0.1)
    expect([sunny.sun, shady.sun]).toEqual([1, 0])
    expect(sunny.glow.toArray()).toEqual([1, 0.5, 0.25])
  })
})

describe('the shipped ride', () => {
  const data = shipped()
  const ride = new Timetable(data)
  const poses = Array.from({ length: RIDE_TIME * 10 }, (_, i) => ride.pose(ride.distance(i / 10)))

  test('is dramatic: a drop of more than 30 m, and others of more than 10 m', () => {
    const drops: number[] = []
    let top = -Infinity, low = Infinity
    for (const { at } of poses) {
      if (at.y > low + 1) { drops.push(top - low); top = low = at.y } // climbing again: that drop is over
      top = Math.max(top, at.y)
      if (at.y === top) low = top
      low = Math.min(low, at.y)
    }
    drops.push(top - low)
    expect(Math.max(...drops)).toBeGreaterThan(30)
    expect(drops.filter(d => d > 10).length).toBeGreaterThanOrEqual(3)
  })
  test('stays rideable: never too steep, too tilted or turning too fast', () => {
    for (const [i, { ahead, bank }] of poses.entries()) {
      expect(Math.abs(Math.asin(ahead.y))).toBeLessThan(1.08) // 62 degrees
      expect(Math.abs(bank)).toBeLessThan(0.6)
      if (!i) continue
      const was = poses[i - 1].ahead
      const turn = Math.abs(Math.atan2(was.x * ahead.z - was.z * ahead.x, was.x * ahead.x + was.z * ahead.z)) * 10
      expect(turn).toBeLessThan(1.15) // rad/s
    }
  })
  test('stops level in the station', () => {
    expect(Math.abs(ride.pose(0).ahead.y)).toBeLessThan(0.02)
    expect(Math.abs(ride.pose(0).bank)).toBeLessThan(0.1)
  })
})
