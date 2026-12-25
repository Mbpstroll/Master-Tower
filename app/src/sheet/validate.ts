// Conferência (Zod) das mudanças de ficha que chegam dos jogadores.
// Mesmas regras do table/validate.ts: número fora do limite vira o limite, texto longo é cortado,
// campo inválido de patch é ignorado e mudança sem nada aproveitável vira null.
import { z } from 'zod'
import { LEN, LEVEL, MAX_ITEMS, NUM, QTY, SKILL_KINDS } from './limits'
import { ADJ_IDS, CIRCLES, HIT_DICE, MAX_SLOTS, MAX_SPELLS, PROF_IDS } from './dnd'
import { isAssetId } from '../table/assetId'
import type { SheetOp } from './types'

const int = (lo: number, hi: number) => z.number().transform(n => Math.round(Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : lo))))
const text = (max: number) => z.string().transform(s => s.slice(0, max))
const maybe = <T extends z.ZodType>(s: T) => s.optional().catch(undefined)
const dropUndefined = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]: Exclude<T[K], undefined> }
const Id = z.string().min(1).max(40)
const Color = z.string().regex(/^#[0-9a-f]{6}$/i)

// campos que cada lista aceita num patch (cada campo é opcional; inválido é ignorado)
const patchOf = <S extends z.ZodRawShape>(shape: S) =>
  z.object(shape).transform(dropUndefined).refine(p => Object.keys(p).length > 0)

const name = maybe(text(LEN.name))
const PATCH = {
  attrs: patchOf({ name, value: maybe(int(NUM.min, NUM.max)) }),
  nums: patchOf({ name, value: maybe(int(NUM.min, NUM.max)) }),
  coins: patchOf({ name, value: maybe(int(0, NUM.max)) }),
  bars: patchOf({ name, cur: maybe(int(0, NUM.max)), max: maybe(int(1, NUM.max)), color: maybe(Color) }),
  weapons: patchOf({
    name, damageType: maybe(text(LEN.short)), attack: maybe(text(LEN.formula)), damage: maybe(text(LEN.formula)), desc: maybe(text(LEN.desc)),
  }),
  skills: patchOf({
    name, level: maybe(int(LEVEL.min, LEVEL.max)), attack: maybe(text(LEN.formula)), damage: maybe(text(LEN.formula)), desc: maybe(text(LEN.skillDesc)),
    effect: maybe(text(LEN.skillDesc)), kind: maybe(z.enum(SKILL_KINDS)), quick: maybe(z.boolean()),
    costOn: maybe(z.boolean()), cost: maybe(text(LEN.short)),
    rechargeOn: maybe(z.boolean()), recharge: maybe(text(LEN.short)),
    usesOn: maybe(z.boolean()), uses: maybe(text(LEN.short)),
  }),
  items: patchOf({
    name, qty: maybe(int(QTY.min, QTY.max)), desc: maybe(text(LEN.desc)),
    img: maybe(z.string().refine(isAssetId).nullable()), rarity: name, kind: name, uses: name, effectName: name,
    effect: maybe(text(LEN.desc)), dice: maybe(text(LEN.formula)), dmg: maybe(text(LEN.formula)),
  }),
}
const List = z.enum(['attrs', 'nums', 'bars', 'weapons', 'skills', 'items', 'coins'])

const TextOp = z.discriminatedUnion('field', [
  z.object({ op: z.literal('text'), field: z.literal('title'), value: text(LEN.title) }),
  z.object({ op: z.literal('text'), field: z.literal('alignment'), value: text(LEN.short) }),
  z.object({ op: z.literal('text'), field: z.literal('notes'), value: text(LEN.notes) }),
])
const NumberOp = z.discriminatedUnion('field', [
  z.object({ op: z.literal('number'), field: z.literal('level'), value: int(LEVEL.min, LEVEL.max) }),
  z.object({ op: z.literal('number'), field: z.literal('xp'), value: int(0, 9_999_999) }),
  z.object({ op: z.literal('number'), field: z.literal('magicPoints'), value: int(0, NUM.max) }),
])
const PatchOp = z.discriminatedUnion('list', [
  z.object({ op: z.literal('patch'), list: z.literal('attrs'), id: Id, patch: PATCH.attrs }),
  z.object({ op: z.literal('patch'), list: z.literal('nums'), id: Id, patch: PATCH.nums }),
  z.object({ op: z.literal('patch'), list: z.literal('coins'), id: Id, patch: PATCH.coins }),
  z.object({ op: z.literal('patch'), list: z.literal('bars'), id: Id, patch: PATCH.bars }),
  z.object({ op: z.literal('patch'), list: z.literal('weapons'), id: Id, patch: PATCH.weapons }),
  z.object({ op: z.literal('patch'), list: z.literal('skills'), id: Id, patch: PATCH.skills }),
  z.object({ op: z.literal('patch'), list: z.literal('items'), id: Id, patch: PATCH.items }),
])

const DndPatchSchema = patchOf({
  className: name, race: name, background: name, speed: maybe(text(LEN.name)),
  traits: maybe(text(LEN.desc)), ideals: maybe(text(LEN.desc)), bonds: maybe(text(LEN.desc)), flaws: maybe(text(LEN.desc)), langs: maybe(text(LEN.langs)),
  age: name, height: name, weight: name, eyes: name, skin: name, hair: name, story: maybe(text(LEN.story)), allies: maybe(text(LEN.allies)), treasure: maybe(text(LEN.treasure)),
  inspiration: maybe(z.boolean()), hitDie: maybe(z.literal(HIT_DICE)),
  deathOk: maybe(int(0, 3)), deathFail: maybe(int(0, 3)), temp: maybe(int(0, 9999)),
  prof: maybe(z.partialRecord(z.enum(PROF_IDS), int(0, 2))), adj: maybe(z.partialRecord(z.enum(ADJ_IDS), int(-99, 99))),
  castAttr: maybe(int(-1, 5)), slots: maybe(z.partialRecord(z.enum(CIRCLES), int(0, MAX_SLOTS))), used: maybe(z.partialRecord(z.enum(CIRCLES), int(0, MAX_SLOTS))),
})
const SpellPatchSchema = patchOf({
  name, circle: maybe(int(0, 9)), prepared: maybe(z.boolean()), atk: maybe(z.boolean()),
  damage: maybe(text(LEN.formula)), info: maybe(text(LEN.short)), desc: maybe(text(LEN.spell)),
})

export const SheetOpSchema: z.ZodType<SheetOp, unknown> = z.union([
  z.object({ op: z.literal('text') }).passthrough().pipe(TextOp),
  z.object({ op: z.literal('number') }).passthrough().pipe(NumberOp),
  z.object({ op: z.literal('add'), list: List, id: Id }),
  z.object({ op: z.literal('patch') }).passthrough().pipe(PatchOp),
  z.object({ op: z.literal('dnd'), patch: DndPatchSchema }),
  z.object({ op: z.literal('addSpell'), id: Id, circle: int(0, 9) }),
  z.object({ op: z.literal('patchSpell'), id: Id, patch: SpellPatchSchema }),
  z.object({ op: z.literal('removeSpell'), id: Id }),
  z.object({ op: z.literal('remove'), list: List, id: Id }),
  z.object({ op: z.literal('move'), list: List, id: Id, to: int(0, 99) }),
])

// ---- ficha inteira (vem dentro do estado completo que o mestre manda: B-40) ----
// Só confere o formato; os limites de tamanho seguram uma ficha absurda.
const S = (max: number) => z.string().max(max)
const later = (max: number) => S(max).default('') // campo que ficha salva antes dele não tem
const N = z.number()
const SId = z.string().min(1).max(64)
const many = <T extends z.ZodType>(item: T, max: number) => z.array(item).max(max)
export const FullSheetSchema = z.object({
  title: S(LEN.title), alignment: S(LEN.short), level: N, xp: N, notes: S(LEN.notes), magicPoints: N.optional(),
  attrs: many(z.object({ id: SId, name: S(LEN.name), value: N }), MAX_ITEMS.attrs),
  nums: many(z.object({ id: SId, name: S(LEN.name), value: N }), MAX_ITEMS.nums),
  coins: many(z.object({ id: SId, name: S(LEN.name), value: N }), MAX_ITEMS.coins),
  bars: many(z.object({ id: SId, name: S(LEN.name), cur: N, max: N, color: Color }), MAX_ITEMS.bars),
  weapons: many(z.object({ id: SId, name: S(LEN.name), damageType: S(LEN.short), attack: S(LEN.formula), damage: S(LEN.formula), desc: S(LEN.desc) }), MAX_ITEMS.weapons),
  skills: many(z.object({
    id: SId, name: S(LEN.name), level: N, attack: S(LEN.formula), damage: S(LEN.formula).optional(), desc: S(LEN.skillDesc),
    effect: S(LEN.skillDesc).optional(), kind: z.enum(SKILL_KINDS).optional(), quick: z.boolean().optional(),
    costOn: z.boolean(), cost: S(LEN.short), rechargeOn: z.boolean(), recharge: S(LEN.short), usesOn: z.boolean(), uses: S(LEN.short),
  }), MAX_ITEMS.skills),
  items: many(z.object({
    id: SId, name: S(LEN.name), qty: N, desc: S(LEN.desc),
    img: z.string().refine(isAssetId).nullable().optional(), rarity: S(LEN.name).optional(), kind: S(LEN.name).optional(), uses: S(LEN.name).optional(), effectName: S(LEN.name).optional(),
    effect: S(LEN.desc).optional(), dice: S(LEN.formula).optional(), dmg: S(LEN.formula).optional(),
  }), MAX_ITEMS.items),
  dnd: z.object({
    className: S(LEN.name), race: S(LEN.name), background: S(LEN.name), speed: S(LEN.name),
    traits: S(LEN.desc), ideals: S(LEN.desc), bonds: S(LEN.desc), flaws: S(LEN.desc), langs: S(LEN.langs),
    age: later(LEN.name), height: later(LEN.name), weight: later(LEN.name), eyes: later(LEN.name), skin: later(LEN.name), hair: later(LEN.name),
    story: later(LEN.story), allies: later(LEN.allies), treasure: later(LEN.treasure),
    inspiration: z.boolean(), hitDie: z.literal(HIT_DICE), deathOk: N, deathFail: N, temp: N, tempMax: N,
    prof: z.partialRecord(z.enum(PROF_IDS), N), adj: z.partialRecord(z.enum(ADJ_IDS), N),
    castAttr: N.default(-1), slots: z.partialRecord(z.enum(CIRCLES), N).default({}), used: z.partialRecord(z.enum(CIRCLES), N).default({}),
    spells: many(z.object({ id: SId, name: S(LEN.name), circle: N, prepared: z.boolean(), atk: z.boolean(), damage: S(LEN.formula), info: S(LEN.short), desc: S(LEN.spell) }), MAX_SPELLS).default([]),
  }).optional(),
})
