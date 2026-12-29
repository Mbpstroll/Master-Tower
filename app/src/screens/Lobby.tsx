// Tela de entrada (B-07): jogador entra com nome e código; mestre (quem pode) cria ou retoma a mesa.
// Fica na tela até a mesa chegar: enquanto isso mostra "Abrindo a mesa"
import { useState } from 'react'
import { MAX_PEOPLE } from '../table/state'
import { newCode } from '../net/runtime'
import { store, tabRole } from '../ui/storage'
import { useNarrow } from '../ui/useNarrow'
import { DEFAULT_SYSTEM, SYSTEMS, isSystemId, type SystemId } from '../system'
import type { Runtime } from '../net/types'
import type { Session } from '../net/useSession'
import type { Role } from '../table/types'

const cleanCode = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6)
const ROLES: [Role, string][] = [['jogador', 'Sou jogador'], ['mestre', 'Sou o mestre']]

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
  // link da mesa abre como jogador; sem link, quem já foi mestre neste navegador começa como mestre
  const [role, setRole] = useState<Role>(() => tabRole.get() ?? (hostCode && !hashCode ? 'mestre' : 'jogador'))
  const phone = useNarrow() // no celular só dá pra ser jogador (B-32)
  const master = canHost && !phone && role === 'mestre'
  // sistema da mesa nova (lembra o último escolhido)
  const [system, setSystem] = useState<SystemId>(() => { const v = store.get('mesa-last-system'); return isSystemId(v) ? v : DEFAULT_SYSTEM })
  // fora do Claude dá pra escolher a conexão: direta pela internet (WebRTC) ou só entre abas.
  // Padrão: direta, menos rodando no próprio computador (localhost), onde os testes usam as abas.
  const canDirect = rt.mode === 'local'
  const [direct, setDirect] = useState(() => {
    const v = store.get('mesa-direct')
    return v ? v === '1' : !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
  })
  const swapDirect = () => { setDirect(!direct); store.set('mesa-direct', direct ? '0' : '1') }
  const named = !!nick.trim()
  const go = (as: Role, code: string, sys?: SystemId) => {
    tabRole.set(as)
    if (as === 'mestre') { store.set('mesa-last-host', code); setHostCode(code) }
    if (sys) store.set('mesa-last-system', sys)
    session.start(as, code, nick.trim(), sys, canDirect && direct)
  }
  const codeInput = { type: 'text', className: 'code', autoComplete: 'off', autoCapitalize: 'none', spellCheck: false, placeholder: 'Ex.: 2ss5x3' }
  return (
    <div className="lobby">
      <main className="entrance">
        <header>
          <h1>Mesa de RPG</h1>
          <p>{phone ? 'Peça o código da mesa pro mestre.' : `Uma mesa em 3D pra até ${MAX_PEOPLE} pessoas.`}</p>
        </header>
        {session.phase !== 'lobby' ? (
          <div className="opening">
            <strong role="status">Abrindo a mesa {session.code}</strong>
            <span className="opening-bar"><i /></span>
            {session.error ? <p role="alert" className="warn">{session.error}</p> : <p>{master ? 'Preparando a mesa.' : 'Buscando a mesa com o mestre.'}</p>}
            <button className="btn" onClick={session.leave}>Voltar</button>
          </div>
        ) : <>
          {canHost && !phone && (
            <div className="seg roles" role="group" aria-label="Como você vai entrar">
              {ROLES.map(([id, name]) => <button key={id} className={`opt ${role === id ? 'on' : ''}`} aria-pressed={role === id} data-role={id} onClick={() => { setRole(id); session.dropError() }}>{name}</button>)}
            </div>
          )}
          {/* form: Enter no nome entra na mesa, só pro jogador */}
          <label className="field">Seu nome
            <input form="join" value={nick} onChange={e => setNick(e.target.value.slice(0, 30))} placeholder="Como os outros vão te ver" autoComplete="nickname" autoFocus={!nick} />
          </label>
          {session.error && <p role="alert" className="warn">{session.error}</p>}
          {!master ? (
            <form id="join" onSubmit={e => { e.preventDefault(); if (named && joinCode.length === 6) go('jogador', joinCode) }}>
              <label className="field">Código da mesa
                <span className="code-row">
                  <input {...codeInput} value={joinCode} onChange={e => { setJoinCode(cleanCode(e.target.value)); session.dropError() }} aria-label="Código da mesa" />
                  <button className="btn primary" disabled={!named || joinCode.length !== 6}>Entrar</button>
                </span>
              </label>
              {!phone && <p>Peça o código pro mestre. Pelo link da mesa, ele já vem preenchido.</p>}
            </form>
          ) : <>
            <section>
              <strong>Sistema da mesa nova</strong>
              <div className="system-pick" role="radiogroup" aria-label="Sistema da mesa">
                {SYSTEMS.map(sys => (
                  <button key={sys.id} role="radio" aria-checked={system === sys.id} className={`system-opt ${system === sys.id ? 'on' : ''}`} onClick={() => setSystem(sys.id)}>
                    <b>{sys.name}</b><span>{sys.blurb}</span>
                  </button>
                ))}
              </div>
              <button className="btn primary" disabled={!named} onClick={() => go('mestre', newCode(), system)}>{named ? 'Criar mesa nova' : 'Escreva seu nome pra criar'}</button>
            </section>
            <form className="resume" onSubmit={e => { e.preventDefault(); if (named && hostCode.length === 6) go('mestre', hostCode) }}>
              <label className="field">Retomar uma mesa
                <span className="code-row">
                  <input {...codeInput} value={hostCode} onChange={e => { setHostCode(cleanCode(e.target.value)); session.dropError() }} aria-label="Código da mesa pra retomar" />
                  <button className="btn primary" disabled={!named || hostCode.length !== 6}>Retomar</button>
                </span>
              </label>
            </form>
          </>}
          {canDirect && !phone && <div className="conn"><span>Conexão: <b>{direct ? 'direta pela internet' : 'só entre abas'}</b></span><button onClick={swapDirect}>Trocar</button></div>}
        </>}
      </main>
    </div>
  )
}
