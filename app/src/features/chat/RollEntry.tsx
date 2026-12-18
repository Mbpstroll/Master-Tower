// Uma rolagem no chat: nome em cima, cartão com a fórmula à esquerda e o total à direita.
// Aberta, mostra cada dado (na cor do dado) e o bônus.
// Rolagem da ficha: o nome da rolagem ("Kira · Adaga: Ataque") vira o título e a fórmula fica embaixo.
// Teste com alvo (Call of Cthulhu): mostra se passou.
import { formula } from '../../table/dice'
import { timeAgo } from './timeAgo'
import type { RollLogEntry } from '../../table/types'

interface Props {
  e: RollLogEntry
  mine: boolean
  open: boolean
  onToggle: () => void
  now: number
}

export default function RollEntry({ e, mine, open, onToggle, now }: Props) {
  const values = e.results.map(x => `${x.s}:${x.v}`).join(',')
  return (
    <li className={`entry roll ${mine ? 'mine' : ''}`} data-total={e.total} data-values={values} data-bonus={e.bonus}>
      <div className="who">{e.nick}{mine && <span className="you-tag"> · você</span>}</div>
      <button className={`roll-card ${open ? 'open' : ''}`} onClick={onToggle} aria-expanded={open}>
        <span className="roll-card-main">
          {e.label && <span className="roll-card-label">{e.label}</span>}
          <span className={e.label ? 'roll-card-formula' : 'roll-card-title'}>{formula(e.dice, e.bonus)}{e.target ? ` · alvo ${e.target}` : ''}</span>
          {e.target !== undefined && <span className={`roll-check ${e.total <= e.target ? 'pass' : 'fail'}`}>{e.total <= e.target ? 'Passou' : 'Falhou'}</span>}
          {open && (
            <span className="breakdown">
              {e.results.map((r, i) => (
                <span key={i} className="bk">
                  {i > 0 && <span className="plus">+</span>}
                  <span className={`chip d${r.s}`} title={`d${r.s}`}>{r.v}</span>
                </span>
              ))}
              {e.bonus !== 0 && <span className="bk"><span className="plus">{e.bonus > 0 ? '+' : '−'}</span><span className="bonus-v">{Math.abs(e.bonus)}</span></span>}
            </span>
          )}
        </span>
        <span className="roll-card-total">{e.total}</span>
      </button>
      <div className="when">{timeAgo(e.at, now)}</div>
    </li>
  )
}
