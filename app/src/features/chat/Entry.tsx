// Uma entrada do chat: mensagem (texto puro, o React escapa tudo) ou rolagem, com cada dado e o total.
// Rolagem da ficha traz o nome dela ("Kira · Adaga: Ataque"); teste com alvo (Call of Cthulhu) mostra se passou.
// cont: mensagem seguida da mesma pessoa, não repete o nome. small: chat reduzido, tudo numa linha.
import { formula, rolled } from '../../table/dice'
import type { LogEntry, RollLogEntry } from '../../table/types'

interface Props { e: LogEntry; mine: boolean; cont: boolean; small: boolean }

const Check = ({ roll }: { roll: RollLogEntry }) => (roll.target === undefined ? null : <span className={`roll-check ${roll.total <= roll.target ? 'pass' : 'fail'}`}>{roll.total <= roll.target ? 'Passou' : 'Falhou'}</span>)

// a entrada numa linha: chat reduzido e o aviso da última mensagem no celular
export const Line = ({ e }: { e: LogEntry }) => (
  <><b className="who">{e.nick}</b> {e.kind === 'msg'
    ? <span className="msg-text">{e.text}</span>
    : <>{e.label ? <span className="roll-card-label">{e.label}</span> : formula(e.dice, e.bonus)} <Check roll={e} /><b className="roll-total">{e.total}</b></>}</>
)

export default function Entry({ e, mine, cont, small }: Props) {
  const roll = e.kind === 'roll' ? e : null
  const data = roll && { 'data-total': roll.total, 'data-values': roll.results.map(x => `${x.s}:${x.v}`).join(','), 'data-bonus': roll.bonus }
  return (
    <li className={`entry ${e.kind} ${cont && !small ? 'cont' : ''}`} title={new Date(e.at).toLocaleString('pt-BR')} {...data}>
      {small
        ? <Line e={e} />
        : <>
          {!cont && <div className="entry-head"><b className="who">{e.nick}{mine && <span className="you-tag"> você</span>}</b><time>{new Date(e.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time></div>}
          {e.kind === 'msg' ? <span className="msg-text">{e.text}</span> : (
            <div className="roll-card">
              <span>{e.label ? <span className="roll-card-label">{e.label}</span> : 'Rolagem'}<small className="roll-dice">{rolled(e.results, e.bonus)}{e.target ? ` · alvo ${e.target}` : ''}</small><Check roll={e} /></span>
              <b className="roll-total">{e.total}</b>
            </div>
          )}
        </>}
    </li>
  )
}
