// Aba "História" do D&D: retrato grande (o mesmo do token), características, história, aliados e anotações.
import TextField from '../fields/TextField'
import FileButton from '../../FileButton'
import { Frame, Info } from './parts'
import { useFileUrl } from '../../../assets/src'
import { dndOf } from '../../../sheet/dnd'
import { LEN } from '../../../sheet/limits'
import type { PageProps } from '../types'

const BODY = [['age', 'Idade'], ['height', 'Altura'], ['weight', 'Peso'], ['eyes', 'Olhos'], ['skin', 'Pele'], ['hair', 'Cabelos']] as const

export default function HistoryPage({ token, sheet, op, onPortrait, busy }: PageProps) {
  const img = useFileUrl(token.img).url
  const d = dndOf(sheet)
  return (
    <div className="dnd-page dnd-story">
      <div className="dnd-group dnd-look">
        <Frame className="dnd-face big">{img ? <img src={img} alt={`Retrato de ${token.name}`} /> : <span style={{ background: token.color }}>{token.name.slice(0, 1)}</span>}</Frame>
        {onPortrait && <FileButton className="dnd-add" accept="image/*" disabled={busy} onFile={onPortrait}>{token.img ? 'Trocar retrato' : 'Colocar retrato'}</FileButton>}
        <TextField className="plain dnd-title" value={sheet.title} max={LEN.title} label="Título ou descrição curta" onCommit={v => op({ op: 'text', field: 'title', value: v })} />
        <Frame inner="dnd-infos-in">
          {BODY.map(([field, label]) => (
            <Info key={field} label={label}><TextField className="plain" value={d[field]} max={LEN.name} label={label} placeholder="…" onCommit={v => op({ op: 'dnd', patch: { [field]: v } })} /></Info>
          ))}
        </Frame>
        <h3 className="dnd-label">Aparência</h3>
      </div>
      <div className="dnd-col">
        <Frame label="História do personagem"><TextField multiline rows={6} className="plain" value={d.story} max={LEN.story} label="História do personagem" placeholder="De onde veio, o que procura…" onCommit={v => op({ op: 'dnd', patch: { story: v } })} /></Frame>
        <Frame label="Aliados e organizações"><TextField multiline rows={4} className="plain" value={d.allies} max={LEN.allies} label="Aliados e organizações" placeholder="Quem ajuda, a quem deve favor…" onCommit={v => op({ op: 'dnd', patch: { allies: v } })} /></Frame>
        <Frame label="Anotações"><TextField multiline rows={8} className="plain" value={sheet.notes} max={LEN.notes} label="Anotações" placeholder="Pistas, contatos, o que quiser lembrar…" onCommit={v => op({ op: 'text', field: 'notes', value: v })} /></Frame>
      </div>
    </div>
  )
}
