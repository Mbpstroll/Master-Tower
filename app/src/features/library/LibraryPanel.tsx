// Biblioteca (só do mestre): objetos prontos com foto, e os personagens e inimigos salvos (B-62/B-33) do sistema
// desta sessão, pra colocar na mesa com um clique. No computador é uma gaveta da barra; no celular, seção do painel.
import { memo, useState } from 'react'
import Face from '../../ui/Face'
import FileButton from '../../ui/FileButton'
import { rendered } from '../../renders'
import { PROP_KINDS } from '../../scene/props/props'
import type { PropKind, TokenInit } from '../../table/types'
import type { LibraryEntry } from '../../library/library'
import type { LibraryTab } from './useLibrary'
import table from './photos/table.jpg'
import crate from './photos/crate.jpg'
import barrel from './photos/barrel.jpg'
import chest from './photos/chest.jpg'
import pillar from './photos/pillar.jpg'
import barrels from './photos/barrels.jpg'

const PHOTOS: Record<PropKind, string> = { table, crate, barrel, chest, pillar, barrels }

interface Props {
  tab: LibraryTab
  setTab: (t: LibraryTab) => void
  mana: boolean // o sistema da mesa usa mana?
  busy: string | null
  characters: LibraryEntry[]
  enemies: LibraryEntry[]
  onTable: Set<string>
  error: string
  onAddProp: (kind: PropKind, name: string) => void
  onGlb: (f: File) => void
  onNewToken: (kind: TokenInit['kind']) => void
  onPlace: (e: LibraryEntry) => void
  onRemove: (id: string) => void
}

function LibraryPanel({ tab, setTab, mana, busy, characters, enemies, onTable, error, onAddProp, onGlb, onNewToken, onPlace, onRemove }: Props) {
  rendered('LibraryPanel')
  const [asking, setAsking] = useState<string | null>(null) // item com "Apagar?" aberto
  const list = tab === 'enemy' ? enemies : characters
  const tabs: [LibraryTab, string][] = [['object', 'Objetos'], ['character', `Personagens ${characters.length}`], ['enemy', `Inimigos ${enemies.length}`]]
  return (
    <section className="library">
      <h2>Biblioteca</h2>
      <div className="seg lib-tabs" role="group" aria-label="Tipo">
        {tabs.map(([id, name]) => <button key={id} className={`opt ${tab === id ? 'on' : ''}`} aria-pressed={tab === id} data-tab={id} onClick={() => setTab(id)}>{name}</button>)}
      </div>
      {tab === 'object' ? <>
        <div className="lib-props">
          {PROP_KINDS.map(([kind, name]) => <button key={kind} onClick={() => onAddProp(kind, name)} title={`Colocar ${name} na mesa`}><img src={PHOTOS[kind]} alt="" />{name}</button>)}
        </div>
        <FileButton className="btn wide" accept=".glb" disabled={!!busy} onFile={onGlb}>Importar .glb</FileButton>
      </> : <>
        {!list.length && <p className="lib-empty">Nada salvo ainda. Selecione um token e use Salvar no cartão dele.</p>}
        <ul className="lib-list">
          {list.map(e => {
            const here = e.kind === 'character' && onTable.has(e.id)
            const enemy = e.kind === 'enemy' // inimigo entra sempre cheio
            return (
              <li key={e.id} data-lib={e.id}>
                <Face img={e.img} color={e.color} name={e.name} />
                <span className="lib-name"><b>{e.name}</b>
                  {asking !== e.id && <small>
                    <svg viewBox="0 0 20 20" width="13" height="13" role="img" aria-label="Vida"><path d="M10 16.5C3 11.5 2.5 8.5 3 6.5c.8-3 5-3.5 7 0 2-3.5 6.2-3 7 0 .5 2 0 5-7 10z" /></svg>{enemy ? e.hpMax : e.hp}/{e.hpMax}
                    {mana && <><svg viewBox="0 0 20 20" width="13" height="13" role="img" aria-label="Mana"><path d="M10 2.5c3 4 5 6.5 5 9.3a5 5 0 0 1-10 0C5 9 7 6.5 10 2.5z" /></svg>{enemy ? e.mpMax : e.mp}/{e.mpMax}</>}
                  </small>}
                </span>
                {asking === e.id
                  ? <><button className="btn danger lib-remove-yes" onClick={() => { setAsking(null); onRemove(e.id) }}>Apagar</button><button className="btn" onClick={() => setAsking(null)}>Não</button></>
                  : <>
                    <button className="btn primary lib-place" disabled={here} title={here ? 'Já está numa mesa desta sessão' : 'Colocar na mesa onde você está'} onClick={() => onPlace(e)}>{here ? 'Na mesa' : 'Colocar'}</button>
                    <button className="x lib-remove" aria-label={`Apagar ${e.name} da biblioteca`} title="Apagar da biblioteca" onClick={() => setAsking(e.id)}>×</button>
                  </>}
              </li>
            )
          })}
        </ul>
        <button className="btn wide new-open" onClick={() => onNewToken(tab === 'enemy' ? 'enemy' : 'player')}>Novo token</button>
      </>}
      {error && <p className="warn sm lib-error">{error}</p>}
    </section>
  )
}

export default memo(LibraryPanel)
