// Biblioteca do mestre (B-62 personagens + B-33 inimigos): regras puras, sem tela e sem rede.
// Fica só do lado do mestre (não vai na mesa nem pros jogadores). Quem guarda e lê é o store.ts.
//   entryFromToken  token (+ ficha) -> item da biblioteca; salvar de novo atualiza o mesmo item
//   upsert/remove   mexem na lista (com limite por tipo)
//   placeAction     item -> ação 'addToken' pra colocar na mesa (personagem volta inteiro, inimigo cheio e numerado)
import type { SystemId } from '../system'
import type { Sheet } from '../sheet/types'
import type { Action, Token } from '../table/types'

export type LibraryKind = 'character' | 'enemy'
export const MAX_EACH = 100 // por tipo: o navegador guarda uns 5 MB e uma ficha cheia passa de 10 KB

export interface LibraryEntry {
  id: string
  kind: LibraryKind // character = token de jogador (com ficha); enemy = inimigo (sem ficha)
  system: SystemId // a ficha só serve no mesmo sistema: a lista mostra só os da sessão
  name: string
  color: string
  img: string | null
  hp: number
  hpMax: number
  mp: number
  mpMax: number
  sheet?: Sheet // só personagem, e só se a ficha já foi mexida
  savedAt: number
}

export const kindOf = (t: Token): LibraryKind => (t.kind === 'enemy' ? 'enemy' : 'character')

// "Goblin 2" colocado a partir do item "Goblin" volta como "Goblin" ao atualizar
const baseName = (name: string, prev?: LibraryEntry) => {
  const m = prev && /^(.*) \d+$/.exec(name)
  return m && m[1] === prev.name ? prev.name : name
}

// prev = o item de onde o token veio (se ainda existe): o id fica o mesmo, então salvar de novo atualiza
export function entryFromToken(t: Token, sheet: Sheet | undefined, system: SystemId, id: string, now: number, prev?: LibraryEntry): LibraryEntry {
  const kind = kindOf(t)
  return {
    id: prev?.id ?? id, kind, system, name: baseName(t.name, prev), color: t.color, img: t.img,
    hp: t.hp, hpMax: t.hpMax, mp: t.mp, mpMax: t.mpMax,
    ...(kind === 'character' && sheet ? { sheet } : {}), savedAt: now,
  }
}

// põe ou troca o item. null = passou do limite desse tipo (nada muda)
export function upsert(list: LibraryEntry[], e: LibraryEntry): LibraryEntry[] | null {
  if (list.some(it => it.id === e.id)) return list.map(it => (it.id === e.id ? e : it))
  if (list.filter(it => it.kind === e.kind).length >= MAX_EACH) return null
  return [...list, e]
}
export const removeEntry = (list: LibraryEntry[], id: string) => list.filter(it => it.id !== id)

// o que aparece pra esta sessão, por tipo e por nome
export const shownFor = (list: LibraryEntry[], system: SystemId, kind: LibraryKind) =>
  list.filter(it => it.system === system && it.kind === kind).sort((a, b) => a.name.localeCompare(b.name, 'pt'))

// inimigo entra numerado: o menor número livre entre os nomes que já estão na sessão
export function enemyName(base: string, names: string[]): string {
  const taken = new Set(names)
  let n = 1
  while (taken.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

// colocar na mesa. names = nomes de todos os tokens da sessão (pra numerar inimigo)
export function placeAction(e: LibraryEntry, tokenId: string, names: string[]): Action {
  const init = { kind: e.kind === 'enemy' ? 'enemy' as const : 'player' as const, color: e.color, img: e.img, hpMax: e.hpMax, mpMax: e.mpMax, lib: e.id }
  if (e.kind === 'enemy') return { type: 'addToken', id: tokenId, init: { ...init, name: enemyName(e.name, names) } } // vida e mana cheias
  // personagem volta inteiro: vida e mana como estavam e a ficha (cópia: a mesa não divide objeto com a biblioteca)
  return { type: 'addToken', id: tokenId, init: { ...init, name: e.name, hp: e.hp, mp: e.mp }, ...(e.sheet ? { sheet: structuredClone(e.sheet) } : {}) }
}
