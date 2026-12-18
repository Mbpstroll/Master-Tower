// Medidas da camada dos dados 3D (B-17), separadas do componente pra servir também ao useDice3d.
import type { Simulation } from './simulate'

export const HOLD_MS = 3000 // parados mostrando o resultado antes de sumir (Miguel, 07/12)

export const CAM: [number, number, number] = [0, 14, 5]
export const FOV = 40

// bandeja invisível no meio da tela, do tamanho que a câmera vê no chão. Pequena pra poucos dados
// (ficam no centro, longe do chat e dos painéis) e cresce com a quantidade, até uns 60% da tela
export function trayFor(aspect: number, count: number): { halfW: number; halfD: number } {
  const dist = Math.hypot(...CAM)
  const visH = 2 * dist * Math.tan(((FOV / 2) * Math.PI) / 180)
  const k = Math.min(1, Math.max(0, (count - 2) / 10))
  return { halfW: Math.min(visH * Math.max(aspect, 0.6) * (0.17 + 0.12 * k), 8), halfD: visH * (0.17 + 0.12 * k) }
}

export interface DiceBatch {
  id: string // id da rolagem
  color: string // cor de quem rolou
  sim: Simulation
}

