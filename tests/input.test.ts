import { describe, expect, test } from 'bun:test'
import { Controls, TAP } from '../src/input/controls'
import { Focus } from '../src/input/focus'
import { readMove, toWorldDelta, type PadLike } from '../src/input/move'

const pad = (x: number, y: number, connected = true): PadLike => ({ connected, axes: [x, y], buttons: [] })
const keys = (...codes: string[]) => new Set(codes)

describe('readMove', () => {
  test('WASD and arrows', () => {
    expect(readMove(keys('KeyW'), [])).toEqual({ strafe: 0, forward: 1 })
    expect(readMove(keys('ArrowDown'), [])).toEqual({ strafe: 0, forward: -1 })
    expect(readMove(keys('KeyA'), [])).toEqual({ strafe: -1, forward: 0 })
    expect(readMove(keys('ArrowRight'), [])).toEqual({ strafe: 1, forward: 0 })
  })
  test('left stick up is forward; empty slots and unplugged pads are skipped', () => {
    expect(readMove(keys(), [null, pad(1, 0, false), pad(0, -1)])).toEqual({ strafe: 0, forward: 1 })
  })
  test('the directional pad moves too', () => {
    const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === 12 }))
    expect(readMove(keys(), [{ connected: true, axes: [0, 0], buttons }])).toEqual({ strafe: 0, forward: 1 })
  })
  test('ignores stick drift', () => {
    expect(readMove(keys(), [pad(0.1, -0.05)])).toEqual({ strafe: 0, forward: 0 })
  })
  test('combined inputs never exceed full speed', () => {
    const m = readMove(keys('KeyW', 'KeyD'), [pad(1, -1)])
    expect(Math.hypot(m.strafe, m.forward)).toBeCloseTo(1)
  })
})

describe('toWorldDelta', () => {
  test('forward follows the head', () => {
    const ahead = toWorldDelta({ strafe: 0, forward: 1 }, 0, 2, 0.5)
    expect([ahead.x, ahead.z].map(v => Math.round(v * 1e6) / 1e6 + 0)).toEqual([0, -1])
    const left = toWorldDelta({ strafe: 0, forward: 1 }, Math.PI / 2, 2, 0.5)
    expect(left.x).toBeCloseTo(-1)
    const strafe = toWorldDelta({ strafe: 1, forward: 0 }, Math.PI / 2, 2, 0.5)
    expect(strafe.z).toBeCloseTo(-1)
  })
})

describe('Focus', () => {
  test('flicks step through three toys, one at a time, and stop at the ends', () => {
    const f = new Focus(3)
    expect([-1, 1, 1, 1, -1].map(flick => f.update(-1, flick))).toEqual([0, 1, 2, 2, 1])
  })
  test('follows the gaze', () => {
    const f = new Focus(2)
    expect(f.update(-1, 0)).toBe(-1)
    expect(f.update(1, 0)).toBe(1)
    expect(f.update(-1, 0)).toBe(-1)
  })
  test('a flick picks without looking, and holds until the gaze changes toy', () => {
    const f = new Focus(2)
    expect(f.update(-1, -1)).toBe(0)
    expect(f.update(-1, 0)).toBe(0)
    expect(f.update(-1, 1)).toBe(1)
    expect(f.update(-1, 1)).toBe(1) // stops at the last toy
    expect(f.update(0, 0)).toBe(0)
  })
})

describe('Controls', () => {
  const setup = () => {
    const page = new EventTarget()
    Object.assign(globalThis, { window: page })
    const controls = new Controls(page as unknown as HTMLElement)
    const send = (type: string, props: object) => page.dispatchEvent(Object.assign(new Event(type), props))
    const touch = (type: string, x = 0) => send(type, { isPrimary: true, clientX: x, clientY: 0 })
    return { controls, send, touch }
  }
  const pressing = (...pressed: number[]): PadLike[] =>
    [{ connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) }]

  test('a gamepad button counts once, however long it is held', () => {
    const { controls } = setup()
    expect(controls.read(pressing(0)).select).toBe(true)
    expect(controls.read(pressing(0)).select).toBe(false)
    controls.read(pressing())
    expect(controls.read(pressing(0)).select).toBe(true)
  })
  test('B and menu go back, the directional pad only points', () => {
    const { controls } = setup()
    expect(controls.read(pressing(1))).toMatchObject({ select: false, back: true })
    expect(controls.read(pressing(9))).toMatchObject({ select: false, back: true })
    expect(controls.read(pressing(15))).toMatchObject({ select: false, back: false, flick: 1 })
    expect(controls.read(pressing(15)).flick).toBe(0)
  })
  test('a key pressed and released between two frames still counts', () => {
    const { controls, send } = setup()
    send('keydown', { code: 'ArrowLeft' })
    send('keyup', { code: 'ArrowLeft' })
    expect(controls.read([]).flick).toBe(-1)
    expect(controls.read([]).flick).toBe(0)
  })
  test('a touch selects when it ends, however long it took', async () => {
    const { controls, touch } = setup()
    touch('pointerdown'); touch('pointerup')
    expect(controls.read([]).select).toBe(true)
    expect(controls.read([]).select).toBe(false)

    touch('pointerdown')
    await Bun.sleep(400) // the button of a viewer is slow
    expect(controls.read([]).select).toBe(false)
    touch('pointerup')
    expect(controls.read([]).select).toBe(true)
  })
  test('a held touch walks, a drag neither walks nor selects', async () => {
    const { controls, touch } = setup()
    touch('pointerdown')
    expect(controls.read([]).hold).toBe(false)
    await Bun.sleep(240)
    expect(controls.read([]).hold).toBe(true)
    touch('pointerup')
    expect(controls.read([]).hold).toBe(false)

    touch('pointerdown'); touch('pointermove', 40)
    await Bun.sleep(240)
    expect(controls.read([]).hold).toBe(false)
    touch('pointerup', 40)
    expect(controls.read([]).select).toBe(false)
  })
  test('tells the trigger and A apart, and both still select', () => {
    for (const [button, wanted] of [[7, { trigger: true, action: false }], [5, { trigger: true, action: false }], [0, { trigger: false, action: true }], [3, { trigger: false, action: false }]] as const) {
      const { controls } = setup()
      expect(controls.read(pressing(button))).toMatchObject({ ...wanted, select: true, tap: null })
      expect(controls.read(pressing(button))).toMatchObject({ trigger: false, action: false, select: false })
    }
  })
  test('so do Enter and Space', () => {
    const { controls, send } = setup()
    send('keydown', { code: 'Enter' })
    expect(controls.read([])).toMatchObject({ trigger: true, action: false, select: true })
    send('keydown', { code: 'Space' })
    expect(controls.read([])).toMatchObject({ trigger: false, action: true, select: true })
    expect(controls.read([])).toMatchObject({ trigger: false, action: false, select: false })
  })
  test('tells a tap from a slow press, and a drag is neither', async () => {
    const { controls, touch } = setup()
    touch('pointerdown')
    await Bun.sleep(150)
    expect(controls.read([]).resting).toBeGreaterThan(0.14)
    touch('pointerup')
    expect(controls.read([])).toMatchObject({ tap: 'quick', trigger: false, action: false, resting: 0 })
    expect(controls.read([]).tap).toBe(null)

    touch('pointerdown')
    await Bun.sleep(1000 * TAP + 50)
    expect(controls.read([]).resting).toBeGreaterThan(TAP)
    touch('pointerup')
    expect(controls.read([]).tap).toBe('slow')

    touch('pointerdown'); touch('pointermove', 40)
    expect(controls.read([]).resting).toBe(0)
    touch('pointerup', 40)
    expect(controls.read([]).tap).toBe(null)
  })
})
