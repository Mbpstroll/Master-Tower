// Barra de ferramentas da mesa (B-24, B-25): uma ferramenta ativa por vez, com atalho de teclado.
// A ferramenta escolhida é de cada pessoa: fica só neste navegador e não vai pela rede.
import { memo } from 'react'
import { TOOLS, type Tool } from './tools'

interface Props {
  tool: Tool
  setTool: (t: Tool) => void
  isHost: boolean
}

function Toolbar({ tool, setTool, isHost }: Props) {
  return (
    <nav className="toolbar" aria-label="Ferramentas da mesa">
      {TOOLS.filter(t => !t.hostOnly || isHost).map(t => (
        <button key={t.id} type="button" className={`tool-btn ${tool === t.id ? 'on' : ''}`} data-tool={t.id}
          aria-pressed={tool === t.id} aria-label={`${t.label} (${t.key.toUpperCase()})`} title={`${t.label} (${t.key.toUpperCase()})`}
          onClick={() => setTool(t.id)}>
          {t.icon}
          <kbd>{t.key.toUpperCase()}</kbd>
        </button>
      ))}
    </nav>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(Toolbar)
