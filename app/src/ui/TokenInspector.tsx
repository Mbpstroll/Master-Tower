import { memo, useState, type Ref } from 'react'
import NumField from './sheet/fields/NumField'
import { useDraft } from './sheet/fields/useDraft'
import { TEMP_ID } from '../sheet/dnd'
import { NUM } from '../sheet/limits'
import type { SheetBar } from '../sheet/types'
import Face from './Face'
import FileButton from './FileButton'
import Grip from './Grip'
import { COLORS } from '../table/state'
import { isEnemy } from '../table/permissions'
import type { Token, TokenPatch } from '../table/types'
import type { BoardTab } from '../features/boards/BoardTabs'

const MAX = 9999 // vida e mana: mesmo limite da conferência do mestre (table/validate.ts)

interface Props {
  ref: Ref<HTMLElement> // quem põe o cartão ao lado do token é a cena (CardAnchor); no celular ele sobe de baixo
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

// Cartão do token selecionado, ao lado dele: nome, vida, mana, barras extras e ficha. Mudar de mesa e
// "imagem, cor e mais" trocam o que o cartão mostra. O tipo não muda depois de criado.
// Inimigo aberto por um jogador: tudo só pra leitura.
function TokenInspector({ ref, token, isHost, canUpload, busy, patchToken, mana, extraBars, patchBar, onPortrait, onOpenSheet, onRemove, onClose, boards, onToBoard, libLabel, onSaveLib }: Props) {
  const patch = (p: TokenPatch) => patchToken(token.id, p)
  const name = useDraft(token.name, v => patch({ name: v }))
  const [view, setView] = useState<'main' | 'edit' | 'move'>('main')
  const enemy = isEnemy(token)
  const locked = enemy && !isHost
  const back = <button className="btn wide" onClick={() => setView('main')}>Voltar</button>
  return (
    <aside ref={ref} className="win token-card" aria-label="Token selecionado">
      <Grip onClose={onClose} />
      <div className="card-head">
        <Face img={token.img} color={token.color} name={token.name} />
        <span className="card-kind">{enemy ? 'Inimigo' : 'Personagem'}</span>
        {locked
          ? <h2>{token.name}</h2>
          : <input className="name" value={name.shown} onChange={e => name.change(e.target.value.slice(0, 40))} onBlur={name.end} aria-label="Nome" />}
      </div>
      <button className="x" onClick={onClose} aria-label="Fechar">×</button>
      {view === 'main' && <>
        {extraBars.map(b => (
          <div key={b.id} className="card-extra" data-name={b.name}>
            <span>{b.name}</span>
            <Meter cur={b.cur} max={b.max} color={b.color} />
            {/* extra não passa do máximo; na vida temporária o máximo é só texto */}
            <NumField value={b.cur} min={0} max={b.id === TEMP_ID ? MAX : b.max} onCommit={v => patchBar(token.id, b.id, { cur: v })} label={`${b.name} atual`} />/
            {b.id === TEMP_ID ? b.max : <NumField value={b.max} min={1} max={NUM.max} onCommit={v => patchBar(token.id, b.id, { max: v, cur: Math.min(b.cur, v) })} label={`${b.name} máximo`} />}
          </div>
        ))}
        <div className="card-bars">
          <Big label="Vida" kind="hp" cur={token.hp} max={token.hpMax} locked={locked} onCur={v => patch({ hp: v })} onMax={v => patch({ hpMax: v, hp: Math.min(token.hp, v) })} />
          {mana && <Big label="Mana" kind="mp" cur={token.mp} max={token.mpMax} locked={locked} onCur={v => patch({ mp: v })} onMax={v => patch({ mpMax: v, mp: Math.min(token.mp, v) })} />}
        </div>
        {!enemy && <button className="btn primary wide open-sheet" onClick={onOpenSheet}>Abrir ficha</button>}
        {!locked && (
          <div className="row">
            {libLabel && <button className="btn lib-save" title={libLabel} aria-label={libLabel} onClick={onSaveLib}>{libLabel.split(' ')[0]}</button>}
            {boards.length > 0 && <button className="btn card-move" onClick={() => setView('move')}>Mudar de mesa</button>}
            <button className="btn card-more" onClick={() => setView('edit')} aria-label="Imagem, cor e mais" title="Imagem, cor e mais">
              <svg viewBox="0 0 20 6" width="20" height="6" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="2" /><circle cx="10" cy="3" r="2" /><circle cx="17" cy="3" r="2" /></svg>
              <span>Imagem e cor</span>
            </button>
          </div>
        )}
      </>}
      {view === 'move' && <>
        <b>Mandar pra qual mesa?</b>
        {boards.map(b => <button key={b.id} className="btn primary wide" data-board={b.id} onClick={() => onToBoard(b.id)}>{b.name}</button>)}
        {back}
      </>}
      {view === 'edit' && <>
        {canUpload && <>
          <b>Imagem</b>
          <div className="row">
            <FileButton accept="image/*" className="btn primary" disabled={!!busy} onFile={onPortrait}>Trocar</FileButton>
            {token.img && <button className="btn" onClick={() => patch({ img: null })}>Tirar</button>}
          </div>
        </>}
        <b>Cor da base</b>
        <div className="swatches">
          {COLORS.map(c => <button key={c} className={`sw ${token.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => patch({ color: c })} aria-label={`Cor ${c}`} aria-pressed={token.color === c} />)}
        </div>
        {isHost && <button className="btn danger wide" onClick={onRemove}>Remover token</button>}
        {back}
      </>}
    </aside>
  )
}

const Meter = ({ cur, max, kind = '', color }: { cur: number; max: number; kind?: string; color?: string }) => (
  <div className={`meter ${kind}`}><i style={{ width: `${Math.max(0, Math.min(100, (cur / Math.max(1, max)) * 100))}%`, background: color }} /></div>
)

interface BigProps { label: string; kind: 'hp' | 'mp'; cur: number; max: number; locked: boolean; onCur: (v: number) => void; onMax: (v: number) => void }

function Big({ label, kind, cur, max, locked, onCur, onMax }: BigProps) {
  return (
    <div data-name={label}>
      <div className="card-big">
        {locked
          ? <span className="stat-value"><b>{cur}</b> de {max}</span>
          : <><NumField className="cur" value={cur} min={0} max={MAX} onCommit={onCur} label={`${label} atual`} />/<NumField value={max} min={1} max={MAX} onCommit={onMax} label={`${label} máximo`} /></>}
      </div>
      <Meter cur={cur} max={max} kind={kind} />
      {label}
    </div>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(TokenInspector)
