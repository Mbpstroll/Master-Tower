// Volume de cada grupo de efeitos, só deste navegador. No computador as linhas ficam na janela da música;
// no celular, na seção "Efeitos" do painel.
import { memo, useSyncExternalStore } from 'react'
import { GROUPS } from './catalog'
import { sfxVolumes } from './player'

export function SfxRows() {
  const vol = useSyncExternalStore(sfxVolumes.subscribe, sfxVolumes.get)
  return (
    <>
      {GROUPS.map(g => (
        <label key={g.id} className="sfx-row" data-group={g.id}>
          <span>{g.label}</span>
          <input type="range" min={0} max={100} step={5} value={Math.round(vol[g.id] * 100)}
            onChange={e => sfxVolumes.set(g.id, Number(e.target.value) / 100)} aria-label={`Volume: ${g.label}`} />
          <span className="sfx-val">{vol[g.id] ? Math.round(vol[g.id] * 100) : 'mudo'}</span>
        </label>
      ))}
    </>
  )
}

const SfxPanel = () => <section className="sfx"><h2>Efeitos</h2><SfxRows /></section>

export default memo(SfxPanel)
