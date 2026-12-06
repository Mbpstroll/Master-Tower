// Transporte de conexão direta (WebRTC), com o PeerJS cuidando da sinalização.
// O mestre é o centro: cada jogador se conecta só nele, e o mestre repassa pros outros
// as mensagens da sala e a presença (arrasto ao vivo, nome). Nada da mesa passa por servidor:
// o servidor de sinalização só apresenta jogador e mestre, e o TURN (se configurado) só retransmite.
//
// Funciona fora do Claude (a página publicada no Claude bloqueia WebRTC). No programa do mestre (B-05)
// a sinalização e o TURN passam a ser nossos; aqui só muda a config (signalConfig e iceServers).
import Peer, { type DataConnection, type PeerOptions } from 'peerjs'
import { rid } from './ids'
import { cleanRuler, HEX } from './fx'
import type { Db, DocRef, DocSnapshot, DragPresence, Peer as RoomPeer, PeersChange, Presence, Room, RoomMessage, Runtime } from './types'
import type { Role } from '../table/types'

const MAX_DRAG = 40 // no máximo tantos itens arrastados juntos na presença

// ---- config ----
export const ID_PREFIX = 'mastertower-'
const CONNECT_TIMEOUT = 12000

// Sinalização: por padrão o servidor público e gratuito do PeerJS.
// Nos testes, a página abre com ?signal=127.0.0.1:9000 e usa um servidor local.
function signalConfig(): Pick<PeerOptions, 'host' | 'port' | 'path' | 'secure'> {
  const s = new URLSearchParams(location.search).get('signal')
  const m = s?.match(/^([\w.-]+):(\d{2,5})$/)
  if (!m) return {}
  return { host: m[1], port: Number(m[2]), path: '/', secure: false }
}

// STUN descobre o endereço público de cada um. TURN é a reserva pra redes que bloqueiam a conexão
// direta (comum no 4G): entra quando VITE_TURN_URL, VITE_TURN_USER e VITE_TURN_PASS existirem no build.
function iceServers(): RTCIceServer[] {
  const list: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]
  const env = import.meta.env
  const url = env.VITE_TURN_URL as string | undefined
  if (url) list.push({ urls: url.split(','), username: env.VITE_TURN_USER as string | undefined, credential: env.VITE_TURN_PASS as string | undefined })
  return list
}

const peerOptions = (): PeerOptions => ({ ...signalConfig(), config: { iceServers: iceServers() }, debug: 0 })

// ---- mensagens entre mestre e jogadores ----
// jogador -> mestre: { t:'ev', topic, data } | { t:'pr', p }
// mestre -> jogador: { t:'ev', from, topic, data } | { t:'pr', from, p } | { t:'bye', from }
type Wire =
  | { t: 'ev'; from?: string; topic: string; data: unknown }
  | { t: 'pr'; from?: string; p: Presence }
  | { t: 'bye'; from: string }

const isWire = (d: unknown): d is Wire => {
  if (!d || typeof d !== 'object') return false
  const o = d as Record<string, unknown>
  if (o.t === 'ev') return typeof o.topic === 'string' && o.topic.length <= 20
  if (o.t === 'pr') return !!o.p && typeof o.p === 'object'
  if (o.t === 'bye') return typeof o.from === 'string'
  return false
}

// presença que chega pela rede: só os campos conhecidos, com o formato certo
function cleanPresence(p: unknown): Presence {
  const o = p && typeof p === 'object' ? (p as Record<string, unknown>) : {}
  const out: Presence = {}
  if (typeof o.nick === 'string') out.nick = o.nick.slice(0, 30)
  if (o.role === 'mestre' || o.role === 'jogador') out.role = o.role
  if (typeof o.joinedAt === 'number') out.joinedAt = o.joinedAt
  if (typeof o.color === 'string' && HEX.test(o.color)) out.color = o.color
  const ruler = cleanRuler(o.ruler)
  if (ruler) out.ruler = ruler
  if (Array.isArray(o.drag)) {
    const drag: DragPresence[] = []
    for (const it of o.drag.slice(0, MAX_DRAG)) {
      const d = it && typeof it === 'object' ? (it as Record<string, unknown>) : {}
      if ((d.k === 't' || d.k === 'a') && typeof d.id === 'string' && [d.x, d.y, d.z].every(n => typeof n === 'number' && Number.isFinite(n)))
        drag.push({ k: d.k, id: d.id.slice(0, 64), x: d.x as number, y: d.y as number, z: d.z as number })
    }
    if (drag.length) out.drag = drag
  }
  return out
}

// erro de entrada com mensagem pra mostrar na tela (o useSession mostra message quando não há code)
const fail = (message: string) => new Error(message)

function peerError(e: unknown, role: Role): Error {
  const type = e && typeof e === 'object' && 'type' in e ? String(e.type) : ''
  if (type === 'unavailable-id') return fail('Esta mesa já está aberta como mestre em outra aba ou computador. Feche a outra antes de abrir aqui.')
  if (type === 'peer-unavailable') return fail('Não achei a mesa. Confira o código e se o mestre já abriu a mesa em conexão direta.')
  if (type === 'browser-incompatible') return fail('Este navegador não aceita conexão direta (WebRTC).')
  if (role === 'mestre') return fail('Não consegui abrir a mesa na conexão direta. Confira a internet e tente de novo.')
  return fail('Não consegui conectar na mesa do mestre. Confira a internet e tente de novo.')
}

// abre o Peer e espera ele se registrar no servidor de sinalização
function openPeer(id: string | undefined, role: Role): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, peerOptions()) : new Peer(peerOptions())
    const timer = setTimeout(() => { peer.destroy(); reject(fail('O servidor de conexão não respondeu. Tente de novo em alguns segundos.')) }, CONNECT_TIMEOUT)
    peer.once('open', () => { clearTimeout(timer); resolve(peer) })
    peer.once('error', e => { clearTimeout(timer); peer.destroy(); reject(peerError(e, role)) })
  })
}

// ---- base comum da sala (handlers, presença, lista de pessoas) ----
function roomBase(name: string, me: string) {
  const handlers: Record<string, Set<(msg: RoomMessage) => void>> = {}
  const peerCbs = new Set<(ch: PeersChange) => void>()
  const connCbs = new Set<(c: boolean) => void>()
  const others: Record<string, RoomPeer> = {}
  let mine: Presence = {}
  const self = (): RoomPeer => ({ peer: me, by: me, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: mine, updatedAt: Date.now() })
  const all = () => [self(), ...Object.values(others)]
  const notify = (joined: RoomPeer[] = [], left: RoomPeer[] = []) => { const peers = all(); peerCbs.forEach(f => f({ peers, joined, left, updated: [] })) }
  const deliver = (from: string, topic: string, data: unknown) => {
    const isMe = from === me
    const msg: RoomMessage = { topic, data, peer: from, by: from, kind: 'viewer', guest: false, isMe, sameTab: isMe }
    ;(handlers[topic] || []).forEach(f => f(msg))
  }
  const setPresence = (from: string, p: Presence) => {
    const isNew = !others[from]
    others[from] = { peer: from, by: from, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: p, updatedAt: Date.now() }
    notify(isNew ? [others[from]] : [])
  }
  const drop = (from: string) => { const p = others[from]; delete others[from]; if (p) notify([], [p]) }
  const mergePresence = (patch: Partial<Record<keyof Presence, unknown>>) => {
    const next: Record<string, unknown> = { ...mine }
    for (const k in patch) { const v = patch[k as keyof Presence]; if (v === null) delete next[k]; else next[k] = v }
    mine = next as Presence
    notify()
    return mine
  }
  return {
    handlers, peerCbs, connCbs, others, all, notify, deliver, setPresence, drop, mergePresence,
    mine: () => mine,
    common: {
      name,
      on(topic: string, fn: (msg: RoomMessage) => void) { (handlers[topic] ||= new Set()).add(fn); return () => { handlers[topic].delete(fn) } },
      peers: all,
      onPeers(fn: (ch: PeersChange) => void) { peerCbs.add(fn); queueMicrotask(() => fn({ peers: all(), joined: all(), left: [], updated: [] })); return () => { peerCbs.delete(fn) } },
    },
  }
}

// ---- mestre: recebe as conexões e repassa tudo ----
async function hostRoom(code: string): Promise<Room> {
  const peer = await openPeer(ID_PREFIX + code, 'mestre')
  const me = peer.id
  const b = roomBase('mesa-' + code, me)
  const conns = new Map<string, DataConnection>()
  const sendTo = (c: DataConnection, w: Wire) => { if (c.open) try { c.send(w) } catch { /* conexão caindo */ } }
  const sendAll = (w: Wire, except?: string) => conns.forEach((c, id) => { if (id !== except) sendTo(c, w) })

  peer.on('connection', conn => {
    conn.on('open', () => {
      conns.set(conn.peer, conn)
      // quem chega recebe a presença de todo mundo que já está na mesa
      sendTo(conn, { t: 'pr', from: me, p: b.mine() })
      for (const o of Object.values(b.others)) sendTo(conn, { t: 'pr', from: o.peer, p: o.presence })
    })
    conn.on('data', d => {
      if (!isWire(d)) return
      const from = conn.peer // quem mandou é a conexão, nunca o que vem escrito na mensagem
      if (d.t === 'ev') { b.deliver(from, d.topic, d.data); sendAll({ t: 'ev', from, topic: d.topic, data: d.data }, from) }
      else if (d.t === 'pr') { const p = cleanPresence(d.p); b.setPresence(from, p); sendAll({ t: 'pr', from, p }, from) }
    })
    const gone = () => { if (conns.get(conn.peer) !== conn) return; conns.delete(conn.peer); b.drop(conn.peer); sendAll({ t: 'bye', from: conn.peer }) }
    conn.on('close', gone)
    conn.on('error', gone)
  })
  // perder a sinalização não derruba quem já está conectado; tenta voltar pra aceitar gente nova
  peer.on('disconnected', () => { setTimeout(() => { if (!peer.destroyed) peer.reconnect() }, 2000) })

  const leave = async () => { sendAll({ t: 'bye', from: me }); peer.destroy() }
  window.addEventListener('beforeunload', () => { void leave() })
  return {
    ...b.common,
    async emit(topic, data) { b.deliver(me, topic, data); sendAll({ t: 'ev', from: me, topic, data }) },
    async presence(patch) { sendAll({ t: 'pr', from: me, p: b.mergePresence(patch) }) },
    connected: () => !peer.destroyed,
    onConnection(fn) { queueMicrotask(() => fn(true)); return () => {} },
    leave,
  }
}

// ---- jogador: uma conexão só, com o mestre ----
async function playerRoom(code: string): Promise<Room> {
  const peer = await openPeer(undefined, 'jogador')
  const me = peer.id
  const b = roomBase('mesa-' + code, me)
  const conn = await new Promise<DataConnection>((resolve, reject) => {
    const c = peer.connect(ID_PREFIX + code, { reliable: true, serialization: 'json' })
    const timer = setTimeout(() => { peer.destroy(); reject(fail('O mestre não respondeu. Pode ser a rede bloqueando a conexão direta (o retransmissor ainda não está ligado).')) }, CONNECT_TIMEOUT)
    c.once('open', () => { clearTimeout(timer); resolve(c) })
    peer.once('error', e => { clearTimeout(timer); peer.destroy(); reject(peerError(e, 'jogador')) })
  })
  let up = true
  const setUp = (v: boolean) => {
    if (up === v) return
    up = v
    if (!v) for (const id of Object.keys(b.others)) b.drop(id) // sem o mestre, o jogador não sabe mais quem está na mesa
    b.connCbs.forEach(f => f(v))
  }
  const hostId = ID_PREFIX + code
  conn.on('data', d => {
    if (!isWire(d)) return
    if (d.t === 'ev' && d.from) b.deliver(d.from, d.topic, d.data)
    else if (d.t === 'pr' && d.from && d.from !== me) b.setPresence(d.from, cleanPresence(d.p))
    else if (d.t === 'bye') { b.drop(d.from); if (d.from === hostId) setUp(false) } // o mestre fechou a mesa
  })
  conn.on('close', () => setUp(false))
  conn.on('error', () => setUp(false))
  // o canal de dados demora pra notar que o mestre sumiu (página fechada de repente, internet caiu);
  // o estado da conexão (ICE) percebe em poucos segundos
  const pc = conn.peerConnection
  pc?.addEventListener('iceconnectionstatechange', () => {
    const st = pc.iceConnectionState
    if (st === 'disconnected' || st === 'failed' || st === 'closed') setUp(false)
    else if (st === 'connected' || st === 'completed') setUp(conn.open)
  })
  const send = (w: Wire) => { if (conn.open) try { conn.send(w) } catch { /* conexão caindo */ } }
  window.addEventListener('beforeunload', () => peer.destroy())
  return {
    ...b.common,
    async emit(topic, data) { b.deliver(me, topic, data); send({ t: 'ev', topic, data }) },
    async presence(patch) { send({ t: 'pr', p: b.mergePresence(patch) }) },
    connected: () => up,
    onConnection(fn) { b.connCbs.add(fn); queueMicrotask(() => fn(up)); return () => { b.connCbs.delete(fn) } },
    async leave() { peer.destroy() },
  }
}

// ---- banco ----
// Mestre: guarda a mesa no navegador dele (no programa do mestre, vai pra pasta local).
// Jogador: não tem banco; tudo chega do mestre pela conexão.
const docKey = (p: string) => 'mesa-direta:' + p
function hostDb(): Db {
  return {
    doc<T>(path: string): DocRef<T> {
      const read = (): DocSnapshot<T> => {
        let d: T | undefined
        try { const v = localStorage.getItem(docKey(path)); d = v ? (JSON.parse(v) as T) : undefined } catch { d = undefined }
        return { id: path.split('/').pop() ?? path, exists: d !== undefined, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } }
      }
      return {
        path,
        async get() { return read() },
        async set(data) { localStorage.setItem(docKey(path), JSON.stringify(data)) },
        onSnapshot() { return () => {} }, // o mestre não escuta o próprio banco
      }
    },
  }
}
const playerDb: Db = {
  doc<T>(path: string): DocRef<T> {
    return {
      path,
      async get() { return { id: path, exists: false, data: () => undefined, metadata: { fromCache: false, hasPendingWrites: false } } },
      async set() {},
      onSnapshot() { return () => {} }, // nunca avisa: o estado chega só pela conexão
    }
  },
}

// Transporte pra uma sessão: o papel decide se abre a mesa (mestre) ou conecta nela (jogador).
// assets segue o do transporte base (no modo direto, o arquivo fica só no computador de quem enviou).
export function webrtcRuntime(role: Role, base: Runtime): Runtime {
  const id = 'd' + rid(10)
  return {
    mode: 'direct',
    room: { join: name => (role === 'mestre' ? hostRoom(name.replace(/^mesa-/, '')) : playerRoom(name.replace(/^mesa-/, ''))) },
    db: role === 'mestre' ? hostDb() : playerDb,
    user: { canEdit: async () => true, isOwner: async () => role === 'mestre', me: async () => ({ name: '' }), id: async () => id },
    assets: base.assets,
  }
}
