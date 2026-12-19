// Porta no Selecionar (B-55): o mestre abre e fecha com um clique; a trancada treme pra todos
// (mensagem passageira 'knock') e só o mestre vê o "Destrancar".
import { sfx } from '../sfx/player'
import { useEffect, useRef, useState } from 'react'
import { KNOCK_GAP } from '../../net/fx'
import { openingAt } from '../../table/openings'
import type { ShakeRef } from '../../scene/Walls'
import type { Action, Opening, WallEdge } from '../../table/types'
import type { Session } from '../../net/useSession'

interface Opts {
  session: Session
  openings: Opening[]
  selecting: boolean
  toggleDoor: (o: Opening) => void
}

export function useDoors({ session, openings, selecting, toggleDoor }: Opts) {
  const { knock, onKnock, isHost, code, dispatch } = session
  const shakeRef: ShakeRef = useRef(null)
  useEffect(() => onKnock(e => { shakeRef.current?.(e); sfx('door.locked') }), [onKnock, code])
  const lastKnock = useRef(0)
  const [tipAt, setTipAt] = useState<WallEdge | null>(null)
  const tipDoor = tipAt && selecting ? openingAt(openings, tipAt) : undefined

  const onDoor = (o: Opening | null) => {
    setTipAt(o?.locked && isHost ? { d: o.d, x: o.x, z: o.z } : null)
    if (!o) return
    if (!o.locked) { toggleDoor(o); return }
    if (Date.now() - lastKnock.current < KNOCK_GAP) return
    lastKnock.current = Date.now()
    shakeRef.current?.(o); knock(o); sfx('door.locked')
  }
  const onUnlock = () => {
    if (tipAt) dispatch({ type: 'unlockDoor', at: tipAt } satisfies Action)
    setTipAt(null)
  }
  return { shakeRef, onDoor, onUnlock, lockTip: tipDoor?.locked ? tipDoor : null, clearTip: () => setTipAt(null) }
}
