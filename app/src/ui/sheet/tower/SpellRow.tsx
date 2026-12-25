// Linha de magia pra escolher: na lista pronta (aba Magia) e no uso rápido (aba Ficha).
import KindIcon from './KindIcon'
import { DISCIPLINES } from './disciplines'
import type { SheetSkill } from '../../../sheet/types'

interface Props { s: Pick<SheetSkill, 'name' | 'level' | 'kind' | 'cost' | 'effect'>; got?: boolean; disabled?: boolean; onPick: () => void }

export default function SpellRow({ s, got, disabled, onPick }: Props) {
  const info = [s.kind && DISCIPLINES[s.kind].name, `nível ${s.level}`, s.cost && `custo ${s.cost}`].filter(Boolean).join(' · ')
  return (
    <li><button disabled={disabled || got} data-name={s.name} onClick={onPick}>
      <KindIcon kind={s.kind} />
      <span><b>{s.name}</b><small>{info}</small><span>{s.effect}</span></span>
      <em>{got ? 'Na ficha' : '+'}</em>
    </button></li>
  )
}
