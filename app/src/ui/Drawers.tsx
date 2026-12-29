// Gavetas da barra de cima (B-07): Biblioteca (e o Novo token, que abre dela), Mapa e Opções. No celular sobem de baixo.
// O conteúdo vem pronto do Table; quem não recebe uma gaveta (o jogador só tem Opções) não vê o botão dela.
import type { ReactNode } from 'react'
import Grip from './Grip'
import type { Pop } from './usePop'

const BUTTONS: [Pop, string, string][] = [
  ['lib', 'Biblioteca', 'M10 5C8 3.5 5.5 3 2.5 3.3v12C5.5 15 8 15.5 10 17c2-1.5 4.5-2 7.5-1.7v-12C14.5 3 12 3.5 10 5zM10 5v12'],
  ['mapa', 'Mapa', 'M2.5 5l5-2 5 2 5-2v12l-5 2-5-2-5 2zM7.5 3v12M12.5 5v12'],
  ['opcoes', 'Opções', 'M3 6h7M14 6h3M3 14h3M10 14h7M12 3.8v4.4M8 11.8v4.4'],
]

export default function Drawers({ pop, onPop, onClose, panels }: { pop: Pop | null; onPop: (p: Pop) => void; onClose: () => void; panels: Partial<Record<Pop, ReactNode>> }) {
  const body = pop && panels[pop]
  return (
    <div className="bar-pop rail" data-pop="lib novo mapa opcoes">
      {BUTTONS.filter(([id]) => panels[id]).map(([id, name, icon]) => {
        const on = pop === id || (id === 'lib' && pop === 'novo')
        return (
          <button key={id} className={`bar-btn ${on ? 'on' : ''}`} data-drawer={id} onClick={() => onPop(id)} aria-expanded={on} aria-label={name} title={name}>
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d={icon} /></svg>
          </button>
        )
      })}
      {body && <div className="win drawer"><Grip onClose={onClose} /><button className="x" onClick={onClose} aria-label="Fechar">×</button>{body}</div>}
    </div>
  )
}
