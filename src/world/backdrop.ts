import { BackSide, Color, DoubleSide, Mesh, ShaderMaterial, SphereGeometry, Vector3, Vector4, type Texture } from 'three'
import views from './views.json'

/** Where the panoramas were rendered from: the visitor's eyes, at toy height. */
export const EYE = new Vector3(0, 1.6, 0)

type Crop = readonly number[] // degrees: left, right, bottom, top

const vertexShader = /* glsl */ `
uniform vec3 eye;
varying vec3 vRay;
void main() {
  vRay = position - eye;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const fragmentShader = /* glsl */ `
uniform sampler2D map;
uniform vec4 window_; // u offset, v offset, 1 / u size, 1 / v size
uniform vec3 gain;
varying vec3 vRay;
void main() {
  vec3 d = normalize(vRay);
  vec2 uv = vec2(0.5 + atan(d.x, -d.z) * 0.15915494, 0.5 - asin(clamp(d.y, -1.0, 1.0)) * 0.31830989);
  gl_FragColor = vec4(texture2D(map, (uv - window_.xy) * window_.zw).rgb * gain, 1.0);
}`

/**
 * Paints a path-traced panorama onto geometry, projected from the point it was rendered from.
 * Seen from there it is the original film-quality frame, but each eye gets the true depth of
 * the shape underneath, for the price of one texture lookup.
 */
export function projected(map: Texture, crop: Crop = [-180, 180, -90, 90]): ShaderMaterial {
  const [left, right, bottom, top] = crop
  return new ShaderMaterial({
    uniforms: {
      map: { value: map },
      eye: { value: EYE.clone() },
      gain: { value: new Color(1, 1, 1) },
      window_: { value: new Vector4(0.5 + left / 360, 0.5 - top / 180, 360 / (right - left), 180 / (top - bottom)) },
    },
    vertexShader, fragmentShader, side: DoubleSide, toneMapped: false,
  })
}

/** A picture baked onto a model for good: shown as it is, wherever it is seen from. */
export function painted(map: Texture): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { map: { value: map } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      varying vec2 vUv;
      void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0); }`,
    toneMapped: false,
  })
}

/** The far room, for everything without geometry of its own. */
export function surroundings(map: Texture, radius: number, crop?: Crop): Mesh<SphereGeometry, ShaderMaterial> {
  const geometry = new SphereGeometry(radius, 48, 32)
  geometry.translate(EYE.x, EYE.y, EYE.z)
  const material = projected(map, crop)
  material.side = BackSide
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = 10 // after the solid things in front of it
  return mesh
}

export const VIEWS = views
