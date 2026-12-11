// Acerto de relógio jogador-mestre (B-04): a música de todo mundo é calculada pela hora do mestre.
// O jogador pergunta 'time' { q, t }; o mestre responde 'clock' { q, t, h } na hora.
// Fica a resposta de ida e volta mais rápida (a mais precisa): diferença = h + ida e volta/2 - agora,
// e a hora do mestre agora é Date.now() + diferença.
import { z } from 'zod'
import type { Room, WireMessages } from './types'

const TimeSchema = z.object({ q: z.string().min(1).max(24), t: z.number().finite() })
const ClockSchema = z.object({ q: z.string().min(1).max(24), t: z.number().finite(), h: z.number().finite() })
const CLOCK_EVERY = 20000 // o jogador refaz a pergunta de tempos em tempos (o relógio do computador anda diferente)
const CLOCK_SAMPLES = 5 // perguntas seguidas ao entrar

// mestre: responde cada pergunta com o relógio daqui. Devolve a função que para de responder
export function answerClock(room: Room): () => void {
  return room.on('time', msg => {
    if (msg.isMe && msg.sameTab) return
    const p = TimeSchema.safeParse(msg.data)
    if (!p.success) return
    const reply: WireMessages['clock'] = { q: p.data.q, t: p.data.t, h: Date.now() }
    room.emit('clock', reply).catch(() => {})
  })
}

// jogador: pergunta ao entrar e de tempos em tempos; só aceita resposta a pergunta dele e vinda do mestre.
// restart(): o mestre pode ter voltado em outro computador, então esquece a melhor amostra e pergunta de novo
export function askClock(room: Room, fromHost: (peer: string) => boolean, onOffset: (off: number) => void) {
  const asked = new Map<string, number>()
  let best = { rtt: Infinity, at: 0 }
  const ask = () => {
    const q = Math.random().toString(36).slice(2, 10)
    const t = Date.now()
    asked.set(q, t)
    if (asked.size > 20) asked.delete(asked.keys().next().value!)
    const msg: WireMessages['time'] = { q, t }
    room.emit('time', msg).catch(() => {})
  }
  const off = room.on('clock', msg => {
    const p = ClockSchema.safeParse(msg.data)
    if (!p.success) return
    const { q, t, h } = p.data
    if (asked.get(q) !== t) return // não é resposta a uma pergunta minha
    asked.delete(q)
    if (!fromHost(msg.peer)) return
    const now = Date.now(), rtt = now - t
    // a amostra vale se foi mais rápida que a melhor, ou se a melhor já está velha (o relógio anda)
    if (rtt <= best.rtt || now - best.at > 3 * CLOCK_EVERY) {
      best = { rtt, at: now }
      onOffset(h + rtt / 2 - now)
    }
  })
  const burst = () => { for (let i = 0; i < CLOCK_SAMPLES; i++) setTimeout(ask, i * 300) }
  burst()
  const timer = setInterval(ask, CLOCK_EVERY)
  return {
    stop: () => { off(); clearInterval(timer) },
    restart: () => { best = { rtt: Infinity, at: 0 }; burst() },
  }
}
