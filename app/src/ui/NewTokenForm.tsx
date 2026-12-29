// Formulário de "Novo token", que abre da biblioteca (só o mestre): configura antes de colocar na mesa.
// A imagem fica só como prévia local até o "Adicionar"; cancelar não envia nada.
import { useEffect, useState } from 'react'
import FileButton from './FileButton'
import { COLORS } from '../table/state'
import type { TokenInit } from '../table/types'

interface Props {
  defaults: TokenInit
  mana: boolean // o sistema da mesa usa mana?
  canUpload: boolean
  busy: string | null
  onAdd: (init: TokenInit, image: File | null, joinCombat: boolean) => void
  combat?: boolean // tem combate rolando (B-16): mostra "Entrar no combate", marcado
  onCancel: (kind: TokenInit['kind']) => void // com o tipo: volta pra aba certa da biblioteca
}

const toInt = (v: string, lo: number) => Math.max(lo, Math.min(9999, Math.round(+v || lo)))

export default function NewTokenForm({ defaults, mana, canUpload, busy, onAdd, onCancel, combat = false }: Props) {
  const [join, setJoin] = useState(true)
  const [f, setF] = useState(defaults)
  // vida e mana como texto enquanto digita; vira número só no Adicionar
  const [hp, setHp] = useState(String(defaults.hpMax))
  const [mp, setMp] = useState(String(defaults.mpMax))
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  // a prévia antiga é liberada quando troca de imagem e quando o formulário fecha
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  const choose = (file: File | null) => { setImage(file); setPreview(file ? URL.createObjectURL(file) : null) }
  const set = (p: Partial<TokenInit>) => setF(cur => ({ ...cur, ...p }))
  const enemy = f.kind === 'enemy'
  // o nome acompanha o tipo enquanto for o sugerido ("Personagem 7", "Inimigo 7")
  const setKind = (kind: TokenInit['kind']) => set({ kind, name: f.name.replace(/^(Personagem|Inimigo)(?= \d+$)/, kind === 'enemy' ? 'Inimigo' : 'Personagem') })
  return (
    <section className="new-token" aria-label="Novo token">
      <h2>Novo token</h2>
      <div className="seg kind-switch" role="group" aria-label="Tipo do token">
        <button className={`opt ${enemy ? '' : 'on'}`} aria-pressed={!enemy} onClick={() => setKind('player')}>Personagem</button>
        <button className={`opt ${enemy ? 'on' : ''}`} aria-pressed={enemy} onClick={() => setKind('enemy')}>Inimigo</button>
      </div>
      <div className="nt-img">
        <span className="face" style={{ background: f.color }}>{preview ? <img src={preview} alt="Prévia da imagem" /> : f.name.trim()[0]}</span>
        {canUpload && <div>
          <FileButton className="btn wide" accept="image/*" disabled={!!busy} onFile={choose}>{image ? 'Trocar imagem' : 'Escolher imagem'}</FileButton>
          {image && <button className="btn wide" onClick={() => choose(null)}>Tirar imagem</button>}
        </div>}
      </div>
      <label className="field">Nome
        <input type="text" value={f.name} onChange={e => set({ name: e.target.value.slice(0, 40) })} aria-label="Nome do token" />
      </label>
      <div className="nt-pair">
        <label className="field">Vida
          <input type="number" min={1} max={9999} value={hp} onChange={e => setHp(e.target.value)} aria-label="Vida máxima" />
        </label>
        {mana && <label className="field">Mana
          <input type="number" min={1} max={9999} value={mp} onChange={e => setMp(e.target.value)} aria-label="Mana máxima" />
        </label>}
      </div>
      <b>Cor da base</b>
      <div className="swatches">
        {COLORS.map(c => (
          <button key={c} className={`sw ${f.color === c ? 'on' : ''}`} style={{ background: c }}
            onClick={() => set({ color: c })} aria-label={`Cor ${c}`} aria-pressed={f.color === c} />
        ))}
      </div>
      {combat && <label className="switch nt-combat">Entrar no combate<input type="checkbox" checked={join} onChange={e => setJoin(e.target.checked)} /></label>}
      <div className="row nt-actions">
        <button className="btn" onClick={() => onCancel(f.kind)}>Cancelar</button>
        <button className="btn primary" disabled={!!busy || !f.name.trim()} onClick={() => onAdd({ ...f, hpMax: toInt(hp, 1), mpMax: toInt(mp, 1) }, image, combat && join)}>{busy ? busy : 'Adicionar'}</button>
      </div>
    </section>
  )
}
