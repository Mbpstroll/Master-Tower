// Seção "Efeitos" do painel da esquerda: um volume por grupo, só deste navegador.
import { memo, useSyncExternalStore } from 'react'
import { GROUPS } from './catalog'
import { sfxVolumes } from './player'

function SfxPanel() {
  const vol = useSyncExternalStore(sfxVolumes.subscribe, sfxVolumes.get)
  return (
    <section className="sfx">
      <h2>Efeitos</h2>
      {GROUPS.map(g => (
        <label key={g.id} className="sfx-row" data-group={g.id}>
          <span>{g.label}</span>
          <input type="range" min={0} max={100} step={5} value={Math.round(vol[g.id] * 100)}
            onChange={e => sfxVolumes.set(g.id, Number(e.target.value) / 100)} aria-label={`Volume: ${g.label}`} />
          <span className="sfx-val">{vol[g.id] ? Math.round(vol[g.id] * 100) : 'mudo'}</span>
        </label>
      ))}
    </section>
  )
}

export default memo(SfxPanel)
