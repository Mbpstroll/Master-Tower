// Topo da mesa: código (copiar), sistema, quantos selecionados, área selecionada, conexão e a música tocando.
import { memo } from 'react'
import { areaLabel } from '../table/draw'
import type { Area } from '../table/types'
import { rendered } from '../renders'

interface Props {
  code: string | null
  direct: boolean // conexão direta: "Copiar" copia o link pronto da mesa
  system: string
  selCount: number
  pickedArea: Area | null // área de efeito selecionada (só no Selecionar)
  onRemoveArea: (id: string) => void
  connected: boolean
  gaveUp: boolean
  isHost: boolean
  rev: number
  onReconnect: () => void
  music: { title: string; by: string; blocked: boolean; unlock: () => void } | null // só enquanto toca
  say: (msg: string) => void
}

function TopBar({ code, direct, system, selCount, pickedArea, onRemoveArea, connected, gaveUp, isHost, rev, onReconnect, music, say }: Props) {
  rendered('TopBar')
  return (
    <header className="top">
      <h1>Mesa de RPG</h1>
      <span className="pill code-pill">Código <b>{code}</b>
        <button className="mini" onClick={() => {
          // na conexão direta copia o link pronto (quem abre já cai na mesa com o código preenchido)
          const text = direct ? `${location.origin}${location.pathname}#${code ?? ''}` : (code ?? '')
          navigator.clipboard?.writeText(text).then(() => say(direct ? 'Link da mesa copiado.' : 'Código copiado.'), () => say(`O código é ${code}`))
        }}>Copiar</button>
      </span>
      <span className="pill system-pill">{system}</span>
      {selCount > 1 && <span className="pill sel-count">{selCount} selecionados</span>}
      {pickedArea && (
        <span className="pill area-pill" style={{ borderColor: pickedArea.color }}>{areaLabel(pickedArea)}
          <button className="mini remove-area" onClick={() => onRemoveArea(pickedArea.id)}>Remover</button>
        </span>
      )}
      <span className={`pill ${connected ? '' : 'off'}`}>
        {connected ? (isHost ? 'Você é o mestre' : 'Jogador') : direct ? (gaveUp ? 'Sem conexão com o mestre' : 'Sem conexão com o mestre · tentando voltar…') : 'Reconectando…'} <span className="ver">v{rev}</span>
      </span>
      {!connected && gaveUp && <button className="btn sm reconnect" onClick={onReconnect}>Reconectar</button>}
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
