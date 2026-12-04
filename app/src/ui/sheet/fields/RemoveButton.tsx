// Botão de tirar da ficha em dois cliques: o primeiro arma ("Tirar?"), o segundo confirma.
// Volta ao normal sozinho depois de alguns segundos.
import { useEffect, useState } from 'react'

export default function RemoveButton({ onRemove, label }: { onRemove: () => void; label: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <button className={`sheet-remove ${armed ? 'armed' : ''}`} aria-label={armed ? `Confirmar: tirar ${label}` : `Tirar ${label}`}
      onClick={() => (armed ? onRemove() : setArmed(true))}>
      {armed ? 'Tirar?' : '×'}
    </button>
  )
}
