// Grade da mesa: cada token ocupa um quadrado de 1 unidade e dois tokens nunca ficam no mesmo lugar.
// Usado ao criar token (lugar livre mais perto do centro) e ao mover (lugar livre mais perto de onde soltou).
// O mestre aplica a mesma regra em applyAction, então nem dois pedidos ao mesmo tempo empilham tokens.
import type { Token } from './types'

const MIN_GAP = 0.9 // menos que isso entre dois tokens = em cima um do outro
const MAX_RING = 40 // até quantos quadrados de distância procurar

export const cellCenter = (v: number) => Math.floor(v) + 0.5

type Spot = { x: number; z: number }
type Occupant = Pick<Token, 'id' | 'x' | 'z'>

export function isFree(tokens: readonly Occupant[], x: number, z: number, exceptId?: string): boolean {
  return !tokens.some(t => t.id !== exceptId && Math.abs(t.x - x) < MIN_GAP && Math.abs(t.z - z) < MIN_GAP)
}

// o lugar pedido, se estiver livre; senão, o centro de quadrado livre mais perto dele
export function nearestFree(tokens: readonly Occupant[], x: number, z: number, exceptId?: string): Spot {
  if (isFree(tokens, x, z, exceptId)) return { x, z }
  const cx = cellCenter(x), cz = cellCenter(z)
  for (let r = 0; r <= MAX_RING; r++) {
    const ring: Spot[] = []
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
        ring.push({ x: cx + dx, z: cz + dz })
      }
    }
    ring.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
    const free = ring.find(p => isFree(tokens, p.x, p.z, exceptId))
    if (free) return free
  }
  return { x, z }
}
