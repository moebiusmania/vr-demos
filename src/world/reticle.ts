import { Mesh, MeshBasicMaterial, RingGeometry, CircleGeometry, Group, type Vector3 } from 'three'
import { ease } from './effects'

/** Where you are looking: a dot that opens into a ring over something you can pick. */
export class Reticle {
  readonly root = new Group()
  private readonly dot: Mesh
  private readonly ring: Mesh
  private open = 0
  private distance = 3
  private shown = 0

  constructor() {
    const layer = (radius: number, color: string, order: number) => {
      const mesh = new Mesh(new CircleGeometry(radius, 24), new MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false }))
      mesh.renderOrder = order
      return mesh
    }
    this.dot = layer(0.007, '#fff6e0', 102)
    this.dot.add(layer(0.0095, '#2a1436', 101))
    this.ring = new Mesh(new RingGeometry(0.017, 0.0225, 40), new MeshBasicMaterial({ color: '#ffc42e', depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false }))
    this.ring.renderOrder = 102
    this.root.add(this.dot, this.ring)
  }

  /** distance: how far the target is, so both eyes converge on it instead of seeing double. */
  update(dt: number, eye: Vector3, gaze: Vector3, visible: boolean, onTarget: boolean, distance: number): void {
    this.shown = ease(this.shown, visible ? 1 : 0, 12, dt)
    this.open = ease(this.open, onTarget ? 1 : 0, 14, dt)
    this.distance = ease(this.distance, distance, 8, dt)
    this.root.visible = this.shown > 0.02
    this.root.position.copy(eye).addScaledVector(gaze, this.distance)
    this.root.lookAt(eye)
    this.root.scale.setScalar(this.distance * this.shown)
    this.ring.scale.setScalar(0.4 + 0.6 * this.open)
    ;(this.ring.material as MeshBasicMaterial).opacity = this.open
  }
}
