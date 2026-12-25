import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { bypassStereo } from './guard'
import { LensStereoEffect } from './lens-stereo-effect'
import { readTuning } from './tuning'

/**
 * Side-by-side stereo for browsers without WebXR, such as iPhone Safari. Sends the scene's
 * normal render call through the lens effect. The effect reads the canvas size every frame,
 * so A-Frame's own resizing keeps working.
 */
export function installStereo(renderer: WebGLRenderer): LensStereoEffect {
  const effect = new LensStereoEffect(renderer, readTuning(location.search))
  const direct = renderer.render.bind(renderer)
  let insideEye = false // the effect itself calls render once per eye
  renderer.render = (scene, camera) => {
    if (bypassStereo(insideEye, renderer)) return direct(scene, camera)
    insideEye = true
    try {
      effect.render(scene as Scene, camera as PerspectiveCamera)
    } finally {
      insideEye = false
    }
  }
  return effect
}
