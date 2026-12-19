// Ferramenta Névoa (B-30), só do mestre: arrasta um retângulo na grade pra revelar ou cobrir.
import { sfx } from '../sfx/player'
import { useCallback, useMemo, useRef, useState } from 'react'
import { rectText } from '../../table/floors'
import { MAX_FOG_CELLS, setFogArea } from '../../table/fog'
import { useCellRect } from '../tools/useCellRect'
import type { FloorGhost } from '../../scene/Floors'
import type { GroundPickRef } from '../../scene/selection'
import type { Tool } from '../tools/tools'
import type { Action, Fog } from '../../table/types'

export type FogMode = 'open' | 'cover'
type Pt = { x: number; y: number }
const HOVER_EVERY = 40 // ms, como no Construir

interface Opts { tool: Tool; fog: Fog; dispatch: (a: Action) => void; pick: GroundPickRef; say: (msg: string) => void }

export function useFogTool({ tool, fog, dispatch, pick, say }: Opts) {
  const [mode, setMode] = useState<FogMode>('open')
  const cells = useCellRect(pick)
  const { rect, cancel } = cells
  const lastHover = useRef(0)

  const down = (s: Pt) => {
    if (!fog.on) { say('A névoa está desligada. Ligue no painel da ferramenta pra revelar ou cobrir.'); sfx('ui.error'); return false }
    return cells.down(s)
  }
  const up = () => {
    const r = cells.current()
    if (r) {
      const open = mode === 'open'
      if (setFogArea(fog, r, open) !== fog) dispatch({ type: 'fogArea', rect: r, open })
      else if (open && r.w * r.l > MAX_FOG_CELLS) say('Essa área é grande demais pra revelar de uma vez.')
    }
    cancel()
  }
  const hoverAt = (s: Pt) => {
    if (!fog.on || Date.now() - lastHover.current < HOVER_EVERY) return
    lastHover.current = Date.now()
    cells.hover(s)
  }
  const view = useMemo((): FloorGhost | null => (tool === 'fog' && rect
    ? { rect: rect.r, h: 0, color: mode === 'open' ? '#f2c14e' : '#5b6b9a', label: rect.drag ? rectText(rect.r) : '' } : null), [tool, rect, mode])
  // props do painel FogOptions
  const setOn = useCallback((on: boolean) => dispatch({ type: 'fogOn', on }), [dispatch])
  const onReset = useCallback(() => dispatch({ type: 'fogReset' }), [dispatch])
  const options = { on: fog.on, setOn, mode, setMode, canReset: fog.open.length > 0, onReset }
  return { mode, setMode, down, move: cells.move, up, cancel, hoverAt, busy: cells.busy, view, options }
}
