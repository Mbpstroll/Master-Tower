// Tela de entrada: nome, entrar como jogador (código) ou, pra quem pode, criar/retomar mesa como mestre
import { useState } from 'react'
import { MAX_PEOPLE } from '../table/state'
import { newCode } from '../net/runtime'
import { store } from '../ui/storage'
import { DEFAULT_SYSTEM, SYSTEMS, isSystemId, type SystemId } from '../system'
import type { Runtime } from '../net/types'
import type { Session } from '../net/useSession'
import type { Role } from '../table/types'

const cleanCode = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6)

interface Props {
  rt: Runtime
  session: Session
  canHost: boolean
  nick: string
  setNick: (v: string) => void
}

export default function Lobby({ rt, session, canHost, nick, setNick }: Props) {
  const hashCode = /^#[a-z0-9]{6}$/.test(location.hash) ? location.hash.slice(1) : ''
  const [joinCode, setJoinCode] = useState(hashCode)
  const [hostCode, setHostCode] = useState(() => store.get('mesa-last-host') || '')
  // sistema da mesa nova (lembra o último escolhido)
  const [system, setSystem] = useState<SystemId>(() => { const v = store.get('mesa-last-system'); return isSystemId(v) ? v : DEFAULT_SYSTEM })
  const busy = session.phase === 'joining'
  const go = (role: Role, code: string, sys?: SystemId) => {
    if (role === 'mestre') store.set('mesa-last-host', code)
    if (sys) store.set('mesa-last-system', sys)
    session.start(role, code, nick.trim(), sys)
  }
  return (
    <div className="lobby">
      <div className="card">
        <h1>Mesa de RPG</h1>
        <p className="muted">Mesa virtual em 3D pra sessões de até {MAX_PEOPLE} pessoas. O mestre abre a mesa e passa o código pros jogadores.</p>

        <label className="field">Seu nome na mesa
          <input value={nick} onChange={e => setNick(e.target.value.slice(0, 30))} placeholder="Como os outros vão te ver" />
        </label>

        {session.phase === 'full' && <p className="warn">A mesa já está com {MAX_PEOPLE} pessoas.</p>}
        {session.error && <p className="warn">{session.error}</p>}

        <section>
          <h2>Entrar como jogador</h2>
          <form className="row" onSubmit={e => { e.preventDefault(); if (joinCode.length === 6) go('jogador', joinCode) }}>
            <input className="code" value={joinCode} onChange={e => setJoinCode(cleanCode(e.target.value))} placeholder="código" aria-label="Código da mesa" autoFocus={!!hashCode} />
            <button className="btn primary" disabled={busy || joinCode.length !== 6}>Entrar</button>
          </form>
        </section>

        {canHost && (
          <section>
            <h2>Sou o mestre</h2>
            <p className="lobby-label">Sistema da mesa nova</p>
            <div className="system-pick" role="radiogroup" aria-label="Sistema da mesa">
              {SYSTEMS.map(sys => (
                <button key={sys.id} role="radio" aria-checked={system === sys.id} className={`system-opt ${system === sys.id ? 'on' : ''}`} onClick={() => setSystem(sys.id)}>
                  <b>{sys.name}</b><span>{sys.blurb}</span>
                </button>
              ))}
            </div>
            <button className="btn primary wide" disabled={busy} onClick={() => go('mestre', newCode(), system)}>Criar mesa nova</button>
            <form className="row" onSubmit={e => { e.preventDefault(); if (hostCode.length === 6) go('mestre', hostCode) }}>
              <input className="code" value={hostCode} onChange={e => setHostCode(cleanCode(e.target.value))} placeholder="código" aria-label="Código da mesa pra retomar" />
              <button className="btn" disabled={busy || hostCode.length !== 6}>Retomar mesa</button>
            </form>
          </section>
        )}

        {busy && <p className="muted">Entrando…</p>}
        {rt.mode === 'local' && <p className="note">Modo local: aqui a sincronização funciona só entre abas deste navegador. Dentro do Claude, funciona entre pessoas.</p>}
      </div>
    </div>
  )
}
