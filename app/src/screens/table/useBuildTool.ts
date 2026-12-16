// Ferramenta Construir (B-35), só do mestre: arrasta em cima das linhas da grade pra pôr parede, ou por cima
// das paredes pra apagar; clica numa parede pra pôr porta ou janela, e arrasta a peça pra mudar de lugar. Enquanto arrasta é tudo daqui; pra mesa vai uma ação só, ao soltar.
import { useCallback, useMemo, useRef, useState } from 'react'
import { addWalls, clampWallH, dragToSpan, joinWalls, MAX_WALL_CELLS, MAX_WALL_COORD, spanCells, WALL_COLORS, WALL_MAX_H, wallKey } from '../../table/walls'
import { cantPlace, MAX_OPENINGS, MIN_OPENING_H, openingAt, wallAt, type NoFit } from '../../table/openings'
import { METERS_PER_CELL } from '../../table/grid'
import { store } from '../../ui/storage'
import type { GroundFn } from '../../scene/Scene'
import type { BuildView, WallPickRef } from '../../scene/Walls'
import type { GroundPickRef } from '../../scene/selection'
import type { Tool } from '../../ui/tools'
import type { Action, Opening, OpeningKind, Pos, Wall, WallEdge, WallSpan } from '../../table/types'
import type { RefObject } from 'react'

export type BuildMode = 'wall' | OpeningKind | 'erase'
type Pt = { x: number; y: number }

const HOVER_EVERY = 40 // ms entre duas procuras do chão com o botão solto (o mapa pode ser pesado)
const PICK_STEP = 6 // px entre duas procuras de parede, pra um movimento rápido não pular nenhuma

const fmtM = (m: number) => m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
export const wallHeightText = (h: number) => `${fmtM(h * METERS_PER_CELL)} m`

const NO_FIT: Record<NoFit, string> = {
  low: `Essa parede é baixa demais pra porta ou janela: precisa ter pelo menos ${wallHeightText(MIN_OPENING_H)}.`,
  taken: 'Já tem uma porta ou janela nesse lugar.',
  full: `A mesa chegou no limite de ${MAX_OPENINGS} portas e janelas.`,
  nowall: 'Porta e janela só encaixam numa parede construída.',
}

interface Opts {
  tool: Tool
  walls: Wall[]
  openings: Opening[]
  dispatch: (a: Action) => void
  wallPick: WallPickRef
  pick: GroundPickRef
  ground: RefObject<GroundFn | null>
  say: (msg: string) => void
}

export function useBuildTool({ tool, walls, openings, dispatch, wallPick, pick, ground, say }: Opts) {
  const [mode, setModeState] = useState<BuildMode>('wall')
  // cor e altura ficam lembradas neste navegador
  const [color, setColorState] = useState(() => { const v = store.get('mesa-wall-color'); return v && /^#[0-9a-f]{6}$/i.test(v) ? v : WALL_COLORS[0] })
  const [height, setHeightState] = useState(() => clampWallH(Number(store.get('mesa-wall-h') || WALL_MAX_H)))
  const setColor = useCallback((c: string) => { setColorState(c); store.set('mesa-wall-color', c) }, [])
  const setHeight = useCallback((n: number) => { const h = clampWallH(n); setHeightState(h); store.set('mesa-wall-h', String(h)) }, [])

  const [hover, setHover] = useState<Pos | null>(null)
  const [ghost, setGhost] = useState<Wall[]>([])
  const [marked, setMarked] = useState<Wall[]>([])
  const [markedPieces, setMarkedPieces] = useState<Opening[]>([])
  const [piece, setPiece] = useState<BuildView['piece']>(null)
  // arrasto em andamento (ref muda na hora; o estado é pra redesenhar)
  const drag = useRef<{ from: Pos; ghost: Wall[]; end: string } | null>(null)
  const erasing = useRef<{ cells: Map<string, Wall>; pieces: Map<string, Opening>; last: Pt } | null>(null)
  // porta ou janela: from = a peça que está sendo mudada de lugar (null = peça nova)
  const placing = useRef<{ kind: OpeningKind; from: Opening | null; to: WallEdge | null; moved: boolean } | null>(null)
  const lastHover = useRef(0)

  const cancel = useCallback(() => {
    drag.current = null; erasing.current = null; placing.current = null
    setGhost([]); setMarked([]); setMarkedPieces([]); setPiece(null); setHover(null)
  }, [])
  const setMode = useCallback((m: BuildMode) => { cancel(); setModeState(m) }, [cancel])

  // altura do chão em volta de uma linha ou cruzamento: o mais baixo dos quadrados vizinhos, medido no centro deles,
  // pra parede não nascer em cima de um pilar ou de uma parede do próprio mapa
  const lowest = (pts: [number, number][]) => {
    const g = ground.current
    return g ? Math.round(Math.min(...pts.map(([x, z]) => g(x, z))) * 100) / 100 : 0
  }
  const floor = (c: WallSpan) => lowest(c.d === 'x' ? [[c.x + 0.5, c.z - 0.5], [c.x + 0.5, c.z + 0.5]] : [[c.x - 0.5, c.z + 0.5], [c.x + 0.5, c.z + 0.5]])
  // cruzamento da grade sob o mouse. Se o mouse parou em algo alto do mapa (pilar, parede), vale o chão atrás dele
  const corner = (s: Pt): Pos | null => {
    const lim = (n: number) => Math.max(-MAX_WALL_COORD, Math.min(MAX_WALL_COORD, Math.round(n)))
    const at = (q: Pos): Pos => { const x = lim(q.x), z = lim(q.z); return { x, z, y: lowest([[x - 0.5, z - 0.5], [x + 0.5, z - 0.5], [x - 0.5, z + 0.5], [x + 0.5, z + 0.5]]) } }
    const p = pick.current?.(s.x, s.y)
    if (!p) return null
    const c = at(p)
    if (p.y - c.y < 0.3) return c
    const behind = pick.current?.(s.x, s.y, c.y)
    return behind ? at(behind) : c
  }

  const eraseAt = (s: Pt) => {
    const e = erasing.current
    if (!e) return
    const dist = Math.hypot(s.x - e.last.x, s.y - e.last.y), n = Math.max(1, Math.ceil(dist / PICK_STEP))
    const before = e.cells.size + e.pieces.size
    for (let i = 1; i <= n; i++) {
      const c = wallPick.current?.(e.last.x + ((s.x - e.last.x) * i) / n, e.last.y + ((s.y - e.last.y) * i) / n)
      if (!c || e.cells.has(wallKey(c)) || e.pieces.has(wallKey(c))) continue
      // quadrado com porta ou janela: sai só a peça e a parede fecha
      const o = openingAt(openings, c), w = wallAt(walls, c)
      if (o) e.pieces.set(wallKey(c), o)
      else if (w) e.cells.set(wallKey(c), { ...w, ...c, len: 1 })
    }
    e.last = s
    if (e.cells.size + e.pieces.size !== before) { setMarked(joinWalls(e.cells.values())); setMarkedPieces([...e.pieces.values()]) }
  }

  const sameEdge = (a: WallEdge | null | undefined, b: WallEdge | null | undefined) => (a && b ? wallKey(a) === wallKey(b) : !a && !b)
  // prévia da peça no quadrado de parede sob o mouse
  const showPiece = (at: WallEdge | null, kind: OpeningKind, from?: WallEdge) => {
    const next = at && { at, kind, ok: !cantPlace(walls, openings, at, from) }
    setPiece(cur => (sameEdge(cur?.at, at) && cur?.kind === next?.kind && cur?.ok === next?.ok ? cur : next))
  }

  // botão esquerdo num ponto da tela. Devolve true se começou um arrasto
  const down = (s: Pt): boolean => {
    if (mode === 'erase') { erasing.current = { cells: new Map(), pieces: new Map(), last: s }; eraseAt(s); return true }
    if (mode !== 'wall') {
      const to = wallPick.current?.(s.x, s.y) ?? null, o = to && openingAt(openings, to)
      if (!to) { say(NO_FIT.nowall); return false }
      placing.current = { kind: mode, from: o ?? null, to, moved: false }
      showPiece(to, mode)
      return true
    }
    const from = corner(s)
    if (!from) return false
    drag.current = { from, ghost: [], end: '' }
    setHover(from)
    return true
  }
  const move = (s: Pt) => {
    if (erasing.current) { eraseAt(s); return }
    const pl = placing.current
    if (pl) {
      const to = wallPick.current?.(s.x, s.y) ?? null
      if (sameEdge(to, pl.to)) return
      pl.to = to; pl.moved = true
      showPiece(to, pl.from?.kind ?? pl.kind, pl.from ?? undefined)
      return
    }
    const d = drag.current
    // na altura de onde começou: não procura no mapa a cada movimento, e nada no caminho atrapalha
    const p = d && pick.current?.(s.x, s.y, d.from.y)
    if (!d || !p) return
    const span = dragToSpan(d.from, p), end = span ? JSON.stringify(span) : ''
    if (end === d.end) return // ainda no mesmo quadrado: nada a refazer
    d.end = end
    d.ghost = span ? joinWalls(spanCells(span).map(c => ({ ...c, y: floor(c), h: height, color }))) : []
    setGhost(d.ghost)
  }
  const up = () => {
    const e = erasing.current, d = drag.current, pl = placing.current
    if (e && e.cells.size + e.pieces.size) dispatch({ type: 'eraseWalls', spans: joinWalls(e.cells.values()).map(({ d, x, z, len }) => ({ d, x, z, len })),
      openings: [...e.pieces.values()].map(({ d, x, z }) => ({ d, x, z })) })
    if (pl?.to) {
      // arrastou uma peça que já existia: muda de lugar. Clicou: põe a peça (ou troca a que está ali)
      const from = pl.from && pl.moved ? { d: pl.from.d, x: pl.from.x, z: pl.from.z } : null
      const no = cantPlace(walls, openings, pl.to, from ?? undefined)
      if (no) say(NO_FIT[no])
      else if (from) { if (!sameEdge(from, pl.to)) dispatch({ type: 'moveOpening', from, to: pl.to }) }
      else if (openingAt(openings, pl.to)?.kind !== pl.kind) dispatch({ type: 'putOpening', at: pl.to, kind: pl.kind })
    }
    if (d?.ghost.length) {
      const cells = new Set([...walls, ...d.ghost].flatMap(w => spanCells(w).map(wallKey)))
      if (cells.size > MAX_WALL_CELLS) say(`A mesa chegou no limite de ${MAX_WALL_CELLS} quadrados de parede. Apague alguma pra continuar.`)
      else if (addWalls(walls, d.ghost) !== walls) {
        if (height < MIN_OPENING_H && openings.some(o => wallAt(d.ghost, o))) say(`A parede ficou baixa demais (menos de ${wallHeightText(MIN_OPENING_H)}), então a porta ou janela saiu.`)
        dispatch({ type: 'addWalls', walls: d.ghost })
      }
    }
    cancel()
  }
  // mouse andando com o botão solto: mostra o cruzamento onde a parede começaria, ou onde a peça encaixa
  const hoverAt = (s: Pt) => {
    if (mode === 'erase' || Date.now() - lastHover.current < HOVER_EVERY) return
    lastHover.current = Date.now()
    if (mode !== 'wall') { showPiece(wallPick.current?.(s.x, s.y) ?? null, mode); return }
    const c = corner(s)
    setHover(cur => (cur && c && cur.x === c.x && cur.z === c.z && cur.y === c.y ? cur : c))
  }

  // porta sob o mouse (Selecionar, só o mestre): o clique abre e fecha
  const doorAt = (s: Pt): Opening | null => {
    if (!openings.length) return null
    const at = wallPick.current?.(s.x, s.y), o = at && openingAt(openings, at)
    return o?.kind === 'door' ? o : null
  }
  const toggleDoor = ({ d, x, z, open }: Opening) => dispatch({ type: 'setDoor', at: { d, x, z }, open: !open })

  const view = useMemo((): BuildView | null => {
    if (tool !== 'build') return null
    const len = ghost.reduce((n, w) => n + w.len, 0)
    return { hover: mode === 'wall' ? hover : null, ghost, erase: marked, erasePieces: markedPieces, piece, label: len ? `${len} q · ${fmtM(len * METERS_PER_CELL)} m` : '' }
  }, [tool, mode, hover, ghost, marked, markedPieces, piece])

  return { mode, setMode, color, setColor, height, setHeight, down, move, up, cancel, hoverAt, doorAt, toggleDoor, busy: () => !!(drag.current || erasing.current || placing.current), view }
}
