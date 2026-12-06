import { afterEach, describe, expect, test } from 'bun:test'
import { requestOrientationPermission, lockLandscape } from '../src/platform/orientation'
import { enterFullscreen } from '../src/platform/fullscreen'
import { startExperience } from '../src/platform/start'

const g = globalThis as Record<string, unknown>
const saved = { DOE: g.DeviceOrientationEvent, screen: g.screen, document: g.document }

afterEach(() => {
  g.DeviceOrientationEvent = saved.DOE
  g.screen = saved.screen
  g.document = saved.document
})

describe('requestOrientationPermission', () => {
  test('granted when API absent (Android/desktop)', async () => {
    g.DeviceOrientationEvent = undefined
    expect(await requestOrientationPermission()).toBe('granted')
  })
  test('granted when no requestPermission method', async () => {
    g.DeviceOrientationEvent = class {}
    expect(await requestOrientationPermission()).toBe('granted')
  })
  test('passes through iOS granted', async () => {
    g.DeviceOrientationEvent = { requestPermission: async () => 'granted' }
    expect(await requestOrientationPermission()).toBe('granted')
  })
  test('passes through iOS denied', async () => {
    g.DeviceOrientationEvent = { requestPermission: async () => 'denied' }
    expect(await requestOrientationPermission()).toBe('denied')
  })
  test('denied when requestPermission throws', async () => {
    g.DeviceOrientationEvent = { requestPermission: async () => { throw new Error('no gesture') } }
    expect(await requestOrientationPermission()).toBe('denied')
  })
})

describe('enterFullscreen', () => {
  test('false when API absent', async () => {
    expect(await enterFullscreen({} as Element)).toBe(false)
  })
  test('uses standard API', async () => {
    expect(await enterFullscreen({ requestFullscreen: async () => {} } as unknown as Element)).toBe(true)
  })
  test('falls back to webkit prefix', async () => {
    let called = false
    const el = { webkitRequestFullscreen: () => { called = true } } as unknown as Element
    expect(await enterFullscreen(el)).toBe(true)
    expect(called).toBe(true)
  })
  test('false when request rejects', async () => {
    const el = { requestFullscreen: async () => { throw new Error('nope') } } as unknown as Element
    expect(await enterFullscreen(el)).toBe(false)
  })
})

describe('lockLandscape', () => {
  test('false when screen.orientation absent', async () => {
    g.screen = {}
    expect(await lockLandscape()).toBe(false)
  })
  test('false when lock rejects', async () => {
    g.screen = { orientation: { lock: async () => { throw new Error('NotSupportedError') } } }
    expect(await lockLandscape()).toBe(false)
  })
  test('true when lock resolves with landscape', async () => {
    let arg = ''
    g.screen = { orientation: { lock: async (o: string) => { arg = o } } }
    expect(await lockLandscape()).toBe(true)
    expect(arg).toBe('landscape')
  })
})

describe('startExperience', () => {
  test('aggregates results and never throws', async () => {
    g.DeviceOrientationEvent = { requestPermission: async () => 'denied' }
    g.screen = {}
    const res = await startExperience({} as Element)
    expect(res).toEqual({ orientation: 'denied', fullscreen: false, locked: false })
  })
})
