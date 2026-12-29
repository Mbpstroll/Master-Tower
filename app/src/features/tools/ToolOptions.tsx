// Opções da ferramenta ativa, em cima da barra: formato e ângulo da Área (B-29), "Limpar tudo" na Borracha (B-28, só o mestre).
import { memo } from 'react'
import { CONE_PRESETS, SHAPE_NAMES } from '../../table/draw'
import type { AreaShape } from '../../table/types'
import type { Tool } from './tools'

interface Props {
  tool: Tool
  isHost: boolean
  shape: AreaShape
  setShape: (s: AreaShape) => void
  angle: number
  setAngle: (n: number) => void
  strokeCount: number
  onClear: () => void
}

const SHAPES: AreaShape[] = ['circle', 'cone', 'line']

function ToolOptions({ tool, isHost, shape, setShape, angle, setAngle, strokeCount, onClear }: Props) {
  if (tool === 'area') {
    return (
      <div className="tool-opts" role="toolbar" aria-label="Opções da área de efeito">
        <span className="seg">{SHAPES.map(s => (
          <button key={s} className={`opt ${shape === s ? 'on' : ''}`} data-shape={s} aria-pressed={shape === s} onClick={() => setShape(s)}>{SHAPE_NAMES[s]}</button>
        ))}</span>
        {shape === 'cone' && (
          <span className="cone-angle">
            <input type="number" min={15} max={180} step={5} value={angle} aria-label="Ângulo do cone em graus"
              onChange={e => { const n = Number(e.target.value); if (Number.isFinite(n) && n > 0) setAngle(n) }}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur() }} />°
            <span className="seg">{CONE_PRESETS.map(a => <button key={a} className={`opt ${angle === a ? 'on' : ''}`} aria-pressed={angle === a} onClick={() => setAngle(a)}>{a}°</button>)}</span>
          </span>
        )}
      </div>
    )
  }
  if (tool === 'erase' && isHost) {
    return (
      <div className="tool-opts">
        <button className="opt edge clear-strokes" disabled={!strokeCount} onClick={onClear}>Limpar tudo</button>
      </div>
    )
  }
  return null
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(ToolOptions)
