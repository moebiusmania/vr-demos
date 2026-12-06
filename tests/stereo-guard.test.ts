import { describe, expect, test } from 'bun:test'
import { shouldPassThrough } from '../src/components/stereo-guard'

const renderer = (target: object | null, presenting = false) => ({
  getRenderTarget: () => target,
  xr: { isPresenting: presenting },
})

describe('shouldPassThrough', () => {
  test('stereo for a normal canvas render', () => {
    expect(shouldPassThrough(false, renderer(null))).toBe(false)
  })
  test('pass through per-eye renders from StereoEffect', () => {
    expect(shouldPassThrough(true, renderer(null))).toBe(true)
  })
  test('pass through while WebXR presents', () => {
    expect(shouldPassThrough(false, renderer(null, true))).toBe(true)
  })
  test('pass through renders into a render target (screenshot, RTT)', () => {
    expect(shouldPassThrough(false, renderer({}))).toBe(true)
  })
})
