// Rascunho de um campo da ficha enquanto a pessoa digita.
// - Mostra o que está sendo digitado, não o que vem da rede (senão o texto "pula" no meio da digitação).
// - Manda a mudança depois de uma pausa (delay) e ao sair do campo: uma ação por pausa, não uma por tecla.
// - Depois de sair do campo, segura o valor digitado até o mestre devolver o mesmo valor
//   (ou até SETTLE_MS), pra não piscar o valor antigo enquanto o pedido do jogador vai e volta.
import { useCallback, useEffect, useRef, useState } from 'react'

const SETTLE_MS = 3000

export function useDraft<T>(value: T, commit: (v: T) => void, { delay = 500, same = Object.is as (a: T, b: T) => boolean } = {}) {
  const [draft, setDraft] = useState<{ v: T; editing: boolean } | null>(null)
  const pending = useRef<{ v: T } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const commitRef = useRef(commit)
  useEffect(() => { commitRef.current = commit })

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    if (pending.current) { const v = pending.current.v; pending.current = null; commitRef.current(v) }
  }, [])

  const change = useCallback((v: T) => {
    clearTimeout(settle.current)
    setDraft({ v, editing: true })
    pending.current = { v }
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, delay)
  }, [delay, flush])

  const end = useCallback(() => {
    flush()
    setDraft(d => (d ? { ...d, editing: false } : d))
    clearTimeout(settle.current)
    settle.current = setTimeout(() => setDraft(null), SETTLE_MS)
  }, [flush])

  // fechou a ficha no meio da digitação: manda o que faltava
  useEffect(() => () => { flush(); clearTimeout(settle.current) }, [flush])

  const showDraft = draft !== null && (draft.editing || !same(draft.v, value))
  return { shown: showDraft ? draft.v : value, change, end }
}
