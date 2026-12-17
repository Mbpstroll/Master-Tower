// "Caixa de envio" do chat: monta a rolagem (d4 a d100 + bônus) e pede ao mestre.
// Quando as mensagens de texto existirem, o campo de digitar entra aqui também.
import { useState } from 'react'
import { DICE, MAX_DICE, MAX_BONUS, formula } from '../../table/dice'
import type { DieSides } from '../../table/types'

interface Props {
  onRoll: (dice: DieSides[], bonus: number) => void
  status: string | null
  hostHere: boolean // sem mestre ninguém sorteia: a seleção fica pra tentar de novo
}

export default function DiceComposer({ onRoll, status, hostHere }: Props) {
  const [pool, setPool] = useState<DieSides[]>([])
  const [bonus, setBonus] = useState(0)
  const add = (s: DieSides) => setPool(p => (p.length < MAX_DICE ? [...p, s] : p))
  const setB = (v: number) => setBonus(Math.max(-MAX_BONUS, Math.min(MAX_BONUS, Math.round(v) || 0)))
  const clear = () => { setPool([]); setBonus(0) }
  // depois de rolar, volta pro zero (B-58)
  const roll = () => {
    if (!pool.length) return
    onRoll(pool, bonus)
    if (hostHere) clear()
  }

  return (
    <div className="composer">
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
      <div className="composer-row">
        <span className="pool">{pool.length ? formula(pool, bonus) : 'Escolha os dados'}</span>
        <span className="bonus">
          <button className="btn sm" onClick={() => setB(bonus - 1)} aria-label="Diminuir bônus">−</button>
          <input type="number" value={bonus} onChange={e => setB(+e.target.value)} aria-label="Bônus" title="Bônus" />
          <button className="btn sm" onClick={() => setB(bonus + 1)} aria-label="Aumentar bônus">+</button>
        </span>
      </div>
      <div className="row">
        <button className="btn primary" disabled={!pool.length} onClick={roll}>Rolar</button>
        <button className="btn" disabled={!pool.length && !bonus} onClick={clear}>Limpar</button>
      </div>
      {status && <p className="note">{status}</p>}
    </div>
  )
}
