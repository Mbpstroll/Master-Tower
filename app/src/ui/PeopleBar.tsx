// "Na mesa" na barra de cima (no celular a lista fica nas Opções): as iniciais de quem está e a janela com a lista
import { memo } from 'react'
import { MAX_PEOPLE } from '../table/state'
import PeopleList, { Avatar } from './PeopleList'
import { byArrival, samePeople, type PeopleProps } from './people'
import type { Pop } from './usePop'

interface Props extends PeopleProps { open: boolean; onPop: (p: Pop) => void; copyText: string; onCopy: () => void }

const FACES = 5 // o resto só entra na conta

function PeopleBar({ open, onPop, copyText, onCopy, ...list }: Props) {
  const n = list.peers.length
  return (
    <div className="bar-pop" data-pop="gente">
      <button className={`bar-btn people-open ${open ? 'on' : ''}`} onClick={() => onPop('gente')} aria-expanded={open} title="Na mesa" aria-label={`Na mesa: ${n} de ${MAX_PEOPLE} pessoas`}>
        <span className="faces">{byArrival(list.peers).slice(0, FACES).map(p => <Avatar key={p.peer} p={p} />)}</span>{n}/{MAX_PEOPLE}
      </button>
      <div className="win" hidden={!open}>
        <button className="x" onClick={() => onPop('gente')} aria-label="Fechar">×</button>
        <PeopleList {...list} />
        <button className="btn wide primary copy-link" onClick={onCopy}>{copyText}</button>
      </div>
    </div>
  )
}

export default memo(PeopleBar, (a, b) => a.open === b.open && a.copyText === b.copyText && samePeople(a, b))
