// Faixa do que está selecionado, em cima da barra de ferramentas: vários itens (o mestre põe no combate ou remove)
// ou uma área de efeito (qualquer um remove).
import Face from '../../ui/Face'
import { areaName } from '../../table/draw'
import type { Area, Token } from '../../table/types'

const MAX_FACES = 5

interface Props {
  count: number // tokens e objetos selecionados
  tokens: Token[]
  area: Area | null
  isHost: boolean
  combat: string // "Começar combate", "Somar ao combate" ou vazio quando não tem o que fazer
  onCombat: () => void
  onRemove: () => void
  onClear: () => void
  onRemoveArea: (id: string) => void
  onClearArea: () => void
}

const Clear = ({ onClick }: { onClick: () => void }) => <button className="x" aria-label="Limpar a seleção" title="Limpar a seleção" onClick={onClick}>×</button>

export default function SelectionBar({ count, tokens, area, isHost, combat, onCombat, onRemove, onClear, onRemoveArea, onClearArea }: Props) {
  return (
    <>
      {count > 1 && (
        <section className="sel-bar sel-many" aria-label="Vários selecionados">
          <b className="sel-count">{count} selecionados</b>
          {tokens.length > 0 && <span className="sel-faces">{tokens.slice(0, MAX_FACES).map(t => <Face key={t.id} img={t.img} color={t.color} name={t.name} enemy={t.kind === 'enemy'} />)}</span>}
          {isHost && combat && <button className="btn primary sel-combat" onClick={onCombat}>{combat}</button>}
          {isHost && <button className="btn sel-remove" onClick={onRemove}>Remover</button>}
          <Clear onClick={onClear} />
        </section>
      )}
      {area && (
        <section className="sel-bar sel-area" aria-label="Área selecionada">
          <b>{areaName(area)}</b>
          <button className="btn primary remove-area" onClick={() => onRemoveArea(area.id)}>Remover área</button>
          <Clear onClick={onClearArea} />
        </section>
      )}
    </>
  )
}
