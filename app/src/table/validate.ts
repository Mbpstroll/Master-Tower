// Limpeza do que chega dos jogadores. Tudo que vem pela rede é não confiável:
// o mestre só aplica valores que passarem por aqui.
// O TypeScript confere o nosso código; o Zod confere os dados na chegada (e gera o tipo junto).
// Regra: número fora do limite é ajustado pro limite; campo inválido de patch é ignorado;
// ação sem nada aproveitável vira null.
import { z } from 'zod'
import { isAssetId } from '../assets/src'
import { MAX_DICE, MAX_BONUS, isDieSides } from './dice'
import { SheetOpSchema } from '../sheet/validate'
import type { DieSides, PlayerAction, TokenPatch } from './types'

const clamp = (lo: number, hi: number) => z.number().transform(n => Math.max(lo, Math.min(hi, n)))
const clampInt = (lo: number, hi: number) => clamp(lo, hi).transform(n => Math.round(n))
// campo opcional que, se vier inválido, é só ignorado
const maybe = <T extends z.ZodType>(s: T) => s.optional().catch(undefined)
const dropUndefined = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]: Exclude<T[K], undefined> }

export const TokenPatchSchema = z.object({
  hp: maybe(clampInt(0, 9999)),
  hpMax: maybe(clampInt(1, 9999)),
  mp: maybe(clampInt(0, 9999)),
  mpMax: maybe(clampInt(1, 9999)),
  name: maybe(z.string().transform(s => s.slice(0, 40))),
  color: maybe(z.string().regex(/^#[0-9a-f]{6}$/i)),
  img: maybe(z.union([z.null(), z.string().refine(isAssetId)])),
}).transform((p): TokenPatch => dropUndefined(p))

export const PosSchema = z.object({ x: clamp(-200, 200), y: clamp(-50, 200), z: clamp(-200, 200) })

const Id = z.string().max(64)

const MoveTokenSchema = z.object({ type: z.literal('moveToken'), id: Id, pos: PosSchema })
const PatchTokenSchema = z.object({
  type: z.literal('patchToken'),
  id: Id,
  patch: TokenPatchSchema.refine(p => Object.keys(p).length > 0),
})
const RollSchema = z.object({
  type: z.literal('roll'),
  rid: z.string().catch('').transform(s => s.slice(0, 24)),
  nick: z.string().catch('').transform(s => s.trim().slice(0, 30) || 'Sem nome'),
  dice: z.array(z.custom<DieSides>(isDieSides)).min(1).max(MAX_DICE),
  bonus: z.number().nullish().transform(v => Math.round(Math.max(-MAX_BONUS, Math.min(MAX_BONUS, v ?? 0)))),
  label: z.string().optional().catch(undefined).transform(s => (s ? s.trim().slice(0, 80) || undefined : undefined)),
  target: z.number().int().min(1).max(9999).optional().catch(undefined),
})

const SheetSchema = z.object({ type: z.literal('sheet'), tokenId: Id, op: SheetOpSchema })

export const PlayerActionSchema = z.discriminatedUnion('type', [MoveTokenSchema, PatchTokenSchema, RollSchema, SheetSchema])

// Transforma uma ação vinda de um jogador numa ação segura (ou null se for inválida)
export function cleanAction(a: unknown): PlayerAction | null {
  const r = PlayerActionSchema.safeParse(a)
  return r.success ? r.data : null
}
