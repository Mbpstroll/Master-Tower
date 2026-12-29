// Começo da barra de cima: nome, código (clicar copia) e o que está selecionado. As abas das mesas, a música e
// quem está na mesa são componentes próprios, montados na mesma barra pelo Table. Avisos ficam na faixa (Notice).
import { memo } from 'react'
import { areaLabel } from '../table/draw'
import type { Area } from '../table/types'
import { rendered } from '../renders'

interface Props {
  code: string | null
  copyText: string // "Copiar o link da mesa" ou, sem conexão direta, "Copiar o código da mesa"
  onCopy: () => void
  selCount: number
  pickedArea: Area | null // área de efeito selecionada (só no Selecionar)
  onRemoveArea: (id: string) => void
}

function TopBar({ code, copyText, onCopy, selCount, pickedArea, onRemoveArea }: Props) {
  rendered('TopBar')
  return (
    <>
      <h1>Mesa de RPG</h1>
      <button className="code-pill" onClick={onCopy} title={copyText} aria-label={`${copyText}, ${code}`}><b>{code}</b></button>
      {selCount > 1 && <span className="pill sel-count">{selCount} selecionados</span>}
      {pickedArea && (
        <span className="pill area-pill" style={{ borderColor: pickedArea.color }}>{areaLabel(pickedArea)}
          <button className="mini remove-area" onClick={() => onRemoveArea(pickedArea.id)}>Remover</button>
        </span>
      )}
    </>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(TopBar)
