import type { ComponentType } from 'react'
import type { PrefKey } from '../storage'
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
  add: (list: ListKey) => string // item novo no fim da lista; devolve o id dele
  onPortrait?: (f: File) => void // envia e troca o retrato do token; sem isso, a pessoa não pode enviar arquivo
  onItemImage?: (id: string, f: File) => void // o mesmo pra imagem de um item
  busy: boolean // tem arquivo sendo enviado
  patchToken: (p: TokenPatch) => void // nome, vida e mana são os do token
  refs: FormulaRef[] // nomes que as fórmulas entendem (atributos e outros números)
  // rola no chat com o nome da rolagem ("Adaga: Ataque"); target = alvo do teste (Call of Cthulhu)
  // initiative: também entra na lista do combate, se o token estiver lá esperando a dele
  roll: (r: ParsedRoll & { target?: number }, label: string, initiative?: boolean) => void
}

// O que muda na janela da ficha de um sistema pra outro (B-71)
export interface SheetSkin {
  pages: readonly { id: string; label: string; Page: ComponentType<PageProps> }[]
  className: string // vazio = visual básico, com retrato pequeno e nome no topo
  Header?: ComponentType<PageProps> // topo próprio, em cima das abas
  themes: boolean // tem modo claro e escuro
  rectKey: PrefKey // lugar e tamanho da janela
  width: number // largura na primeira vez
}
