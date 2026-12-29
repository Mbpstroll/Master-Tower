// Faixa no topo do celular (B-16): de quem é a vez e a rodada. No computador quem mostra isso é a fila (TurnQueue).
import { memo } from 'react'
import { turnText } from '../../table/combat'
import type { Action, TableState } from '../../table/types'

function TurnBanner({ state, isHost, dispatch }: { state: TableState; isHost: boolean; dispatch: (a: Action) => void }) {
  const c = state.combat
  if (!c) return null
  const t = state.tokens.find(it => it.id === c.turn)
  return (
    <div className={`turn-banner ${t?.kind === 'enemy' ? 'enemy' : ''}`} role="status">
      <span className="who">{turnText(state)}</span>
      <span className="round">Rodada {c.round}</span>
      {t && (isHost || t.kind === 'player') && <button className="mini turn-end" onClick={() => dispatch({ type: 'combat', c: { op: 'next', cur: t.id } })}>{isHost ? 'Próximo' : 'Terminar turno'}</button>}
    </div>
  )
}

export default memo(TurnBanner)
