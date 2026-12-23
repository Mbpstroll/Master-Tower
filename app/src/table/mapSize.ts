// Tamanho do mapa em quadrados (B-63). A imagem manda na proporção: o mestre escolhe a largura e a altura sai dela.
// Sempre quadrados inteiros, pra borda da imagem cair numa linha da grade (estica no máximo meio quadrado).
import type { MapState } from './types'

export const MAP_CELLS = 24 // lado do mapa de exemplo e do .glb, e o lado maior de uma imagem nova
export const MIN_MAP_CELLS = 8, MAX_MAP_CELLS = 100 // do lado maior
export const SHARP_PX = 50 // menos pixels que isso por quadrado: a imagem começa a ficar borrada de perto

export interface ImagePx { w: number; h: number }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

// menor e maior largura que essa imagem aceita (numa imagem em pé, quem tem o limite é a altura)
export function colsRange({ w, h }: ImagePx): [number, number] {
  const k = Math.min(1, w / h)
  return [Math.max(1, Math.ceil(MIN_MAP_CELLS * k)), Math.max(1, Math.floor(MAX_MAP_CELLS * k))]
}
export function clampCols(px: ImagePx, cols: number): number {
  return clamp(Math.round(cols) || 0, ...colsRange(px))
}
export const defaultCols = (px: ImagePx) => clampCols(px, MAP_CELLS * Math.min(1, px.w / px.h))

export function mapCells(map: MapState): { cols: number; rows: number } {
  // imagem de mesa salva antes do B-63 não tem o tamanho: fica como era
  if (map.kind !== 'image' || !map.px) return { cols: MAP_CELLS, rows: MAP_CELLS }
  const cols = clampCols(map.px, map.cols ?? defaultCols(map.px))
  return { cols, rows: clamp(Math.round(cols * map.px.h / map.px.w), 1, MAX_MAP_CELLS) }
}

// centro do mapa: com número ímpar de quadrados ele anda meio, senão a borda cai no meio de um quadrado
export const mapCenter = ({ cols, rows }: { cols: number; rows: number }) => ({ x: (cols % 2) / 2, z: (rows % 2) / 2 })

// quantas vezes o mapa é maior que o de 24: câmera, neblina, luz e sombra crescem junto (nunca encolhem)
export const viewScale = (map: MapState) => {
  const { cols, rows } = mapCells(map)
  return Math.max(1, Math.max(cols, rows) / MAP_CELLS)
}
