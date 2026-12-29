// Menu da mesa aberta, só do mestre: nome, liberar, exportar e apagar. A primeira mesa não esconde nem apaga.
import { useState } from 'react'
import { MAX_BOARD_NAME } from '../../table/session'
import { useDraft } from '../../ui/sheet/fields/useDraft'
import type { BoardTab } from './BoardTabs'

interface Props {
  board: BoardTab
  first: BoardTab
  x: number
  busy: boolean
  onClose: () => void
  onRename: (id: string, name: string) => void
  onOpen: (id: string, open: boolean) => void
  onRemove: (id: string) => void
  onExport: (withPlayers: boolean) => void
}

export default function BoardMenu({ board, first, x, busy, onClose, onRename, onOpen, onRemove, onExport }: Props) {
  const [step, setStep] = useState<'export' | 'remove' | null>(null)
  const [withPlayers, setWithPlayers] = useState(true)
  const name = useDraft(board.name, v => onRename(board.id, v))
  const isFirst = board.id === first.id
  return (
    <div className="win board-menu" role="dialog" aria-label="Menu da mesa" style={{ left: x }}>
      <button className="x" onClick={onClose} aria-label="Fechar">×</button>
      <h2>Mesa</h2>
      <label className="field">Nome
        <input className="board-name" value={name.shown} maxLength={MAX_BOARD_NAME} onChange={e => name.change(e.target.value)} onBlur={name.end}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      </label>
      {isFirst
        ? <p className="note">A primeira mesa fica sempre aberta pros jogadores.</p>
        : <label className="switch">Liberada pros jogadores<input type="checkbox" role="switch" className="board-open" checked={board.open} onChange={e => onOpen(board.id, e.target.checked)} /></label>}
      {!step && (
        <div className="row">
          <button className="btn primary board-export" onClick={() => setStep('export')}>Exportar</button>
          {!isFirst && <button className="btn board-remove" onClick={() => setStep('remove')}>Apagar</button>}
        </div>
      )}
      {step === 'export' && (
        <div className="win-part">
          <b>Exportar num arquivo</b>
          <label className="switch board-with">Com os personagens dos jogadores<input type="checkbox" role="switch" checked={withPlayers} onChange={e => setWithPlayers(e.target.checked)} /></label>
          <div className="row">
            <button className="btn" onClick={() => setStep(null)}>Cancelar</button>
            <button className="btn primary board-download" disabled={busy} onClick={() => { onClose(); onExport(withPlayers) }}>Baixar</button>
          </div>
        </div>
      )}
      {step === 'remove' && (
        <div className="win-part">
          <b>Apagar {board.name}?</b>
          <span>Os personagens vão pra {first.name}.</span>
          <div className="row">
            <button className="btn" onClick={() => setStep(null)}>Não</button>
            <button className="btn danger board-remove-yes" onClick={() => { onClose(); onRemove(board.id) }}>Apagar</button>
          </div>
        </div>
      )}
    </div>
  )
}
