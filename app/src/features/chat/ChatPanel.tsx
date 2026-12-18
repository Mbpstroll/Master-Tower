// Chat da mesa (coluna da direita), em duas abas logo acima da área de envio (B-22, pedido do Miguel):
//   Chat: mensagens de texto e o campo de digitar ("/r 2d6+3" também rola)
//   Dados: rolagens e os botões de dados. A rolagem mais nova aparece aberta; as antigas abrem com um clique.
// Cada aba conta as não lidas dela; a aba escolhida fica lembrada no navegador.
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import RollEntry from './RollEntry'
import MsgEntry from './MsgEntry'
import DiceComposer from './DiceComposer'
import MessageComposer from './MessageComposer'
import { rid } from '../../net/ids'
import { myRolls } from './myRolls'
import type { Action, DieSides, LogEntry, MsgLogEntry, RollLogEntry } from '../../table/types'
import { rendered } from '../../renders'

interface Props {
  log?: readonly LogEntry[]
  rolling?: ReadonlySet<string> // rolagens que já chegaram, com os dados 3D ainda rolando (B-17)
  dispatch: (a: Action) => void
  hostHere: boolean
  open: boolean
  setOpen: (v: boolean) => void
}

type Tab = 'chat' | 'dados'
const TAB_KEY = 'mesa-chat-tab'
const WAIT_MS = 4000
const GROUP_MS = 120000 // mensagens seguidas da mesma pessoa dentro de 2 min não repetem o nome

function readTab(): Tab {
  try { return localStorage.getItem(TAB_KEY) === 'chat' ? 'chat' : 'dados' } catch { return 'dados' }
}

function ChatPanel({ log = [], rolling, dispatch, hostHere, open, setOpen }: Props) {
  rendered('ChatPanel')
  const listRef = useRef<HTMLOListElement>(null)
  const [tab, setTabState] = useState<Tab>(readTab)
  const [toggled, setToggled] = useState<Record<string, boolean>>({}) // id -> aberto/fechado escolhido à mão
  const [waiting, setWaiting] = useState<{ id: string; kind: 'roll' | 'msg' } | null>(null)
  const [late, setLate] = useState(false)
  const [now, setNow] = useState(Date.now())
  // última hora vista de cada aba (o que chegar depois conta como não lido)
  const [seenAt, setSeenAt] = useState(() => { const t = Date.now(); return { chat: t, dados: t } })

  const msgs = useMemo(() => log.filter((e): e is MsgLogEntry => e.kind === 'msg'), [log])
  const rolls = useMemo(() => log.filter((e): e is RollLogEntry => e.kind === 'roll'), [log])
  const shown: readonly LogEntry[] = tab === 'chat' ? msgs : rolls
  const lastId = shown[shown.length - 1]?.id
  const lastAt = (list: readonly LogEntry[]) => list.reduce((m, e) => Math.max(m, e.at), 0)

  const setTab = (t: Tab) => {
    setTabState(t)
    try { localStorage.setItem(TAB_KEY, t) } catch { /* sem armazenamento: vale só nesta aba */ }
  }

  // tempo relativo ("há 2 min") atualiza sozinho
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])
  // sempre mostra a mais nova
  useEffect(() => { if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight }, [lastId, open, tab])
  // a aba aberta fica lida
  const shownAt = lastAt(shown)
  useEffect(() => {
    if (open) setSeenAt(s => (s[tab] >= shownAt ? s : { ...s, [tab]: shownAt }))
  }, [open, tab, shownAt])
  // meu pedido chegou? (com dados 3D, chegou e está rolando na tela também conta)
  useEffect(() => {
    if (waiting && (rolling?.has(waiting.id) || log.some(e => e.id === waiting.id))) { setWaiting(null); setLate(false) }
  }, [log, rolling, waiting])
  useEffect(() => {
    if (!waiting) return
    const t = setTimeout(() => setLate(true), WAIT_MS)
    return () => clearTimeout(t)
  }, [waiting])

  const onRoll = (dice: DieSides[], bonus: number) => {
    const id = rid(10)
    myRolls.add(id)
    setWaiting({ id, kind: 'roll' }); setLate(false); setNow(Date.now())
    dispatch({ type: 'roll', rid: id, dice, bonus })
  }
  const onSay = (text: string) => {
    const id = rid(10)
    myRolls.add(id)
    setWaiting({ id, kind: 'msg' }); setLate(false); setNow(Date.now())
    dispatch({ type: 'say', id, text })
  }

  const status = waiting
    ? late
      ? hostHere ? 'O mestre ainda não respondeu…' : waiting.kind === 'msg' ? 'O mestre não está na mesa, então a mensagem não chega agora.' : 'O mestre não está na mesa, então ninguém sorteia agora.'
      : waiting.kind === 'msg' ? 'Enviando…' : 'Rolando…'
    : null
  const unreadChat = open && tab === 'chat' ? 0 : msgs.filter(e => e.at > seenAt.chat).length
  const unreadDados = open && tab === 'dados' ? 0 : rolls.filter(e => e.at > seenAt.dados).length

  if (!open) {
    const unread = unreadChat + unreadDados
    return (
      <button className="chat-fab" onClick={() => setOpen(true)} aria-label="Abrir chat">
        Chat{unread > 0 && <span className="badge">{unread}</span>}
      </button>
    )
  }

  return (
    <aside className="panel chat" aria-label="Chat">
      <div className="chat-head">
        <h2>{tab === 'chat' ? 'Chat' : 'Dados'}</h2>
        <button className="x" onClick={() => setOpen(false)} aria-label="Fechar chat">×</button>
      </div>
      <ol className={`log log-${tab}`} ref={listRef}>
        {tab === 'chat' && (msgs.length === 0
          ? <li className="empty">Ninguém falou nada ainda. Pra rolar daqui, digite /r 2d6+3.</li>
          : msgs.map((e, i) => {
            const prev = msgs[i - 1]
            const showName = !prev || prev.nick !== e.nick || e.at - prev.at > GROUP_MS
            return <MsgEntry key={e.id} e={e} now={now} mine={myRolls.has(e.id)} showName={showName} />
          }))}
        {tab === 'dados' && (rolls.length === 0
          ? <li className="empty">As rolagens de todo mundo aparecem aqui.</li>
          : rolls.map(e => {
            const isOpen = toggled[e.id] ?? e.id === lastId
            return (
              <RollEntry key={e.id} e={e} now={now} mine={myRolls.has(e.id)} open={isOpen}
                onToggle={() => setToggled(t => ({ ...t, [e.id]: !isOpen }))} />
            )
          }))}
      </ol>
      <div className="chat-tabs" role="tablist" aria-label="Chat ou dados">
        <button role="tab" aria-selected={tab === 'chat'} className={`chat-tab ${tab === 'chat' ? 'on' : ''}`} onClick={() => setTab('chat')}>
          Chat{unreadChat > 0 && <span className="badge">{unreadChat}</span>}
        </button>
        <button role="tab" aria-selected={tab === 'dados'} className={`chat-tab ${tab === 'dados' ? 'on' : ''}`} onClick={() => setTab('dados')}>
          Dados{unreadDados > 0 && <span className="badge">{unreadDados}</span>}
        </button>
      </div>
      {tab === 'chat'
        ? <MessageComposer onSay={onSay} onRoll={onRoll} status={status} />
        : <DiceComposer onRoll={onRoll} status={status} hostHere={hostHere} />}
    </aside>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(ChatPanel)
