// Quem está na mesa: o que a barra de cima (PeopleBar) e a lista (PeopleList) têm em comum
import type { Peer } from '../net/types'
import type { BoardTab } from '../features/boards/BoardTabs'

export interface PeopleProps {
  peers: Peer[]
  boards: BoardTab[]
  system: string
  rev: number // versão da mesa: igual em todo mundo quando está tudo certo
}

export const nameOf = (p: Peer) => String(p.presence?.nick || 'Chegando…')
export const isGm = (p: Peer) => p.presence?.role === 'mestre'
export const byArrival = (peers: Peer[]) => [...peers].sort((a, b) => (a.presence?.joinedAt || 0) - (b.presence?.joinedAt || 0))

// a presença muda a cada movimento de mouse dos outros, mas a lista só mostra quem está e o papel de cada um
const shown = (peers: Peer[]) => peers.map(p => `${p.peer}|${p.presence?.nick ?? ''}|${p.presence?.role ?? ''}|${p.presence?.joinedAt ?? 0}|${p.isMe && p.sameTab}|${p.presence?.board ?? ''}`).join(';')
export const samePeople = (a: PeopleProps, b: PeopleProps) => a.boards === b.boards && a.system === b.system && a.rev === b.rev && shown(a.peers) === shown(b.peers)
