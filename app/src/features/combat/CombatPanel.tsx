// Lista completa do combate (B-16): ordem de iniciativa, de quem é a vez e a rodada.
// Só avisa: ninguém fica travado. O mestre monta, arrasta, digita valores e encerra;
// qualquer um rola a iniciativa de token de jogador (inimigo só o mestre).
// No computador abre no lugar da fila (TurnQueue); no celular é a seção "Combate" do painel.
import { memo, useRef, useState } from 'react'
import { rid } from '../../net/ids'
import { initiativePlan, sheetFor } from '../../table/combat'
import { formula } from '../../table/dice'
import type { Action, CombatOp, TableState } from '../../table/types'
import { rendered } from '../../renders'
import D20 from '../../ui/D20'
import Face from '../../ui/Face'

interface Props {
  state: TableState
  isHost: boolean
  dispatch: (a: Action) => void
  onClose?: () => void // só na lista flutuante do computador
}

function CombatPanel({ state, isHost, dispatch, onClose }: Props) {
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
    return (
      <section className="combat">
        <h2>Combate</h2>
        <button className="btn wide combat-start" disabled={!state.tokens.length} onClick={() => send({ op: 'start', ids: state.tokens.map(t => t.id) })}>Começar combate</button>
      </section>
    )
  }

  const byId = new Map(state.tokens.map(t => [t.id, t]))
  const cur = c.turn ? byId.get(c.turn) : null
  // tokens que dá pra pôr no combate (B-16, entrar depois): mestre qualquer um; jogador só token de jogador (invocação)
  const outside = state.tokens.filter(t => !c.list.some(e => e.id === t.id) && (isHost || t.kind === 'player'))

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
    <section className={`combat ${onClose ? 'float' : ''}`} aria-label="Combate" data-round={c.round} data-turn={c.turn ?? ''}>
      <div className="combat-head">
        <h2>Combate</h2>
        {c.turn && <span>Rodada {c.round}</span>}
        {onClose && <button className="x" onClick={onClose} aria-label="Recolher a lista" title="Recolher a lista">
          <svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 4L6 9l5 5" /></svg>
        </button>}
      </div>
      {!c.turn && <p className="combat-tip">Rolem a iniciativa. {isHost ? 'Quando estiver pronto, comece a primeira vez.' : 'O mestre começa a primeira vez.'}</p>}
      <ol className="init-list">
        {c.list.map(e => {
          const t = byId.get(e.id)
          if (!t) return null
          const enemy = t.kind === 'enemy'
          const plan = initiativePlan(state.system, sheetFor(state, e.id))
          const how = plan.kind === 'fixed' ? 'Usar a DES da ficha' : `Rolar ${formula(plan.dice, plan.bonus)}`
          return (
            <li key={e.id} className={`init-row ${c.turn === e.id ? 'now' : ''} ${dragId === e.id ? 'dragging' : ''}`} data-id={e.id}
              onDragOver={ev => { if (dragRef.current) ev.preventDefault() }}
              onDrop={ev => { ev.preventDefault(); dropOn(e.id); setDragId(null) }}>
              {isHost && <span className="grip" title="Arraste pra mudar a ordem" draggable
                onDragStart={ev => { setDragId(e.id); ev.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => setDragId(null)}>
                <svg viewBox="0 0 8 16" width="8" height="16" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M2 3h0M6 3h0M2 8h0M6 8h0M2 13h0M6 13h0" /></svg>
              </span>}
              <Face img={t.img} color={t.color} name={t.name} enemy={enemy} />
              {isHost
                ? <button className="iname" title={`Passar a vez pra ${t.name}`} onClick={() => send({ op: 'goto', id: e.id })}>{t.name}</button>
                : <span className="iname">{t.name}</span>}
              {isHost
                ? <input className="init-val" type="number" aria-label={`Iniciativa de ${t.name}`} value={e.init ?? ''} placeholder="–"
                    onChange={ev => send({ op: 'set', id: e.id, value: ev.target.value === '' ? null : Number(ev.target.value) })} />
                : <span className="init-val">{e.init ?? '–'}</span>}
              {(isHost || !enemy) && (
                <button className={`init-roll ${e.init === null ? 'todo' : ''}`} title={how} aria-label={`${how}, iniciativa de ${t.name}`} onClick={() => roll(e.id)}>
                  {plan.kind === 'fixed' ? 'DES' : <D20 size={24} />}
                </button>
              )}
              {isHost && <button className="init-remove" title="Tirar do combate" aria-label={`Tirar ${t.name} do combate`} onClick={() => send({ op: 'remove', id: e.id })}>×</button>}
            </li>
          )
        })}
      </ol>
      {outside.length > 0 && <button className="combat-add-open" aria-expanded={adding} onClick={() => setAdding(v => !v)}>Adicionar ao combate</button>}
      {adding && outside.length > 0 && (
        <div className="combat-add-list">{outside.map(t => <button key={t.id} onClick={() => send({ op: 'add', id: t.id })}>{t.name}</button>)}</div>
      )}
      {isHost ? (
        <div className="combat-actions">
          <button className="btn primary combat-next" disabled={!c.list.length} onClick={() => send({ op: 'next', cur: c.turn ?? '' })}>{c.turn ? 'Próximo' : 'Começar'}</button>
          {c.turn && <button className="btn combat-prev" disabled={c.round <= 1 && c.list[0]?.id === c.turn} onClick={() => send({ op: 'prev', cur: c.turn ?? '' })}>Voltar</button>}
          <button className="btn ghost combat-end" onClick={() => send({ op: 'end' })}>Encerrar</button>
        </div>
      ) : cur?.kind === 'player' && (
        <div className="combat-actions"><button className="btn primary combat-next" onClick={() => send({ op: 'next', cur: cur.id })}>Terminar turno</button></div>
      )}
    </section>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(CombatPanel)
