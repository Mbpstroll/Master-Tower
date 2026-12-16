// Opções da Névoa (B-30), ao lado da barra: liga e desliga pra mesa inteira, Revelar ou Cobrir, e "Cobrir tudo".
import { useState } from 'react'
import type { FogMode } from '../screens/table/useFogTool'

interface Props { on: boolean; setOn: (on: boolean) => void; mode: FogMode; setMode: (m: FogMode) => void; canReset: boolean; onReset: () => void }

const MODES: [FogMode, string][] = [['open', 'Revelar'], ['cover', 'Cobrir']]

export default function FogOptions({ on, setOn, mode, setMode, canReset, onReset }: Props) {
  const [asking, setAsking] = useState(false) // "Cobrir tudo" pede confirmação aqui mesmo
  return (
    <div className="tool-opts build-opts fog-opts" role="toolbar" aria-label="Opções da névoa">
      <div className="opt-row">
        <button className={`opt fog-switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} onClick={() => { setOn(!on); setAsking(false) }}>
          <span className="knob" aria-hidden />{on ? 'Névoa ligada' : 'Névoa desligada'}
        </button>
      </div>
      {on && (
        <div className="opt-row">
          {MODES.map(([m, label]) => <button key={m} className={`opt ${mode === m ? 'on' : ''}`} data-fog={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{label}</button>)}
          <span className="opt-group">
            {asking && canReset
              ? <>Cobrir a mesa inteira?
                <button className="opt sm fog-reset-yes" onClick={() => { onReset(); setAsking(false) }}>Sim</button>
                <button className="opt sm" onClick={() => setAsking(false)}>Não</button></>
              : <button className="opt fog-reset" disabled={!canReset} onClick={() => setAsking(true)}>Cobrir tudo</button>}
          </span>
        </div>
      )}
    </div>
  )
}
