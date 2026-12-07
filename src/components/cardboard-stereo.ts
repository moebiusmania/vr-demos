import AFRAME from 'aframe'
import type { PerspectiveCamera, Scene } from 'three'
import { LensStereoEffect } from './lens-stereo-effect'
import { shouldPassThrough } from './stereo-guard'

/**
 * Side-by-side stereo for Cardboard on browsers without WebXR (iPhone Safari).
 * Routes A-Frame's scene render through three.js LensStereoEffect. LensStereoEffect reads
 * renderer size each frame, so A-Frame's own resize handling keeps it correct.
 */
AFRAME.registerComponent('cardboard-stereo', {
  schema: {
    eyeSeparation: { type: 'number', default: 0.064 },
    // Barrel pre-distortion coefficients (radius in half-eye-heights); 0/0 disables correction.
    // Shift of each eye image toward the screen centre, as a fraction of one eye's width.
    lensOffset: { type: 'number', default: 0.04 },
    k1: { type: 'number', default: 0.3 },
    k2: { type: 'number', default: 0.1 },
  },

  init() {
    const scene = this.el as unknown as AFRAME.Scene
    // No WebXR on iPhone: hide A-Frame's Enter-VR button. Set here because the scene
    // re-applies xr-mode-ui defaults over the HTML attribute when it initialises.
    scene.setAttribute('xr-mode-ui', 'enabled', false)
    if (scene.renderer) this.setup()
    else (scene as unknown as HTMLElement).addEventListener('renderstart', () => this.setup(), { once: true })
  },

  setup(this: AFRAME.Component & { effect?: LensStereoEffect }) {
    const renderer = (this.el as unknown as AFRAME.Scene).renderer
    const original = renderer.render.bind(renderer)
    const effect = (this.effect = new LensStereoEffect(renderer))
    effect.setEyeSeparation(this.data.eyeSeparation)
    effect.setDistortion(this.data.k1, this.data.k2)
    effect.setLensOffset(this.data.lensOffset)
    // LensStereoEffect calls renderer.render per eye; the flag lets those calls through.
    let inEye = false
    renderer.render = (...[scene, camera]: Parameters<typeof original>) => {
      if (shouldPassThrough(inEye, renderer)) return original(scene, camera)
      inEye = true
      try {
        effect.render(scene as Scene, camera as PerspectiveCamera) // LensStereoEffect only needs Object3D APIs
      } finally {
        inEye = false
      }
    }
  },

  update(this: AFRAME.Component & { effect?: LensStereoEffect }) {
    this.effect?.setEyeSeparation(this.data.eyeSeparation)
    this.effect?.setDistortion(this.data.k1, this.data.k2)
    this.effect?.setLensOffset(this.data.lensOffset)
  },
})
