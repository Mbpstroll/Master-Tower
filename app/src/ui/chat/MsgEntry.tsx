// Uma mensagem de texto no chat (B-22): nome na cor da pessoa, texto puro (o React escapa tudo) e a hora.
// Mensagens seguidas da mesma pessoa (até 2 min de diferença) não repetem o nome.
import { personColor } from '../../net/fx'
import { timeAgo } from './timeAgo'
import type { MsgLogEntry } from '../../table/types'

interface Props {
  e: MsgLogEntry
  mine: boolean
  showName: boolean
  now: number
}

export default function MsgEntry({ e, mine, showName, now }: Props) {
  return (
    <li className={`entry msg ${mine ? 'mine' : ''} ${showName ? '' : 'cont'}`}>
      {showName && <div className="who"><span style={{ color: personColor(e.nick) }}>{e.nick}</span>{mine && <span className="you-tag"> · você</span>}</div>}
      <div className="msg-bubble" title={new Date(e.at).toLocaleString('pt-BR')}>
        <p className="msg-text">{e.text}</p>
        <span className="msg-when">{timeAgo(e.at, now)}</span>
      </div>
    </li>
  )
}
