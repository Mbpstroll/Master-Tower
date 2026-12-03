// Painel de dados: monta a rolagem (d4 a d20 + bônus), pede ao mestre e mostra o histórico.
// Qualquer pessoa rola a qualquer momento; o sorteio acontece na máquina do mestre.
import { useEffect, useRef, useState } from 'react'
import { DICE, MAX_DICE, MAX_BONUS, formula } from '../table/dice'
import { rid } from '../net/ids'

const WAIT_MS = 4000

export default function DicePanel({ rolls = [], dispatch, hostHere }) {
  const [pool, setPool] = useState([])
  const [bonus, setBonus] = useState(0)
  const [open, setOpen] = useState(() => !matchMedia('(max-width: 760px)').matches)
  const [waiting, setWaiting] = useState(null) // rid da minha rolagem esperando o mestre
  const [late, setLate] = useState(false)
  const mine = useRef(new Set())
  const listRef = useRef()

  const last = rolls[rolls.length - 1]
  const lastIsMine = last && mine.current.has(last.rid)

  // minha rolagem chegou?
  useEffect(() => {
    if (waiting && rolls.some(r => r.rid === waiting)) { setWaiting(null); setLate(false) }
  }, [rolls, waiting])
  useEffect(() => {
    if (!waiting) return
    const t = setTimeout(() => setLate(true), WAIT_MS)
    return () => clearTimeout(t)
  }, [waiting])
  // histórico sempre mostrando a mais nova
  useEffect(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight }, [rolls.length, open])

  const add = s => setPool(p => (p.length < MAX_DICE ? [...p, s] : p))
  const clear = () => { setPool([]); setBonus(0) }
  const roll = () => {
    if (!pool.length) return
    const id = rid(10)
    mine.current.add(id)
    setWaiting(id); setLate(false)
    dispatch({ type: 'roll', rid: id, dice: pool, bonus })
  }
  const setB = v => setBonus(Math.max(-MAX_BONUS, Math.min(MAX_BONUS, Math.round(v) || 0)))

  return (
    <aside className={`panel dice ${open ? '' : 'closed'}`} aria-label="Dados">
      <button className="dice-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <h2>Dados</h2>
        {!open && last && <span className="dice-peek">{last.nick}: <b>{last.total}</b></span>}
        <span className="chev" aria-hidden="true">{open ? '▾' : '▴'}</span>
      </button>

      {open && (
        <>
          <div className="dice-buttons">
            {DICE.map(s => {
              const n = pool.filter(x => x === s).length
              return (
                <button key={s} className={`die d${s}`} onClick={() => add(s)} aria-label={`Adicionar d${s}`}>
                  d{s}{n > 0 && <span className="die-n">{n}</span>}
                </button>
              )
            })}
          </div>

          <div className="bonus">
            <span>Bônus</span>
            <button className="btn sm" onClick={() => setB(bonus - 1)} aria-label="Diminuir bônus">−</button>
            <input type="number" value={bonus} onChange={e => setB(+e.target.value)} aria-label="Bônus" />
            <button className="btn sm" onClick={() => setB(bonus + 1)} aria-label="Aumentar bônus">+</button>
          </div>

          <p className="pool">{pool.length ? formula(pool, bonus) : 'Clique nos dados pra montar a rolagem'}</p>

          <div className="row">
            <button className="btn primary" disabled={!pool.length} onClick={roll}>Rolar</button>
            <button className="btn" disabled={!pool.length && !bonus} onClick={clear}>Limpar</button>
          </div>

          {waiting && <p className="note">{late ? (hostHere ? 'O mestre ainda não respondeu…' : 'O mestre não está na mesa, então ninguém sorteia agora.') : 'Rolando…'}</p>}

          {last && (
            <div className={`result ${lastIsMine ? 'mine' : ''}`} key={last.rid + last.at} data-total={last.total} data-values={last.results.map(x => `${x.s}:${x.v}`).join(',')} data-bonus={last.bonus}>
              <div className="result-who">{lastIsMine ? 'Você' : last.nick}</div>
              <div className="result-total">{last.total}</div>
              <div className="result-detail">{formula(last.dice, last.bonus)} · {last.results.map(r => r.v).join(', ')}</div>
            </div>
          )}

          {rolls.length > 1 && (
            <>
              <h3>Histórico</h3>
              <ol className="history" ref={listRef}>
                {rolls.slice(0, -1).map(r => (
                  <li key={r.rid + r.at} data-total={r.total} data-values={r.results.map(x => `${x.s}:${x.v}`).join(',')} data-bonus={r.bonus}>
                    <span className="h-who">{mine.current.has(r.rid) ? 'Você' : r.nick}</span>
                    <span className="h-f">{formula(r.dice, r.bonus)} ({r.results.map(x => x.v).join(', ')})</span>
                    <b className="h-total">{r.total}</b>
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
    </aside>
  )
}
