import AFRAME from 'aframe'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { generateMaze, startYaw, wallSegments, type Wall } from '../../src/maze/generate'
import { solveMaze } from '../../src/maze/solve'
import { mulberry32 } from '../../src/maze/rng'
import type { Vec2 } from '../../src/maze/collision'

const randomSeed = () => Math.floor(Math.random() * 2 ** 31)

/** Builds the labyrinth: one merged wall mesh, a floor and a goal marker. */
AFRAME.registerComponent('maze-world', {
  schema: {
    seed: { type: 'int', default: -1 }, // -1 = random
    size: { type: 'int', default: 10 },
    cellSize: { type: 'number', default: 2 },
    wallHeight: { type: 'number', default: 2.5 },
    thickness: { type: 'number', default: 0.2 },
  },

  walls: [] as Wall[],
  start: { x: 1, z: 1 } as Vec2,
  startYaw: Math.PI,
  goal: { x: 1, z: 1 } as Vec2,
  /** Cell centres from start to goal, for the autowalk. */
  path: [] as Vec2[],
  seed: 0,
  goalMarker: null as THREE.Object3D | null,

  init() {
    const urlSeed = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10)
    this.seed = Number.isFinite(urlSeed) ? urlSeed : this.data.seed >= 0 ? this.data.seed : randomSeed()
    this.build()
  },

  /** New maze; seeded runs stay reproducible by stepping the seed. */
  regenerate() {
    this.seed += 1
    this.build()
  },

  build() {
    const { size, cellSize, wallHeight, thickness } = this.data
    const maze = generateMaze(size, size, mulberry32(this.seed))
    this.walls = wallSegments(maze, cellSize)
    this.path = solveMaze(maze, cellSize)
    const extent = size * cellSize
    const centre = (i: number) => i * cellSize + cellSize / 2
    this.start = { x: centre(0), z: centre(0) }
    this.startYaw = startYaw(maze)
    this.goal = { x: centre(size - 1), z: centre(size - 1) }

    const boxes = this.walls.map(w => {
      const vertical = w.x1 === w.x2
      const box = vertical
        ? new THREE.BoxGeometry(thickness, wallHeight, cellSize + thickness)
        : new THREE.BoxGeometry(cellSize + thickness, wallHeight, thickness)
      box.translate((w.x1 + w.x2) / 2, wallHeight / 2, (w.z1 + w.z2) / 2)
      return box
    })
    const wallGeometry = mergeGeometries(boxes)
    boxes.forEach(b => b.dispose())

    const group = new THREE.Group()
    group.add(new THREE.Mesh(wallGeometry, new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.9 })))

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(extent, extent),
      new THREE.MeshStandardMaterial({ color: '#4a4658', roughness: 1 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.set(extent / 2, 0, extent / 2)
    group.add(floor)

    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.35),
      new THREE.MeshStandardMaterial({ color: '#ffcf4a', emissive: '#ffb000', emissiveIntensity: 1.5 }),
    )
    marker.position.set(this.goal.x, 1.4, this.goal.z)
    group.add(marker)
    // Golden glow spilling onto the walls around the goal: visible from neighbouring corridors.
    const glow = new THREE.PointLight('#ffb000', 8, 7, 1.5)
    glow.position.set(this.goal.x, 1.2, this.goal.z)
    group.add(glow)
    this.goalMarker = marker

    this.disposeMesh()
    this.el.setObject3D('mesh', group)
    this.el.emit('maze-ready', { seed: this.seed })
  },

  disposeMesh() {
    const old = this.el.getObject3D('mesh')
    if (!old) return
    old.traverse(o => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() }
    })
    this.el.removeObject3D('mesh')
  },

  tick(_time: number, delta: number) {
    if (this.goalMarker) this.goalMarker.rotation.y += delta * 0.0015
  },

  remove() {
    this.disposeMesh()
  },
})
