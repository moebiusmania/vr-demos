import { InstancedMesh, type Object3D, type PerspectiveCamera, type Scene, type Vector3, type WebGLRenderer } from 'three'
import type { Input } from '../input/controls'
import type { Air } from '../sound/places'

export type Place = 'ready' | 'hub' | 'spinning-cube' | 'train' | 'labyrinth' | 'robots'

export interface World {
  renderer: WebGLRenderer
  scene: Scene
  camera: PerspectiveCamera
  /** The visitor's body: moves and turns; the head turns inside it. */
  rig: Object3D
  /** Face the visitor along this yaw, whichever way the head happens to point. */
  faceYaw(yaw: number): void
  /** Close the iris, run the change unseen, and open again. */
  blink(change: () => void): void
  /** Everything played through it ends when the place is left. */
  sound: Air
  /** False when motion access was refused: a dragging finger turns the view, but only left and right. */
  tracking: boolean
}

export interface Frame {
  dt: number
  time: number
  input: Input
  eye: Vector3
  gaze: Vector3
}

export interface Stage {
  /** What the reticle should do: null hides it. */
  reticle: { onTarget: boolean; distance: number } | null
  /** Returns a place to go to, or null to stay. */
  update(frame: Frame): Place | null
  dispose(): void
}

/** Free everything a stage put on the GPU, except parts shared with other stages. */
export function release(root: Object3D, shared: ReadonlySet<Object3D> = new Set()): void {
  root.removeFromParent()
  const visit = (o: Object3D) => {
    if (shared.has(o)) return
    const { geometry, material } = o as Object3D & { geometry?: { dispose(): void }; material?: { dispose(): void } }
    if (o instanceof InstancedMesh) o.dispose()
    geometry?.dispose()
    material?.dispose()
    o.children.forEach(visit)
  }
  visit(root)
}
