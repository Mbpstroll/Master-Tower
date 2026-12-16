// Coisas passageiras da mesa (B-26 régua, B-27 ping, B-31 câmera do mestre) e a cor de cada pessoa.
// Nada disso muda a mesa nem fica salvo: a régua vai na presença, o ping e a câmera são mensagens da sala.
// Tudo que vem da rede é conferido aqui antes de chegar na tela.
import { z } from 'zod'
import type { Pos } from '../table/types'
import type { AreaDraft, RulerPresence } from './types'

export const HEX = /^#[0-9a-f]{6}$/i
const LIMIT = 500 // nenhuma coordenada da mesa passa disso
const coord = z.number().finite().min(-LIMIT).max(LIMIT)

// cores das pessoas: 10, uma pra cada lugar da mesa
export const PERSON_COLORS = ['#f2c14e', '#4fc3f7', '#ef5350', '#66bb6a', '#ba68c8', '#ff8a65', '#4db6ac', '#f06292', '#9ccc65', '#7986cb'] as const

// cor fixa a partir do nome: a mesma pessoa fica com a mesma cor, mesmo depois de recarregar
export function personColor(nick: string): string {
  let h = 0
  for (const ch of nick.trim().toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return PERSON_COLORS[h % PERSON_COLORS.length]
}
// cor de alguém da sala: a que ele anunciou, se for válida; senão a do nome
export const colorOf = (presence: { color?: unknown; nick?: unknown } | undefined): string =>
  typeof presence?.color === 'string' && HEX.test(presence.color) ? presence.color
    : personColor(typeof presence?.nick === 'string' ? presence.nick : '')

const PosSchema = z.object({ x: coord, y: coord, z: coord })
export const PingSchema = PosSchema
export const LookSchema = z.object({ p: z.tuple([coord, coord, coord]), t: z.tuple([coord, coord, coord]) })
// tentar abrir porta trancada (B-55): o quadrado da porta
export const KnockSchema = z.object({ d: z.enum(['x', 'z']), x: z.number().int(), z: z.number().int() })
export const KNOCK_GAP = 500 // de uma mesma pessoa, no máximo uma tentativa nesse intervalo
const RulerSchema = z.object({ a: PosSchema, b: PosSchema })

export function cleanRuler(r: unknown): RulerPresence | null {
  const p = RulerSchema.safeParse(r)
  return p.success ? { a: pick(p.data.a), b: pick(p.data.b) } : null
}
const pick = (p: Pos): Pos => ({ x: p.x, y: p.y, z: p.z })

// desenho ao vivo (B-28): até 150 pontos enquanto desenha (ao soltar, simplifica pra no máximo 100)
export const LIVE_STROKE_PTS = 150
const LiveStrokeSchema = z.array(coord).min(3).max(LIVE_STROKE_PTS * 3).refine(a => a.length % 3 === 0)
export function cleanLiveStroke(s: unknown): number[] | null {
  const p = LiveStrokeSchema.safeParse(s)
  return p.success ? p.data : null
}
const AreaDraftSchema = z.object({
  shape: z.enum(['circle', 'cone', 'line']), o: PosSchema, dir: z.number().finite(),
  size: z.number().int().min(1).max(40), angle: z.number().int().min(15).max(180),
})
export function cleanAreaDraft(a: unknown): AreaDraft | null {
  const p = AreaDraftSchema.safeParse(a)
  return p.success ? { shape: p.data.shape, o: pick(p.data.o), dir: p.data.dir, size: p.data.size, angle: p.data.angle } : null
}

export const PING_MS = 3000 // quanto tempo o sinal fica pulsando
export const PING_GAP = 250 // de uma mesma pessoa, no máximo um ping nesse intervalo
export const MAX_PINGS = 20 // na tela ao mesmo tempo
