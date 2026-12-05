// O que cada página da ficha recebe.
import type { SystemDef } from '../../system'
import type { ListKey, Sheet, SheetOp } from '../../sheet/types'
import type { Token, TokenPatch } from '../../table/types'
import type { FormulaRef, ParsedRoll } from '../../sheet/formula'

export interface PageProps {
  token: Token
  sheet: Sheet
  sys: SystemDef
  op: (o: SheetOp) => void // manda uma mudança da ficha (vira ação 'sheet' da mesa)
  add: (list: ListKey) => void // item novo no fim da lista
  patchToken: (p: TokenPatch) => void // nome, vida e mana são os do token
  refs: FormulaRef[] // nomes que as fórmulas entendem (atributos e outros números)
  // rola no chat com o nome da rolagem ("Adaga: Ataque"); target = alvo do teste (Call of Cthulhu)
  roll: (r: ParsedRoll & { target?: number }, label: string) => void
}
