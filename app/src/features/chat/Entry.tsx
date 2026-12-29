// Uma entrada do chat: mensagem (texto puro, o React escapa tudo) ou rolagem, com cada dado e o total.
// Rolagem da ficha traz o nome dela ("Kira · Adaga: Ataque"); teste com alvo (Call of Cthulhu) mostra se passou.
// cont: mensagem seguida da mesma pessoa, não repete o nome. small: chat reduzido, tudo numa linha.
import { formula, rolled } from '../../table/dice'
import type { LogEntry } from '../../table/types'

interface Props { e: LogEntry; mine: boolean; cont: boolean; small: boolean }

export default function Entry({ e, mine, cont, small }: Props) {
  const roll = e.kind === 'roll' ? e : null
  const check = roll?.target !== undefined && <span className={`roll-check ${roll.total <= roll.target ? 'pass' : 'fail'}`}>{roll.total <= roll.target ? 'Passou' : 'Falhou'}</span>
  const label = roll?.label && <span className="roll-card-label">{roll.label}</span>
  const text = !roll && <span className="msg-text">{e.kind === 'msg' && e.text}</span>
  const data = roll && { 'data-total': roll.total, 'data-values': roll.results.map(x => `${x.s}:${x.v}`).join(','), 'data-bonus': roll.bonus }
  return (
    <li className={`entry ${e.kind} ${cont && !small ? 'cont' : ''}`} title={new Date(e.at).toLocaleString('pt-BR')} {...data}>
      {small
        ? <><b className="who">{e.nick}</b> {text || <>{label || formula(roll!.dice, roll!.bonus)} {check}<b className="roll-total">{roll!.total}</b></>}</>
        : <>
          {!cont && <div className="entry-head"><b className="who">{e.nick}{mine && <span className="you-tag"> você</span>}</b><time>{new Date(e.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time></div>}
          {text || (
            <div className="roll-card">
              <span>{label || 'Rolagem'}<small className="roll-dice">{rolled(roll!.results, roll!.bonus)}{roll!.target ? ` · alvo ${roll!.target}` : ''}</small>{check}</span>
              <b className="roll-total">{roll!.total}</b>
            </div>
          )}
        </>}
    </li>
  )
}
