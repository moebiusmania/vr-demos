import {
  Mesh, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace,
  StereoCamera, Vector2, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer,
} from 'three'
import type { Tuning } from './tuning'

/** Iris radius that clears every corner, in half eye-heights. */
export const IRIS_OPEN = 1.8

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

// Barrel pre-distortion: a pixel at radius r from the lens centre (1 = half the screen height)
// samples the eye image at r * (1 + k1 r^2 + k2 r^4), cancelling the lens's pincushion.
// The iris shares that centre, so it closes around the same point for both eyes.
const fragmentShader = /* glsl */ `
uniform sampler2D tEye;
uniform float aspect;
uniform float cx;
uniform float k1;
uniform float k2;
uniform float iris;
varying vec2 vUv;
void main() {
  vec2 halfSize = vec2(aspect, 1.0);
  vec2 p = (vUv - vec2(cx, 0.5)) * 2.0 * halfSize;
  float r2 = dot(p, p);
  vec2 uv = p * (1.0 + k1 * r2 + k2 * r2 * r2) / (2.0 * halfSize) + 0.5;
  bool outside = uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0;
  float open = smoothstep(iris, iris - 0.015, sqrt(r2)) * step(0.0001, iris);
  gl_FragColor = vec4(outside ? vec3(0.0) : texture2D(tEye, uv).rgb * open, 1.0);
}`

/**
 * Side-by-side stereo with Cardboard lens correction: each eye is rendered to a texture, then
 * drawn into its half of the canvas through the shader above.
 */
export class LensStereoEffect {
  iris = IRIS_OPEN
  private readonly stereo = new StereoCamera()
  private readonly target = new WebGLRenderTarget(1, 1, { samples: 4 })
  private readonly material = new ShaderMaterial({
    uniforms: {
      tEye: { value: this.target.texture }, aspect: { value: 1 }, cx: { value: 0.5 },
      k1: { value: 0 }, k2: { value: 0 }, iris: { value: 0 },
    },
    vertexShader, fragmentShader, depthTest: false, depthWrite: false, blending: NoBlending,
  })
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), this.material)
  private readonly quadScene = new Scene().add(this.quad)
  private readonly quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly size = new Vector2()

  constructor(private readonly renderer: WebGLRenderer, private readonly tuning: Tuning) {
    this.stereo.aspect = 0.5
    this.stereo.eyeSep = tuning.eyeSeparation
    this.material.uniforms.k1.value = tuning.k1
    this.material.uniforms.k2.value = tuning.k2
    this.quad.frustumCulled = false
    // Keep finished, display-ready colours in a plain 8-bit target. Edges are then antialiased
    // after tone mapping, which looks right and is far cheaper on a phone than a float target.
    // three.js tone-maps into a target only when it is flagged as an XR one, hence the flag.
    this.target.texture.colorSpace = SRGBColorSpace
    this.target.texture.internalFormat = 'RGBA8'
    Object.assign(this.target, { isXRRenderTarget: true })
  }

  render(scene: Scene, camera: PerspectiveCamera): void {
    const { renderer, target, size } = this
    const uniforms = this.material.uniforms
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld()
    if (camera.parent === null && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld()
    this.stereo.update(camera)

    renderer.getDrawingBufferSize(size)
    const eyeWidth = Math.floor(size.x / 2)
    if (target.width !== eyeWidth || target.height !== size.y) target.setSize(eyeWidth, size.y)
    uniforms.aspect.value = eyeWidth / size.y
    uniforms.iris.value = this.iris

    const autoClear = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(null)
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.getSize(size) // CSS pixels, which is what viewport and scissor take
    renderer.setScissorTest(true)
    const half = size.x / 2
    for (const [i, eye] of [this.stereo.cameraL, this.stereo.cameraR].entries()) {
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
      uniforms.cx.value = 0.5 + (i === 0 ? this.tuning.lensOffset : -this.tuning.lensOffset)
      renderer.setScissor(i * half, 0, half, size.y)
      renderer.setViewport(i * half, 0, half, size.y)
      renderer.render(this.quadScene, this.quadCamera)
    }
    renderer.setViewport(0, 0, size.x, size.y)
    renderer.setScissorTest(false)
    renderer.autoClear = autoClear
  }
}
