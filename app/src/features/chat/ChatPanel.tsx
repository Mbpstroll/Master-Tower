// Chat e dados da mesa, no canto de baixo à direita: mensagens e rolagens numa lista só, na ordem em que chegaram.
// Aberto mostra tudo; reduzido (computador) vira uma linha por entrada. No celular é um botão com as não lidas, que abre uma
// folha de dois tamanhos, e o que chega com ela fechada aparece uns segundos em cima do botão.
import { memo, useEffect, useRef, useState } from 'react'
import Entry, { Line } from './Entry'
import D20 from '../../ui/D20'
import Grip from '../../ui/Grip'
import DiceComposer from './DiceComposer'
import MessageComposer from './MessageComposer'
import { rid } from '../../net/ids'
import { myRolls } from './myRolls'
import type { Action, DieSides, LogEntry } from '../../table/types'
import { rendered } from '../../renders'

interface Props {
  log?: readonly LogEntry[]
  rolling?: ReadonlySet<string> // rolagens que já chegaram, com os dados 3D ainda rolando (B-17)
  dispatch: (a: Action) => void
  hostHere: boolean
  open: boolean
  setOpen: (v: boolean) => void
  narrow: boolean
}

const WAIT_MS = 4000
const TOAST_MS = 6000
const GROUP_MS = 120000 // mensagens seguidas da mesma pessoa dentro de 2 min não repetem o nome
const NONE: readonly LogEntry[] = []

function ChatPanel({ log = NONE, rolling, dispatch, hostHere, open, setOpen, narrow }: Props) {
  rendered('ChatPanel')
  const listRef = useRef<HTMLOListElement>(null)
  const diceBtn = useRef<HTMLButtonElement>(null)
  const [fan, setFan] = useState(false) // janela de escolher os dados
  const [waiting, setWaiting] = useState<{ id: string; kind: 'roll' | 'msg' } | null>(null)
  const [late, setLate] = useState(false)
  const [seenAt, setSeenAt] = useState(() => Date.now()) // o que chegar depois conta como não lido
  const [full, setFull] = useState(false) // celular: folha inteira ou até a metade
  const hidden = narrow && !open
  const lastId = log[log.length - 1]?.id
  const lastAt = log.reduce((m, e) => Math.max(m, e.at), 0)

  // sempre mostra a mais nova
  useEffect(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight }, [lastId, open, hidden, fan, full])
  // última mensagem na tela, no celular com o chat fechado: some sozinha. told = a última que já teve a vez dela
  const [told, setTold] = useState(lastId)
  useEffect(() => {
    if (told === lastId) return
    const t = setTimeout(() => setTold(lastId), hidden ? TOAST_MS : 0)
    return () => clearTimeout(t)
  }, [told, lastId, hidden])
  useEffect(() => { if (!hidden) setSeenAt(s => Math.max(s, lastAt)) }, [hidden, lastAt])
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
    setWaiting({ id, kind: 'roll' }); setLate(false)
    dispatch({ type: 'roll', rid: id, dice, bonus })
  }
  const onSay = (text: string) => {
    const id = rid(10)
    myRolls.add(id)
    setWaiting({ id, kind: 'msg' }); setLate(false)
    dispatch({ type: 'say', id, text })
  }

  const status = waiting
    ? late
      ? hostHere ? 'O mestre ainda não respondeu…' : waiting.kind === 'msg' ? 'O mestre não está na mesa, então a mensagem não chega agora.' : 'O mestre não está na mesa, então ninguém sorteia agora.'
      : waiting.kind === 'msg' ? 'Enviando…' : 'Rolando…'
    : null

  if (hidden) {
    const unread = log.filter(e => e.at > seenAt).length
    const news = told !== lastId && log[log.length - 1]
    const show = () => { setTold(lastId); setFull(false); setFan(false); setOpen(true) }
    return <>
      <div className="chat-news" role="status">{news && <button onClick={show}><Line e={news} /></button>}</div>
      <button className="chat-fab" onClick={show} aria-label={unread ? `Abrir o chat, ${unread} não lidas` : 'Abrir o chat'}>
        <D20 size={24} />Chat e dados{unread > 0 && <span className="badge">{unread}</span>}
      </button>
    </>
  }

  return (
    <aside className={`panel chat ${open ? '' : 'small'} ${narrow && full ? 'full' : ''}`} aria-label="Chat e dados" data-pop="chat">
      {narrow ? <>
        <Grip onClose={() => setOpen(false)} full={full} setFull={setFull} />
        <div className="chat-head">Chat e dados<button className="x" onClick={() => setOpen(false)} aria-label="Fechar chat">×</button></div>
      </> : <button className="chat-head" aria-expanded={open} aria-label={open ? 'Reduzir o chat' : 'Aumentar o chat'} onClick={() => { setOpen(!open); setFan(false) }}>
        <span>Chat e dados</span>
        <svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={open ? 'M4 7l5 5 5-5' : 'M4 11l5-5 5 5'} /></svg>
      </button>}
      <ol className="log" ref={listRef}>
        {!log.length && <li className="empty">As mensagens e as rolagens de todo mundo aparecem aqui.</li>}
        {log.map((e, i) => {
          const prev = log[i - 1]
          const cont = e.kind === 'msg' && prev?.kind === 'msg' && prev.nick === e.nick && e.at - prev.at <= GROUP_MS
          return <Entry key={e.id} e={e} mine={myRolls.has(e.id)} cont={cont} small={!open} />
        })}
      </ol>
      <div className="composer" onKeyDown={e => { if (e.key === 'Escape' && fan) { e.stopPropagation(); setFan(false); diceBtn.current?.focus() } }}>
        <DiceComposer open={fan} onRoll={(dice, bonus) => { onRoll(dice, bonus); if (hostHere) setFan(false) }} hostHere={hostHere} />
        <MessageComposer onSay={onSay} onRoll={onRoll} status={status}>
          <button ref={diceBtn} className={`dice-open ${fan ? 'on' : ''}`} aria-expanded={fan} aria-label="Dados" title="Dados" onClick={() => setFan(!fan)}>
            <D20 size={26} />
          </button>
        </MessageComposer>
      </div>
    </aside>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(ChatPanel)
