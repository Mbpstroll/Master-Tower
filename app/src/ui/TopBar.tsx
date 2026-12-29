// Topo da mesa: código (copiar), sistema, quantos selecionados, área selecionada, papel e a música tocando. Queda de conexão aparece na faixa de avisos (Notice).
import { memo } from 'react'
import { areaLabel } from '../table/draw'
import type { Area } from '../table/types'
import { rendered } from '../renders'
import type { Say } from './notice'

interface Props {
  code: string | null
  direct: boolean // conexão direta: "Copiar" copia o link pronto da mesa
  system: string
  selCount: number
  pickedArea: Area | null // área de efeito selecionada (só no Selecionar)
  onRemoveArea: (id: string) => void
  isHost: boolean
  rev: number
  music: { title: string; by: string; blocked: boolean; unlock: () => void } | null // só enquanto toca
  say: Say
}

function TopBar({ code, direct, system, selCount, pickedArea, onRemoveArea, isHost, rev, music, say }: Props) {
  rendered('TopBar')
  return (
    <header className="top">
      <h1>Mesa de RPG</h1>
      <span className="pill code-pill">Código <b>{code}</b>
        <button className="mini" onClick={() => {
          // na conexão direta copia o link pronto (quem abre já cai na mesa com o código preenchido)
          const text = direct ? `${location.origin}${location.pathname}#${code ?? ''}` : (code ?? '')
          navigator.clipboard?.writeText(text).then(() => say(direct ? 'Link da mesa copiado.' : 'Código copiado.', true), () => say(`O código é ${code}`, true))
        }}>Copiar</button>
      </span>
      <span className="pill system-pill">{system}</span>
      {selCount > 1 && <span className="pill sel-count">{selCount} selecionados</span>}
      {pickedArea && (
        <span className="pill area-pill" style={{ borderColor: pickedArea.color }}>{areaLabel(pickedArea)}
          <button className="mini remove-area" onClick={() => onRemoveArea(pickedArea.id)}>Remover</button>
        </span>
      )}
      <span className="pill">{isHost ? 'Você é o mestre' : 'Jogador'} <span className="ver">v{rev}</span></span>
      {music && (
        <span className="pill music-pill" title={`Música colocada por ${music.by}`}>♪ {music.title} · {music.by}
          {music.blocked && <button className="mini music-unlock" onClick={music.unlock}>Ativar som</button>}
        </span>
      )}
    </header>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(TopBar)
