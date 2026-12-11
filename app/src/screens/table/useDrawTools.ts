// Desenho (B-28), Borracha e Área de efeito (B-29) na mesa: estado de quem está desenhando agora,
// o que vai ao vivo pela presença e as ações que ficam salvas na mesa.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MAX_AREA_SIZE, MAX_STROKE_PTS } from '../../table/actions'
import { areaContains, dragToArea, simplifyStroke, strokeDist } from '../../table/draw'
import { cellCenter } from '../../table/grid'
import { newId } from '../../table/state'
import { cleanAreaDraft, cleanLiveStroke, colorOf, LIVE_STROKE_PTS } from '../../net/fx'
import type { AreaDraft, Peer } from '../../net/types'
import type { Action, Area, AreaShape, Pos, Stroke } from '../../table/types'
import type { Tool } from '../../ui/tools'

export interface StrokeView { key: string; pts: number[]; color: string; live?: boolean }
export interface AreaView extends AreaDraft { key: string; color: string; draft?: boolean; picked?: boolean }

const STEP = 0.12 // distância mínima entre dois pontos do traço enquanto desenha
const ERASE_DIST = 0.35 // a borracha pega o traço a menos disso (em quadrados)
const LIVE_EVERY = 60 // ms entre dois envios da presença ao vivo

// preferências de quem usa (não vão pela rede): último formato e ângulo do cone
const load = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const save = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* sem armazenamento */ } }
const clampAngle = (n: number) => Math.max(15, Math.min(180, Math.round(n)))

interface Opts {
  tool: Tool
  snap: boolean
  strokes: Stroke[]
  areas: Area[]
  peers: Peer[]
  dispatch: (a: Action) => void
  setSketch: (p: { stroke?: number[] | null; areaDraft?: AreaDraft | null }) => void
  myColor: () => string
}

export function useDrawTools({ tool, snap, strokes, areas, peers, dispatch, setSketch, myColor }: Opts) {
  const [shape, setShapeState] = useState<AreaShape>(() => { const v = load('mesa-area-shape'); return v === 'cone' || v === 'line' ? v : 'circle' })
  const [angle, setAngleState] = useState(() => { const v = Number(load('mesa-cone-angle')); return Number.isFinite(v) && v >= 15 ? clampAngle(v) : 53 })
  const setShape = useCallback((s: AreaShape) => { setShapeState(s); save('mesa-area-shape', s) }, [])
  const setAngle = useCallback((n: number) => { const a = clampAngle(n); setAngleState(a); save('mesa-cone-angle', String(a)) }, [])

  // o que estou fazendo agora (ref muda na hora; o estado é pra redesenhar)
  const [myStroke, setMyStroke] = useState<number[] | null>(null)
  const [myDraft, setMyDraft] = useState<AreaDraft | null>(null)
  const strokeRef = useRef<Pos[] | null>(null)
  const draftRef = useRef<{ d: AreaDraft; len: number } | null>(null)
  const erasing = useRef<Set<string> | null>(null)
  const [pickedArea, setPickedArea] = useState<string | null>(null)

  // presença ao vivo, no máximo a cada LIVE_EVERY ms (a última sempre chega)
  const live = useRef<{ last: number; timer: ReturnType<typeof setTimeout> | null }>({ last: 0, timer: null })
  const cast = useCallback((p: { stroke?: number[] | null; areaDraft?: AreaDraft | null }, now = false) => {
    const c = live.current
    if (c.timer) { clearTimeout(c.timer); c.timer = null }
    const send = () => { c.timer = null; c.last = Date.now(); setSketch(p) }
    const wait = LIVE_EVERY - (Date.now() - c.last)
    if (now || wait <= 0) send()
    else c.timer = setTimeout(send, wait)
  }, [setSketch])

  const flat = (pts: Pos[]) => pts.flatMap(p => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, Math.round(p.z * 100) / 100])

  // cancela o que estiver no meio (trocar de ferramenta, Esc, pointercancel)
  const cancel = useCallback(() => {
    if (strokeRef.current) { strokeRef.current = null; setMyStroke(null); cast({ stroke: null }, true) }
    if (draftRef.current) { draftRef.current = null; setMyDraft(null); cast({ areaDraft: null }, true) }
    erasing.current = null
  }, [cast])
  useEffect(() => { cancel() }, [tool, cancel])

  // borracha: apaga o traço mais perto do ponto, se estiver perto o bastante (cada traço uma vez por arrasto)
  const eraseAt = (p: Pos) => {
    let best: Stroke | null = null, bestD = ERASE_DIST
    for (const s of strokes) { const d = strokeDist(s.pts, p); if (d < bestD && !erasing.current?.has(s.id)) { bestD = d; best = s } }
    if (!best) return
    erasing.current?.add(best.id)
    dispatch({ type: 'eraseStroke', id: best.id })
  }

  // botão esquerdo pressionado numa das ferramentas de desenho; devolve true se tratou
  const down = (p: Pos): boolean => {
    if (tool === 'draw') {
      strokeRef.current = [p]
      setMyStroke(flat([p])); cast({ stroke: flat([p]) })
      return true
    }
    if (tool === 'erase') { erasing.current = new Set(); eraseAt(p); return true }
    if (tool === 'area') {
      const o = snap ? { x: cellCenter(p.x), y: p.y, z: cellCenter(p.z) } : p
      const d: AreaDraft = { shape, o, dir: 0, size: 1, angle }
      draftRef.current = { d, len: 0 }
      setMyDraft(d); cast({ areaDraft: d })
      return true
    }
    return false
  }
  const move = (p: Pos) => {
    const s = strokeRef.current
    if (s) {
      const last = s[s.length - 1]
      if (Math.hypot(p.x - last.x, p.z - last.z) < STEP || s.length >= LIVE_STROKE_PTS) return
      s.push(p)
      const f = flat(s)
      setMyStroke(f); cast({ stroke: f })
      return
    }
    if (erasing.current) { eraseAt(p); return }
    const dr = draftRef.current
    if (dr) {
      const { dir, size, len } = dragToArea(dr.d.o, p, MAX_AREA_SIZE)
      if (dir === dr.d.dir && size === dr.d.size) { dr.len = len; return }
      const d = { ...dr.d, dir, size }
      draftRef.current = { d, len }
      setMyDraft(d); cast({ areaDraft: d })
    }
  }
  const up = () => {
    const s = strokeRef.current
    if (s) {
      strokeRef.current = null; setMyStroke(null)
      if (s.length >= 2) dispatch({ type: 'addStroke', stroke: { id: newId('s'), color: myColor(), pts: simplifyStroke(s, MAX_STROKE_PTS), by: '' } })
      cast({ stroke: null }, true)
      return
    }
    if (erasing.current) { erasing.current = null; return }
    const dr = draftRef.current
    if (dr) {
      draftRef.current = null; setMyDraft(null)
      // clique sem arrastar não cria área
      if (dr.len >= 0.5) dispatch({ type: 'addArea', area: { id: newId('ar'), color: myColor(), ...dr.d } })
      cast({ areaDraft: null }, true)
    }
  }
  const busy = () => !!(strokeRef.current || draftRef.current || erasing.current)

  // [ e ] abrem e fecham o cone de 5 em 5 (também no meio do arrasto)
  const nudgeAngle = (delta: number) => {
    const a = clampAngle(angle + delta)
    setAngle(a)
    const dr = draftRef.current
    if (dr && dr.d.shape === 'cone') { const d = { ...dr.d, angle: a }; draftRef.current = { ...dr, d }; setMyDraft(d); cast({ areaDraft: d }) }
  }

  // Selecionar: a área de cima que contém o ponto (a mais nova fica por cima)
  const areaAt = (p: Pos): string | null => {
    for (let i = areas.length - 1; i >= 0; i--) if (areaContains(areas[i], p)) return areas[i].id
    return null
  }
  const picked = pickedArea ? areas.find(a => a.id === pickedArea) ?? null : null

  // o que a cena desenha: o que está salvo, o que estou fazendo e o que os outros estão fazendo
  const strokeViews = useMemo(() => {
    const out: StrokeView[] = strokes.map(s => ({ key: s.id, pts: s.pts, color: s.color }))
    for (const p of peers) {
      if (p.isMe && p.sameTab) continue
      const st = cleanLiveStroke(p.presence?.stroke)
      if (st && st.length >= 6) out.push({ key: 'live:' + p.peer, pts: st, color: colorOf(p.presence), live: true })
    }
    if (myStroke && myStroke.length >= 6) out.push({ key: 'live:me', pts: myStroke, color: myColor(), live: true })
    return out
  }, [strokes, peers, myStroke, myColor])
  const areaViews = useMemo(() => {
    const out: AreaView[] = areas.map(a => ({ key: a.id, shape: a.shape, o: a.o, dir: a.dir, size: a.size, angle: a.angle, color: a.color, picked: a.id === pickedArea }))
    for (const p of peers) {
      if (p.isMe && p.sameTab) continue
      const d = cleanAreaDraft(p.presence?.areaDraft)
      if (d) out.push({ key: 'draft:' + p.peer, ...d, color: colorOf(p.presence), draft: true })
    }
    if (myDraft) out.push({ key: 'draft:me', ...myDraft, color: myColor(), draft: true })
    return out
  }, [areas, peers, myDraft, myColor, pickedArea])
  const liveCount = strokeViews.filter(s => s.live && s.key !== 'live:me').length + areaViews.filter(a => a.draft && a.key !== 'draft:me').length

  return {
    shape, setShape, angle, setAngle, nudgeAngle,
    down, move, up, cancel, busy,
    areaAt, pickedArea, setPickedArea, picked,
    strokeViews, areaViews, liveCount,
  }
}
