import Stat from './Stat'
import FileButton from './FileButton'
import { COLORS } from '../table/state'
import { isEnemy } from '../table/permissions'
import type { Token, TokenPatch } from '../table/types'

interface Props {
  token: Token
  isHost: boolean
  canUpload: boolean
  busy: string | null
  patch: (p: TokenPatch) => void
  onPortrait: (f: File) => void
  onRemove: () => void
  onClose: () => void
}

// Painel do token selecionado: tipo (só o mestre), nome, vida, mana, imagem e cor.
// Inimigo aberto por um jogador: tudo só pra leitura.
export default function TokenInspector({ token, isHost, canUpload, busy, patch, onPortrait, onRemove, onClose }: Props) {
  const enemy = isEnemy(token)
  const locked = enemy && !isHost
  return (
    <aside className={`panel right ${enemy ? 'enemy' : ''}`}>
      <div className="ins-head">
        <input className="name" value={token.name} disabled={locked} onChange={e => patch({ name: e.target.value.slice(0, 40) })} aria-label="Nome" />
        <button className="x" onClick={onClose} aria-label="Fechar">×</button>
      </div>
      {isHost && (
        <div className="kind-switch" role="group" aria-label="Tipo do token">
          <button className={`btn sm ${!enemy ? 'on' : ''}`} aria-pressed={!enemy} onClick={() => patch({ kind: 'player' })}>Jogador</button>
          <button className={`btn sm ${enemy ? 'on enemy' : ''}`} aria-pressed={enemy} onClick={() => patch({ kind: 'enemy' })}>Inimigo</button>
        </div>
      )}
      {locked && <p className="locked-note">Inimigo: só o mestre edita. Você pode mover.</p>}
      <Stat label="Vida" kind="hp" cur={token.hp} max={token.hpMax} disabled={locked}
        onCur={v => patch({ hp: v })} onMax={v => patch({ hpMax: v, hp: Math.min(token.hp, v) })} />
      <Stat label="Mana" kind="mp" cur={token.mp} max={token.mpMax} disabled={locked}
        onCur={v => patch({ mp: v })} onMax={v => patch({ mpMax: v, mp: Math.min(token.mp, v) })} />
      {canUpload && !locked && (
        <>
          <h3>Imagem</h3>
          <div className="row">
            <FileButton accept="image/*" disabled={!!busy} onFile={onPortrait}>Trocar imagem</FileButton>
            {token.img && <button className="btn" onClick={() => patch({ img: null })}>Remover</button>}
          </div>
        </>
      )}
      {!locked && (
        <>
          <h3>Cor da base</h3>
          <div className="swatches">
            {COLORS.map(c => (
              <button key={c} className={`sw ${token.color === c ? 'on' : ''}`} style={{ background: c }}
                onClick={() => patch({ color: c })} aria-label={`Cor ${c}`} />
            ))}
          </div>
        </>
      )}
      {isHost && <button className="btn danger wide" onClick={onRemove}>Remover token</button>}
    </aside>
  )
}
