// Transporte de conexão direta (WebRTC), com o PeerJS cuidando da sinalização.
// O mestre é o centro: cada jogador se conecta só nele, e o mestre repassa pros outros
// as mensagens da sala e a presença (arrasto ao vivo, nome). Nada da mesa passa por servidor:
// o servidor de sinalização só apresenta jogador e mestre, e o TURN (se configurado) só retransmite.
//
// Funciona fora do Claude (a página publicada no Claude bloqueia WebRTC). No programa do mestre (B-05)
// a sinalização e o TURN passam a ser nossos; aqui só muda a config (signalConfig e iceServers).
import Peer, { type DataConnection, type PeerOptions } from 'peerjs'
import { rid } from './ids'
import { loadFile, saveFile } from '../assets/fileStore'
import { fileLink, LinkClosed, MAX_FILE, type FileLink } from './fileLink'
import { cleanAreaDraft, cleanLiveStroke, cleanRuler, HEX } from './fx'
import type { Db, DocRef, DocSnapshot, DragPresence, Peer as RoomPeer, PeersChange, Presence, Room, RoomMessage, Runtime } from './types'
import type { Role } from '../table/types'

const FILES = 'files' // nome do canal dos arquivos
const MAX_PORTRAIT = 512 * 1024 // o maior arquivo que um jogador manda pro mestre (o retrato tem uns 30 KB)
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
  if (typeof o.board === 'string' && /^[\w-]{1,40}$/.test(o.board)) out.board = o.board
  const ruler = cleanRuler(o.ruler)
  if (ruler) out.ruler = ruler
  const stroke = cleanLiveStroke(o.stroke)
  if (stroke) out.stroke = stroke
  const areaDraft = cleanAreaDraft(o.areaDraft)
  if (areaDraft) out.areaDraft = areaDraft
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
    // o "erro desliga tudo" só vale até abrir: depois, um erro (ex: "mestre não encontrado" enquanto
    // o jogador tenta voltar) não pode derrubar a conexão de quem já está na mesa
    const onErr = (e: unknown) => { clearTimeout(timer); peer.destroy(); reject(peerError(e, role)) }
    peer.once('open', () => { clearTimeout(timer); peer.off('error', onErr); resolve(peer) })
    peer.once('error', onErr)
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
  // arquivos (B-47): o jogador abre o canal 'files' na mesma conexão. Ele só leva o que a mesa dele mostra
  let canSend: (id: string) => boolean = () => false
  const serve = (dc: RTCDataChannel) => fileLink(dc, {
    maxIn: MAX_PORTRAIT,
    read: async id => (canSend(id) ? loadFile(id) : null),
    accept: async blob => { if (!blob.type.startsWith('image/')) return false; await saveFile(blob); return true },
  })
  const sendTo = (c: DataConnection, w: Wire) => { if (c.open) try { c.send(w) } catch { /* conexão caindo */ } }
  const sendAll = (w: Wire, except?: string) => conns.forEach((c, id) => { if (id !== except) sendTo(c, w) })

  peer.on('connection', conn => {
    let link: FileLink | null = null
    conn.on('open', () => {
      conns.set(conn.peer, conn)
      // antes de mandar qualquer coisa: o jogador só abre o canal dos arquivos depois da primeira mensagem daqui.
      // Sem isso o PeerJS pegaria o canal novo como se fosse o da mesa
      conn.peerConnection.ondatachannel = ev => { if (ev.channel.label === FILES && !link) link = serve(ev.channel); else ev.channel.close() }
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
    const gone = () => { link?.close(); if (conns.get(conn.peer) !== conn) return; conns.delete(conn.peer); b.drop(conn.peer); sendAll({ t: 'bye', from: conn.peer }) }
    conn.on('close', gone)
    conn.on('error', gone)
  })
  peer.on('error', () => {}) // erro de uma conexão de jogador não derruba a mesa
  // perder a sinalização não derruba quem já está conectado; tenta voltar pra aceitar gente nova
  peer.on('disconnected', () => { setTimeout(() => { if (!peer.destroyed) peer.reconnect() }, 2000) })

  const leave = async () => { sendAll({ t: 'bye', from: me }); peer.destroy() }
  window.addEventListener('beforeunload', () => { void leave() })
  return {
    ...b.common,
    async emit(topic, data) { b.deliver(me, topic, data); sendAll({ t: 'ev', from: me, topic, data }) },
    async presence(patch) { sendAll({ t: 'pr', from: me, p: b.mergePresence(patch) }) },
    shareFiles(can) { canSend = can },
    connected: () => !peer.destroyed,
    onConnection(fn) { queueMicrotask(() => fn(true)); return () => {} },
    leave,
  }
}

// ---- jogador: uma conexão só, com o mestre ----
// Se a conexão cai (mestre saiu, recarregou a página, internet caiu), o jogador tenta voltar sozinho
// a cada RETRY_EVERY por até RETRY_FOR (3 min, pedido do Miguel). Depois desiste e a tela mostra "Reconectar".
const RETRY_EVERY = 3000
const RETRY_FOR = 3 * 60 * 1000
// teste: encurta o tempo até desistir (globalThis.__mesaNet.retryFor)
const retryFor = () => {
  const v = (globalThis as unknown as { __mesaNet?: { retryFor?: unknown } }).__mesaNet?.retryFor
  return typeof v === 'number' && v > 0 ? v : RETRY_FOR
}
const ATTEMPT_MAX = 9000 // uma tentativa lenta (internet) tem esse tempo pra abrir antes de ser trocada
const CONN_OPTS = { reliable: true, serialization: 'json' } as const

async function playerRoom(code: string): Promise<Room> {
  const peer = await openPeer(undefined, 'jogador')
  const me = peer.id
  const b = roomBase('mesa-' + code, me)
  const hostId = ID_PREFIX + code
  let conn = await new Promise<DataConnection>((resolve, reject) => {
    const c = peer.connect(hostId, CONN_OPTS)
    const onErr = (e: unknown) => { clearTimeout(timer); peer.destroy(); reject(peerError(e, 'jogador')) }
    const timer = setTimeout(() => { peer.destroy(); reject(fail('O mestre não respondeu. Pode ser a rede bloqueando a conexão direta (o retransmissor ainda não está ligado).')) }, CONNECT_TIMEOUT)
    // o erro da entrada só vale até entrar: depois, "mestre não encontrado" é normal enquanto ele está fora
    c.once('open', () => { clearTimeout(timer); peer.off('error', onErr); resolve(c) })
    peer.once('error', onErr)
  })
  // erros das tentativas de volta não derrubam nada; "mestre não encontrado" encerra a tentativa atual
  peer.on('error', e => { if (e && typeof e === 'object' && 'type' in e && e.type === 'peer-unavailable') attemptDead = true })

  let up = true
  let gaveUp = false
  const gaveUpCbs = new Set<(g: boolean) => void>()
  const setUp = (v: boolean) => {
    if (up === v) return
    up = v
    if (!v) for (const id of Object.keys(b.others)) b.drop(id) // sem o mestre, o jogador não sabe mais quem está na mesa
    b.connCbs.forEach(f => f(v))
  }
  const setGaveUp = (v: boolean) => { if (gaveUp !== v) { gaveUp = v; gaveUpCbs.forEach(f => f(v)) } }

  // liga uma conexão: só a atual (conn) conta, uma antiga que ainda mande algo é ignorada
  const wire = (c: DataConnection) => {
    let linked = false
    c.on('data', d => {
      if (c !== conn || !isWire(d)) return
      if (!linked) { linked = true; openLink(c) }
      if (d.t === 'ev' && d.from) b.deliver(d.from, d.topic, d.data)
      else if (d.t === 'pr' && d.from && d.from !== me) b.setPresence(d.from, cleanPresence(d.p))
      else if (d.t === 'bye') { b.drop(d.from); if (d.from === hostId) lost() } // o mestre fechou a mesa
    })
    c.on('close', () => { if (c === conn) lost() })
    c.on('error', () => { if (c === conn) lost() })
    // o canal de dados demora pra notar que o mestre sumiu (página fechada de repente, internet caiu);
    // o estado da conexão (ICE) percebe em poucos segundos
    const pc = c.peerConnection
    pc?.addEventListener('iceconnectionstatechange', () => {
      if (c !== conn) return
      const st = pc.iceConnectionState
      if (st === 'disconnected' || st === 'failed' || st === 'closed') lost()
      else if ((st === 'connected' || st === 'completed') && c.open) { stopRetry(); setUp(true) }
    })
  }

  // ---- arquivos (B-47) ----
  // se a conexão cai no meio, o pedido espera a volta e recomeça
  let link: FileLink | null = null
  let linkCbs: (() => void)[] = []
  function openLink(c: DataConnection) {
    link?.close()
    link = fileLink(c.peerConnection.createDataChannel(FILES), { maxIn: MAX_FILE })
    const cbs = linkCbs
    linkCbs = []
    cbs.forEach(f => f())
  }
  const withLink = async <T,>(use: (l: FileLink) => Promise<T>): Promise<T> => {
    for (;;) {
      const l = link
      if (l) try { return await use(l) } catch (e) { if (!(e instanceof LinkClosed)) throw e }
      if (link === l) await new Promise<void>(r => linkCbs.push(r))
    }
  }

  // ---- tentativas de volta ----
  let retrying = false
  let giveUpAt = 0
  let tryTimer: ReturnType<typeof setTimeout> | null = null
  let attempt: DataConnection | null = null
  let attemptAt = 0
  let attemptDead = false
  const stopRetry = () => {
    retrying = false
    if (tryTimer) { clearTimeout(tryTimer); tryTimer = null }
    if (attempt && attempt !== conn) attempt.close()
    attempt = null
  }
  const tryOnce = () => {
    tryTimer = null
    if (!retrying || peer.destroyed) return
    if (Date.now() >= giveUpAt) { stopRetry(); setGaveUp(true); return }
    if (peer.disconnected) { try { peer.reconnect() } catch { /* ainda voltando pro servidor de sinalização */ } }
    // tentativa ainda abrindo (e o servidor não disse que o mestre está fora): espera mais um pouco
    if (attempt && !attemptDead && Date.now() - attemptAt < ATTEMPT_MAX) { tryTimer = setTimeout(tryOnce, RETRY_EVERY); return }
    tryTimer = setTimeout(tryOnce, RETRY_EVERY) // a próxima já fica marcada, aconteça o que acontecer aqui
    if (attempt && attempt !== conn) attempt.close()
    // sem o servidor de sinalização o PeerJS não abre conexão (devolve nada ou dá erro): fica pra próxima
    let c: DataConnection | undefined
    try { c = peer.connect(hostId, CONN_OPTS) } catch { c = undefined }
    if (!c) { attempt = null; return }
    attempt = c; attemptAt = Date.now(); attemptDead = false
    c.on('error', () => { if (c === attempt) attemptDead = true })
    c.once('open', () => {
      if (!c) return
      if (c !== attempt || peer.destroyed) { c.close(); return }
      const old = conn
      conn = c
      attempt = null
      stopRetry()
      wire(c)
      if (old !== c) old.close()
      // o mestre esqueceu quem eu era: mando minha presença de novo (ele responde com a de todo mundo)
      send({ t: 'pr', p: b.mine() })
      setUp(true)
    })
  }
  const startRetry = () => {
    if (retrying || peer.destroyed) return
    retrying = true
    giveUpAt = Date.now() + retryFor()
    setGaveUp(false)
    tryTimer = setTimeout(tryOnce, 500)
  }
  function lost() { setUp(false); startRetry() }

  wire(conn)
  const send = (w: Wire) => { if (conn.open) try { conn.send(w) } catch { /* conexão caindo */ } }
  window.addEventListener('beforeunload', () => peer.destroy())
  return {
    ...b.common,
    files: { get: (id, onProgress) => withLink(l => l.get(id, onProgress)), send: (id, blob) => withLink(l => l.put(id, blob)) },
    async emit(topic, data) { b.deliver(me, topic, data); send({ t: 'ev', topic, data }) },
    async presence(patch) { send({ t: 'pr', p: b.mergePresence(patch) }) },
    connected: () => up,
    onConnection(fn) { b.connCbs.add(fn); queueMicrotask(() => fn(up)); return () => { b.connCbs.delete(fn) } },
    onGaveUp(fn) { gaveUpCbs.add(fn); queueMicrotask(() => fn(gaveUp)); return () => { gaveUpCbs.delete(fn) } },
    reconnect() { if (!up) { stopRetry(); startRetry() } },
    async leave() { stopRetry(); peer.destroy() },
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
// Arquivos (B-47): cada um guarda os seus no próprio navegador (assets/fileStore.ts). O que o jogador não tem ele pede
// pro mestre; o que ele envia (retrato) vai primeiro pro mestre, que passa a entregar pros outros.
export function webrtcRuntime(role: Role): Runtime {
  const id = 'd' + rid(10)
  let room: Room | null = null
  return {
    mode: 'direct',
    room: { join: async name => (room = await (role === 'mestre' ? hostRoom : playerRoom)(name.replace(/^mesa-/, ''))) },
    db: role === 'mestre' ? hostDb() : playerDb,
    user: { canEdit: async () => true, isOwner: async () => role === 'mestre', me: async () => ({ name: '' }), id: async () => id },
    assets: {
      upload: async blob => {
        const fileId = await saveFile(blob)
        await room?.files?.send(fileId, blob)
        return { id: fileId }
      },
    },
    files: {
      get: async (fileId, onProgress) => {
        const mine = await loadFile(fileId)
        if (mine) return mine
        if (!room?.files) throw new Error('arquivo que não está neste computador')
        onProgress(0)
        const blob = await room.files.get(fileId, onProgress)
        await saveFile(blob)
        return blob
      },
    },
  }
}
