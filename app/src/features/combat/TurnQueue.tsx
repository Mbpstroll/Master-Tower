// Fila de turnos (B-07): em pé na esquerda da mesa, e no celular deitada embaixo da barra. A cápsula abre a lista completa
// (no computador no lugar da fila, no celular numa folha que sobe de baixo).
// Clicar num retrato só seleciona o token; passar a vez direto pra alguém é na lista.
import { memo, useEffect, useRef, useState } from 'react'
import { turnText } from '../../table/combat'
import type { Action, Combat, CombatOp, TableState } from '../../table/types'
import { rendered } from '../../renders'
import Face from '../../ui/Face'
import CombatPanel from './CombatPanel'

interface Props {
  state: TableState
  isHost: boolean
  narrow: boolean
  many: boolean // vários selecionados: quem começa o combate é a faixa deles
  dispatch: (a: Action) => void
  onPick: (tokenId: string | null) => void // null: só fecha o cartão
}

function TurnQueue({ state, isHost, narrow, many, dispatch, onPick }: Props) {
  rendered('TurnQueue')
  const c = state.combat
  if (c) return <Turns {...{ state, isHost, narrow, dispatch, onPick }} c={c} />
  if (!isHost || many || !state.tokens.length) return null
  return <div className="turns"><button className="btn primary combat-start" onClick={() => dispatch({ type: 'combat', c: { op: 'start', ids: state.tokens.map(t => t.id) } })}>Começar combate</button></div>
}

function Turns({ state, c, isHost, narrow, dispatch, onPick }: Omit<Props, 'many'> & { c: Combat }) {
  // enquanto rolam a iniciativa a lista vem aberta. Pro jogador ela fecha sozinha quando a primeira vez começa
  const [choice, setChoice] = useState<boolean | null>(isHost ? c.turn === null : null)
  const open = choice ?? c.turn === null
  const queue = useRef<HTMLOListElement>(null)
  useEffect(() => { queue.current?.querySelector('.now')?.scrollIntoView({ block: 'nearest' }) }, [c.turn, open])
  const send = (op: CombatOp) => dispatch({ type: 'combat', c: op })
  // passou a vez pela fila: abre o cartão de quem entrou nela
  const passed = useRef(false)
  const pass = (op: 'next' | 'prev') => { passed.current = true; send({ op, cur: c.turn ?? '' }) }
  useEffect(() => { if (passed.current && c.turn) onPick(c.turn); passed.current = false }, [c.turn, c.round, onPick])
  return (
    <div className="turns">
      <span className="turn-status" role="status">{turnText(state)}. Rodada {c.round}</span>
      {open && <CombatPanel {...{ state, c, isHost, dispatch }} onClose={() => setChoice(false)} />}
      {(!open || narrow) && <>
        <button className="turns-open" onClick={() => { setChoice(true); onPick(null) }} aria-label="Abrir a lista do combate" title="Abrir a lista do combate" aria-expanded={open}>
          {c.turn ? <>Rodada <b>{c.round}</b></> : 'Iniciativa'}
          <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4l5 5-5 5" /></svg>
        </button>
        {c.turn && !state.tokens.some(t => t.id === c.turn) && <span className="turns-gm">Vez do mestre</span>}{/* inimigo coberto pela névoa: não diz qual */}
        <ol className="queue" ref={queue}>
          {c.list.map(e => {
            const t = state.tokens.find(it => it.id === e.id)
            if (!t) return null
            const now = c.turn === e.id, enemy = t.kind === 'enemy'
            return (
              <li key={e.id} className={now ? 'now' : ''} data-id={e.id}>
                <button onClick={() => onPick(t.id)} title={t.name} aria-label={`Ver ${t.name}, vida ${t.hp} de ${t.hpMax}`}>
                  <span className={`ring ${enemy ? 'hex' : ''}`} style={{ background: `conic-gradient(var(--hp) ${t.hp / Math.max(1, t.hpMax) * 100}%, var(--trough) 0)` }}><Face img={t.img} color={t.color} name={t.name} enemy={enemy} /></span>
                  {now ? <b className="turn-name">{t.name}</b> : <span className="turn-init">{e.init ?? '–'}</span>}
                </button>
              </li>
            )
          })}
        </ol>
        {isHost && (
          <div className="turns-pass">
            <button className="btn primary combat-next" disabled={!c.list.length} onClick={() => pass('next')}>{c.turn ? 'Próximo' : 'Começar'}</button>
            {c.turn && <button className="combat-prev" disabled={c.round <= 1 && c.list[0]?.id === c.turn} onClick={() => pass('prev')} aria-label="Voltar a vez" title="Voltar a vez">
              <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h8.5a4.5 4.5 0 0 1 0 9H8" /></svg>
            </button>}
          </div>
        )}
      </>}
    </div>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(TurnQueue)
