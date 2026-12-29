// Sessão da mesa: entrar, sair e manter todo mundo com o mesmo estado.
//
// Modelo: o mestre é a autoridade. Ele guarda o estado, aplica as ações (table/actions.ts),
// manda pela sala só a ação aplicada (cada jogador aplica na cópia dele) e salva no banco.
// A mesa inteira só vai quando alguém entra, quando um jogador pede (perdeu uma ação),
// quando a ação é grande demais pra uma mensagem, e de tempos em tempos como segurança.
// O jogador só pede ações ao mestre.
//
// Mensagens na sala (nomes fixos, a página publicada depende deles; formato em net/types.ts WireMessages):
//   'move'  jogador -> mestre  { id, x, y, z }        pedido pra mover token
//   'patch' jogador -> mestre  { id, patch }          pedido pra editar token
//   'roll'  jogador -> mestre  { rid, nick, dice, bonus, label?, target? }  pedido de rolagem (o mestre sorteia)
//   'sheet' jogador -> mestre  { tokenId, op }        pedido de mudança na ficha (src/sheet)
//   'say'   jogador -> mestre  { id, text }           mensagem de texto do chat (B-22); o mestre põe nome e hora
//   'music' jogador -> mestre  { m }                  música (B-04): set, play, pause, seek, loop, stop; o mestre põe nome e hora
//   'time'  jogador -> mestre  { q, t }               "que horas são aí?" (acerto de relógio pra música, B-04)
//   'clock' mestre -> todos    { q, t, h }            resposta: h = relógio do mestre (só quem perguntou usa)
//   'draw'  jogador -> mestre  { type, ... }          desenho e área (B-28, B-29): addStroke, eraseStroke, addArea, removeArea
//   'sync'  jogador -> mestre  { rev }                "me manda a mesa inteira" (pulou uma versão)
//   'act'   mestre -> todos    { rev, a }             ação aplicada, que gerou a versão rev (B-44)
//   'st'    mestre -> todos    { rev, i, n, part }    estado em pedaços (limite de 4 KB por mensagem)
//   'ping'  qualquer um -> todos { x, y, z }        sinal pulsando (B-27), passageiro
//   'knock' qualquer um -> todos { d, x, z }        tentou abrir porta trancada (B-55): ela treme, passageiro
//   'look'  mestre -> todos    { p, t }             "olhem pra cá": câmera do mestre (B-31), passageiro
// Presença: { nick, role, joinedAt, color, drag, ruler } (drag e ruler = ao vivo, só visual)
//
// Várias mesas (B-36): o estado guardado e mandado é a sessão inteira (table/session.ts); o jogador recebe só as
// mesas liberadas. A tela recebe `state` = a mesa onde a pessoa está, vista por dentro (sessão + essa mesa).
// Toda ação sai daqui com a mesa dela (b).
import { setFileSource } from '../assets/src'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MAX_PEOPLE, STATE_VERSION } from '../table/state'
import { cleanAction, parseSession } from '../table/validate'
import { isOpen, playerView, shownDrag, tokenShown } from '../table/fog'
import { applySession, boardOf, boardView, defaultSession, normalizeSession, playerSession, sessionForPlayers } from '../table/session'
import { openingAt } from '../table/openings'
import { record, takeStep, type History } from '../table/undo'
import { canDoSession } from '../table/permissions'
import { resolveRoll } from '../table/dice'
import type { Action, Pos, Role, SessionState, WallEdge } from '../table/types'
import type { SystemId } from '../system'
import type { AreaDraft, DocRef, DragPresence, Peer, Presence, Room, RulerPresence, Runtime, WireMessages } from './types'
import { ID_PREFIX, webrtcRuntime } from './webrtc'
import { colorOf, KNOCK_GAP, KnockSchema, LookSchema, PING_GAP, PingSchema, personColor } from './fx'
import { ActSchema, fromWire, PLAYER_TOPICS, StateChunkSchema, toWire } from './wire'
import { answerClock, askClock } from './clock'
import { netStats } from './stats'

const CHUNK = 1000
const ACT_MAX = 3000 // ação maior que isso (ex: anotações longas) vai como mesa inteira
const KEEP_EVERY = 30000 // reenvio de segurança da mesa inteira
const PRESENCE_MS = 40 // presença ao vivo: até 25 por segundo (mais que isso ninguém vê)
const FRAME_MS = 16 // lista de pessoas: uma atualização por quadro da tela
const SYNC_GAP = 1500 // jogador pede a mesa inteira no máximo uma vez nesse intervalo

const SAY_MAX = 5, SAY_WINDOW = 5000 // mais de 5 mensagens em 5 s da mesma pessoa: o mestre ignora (B-22)

const errCode = (e: unknown): string | undefined =>
  e && typeof e === 'object' && 'code' in e && typeof e.code === 'string' ? e.code : undefined
const errMessage = (e: unknown): string | undefined => (e instanceof Error ? e.message : undefined)

export type Phase = 'lobby' | 'joining' | 'table'

export function useSession(baseRt: Runtime) {
  const [phase, setPhase] = useState<Phase>('lobby')
  const [error, setError] = useState<string | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [session, setSession] = useState<SessionState | null>(null)
  const [board, setBoardId] = useState<string | undefined>(undefined) // mesa onde estou (undefined = a primeira)
  const [peers, setPeers] = useState<Peer[]>([])
  const [connected, setConnected] = useState(true)
  const [gaveUp, setGaveUp] = useState(false) // jogador na conexão direta desistiu de voltar sozinho (mostra "Reconectar")
  const [saveErr, setSaveErr] = useState<string | null>(null)
  const [rev, setRev] = useState(0)
  const [rt, setRt] = useState(baseRt) // o transporte desta sessão
  const [direct, setDirect] = useState(false) // conexão direta (WebRTC) ou o transporte padrão

  const roomRef = useRef<Room | null>(null)
  const docRef = useRef<DocRef<SessionState> | null>(null)
  const stateRef = useRef<SessionState | null>(null)
  const boardRef = useRef<string | undefined>(undefined)
  const roleRef = useRef<Role | null>(null)
  const nickRef = useRef('')
  const codeRef = useRef('')
  const directRef = useRef(false)
  const cleanup = useRef<(() => void)[]>([])
  const attempt = useRef(0) // muda a cada entrada e saída: a entrada cancelada no "Voltar" percebe e desiste
  const saver = useRef<{ busy: boolean; dirty: boolean; timer: ReturnType<typeof setTimeout> | null }>({ busy: false, dirty: false, timer: null })
  const caster = useRef<{ timer: ReturnType<typeof setTimeout> | null; last: number }>({ timer: null, last: 0 })
  // desfazer do cenário (B-69), só no mestre: a ref vale na hora, o estado é pros botões
  const history = useRef<History>({})
  const [steps, setSteps] = useState<History>({})
  const keepSteps = useCallback((h: History) => { history.current = h; setSteps(h) }, [])
  const clockOffset = useRef(0) // hora do mestre - hora daqui, em ms (B-04); no mestre é sempre 0

  // a mesa onde estou, vista por dentro. Se ela sumiu (o mestre escondeu ou apagou), volto pra primeira
  const viewOf = (s: SessionState) => boardView(s, boardRef.current) ?? boardView(s)!
  const store = useCallback((s: SessionState) => {
    if (!boardOf(s, boardRef.current)) { boardRef.current = undefined; setBoardId(undefined) }
    stateRef.current = s; setSession(s)
    const ns = netStats(); ns.session = s; ns.state = viewOf(s) // testes
  }, [])
  const state = useMemo(() => (session ? boardView(session, board) ?? boardView(session)! : null), [session, board])
  // ---- mesa onde estou (B-36) ----
  const firstId = session?.boards[0]?.id
  const myBoard = board ?? firstId // id da mesa onde estou
  const boardRefId = () => boardRef.current ?? stateRef.current?.boards[0]?.id
  // é da mesa onde estou? (mensagem ou presença sem mesa = a primeira)
  const isHere = useCallback((b: unknown) => (typeof b === 'string' ? b : stateRef.current?.boards[0]?.id) === boardRefId(), [])
  // quem está em outra mesa continua na lista de pessoas, mas o que ele faz ao vivo (arrasto, régua, desenho, área) não aparece aqui
  const shownPeers = useMemo(() => peers.map(p => {
    const pr = p.presence
    if (!pr || (pr.board ?? firstId) === myBoard) return p
    return { ...p, presence: { ...pr, drag: null, ruler: null, stroke: null, areaDraft: null } }
  }), [peers, firstId, myBoard])

  // a mensagem veio do mestre? (conexão direta: a própria conexão dele; página do Claude e abas: quem está na sala como mestre)
  const fromHost = useCallback((room: Room, peer: string) => (directRef.current ? peer === ID_PREFIX + codeRef.current
    : room.peers().some(x => x.peer === peer && x.presence?.role === 'mestre')), [])

  // ---- mestre: grava no banco, uma escrita por vez ----
  const flush = useCallback(async () => {
    const s = saver.current
    if (s.busy) { s.dirty = true; return }
    const doc = docRef.current, st = stateRef.current
    if (!doc || !st) return
    s.busy = true
    try { await doc.set(st); setSaveErr(null) }
    catch (e) { setSaveErr(errCode(e) === 'quota_exceeded' ? 'O espaço de dados da mesa acabou.' : 'Não consegui salvar a mesa agora. Tentando de novo na próxima mudança.') }
    s.busy = false
    if (s.dirty) { s.dirty = false; flush() }
  }, [])
  const scheduleSave = useCallback(() => {
    if (saver.current.timer) clearTimeout(saver.current.timer)
    saver.current.timer = setTimeout(flush, 150)
  }, [flush])

  // ---- mestre: manda o estado inteiro pela sala, em pedaços ----
  const broadcast = useCallback(() => {
    const room = roomRef.current, st = stateRef.current
    if (!room || !st) return
    const json = JSON.stringify(playerSession(st)) // só as mesas liberadas e, com a névoa, só o que está revelado (B-30)
    const parts: string[] = []
    for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK))
    parts.forEach((part, i) => {
      const msg: WireMessages['st'] = { rev: st.rev, i, n: parts.length, part }
      room.emit('st', msg).catch(() => {})
    })
    const ns = netStats(); ns.stBytes += json.length; ns.stCount++
    caster.current.last = Date.now()
  }, [])
  const scheduleCast = useCallback(() => {
    const c = caster.current
    if (c.timer) return
    const wait = Math.max(40, 200 - (Date.now() - c.last))
    c.timer = setTimeout(() => { c.timer = null; broadcast() }, wait)
  }, [broadcast])

  // ---- mestre: aplica uma ação; cada mudança real ganha um número de versão ----
  const hostApply = useCallback((action: Action) => {
    if (action.type === 'roll' && !('results' in action)) action = resolveRoll(action)
    if (action.type === 'say' && !action.at) action = { ...action, at: Date.now() } // hora da mensagem: a do mestre
    if (action.type === 'music' && !action.at) action = { ...action, at: Date.now() } // hora da música: a do mestre
    const cur = stateRef.current
    if (!cur) return
    // iniciativa de inimigo coberto: o chat é de todos, então vai sem o nome dele
    const where = boardView(cur, action.b)
    const init = action.type === 'roll' && action.init ? where?.tokens.find(t => t.id === (action as { init?: string }).init) : undefined
    if (action.type === 'roll' && init && where && !tokenShown(where.fog, init)) action = { ...action, label: 'Iniciativa' }
    const next = applySession(cur, action)
    if (next === cur) return
    const withRev = { ...next, rev: (cur.rev || 0) + 1 }
    if (action.type !== 'restore') keepSteps(record(history.current, cur, withRev, action, Date.now()))
    store(withRev)
    setRev(withRev.rev)
    // manda só a ação (já sorteada e com o nome certo); se for grande demais (ou mexeu nas mesas), a sessão inteira
    const room = roomRef.current
    const out = sessionForPlayers(cur, withRev, action)
    const msg: WireMessages['act'] | null = out && { rev: withRev.rev, a: out }
    const json = msg ? JSON.stringify(msg) : ''
    if (room && msg && json.length <= ACT_MAX) {
      room.emit('act', msg).catch(() => {})
      const ns = netStats(); ns.actBytes += json.length; ns.actCount++
    } else scheduleCast()
    scheduleSave()
  }, [scheduleSave, scheduleCast, store, keepSteps])

  const leave = useCallback(async () => {
    attempt.current++
    cleanup.current.forEach(f => { try { f() } catch { /* ok */ } })
    cleanup.current = []
    if (saver.current.timer) { clearTimeout(saver.current.timer); await flush() }
    await roomRef.current?.leave().catch(() => {})
    roomRef.current = null
    setSession(null); stateRef.current = null; boardRef.current = undefined; setBoardId(undefined)
    setPeers([]); setRole(null); roleRef.current = null; setCode(null); setPhase('lobby')
  }, [flush])

  // ---- entrar como mestre: carrega a mesa salva (ou cria), escuta pedidos dos jogadores ----
  // system: sistema escolhido na tela de entrada (só vale pra mesa nova; mesa retomada mantém o dela)
  const startHost = useCallback(async (room: Room, doc: DocRef<SessionState>, system: SystemId | undefined, gone: () => boolean) => {
    const snap = await doc.get()
    if (gone()) return
    const loaded = snap.exists ? snap.data() : undefined
    const s: SessionState = loaded && loaded.v === STATE_VERSION ? normalizeSession(JSON.parse(JSON.stringify(loaded))) : defaultSession(system)
    s.rev = s.rev || 0
    store(s); setRev(s.rev)
    if (!loaded) scheduleSave()
    // arquivo só sai pra quem pode ver ele: mesa escondida e inimigo na névoa ficam de fora (B-47)
    room.shareFiles?.(id => !!stateRef.current && JSON.stringify(playerSession(stateRef.current)).includes(`"${id}"`))
    cleanup.current.push(room.onPeers(ch => { if (ch.joined.some(p => !(p.isMe && p.sameTab))) scheduleCast() }))
    // reenvio lento de segurança, caso alguma mensagem se perca sem o jogador perceber
    const keep = setInterval(() => { if (room.peers().length > 1) broadcast() }, KEEP_EVERY)
    cleanup.current.push(() => clearInterval(keep))
    // jogador que pulou uma versão pede a mesa inteira
    cleanup.current.push(room.on('sync', msg => { if (!(msg.isMe && msg.sameTab)) scheduleCast() }))
    // acerto de relógio (B-04): responde na hora com o relógio daqui
    cleanup.current.push(answerClock(room))
    const said = new Map<string, number[]>() // peer -> horas das últimas mensagens (limite de mensagens seguidas)
    for (const topic of PLAYER_TOPICS) {
      cleanup.current.push(room.on(topic, msg => {
        if (msg.isMe && msg.sameTab) return // a minha própria mensagem (o mestre aplica direto)
        const action = cleanAction(fromWire(topic, msg.data))
        if (!action) return
        // nome de quem rolou: o da presença de quem mandou, se existir
        if (action.type === 'roll') {
          const who = room.peers().find(p => p.peer === msg.peer)?.presence?.nick
          if (typeof who === 'string' && who.trim()) action.nick = who.trim().slice(0, 30)
        }
        // dono do traço (limite de 10 por pessoa): o nome de quem mandou, nunca o que veio no pedido
        if (action.type === 'addStroke') {
          const who = room.peers().find(p => p.peer === msg.peer)?.presence?.nick
          action.stroke = { ...action.stroke, by: typeof who === 'string' && who.trim() ? who.trim().slice(0, 30) : 'peer:' + msg.peer.slice(0, 24) }
        }
        // música: nome de quem mexeu
        if (action.type === 'music') {
          const who = room.peers().find(p => p.peer === msg.peer)?.presence?.nick
          action.by = typeof who === 'string' && who.trim() ? who.trim().slice(0, 30) : 'Sem nome'
        }
        // mensagem: nome de quem mandou e limite de 5 em 5 s por pessoa
        if (action.type === 'say') {
          const now = Date.now(), recent = (said.get(msg.peer) ?? []).filter(t => now - t < SAY_WINDOW)
          if (recent.length >= SAY_MAX) return
          said.set(msg.peer, [...recent, now])
          const who = room.peers().find(p => p.peer === msg.peer)?.presence?.nick
          action.nick = typeof who === 'string' && who.trim() ? who.trim().slice(0, 30) : 'Sem nome'
        }
        if (canDoSession('jogador', action, stateRef.current)) hostApply(action)
      }))
    }
  }, [scheduleSave, scheduleCast, broadcast, hostApply, store])

  // ---- entrar como jogador: recebe o estado do mestre (sala) e do banco (reserva) ----
  const startPlayer = useCallback((room: Room, doc: DocRef<SessionState>) => {
    let gotFirst = false
    const timer = setTimeout(() => { if (!gotFirst) setError('A mesa está demorando pra carregar. Confira o código ou se o mestre já abriu a mesa.') }, 10000)
    cleanup.current.push(() => clearTimeout(timer))
    const lastRev = { v: -1 }
    let lastSync = 0
    const askSync = () => {
      if (Date.now() - lastSync < SYNC_GAP) return
      lastSync = Date.now()
      netStats().syncs++
      const msg: WireMessages['sync'] = { rev: lastRev.v }
      room.emit('sync', msg).catch(() => {})
    }
    const apply = (full: SessionState) => {
      // o mestre já manda só o que o jogador pode ver; o banco (página do Claude e abas) guarda a sessão inteira
      const d = playerSession(full), r = typeof d?.rev === 'number' ? d.rev : 0
      if (r < lastRev.v) return
      lastRev.v = r
      gotFirst = true; clearTimeout(timer)
      store(d); setRev(r); setError(null)
    }
    // acerto de relógio (B-04): pergunta a hora pro mestre (net/clock.ts)
    const clock = askClock(room, peer => fromHost(room, peer), off => {
      clockOffset.current = off
      netStats().clock = off // testes conferem o acerto
    })
    cleanup.current.push(clock.stop)

    // voltou a falar com o mestre depois de cair: a mesa dele é a que vale, mesmo com versão menor
    // (ele pode ter recarregado de um salvamento um pouco anterior), e peço a mesa inteira na hora
    let wasDown = false
    cleanup.current.push(room.onConnection(c => {
      if (!c) { wasDown = true; return }
      if (!wasDown) return
      wasDown = false
      lastRev.v = -1; lastSync = 0
      askSync()
      clock.restart() // o mestre pode ter voltado em outro computador: acerta o relógio de novo
    }))
    // ação do mestre: aplica na cópia daqui se for exatamente a próxima versão
    cleanup.current.push(room.on('act', msg => {
      const parsed = ActSchema.safeParse(msg.data)
      if (!parsed.success) return
      const { rev: r, a } = parsed.data
      const ns = netStats()
      if (ns.dropNextAct) { ns.dropNextAct = false; return } // teste: finge que essa mensagem se perdeu
      const cur = stateRef.current
      if (!cur || r <= lastRev.v) return // ainda sem mesa (vem inteira) ou já tenho essa versão
      if (r !== lastRev.v + 1) { askSync(); return } // pulei alguma: peço a mesa inteira
      let next: SessionState | null = null
      try { next = parseSession({ ...applySession(cur, a as unknown as Action), rev: r }) } catch { next = null }
      if (next) apply(next)
      else askSync() // ação estranha ou que não deu pra aplicar: confia na mesa inteira
    }))
    const bufs: Record<number, { n: number; parts: string[]; got: number }> = {}
    cleanup.current.push(room.on('st', msg => {
      const parsed = StateChunkSchema.safeParse(msg.data)
      if (!parsed.success) return
      const d = parsed.data
      if (d.rev < lastRev.v) return
      const b = (bufs[d.rev] ||= { n: d.n, parts: [], got: 0 })
      if (b.parts[d.i] === undefined) { b.parts[d.i] = d.part; b.got++ }
      if (b.got === b.n) {
        delete bufs[d.rev]
        for (const k of Object.keys(bufs)) if (+k < d.rev) delete bufs[+k]
        try {
          const st = parseSession(JSON.parse(b.parts.join('')))
          if (st) apply(st)
        } catch { /* pedaço corrompido, espera o próximo */ }
      }
    }))
    cleanup.current.push(doc.onSnapshot(snap => {
      const raw = snap.exists ? snap.data() : undefined
      const data = raw === undefined ? null : parseSession(raw)
      if (data) apply(data)
      else if (raw !== undefined) return // existe, mas veio mal formado: espera a próxima
      else if (!gotFirst && !snap.metadata.fromCache) leave().then(() => setError('Ainda não existe mesa com esse código. Confira com o mestre.'))
    }, () => setError('Perdi a conexão com a mesa. Recarregue a página.')))
    // limite de pessoas: quem chegou por último sai
    const t2 = setTimeout(() => {
      const list = [...room.peers()].sort((a, b) => (a.presence?.joinedAt || 0) - (b.presence?.joinedAt || 0))
      const idx = list.findIndex(p => p.isMe && p.sameTab)
      if (idx >= MAX_PEOPLE) leave().then(() => setError(`A mesa já está com ${MAX_PEOPLE} pessoas.`))
    }, 2500)
    cleanup.current.push(() => clearTimeout(t2))
  }, [leave, fromHost, store])

  // direct: conexão direta (WebRTC) em vez do transporte padrão (página do Claude ou abas)
  const start = useCallback(async (asRole: Role, theCode: string, nick: string, system?: SystemId, useDirect = false) => {
    const mine = ++attempt.current, gone = () => mine !== attempt.current
    setPhase('joining'); setError(null); setCode(theCode); keepSteps({})
    try {
      const rt = useDirect ? webrtcRuntime(asRole) : baseRt
      setRt(rt); setDirect(useDirect); setFileSource(rt.files?.get ?? null)
      netStats().getFile = rt.files && (id => rt.files!.get(id, () => {}).then(b => b.size)) // teste: pedir um arquivo qualquer
      if (!rt.room || !rt.db) throw new Error('Esta visualização não tem acesso à sala em tempo real. Abra a página logado no Claude.')
      const room = await rt.room.join('mesa-' + theCode)
      if (gone()) { await room.leave(); return }
      roomRef.current = room
      // teste: manda qualquer mensagem pela sala (simula alguém mandando o que não devia, ex: 'look' de jogador)
      netStats().emit = (topic, data) => { room.emit(topic, data).catch(() => {}) }
      nickRef.current = (nick || 'Sem nome').slice(0, 30)
      await room.presence({ nick: nickRef.current, role: asRole, joinedAt: Date.now(), color: personColor(nickRef.current) })
      if (gone()) return
      // a lista de pessoas muda a cada movimento de mouse dos outros: a tela recebe no máximo uma por quadro
      let peersT: ReturnType<typeof setTimeout> | null = null
      cleanup.current.push(room.onPeers(() => { peersT ??= setTimeout(() => { peersT = null; setPeers(room.peers()) }, FRAME_MS) }))
      cleanup.current.push(() => { if (peersT) clearTimeout(peersT) })
      cleanup.current.push(room.onConnection(c => setConnected(c)))
      if (room.onGaveUp) cleanup.current.push(room.onGaveUp(g => setGaveUp(g)))
      const doc = rt.db.doc<SessionState>('mesas/' + theCode)
      docRef.current = doc
      if (asRole === 'mestre') await startHost(room, doc, system, gone)
      else startPlayer(room, doc)
      if (gone()) return
      roleRef.current = asRole
      codeRef.current = theCode; directRef.current = useDirect
      setRole(asRole); setPhase('table')
    } catch (e) {
      if (gone()) return
      roomRef.current?.leave().catch(() => {})
      roomRef.current = null
      const message = errMessage(e)
      setError(message && !errCode(e) ? message : 'Não consegui entrar na mesa. Tente de novo em alguns segundos.')
      setCode(null); setPhase('lobby')
    }
  }, [baseRt, startHost, startPlayer, keepSteps])

  useEffect(() => () => { cleanup.current.forEach(f => { try { f() } catch { /* ok */ } }) }, [])

  // ---- a porta única pra mudar a mesa: o mestre aplica, o jogador pede ----
  // desfazer e refazer o cenário da mesa onde o mestre está (B-69)
  const undo = useCallback((dir: 'undo' | 'redo') => {
    const b = boardRef.current ?? stateRef.current?.boards[0]?.id
    const step = roleRef.current === 'mestre' && b ? takeStep(history.current, b, dir) : null
    if (!step) return
    keepSteps(step.history)
    hostApply({ type: 'restore', b, set: step.set })
  }, [hostApply, keepSteps])
  const dispatch = useCallback((action: Action) => {
    if (action.type === 'roll' || action.type === 'say') action = { ...action, nick: nickRef.current }
    if (action.type === 'music') action = { ...action, by: nickRef.current.trim().slice(0, 30) || 'Sem nome' }
    if (action.type === 'addStroke') action = { ...action, stroke: { ...action.stroke, by: nickRef.current.trim().slice(0, 30) } }
    if (action.b === undefined && boardRef.current !== undefined) action = { ...action, b: boardRef.current } // a mesa onde estou
    const r = roleRef.current
    if (!r || !canDoSession(r, action, stateRef.current)) return
    if (r === 'mestre') { hostApply(action); return }
    const wire = toWire(action)
    if (wire) roomRef.current?.emit(wire[0], wire[1]).catch(() => {})
  }, [hostApply])

  // arrasto ao vivo (só visual, vai na presença)
  // com a névoa, o mestre não mostra o que faz na parte coberta (o ping mostra: é de propósito)
  const here = useCallback(() => (stateRef.current ? viewOf(stateRef.current) : null), [])
  // mestre numa mesa escondida (B-36): nada do que ele faz ao vivo sai pros jogadores
  const inHidden = useCallback(() => roleRef.current === 'mestre' && !!stateRef.current && !boardOf(stateRef.current, boardRefId())?.open, [])
  const hides = useCallback((p: { x: number; z: number } | undefined) => { const v = here(); return inHidden() || (roleRef.current === 'mestre' && !!p && !!v && !isOpen(v.fog, p)) }, [here, inHidden])
  // presença ao vivo (arrasto, régua, desenho): no máximo uma a cada PRESENCE_MS, sempre com o último valor.
  // Fim (null) vai na hora, pra chegar antes de qualquer coisa que venha depois
  const pres = useRef<{ patch: Partial<Presence> | null; last: number; timer: ReturnType<typeof setTimeout> | null }>({ patch: null, last: 0, timer: null })
  const sendPresence = useCallback((patch: Partial<Presence>) => {
    const p = pres.current
    p.patch = { ...p.patch, ...patch }
    const send = () => {
      if (p.timer) { clearTimeout(p.timer); p.timer = null }
      const out = p.patch
      p.patch = null; p.last = Date.now()
      if (out) roomRef.current?.presence(out).catch(() => {})
    }
    const wait = PRESENCE_MS - (Date.now() - p.last)
    if (Object.values(patch).includes(null) || wait <= 0) send()
    else p.timer ??= setTimeout(send, wait)
  }, [])
  const setDrag = useCallback((d: DragPresence[] | null) => {
    const v = here()
    if (d && roleRef.current === 'mestre' && v) d = inHidden() ? null : shownDrag(v, d)
    sendPresence({ drag: d?.length ? d : null })
  }, [sendPresence, here, inHidden])

  // trocar de mesa: some o que eu fazia ao vivo na mesa de antes
  const setBoard = useCallback((b: string) => {
    if (!stateRef.current || !boardOf(stateRef.current, b) || b === boardRefId()) return
    boardRef.current = b; setBoardId(b)
    netStats().state = viewOf(stateRef.current)
    sendPresence({ board: b, drag: null, ruler: null, stroke: null, areaDraft: null })
  }, [sendPresence])

  // ---- passageiros: régua (presença), ping e câmera do mestre (mensagens) ----
  const setRuler = useCallback((r: RulerPresence | null) => { sendPresence({ ruler: hides(r?.a) ? null : r }) }, [hides, sendPresence])
  // desenho e área ao vivo (B-28, B-29): presença, some quando vira ação
  const setSketch = useCallback((p: { stroke?: number[] | null; areaDraft?: AreaDraft | null }) => {
    if (p.stroke && hides({ x: p.stroke[0], z: p.stroke[2] })) p = { stroke: null }
    if (hides(p.areaDraft?.o)) p = { areaDraft: null }
    sendPresence(p)
  }, [hides, sendPresence])
  const myColor = useCallback(() => personColor(nickRef.current), [])
  const ping = useCallback((p: Pos) => {
    if (inHidden()) return // mesa escondida: o ping fica só na tela do mestre
    const msg: WireMessages['ping'] = { x: p.x, y: p.y, z: p.z, b: boardRefId() }
    roomRef.current?.emit('ping', msg).catch(() => {})
  }, [inHidden])
  // devolve false se não mandou (mesa escondida: os jogadores não podem ir pra ela)
  const look = useCallback((msg: WireMessages['look']): boolean => {
    if (roleRef.current !== 'mestre' || inHidden()) return false
    roomRef.current?.emit('look', { ...msg, b: boardRefId() }).catch(() => {})
    return true
  }, [inHidden])
  // ping dos outros (o meu a tela já mostra na hora): posição conferida e cor de quem mandou
  const onPing = useCallback((fn: (p: Pos, color: string) => void) => {
    const room = roomRef.current
    if (!room) return () => {}
    const last: Record<string, number> = {}
    return room.on('ping', msg => {
      if (msg.isMe && msg.sameTab) return
      const now = Date.now()
      if (now - (last[msg.peer] || 0) < PING_GAP) return
      const p = PingSchema.safeParse(msg.data)
      if (!p.success || !isHere((msg.data as { b?: unknown }).b)) return
      last[msg.peer] = now
      fn(p.data, colorOf(room.peers().find(x => x.peer === msg.peer)?.presence))
    })
  }, [isHere])
  // tentou abrir uma porta trancada (B-55): mesma ideia do ping. Quem recebe confere se tem porta trancada ali
  const knock = useCallback((e: WallEdge) => {
    const v = here()
    if (v && !openingAt(playerView(v).openings, e)) return // porta coberta
    const msg: WireMessages['knock'] = { d: e.d, x: e.x, z: e.z, b: boardRefId() }
    roomRef.current?.emit('knock', msg).catch(() => {})
  }, [here])
  const onKnock = useCallback((fn: (e: WallEdge) => void) => {
    const room = roomRef.current
    if (!room) return () => {}
    const last: Record<string, number> = {}
    return room.on('knock', msg => {
      if (msg.isMe && msg.sameTab) return
      const now = Date.now(), e = KnockSchema.safeParse(msg.data)
      if (!e.success || !isHere((msg.data as { b?: unknown }).b) || now - (last[msg.peer] || 0) < KNOCK_GAP) return
      last[msg.peer] = now
      fn(e.data)
    })
  }, [isHere])
  // câmera do mestre: o jogador só aceita se vier do mestre
  // (conexão direta: a própria conexão do mestre; página do Claude: quem está na sala como mestre)
  const onLook = useCallback((fn: (l: WireMessages['look']) => void) => {
    const room = roomRef.current
    if (!room) return () => {}
    return room.on('look', msg => {
      if ((msg.isMe && msg.sameTab) || roleRef.current === 'mestre') return
      const l = LookSchema.safeParse(msg.data)
      if (!l.success || !fromHost(room, msg.peer)) return
      // quem está em outra mesa vai junto pra mesa do mestre (pedido do Miguel); os tokens ficam onde estão
      const b = (msg.data as { b?: unknown }).b
      if (typeof b === 'string') setBoard(b)
      if (isHere(b)) fn(l.data)
    })
  }, [fromHost, isHere, setBoard])
  // hora do mestre agora (B-04): a música de todo mundo é calculada por ela
  const hostNow = useCallback(() => Date.now() + (roleRef.current === 'mestre' ? 0 : clockOffset.current), [])

  return {
    rt, phase, error, role, code, state, peers: shownPeers, connected, saveErr, rev, direct, gaveUp,
    dropSaveErr: useCallback(() => setSaveErr(null), []), // fechou o aviso; se falhar de novo, ele volta
    dropError: useCallback(() => setError(null), []), // mexeu no código ou no papel: o aviso da entrada some
    reconnect: () => roomRef.current?.reconnect?.(),
    isHost: role === 'mestre',
    start, leave, dispatch, setDrag,
    undo, canUndo: !!(myBoard && steps[myBoard]?.past.length), canRedo: !!(myBoard && steps[myBoard]?.future.length), // B-69
    session, board: myBoard, setBoard, // várias mesas (B-36)
    setRuler, setSketch, ping, look, knock, onPing, onLook, onKnock, myColor, hostNow,
  }
}

export type Session = ReturnType<typeof useSession>
