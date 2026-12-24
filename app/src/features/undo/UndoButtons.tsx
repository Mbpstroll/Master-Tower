// Desfazer e refazer o cenário (B-69), embaixo da barra. Só o mestre. Regras em table/undo.ts.
import { memo } from 'react'

interface Props { canUndo: boolean; canRedo: boolean; onUndo: (dir: 'undo' | 'redo') => void }

const ITEMS = [
  ['undo', 'Desfazer cenário (Ctrl+Z)', 'M7.5 4L3.5 8l4 4M3.5 8h8a5 5 0 010 10H7'],
  ['redo', 'Refazer cenário (Ctrl+Shift+Z)', 'M12.5 4l4 4-4 4M16.5 8h-8a5 5 0 000 10H13'],
] as const

function UndoButtons({ canUndo, canRedo, onUndo }: Props) {
  return (
    <div className="undo-col">
      {ITEMS.map(([dir, label, d]) => (
        <button key={dir} type="button" className={`undo-btn ${dir}`} disabled={!(dir === 'undo' ? canUndo : canRedo)} title={label} aria-label={label} onClick={() => onUndo(dir)}>
          <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
        </button>
      ))}
    </div>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(UndoButtons)
