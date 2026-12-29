// Começo da barra de cima: nome e código (clicar copia). As abas das mesas, a música e
// quem está na mesa são componentes próprios, montados na mesma barra pelo Table. Avisos ficam na faixa (Notice).
import { memo } from 'react'
import { rendered } from '../renders'

interface Props {
  code: string | null
  copyText: string // "Copiar o link da mesa" ou, sem conexão direta, "Copiar o código da mesa"
  onCopy: () => void
}

function TopBar({ code, copyText, onCopy }: Props) {
  rendered('TopBar')
  return (
    <>
      <h1>Mesa de RPG</h1>
      <button className="code-pill" onClick={onCopy} title={copyText} aria-label={`${copyText}, ${code}`}><b>{code}</b></button>
    </>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(TopBar)
