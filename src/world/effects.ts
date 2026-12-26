import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, MeshBasicMaterial,
  PlaneGeometry, Points, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, type ColorRepresentation, type Texture,
} from 'three'

function radial(stops: [number, string][]): Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const g = canvas.getContext('2d')!
  const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [at, color] of stops) fill.addColorStop(at, color)
  g.fillStyle = fill
  g.fillRect(0, 0, 128, 128)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

let glowMap: Texture | null = null
let shadowMap: Texture | null = null

/** Soft halo that always faces the viewer. */
export function glow(color: ColorRepresentation, size: number, opacity: number): Sprite {
  glowMap ??= radial([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.45)'], [0.6, 'rgba(255,255,255,0.1)'], [1, 'rgba(255,255,255,0)']])
  const sprite = new Sprite(new SpriteMaterial({ map: glowMap, color, opacity, blending: AdditiveBlending, depthWrite: false, fog: false }))
  sprite.scale.setScalar(size)
  return sprite
}

let snoreMap: Texture | null = null

/** A drawn "z", for those who sleep. */
export function snore(size: number): Sprite {
  if (!snoreMap) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const g = canvas.getContext('2d')!
    g.lineJoin = g.lineCap = 'round'
    for (const [width, color] of [[44, '#33243d'], [24, '#fff3dc']] as const) {
      g.lineWidth = width
      g.strokeStyle = color
      g.beginPath()
      for (const [x, y] of [[36, 36], [92, 36], [36, 92], [92, 92]]) g.lineTo(x, y)
      g.stroke()
    }
    snoreMap = new CanvasTexture(canvas)
    snoreMap.colorSpace = SRGBColorSpace
  }
  const sprite = new Sprite(new SpriteMaterial({ map: snoreMap, transparent: true, depthWrite: false, toneMapped: false, fog: false }))
  sprite.scale.setScalar(size)
  return sprite
}

/** Contact shadow for a live object standing on a rendered floor. */
export function contactShadow(radius: number, opacity: number): Mesh {
  shadowMap ??= radial([[0, 'rgba(30,8,40,1)'], [0.55, 'rgba(30,8,40,0.75)'], [1, 'rgba(30,8,40,0)']])
  const mesh = new Mesh(new PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: shadowMap, transparent: true, opacity, depthWrite: false, toneMapped: false, fog: false }))
  mesh.position.y = 0.012
  return mesh
}

/** Tells a point shader how tall the picture is, so points keep their size in metres on any screen. */
function sizeInMetres(points: Points, material: ShaderMaterial): void {
  material.uniforms.height = { value: 1 }
  points.onBeforeRender = renderer => {
    material.uniforms.height.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height
  }
}

export interface Motes {
  points: Points
  /** around: keep the dust about this point, for a visitor who travels. */
  update(time: number, around?: Vector3): void
  dispose(): void
}

/** Dust drifting in the light. Close specks are what makes the depth of a place readable. */
export function motes(count: number, size: Vector3, color: ColorRepresentation, scale = 1): Motes {
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * size.x
    positions[i * 3 + 1] = Math.random() * size.y
    positions[i * 3 + 2] = (Math.random() - 0.5) * size.z
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, color: { value: new Color(color) }, scale: { value: scale }, around: { value: new Vector3() }, box: { value: new Vector3() } },
    vertexShader: /* glsl */ `
      uniform vec3 around;
      uniform vec3 box;
      uniform float time;
      uniform float scale;
      uniform float height;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float seed = fract(sin(dot(position, vec3(12.9, 78.2, 37.7))) * 43758.5);
        p += vec3(sin(time * 0.21 + seed * 40.0), sin(time * 0.17 + seed * 90.0), cos(time * 0.19 + seed * 60.0)) * 0.35;
        if (box.x > 0.0) p = around + mod(p - around, box) - box * 0.5; // the same specks, over and over
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = height * clamp(scale * (0.5 + seed) * 0.0205 / -view.z, 0.002, 0.033);
        vAlpha = (0.35 + 0.65 * abs(sin(time * 0.5 + seed * 20.0))) * smoothstep(0.35, 1.0, -view.z) * smoothstep(16.0, 7.0, -view.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(color, vAlpha * smoothstep(1.0, 0.1, d));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 20
  sizeInMetres(points, material)
  return {
    points,
    update(time, around) {
      material.uniforms.time.value = time
      if (!around) return
      material.uniforms.around.value.copy(around)
      material.uniforms.box.value.copy(size)
    },
    dispose: () => { geometry.dispose(); material.dispose() },
  }
}

export interface Burst { points: Points; fire(time: number): void; update(time: number): void; dispose(): void }

/** A pop of tumbling paper stars. */
export function burst(count: number, reach: number): Burst {
  const colors = ['#ffc42e', '#ff5b4a', '#7ff0c4', '#8fb4ff', '#ff8fd0'].map(c => new Color(c))
  const throws = new Float32Array(count * 3), tints = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const way = new Vector3().randomDirection().multiplyScalar(reach * (0.45 + 0.55 * Math.random()))
    way.y = Math.abs(way.y) * 0.9
    way.toArray(throws, i * 3)
    colors[i % colors.length].toArray(tints, i * 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(throws, 3))
  geometry.setAttribute('tint', new BufferAttribute(tints, 3))
  const material = new ShaderMaterial({
    uniforms: { age: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float age;
      uniform float height;
      attribute vec3 tint;
      varying vec3 vTint;
      varying float vSpin;
      void main() {
        vTint = tint;
        vSpin = age * 7.0 * sign(position.x) + position.z * 9.0;
        vec3 p = position * (1.0 - exp(-4.5 * age)) - vec3(0.0, 0.9 * age * age, 0.0);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = height * 0.055 * smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.7, 1.3, age)) / max(0.45, -view.z);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vTint;
      varying float vSpin;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float point = 0.5 + 0.5 * cos(5.0 * (atan(q.x, q.y) + vSpin));
        if (length(q) > mix(0.45, 0.95, point * point)) discard;
        gl_FragColor = vec4(vTint, 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = points.visible = false
  sizeInMetres(points, material)
  let start = 0
  return {
    points,
    fire: time => { start = time; points.visible = true },
    update(time) {
      material.uniforms.age.value = time - start
      if (time - start > 1.4) points.visible = false
    },
    dispose: () => { geometry.dispose(); material.dispose() },
  }
}

/** Frame-rate independent approach of a value toward its target. */
export const ease = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt)
