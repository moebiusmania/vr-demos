import type { Vec2, Wall } from './generate'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))

function touches(p: Vec2, wall: Wall, radius: number, half: number): boolean {
  const dx = p.x - clamp(p.x, Math.min(wall.x1, wall.x2) - half, Math.max(wall.x1, wall.x2) + half)
  const dz = p.z - clamp(p.z, Math.min(wall.z1, wall.z2) - half, Math.max(wall.z1, wall.z2) + half)
  return dx * dx + dz * dz < radius * radius
}

/**
 * Move a circle, testing each axis on its own so it slides along walls instead of sticking.
 * Callers keep steps shorter than radius + thickness, which rules out jumping through a wall.
 */
export function moveWithCollision(from: Vec2, delta: Vec2, walls: Wall[], radius: number, thickness: number): Vec2 {
  const blocked = (p: Vec2) => walls.some(w => touches(p, w, radius, thickness / 2))
  let { x, z } = from
  if (delta.x && !blocked({ x: x + delta.x, z })) x += delta.x
  if (delta.z && !blocked({ x, z: z + delta.z })) z += delta.z
  return { x, z }
}
