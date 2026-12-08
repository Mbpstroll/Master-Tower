// Chat da mesa (coluna da direita): registro de rolagens e, no futuro, mensagens.
// A entrada mais nova aparece aberta; as antigas abrem com um clique.
import { useEffect, useRef, useState } from 'react'
import RollEntry from './RollEntry'
import DiceComposer from './DiceComposer'
import { rid } from '../../net/ids'
import { myRolls } from './myRolls'
import type { Action, DieSides, LogEntry } from '../../table/types'

interface Props {
  log?: readonly LogEntry[]
  rolling?: ReadonlySet<string> // rolagens que já chegaram, com os dados 3D ainda rolando (B-17)
  dispatch: (a: Action) => void
  hostHere: boolean
  open: boolean
  setOpen: (v: boolean) => void
}

const WAIT_MS = 4000

export default function ChatPanel({ log = [], rolling, dispatch, hostHere, open, setOpen }: Props) {
  const listRef = useRef<HTMLOListElement>(null)
  const [toggled, setToggled] = useState<Record<string, boolean>>({}) // id -> aberto/fechado escolhido à mão
  const [waiting, setWaiting] = useState<string | null>(null)
  const [late, setLate] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [seen, setSeen] = useState(log.length)

  const lastId = log[log.length - 1]?.id

  // tempo relativo ("há 2 min") atualiza sozinho
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])
  // sempre mostra a mais nova
  useEffect(() => { if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight }, [lastId, open])
  // não lidas enquanto o chat está fechado
  useEffect(() => { if (open) setSeen(log.length) }, [open, log.length])
  // minha rolagem chegou? (com dados 3D, chegou e está rolando na tela também conta)
  useEffect(() => { if (waiting && (rolling?.has(waiting) || log.some(e => e.id === waiting))) { setWaiting(null); setLate(false) } }, [log, rolling, waiting])
  useEffect(() => {
    if (!waiting) return
    const t = setTimeout(() => setLate(true), WAIT_MS)
    return () => clearTimeout(t)
  }, [waiting])

  const onRoll = (dice: DieSides[], bonus: number) => {
    const id = rid(10)
    myRolls.add(id)
    setWaiting(id); setLate(false); setNow(Date.now())
    dispatch({ type: 'roll', rid: id, dice, bonus })
  }

  const status = waiting ? (late ? (hostHere ? 'O mestre ainda não respondeu…' : 'O mestre não está na mesa, então ninguém sorteia agora.') : 'Rolando…') : null
  const unread = Math.max(0, log.length - seen)

  if (!open) {
    return (
      <button className="chat-fab" onClick={() => setOpen(true)} aria-label="Abrir chat">
        Chat{unread > 0 && <span className="badge">{unread}</span>}
      </button>
    )
  }

  return (
    <aside className="panel chat" aria-label="Chat">
      <div className="chat-head">
        <h2>Chat</h2>
        <button className="x" onClick={() => setOpen(false)} aria-label="Fechar chat">×</button>
      </div>
      <ol className="log" ref={listRef}>
        {log.length === 0 && <li className="empty">As rolagens de todo mundo aparecem aqui.</li>}
        {log.map(e => {
          if (e.kind !== 'roll') return null
          const isOpen = toggled[e.id] ?? e.id === lastId
          return (
            <RollEntry key={e.id} e={e} now={now} mine={myRolls.has(e.id)} open={isOpen}
              onToggle={() => setToggled(t => ({ ...t, [e.id]: !isOpen }))} />
          )
        })}
      </ol>
      <DiceComposer onRoll={onRoll} status={status} />
    </aside>
  )
}
