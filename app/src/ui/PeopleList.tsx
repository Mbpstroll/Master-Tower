import { MAX_PEOPLE } from '../table/state'
import type { Peer } from '../net/types'

// Quem está na mesa, em ordem de chegada
export default function PeopleList({ peers, isHost }: { peers: Peer[]; isHost: boolean }) {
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
          </li>
        ))}
      </ul>
      {!isHost && !hostHere && <p className="warn sm">O mestre não está na mesa. Dá pra olhar, mas os movimentos só valem com ele aqui.</p>}
    </section>
  )
}
