import { memo } from 'react'
import { MAX_PEOPLE } from '../table/state'
import type { Peer } from '../net/types'
import type { BoardTab } from '../features/boards/BoardTabs'
import { rendered } from '../renders'

// Quem está na mesa, em ordem de chegada. Com mais de uma mesa, mostra em qual cada um está (B-36);
// mesa que eu não recebo (escondida, pro jogador) fica sem nome
function PeopleList({ peers, isHost, boards }: { peers: Peer[]; isHost: boolean; boards: BoardTab[] }) {
  rendered('PeopleList')
  const people = [...peers].sort((a, b) => (a.presence?.joinedAt || 0) - (b.presence?.joinedAt || 0))
  const hostHere = peers.some(p => p.presence?.role === 'mestre')
  return (
    <section>
      <h2>Na mesa <span className="count">{people.length}/{MAX_PEOPLE}</span></h2>
      <ul className="people">
        {people.map(p => (
          <li key={p.peer}>
            <span className={`dot ${p.presence?.role === 'mestre' ? 'gm' : ''}`} />
            <span className="pname">{String(p.presence?.nick || 'Chegando…')}</span>
            {p.isMe && p.sameTab && <span className="you">você</span>}
            {p.presence?.role === 'mestre' && <span className="role">mestre</span>}
            {boards.length > 1 && <span className="where">{boards.find(b => b.id === (p.presence?.board ?? boards[0].id))?.name ?? ''}</span>}
          </li>
        ))}
      </ul>
      {!isHost && !hostHere && <p className="warn sm">O mestre não está na mesa. Dá pra olhar, mas os movimentos só valem com ele aqui.</p>}
    </section>
  )
}

// a presença muda a cada movimento de mouse dos outros, mas a lista só mostra quem está e o papel de cada um
const shown = (peers: Peer[]) => peers.map(p => `${p.peer}|${p.presence?.nick ?? ''}|${p.presence?.role ?? ''}|${p.presence?.joinedAt ?? 0}|${p.isMe && p.sameTab}|${p.presence?.board ?? ''}`).join(';')
export default memo(PeopleList, (a, b) => a.isHost === b.isHost && a.boards === b.boards && shown(a.peers) === shown(b.peers))
