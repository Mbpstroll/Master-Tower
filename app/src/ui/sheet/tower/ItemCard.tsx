// Cartão de item do Tower Uno: nome, raridade, tipo, usos, descrição, imagem, efeito, dados e dano. Edita no lugar.
import type { ReactNode } from 'react'
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import RemoveButton from '../fields/RemoveButton'
import FileButton from '../../FileButton'
import { Icon } from './parts'
import { useFileUrl } from '../../../assets/src'
import { formula } from '../../../table/dice'
import { parseFormula } from '../../../sheet/formula'
import { LEN, QTY } from '../../../sheet/limits'
import type { SheetItem } from '../../../sheet/types'
import type { PageProps } from '../types'

const IN_PARENS = /(?<=\()([^()]+)(?=\))/ // (VANTAGEM), (FORÇA)
const NAMES = /([A-Za-zÀ-ú]{2}[A-Za-zÀ-ú ]*)/ // DF, Dano mágico

interface Props extends Pick<PageProps, 'op' | 'refs' | 'roll' | 'busy'> {
  it: SheetItem
  handle: ReactNode
  open: boolean
  onToggle: () => void
  onImage?: (f: File) => void
}

export default function ItemCard({ it, handle, open, onToggle, op, refs, roll, busy, onImage }: Props) {
  const set = (patch: Partial<Omit<SheetItem, 'id'>>) => op({ op: 'patch', list: 'items', id: it.id, patch })
  const img = useFileUrl(it.img).url
  const dice = (it.dice ?? '').trim(), dmg = (it.dmg ?? '').trim()
  const r = parseFormula(dice && dmg && !/^[+-]/.test(dmg) ? `${dice}+${dmg}` : dice + dmg, refs)
  const kind = /\bdm\b|m[aá]gic/i.test(dmg) ? 'Dano mágico' : 'Dano físico'
  return (
    <article className="tw-item" data-name={it.name}>
      <header>
        {handle}
        <TextField className="plain tw-item-name" value={it.name} max={LEN.name} label="Nome do item" onCommit={v => set({ name: v })} />
        {it.qty !== 1 && <span className="tw-times">×{it.qty}</span>}
        <TextField className="tw-rarity" value={it.rarity || 'Comum'} max={20} label={`Raridade de ${it.name}`} onCommit={v => set({ rarity: v })} />
        <button className="tw-toggle" aria-expanded={open} aria-label={`${open ? 'Fechar' : 'Abrir'} ${it.name}`} onClick={onToggle}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 12l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </header>
      {open && <div className="tw-item-body">
        <div className="tw-pair">
          <div className="tw-block">
            <TextField className="plain tw-block-title" value={it.kind ?? ''} max={LEN.name} label="Tipo do item" placeholder="Tipo" onCommit={v => set({ kind: v })} />
            <TextField className="plain tw-uses" value={it.uses ?? ''} max={LEN.name} label="Usos do item" placeholder="Usos" onCommit={v => set({ uses: v })} />
            <TextField multiline rows={4} className="plain" value={it.desc} max={LEN.desc} label={`Descrição de ${it.name}`} placeholder="Descrição do item" onCommit={v => set({ desc: v })} />
          </div>
          <div className="tw-pic">
            {img && <img src={img} alt={`Imagem de ${it.name}`} />}
            {onImage ? <FileButton className="tw-pic-btn" accept="image/*" disabled={busy} onFile={onImage}>{it.img ? 'Trocar imagem' : 'Colocar imagem'}</FileButton> : !img && 'Sem imagem'}
          </div>
        </div>
        <div className="tw-block">
          <TextField className="plain tw-block-title" value={it.effectName ?? ''} max={LEN.name} label="Nome do efeito" placeholder="Efeito" onCommit={v => set({ effectName: v })} />
          <TextField multiline rows={2} marks={IN_PARENS} className="plain" value={it.effect ?? ''} max={LEN.desc} label={`Efeito de ${it.name}`} placeholder="O que ele faz" onCommit={v => set({ effect: v })} />
        </div>
        <div className="tw-rolls">
          <div>
            <button className="tw-die" disabled={!r.ok} aria-label={`Rolar ${it.name}`} title={r.ok ? `Rolar ${formula(r.roll.dice, r.roll.bonus)}` : undefined} onClick={() => { if (r.ok) roll(r.roll, it.name) }}><Icon name="Dados" /></button>
            <div className="tw-roll-box"><b>Dados</b><TextField value={it.dice ?? ''} max={LEN.formula} label={`Dados de ${it.name}`} placeholder="1d6" onCommit={v => set({ dice: v })} /></div>
          </div>
          <div>
            <div className="tw-roll-box"><b>{kind}</b>
              <TextField marks={NAMES} value={it.dmg ?? ''} max={LEN.formula} label={`Dano de ${it.name}`} placeholder="+DF" onCommit={v => set({ dmg: v })} /></div>
            <Icon name={kind} />
          </div>
        </div>
        {!r.ok && r.error && <span className="tw-bad" role="alert">{r.error}</span>}
        <div className="tw-item-foot">
          <label>Quantidade<NumField value={it.qty} min={QTY.min} max={QTY.max} label={`Quantidade de ${it.name}`} onCommit={v => set({ qty: v })} /></label>
          <RemoveButton label={it.name} onRemove={() => op({ op: 'remove', list: 'items', id: it.id })} />
        </div>
      </div>}
    </article>
  )
}
