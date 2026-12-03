// Limpeza do que chega dos jogadores. Tudo que vem pela rede é não confiável:
// o mestre só aplica valores que passarem por aqui.
import { isAssetId } from '../assets/src'
import { DICE, MAX_DICE, MAX_BONUS } from './dice'

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined)
const int = (v, lo, hi) => { const n = num(v, lo, hi); return n === undefined ? undefined : Math.round(n) }

export function cleanTokenPatch(p) {
  if (!p || typeof p !== 'object') return {}
  const out = {}
  const set = (k, v) => { if (v !== undefined) out[k] = v }
  set('hp', int(p.hp, 0, 9999)); set('hpMax', int(p.hpMax, 1, 9999))
  set('mp', int(p.mp, 0, 9999)); set('mpMax', int(p.mpMax, 1, 9999))
  if (typeof p.name === 'string') out.name = p.name.slice(0, 40)
  if (typeof p.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color)) out.color = p.color
  if (p.img === null || isAssetId(p.img)) out.img = p.img
  return out
}

export function cleanPos(d) {
  const x = num(d?.x, -200, 200), y = num(d?.y, -50, 200), z = num(d?.z, -200, 200)
  return x === undefined || y === undefined || z === undefined ? null : { x, y, z }
}

// Transforma uma ação vinda de um jogador numa ação segura (ou null se for inválida)
export function cleanRoll(a) {
  if (!Array.isArray(a.dice) || a.dice.length < 1 || a.dice.length > MAX_DICE) return null
  if (!a.dice.every(s => DICE.includes(s))) return null
  const bonus = int(a.bonus ?? 0, -MAX_BONUS, MAX_BONUS)
  if (bonus === undefined) return null
  const rid = typeof a.rid === 'string' ? a.rid.slice(0, 24) : ''
  const nick = typeof a.nick === 'string' && a.nick.trim() ? a.nick.trim().slice(0, 30) : 'Sem nome'
  return { type: 'roll', rid, nick, dice: [...a.dice], bonus }
}

export function cleanAction(a) {
  if (a?.type === 'roll') return cleanRoll(a)
  if (!a || typeof a !== 'object' || typeof a.id !== 'string' || a.id.length > 64) return null
  if (a.type === 'moveToken') { const pos = cleanPos(a.pos); return pos ? { type: 'moveToken', id: a.id, pos } : null }
  if (a.type === 'patchToken') { const patch = cleanTokenPatch(a.patch); return Object.keys(patch).length ? { type: 'patchToken', id: a.id, patch } : null }
  return null
}
