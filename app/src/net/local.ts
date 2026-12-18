// Transporte de teste: imita a sala e o banco da página do Claude usando BroadcastChannel
// e localStorage, então funciona entre abas do mesmo navegador. Usado fora do Claude e nos testes.
import { netStats } from './stats'
import { rid } from './ids'
import type { Db, DocRef, DocSnapshot, Peer, PeersChange, Presence, Room, RoomMessage, Runtime } from './types'

// mensagens entre abas
type TabMsg =
  | { room: string; from: string; t: 'ev'; msg: Omit<RoomMessage, 'isMe' | 'sameTab'> }
  | { room: string; from: string; t: 'pr' | 'hi'; p: Presence }
  | { room: string; from: string; t: 'bye' }
  | { doc: string; room?: undefined }

interface LocalRoom extends Room {
  _recv(m: Extract<TabMsg, { from: string }>): void
}

export function localRuntime(): Runtime {
  const me = 'p' + rid(10)
  const bc = new BroadcastChannel('mesa-rpg-local')
  const rooms: Record<string, LocalRoom> = {}
  const docSubs: Record<string, Set<(snap: DocSnapshot<unknown>) => void>> = {}

  bc.onmessage = ({ data: m }: MessageEvent<TabMsg>) => {
    if (m.room !== undefined && rooms[m.room]) rooms[m.room]._recv(m)
    if ('doc' in m) fireDoc(m.doc)
  }

  const docKey = (p: string) => 'mesa-db:' + p
  const readDoc = (p: string): unknown => { try { const v = localStorage.getItem(docKey(p)); return v ? JSON.parse(v) : undefined } catch { return undefined } }
  const snap = (p: string): DocSnapshot<unknown> => { const d = readDoc(p); return { id: p.split('/').pop() ?? p, exists: d !== undefined, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } } }
  // teste: 'mesa-test-nosnap' simula o banco sem aviso em tempo real (como pode acontecer no Claude)
  const fireDoc = (p: string) => { try { if (localStorage.getItem('mesa-test-nosnap')) return } catch { /* ok */ } ;(docSubs[p] || []).forEach(f => f(snap(p))) }

  function makeRoom(name: string): LocalRoom {
    const handlers: Record<string, Set<(msg: RoomMessage) => void>> = {}
    const peerCbs = new Set<(ch: PeersChange) => void>()
    const others: Record<string, Peer> = {}
    let mine: Presence = {}
    const self = (): Peer => ({ peer: me, by: me, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: mine, updatedAt: Date.now() })
    const all = () => [self(), ...Object.values(others)]
    const post = (m: Record<string, unknown>) => bc.postMessage({ room: name, from: me, ...m })
    const notify = (joined: Peer[] = [], left: Peer[] = []) => { const peers = all(); peerCbs.forEach(f => f({ peers, joined, left, updated: [] })) }
    const r: LocalRoom = {
      name,
      async emit(topic, data) {
        const msg = { topic, data, peer: me, by: me, kind: 'viewer', guest: false }
        post({ t: 'ev', msg })
        ;(handlers[topic] || []).forEach(f => f({ ...msg, isMe: true, sameTab: true }))
      },
      on(topic, fn) { (handlers[topic] ||= new Set()).add(fn); return () => { handlers[topic].delete(fn) } },
      async presence(patch) {
        const next: Record<string, unknown> = { ...mine }
        for (const k in patch) { const v = patch[k as keyof Presence]; if (v === null) delete next[k]; else next[k] = v }
        mine = next as Presence
        netStats().presenceSent++
        post({ t: 'pr', p: mine })
        notify()
      },
      peers: all,
      onPeers(fn) { peerCbs.add(fn); queueMicrotask(() => fn({ peers: all(), joined: all(), left: [], updated: [] })); return () => { peerCbs.delete(fn) } },
      connected: () => true,
      onConnection(fn) { queueMicrotask(() => fn(true)); return () => {} },
      async leave() { post({ t: 'bye' }); delete rooms[name] },
      _recv(m) {
        if (m.from === me) return
        if (m.t === 'ev') (handlers[m.msg.topic] || []).forEach(f => f({ ...m.msg, isMe: false, sameTab: false }))
        else if (m.t === 'pr' || m.t === 'hi') {
          const isNew = !others[m.from]
          others[m.from] = { peer: m.from, by: m.from, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: m.p || {}, updatedAt: Date.now() }
          if (m.t === 'hi') post({ t: 'pr', p: mine })
          notify(isNew ? [others[m.from]] : [])
        } else if (m.t === 'bye') {
          const p = others[m.from]
          delete others[m.from]
          if (p) notify([], [p])
        }
      },
    }
    rooms[name] = r
    post({ t: 'hi', p: mine })
    window.addEventListener('beforeunload', () => post({ t: 'bye' }))
    return r
  }

  const db: Db = {
    doc<T>(path: string): DocRef<T> {
      return {
        path,
        async get() { return snap(path) as DocSnapshot<T> },
        async set(data) { localStorage.setItem(docKey(path), JSON.stringify(data)); bc.postMessage({ doc: path }); fireDoc(path) },
        onSnapshot(fn) {
          const f = fn as (snap: DocSnapshot<unknown>) => void
          ;(docSubs[path] ||= new Set()).add(f)
          queueMicrotask(() => f(snap(path)))
          return () => { docSubs[path].delete(f) }
        },
      }
    },
  }

  return {
    mode: 'local',
    room: { join: async name => rooms[name] || makeRoom(name) },
    db,
    user: { canEdit: async () => true, isOwner: async () => true, me: async () => ({ name: '' }), id: async () => me },
    assets: { upload: async blob => { const url = URL.createObjectURL(blob); return { id: url, url } } },
  }
}
