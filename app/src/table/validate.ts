// Limpeza do que chega dos jogadores. Tudo que vem pela rede é não confiável:
// o mestre só aplica valores que passarem por aqui.
// O TypeScript confere o nosso código; o Zod confere os dados na chegada (e gera o tipo junto).
// Regra: número fora do limite é ajustado pro limite; campo inválido de patch é ignorado;
// ação sem nada aproveitável vira null.
import { z } from 'zod'
import { MAX_DICE, MAX_BONUS, MAX_LOG, MAX_MSG, isDieSides } from './dice'
import { FullSheetSchema, SheetOpSchema } from '../sheet/validate'
import { isSystemId, type SystemId } from '../system'
import { MAX_AREA_SIZE, MAX_AREAS, MAX_STROKE_PTS, MAX_STROKES } from './actions'
import { MAX_COMBAT } from './combat'
import { FLOOR_MAX_H, floorCells, MAX_FLOOR_CELLS, MAX_FLOOR_COORD } from './floors'
import { fogCells, MAX_FOG_CELLS } from './fog'
import { MAX_MAP_CELLS } from './mapSize'
import { MAX_OPENINGS, PLAIN } from './openings'
import { MAX_WALL_CELLS, MAX_WALL_COORD, WALL_MAX_H } from './walls'
import { MAX_BOARD_NAME, MAX_BOARDS, SESSION_KEYS } from './session'
import type { Action, DieSides, PlayerAction, SessionState, TableState, TokenPatch } from './types'

// id de arquivo no estado: asset da página do Claude ou blob: URL no modo local
export const isAssetId = (s: unknown): s is string => typeof s === 'string' && (/^[A-Za-z0-9]{16,64}$/.test(s) || s.startsWith('blob:'))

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
  init: Id.optional().catch(undefined), // rolagem de iniciativa (B-16)
})

const SheetSchema = z.object({ type: z.literal('sheet'), tokenId: Id, op: SheetOpSchema })

// ---- desenho (B-28) e área (B-29) ----
const Hex = z.string().regex(/^#[0-9a-f]{6}$/i)
const r2 = (n: number) => Math.round(n * 100) / 100
// pontos x, y, z em sequência: de 2 a MAX_STROKE_PTS pontos, cada número no limite da mesa e com 2 casas
export const StrokePtsSchema = z.array(z.number().finite()).min(6).max(MAX_STROKE_PTS * 3)
  .refine(a => a.length % 3 === 0)
  .transform(a => a.map((n, i) => r2(Math.max(i % 3 === 1 ? -50 : -200, Math.min(200, n)))))
// by vem do mestre (nome de quem mandou); o que o jogador mandar aqui é trocado
export const StrokeShape = z.object({ id: Id, color: Hex, pts: StrokePtsSchema, by: z.string().catch('').transform(s => s.trim().slice(0, 30)) })
export const AreaShape = z.object({
  id: Id,
  shape: z.enum(['circle', 'cone', 'line']),
  color: Hex,
  o: PosSchema.transform(p => ({ x: r2(p.x), y: r2(p.y), z: r2(p.z) })),
  dir: z.number().finite().transform(n => r2(Math.atan2(Math.sin(n), Math.cos(n)))),
  size: clampInt(1, MAX_AREA_SIZE),
  angle: clampInt(15, 180).catch(53),
})
const AddStrokeSchema = z.object({ type: z.literal('addStroke'), stroke: StrokeShape })
const EraseStrokeSchema = z.object({ type: z.literal('eraseStroke'), id: Id })
const AddAreaSchema = z.object({ type: z.literal('addArea'), area: AreaShape })
const RemoveAreaSchema = z.object({ type: z.literal('removeArea'), id: Id })

// mensagem de texto (B-22): texto puro, sem vazio, até MAX_MSG; nick e at do jogador são descartados (o mestre preenche)
const SaySchema = z.object({
  type: z.literal('say'),
  id: z.string().min(1).max(24),
  text: z.string().transform(s => s.replace(/\r/g, '').trim().slice(0, MAX_MSG)).refine(s => s.length > 0),
})

// ---- música (B-04) ----
const AssetRefSchema = z.object({ id: z.string().refine(isAssetId), enc: z.enum(['raw', 'b64']) })
export const YT_ID = /^[A-Za-z0-9_-]{11}$/
const MusicSrcSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('yt'), id: z.string().regex(YT_ID) }),
  z.object({ kind: z.literal('file'), src: AssetRefSchema }),
])
export const MAX_TRACK_S = 24 * 3600 // nenhuma faixa passa de 24 h
const TrackPos = z.number().finite().transform(n => Math.round(Math.max(0, Math.min(MAX_TRACK_S, n)) * 100) / 100)
const MusicOpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('set'), src: MusicSrcSchema, name: z.string().transform(s => s.trim().slice(0, 80) || 'Música') }),
  z.object({ op: z.literal('play'), pos: TrackPos }),
  z.object({ op: z.literal('pause'), pos: TrackPos }),
  z.object({ op: z.literal('seek'), pos: TrackPos }),
  z.object({ op: z.literal('loop'), on: z.boolean(), pos: TrackPos }),
  z.object({ op: z.literal('stop') }),
])
// by e at do jogador são descartados: o mestre preenche
const MusicActionSchema = z.object({ type: z.literal('music'), m: MusicOpSchema })

// ---- combate (B-16): o jogador só pede a DES da ficha (Call of Cthulhu) e passa a vez ----
const CombatPlayerSchema = z.object({ type: z.literal('combat'), c: z.discriminatedUnion('op', [
  z.object({ op: z.literal('fixed'), id: Id }),
  z.object({ op: z.literal('add'), id: Id }),
  z.object({ op: z.literal('next'), cur: z.string().max(64) }),
]) })

export const PlayerActionSchema = z.discriminatedUnion('type', [MoveTokenSchema, PatchTokenSchema, RollSchema, SheetSchema,
  AddStrokeSchema, EraseStrokeSchema, AddAreaSchema, RemoveAreaSchema, SaySchema, MusicActionSchema, CombatPlayerSchema])

// levar token de jogador pra outra mesa liberada (B-36)
const TokenToBoardSchema = z.object({ type: z.literal('tokenToBoard'), b: Id, id: Id, to: Id })

// Transforma uma ação vinda de um jogador numa ação segura (ou null se for inválida).
// b = mesa onde a ação acontece (B-36): se vier inválida, a ação toda é recusada (cair na mesa errada é pior)
export function cleanAction(a: unknown): (PlayerAction | Extract<Action, { type: 'tokenToBoard' }>) & { b?: string } | null {
  const b = a && typeof a === 'object' && 'b' in a ? a.b : undefined
  if (b !== undefined && !Id.safeParse(b).success) return null
  const t = TokenToBoardSchema.safeParse(a)
  if (t.success) return t.data
  const r = PlayerActionSchema.safeParse(a)
  return !r.success ? null : b === undefined ? r.data : { ...r.data, b: b as string }
}

// ---- estado completo que o jogador recebe do mestre (B-40) ----
// O jogador confia no mestre pra regra do jogo, mas não pra formato: um estado mal formado
// (bug ou "mestre" mal-intencionado na conexão direta) é ignorado em vez de quebrar a tela.
const Num = z.number()
const Str = (max: number) => z.string().max(max)
const Asset = z.object({ id: z.string().refine(isAssetId), enc: z.enum(['raw', 'b64']) })
const TokenSchema = z.object({
  id: Id, kind: z.enum(['player', 'enemy']), name: Str(40), color: z.string().regex(/^#[0-9a-f]{6}$/i),
  hp: Num, hpMax: Num, mp: Num, mpMax: Num, img: z.string().refine(isAssetId).nullable(), x: Num, y: Num, z: Num,
  lib: Id.optional(), // biblioteca do mestre (B-62/B-33)
})
const TableAssetSchema = z.object({
  id: Id, kind: z.enum(['barrel', 'crate', 'table', 'chest', 'glb']), name: Str(80), src: Asset.optional(),
  rot: Num, scale: Num, x: Num, y: Num, z: Num,
})
const MapSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('placeholder'), scale: Num, name: Str(80).optional() }),
  z.object({ kind: z.literal('glb'), src: Asset, name: Str(80), scale: Num }),
  z.object({
    kind: z.literal('image'), src: Asset, name: Str(80), scale: Num,
    px: z.object({ w: Num.positive(), h: Num.positive() }).optional(), cols: Num.int().min(1).max(MAX_MAP_CELLS).optional(),
  }),
])
const RollLogSchema = z.object({
  kind: z.literal('roll'), id: Str(40), nick: Str(30), dice: z.array(z.custom<DieSides>(isDieSides)).max(MAX_DICE),
  bonus: Num, results: z.array(z.object({ s: z.custom<DieSides>(isDieSides), v: Num })).max(MAX_DICE), total: Num, at: Num,
  label: Str(80).optional(), target: Num.optional(),
})
const MsgLogSchema = z.object({ kind: z.literal('msg'), id: Str(40), nick: Str(30), text: Str(MAX_MSG), at: Num })
const LogSchema = z.discriminatedUnion('kind', [RollLogSchema, MsgLogSchema])
const WallCoord = z.number().int().min(-MAX_WALL_COORD).max(MAX_WALL_COORD)
const FloorCoord = z.number().int().min(-MAX_FLOOR_COORD).max(MAX_FLOOR_COORD), FloorLen = z.number().int().min(1).max(MAX_FLOOR_COORD * 2)
export const TableStateSchema = z.object({
  v: Num, rev: Num, system: z.custom<SystemId>(isSystemId), map: MapSchema,
  log: z.array(LogSchema).max(MAX_LOG),
  tokens: z.array(TokenSchema).max(500),
  assets: z.array(TableAssetSchema).max(500),
  sheets: z.record(Id, FullSheetSchema),
  // mestre de antes do B-28 não manda: vira lista vazia
  strokes: z.array(z.object({ id: Id, color: z.string().regex(/^#[0-9a-f]{6}$/i), pts: z.array(Num).max(MAX_STROKE_PTS * 3), by: Str(30).catch('') })).max(MAX_STROKES).default([]),
  areas: z.array(z.object({ id: Id, shape: z.enum(['circle', 'cone', 'line']), color: z.string().regex(/^#[0-9a-f]{6}$/i),
    o: z.object({ x: Num, y: Num, z: Num }), dir: Num, size: Num, angle: Num })).max(MAX_AREAS).default([]),
  // mestre de antes do B-35 não manda: sem paredes. Tamanho limitado: um trecho gigante travaria a tela do jogador
  walls: z.array(z.object({ d: z.enum(['x', 'z']), x: WallCoord, z: WallCoord, len: z.number().int().min(1).max(MAX_WALL_COORD * 2),
    y: Num, h: Num.min(0).max(WALL_MAX_H), color: z.string().regex(/^#[0-9a-f]{6}$/i), foot: Num.min(0).max(50).optional() })).max(MAX_WALL_CELLS).default([]),
  openings: z.array(z.object({ d: z.enum(['x', 'z']), x: WallCoord, z: WallCoord, kind: z.enum(['door', 'window']), open: z.boolean(),
    // mestre de antes do B-55 não manda: porta simples
    wide: z.boolean().default(false), metal: z.boolean().default(false), color: z.string().regex(/^#[0-9a-f]{6}$/i).default(PLAIN.color), locked: z.boolean().default(false) })).max(MAX_OPENINGS).default([]),
  // mestre de antes do B-54 não manda: sem chão. O total é conferido também: poucos retângulos gigantes travariam a tela
  floors: z.array(z.object({ x: FloorCoord, z: FloorCoord, w: FloorLen, l: FloorLen, h: Num.min(0).max(FLOOR_MAX_H), color: z.string().regex(/^#[0-9a-f]{6}$/i) }))
    .max(MAX_FLOOR_CELLS).refine(f => floorCells(f) <= MAX_FLOOR_CELLS).default([]),
  // mestre de antes do B-30 não manda: sem névoa
  fog: z.object({ on: z.boolean(), open: z.array(z.object({ x: FloorCoord, z: FloorCoord, w: FloorLen, l: FloorLen })).max(MAX_FOG_CELLS) })
    .refine(f => fogCells(f) <= MAX_FOG_CELLS).default({ on: false, open: [] }),
  // mestre de antes do B-04 não manda: sem música
  music: z.object({ src: MusicSrcSchema, name: Str(80), by: Str(30), playing: z.boolean(), pos: Num, at: Num, loop: z.boolean() }).nullable().default(null),
  // mestre de antes do B-16 não manda: sem combate
  combat: z.object({ round: Num, turn: Id.nullable(), list: z.array(z.object({ id: Id, init: Num.nullable() })).max(MAX_COMBAT) }).nullable().default(null),
})

// sessão com várias mesas (B-36): o que é da sessão + até 3 mesas, cada uma com o formato de mesa acima
const sessionMask = Object.fromEntries(SESSION_KEYS.map(k => [k, true])) as { [K in (typeof SESSION_KEYS)[number]]: true }
export const BoardPartSchema = TableStateSchema.omit(sessionMask)
const BoardSchema = BoardPartSchema.extend({ id: Id, name: Str(MAX_BOARD_NAME), open: z.boolean() })
export const SessionStateSchema = TableStateSchema.pick(sessionMask).extend({
  boards: z.array(BoardSchema).min(1).max(MAX_BOARDS).refine(l => new Set(l.map(b => b.id)).size === l.length),
})
export function parseSession(s: unknown): SessionState | null {
  const r = SessionStateSchema.safeParse(s)
  if (r.success) return r.data as SessionState
  console.warn('[mesa] sessão do mestre ignorada: formato inválido', r.error.issues.slice(0, 3))
  return null
}

// Estado vindo do mestre: devolve o estado conferido ou null (e avisa no console por quê)
export function parseState(s: unknown): TableState | null {
  const r = TableStateSchema.safeParse(s)
  if (r.success) return r.data as TableState
  console.warn('[mesa] estado do mestre ignorado: formato inválido', r.error.issues.slice(0, 3))
  return null
}
