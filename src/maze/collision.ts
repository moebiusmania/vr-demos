import type { Wall } from './generate'

export interface Vec2 { x: number; z: number }

function overlapsWall(p: Vec2, w: Wall, radius: number, half: number): boolean {
  const minX = Math.min(w.x1, w.x2) - half, maxX = Math.max(w.x1, w.x2) + half
  const minZ = Math.min(w.z1, w.z2) - half, maxZ = Math.max(w.z1, w.z2) + half
  const dx = p.x - Math.max(minX, Math.min(p.x, maxX))
  const dz = p.z - Math.max(minZ, Math.min(p.z, maxZ))
  return dx * dx + dz * dz < radius * radius
}

const blocked = (p: Vec2, walls: Wall[], radius: number, half: number) =>
  walls.some(w => overlapsWall(p, w, radius, half))

/**
 * Move a circle by delta, testing each axis separately so the player slides along walls.
 * Steps must stay below radius + thickness (callers clamp dt) to rule out tunnelling.
 */
export function moveWithCollision(pos: Vec2, delta: Vec2, walls: Wall[], radius: number, thickness: number): Vec2 {
  const half = thickness / 2
  let { x, z } = pos
  if (delta.x && !blocked({ x: x + delta.x, z }, walls, radius, half)) x += delta.x
  if (delta.z && !blocked({ x, z: z + delta.z }, walls, radius, half)) z += delta.z
  return { x, z }
}
