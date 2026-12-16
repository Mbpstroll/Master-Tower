// Monta as paredes em caixas (B-35): cada trecho vira pedaços cheios, e cada porta ou janela vira o buraco com a
// moldura e a folha. Tudo é caixa, pra caber num InstancedMesh só (ver Walls.tsx). Medidas em quadrados da grade.
import * as THREE from 'three'
import { wallKey } from '../table/walls'
import type { Opening, OpeningKind, Wall } from '../table/types'

const T = 0.2 // grossura da parede
const SIDE = 0.1 // sobra de parede de cada lado da peça
const DOOR_TOP = 1.35, WIN_TOP = 1.25, WIN_SILL = 0.5, LINTEL = 0.12 // a peça nunca chega no topo da parede
const F = 0.07 // largura da moldura
const WOOD = '#4a3220', LEAF = '#80552f', KNOB = '#d0a94e'

// trecho de parede: começa em a0 e acaba em a1 na direção dele; half = meia grossura
export interface Run { key: string; w: Wall; a0: number; a1: number; half: number }
// caixa: a = ao longo da parede, n = pros lados, b e t = de baixo até em cima (a partir do chão).
// door = quadrado da porta de que ela é folha (gira em volta de `hinge`)
export interface Piece { run: number; a0: number; a1: number; n0: number; n1: number; b: number; t: number; color: string; door?: string; hinge?: number }

// As pontas passam meia grossura pra fechar os cantos, menos quando a mesma linha continua em outro trecho
// (senão os dois ficariam um dentro do outro, piscando)
export function toRuns(walls: Wall[]): Run[] {
  const end = (w: Wall) => wallKey(w.d === 'x' ? { ...w, x: w.x + w.len } : { ...w, z: w.z + w.len })
  const starts = new Set(walls.map(wallKey)), ends = new Set(walls.map(end))
  return walls.map(w => {
    // nos cantos a parede 'z' fica um fio menor que a 'x': duas faces no mesmo lugar piscariam
    const half = w.d === 'x' ? T / 2 : T / 2 - 0.002, from = w.d === 'x' ? w.x : w.z
    return { key: wallKey(w), w, half, a0: from - (ends.has(wallKey(w)) ? 0 : half), a1: from + w.len + (starts.has(end(w)) ? 0 : half) }
  })
}

// moldura e folha de uma peça no quadrado que começa em `at`
export function openingPieces(run: number, kind: OpeningKind, at: number, h: number, door?: string): Piece[] {
  const s = at + SIDE, e = at + 1 - SIDE, n = T / 2 + 0.03
  const box = (a0: number, a1: number, b: number, t: number, half: number, color = WOOD): Piece => ({ run, a0, a1, n0: -half, n1: half, b, t, color })
  if (kind === 'door') {
    const top = Math.min(DOOR_TOP, h - LINTEL), hinge = s + F, leaf = { door, hinge }
    return [
      box(s, s + F, 0, top - F, n), box(e - F, e, 0, top - F, n), box(s, e, top - F, top, n),
      { ...box(hinge, e - F, 0.02, top - F, 0.035, LEAF), ...leaf },
      { ...box(e - F - 0.14, e - F - 0.07, top * 0.46, top * 0.46 + 0.07, 0.075, KNOB), ...leaf },
    ]
  }
  const top = Math.min(WIN_TOP, h - LINTEL), m = at + 0.5, c = (WIN_SILL + top) / 2
  return [
    box(s, s + F, WIN_SILL + F, top - F, n), box(e - F, e, WIN_SILL + F, top - F, n), box(s, e, top - F, top, n), box(s, e, WIN_SILL, WIN_SILL + F, n),
    box(m - 0.02, m + 0.02, WIN_SILL + F, top - F, 0.02), box(s + F, e - F, c - 0.02, c + 0.02, 0.018),
  ]
}

export function toPieces(runs: Run[], openings: readonly Opening[]): Piece[] {
  const byKey = new Map(openings.map(o => [wallKey(o), o]))
  return runs.flatMap((r, run) => {
    const { w } = r, from = w.d === 'x' ? w.x : w.z, out: Piece[] = []
    const solid = (a0: number, a1: number, b: number, t: number) => { out.push({ run, a0, a1, n0: -r.half, n1: r.half, b, t, color: w.color }) }
    let a = r.a0
    for (let at = from; byKey.size && at < from + w.len; at++) {
      const key = wallKey(w.d === 'x' ? { d: 'x', x: at, z: w.z } : { d: 'z', x: w.x, z: at }), o = byKey.get(key)
      if (!o) continue
      const s = at + SIDE, e = at + 1 - SIDE
      solid(a, s, 0, w.h)
      if (o.kind === 'window') solid(s, e, 0, WIN_SILL)
      solid(s, e, Math.min(o.kind === 'door' ? DOOR_TOP : WIN_TOP, w.h - LINTEL), w.h)
      out.push(...openingPieces(run, o.kind, at, w.h, o.kind === 'door' ? key : undefined))
      a = e
    }
    solid(a, r.a1, 0, w.h)
    return out
  })
}

const UP = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3()
// caixa na tela: cut = altura até onde a parede aparece agora (rebaixada, ela é cortada); turn = quanto a porta está aberta (0 a 1)
export function pieceMatrix(p: Piece, r: Run, cut: number, turn: number, out: THREE.Matrix4): THREE.Matrix4 {
  const b = Math.min(p.b, cut), t = Math.min(p.t, cut), z = r.w.d === 'z'
  if (t - b < 0.001) return out.makeScale(0, 0, 0)
  let a = (p.a0 + p.a1) / 2, n = (p.n0 + p.n1) / 2
  const ang = p.door ? turn * Math.PI / 2 : 0
  if (p.hinge !== undefined && ang) { const l = a - p.hinge; a = p.hinge + l * Math.cos(ang); n = l * Math.sin(ang) }
  // 'x': ao longo = x, pros lados = z. 'z': ao longo = z, pros lados = x
  pos.set(z ? r.w.x + n : a, r.w.y + (b + t) / 2, z ? a : r.w.z + n)
  size.set(p.a1 - p.a0, t - b, p.n1 - p.n0)
  q.setFromAxisAngle(UP, z ? ang - Math.PI / 2 : -ang)
  return out.compose(pos, q, size)
}

// a porta aberta fica atravessada: caixa da folha, pro clique pegar nela também
export function openLeafBox(o: Opening, w: Wall, cut: number, out: THREE.Box3): THREE.Box3 {
  const at = (o.d === 'x' ? o.x : o.z) + SIDE + F, len = 1 - 2 * (SIDE + F), g = 0.06
  const top = w.y + Math.min(cut, DOOR_TOP, w.h - LINTEL)
  if (o.d === 'x') { out.min.set(at - g, w.y, o.z); out.max.set(at + g, top, o.z + len) }
  else { out.min.set(o.x, w.y, at - g); out.max.set(o.x + len, top, at + g) }
  return out
}
