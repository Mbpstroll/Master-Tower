// Mouse na mesa (o div .stage por cima da cena): repassa o clique pra ferramenta ativa.
// Selecionar faz a caixa de seleção (ou pega uma área de efeito); Régua e Ping usam o ponto do chão;
// Desenho, Borracha e Área vão pro useDrawTools; Construir vai pro useBuildTool. Ferramenta nova que usa o botão esquerdo entra aqui.
// Só mouse: no toque a cena cuida de tudo. O botão direito é sempre da câmera.
import { useRef, useState } from 'react'
import { cellCenter } from '../../table/grid'
import { pointerHit, selKey, type GroundPickRef, type Picked, type ProjectRef } from '../../scene/selection'
import type { Tool } from '../../ui/tools'
import type { Pos, TableAsset, Token } from '../../table/types'
import type { useDrawTools } from './useDrawTools'
import type { useBuildTool } from './useBuildTool'
import type { useRulerPing } from './useRulerPing'

interface Opts {
  tool: Tool
  isHost: boolean
  tokens: Token[]
  assets: TableAsset[]
  draw: ReturnType<typeof useDrawTools>
  rp: ReturnType<typeof useRulerPing>
  build: ReturnType<typeof useBuildTool>
  pickRef: GroundPickRef // tela -> chão
  projRef: ProjectRef // mundo -> tela
  setPicked: (fn: (cur: Picked[]) => Picked[]) => void
  onBoxStart: () => void // a caixa vai mexer na seleção: fecha o formulário de "+ Token"
}
type Box = { x0: number; y0: number; x1: number; y1: number; shift: boolean }

export function useStageInput({ tool, isHost, tokens, assets, draw, rp, build, pickRef, projRef, setPicked, onBoxStart }: Opts) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box | null>(null)
  const selecting = tool === 'select'
  const mouseLeft = (e: React.PointerEvent) => e.button === 0 && e.pointerType === 'mouse'

  const boxPt = (e: React.PointerEvent) => {
    const r = stageRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  // ponto do chão sob o mouse; center: no centro do quadrado (a régua mede de quadrado a quadrado)
  const groundPt = (e: React.PointerEvent, center: boolean): Pos | null => {
    const s = boxPt(e)
    const p = pickRef.current?.(s.x, s.y)
    if (!p) return null
    return center ? { x: cellCenter(p.x), y: p.y, z: cellCenter(p.z) } : p
  }

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const onItem = pointerHit.current
    pointerHit.current = false
    if ((tool === 'ruler' || tool === 'ping') && mouseLeft(e)) {
      const p = groundPt(e, tool === 'ruler')
      if (!p) return
      if (tool === 'ping') { rp.pingAt(p); return }
      e.currentTarget.setPointerCapture(e.pointerId)
      rp.ruler.start(p)
      return
    }
    if ((tool === 'draw' || tool === 'erase' || tool === 'area') && mouseLeft(e)) {
      const p = groundPt(e, false)
      if (p && draw.down(p)) e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (tool === 'build' && mouseLeft(e)) {
      if (build.down(boxPt(e))) e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (!selecting || !mouseLeft(e)) return
    if (onItem) { draw.setPickedArea(null); return }
    // clique em cima de uma área de efeito: seleciona a área (em vez de começar a caixa)
    const gp = groundPt(e, false)
    const hit = gp && !e.shiftKey ? draw.areaAt(gp) : null
    draw.setPickedArea(hit)
    if (hit) { setPicked(() => []); return }
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = boxPt(e)
    setBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y, shift: e.shiftKey })
  }

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool === 'build') {
      if (!build.busy()) { if (e.pointerType === 'mouse' && !e.buttons) build.hoverAt(boxPt(e)); return }
      if (e.buttons & 1) build.move(boxPt(e))
      return
    }
    if (draw.busy()) {
      if (!(e.buttons & 1)) return
      const p = groundPt(e, false)
      if (p) draw.move(p)
      return
    }
    if (rp.ruler.active()) {
      if (!(e.buttons & 1)) return // botão já solto: o pointerup vai apagar
      const p = groundPt(e, true)
      if (p) rp.ruler.move(p)
      return
    }
    if (!box) return
    const p = boxPt(e)
    setBox({ ...box, x1: p.x, y1: p.y })
  }

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (build.busy()) { if (e.button === 0) build.up(); return }
    if (rp.ruler.active()) { rp.ruler.end(); return }
    if (draw.busy()) { draw.up(); return }
    if (!box) return
    const b = box
    setBox(null)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    const [l, r] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1)], [t, bt] = [Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)]
    if (r - l < 5 && bt - t < 5) { if (!b.shift) setPicked(() => []); return } // clique no vazio
    const proj = projRef.current
    if (!proj) return
    // conta a base do item (o meio do disco do token): o jogador pega só tokens, o mestre pega objetos também
    const inside = (it: Pos) => { const q = proj({ x: it.x, y: it.y + 0.3, z: it.z }); return !!q && q.x >= l && q.x <= r && q.y >= t && q.y <= bt }
    const found: Picked[] = [
      ...tokens.filter(inside).map(it => ({ type: 'token' as const, id: it.id })),
      ...(isHost ? assets.filter(inside).map(it => ({ type: 'asset' as const, id: it.id })) : []),
    ]
    onBoxStart()
    setPicked(cur => {
      if (!b.shift) return found
      const have = new Set(cur.map(selKey))
      return [...cur, ...found.filter(f => !have.has(selKey(f)))]
    })
  }

  const onCancel = () => { setBox(null); draw.cancel(); build.cancel(); if (rp.ruler.active()) rp.ruler.end() }

  return { stageRef, box, onDown, onMove, onUp, onCancel }
}
