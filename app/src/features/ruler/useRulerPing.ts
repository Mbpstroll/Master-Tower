// Régua (B-26), ping (B-27) e "Olhem pra cá" (B-31): só visual, nada disso fica na mesa.
// A régua vai na presença (o freio do envio fica na sessão); o ping e a câmera
// do mestre são mensagens da sala.
import { sfx } from '../sfx/player'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cleanRuler, colorOf, MAX_PINGS } from '../../net/fx'
import { PING_MS } from '../../scene/Fx'
import type { PingView, RulerView } from '../../scene/Fx'
import type { ControlsRef } from '../../scene/Scene'
import type { Peer } from '../../net/types'
import type { Session } from '../../net/useSession'
import type { Pos } from '../../table/types'
import type { Say } from '../../ui/notice'

type Seg = { a: Pos; b: Pos }

export function useRulerPing(session: Session, peers: Peer[], controlsRef: ControlsRef, say: Say) {
  const sendRuler = session.setRuler
  const { code, onPing, onLook } = session
  // régua que estou puxando. A ref muda na hora: um movimento do mouse que chega logo depois
  // de soltar (antes da tela redesenhar) não pode trazer a régua de volta
  const [myRuler, setMyRulerState] = useState<Seg | null>(null)
  const rulerRef = useRef<Seg | null>(null)
  const setMyRuler = useCallback((r: Seg | null) => { rulerRef.current = r; setMyRulerState(r) }, [])

  const [pings, setPings] = useState<PingView[]>([])
  const addPing = useCallback((pos: Pos, color: string) => {
    const id = Math.random().toString(36).slice(2)
    sfx('ping')
    setPings(list => [...list, { id, pos, color, t0: Date.now() }].slice(-MAX_PINGS))
    setTimeout(() => setPings(list => list.filter(p => p.id !== id)), PING_MS)
  }, [])
  // ping dos outros e câmera do mestre chegando pela sala
  useEffect(() => onPing(addPing), [onPing, addPing, code])
  useEffect(() => onLook(l => {
    const c = controlsRef.current
    if (!c) return
    // indo pra uma mesa maior (B-63), o limite de distância novo só chega no próximo desenho: não corta a câmera antes
    c.maxDistance = Math.max(c.maxDistance, Math.hypot(...l.p.map((v, i) => v - l.t[i])))
    c.object.position.set(...l.p); c.target.set(...l.t); c.update()
    say('O mestre mostrou onde olhar.', true)
  }), [onLook, code, say, controlsRef])

  const rulers = useMemo(() => {
    const out: RulerView[] = []
    for (const p of peers) {
      if (p.isMe && p.sameTab) continue
      const r = cleanRuler(p.presence?.ruler)
      if (r) out.push({ key: p.peer, ...r, color: colorOf(p.presence), nick: p.presence?.nick })
    }
    if (myRuler) out.push({ key: 'me', ...myRuler, color: session.myColor() })
    return out
  }, [peers, myRuler, session])

  const ruler = {
    active: () => !!rulerRef.current,
    start: (p: Pos) => { const r = { a: p, b: p }; setMyRuler(r); sendRuler(r) },
    move: (p: Pos) => {
      const cur = rulerRef.current
      if (cur && (p.x !== cur.b.x || p.z !== cur.b.z)) { const r = { a: cur.a, b: p }; setMyRuler(r); sendRuler(r) }
    },
    end: () => { setMyRuler(null); sendRuler(null) }, // a régua some ao soltar
    clear: () => { setMyRuler(null); sendRuler(null) }, // trocou de ferramenta
  }
  const pingAt = (p: Pos) => { addPing(p, session.myColor()); session.ping(p) }
  // mestre: "Olhem pra cá" leva todos pra mesa e pra câmera dele, uma vez
  const lookHere = () => {
    const c = controlsRef.current
    if (!c) return
    const p = c.object.position, t = c.target
    const sent = session.look({ p: [p.x, p.y, p.z], t: [t.x, t.y, t.z] })
    say(sent ? 'Todos vieram pra cá.' : 'Esta mesa está escondida. Libere ela primeiro.', sent)
  }
  return { pings, rulers, ruler, pingAt, lookHere }
}
