import AFRAME from 'aframe'
import type { Scene } from 'three'
import { StereoEffect } from 'three/examples/jsm/effects/StereoEffect.js'
import { shouldPassThrough } from './stereo-guard'

/**
 * Side-by-side stereo for Cardboard on browsers without WebXR (iPhone Safari).
 * Routes A-Frame's scene render through three.js StereoEffect. StereoEffect reads
 * renderer size each frame, so A-Frame's own resize handling keeps it correct.
 */
AFRAME.registerComponent('cardboard-stereo', {
  schema: {
    eyeSeparation: { type: 'number', default: 0.064 },
  },

  init() {
    const scene = this.el as unknown as AFRAME.Scene
    // No WebXR on iPhone: hide A-Frame's Enter-VR button. Set here because the scene
    // re-applies xr-mode-ui defaults over the HTML attribute when it initialises.
    scene.setAttribute('xr-mode-ui', 'enabled', false)
    if (scene.renderer) this.setup()
    else (scene as unknown as HTMLElement).addEventListener('renderstart', () => this.setup(), { once: true })
  },

  setup(this: AFRAME.Component & { effect?: StereoEffect }) {
    const renderer = (this.el as unknown as AFRAME.Scene).renderer
    const original = renderer.render.bind(renderer)
    const effect = (this.effect = new StereoEffect(renderer))
    effect.setEyeSeparation(this.data.eyeSeparation)
    // StereoEffect calls renderer.render per eye; the flag lets those calls through.
    let inEye = false
    renderer.render = (...[scene, camera]: Parameters<typeof original>) => {
      if (shouldPassThrough(inEye, renderer)) return original(scene, camera)
      inEye = true
      try {
        effect.render(scene as Scene, camera) // StereoEffect only needs Object3D APIs
      } finally {
        inEye = false
      }
    }
  },

  update(this: AFRAME.Component & { effect?: StereoEffect }) {
    this.effect?.setEyeSeparation(this.data.eyeSeparation)
  },
})
