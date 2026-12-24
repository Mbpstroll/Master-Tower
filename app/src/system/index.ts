// Lista dos sistemas que o mestre escolhe ao criar a mesa.
import { dnd5e } from './dnd5e'
import { coc7 } from './coc7'
import { tower } from './tower'
import type { SystemDef, SystemId } from './types'

export type { SystemDef, SystemId } from './types'

// ordem em que aparecem na tela de entrada
export const SYSTEMS: readonly SystemDef[] = [dnd5e, coc7, tower]
export const DEFAULT_SYSTEM: SystemId = 'free'

export const isSystemId = (v: unknown): v is SystemId => SYSTEMS.some(s => s.id === v)
export const getSystem = (id: SystemId | undefined): SystemDef => SYSTEMS.find(s => s.id === id) ?? tower

// "+3", "−1", "+0"
export const formatMod = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)
