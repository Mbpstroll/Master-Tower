// Opções da Névoa (B-30), em cima da barra: liga e desliga pra mesa inteira, Revelar ou Cobrir, e "Cobrir tudo".
import { useState } from 'react'
import type { FogMode } from './useFogTool'

interface Props { on: boolean; setOn: (on: boolean) => void; mode: FogMode; setMode: (m: FogMode) => void; canReset: boolean; onReset: () => void }

const MODES: [FogMode, string][] = [['open', 'Revelar'], ['cover', 'Cobrir']]

export default function FogOptions({ on, setOn, mode, setMode, canReset, onReset }: Props) {
  const [asking, setAsking] = useState(false) // "Cobrir tudo" pede confirmação aqui mesmo
  return (
    <div className="tool-opts build-opts fog-opts" role="toolbar" aria-label="Opções da névoa">
      <div className="opt-row">
        <button className={`opt edge fog-switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} onClick={() => { setOn(!on); setAsking(false) }}>
          <span className="knob" aria-hidden />{on ? 'Névoa ligada' : 'Névoa desligada'}
        </button>
        {on && <>
          <span className="seg">{MODES.map(([m, label]) => <button key={m} className={`opt ${mode === m ? 'on' : ''}`} data-fog={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{label}</button>)}</span>
          {asking && canReset
            ? <>Cobrir a mesa inteira?
              <button className="opt on fog-reset-yes" onClick={() => { onReset(); setAsking(false) }}>Sim</button>
              <button className="opt edge" onClick={() => setAsking(false)}>Não</button></>
            : <button className="opt edge fog-reset" disabled={!canReset} onClick={() => setAsking(true)}>Cobrir tudo</button>}
        </>}
      </div>
    </div>
  )
}
