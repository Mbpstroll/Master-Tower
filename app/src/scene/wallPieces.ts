// Monta as paredes em caixas (B-35): cada trecho vira pedaços cheios, e cada porta ou janela vira o buraco com a
// moldura e a folha. Tudo é caixa, pra caber num InstancedMesh só (ver Walls.tsx). Medidas em quadrados da grade.
import * as THREE from 'three'
import { spanCells, wallKey } from '../table/walls'
import { openingCells } from '../table/openings'
import type { Opening, Wall } from '../table/types'

const T = 0.2 // grossura da parede
const SIDE = 0.1 // sobra de parede de cada lado da peça
const DOOR_TOP = 1.35, WIN_TOP = 1.25, WIN_SILL = 0.5, LINTEL = 0.12 // a peça nunca chega no topo da parede
const F = 0.07 // largura da moldura
const WOOD = '#4a3220', IRON = '#2f343a', KNOB = '#d0a94e', STEEL = '#b9c0c6' // IRON e STEEL: porta de metal e argola do cadeado

// trecho de parede: começa em a0 e acaba em a1 na direção dele; half = meia grossura
export interface Run { key: string; w: Wall; a0: number; a1: number; half: number }
// caixa: a = ao longo da parede, n = pros lados, b e t = de baixo até em cima (a partir do chão).
// door = porta de que ela é folha (gira em volta de `hinge`; side -1 = folha da direita da dupla, que gira ao contrário)
export interface Piece { run: number; a0: number; a1: number; n0: number; n1: number; b: number; t: number; color: string; door?: string; hinge?: number; side?: number }

// A ponta para na linha da grade. Só passa meia grossura onde faz quina com uma parede que também acaba ali, pra fechar o canto
export function toRuns(walls: Wall[]): Run[] {
  const end = (w: Wall) => wallKey(w.d === 'x' ? { ...w, x: w.x + w.len } : { ...w, z: w.z + w.len })
  const starts = new Set(walls.map(wallKey)), ends = new Set(walls.map(end))
  const cells = new Set(walls.flatMap(w => spanCells(w).map(wallKey)))
  const corner = (d: 'x' | 'z', x: number, z: number) => (d === 'x'
    ? cells.has(wallKey({ d: 'z', x, z })) !== cells.has(wallKey({ d: 'z', x, z: z - 1 }))
    : cells.has(wallKey({ d: 'x', x, z })) !== cells.has(wallKey({ d: 'x', x: x - 1, z })))
  return walls.map(w => {
    // nos cantos a parede 'z' fica um fio menor que a 'x': duas faces no mesmo lugar piscariam
    const half = w.d === 'x' ? T / 2 : T / 2 - 0.002, from = w.d === 'x' ? w.x : w.z
    // com pé, passa um fio da linha: a ponta ficaria no mesmo lugar da lateral do bloco de chão, piscando
    const gap = w.foot ? 0.004 : 0, last = w.d === 'x' ? { x: w.x + w.len, z: w.z } : { x: w.x, z: w.z + w.len }
    const before = !ends.has(wallKey(w)) && corner(w.d, w.x, w.z) ? half : gap, after = !starts.has(end(w)) && corner(w.d, last.x, last.z) ? half : gap
    return { key: wallKey(w), w, half, a0: from - before, a1: from + w.len + after }
  })
}

const along = (o: { d: 'x' | 'z'; x: number; z: number }) => (o.d === 'x' ? o.x : o.z)
// folhas de uma porta: dobradiça e até onde ela vai (na dupla, as duas abrem do meio pros lados)
function leaves(o: Opening): { hinge: number; a0: number; a1: number; side: number }[] {
  const s = along(o) + SIDE + F, e = along(o) + (o.wide ? 2 : 1) - SIDE - F, m = (s + e) / 2
  return o.wide ? [{ hinge: s, a0: s, a1: m - 0.005, side: 1 }, { hinge: e, a0: m + 0.005, a1: e, side: -1 }] : [{ hinge: s, a0: s, a1: e, side: 1 }]
}
const doorTop = (h: number) => Math.min(DOOR_TOP, h - LINTEL)
const dark = (c: string) => `#${new THREE.Color(c).multiplyScalar(0.45).getHexString()}`

// moldura e folha de uma porta ou janela, numa parede de altura h
export function openingPieces(run: number, o: Opening, h: number): Piece[] {
  const at = along(o), s = at + SIDE, e = at + (o.wide ? 2 : 1) - SIDE, n = T / 2 + 0.03
  const frame = o.metal ? IRON : WOOD
  const box = (a0: number, a1: number, b: number, t: number, half: number, color = frame): Piece => ({ run, a0, a1, n0: -half, n1: half, b, t, color })
  if (o.kind === 'window') {
    const top = Math.min(WIN_TOP, h - LINTEL), m = at + 0.5, c = (WIN_SILL + top) / 2
    return [
      box(s, s + F, WIN_SILL + F, top - F, n), box(e - F, e, WIN_SILL + F, top - F, n), box(s, e, top - F, top, n), box(s, e, WIN_SILL, WIN_SILL + F, n),
      box(m - 0.02, m + 0.02, WIN_SILL + F, top - F, 0.02), box(s + F, e - F, c - 0.02, c + 0.02, 0.018),
    ]
  }
  const top = doorTop(h), door = wallKey(o), out = [box(s, s + F, 0, top - F, n), box(e - F, e, 0, top - F, n), box(s, e, top - F, top, n)]
  leaves(o).forEach((l, i) => {
    const add = (p: Piece) => { out.push({ ...p, door, hinge: l.hinge, side: l.side }) }
    const free = l.side > 0 ? l.a1 : l.a0 // ponta que abre
    const near = (from: number, to: number) => (l.side > 0 ? [free - to, free - from] : [free + from, free + to]) as [number, number]
    add(box(l.a0, l.a1, 0.02, top - F, 0.035, o.color))
    if (o.metal) {
      const band = dark(o.color)
      for (const y of [top * 0.16, top * 0.78]) {
        add(box(l.a0 + 0.01, l.a1 - 0.01, y, y + 0.1, 0.05, band))
        for (const k of [0.12, 0.5, 0.88]) { const a = l.a0 + (l.a1 - l.a0) * k; add(box(a - 0.02, a + 0.02, y + 0.03, y + 0.07, 0.065, STEEL)) }
      }
      add(box(...near(0.08, 0.13), top * 0.42, top * 0.62, 0.075, STEEL))
    } else add(box(...near(0.07, 0.14), top * 0.46, top * 0.46 + 0.07, 0.075, KNOB))
    if (o.locked && !i) {
      // cadeado: embaixo da maçaneta; na dupla, no meio, segurando as duas folhas
      const a = o.wide ? l.a1 : l.a1 - 0.14, b = top * 0.4 - 0.2
      add(box(a - 0.09, a + 0.09, b, b + 0.15, 0.1, KNOB))
      add(box(a - 0.06, a - 0.03, b + 0.15, b + 0.23, 0.085, STEEL)); add(box(a + 0.03, a + 0.06, b + 0.15, b + 0.23, 0.085, STEEL))
      add(box(a - 0.06, a + 0.06, b + 0.23, b + 0.26, 0.085, STEEL))
      add(box(a - 0.015, a + 0.015, b + 0.04, b + 0.09, 0.104, IRON))
    }
  })
  return out
}

export function toPieces(runs: Run[], openings: readonly Opening[]): Piece[] {
  // quadrado -> peça e qual metade dela é (a dupla pode pegar dois trechos, se as cores da parede forem diferentes)
  const byCell = new Map(openings.flatMap(o => openingCells(o).map((c, part) => [wallKey(c), { o, part }] as const)))
  return runs.flatMap((r, run) => {
    const { w } = r, from = along(w), foot = -(w.foot ?? 0), out: Piece[] = []
    const solid = (a0: number, a1: number, b: number, t: number) => { if (a1 - a0 > 0.001) out.push({ run, a0, a1, n0: -r.half, n1: r.half, b, t, color: w.color }) }
    let a = r.a0
    for (let at = from; byCell.size && at < from + w.len; at++) {
      const hit = byCell.get(wallKey(w.d === 'x' ? { d: 'x', x: at, z: w.z } : { d: 'z', x: w.x, z: at }))
      if (!hit) continue
      const { o, part } = hit, s = at + (part ? 0 : SIDE), e = at + 1 - (o.wide && !part ? 0 : SIDE)
      solid(a, s, foot, w.h)
      if (o.kind === 'window') solid(s, e, foot, WIN_SILL)
      else if (foot) solid(s, e, foot, 0)
      solid(s, e, o.kind === 'door' ? doorTop(w.h) : Math.min(WIN_TOP, w.h - LINTEL), w.h)
      if (!part) out.push(...openingPieces(run, o, w.h))
      a = e
    }
    solid(a, r.a1, foot, w.h)
    return out
  })
}

const UP = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3()
// caixa na tela: cut = altura até onde a parede aparece agora (rebaixada, ela é cortada); turn = quanto a porta está aberta (0 a 1; a trancada passa um pouco pros dois lados quando treme)
export function pieceMatrix(p: Piece, r: Run, cut: number, turn: number, out: THREE.Matrix4): THREE.Matrix4 {
  const b = Math.min(p.b, cut), t = Math.min(p.t, cut), z = r.w.d === 'z'
  if (t - b < 0.001) return out.makeScale(0, 0, 0)
  let a = (p.a0 + p.a1) / 2, n = (p.n0 + p.n1) / 2
  const ang = p.door ? turn * Math.PI / 2 * (p.side ?? 1) : 0
  if (p.hinge !== undefined && ang) { const l = a - p.hinge; a = p.hinge + l * Math.cos(ang); n = l * Math.sin(ang) }
  // 'x': ao longo = x, pros lados = z. 'z': ao longo = z, pros lados = x
  pos.set(z ? r.w.x + n : a, r.w.y + (b + t) / 2, z ? a : r.w.z + n)
  size.set(p.a1 - p.a0, t - b, p.n1 - p.n0)
  q.setFromAxisAngle(UP, z ? ang - Math.PI / 2 : -ang)
  return out.compose(pos, q, size)
}

// a porta aberta fica atravessada: caixas das folhas, pro clique pegar nelas também
export function openLeafBoxes(o: Opening, w: Wall, cut: number): THREE.Box3[] {
  const top = w.y + Math.min(cut, doorTop(w.h)), g = 0.06
  return leaves(o).map(l => {
    const len = l.a1 - l.a0, at = l.hinge
    return o.d === 'x' ? new THREE.Box3(new THREE.Vector3(at - g, w.y, o.z), new THREE.Vector3(at + g, top, o.z + len))
      : new THREE.Box3(new THREE.Vector3(o.x, w.y, at - g), new THREE.Vector3(o.x + len, top, at + g))
  })
}
