import { afterEach, describe, expect, test } from 'bun:test'
import { enterFullscreen } from '../src/platform/fullscreen'
import { lockLandscape, requestMotion } from '../src/platform/orientation'
import { requestEverything } from '../src/platform/start'

const g = globalThis as Record<string, unknown>
const saved = { DeviceOrientationEvent: g.DeviceOrientationEvent, screen: g.screen }
afterEach(() => { Object.assign(g, saved) })

const fails = async () => { throw new Error('not allowed') }

describe('requestMotion', () => {
  test('is granted where there is nothing to ask', async () => {
    g.DeviceOrientationEvent = undefined
    expect(await requestMotion()).toBe('granted')
    g.DeviceOrientationEvent = class {}
    expect(await requestMotion()).toBe('granted')
  })
  test('passes on the iOS answer, and treats an error as a no', async () => {
    g.DeviceOrientationEvent = { requestPermission: async () => 'granted' }
    expect(await requestMotion()).toBe('granted')
    g.DeviceOrientationEvent = { requestPermission: async () => 'denied' }
    expect(await requestMotion()).toBe('denied')
    g.DeviceOrientationEvent = { requestPermission: fails }
    expect(await requestMotion()).toBe('denied')
  })
})

describe('enterFullscreen', () => {
  test('uses the standard API or the WebKit prefix', async () => {
    expect(await enterFullscreen({ requestFullscreen: async () => {} } as unknown as Element)).toBe(true)
    expect(await enterFullscreen({ webkitRequestFullscreen: () => {} } as unknown as Element)).toBe(true)
  })
  test('is false, not an error, when missing or refused', async () => {
    expect(await enterFullscreen({} as Element)).toBe(false)
    expect(await enterFullscreen({ requestFullscreen: fails } as unknown as Element)).toBe(false)
  })
})

describe('lockLandscape', () => {
  test('is false when missing or refused', async () => {
    g.screen = {}
    expect(await lockLandscape()).toBe(false)
    g.screen = { orientation: { lock: fails } }
    expect(await lockLandscape()).toBe(false)
  })
  test('asks for landscape', async () => {
    const asked: string[] = []
    g.screen = { orientation: { lock: async (to: string) => { asked.push(to) } } }
    expect(await lockLandscape()).toBe(true)
    expect(asked).toEqual(['landscape'])
  })
})

describe('requestEverything', () => {
  test('asks for motion first, then fullscreen, then landscape', async () => {
    const order: string[] = []
    g.DeviceOrientationEvent = { requestPermission: async () => { order.push('motion'); return 'granted' } }
    g.screen = { orientation: { lock: async () => { order.push('landscape') } } }
    const el = { requestFullscreen: async () => { order.push('fullscreen') } } as unknown as Element
    expect(await requestEverything(el)).toEqual({ motion: 'granted', fullscreen: true, landscape: true })
    expect(order).toEqual(['motion', 'fullscreen', 'landscape'])
  })
  test('opens the sound within the tap itself, but only after asking for motion', async () => {
    const order: string[] = []
    g.DeviceOrientationEvent = { requestPermission: async () => { order.push('motion'); return 'granted' } }
    g.screen = {}
    const asked = requestEverything({} as Element, () => { order.push('sound') })
    expect(order).toEqual(['motion', 'sound']) // already now: once the tap is over, iOS allows neither
    await asked
  })
  test('carries on when everything is refused', async () => {
    g.DeviceOrientationEvent = { requestPermission: async () => 'denied' }
    g.screen = {}
    expect(await requestEverything({} as Element)).toEqual({ motion: 'denied', fullscreen: false, landscape: false })
  })
})
