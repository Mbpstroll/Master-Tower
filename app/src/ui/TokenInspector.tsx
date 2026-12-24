import { memo } from 'react'
import Stat from './Stat'
import { useDraft } from './sheet/fields/useDraft'
import { TEMP_ID } from '../sheet/dnd'
import type { SheetBar } from '../sheet/types'
import FileButton from './FileButton'
import { COLORS } from '../table/state'
import { isEnemy } from '../table/permissions'
import type { Token, TokenPatch } from '../table/types'
import type { BoardTab } from '../features/boards/BoardTabs'

interface Props {
  token: Token
  isHost: boolean
  canUpload: boolean
  busy: string | null
  patchToken: (id: string, p: TokenPatch) => void // com o id: o rascunho pode ser mandado depois de trocar de token (B-68)
  mana: boolean // o sistema da mesa usa mana?
  extraBars: SheetBar[] // barras extras da ficha (ficam acima da vida); inimigo não tem
  patchBar: (tokenId: string, id: string, p: { cur?: number; max?: number }) => void
  onPortrait: (f: File) => void
  onOpenSheet: () => void
  onRemove: () => void
  onClose: () => void
  boards: BoardTab[] // outras mesas pra onde o token pode ir (B-36); vazia = sem o botão
  onToBoard: (to: string) => void
  libLabel: string | null // "Salvar/Atualizar na biblioteca" (B-62/B-33); null = sem botão (jogador)
  onSaveLib: () => void
}

// Painel do token selecionado: nome, vida, mana, imagem e cor. O tipo não muda depois de criado.
// Inimigo aberto por um jogador: tudo só pra leitura. Token de jogador tem o botão da ficha (B-02).
function TokenInspector({ token, isHost, canUpload, busy, patchToken, mana, extraBars, patchBar, onPortrait, onOpenSheet, onRemove, onClose, boards, onToBoard, libLabel, onSaveLib }: Props) {
  const patch = (p: TokenPatch) => patchToken(token.id, p)
  const name = useDraft(token.name, v => patch({ name: v }))
  const enemy = isEnemy(token)
  const locked = enemy && !isHost
  return (
    <aside className={`panel right ${enemy ? 'enemy' : ''}`}>
      <div className="ins-head">
        <input className="name" value={name.shown} disabled={locked} onChange={e => name.change(e.target.value.slice(0, 40))} onBlur={name.end} aria-label="Nome" />
        <button className="x" onClick={onClose} aria-label="Fechar">×</button>
      </div>
      {!enemy && <button className="btn primary wide open-sheet" onClick={onOpenSheet}>Abrir ficha</button>}
      {extraBars.map(b => (
        <Stat key={b.id} label={b.name} kind="extra" color={b.color} cur={b.cur} max={b.max} curMax={b.id === TEMP_ID ? undefined : b.max} readOnly={locked}
          onCur={v => patchBar(token.id, b.id, { cur: v })} onMax={b.id === TEMP_ID ? undefined : v => patchBar(token.id, b.id, { max: v, cur: Math.min(b.cur, v) })} />
      ))}
      <Stat label="Vida" kind="hp" cur={token.hp} max={token.hpMax} readOnly={locked}
        onCur={v => patch({ hp: v })} onMax={v => patch({ hpMax: v, hp: Math.min(token.hp, v) })} />
      {mana && <Stat label="Mana" kind="mp" cur={token.mp} max={token.mpMax} readOnly={locked}
        onCur={v => patch({ mp: v })} onMax={v => patch({ mpMax: v, mp: Math.min(token.mp, v) })} />}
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
      {boards.length > 0 && (
        <>
          <h3>Trocar de mesa</h3>
          <div className="row to-board">
            {boards.map(b => <button key={b.id} className="btn" data-board={b.id} onClick={() => onToBoard(b.id)}>{b.name}</button>)}
          </div>
        </>
      )}
      {libLabel && <button className="btn wide lib-save" onClick={onSaveLib}>{libLabel}</button>}
      {isHost && <button className="btn danger wide" onClick={onRemove}>Remover token</button>}
    </aside>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(TokenInspector)
