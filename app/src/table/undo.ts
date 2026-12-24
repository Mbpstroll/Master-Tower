// Desfazer e refazer do cenário (B-69), só do mestre: paredes, portas, janelas, chão, objetos e mapa.
// Cada passo guarda como estavam e como ficaram as partes que mudaram (as listas são imutáveis: guardar é só apontar pra elas).
// Token, ficha, névoa e desenho ficam de fora: são do jogo, e jogador mexe neles. O histórico fica na memória do mestre.
import { setDoor } from './openings'
import { boardOf } from './session'
import type { Action, ActionType, Scenery, SessionState } from './types'

export const MAX_STEPS = 50
interface Step { key: string; at: number; before: Partial<Scenery>; after: Partial<Scenery> }
export type History = Record<string, { past: Step[]; future: Step[] }> // por mesa

const KEYS = Object.keys({ walls: 1, openings: 1, floors: 1, assets: 1, map: 1 } satisfies Record<keyof Scenery, 1>) as (keyof Scenery)[]
// abrir e fechar porta não entra: é jogada. settle (altura do chão) também não: a cena refaz sozinha
const TRACKED: ReadonlySet<ActionType> = new Set(['addWalls', 'eraseWalls', 'clearWalls', 'putOpening', 'moveOpening', 'addFloors', 'eraseFloors',
  'addAsset', 'moveAsset', 'patchAsset', 'remove', 'setMap', 'setMapScale', 'setMapCols'])

// um gesto = um passo: ações com a mesma chave, com menos de `gap` ms entre elas, viram um passo só
function gesture(a: Action): { key: string; gap: number } {
  if (a.type === 'moveAsset' || a.type === 'remove') return { key: a.type, gap: 100 } // grupo: uma ação por objeto, de uma vez
  if (a.type === 'setMapScale') return { key: a.type, gap: 1000 } // controle deslizante
  if (a.type === 'patchAsset' && a.patch.rot === undefined) return { key: `${a.id}:${Object.keys(a.patch).join()}`, gap: 1000 } // tamanho ou nome
  return { key: '', gap: 0 }
}

// chamado a cada ação aplicada pelo mestre
export function record(h: History, before: SessionState, after: SessionState, a: Action, now: number): History {
  const from = boardOf(before, a.b), to = boardOf(after, a.b)
  if (!from || !to) return h
  const { past, future } = h[to.id] ?? { past: [], future: [] }
  if (a.type === 'setDoor' || a.type === 'unlockDoor') {
    // a jogada vale também nos passos guardados: desfazer uma parede não fecha a porta que foi aberta depois
    const door = (p: Partial<Scenery>) => (p.openings ? { ...p, openings: setDoor(p.openings, a.at, a.type === 'setDoor' ? { open: a.open } : { locked: false }) } : p)
    const fix = (l: Step[]) => l.map(s => ({ ...s, before: door(s.before), after: door(s.after) }))
    return { ...h, [to.id]: { past: fix(past), future: fix(future) } }
  }
  const keys = TRACKED.has(a.type) ? KEYS.filter(k => from[k] !== to[k]) : []
  if (!keys.length) return h
  const part = (b: Scenery) => Object.fromEntries(keys.map(k => [k, b[k]])) as Partial<Scenery>
  const { key, gap } = gesture(a), last = past.at(-1)
  const join = !!last && !!key && last.key === key && now - last.at < gap
  const step: Step = join
    ? { key, at: now, before: { ...part(from), ...last.before }, after: { ...last.after, ...part(to) } }
    : { key, at: now, before: part(from), after: part(to) }
  return { ...h, [to.id]: { past: [...(join ? past.slice(0, -1) : past), step].slice(-MAX_STEPS), future: [] } }
}

// tira um passo do histórico: `set` é o que volta pra mesa. null = nada pra desfazer (ou refazer)
export function takeStep(h: History, b: string, dir: 'undo' | 'redo'): { history: History; set: Partial<Scenery> } | null {
  const { past, future } = h[b] ?? { past: [], future: [] }
  const step = dir === 'undo' ? past.at(-1) : future.at(-1)
  if (!step) return null
  // key vazia: depois de desfazer, um gesto novo nunca se junta com este passo
  const done = { ...step, key: '' }
  return dir === 'undo'
    ? { history: { ...h, [b]: { past: past.slice(0, -1), future: [...future, done] } }, set: step.before }
    : { history: { ...h, [b]: { past: [...past, done], future: future.slice(0, -1) } }, set: step.after }
}
