// Mesa em arquivo (B-37): o que entra no arquivo e como ele vira uma mesa nova na sessão. Puro, sem navegador.
// Os arquivos usados (mapa, retratos, .glb) e o formato do .mesa ficam em assets/boardPack.ts.
// Entra tudo que é da mesa (BoardPart), menos o combate; chat e música são da sessão e ficam de fora.
// Funcionalidade nova de mesa entra sozinha; se guardar ids próprios ou arquivos, passa por newIds ou mapFiles.
import { z } from 'zod'
import { FullSheetSchema } from '../sheet/validate'
import { isSystemId, type SystemId } from '../system'
import { boardPart, MAX_BOARD_NAME } from './session'
import { newId } from './state'
import type { AssetRef, BoardAction, BoardPart, SessionState } from './types'
import { BoardPartSchema } from './validate'

export type FileKind = 'image' | 'glb'

export const BoardFileSchema = z.object({
  system: z.custom<SystemId>(isSystemId),
  name: z.string().max(MAX_BOARD_NAME),
  board: BoardPartSchema,
  sheets: z.record(z.string().max(64), FullSheetSchema),
})
export interface BoardFile { system: SystemId; name: string; board: BoardPart; sheets: SessionState['sheets'] }

// a mesa b pronta pra ir pro arquivo. withPlayers = leva os personagens dos jogadores, com a ficha
export function toBoardFile(s: SessionState, b: string, withPlayers: boolean): BoardFile | null {
  const from = s.boards.find(it => it.id === b)
  if (!from) return null
  const tokens = from.tokens.filter(t => withPlayers || t.kind !== 'player')
  const sheets = Object.fromEntries(tokens.filter(t => s.sheets[t.id]).map(t => [t.id, s.sheets[t.id]]))
  return { system: s.system, name: from.name, board: { ...boardPart(from), tokens, combat: null }, sheets }
}

// passa por todo arquivo que a mesa usa e troca pelo que f devolver. who = de quem é (pro aviso de arquivo que sumiu)
export function mapFiles(file: BoardFile, f: (src: AssetRef, kind: FileKind, who: string) => AssetRef): BoardFile {
  const b = file.board
  const image = (id: string, who: string) => f({ id, enc: 'raw' }, 'image', who).id
  const board = {
    ...b,
    map: b.map.kind === 'placeholder' ? b.map : { ...b.map, src: f(b.map.src, b.map.kind, b.map.name) },
    tokens: b.tokens.map(t => (t.img ? { ...t, img: image(t.img, t.name) } : t)),
    assets: b.assets.map(a => (a.src ? { ...a, src: f(a.src, 'glb', a.name) } : a)),
  }
  const sheets = Object.fromEntries(Object.entries(file.sheets).map(([id, s]) => [id, { ...s, items: s.items.map(it => (it.img ? { ...it, img: image(it.img, it.name) } : it)) }]))
  return { ...file, board, sheets }
}

// a mesa do arquivo vira a ação que cria a mesa. Tudo ganha id novo: o mesmo arquivo pode entrar duas vezes na sessão
export function importAction(file: BoardFile, id: string): Extract<BoardAction, { type: 'addBoard' }> {
  const sheets: SessionState['sheets'] = {}
  const newIds = <T extends { id: string }>(list: T[], prefix: string) => list.map(it => ({ ...it, id: newId(prefix) }))
  const tokens = newIds(file.board.tokens, 't')
  file.board.tokens.forEach((t, i) => { if (t.kind === 'player' && file.sheets[t.id]) sheets[tokens[i].id] = file.sheets[t.id] })
  const board: BoardPart = {
    ...file.board, tokens, combat: null,
    assets: newIds(file.board.assets, 'a'), strokes: newIds(file.board.strokes, 's'), areas: newIds(file.board.areas, 'e'),
  }
  return { type: 'addBoard', id, name: file.name, board, sheets }
}
