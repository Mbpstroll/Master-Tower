// Mudanças na ficha. applySheetOp é pura: recebe a ficha e devolve a nova (ou a mesma, se nada mudou).
// Quem chama é table/actions.ts (ação 'sheet'), sempre no mestre.
// Regras daqui valem pra todo mundo, inclusive o mestre:
//  - limite de itens por lista (sheet/limits.ts);
//  - nos sistemas prontos, atributos, números e moedas vêm do modelo: não dá pra criar, tirar, mover nem renomear.
import { blankItem } from './create'
import { applySpell, dndOf, patchDnd } from './dnd'
import { MAX_ITEMS, TEMPLATE_LISTS } from './limits'
import type { SystemDef } from '../system'
import type { ListKey, Sheet, SheetLists, SheetOp } from './types'

type AnyItem = SheetLists[ListKey]

// a lista está presa ao modelo neste sistema?
export const isLockedList = (sys: SystemDef, list: ListKey) => sys.locked && TEMPLATE_LISTS.has(list)

export function applySheetOp(sheet: Sheet, op: SheetOp, sys: SystemDef): Sheet {
  switch (op.op) {
    case 'text':
    case 'number':
      return sheet[op.field] === op.value ? sheet : { ...sheet, [op.field]: op.value }

    case 'dnd':
      return sys.id === 'dnd5e' ? { ...sheet, dnd: patchDnd(dndOf(sheet), op.patch) } : sheet

    case 'addSpell':
    case 'patchSpell':
    case 'removeSpell': {
      if (sys.id !== 'dnd5e') return sheet
      const dnd = dndOf(sheet)
      return { ...sheet, dnd: { ...dnd, spells: applySpell(dnd.spells, op) } }
    }

    case 'add': {
      const list: AnyItem[] = sheet[op.list]
      if (isLockedList(sys, op.list) || list.length >= MAX_ITEMS[op.list] || list.some(it => it.id === op.id)) return sheet
      return { ...sheet, [op.list]: [...list, blankItem(op.list, op.id)] }
    }

    case 'patch': {
      const list: AnyItem[] = sheet[op.list]
      const patch: Record<string, unknown> = { ...op.patch }
      if (isLockedList(sys, op.list)) delete patch.name
      if (!Object.keys(patch).length) return sheet
      let changed = false
      const next = list.map(it => {
        if (it.id !== op.id) return it
        const merged: Record<string, unknown> = { ...it, ...patch }
        // barra: o atual nunca passa do máximo
        if (op.list === 'bars' && typeof merged.cur === 'number' && typeof merged.max === 'number') merged.cur = Math.min(merged.cur, merged.max)
        if (Object.keys(merged).every(k => merged[k] === (it as unknown as Record<string, unknown>)[k])) return it
        changed = true
        return merged as unknown as AnyItem
      })
      return changed ? { ...sheet, [op.list]: next } : sheet
    }

    case 'remove': {
      const list: AnyItem[] = sheet[op.list]
      if (isLockedList(sys, op.list) || !list.some(it => it.id === op.id)) return sheet
      return { ...sheet, [op.list]: list.filter(it => it.id !== op.id) }
    }

    case 'move': {
      // arrastar pra reordenar: tira da posição atual e põe em "to"
      const list: AnyItem[] = sheet[op.list]
      const from = list.findIndex(it => it.id === op.id)
      const to = Math.max(0, Math.min(list.length - 1, Math.round(op.to)))
      if (isLockedList(sys, op.list) || from < 0 || from === to) return sheet
      const next = [...list]
      const [it] = next.splice(from, 1)
      next.splice(to, 0, it)
      return { ...sheet, [op.list]: next }
    }
  }
}
