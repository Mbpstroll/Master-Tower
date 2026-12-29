// Faixa do que está selecionado, em cima da barra de ferramentas: vários itens (o mestre põe no combate ou remove)
// ou uma área de efeito (AreaBar, qualquer um remove; no celular também).
import Face from '../../ui/Face'
import { areaName } from '../../table/draw'
import type { Area, Token } from '../../table/types'

const MAX_FACES = 5

interface Props {
  count: number // tokens e objetos selecionados
  tokens: Token[]
  isHost: boolean
  combat: string // "Começar combate", "Somar ao combate" ou vazio quando não tem o que fazer
  onCombat: () => void
  onRemove: () => void
  onClear: () => void
}

const Clear = ({ onClick }: { onClick: () => void }) => <button className="x" aria-label="Limpar a seleção" title="Limpar a seleção" onClick={onClick}>×</button>

export default function SelectionBar({ count, tokens, isHost, combat, onCombat, onRemove, onClear }: Props) {
  if (count < 2) return null
  return (
    <section className="sel-bar sel-many" aria-label="Vários selecionados">
      <b className="sel-count">{count} selecionados</b>
      {tokens.length > 0 && <span className="sel-faces">{tokens.slice(0, MAX_FACES).map(t => <Face key={t.id} img={t.img} color={t.color} name={t.name} enemy={t.kind === 'enemy'} />)}</span>}
      {isHost && combat && <button className="btn primary sel-combat" onClick={onCombat}>{combat}</button>}
      {isHost && <button className="btn sel-remove" onClick={onRemove}>Remover</button>}
      <Clear onClick={onClear} />
    </section>
  )
}

export function AreaBar({ area, onRemove, onClear }: { area: Area; onRemove: (id: string) => void; onClear: () => void }) {
  return (
    <section className="sel-bar sel-area" aria-label="Área selecionada">
      <b>{areaName(area)}</b>
      <button className="btn primary remove-area" onClick={() => onRemove(area.id)}>Remover área</button>
      <Clear onClick={onClear} />
    </section>
  )
}
