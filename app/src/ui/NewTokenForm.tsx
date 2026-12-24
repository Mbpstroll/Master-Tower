// Formulário de "+ Token" (só o mestre): configura antes de colocar na mesa.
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
  onCancel: () => void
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
  return (
    <aside className={`panel right new-token ${enemy ? 'enemy' : ''}`} aria-label="Novo token">
      <div className="ins-head">
        <h2>Novo token</h2>
        <button className="x" onClick={onCancel} aria-label="Fechar">×</button>
      </div>
      <div className="kind-switch" role="group" aria-label="Tipo do token">
        <button className={`btn sm ${!enemy ? 'on' : ''}`} aria-pressed={!enemy} onClick={() => set({ kind: 'player' })}>Jogador</button>
        <button className={`btn sm ${enemy ? 'on enemy' : ''}`} aria-pressed={enemy} onClick={() => set({ kind: 'enemy' })}>Inimigo</button>
      </div>
      <label className="nt-field">Nome
        <input type="text" value={f.name} onChange={e => set({ name: e.target.value.slice(0, 40) })} aria-label="Nome do token" />
      </label>
      <div className="nt-pair">
        <label className="nt-field">Vida
          <input type="number" min={1} max={9999} value={hp} onChange={e => setHp(e.target.value)} aria-label="Vida máxima" />
        </label>
        {mana && <label className="nt-field">Mana
          <input type="number" min={1} max={9999} value={mp} onChange={e => setMp(e.target.value)} aria-label="Mana máxima" />
        </label>}
      </div>
      {canUpload && (
        <div className="nt-img">
          {preview && <img src={preview} alt="Prévia da imagem" />}
          <FileButton accept="image/*" disabled={!!busy} onFile={choose}>{image ? 'Trocar imagem' : 'Escolher imagem'}</FileButton>
          {image && <button className="btn" onClick={() => choose(null)}>Tirar</button>}
        </div>
      )}
      <h3>Cor da base</h3>
      <div className="swatches">
        {COLORS.map(c => (
          <button key={c} className={`sw ${f.color === c ? 'on' : ''}`} style={{ background: c }}
            onClick={() => set({ color: c })} aria-label={`Cor ${c}`} />
        ))}
      </div>
      {combat && (
        <label className="nt-combat"><input type="checkbox" checked={join} onChange={e => setJoin(e.target.checked)} /> Entrar no combate</label>
      )}
      <div className="nt-actions">
        <button className="btn" onClick={onCancel}>Cancelar</button>
        <button className="btn primary" disabled={!!busy || !f.name.trim()} onClick={() => onAdd({ ...f, hpMax: toInt(hp, 1), mpMax: toInt(mp, 1) }, image, combat && join)}>{busy ? busy : 'Adicionar'}</button>
      </div>
    </aside>
  )
}
