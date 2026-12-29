// Alça das folhas que sobem de baixo no celular (no computador não aparece): tocar ou puxar pra baixo fecha.
// Com setFull a folha tem dois tamanhos: puxar pra cima abre inteira, e pra baixo reduz antes de fechar
import { useRef } from 'react'

const PULL = 24 // px: menos que isso é toque

export default function Grip({ onClose, full = false, setFull }: { onClose: () => void; full?: boolean; setFull?: (v: boolean) => void }) {
  const y = useRef(0), pulled = useRef(false)
  const label = setFull ? (full ? 'Reduzir' : 'Abrir inteiro') : 'Fechar'
  return (
    <button className="grip-bar" aria-label={label}
      onPointerDown={e => { y.current = e.clientY; pulled.current = false; e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerUp={e => {
        const d = e.clientY - y.current
        if (Math.abs(d) < PULL) return
        pulled.current = true
        if (d < 0) setFull?.(true)
        else if (full && setFull) setFull(false)
        else onClose()
      }}
      onClick={() => { if (pulled.current) pulled.current = false; else if (setFull) setFull(!full); else onClose() }} />
  )
}
