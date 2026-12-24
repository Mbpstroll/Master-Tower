// Sons que a mesa pede quando muda: compara a mesa de antes com a de depois.
// Funciona igual no mestre e no jogador, com ação, com a visão da névoa ou com a mesa inteira,
// porque só olha o resultado. Puro, testado sem navegador (tests/sons.spec.ts).
import type { Fog, TableState } from '../../table/types'
import { assetShown, isOpen } from '../../table/fog'
import type { SfxName } from './catalog'

export interface ChangeCtx {
  mine: (id: string) => boolean // mensagem mandada desta aba (não toca pra quem mandou)
  dice3d: boolean // com os dados 3D ligados, o som dos dados vem da animação (useDice3d)
}

export function soundsFor(prev: TableState, next: TableState, ctx: ChangeCtx): SfxName[] {
  const out: SfxName[] = []

  // token ou objeto que trocou de lugar (só a altura mudando é o 'settle', sem som).
  // Quem para na parte coberta pela névoa não faz som pra ninguém, nem token de jogador (B-66)
  type Item = { id: string; x: number; z: number }
  const moved = (a: Item[], b: Item[], shown: (fog: Fog, i: Item) => boolean) => {
    if (a === b) return false
    const at = new Map(a.map(i => [i.id, i]))
    return b.some(i => { const o = at.get(i.id); return !!o && (o.x !== i.x || o.z !== i.z) && shown(next.fog, i) })
  }
  if (moved(prev.tokens, next.tokens, isOpen) || moved(prev.assets, next.assets, assetShown)) out.push('token.drop')

  if (prev.openings !== next.openings) {
    const key = (o: { d: string; x: number; z: number }) => `${o.d}:${o.x}:${o.z}`
    const was = new Map(prev.openings.map(o => [key(o), o.open]))
    for (const o of next.openings) {
      const w = was.get(key(o))
      if (o.kind === 'door' && w !== undefined && w !== o.open) { out.push(o.open ? 'door.open' : 'door.close'); break }
    }
  }

  const a = prev.combat, b = next.combat
  if (!a && b) out.push('combat.start')
  else if (a && !b) out.push('combat.end')
  else if (a && b && b.turn && a.turn !== b.turn) out.push('combat.turn')

  if (prev.log !== next.log) {
    const seen = new Set(prev.log.map(e => e.id))
    const fresh = next.log.filter(e => !seen.has(e.id))
    if (fresh.some(e => e.kind === 'msg' && !ctx.mine(e.id))) out.push('chat.msg')
    // um clique por dado (até 8 por mudança); quem toca espaça os repetidos (useSfx)
    if (!ctx.dice3d) {
      const n = fresh.reduce((k, e) => k + (e.kind === 'roll' ? e.results.length : 0), 0)
      for (let k = 0; k < Math.min(8, n); k++) out.push('dice.result')
    }
  }
  return out
}
