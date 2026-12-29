import { memo } from 'react'
import { MAX_PEOPLE } from '../table/state'
import type { Peer } from '../net/types'
import { rendered } from '../renders'
import { byArrival, isGm, nameOf, samePeople, type PeopleProps } from './people'

export const Avatar = ({ p }: { p: Peer }) => <span className={`avatar ${isGm(p) ? 'gm' : ''}`} aria-hidden>{[...nameOf(p)][0]}</span>

// Quem está na mesa, em ordem de chegada. Com mais de uma mesa, mostra em qual cada um está (B-36);
// mesa que eu não recebo (escondida, pro jogador) fica sem nome
function PeopleList({ peers, boards, system, rev }: PeopleProps) {
  rendered('PeopleList')
  return (
    <section>
      <h2>Na mesa <span className="count">{peers.length}/{MAX_PEOPLE}</span></h2>
      <ul className="people">
        {byArrival(peers).map(p => (
          <li key={p.peer}>
            <Avatar p={p} />
            <span className="who">
              <span className="pname">{nameOf(p)}</span>
              {p.isMe && p.sameTab && <span className="you">você</span>}
              <span className="role">{isGm(p) ? 'mestre' : 'jogador'}</span>
            </span>
            {boards.length > 1 && <span className="where">{boards.find(b => b.id === (p.presence?.board ?? boards[0].id))?.name ?? ''}</span>}
          </li>
        ))}
      </ul>
      {!peers.some(isGm) && <p className="gm-away"><b>Mestre</b> Fora da mesa</p>}
      <p className="note about">Sistema da mesa: <b className="system-name">{system}</b> <span className="ver">v{rev}</span></p>
    </section>
  )
}

export default memo(PeopleList, samePeople)
