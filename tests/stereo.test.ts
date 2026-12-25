import { describe, expect, test } from 'bun:test'
import { bypassStereo } from '../src/stereo/guard'
import { DEFAULTS, readTuning } from '../src/stereo/tuning'

const renderer = (target: object | null, isPresenting = false) => ({ getRenderTarget: () => target, xr: { isPresenting } })

describe('bypassStereo', () => {
  test('only a plain canvas render gets stereo', () => {
    expect(bypassStereo(false, renderer(null))).toBe(false)
    expect(bypassStereo(true, renderer(null))).toBe(true)
    expect(bypassStereo(false, renderer(null, true))).toBe(true)
    expect(bypassStereo(false, renderer({}))).toBe(true)
  })
})

describe('readTuning', () => {
  test('defaults are the values confirmed on a device', () => {
    expect(readTuning('')).toEqual({ eyeSeparation: 0.064, lensOffset: 0.05, k1: 0.3, k2: 0.1 })
  })
  test('the URL overrides single values, zero included', () => {
    expect(readTuning('?lensOffset=0.08&k1=0')).toEqual({ ...DEFAULTS, lensOffset: 0.08, k1: 0 })
  })
  test('ignores values that are not numbers', () => {
    expect(readTuning('?k1=abc&k2=')).toEqual(DEFAULTS)
  })
})
