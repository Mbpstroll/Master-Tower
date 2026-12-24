// Topo da ficha do D&D: retrato, placa do nome com o goblin e os dados do personagem.
import type { ReactNode } from 'react'
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import Goblin from './Goblin'
import { Frame } from './parts'
import { useFileUrl } from '../../../assets/src'
import { LEN } from '../../../sheet/limits'
import { dndOf, nextLevelXp } from '../../../sheet/dnd'
import type { PageProps } from '../types'

const Info = ({ label, children }: { label: string; children: ReactNode }) => <div className="dnd-info"><div>{children}</div><span aria-hidden="true">{label}</span></div>

export default function Header({ token, sheet, sys, op, patchToken }: PageProps) {
  const img = useFileUrl(token.img).url
  const d = dndOf(sheet), next = nextLevelXp(sheet.level)
  const text = (field: 'className' | 'race' | 'background', label: string) =>
    <TextField className="plain" value={d[field]} max={LEN.name} label={label} placeholder="…" onCommit={v => op({ op: 'dnd', patch: { [field]: v } })} />
  return (
    <div className="dnd-head">
      <div className="dnd-who">
        <Frame className="dnd-face">{img ? <img src={img} alt={`Retrato de ${token.name}`} /> : <span style={{ background: token.color }}>{token.name.slice(0, 1)}</span>}</Frame>
        <div className="dnd-plate">
          <Frame inner="dnd-plate-in">
            <TextField className="plain dnd-name" value={token.name} max={40} label="Nome do personagem" onCommit={v => patchToken({ name: v })} />
            <span className="dnd-sys">{sys.name}</span>
          </Frame>
          <Goblin />
        </div>
      </div>
      <Frame className="dnd-infos" inner="dnd-infos-in">
        <Info label="Classe e nível"><div className="dnd-class">{text('className', 'Classe')}<NumField className="plain" value={sheet.level} min={1} max={20} label="Nível" onCommit={v => op({ op: 'number', field: 'level', value: v })} /></div></Info>
        <Info label="Raça">{text('race', 'Raça')}</Info>
        <Info label="Antecedente">{text('background', 'Antecedente')}</Info>
        <Info label="Tendência"><TextField className="plain" value={sheet.alignment} max={LEN.short} label="Tendência" placeholder="…" onCommit={v => op({ op: 'text', field: 'alignment', value: v })} /></Info>
        <Info label="Experiência"><NumField className="plain" value={sheet.xp} min={0} max={9_999_999} label="Experiência" onCommit={v => op({ op: 'number', field: 'xp', value: v })} /></Info>
        <Info label="Próximo nível"><span className="dnd-next">{next === null ? 'Máximo' : next.toLocaleString('pt-BR')}</span></Info>
      </Frame>
    </div>
  )
}
