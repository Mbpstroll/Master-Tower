// Campo de digitar da aba Chat (B-22). Enter envia, Shift+Enter quebra a linha.
// "/r 2d6+3" (ou "/roll") vira rolagem; o resultado aparece na aba Dados.
import { useRef, useState } from 'react'
import { MAX_MSG, parseDiceText } from '../../table/dice'
import type { DieSides } from '../../table/types'

interface Props {
  onSay: (text: string) => void
  onRoll: (dice: DieSides[], bonus: number) => void
  status: string | null
}

export default function MessageComposer({ onSay, onRoll, status }: Props) {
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
    <div className="composer msg-composer">
      <div className="msg-row">
        <textarea ref={ref} className="msg-input" rows={1} value={text} maxLength={MAX_MSG} placeholder="Mensagem ou /r 2d6+3"
          aria-label="Mensagem"
          onChange={e => { setText(e.target.value); if (err) setErr(null) }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
        <button className="btn primary send" disabled={!text.trim()} onClick={send}>Enviar</button>
      </div>
      {left <= 100 && <p className="note msg-left">{left} caracteres restantes</p>}
      {err && <p className="note msg-err" role="alert">{err}</p>}
      {status && !err && <p className="note">{status}</p>}
    </div>
  )
}
