// Dados 3D (B-17): olha o chat e, a cada rolagem nova, faz os dados caírem no meio da tela.
// Enquanto os dados rolam, a rolagem fica escondida no chat e no pé da ficha (hidden);
// sai quando eles param ou, se a animação travar ou demorar, depois de REVEAL_MS de qualquer jeito.
// Nada aqui vai pela rede: cada pessoa anima a rolagem que já chegou pela ação 'roll'.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { simulate, specsFor } from './simulate'
import { trayFor, HOLD_MS, type DiceBatch } from './tray'
import { personColor } from '../../net/fx'
import type { LogEntry, RollLogEntry } from '../../table/types'
import { store } from '../../ui/storage'
import { sfx } from '../sfx/player'

export const REVEAL_MS = 6000 // tempo limite da animação: passou disso, o resultado sai no chat mesmo assim
const FRESH_MS = 5000 // rolagem feita antes de abrir a mesa (ao entrar ou recarregar) não rola; 5 s de folga pro relógio de cada computador
const MAX_BATCHES = 4 // rolagens animando ao mesmo tempo
const readOn = () => store.get('mesa-dice3d') !== '0'

export function useDice3d(log: readonly LogEntry[]) {
  const [on, setOnState] = useState(readOn)
  const [batches, setBatches] = useState<DiceBatch[]>([])
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set())
  const [shown, setShown] = useState<string[]>([]) // "id=faces" das últimas que pararam (pros testes)
  // o que já estava na mesa quando a tela abriu não rola
  const [known, setKnown] = useState<ReadonlySet<string>>(() => new Set(log.map(e => e.id)))
  const [prevLog, setPrevLog] = useState(log)
  const [openedAt] = useState(() => Date.now())
  const timers = useRef<number[]>([])
  const timed = useRef(new Set<string>()) // rolagens que já têm tempo limite marcado

  // Rolagem nova: esconde já neste render (num efeito, ela piscaria no chat por um quadro antes de sumir)
  if (log !== prevLog) {
    setPrevLog(log)
    const fresh = log.filter(e => !known.has(e.id))
    if (fresh.length) {
      setKnown(new Set([...known, ...fresh.map(e => e.id)]))
      const todo = on ? fresh.filter((e): e is RollLogEntry => e.kind === 'roll' && e.results.length > 0 && e.at > openedAt - FRESH_MS).slice(-MAX_BATCHES) : []
      if (todo.length) {
        // a queda inteira é simulada aqui (leva poucos milissegundos) e a tela só toca a gravação
        const aspect = window.innerWidth / Math.max(1, window.innerHeight)
        const made = todo.map(e => {
          const specs = specsFor(e.results), { halfW, halfD } = trayFor(aspect, specs.length)
          return { id: e.id, color: personColor(e.nick), sim: simulate(specs, e.id, halfW, halfD) }
        })
        setHidden(h => new Set([...h, ...todo.map(e => e.id)]))
        setBatches(bs => [...bs, ...made].slice(-MAX_BATCHES))
      }
    }
  }

  const arrived = useRef(new Map<string, number>()) // quando cada rolagem começou a rolar (pros testes)
  const [last, setLast] = useState('') // "parou:1830" ou "tempo:6004": por que e quando saiu a última (pros testes)
  const reveal = useCallback((id: string, why: 'parou' | 'tempo') => {
    const t0 = arrived.current.get(id)
    if (t0 === undefined) return // já saiu
    arrived.current.delete(id)
    setLast(`${why}:${Math.round(performance.now() - t0)}`)
    setHidden(h => { if (!h.has(id)) return h; const n = new Set(h); n.delete(id); return n })
  }, [])
  const drop = useCallback((id: string) => setBatches(bs => bs.filter(b => b.id !== id)), [])

  // tempo limite de cada rolagem nova: sai no chat de qualquer jeito, e o dado sai da tela
  useEffect(() => {
    for (const b of batches) {
      if (timed.current.has(b.id)) continue
      timed.current.add(b.id)
      sfx('dice.roll')
      arrived.current.set(b.id, performance.now())
      timers.current.push(window.setTimeout(() => reveal(b.id, 'tempo'), REVEAL_MS))
      // segurança: aba escondida não desenha, então o dado sai daqui de qualquer jeito
      timers.current.push(window.setTimeout(() => drop(b.id), REVEAL_MS + HOLD_MS + 2000))
    }
  }, [batches, reveal, drop])

  useEffect(() => () => timers.current.forEach(t => clearTimeout(t)), [])

  const onSettled = useCallback((id: string, faces: string[]) => {
    reveal(id, 'parou')
    sfx('dice.land')
    setShown(s => [...s, `${id}=${faces.join(',')}`].slice(-5))
  }, [reveal])

  const setOn = useCallback((v: boolean) => {
    setOnState(v)
    store.set('mesa-dice3d', v ? '1' : '0')
    if (!v) { setBatches([]); setHidden(new Set()) } // desligou no meio: tudo aparece na hora
  }, [])

  // o chat e a ficha só mostram a rolagem quando os dados param
  const visibleLog = useMemo(() => (hidden.size ? log.filter(e => !hidden.has(e.id)) : log), [log, hidden])
  return { on, setOn, batches, hidden, shown, last, onSettled, onDone: drop, visibleLog }
}
