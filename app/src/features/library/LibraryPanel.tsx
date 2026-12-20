// Seção "Biblioteca" do painel da esquerda (B-62/B-33), só do mestre: personagens e inimigos salvos
// pra colocar na mesa com um clique. Mostra só os do sistema desta sessão.
import { memo, useState } from 'react'
import { srcUrl } from '../../assets/src'
import { rendered } from '../../renders'
import type { LibraryEntry } from '../../library/library'

interface Props {
  characters: LibraryEntry[]
  enemies: LibraryEntry[]
  onTable: Set<string>
  error: string
  onPlace: (e: LibraryEntry) => void
  onRemove: (id: string) => void
}

function LibraryPanel({ characters, enemies, onTable, error, onPlace, onRemove }: Props) {
  rendered('LibraryPanel')
  const [tab, setTab] = useState<'character' | 'enemy'>('character')
  const [asking, setAsking] = useState<string | null>(null) // item com "Apagar?" aberto
  const list = tab === 'character' ? characters : enemies
  return (
    <section className="library">
      <h2>Biblioteca</h2>
      <div className="lib-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'character'} className={tab === 'character' ? 'on' : ''} onClick={() => setTab('character')}>Personagens <span className="count">{characters.length}</span></button>
        <button role="tab" aria-selected={tab === 'enemy'} className={tab === 'enemy' ? 'on' : ''} onClick={() => setTab('enemy')}>Inimigos <span className="count">{enemies.length}</span></button>
      </div>
      {!list.length && <p className="lib-empty">Nada salvo ainda. Selecione um token e use "Salvar na biblioteca" no painel dele.</p>}
      <ul className="lib-list">
        {list.map(e => {
          const here = e.kind === 'character' && onTable.has(e.id)
          const img = srcUrl(e.img)
          return (
            <li key={e.id} data-lib={e.id}>
              <span className="lib-face" style={{ background: img ? `center/cover url("${img}")` : e.color }} aria-hidden="true" />
              <span className="lib-name">{e.name}<small>{e.kind === 'enemy' ? `vida ${e.hpMax} · mana ${e.mpMax}` : `${e.hp}/${e.hpMax} · ${e.mp}/${e.mpMax}`}</small>{/* inimigo entra sempre cheio */}</span>
              {asking === e.id
                ? <><button className="mini lib-remove-yes" onClick={() => { setAsking(null); onRemove(e.id) }}>Apagar</button><button className="mini" onClick={() => setAsking(null)}>Não</button></>
                : <>
                  <button className="mini lib-place" disabled={here} title={here ? 'Já está numa mesa desta sessão' : 'Colocar na mesa onde você está'} onClick={() => onPlace(e)}>{here ? 'Na mesa' : 'Colocar'}</button>
                  <button className="mini lib-remove" aria-label={`Apagar ${e.name} da biblioteca`} onClick={() => setAsking(e.id)}>×</button>
                </>}
            </li>
          )
        })}
      </ul>
      {error && <p className="warn sm lib-error">{error}</p>}
    </section>
  )
}

export default memo(LibraryPanel)
