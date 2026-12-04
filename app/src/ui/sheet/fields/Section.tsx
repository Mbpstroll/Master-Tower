// Bloco de uma página da ficha: título, contador (ex: 7/20) e botão de adicionar.
import type { ReactNode } from 'react'

interface Props {
  title: string
  count?: number
  max?: number
  onAdd?: () => void // sem isso, não tem botão de adicionar
  addLabel?: string
  children: ReactNode
  className?: string
}

export default function Section({ title, count, max, onAdd, addLabel = 'Adicionar', children, className = '' }: Props) {
  const full = count !== undefined && max !== undefined && count >= max
  return (
    <section className={`sheet-section ${className}`}>
      <div className="sheet-section-head">
        <h3>{title}</h3>
        {max !== undefined && <span className="sheet-count">{count}/{max}</span>}
        {onAdd && <button className="btn sm sheet-add" disabled={full} onClick={onAdd} title={full ? 'Chegou no limite' : undefined}>+ {addLabel}</button>}
      </div>
      {children}
    </section>
  )
}
