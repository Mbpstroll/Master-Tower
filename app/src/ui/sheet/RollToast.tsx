// Resultado da última rolagem feita pela ficha, no pé da ficha (o chat fica por baixo dela).
// Some sozinho depois de uns segundos (SheetWindow) ou no ×.
import { useEffect, useState } from 'react'
import { formula } from '../../table/dice'
import type { LogEntry, RollLogEntry } from '../../table/types'

const WAIT_MS = 4000

// rolling: já chegou do mestre, mas os dados 3D ainda estão rolando (B-17)
interface Props { rollId: string; log: readonly LogEntry[]; rolling: boolean; hostHere: boolean; onClose: () => void }

export default function RollToast({ rollId, log, rolling, hostHere, onClose }: Props) {
  const [late, setLate] = useState(false)
  useEffect(() => { const t = setTimeout(() => setLate(true), WAIT_MS); return () => clearTimeout(t) }, [])
  const e = log.find((it): it is RollLogEntry => it.id === rollId && it.kind === 'roll')
  return (
    <div className="sheet-toast" role="status" aria-live="polite">
      {e ? (
        <>
          <span className="sheet-toast-text">
            <b>{e.label ?? 'Rolagem'}</b>
            <span className="sheet-toast-detail">
              {formula(e.dice, e.bonus)}: {e.results.map(r => r.v).join(' + ')}{e.bonus ? ` ${e.bonus > 0 ? '+' : '−'} ${Math.abs(e.bonus)}` : ''}
              {e.target !== undefined && ` · alvo ${e.target}`}
            </span>
          </span>
          {e.target !== undefined && <span className={`roll-check ${e.total <= e.target ? 'pass' : 'fail'}`}>{e.total <= e.target ? 'Passou' : 'Falhou'}</span>}
          <span className="sheet-toast-total">{e.total}</span>
        </>
      ) : (
        <span className="sheet-toast-text">{late && !rolling ? (hostHere ? 'O mestre ainda não respondeu…' : 'O mestre não está na mesa, então ninguém sorteia agora.') : 'Rolando…'}</span>
      )}
      <button className="x" onClick={onClose} aria-label="Fechar resultado">×</button>
    </div>
  )
}
