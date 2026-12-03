// Sessão da mesa: entrar, sair e manter todo mundo com o mesmo estado.
//
// Modelo: o mestre é a autoridade. Ele guarda o estado, aplica as ações (table/actions.js),
// manda o estado inteiro pela sala e salva no banco. O jogador só pede ações ao mestre.
//
// Mensagens na sala (nomes fixos, a página publicada depende deles):
//   'move'  jogador -> mestre  { id, x, y, z }        pedido pra mover token
//   'patch' jogador -> mestre  { id, patch }          pedido pra editar token
//   'roll'  jogador -> mestre  { rid, nick, dice, bonus }  pedido de rolagem (o mestre sorteia)
//   'st'    mestre -> todos    { rev, i, n, part }    estado em pedaços (limite de 4 KB por mensagem)
// Presença: { nick, role, joinedAt, drag } (drag = arrasto ao vivo, só visual)
import { useCallback, useEffect, useRef, useState } from 'react'
import { defaultState, MAX_PEOPLE, STATE_VERSION } from '../table/state'
import { applyAction } from '../table/actions'
import { cleanAction } from '../table/validate'
import { canDo } from '../table/permissions'
import { resolveRoll } from '../table/dice'

const CHUNK = 1000

// formato das ações na rede <-> formato interno
const toWire = a => {
  if (a.type === 'moveToken') return ['move', { id: a.id, ...a.pos }]
  if (a.type === 'patchToken') return ['patch', { id: a.id, patch: a.patch }]
  if (a.type === 'roll') return ['roll', { rid: a.rid, nick: a.nick, dice: a.dice, bonus: a.bonus }]
  return null
}
const fromWire = (topic, d) => {
  if (topic === 'move') return { type: 'moveToken', id: d?.id, pos: d }
  if (topic === 'patch') return { type: 'patchToken', id: d?.id, patch: d?.patch }
  return { ...(d && typeof d === 'object' ? d : {}), type: 'roll' }
}
const PLAYER_TOPICS = ['move', 'patch', 'roll']

export function useSession(rt) {
  const [phase, setPhase] = useState('lobby') // lobby | joining | table | full
  const [error, setError] = useState(null)
  const [role, setRole] = useState(null) // mestre | jogador
  const [code, setCode] = useState(null)
  const [state, setState] = useState(null)
  const [peers, setPeers] = useState([])
  const [connected, setConnected] = useState(true)
  const [saveErr, setSaveErr] = useState(null)
  const [rev, setRev] = useState(0)

  const roomRef = useRef(null)
  const docRef = useRef(null)
  const stateRef = useRef(null)
  const roleRef = useRef(null)
  const nickRef = useRef('')
  const cleanup = useRef([])
  const saver = useRef({ busy: false, dirty: false, timer: null })
  const caster = useRef({ timer: null, last: 0 })

  // ---- mestre: grava no banco, uma escrita por vez ----
  const flush = useCallback(async () => {
    const s = saver.current
    if (s.busy) { s.dirty = true; return }
    s.busy = true
    try { await docRef.current.set(stateRef.current); setSaveErr(null) }
    catch (e) { setSaveErr(e?.code === 'quota_exceeded' ? 'O espaço de dados da mesa acabou.' : 'Não consegui salvar a mesa agora. Tentando de novo na próxima mudança.') }
    s.busy = false
    if (s.dirty) { s.dirty = false; flush() }
  }, [])
  const scheduleSave = useCallback(() => {
    clearTimeout(saver.current.timer)
    saver.current.timer = setTimeout(flush, 150)
  }, [flush])

  // ---- mestre: manda o estado inteiro pela sala, em pedaços ----
  const broadcast = useCallback(() => {
    const room = roomRef.current, st = stateRef.current
    if (!room || !st) return
    const json = JSON.stringify(st)
    const parts = []
    for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK))
    parts.forEach((part, i) => room.emit('st', { rev: st.rev, i, n: parts.length, part }).catch(() => {}))
    caster.current.last = Date.now()
  }, [])
  const scheduleCast = useCallback(() => {
    const c = caster.current
    if (c.timer) return
    const wait = Math.max(40, 200 - (Date.now() - c.last))
    c.timer = setTimeout(() => { c.timer = null; broadcast() }, wait)
  }, [broadcast])

  // ---- mestre: aplica uma ação; cada mudança real ganha um número de versão ----
  const hostApply = useCallback(action => {
    if (action.type === 'roll' && !action.results) action = resolveRoll(action)
    const cur = stateRef.current
    const next = applyAction(cur, action)
    if (next === cur) return
    const withRev = { ...next, rev: (cur.rev || 0) + 1 }
    stateRef.current = withRev
    setState(withRev)
    setRev(withRev.rev)
    scheduleCast()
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
  const startHost = useCallback(async room => {
    const snap = await docRef.current.get()
    const loaded = snap.exists ? snap.data() : null
    const s = loaded && loaded.v === STATE_VERSION ? JSON.parse(JSON.stringify(loaded)) : defaultState()
    s.rev = s.rev || 0
    stateRef.current = s
    setState(s); setRev(s.rev)
    if (!loaded) scheduleSave()
    cleanup.current.push(room.onPeers(ch => { if (ch.joined.some(p => !(p.isMe && p.sameTab))) scheduleCast() }))
    // reenvio lento de segurança, caso alguma mensagem se perca
    const keep = setInterval(() => { if (room.peers().length > 1) broadcast() }, 5000)
    cleanup.current.push(() => clearInterval(keep))
    for (const topic of PLAYER_TOPICS) {
      cleanup.current.push(room.on(topic, msg => {
        if (msg.isMe && msg.sameTab) return // a minha própria mensagem (o mestre aplica direto)
        const action = cleanAction(fromWire(topic, msg.data))
        // nome de quem rolou: o da presença de quem mandou, se existir
        if (action?.type === 'roll') {
          const who = room.peers().find(p => p.peer === msg.peer)?.presence?.nick
          if (typeof who === 'string' && who.trim()) action.nick = who.trim().slice(0, 30)
        }
        if (action && canDo('jogador', action, stateRef.current, msg)) hostApply(action)
      }))
    }
  }, [scheduleSave, scheduleCast, broadcast, hostApply])

  // ---- entrar como jogador: recebe o estado do mestre (sala) e do banco (reserva) ----
  const startPlayer = useCallback(room => {
    let gotFirst = false
    const timer = setTimeout(() => { if (!gotFirst) setError('A mesa está demorando pra carregar. Confira o código ou se o mestre já abriu a mesa.') }, 10000)
    cleanup.current.push(() => clearTimeout(timer))
    const lastRev = { v: -1 }
    const apply = d => {
      const r = typeof d?.rev === 'number' ? d.rev : 0
      if (r < lastRev.v) return
      lastRev.v = r
      gotFirst = true; clearTimeout(timer)
      stateRef.current = d; setState(d); setRev(r); setError(null)
    }
    const bufs = {}
    cleanup.current.push(room.on('st', msg => {
      const d = msg.data
      if (!d || typeof d.part !== 'string' || !Number.isInteger(d.i) || !Number.isInteger(d.n) || d.n < 1 || d.n > 200 || typeof d.rev !== 'number') return
      if (d.rev < lastRev.v) return
      const b = (bufs[d.rev] ||= { n: d.n, parts: [], got: 0 })
      if (b.parts[d.i] === undefined) { b.parts[d.i] = d.part; b.got++ }
      if (b.got === b.n) {
        delete bufs[d.rev]
        for (const k of Object.keys(bufs)) if (+k < d.rev) delete bufs[k]
        try { const st = JSON.parse(b.parts.join('')); if (st && Array.isArray(st.tokens)) apply(st) } catch { /* pedaço corrompido, espera o próximo */ }
      }
    }))
    cleanup.current.push(docRef.current.onSnapshot(snap => {
      if (snap.exists) apply(snap.data())
      else { gotFirst = true; clearTimeout(timer); setError('Ainda não existe mesa com esse código. Confira com o mestre.') }
    }, () => setError('Perdi a conexão com a mesa. Recarregue a página.')))
    // limite de pessoas: quem chegou por último sai
    const t2 = setTimeout(() => {
      const list = [...room.peers()].sort((a, b) => (a.presence?.joinedAt || 0) - (b.presence?.joinedAt || 0))
      const idx = list.findIndex(p => p.isMe && p.sameTab)
      if (idx >= MAX_PEOPLE) leave().then(() => setPhase('full'))
    }, 2500)
    cleanup.current.push(() => clearTimeout(t2))
  }, [leave])

  const start = useCallback(async (asRole, theCode, nick) => {
    setPhase('joining'); setError(null)
    try {
      if (!rt.room || !rt.db) throw new Error('Esta visualização não tem acesso à sala em tempo real. Abra a página logado no Claude.')
      const room = await rt.room.join('mesa-' + theCode)
      roomRef.current = room
      nickRef.current = (nick || 'Sem nome').slice(0, 30)
      await room.presence({ nick: nickRef.current, role: asRole, joinedAt: Date.now() })
      cleanup.current.push(room.onPeers(ch => setPeers(ch.peers)))
      cleanup.current.push(room.onConnection(c => setConnected(c)))
      docRef.current = rt.db.doc('mesas/' + theCode)
      if (asRole === 'mestre') await startHost(room)
      else startPlayer(room)
      roleRef.current = asRole
      setRole(asRole); setCode(theCode); setPhase('table')
    } catch (e) {
      roomRef.current?.leave().catch(() => {})
      roomRef.current = null
      setError(e?.message && !e.code ? e.message : 'Não consegui entrar na mesa. Tente de novo em alguns segundos.')
      setPhase('lobby')
    }
  }, [rt, startHost, startPlayer])

  useEffect(() => () => { cleanup.current.forEach(f => { try { f() } catch { /* ok */ } }) }, [])

  // ---- a porta única pra mudar a mesa: o mestre aplica, o jogador pede ----
  const dispatch = useCallback(action => {
    if (action.type === 'roll') action = { ...action, nick: nickRef.current }
    const r = roleRef.current
    if (!r || !canDo(r, action, stateRef.current)) return
    if (r === 'mestre') { hostApply(action); return }
    const wire = toWire(action)
    if (wire) roomRef.current?.emit(wire[0], wire[1]).catch(() => {})
  }, [hostApply])

  // arrasto ao vivo (só visual, vai na presença)
  const setDrag = useCallback(d => { roomRef.current?.presence({ drag: d }).catch(() => {}) }, [])

  return {
    phase, error, role, code, state, peers, connected, saveErr, rev,
    isHost: role === 'mestre',
    start, leave, dispatch, setDrag,
  }
}
