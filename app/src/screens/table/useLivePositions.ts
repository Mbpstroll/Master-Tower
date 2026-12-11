// Posições "ao vivo" por cima do estado salvo, pra mesa não parecer travada:
// arrasto de outra pessoa (presença) > meu arrasto > movimento enviado esperando o mestre > estado.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Pos, TableState } from '../../table/types'
import type { DragPresence, Peer } from '../../net/types'

const near = (a: Pos, b: Pos) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.z - b.z) < 0.01
export const PENDING_MS = 3000

// chave = `${'t' | 'a'}:${id}`
type Layer = Record<string, Pos>
// pos: onde eu soltei; from: onde o item estava na mesa do mestre quando soltei;
// sent: soltadas anteriores do mesmo item que o mestre ainda pode estar confirmando
export type PendingMove = { pos: Pos; from: Pos | null; sent: Pos[]; t: number }
type Pending = Record<string, PendingMove>

const findItem = (s: TableState, key: string): Pos | undefined => {
  const [kind, id] = key.split(/:(.+)/)
  const list: (Pos & { id: string })[] = kind === 't' ? s.tokens : s.assets
  return list.find(i => i.id === id)
}

// B-43: a espera acaba quando o mestre mexeu no item, mesmo que pra outro quadrado
// (ele ajusta o lugar quando dois pedem o mesmo quadrado ao mesmo tempo)
export function settle(it: Pos | undefined, v: PendingMove, now: number): PendingMove | null {
  if (!it || now - v.t >= PENDING_MS || near(it, v.pos)) return null
  if (!v.from || near(it, v.from)) return v // o mestre ainda não respondeu
  // chegou a confirmação de uma soltada anterior: continua esperando a última
  if (v.sent.some(p => near(it, p))) return { ...v, from: { x: it.x, y: it.y, z: it.z }, sent: v.sent.filter(p => !near(it, p)) }
  return null // o mestre pôs em outro lugar: vale o que ele decidiu
}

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

  // tira da espera o que o mestre já confirmou, pôs em outro lugar ou passou do tempo
  useEffect(() => {
    if (!state || !Object.keys(pending).length) return
    const left: Pending = {}
    let changed = false
    const now = Date.now()
    for (const [k, v] of Object.entries(pending)) {
      const next = settle(findItem(state, k), v, now)
      if (next) left[k] = next
      if (next !== v) changed = true
    }
    if (changed) setPending(left)
  }, [state, pending])
  useEffect(() => {
    if (!Object.keys(pending).length) return
    const t = setInterval(() => setPending(p => Object.fromEntries(Object.entries(p).filter(([, v]) => Date.now() - v.t < PENDING_MS))), 1000)
    return () => clearInterval(t)
  }, [pending])

  const tokens = useMemo(() => place(state?.tokens, 't', remoteDrag, localDrag, pending), [state, remoteDrag, localDrag, pending])
  const assets = useMemo(() => place(state?.assets, 'a', remoteDrag, localDrag, pending), [state, remoteDrag, localDrag, pending])

  const setLocal = useCallback((key: string, pos: Pos | null) => setLocalDrag(d => { const n = { ...d }; if (pos) n[key] = pos; else delete n[key]; return n }), [])
  const stateRef = useRef(state)
  useEffect(() => { stateRef.current = state }, [state])
  const markPending = useCallback((key: string, pos: Pos) => setPending(p => {
    const old = p[key]
    const at = stateRef.current ? findItem(stateRef.current, key) : undefined
    const from = old ? old.from : at ? { x: at.x, y: at.y, z: at.z } : null
    const sent = old ? [...old.sent, old.pos] : []
    return { ...p, [key]: { pos, from, sent, t: Date.now() } }
  }), [])

  return { tokens, assets, setLocal, markPending }
}

function place<T extends Pos & { id: string }>(list: T[] | undefined, k: 't' | 'a', remote: Layer, local: Layer, pending: Pending): T[] {
  return (list || []).map(it => {
    const key = `${k}:${it.id}`
    const o = remote[key] || local[key] || pending[key]?.pos
    return o ? { ...it, ...o } : it
  })
}
