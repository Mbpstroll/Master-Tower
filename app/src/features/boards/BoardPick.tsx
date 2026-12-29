// Mesa onde o jogador está, na barra do celular. Com mais de uma liberada, tocar no nome abre a lista (no computador são as abas)
import { memo } from 'react'
import Grip from '../../ui/Grip'
import type { Pop } from '../../ui/usePop'
import type { BoardTab } from './BoardTabs'

interface Props { boards: BoardTab[]; current: string | undefined; pop: Pop | null; onPop: (p: Pop) => void; onClose: () => void; onPick: (id: string) => void }

function BoardPick({ boards, current, pop, onPop, onClose, onPick }: Props) {
  const cur = boards.find(b => b.id === current) ?? boards[0]
  if (boards.length < 2) return <h1 className="board-name">{cur?.name}</h1>
  return (
    <div className="bar-pop board-pick" data-pop="mesa">
      <button className="board-name" onClick={() => onPop('mesa')} aria-expanded={pop === 'mesa'} aria-label={`${cur.name}, trocar de mesa`}>
        <span>{cur.name}</span><svg viewBox="0 0 18 18" width="14" height="14" aria-hidden><path d="M4 7l5 5 5-5" /></svg>
      </button>
      {pop === 'mesa' && (
        <div className="win">
          <Grip onClose={onClose} />
          <button className="x" onClick={onClose} aria-label="Fechar">×</button>
          <h2>Mesas</h2>
          {boards.map(b => <button key={b.id} className={`btn wide ${b.id === cur.id ? 'primary' : ''}`} aria-pressed={b.id === cur.id} data-board={b.id} onClick={() => { onClose(); if (b.id !== cur.id) onPick(b.id) }}>{b.name}</button>)}
        </div>
      )}
    </div>
  )
}

export default memo(BoardPick)
