// Opções da ferramenta Construir (B-35), ao lado da barra: Parede ou Apagar, cor, altura e "Limpar paredes" (no Apagar).
import { useState } from 'react'
import { WALL_COLORS, WALL_MAX_H, WALL_MIN_H } from '../table/walls'
import { wallHeightText, type BuildMode } from '../screens/table/useBuildTool'

interface Props {
  mode: BuildMode
  setMode: (m: BuildMode) => void
  color: string
  setColor: (c: string) => void
  height: number
  setHeight: (h: number) => void
  hasWalls: boolean
  onClear: () => void
}

export default function BuildOptions({ mode, setMode, color, setColor, height, setHeight, hasWalls, onClear }: Props) {
  const [asking, setAsking] = useState(false) // "Limpar paredes" pede confirmação aqui mesmo
  return (
    <div className="tool-opts build-opts" role="toolbar" aria-label="Opções de construir">
      <button className={`opt ${mode === 'wall' ? 'on' : ''}`} data-mode="wall" aria-pressed={mode === 'wall'} onClick={() => setMode('wall')}>Parede</button>
      <button className={`opt ${mode === 'erase' ? 'on' : ''}`} data-mode="erase" aria-pressed={mode === 'erase'} onClick={() => { setMode('erase'); setAsking(false) }}>Apagar</button>
      {mode === 'wall' && (
        <>
          <span className="opt-group swatches">
            {WALL_COLORS.map(c => (
              <button key={c} className={`sw ${c === color ? 'on' : ''}`} style={{ background: c }} aria-label={`Cor da parede ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} />
            ))}
            <input type="color" className="wall-color" value={color} title="Outra cor" aria-label="Outra cor de parede" onChange={e => setColor(e.target.value)} />
          </span>
          <label className="opt-group wall-height">Altura
            {/* solta o foco no fim, senão os atalhos da mesa ficam parados */}
            <input type="range" min={WALL_MIN_H} max={WALL_MAX_H} step={0.1} value={height} aria-label="Altura da parede"
              onChange={e => setHeight(Number(e.target.value))} onPointerUp={e => e.currentTarget.blur()} />
            <b>{wallHeightText(height)}</b>
          </label>
        </>
      )}
      {mode === 'erase' && <span className="opt-group">
        {asking && hasWalls
          ? <>Tirar todas?
            <button className="opt sm clear-walls-yes" onClick={() => { onClear(); setAsking(false) }}>Sim</button>
            <button className="opt sm" onClick={() => setAsking(false)}>Não</button></>
          : <button className="opt clear-walls" disabled={!hasWalls} onClick={() => setAsking(true)}>Limpar paredes</button>}
      </span>}
    </div>
  )
}
