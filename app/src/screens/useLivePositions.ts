// Posições "ao vivo" por cima do estado salvo, pra mesa não parecer travada:
// arrasto de outra pessoa (presença) > meu arrasto > movimento enviado esperando o mestre > estado.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Pos, TableState } from '../table/types'
import type { DragPresence, Peer } from '../net/types'

const near = (a: Pos, b: Pos) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.z - b.z) < 0.01
const PENDING_MS = 3000

// chave = `${'t' | 'a'}:${id}`
type Layer = Record<string, Pos>
type Pending = Record<string, { pos: Pos; t: number }>

export function useLivePositions(state: TableState | null, peers: Peer[]) {
  const [localDrag, setLocalDrag] = useState<Layer>({})
  const [pending, setPending] = useState<Pending>({})

  // a presença vem da rede: confere o formato antes de usar
  const remoteDrag = useMemo(() => {
    const out: Layer = {}
    for (const p of peers) {
      if (p.isMe && p.sameTab) continue
      const list: unknown = p.presence?.drag
      if (!Array.isArray(list)) continue
      for (const d of list as Partial<DragPresence>[]) {
        if (d && (d.k === 't' || d.k === 'a') && typeof d.id === 'string' && Number.isFinite(d.x) && Number.isFinite(d.z))
          out[`${d.k}:${d.id}`] = { x: d.x!, y: Number.isFinite(d.y) ? d.y! : 0, z: d.z! }
      }
    }
    return out
  }, [peers])

  // tira da espera o que o mestre já confirmou (ou que passou do tempo)
  useEffect(() => {
    if (!state || !Object.keys(pending).length) return
    const left: Pending = {}
    for (const [k, v] of Object.entries(pending)) {
      const [kind, id] = k.split(/:(.+)/)
      const list: (Pos & { id: string })[] = kind === 't' ? state.tokens : state.assets
      const it = list.find(i => i.id === id)
      if (it && !near(it, v.pos) && Date.now() - v.t < PENDING_MS) left[k] = v
    }
    if (Object.keys(left).length !== Object.keys(pending).length) setPending(left)
  }, [state, pending])
  useEffect(() => {
    if (!Object.keys(pending).length) return
    const t = setInterval(() => setPending(p => Object.fromEntries(Object.entries(p).filter(([, v]) => Date.now() - v.t < PENDING_MS))), 1000)
    return () => clearInterval(t)
  }, [pending])

  const tokens = useMemo(() => place(state?.tokens, 't', remoteDrag, localDrag, pending), [state, remoteDrag, localDrag, pending])
  const assets = useMemo(() => place(state?.assets, 'a', remoteDrag, localDrag, pending), [state, remoteDrag, localDrag, pending])

  const setLocal = useCallback((key: string, pos: Pos | null) => setLocalDrag(d => { const n = { ...d }; if (pos) n[key] = pos; else delete n[key]; return n }), [])
  const markPending = useCallback((key: string, pos: Pos) => setPending(p => ({ ...p, [key]: { pos, t: Date.now() } })), [])

  return { tokens, assets, setLocal, markPending }
}

function place<T extends Pos & { id: string }>(list: T[] | undefined, k: 't' | 'a', remote: Layer, local: Layer, pending: Pending): T[] {
  return (list || []).map(it => {
    const key = `${k}:${it.id}`
    const o = remote[key] || local[key] || pending[key]?.pos
    return o ? { ...it, ...o } : it
  })
}
