import {
  HalfFloatType,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  StereoCamera,
  Vector2,
  WebGLRenderTarget,
} from 'three'
import type { Object3D, PerspectiveCamera, WebGLRenderer } from 'three'

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

// Barrel pre-distortion: each output pixel at radius r (1 = half the eye viewport height)
// samples the undistorted eye image at r * (1 + k1 r² + k2 r⁴), cancelling the lens's pincushion.
const fragmentShader = /* glsl */ `
uniform sampler2D tEye;
uniform float aspect;
uniform float cx;
uniform float k1;
uniform float k2;
varying vec2 vUv;
void main() {
  vec2 half_ = vec2(aspect, 1.0);
  vec2 p = (vUv - vec2(cx, 0.5)) * 2.0 * half_;
  float r2 = dot(p, p);
  vec2 uv = p * (1.0 + k1 * r2 + k2 * r2 * r2) / (2.0 * half_) + vec2(cx, 0.5);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  gl_FragColor = texture2D(tEye, uv);
  #include <colorspace_fragment>
}`

/**
 * Side-by-side stereo with Cardboard lens correction. Same shape as three's StereoEffect,
 * but each eye is rendered to a texture and drawn into its half of the canvas through a
 * barrel-distortion shader.
 */
export class LensStereoEffect {
  private readonly stereo = new StereoCamera()
  private readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType })
  private readonly material = new ShaderMaterial({
    uniforms: { tEye: { value: this.target.texture }, aspect: { value: 1 }, cx: { value: 0.5 }, k1: { value: 0 }, k2: { value: 0 } },
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  })
  private readonly quadScene = new Scene().add(new Mesh(new PlaneGeometry(2, 2), this.material))
  private readonly quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly size = new Vector2()
  private lensOffset = 0

  constructor(private readonly renderer: WebGLRenderer) {
    this.stereo.aspect = 0.5
    this.quadScene.children[0].frustumCulled = false
  }

  setEyeSeparation(eyeSep: number) {
    this.stereo.eyeSep = eyeSep
  }

  /** Shift each eye's image toward the screen centre by this fraction of an eye's width. */
  setLensOffset(offset: number) {
    this.lensOffset = offset
  }

  setDistortion(k1: number, k2: number) {
    this.material.uniforms.k1.value = k1
    this.material.uniforms.k2.value = k2
  }

  render(scene: Object3D, camera: PerspectiveCamera) {
    const { renderer, target, material, size } = this
    if (scene.matrixWorldAutoUpdate === true) scene.updateMatrixWorld()
    if (camera.parent === null && camera.matrixWorldAutoUpdate === true) camera.updateMatrixWorld()
    this.stereo.update(camera)

    renderer.getDrawingBufferSize(size)
    const eyeW = Math.floor(size.x / 2)
    if (target.width !== eyeW || target.height !== size.y) target.setSize(eyeW, size.y)
    material.uniforms.aspect.value = eyeW / size.y

    const autoClear = renderer.autoClear
    renderer.autoClear = false
    const eyes = [this.stereo.cameraL, this.stereo.cameraR]

    renderer.setRenderTarget(null)
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.getSize(size) // CSS pixels, for viewport/scissor
    renderer.setScissorTest(true)
    eyes.forEach((eye, i) => {
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene as Scene, eye)
      renderer.setRenderTarget(null)
      material.uniforms.cx.value = 0.5 + (i === 0 ? this.lensOffset : -this.lensOffset)
      renderer.setScissor(i * size.x / 2, 0, size.x / 2, size.y)
      renderer.setViewport(i * size.x / 2, 0, size.x / 2, size.y)
      renderer.render(this.quadScene, this.quadCamera)
    })

    renderer.setViewport(0, 0, size.x, size.y)
    renderer.setScissorTest(false)
    renderer.autoClear = autoClear
  }
}
