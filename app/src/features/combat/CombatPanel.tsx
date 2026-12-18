// Seção "Combate" do painel da esquerda (B-16): ordem de iniciativa, de quem é a vez e a rodada.
// Só avisa: ninguém fica travado. O mestre monta, arrasta, digita valores e encerra;
// qualquer um rola a iniciativa de token de jogador (inimigo só o mestre).
import { memo, useRef, useState } from 'react'
import { rid } from '../../net/ids'
import { initiativePlan, sheetFor } from '../../table/combat'
import { formula } from '../../table/dice'
import type { Action, CombatOp, TableState } from '../../table/types'
import { rendered } from '../../renders'

interface Props {
  state: TableState
  isHost: boolean
  selectedTokens: string[] // tokens selecionados agora (o mestre começa o combate ou soma esses)
  dispatch: (a: Action) => void
}

function CombatPanel({ state, isHost, selectedTokens, dispatch }: Props) {
  rendered('CombatPanel')
  const c = state.combat
  const send = (op: CombatOp) => dispatch({ type: 'combat', c: op })
  // quem está sendo arrastado: na ref (muda na hora; o estado só pinta a linha)
  const dragRef = useRef<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [dragId, setDragIdState] = useState<string | null>(null)
  const setDragId = (id: string | null) => { dragRef.current = id; setDragIdState(id) }

  if (!c) {
    if (!isHost) return null
    const ids = selectedTokens.length ? selectedTokens : state.tokens.map(t => t.id)
    return (
      <section className="combat">
        <h2>Combate</h2>
        <button className="btn wide combat-start" disabled={!ids.length} onClick={() => send({ op: 'start', ids })}>
          Começar combate {selectedTokens.length ? `(${selectedTokens.length} selecionados)` : '(todos os tokens)'}
        </button>
      </section>
    )
  }

  const byId = new Map(state.tokens.map(t => [t.id, t]))
  const cur = c.turn ? byId.get(c.turn) : null
  // tokens que dá pra pôr no combate (B-16, entrar depois): mestre qualquer um; jogador só token de jogador (invocação)
  const outside = state.tokens.filter(t => !c.list.some(e => e.id === t.id) && (isHost || t.kind === 'player'))
  const missing = selectedTokens.filter(id => outside.some(t => t.id === id))

  const roll = (id: string) => {
    const t = byId.get(id)
    if (!t) return
    const plan = initiativePlan(state.system, sheetFor(state, id))
    if (plan.kind === 'fixed') { send({ op: 'fixed', id }); return }
    dispatch({ type: 'roll', rid: rid(10), dice: plan.dice, bonus: plan.bonus, label: `${t.name} · Iniciativa`, init: id })
  }
  // arrastar (só o mestre): solta em cima de outra linha e vai pro lugar dela
  const dropOn = (overId: string) => {
    const dragId = dragRef.current
    if (!dragId || dragId === overId) return
    const ids = c.list.map(e => e.id).filter(id => id !== dragId)
    ids.splice(ids.indexOf(overId) + (c.list.findIndex(e => e.id === dragId) < c.list.findIndex(e => e.id === overId) ? 1 : 0), 0, dragId)
    send({ op: 'order', ids })
  }

  return (
    <section className="combat" data-round={c.round} data-turn={c.turn ?? ''}>
      <h2>Combate <span className="count">Rodada {c.round}</span></h2>
      {!c.turn && <p className="muted sm">Rolem a iniciativa.{isHost ? ' Quando estiver pronto, comece a primeira vez.' : ''}</p>}
      <ol className="init-list">
        {c.list.map(e => {
          const t = byId.get(e.id)
          if (!t) return null
          const enemy = t.kind === 'enemy'
          const canRoll = isHost || !enemy
          const plan = initiativePlan(state.system, sheetFor(state, e.id))
          return (
            <li key={e.id} className={`init-row ${c.turn === e.id ? 'now' : ''} ${enemy ? 'enemy' : ''} ${dragId === e.id ? 'dragging' : ''}`}
              data-id={e.id} draggable={isHost}
              onDragStart={ev => { setDragId(e.id); ev.dataTransfer.effectAllowed = 'move' }}
              onDragOver={ev => { if (dragRef.current) ev.preventDefault() }}
              onDrop={ev => { ev.preventDefault(); dropOn(e.id); setDragId(null) }}
              onDragEnd={() => setDragId(null)}>
              {isHost && <span className="grip" aria-hidden>⋮⋮</span>}
              <span className="dot" style={{ background: t.color }} />
              {isHost
                ? <button className="iname linkish" title="Passar a vez pra ele" onClick={() => send({ op: 'goto', id: e.id })}>{t.name}</button>
                : <span className="iname">{t.name}</span>}
              {isHost
                ? <input className="init-val" type="number" aria-label={`Iniciativa de ${t.name}`} value={e.init ?? ''} placeholder="–"
                    onChange={ev => send({ op: 'set', id: e.id, value: ev.target.value === '' ? null : Number(ev.target.value) })} />
                : <span className="init-val">{e.init ?? '–'}</span>}
              {canRoll && (
                <button className="mini init-roll" title={plan.kind === 'fixed' ? 'Usar a DES da ficha' : `Rolar ${formula(plan.dice, plan.bonus)}`} onClick={() => roll(e.id)}>
                  {plan.kind === 'fixed' ? 'DES' : 'Rolar'}
                </button>
              )}
              {isHost && <button className="mini init-remove" title="Tirar do combate" aria-label={`Tirar ${t.name} do combate`} onClick={() => send({ op: 'remove', id: e.id })}>×</button>}
            </li>
          )
        })}
      </ol>
      {isHost ? (
        <div className="row combat-actions">
          <button className="btn sm combat-prev" disabled={!c.turn || (c.round <= 1 && c.list[0]?.id === c.turn)} onClick={() => send({ op: 'prev', cur: c.turn ?? '' })}>Voltar</button>
          <button className="btn sm combat-next" disabled={!c.list.length} onClick={() => send({ op: 'next', cur: c.turn ?? '' })}>{c.turn ? 'Próximo' : 'Começar'}</button>
          <button className="btn sm ghost combat-end" onClick={() => send({ op: 'end' })}>Encerrar</button>
        </div>
      ) : cur && cur.kind === 'player' ? (
        <button className="btn wide combat-next" onClick={() => send({ op: 'next', cur: cur.id })}>Terminar turno</button>
      ) : null}
      {outside.length > 0 && (
        <button className="btn wide ghost combat-add-open" aria-expanded={adding} onClick={() => setAdding(v => !v)}>+ Adicionar ao combate</button>
      )}
      {adding && outside.length > 0 && (
        <ul className="combat-add-list">
          {outside.map(t => (
            <li key={t.id}>
              <button className={`linkish ${t.kind === 'enemy' ? 'enemy' : ''}`} onClick={() => send({ op: 'add', id: t.id })}>
                <span className="dot" style={{ background: t.color }} /> {t.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {missing.length > 0 && (
        <button className="btn wide ghost combat-add" onClick={() => missing.forEach(id => send({ op: 'add', id }))}>
          Somar {missing.length} selecionado{missing.length > 1 ? 's' : ''}
        </button>
      )}
    </section>
  )
}

// faixa no topo (B-16): de quem é a vez e a rodada; aparece também no celular
function TurnBannerView({ state, isHost, dispatch }: { state: TableState; isHost: boolean; dispatch: (a: Action) => void }) {
  const c = state.combat
  if (!c) return null
  const t = c.turn ? state.tokens.find(it => it.id === c.turn) : null
  const canEnd = !!t && (isHost || t.kind === 'player')
  return (
    <div className={`turn-banner ${t?.kind === 'enemy' ? 'enemy' : ''}`} role="status" data-turn={c.turn ?? ''} data-round={c.round}>
      <span className="who">{t ? <>Vez de <b>{t.name}</b></> : c.turn ? 'Vez do mestre' : 'Combate: rolem a iniciativa'}</span>
      <span className="round">Rodada {c.round}</span>
      {canEnd && <button className="mini turn-end" onClick={() => dispatch({ type: 'combat', c: { op: 'next', cur: t.id } })}>{isHost ? 'Próximo' : 'Terminar turno'}</button>}
    </div>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(CombatPanel)
export const TurnBanner = memo(TurnBannerView)
