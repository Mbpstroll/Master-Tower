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
//   'look'  mestre -> todos    { p, t }             "olhem pra cá": câmera do mestre (B-31), passageiro
// Presença: { nick, role, joinedAt, color, drag, ruler } (drag e ruler = ao vivo, só visual)
import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { defaultState, MAX_PEOPLE, normalizeState, STATE_VERSION } from '../table/state'
import { applyAction } from '../table/actions'
import { cleanAction, parseState } from '../table/validate'
import { canDo } from '../table/permissions'
import { resolveRoll } from '../table/dice'
import type { Action, Pos, Role, TableState } from '../table/types'
import type { SystemId } from '../system'
import type { AreaDraft, DocRef, DragPresence, Peer, PlayerTopic, Room, RulerPresence, Runtime, WireMessages } from './types'
import { ID_PREFIX, webrtcRuntime } from './webrtc'
import { colorOf, LookSchema, PING_GAP, PingSchema, personColor } from './fx'

const CHUNK = 1000
const ACT_MAX = 3000 // ação maior que isso (ex: anotações longas) vai como mesa inteira
const KEEP_EVERY = 30000 // reenvio de segurança da mesa inteira
const SYNC_GAP = 1500 // jogador pede a mesa inteira no máximo uma vez nesse intervalo

// números da rede pros testes (quanto o mestre mandou de cada tipo) e gancho pra simular perda
type NetStats = { stBytes: number; stCount: number; actBytes: number; actCount: number; syncs: number; dropNextAct: boolean; state?: TableState; emit?: (topic: string, data: unknown) => void; retryFor?: number; clock?: number }
const netStats = (): NetStats => {
  const w = globalThis as unknown as { __mesaNet?: NetStats }
  return (w.__mesaNet ||= { stBytes: 0, stCount: 0, actBytes: 0, actCount: 0, syncs: 0, dropNextAct: false })
}

type Wire = { [K in PlayerTopic]: [K, WireMessages[K]] }[PlayerTopic]

// formato das ações na rede <-> formato interno
const toWire = (a: Action): Wire | null => {
  if (a.type === 'moveToken') return ['move', { id: a.id, ...a.pos }]
  if (a.type === 'patchToken') return ['patch', { id: a.id, patch: a.patch }]
  if (a.type === 'roll') return ['roll', { rid: a.rid, nick: a.nick ?? '', dice: a.dice, bonus: a.bonus, label: a.label, target: a.target }]
  if (a.type === 'sheet') return ['sheet', { tokenId: a.tokenId, op: a.op }]
  if (a.type === 'addStroke' || a.type === 'eraseStroke' || a.type === 'addArea' || a.type === 'removeArea') return ['draw', a]
  if (a.type === 'say') return ['say', { id: a.id, text: a.text }]
  if (a.type === 'music') return ['music', { m: a.m }]
  return null
}
// o que chega vem sem garantia nenhuma: só monta o formato e deixa o cleanAction (Zod) conferir
const fromWire = (topic: PlayerTopic, d: unknown): unknown => {
  const o = d && typeof d === 'object' ? (d as Record<string, unknown>) : {}
  if (topic === 'move') return { type: 'moveToken', id: o.id, pos: o }
  if (topic === 'patch') return { type: 'patchToken', id: o.id, patch: o.patch }
  if (topic === 'sheet') return { type: 'sheet', tokenId: o.tokenId, op: o.op }
  if (topic === 'say') return { type: 'say', id: o.id, text: o.text }
  if (topic === 'music') return { type: 'music', m: o.m }
  // desenho: o tipo vem junto, mas só os quatro de jogador passam (o Zod confere; 'clearStrokes' não é de jogador)
  if (topic === 'draw') return ['addStroke', 'eraseStroke', 'addArea', 'removeArea'].includes(o.type as string) ? o : null
  return { ...o, type: 'roll' }
}
const PLAYER_TOPICS: readonly PlayerTopic[] = ['move', 'patch', 'roll', 'sheet', 'draw', 'say', 'music']
const SAY_MAX = 5, SAY_WINDOW = 5000 // mais de 5 mensagens em 5 s da mesma pessoa: o mestre ignora (B-22)

// acerto de relógio (B-04)
const TimeSchema = z.object({ q: z.string().min(1).max(24), t: z.number().finite() })
const ClockSchema = z.object({ q: z.string().min(1).max(24), t: z.number().finite(), h: z.number().finite() })
const CLOCK_EVERY = 20000 // o jogador refaz a pergunta de tempos em tempos (o relógio do computador anda diferente)
const CLOCK_SAMPLES = 5 // perguntas seguidas ao entrar: fica a de resposta mais rápida (a mais precisa)

// ação que o mestre manda (o formato da ação é conferido depois, pelo estado que ela gera)
const ActSchema = z.object({ rev: z.number().int().min(1), a: z.object({ type: z.string() }).passthrough() })

// pedaço do estado que o mestre manda (conferido na chegada)
const StateChunkSchema = z.object({
  rev: z.number(),
  i: z.number().int().min(0),
  n: z.number().int().min(1).max(1000), // com as fichas o estado cresce (até ~1 MB)
  part: z.string(),
})

const errCode = (e: unknown): string | undefined =>
  e && typeof e === 'object' && 'code' in e && typeof e.code === 'string' ? e.code : undefined
const errMessage = (e: unknown): string | undefined => (e instanceof Error ? e.message : undefined)

export type Phase = 'lobby' | 'joining' | 'table' | 'full'

export function useSession(baseRt: Runtime) {
  const [phase, setPhase] = useState<Phase>('lobby')
  const [error, setError] = useState<string | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [state, setState] = useState<TableState | null>(null)
  const [peers, setPeers] = useState<Peer[]>([])
  const [connected, setConnected] = useState(true)
  const [gaveUp, setGaveUp] = useState(false) // jogador na conexão direta desistiu de voltar sozinho (mostra "Reconectar")
  const [saveErr, setSaveErr] = useState<string | null>(null)
  const [rev, setRev] = useState(0)
  const [direct, setDirect] = useState(false) // conexão direta (WebRTC) ou o transporte padrão

  const roomRef = useRef<Room | null>(null)
  const docRef = useRef<DocRef<TableState> | null>(null)
  const stateRef = useRef<TableState | null>(null)
  const roleRef = useRef<Role | null>(null)
  const nickRef = useRef('')
  const codeRef = useRef('')
  const directRef = useRef(false)
  const cleanup = useRef<(() => void)[]>([])
  const saver = useRef<{ busy: boolean; dirty: boolean; timer: ReturnType<typeof setTimeout> | null }>({ busy: false, dirty: false, timer: null })
  const caster = useRef<{ timer: ReturnType<typeof setTimeout> | null; last: number }>({ timer: null, last: 0 })
  const clockOffset = useRef(0) // hora do mestre - hora daqui, em ms (B-04); no mestre é sempre 0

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
    const json = JSON.stringify(st)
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
    const next = applyAction(cur, action)
    if (next === cur) return
    const withRev = { ...next, rev: (cur.rev || 0) + 1 }
    stateRef.current = withRev
    setState(withRev)
    setRev(withRev.rev)
    netStats().state = withRev
    // manda só a ação (já sorteada e com o nome certo); se for grande demais, a mesa inteira
    const room = roomRef.current
    const msg: WireMessages['act'] = { rev: withRev.rev, a: action }
    const json = JSON.stringify(msg)
    if (room && json.length <= ACT_MAX) {
      room.emit('act', msg).catch(() => {})
      const ns = netStats(); ns.actBytes += json.length; ns.actCount++
    } else scheduleCast()
    scheduleSave()
  }, [scheduleSave, scheduleCast])

  const leave = useCallback(async () => {
    cleanup.current.forEach(f => { try { f() } catch { /* ok */ } })
    cleanup.current = []
    if (saver.current.timer) { clearTimeout(saver.current.timer); await flush() }
    await roomRef.current?.leave().catch(() => {})
    roomRef.current = null
    setState(null); stateRef.current = null
    setPeers([]); setRole(null); roleRef.current = null; setCode(null); setPhase('lobby')
  }, [flush])

  // ---- entrar como mestre: carrega a mesa salva (ou cria), escuta pedidos dos jogadores ----
  // system: sistema escolhido na tela de entrada (só vale pra mesa nova; mesa retomada mantém o dela)
  const startHost = useCallback(async (room: Room, doc: DocRef<TableState>, system?: SystemId) => {
    const snap = await doc.get()
    const loaded = snap.exists ? snap.data() : undefined
    const s: TableState = loaded && loaded.v === STATE_VERSION ? normalizeState(JSON.parse(JSON.stringify(loaded))) : defaultState(system)
    s.rev = s.rev || 0
    stateRef.current = s
    setState(s); setRev(s.rev)
    netStats().state = s
    if (!loaded) scheduleSave()
    cleanup.current.push(room.onPeers(ch => { if (ch.joined.some(p => !(p.isMe && p.sameTab))) scheduleCast() }))
    // reenvio lento de segurança, caso alguma mensagem se perca sem o jogador perceber
    const keep = setInterval(() => { if (room.peers().length > 1) broadcast() }, KEEP_EVERY)
    cleanup.current.push(() => clearInterval(keep))
    // jogador que pulou uma versão pede a mesa inteira
    cleanup.current.push(room.on('sync', msg => { if (!(msg.isMe && msg.sameTab)) scheduleCast() }))
    // acerto de relógio: responde na hora com o relógio daqui
    cleanup.current.push(room.on('time', msg => {
      if (msg.isMe && msg.sameTab) return
      const p = TimeSchema.safeParse(msg.data)
      if (!p.success) return
      const reply: WireMessages['clock'] = { q: p.data.q, t: p.data.t, h: Date.now() }
      room.emit('clock', reply).catch(() => {})
    }))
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
        if (canDo('jogador', action, stateRef.current)) hostApply(action)
      }))
    }
  }, [scheduleSave, scheduleCast, broadcast, hostApply])

  // ---- entrar como jogador: recebe o estado do mestre (sala) e do banco (reserva) ----
  const startPlayer = useCallback((room: Room, doc: DocRef<TableState>) => {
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
    const apply = (d: TableState) => {
      const r = typeof d?.rev === 'number' ? d.rev : 0
      if (r < lastRev.v) return
      lastRev.v = r
      gotFirst = true; clearTimeout(timer)
      stateRef.current = d; setState(d); setRev(r); setError(null)
      netStats().state = d
    }
    // acerto de relógio (B-04): pergunta a hora pro mestre e guarda a diferença da resposta mais rápida.
    // diferença = hora do mestre no meio do caminho - hora daqui; a hora do mestre agora é Date.now() + diferença
    const asked = new Map<string, number>()
    let best = { rtt: Infinity, at: 0 }
    const ask = () => {
      const q = Math.random().toString(36).slice(2, 10)
      const t = Date.now()
      asked.set(q, t)
      if (asked.size > 20) asked.delete(asked.keys().next().value!)
      const msg: WireMessages['time'] = { q, t }
      room.emit('time', msg).catch(() => {})
    }
    cleanup.current.push(room.on('clock', msg => {
      const p = ClockSchema.safeParse(msg.data)
      if (!p.success) return
      const { q, t, h } = p.data
      if (asked.get(q) !== t) return // não é resposta a uma pergunta minha
      asked.delete(q)
      if (!fromHost(room, msg.peer)) return
      const now = Date.now(), rtt = now - t
      // a amostra vale se foi mais rápida que a melhor, ou se a melhor já está velha (o relógio anda)
      if (rtt <= best.rtt || now - best.at > 3 * CLOCK_EVERY) {
        best = { rtt, at: now }
        clockOffset.current = h + rtt / 2 - now
        netStats().clock = clockOffset.current // testes conferem o acerto
      }
    }))
    const askBurst = () => { for (let i = 0; i < CLOCK_SAMPLES; i++) setTimeout(ask, i * 300) }
    askBurst()
    const clockTimer = setInterval(ask, CLOCK_EVERY)
    cleanup.current.push(() => clearInterval(clockTimer))

    // voltou a falar com o mestre depois de cair: a mesa dele é a que vale, mesmo com versão menor
    // (ele pode ter recarregado de um salvamento um pouco anterior), e peço a mesa inteira na hora
    let wasDown = false
    cleanup.current.push(room.onConnection(c => {
      if (!c) { wasDown = true; return }
      if (!wasDown) return
      wasDown = false
      lastRev.v = -1; lastSync = 0
      askSync()
      best = { rtt: Infinity, at: 0 } // o mestre pode ter voltado em outro computador: acerta o relógio de novo
      askBurst()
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
      let next: TableState | null = null
      try { next = parseState({ ...applyAction(cur, a as unknown as Action), rev: r }) } catch { next = null }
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
          const st = parseState(JSON.parse(b.parts.join('')))
          if (st) apply(st)
        } catch { /* pedaço corrompido, espera o próximo */ }
      }
    }))
    cleanup.current.push(doc.onSnapshot(snap => {
      const raw = snap.exists ? snap.data() : undefined
      const data = raw === undefined ? null : parseState(raw)
      if (data) apply(data)
      else if (raw !== undefined) return // existe, mas veio mal formado: espera a próxima
      else { gotFirst = true; clearTimeout(timer); setError('Ainda não existe mesa com esse código. Confira com o mestre.') }
    }, () => setError('Perdi a conexão com a mesa. Recarregue a página.')))
    // limite de pessoas: quem chegou por último sai
    const t2 = setTimeout(() => {
      const list = [...room.peers()].sort((a, b) => (a.presence?.joinedAt || 0) - (b.presence?.joinedAt || 0))
      const idx = list.findIndex(p => p.isMe && p.sameTab)
      if (idx >= MAX_PEOPLE) leave().then(() => setPhase('full'))
    }, 2500)
    cleanup.current.push(() => clearTimeout(t2))
  }, [leave, fromHost])

  // direct: conexão direta (WebRTC) em vez do transporte padrão (página do Claude ou abas)
  const start = useCallback(async (asRole: Role, theCode: string, nick: string, system?: SystemId, useDirect = false) => {
    setPhase('joining'); setError(null)
    try {
      const rt = useDirect ? webrtcRuntime(asRole, baseRt) : baseRt
      setDirect(useDirect)
      if (!rt.room || !rt.db) throw new Error('Esta visualização não tem acesso à sala em tempo real. Abra a página logado no Claude.')
      const room = await rt.room.join('mesa-' + theCode)
      roomRef.current = room
      // teste: manda qualquer mensagem pela sala (simula alguém mandando o que não devia, ex: 'look' de jogador)
      netStats().emit = (topic, data) => { room.emit(topic, data).catch(() => {}) }
      nickRef.current = (nick || 'Sem nome').slice(0, 30)
      await room.presence({ nick: nickRef.current, role: asRole, joinedAt: Date.now(), color: personColor(nickRef.current) })
      cleanup.current.push(room.onPeers(ch => setPeers(ch.peers)))
      cleanup.current.push(room.onConnection(c => setConnected(c)))
      if (room.onGaveUp) cleanup.current.push(room.onGaveUp(g => setGaveUp(g)))
      const doc = rt.db.doc<TableState>('mesas/' + theCode)
      docRef.current = doc
      if (asRole === 'mestre') await startHost(room, doc, system)
      else startPlayer(room, doc)
      roleRef.current = asRole
      codeRef.current = theCode; directRef.current = useDirect
      setRole(asRole); setCode(theCode); setPhase('table')
    } catch (e) {
      roomRef.current?.leave().catch(() => {})
      roomRef.current = null
      const message = errMessage(e)
      setError(message && !errCode(e) ? message : 'Não consegui entrar na mesa. Tente de novo em alguns segundos.')
      setPhase('lobby')
    }
  }, [baseRt, startHost, startPlayer])

  useEffect(() => () => { cleanup.current.forEach(f => { try { f() } catch { /* ok */ } }) }, [])

  // ---- a porta única pra mudar a mesa: o mestre aplica, o jogador pede ----
  const dispatch = useCallback((action: Action) => {
    if (action.type === 'roll' || action.type === 'say') action = { ...action, nick: nickRef.current }
    if (action.type === 'music') action = { ...action, by: nickRef.current.trim().slice(0, 30) || 'Sem nome' }
    if (action.type === 'addStroke') action = { ...action, stroke: { ...action.stroke, by: nickRef.current.trim().slice(0, 30) } }
    const r = roleRef.current
    if (!r || !canDo(r, action, stateRef.current)) return
    if (r === 'mestre') { hostApply(action); return }
    const wire = toWire(action)
    if (wire) roomRef.current?.emit(wire[0], wire[1]).catch(() => {})
  }, [hostApply])

  // arrasto ao vivo (só visual, vai na presença)
  const setDrag = useCallback((d: DragPresence[] | null) => { roomRef.current?.presence({ drag: d }).catch(() => {}) }, [])

  // ---- passageiros: régua (presença), ping e câmera do mestre (mensagens) ----
  const setRuler = useCallback((r: RulerPresence | null) => { roomRef.current?.presence({ ruler: r }).catch(() => {}) }, [])
  // desenho e área ao vivo (B-28, B-29): presença, some quando vira ação
  const setSketch = useCallback((p: { stroke?: number[] | null; areaDraft?: AreaDraft | null }) => { roomRef.current?.presence(p).catch(() => {}) }, [])
  const myColor = useCallback(() => personColor(nickRef.current), [])
  const ping = useCallback((p: Pos) => {
    const msg: WireMessages['ping'] = { x: p.x, y: p.y, z: p.z }
    roomRef.current?.emit('ping', msg).catch(() => {})
  }, [])
  const look = useCallback((msg: WireMessages['look']) => {
    if (roleRef.current !== 'mestre') return
    roomRef.current?.emit('look', msg).catch(() => {})
  }, [])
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
      if (!p.success) return
      last[msg.peer] = now
      fn(p.data, colorOf(room.peers().find(x => x.peer === msg.peer)?.presence))
    })
  }, [])
  // câmera do mestre: o jogador só aceita se vier do mestre
  // (conexão direta: a própria conexão do mestre; página do Claude: quem está na sala como mestre)
  const onLook = useCallback((fn: (l: WireMessages['look']) => void) => {
    const room = roomRef.current
    if (!room) return () => {}
    return room.on('look', msg => {
      if ((msg.isMe && msg.sameTab) || roleRef.current === 'mestre') return
      if (!fromHost(room, msg.peer)) return
      const l = LookSchema.safeParse(msg.data)
      if (l.success) fn(l.data)
    })
  }, [fromHost])
  // hora do mestre agora (B-04): a música de todo mundo é calculada por ela
  const hostNow = useCallback(() => Date.now() + (roleRef.current === 'mestre' ? 0 : clockOffset.current), [])

  return {
    phase, error, role, code, state, peers, connected, saveErr, rev, direct, gaveUp,
    reconnect: () => roomRef.current?.reconnect?.(),
    isHost: role === 'mestre',
    start, leave, dispatch, setDrag,
    setRuler, setSketch, ping, look, onPing, onLook, myColor, hostNow,
  }
}

export type Session = ReturnType<typeof useSession>
