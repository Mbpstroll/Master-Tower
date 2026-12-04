// O que cada página da ficha recebe.
import type { SystemDef } from '../../system'
import type { ListKey, Sheet, SheetOp } from '../../sheet/types'
import type { Token, TokenPatch } from '../../table/types'

export interface PageProps {
  token: Token
  sheet: Sheet
  sys: SystemDef
  op: (o: SheetOp) => void // manda uma mudança da ficha (vira ação 'sheet' da mesa)
  add: (list: ListKey) => void // item novo no fim da lista
  patchToken: (p: TokenPatch) => void // nome, vida e mana são os do token
}
