// Campo de digitar do chat (B-22). Enter envia, Shift+Enter quebra a linha. "/r 2d6+3" (ou "/roll") vira rolagem.
import { useRef, useState, type ReactNode } from 'react'
import { MAX_MSG, parseDiceText } from '../../table/dice'
import type { DieSides } from '../../table/types'

interface Props {
  onSay: (text: string) => void
  onRoll: (dice: DieSides[], bonus: number) => void
  status: string | null
  children: ReactNode // o botão dos dados
}

export default function MessageComposer({ onSay, onRoll, status, children }: Props) {
  const [text, setText] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const ref = useRef<HTMLTextAreaElement>(null)

  const send = () => {
    const t = text.trim()
    if (!t) return
    if (t.startsWith('/')) {
      const m = /^\/(r|roll)(\s|$)(.*)$/is.exec(t)
      if (!m) { setErr('Comando desconhecido. Pra rolar: /r 2d6+3'); return }
      const p = parseDiceText(m[3])
      if ('error' in p) { setErr(p.error); return }
      onRoll(p.dice, p.bonus)
    } else onSay(t)
    setText(''); setErr(null)
    ref.current?.focus()
  }

  const left = MAX_MSG - text.length
  return (
    <>
      {left <= 100 && <p className="chat-note msg-left">{left} caracteres restantes</p>}
      {err ? <p className="chat-note msg-err" role="alert">{err}</p> : status && <p className="chat-note" role="status">{status}</p>}
      <div className="msg-row">
        {children}
        <textarea ref={ref} className="msg-input" rows={1} value={text} maxLength={MAX_MSG} placeholder="Escreva ou /r 2d6+3"
          aria-label="Mensagem"
          onChange={e => { setText(e.target.value); if (err) setErr(null) }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
        <button className="send" disabled={!text.trim()} onClick={send} aria-label="Enviar" title="Enviar">
          <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10L17 3.5 13.5 17l-3.7-5zM9.8 12L17 3.5" /></svg>
        </button>
      </div>
    </>
  )
}
