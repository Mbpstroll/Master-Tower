// Janela de escolher os dados (d4 a d100 + bônus), aberta pelo botão do d20. Sem escolher nada, rola 1d20.
import { useState } from 'react'
import { DICE, MAX_DICE, MAX_BONUS, formula } from '../../table/dice'
import type { DieSides } from '../../table/types'

interface Props {
  open: boolean
  onRoll: (dice: DieSides[], bonus: number) => void
  hostHere: boolean // sem mestre ninguém sorteia: a seleção fica pra tentar de novo
}

const D20: DieSides[] = [20]

export default function DiceComposer({ open, onRoll, hostHere }: Props) {
  const [picked, setPicked] = useState<DieSides[]>([])
  const [bonus, setBonus] = useState(0)
  const pool = picked.length ? picked : D20
  const add = (s: DieSides) => setPicked(p => (p.length < MAX_DICE ? [...p, s] : p))
  const setB = (v: number) => setBonus(Math.max(-MAX_BONUS, Math.min(MAX_BONUS, Math.round(v) || 0)))
  const clear = () => { setPicked([]); setBonus(0) }
  // depois de rolar, volta pro começo (B-58)
  const roll = () => {
    onRoll(pool, bonus)
    if (hostHere) clear()
  }

  return (
    <div className="dice-fan" role="group" aria-label="Escolher dados" hidden={!open}>
      <div className="dice-head">
        <strong className="pool">{formula(pool, bonus)}</strong>
        {(picked.length > 0 || bonus !== 0) && <button className="dice-clear" onClick={clear}>Limpar</button>}
      </div>
      {DICE.map(s => {
        const n = picked.filter(x => x === s).length
        return <button key={s} className={`die ${n ? 'on' : ''}`} onClick={() => add(s)} aria-label={`Adicionar d${s}`}>{n || ''}d{s}</button>
      })}
      <button className="die roll-go" onClick={roll}>Rolar</button>
      <div className="bonus">Bônus
        <span>
          <button className="die" onClick={() => setB(bonus - 1)} aria-label="Diminuir bônus">−</button>
          <input type="number" value={bonus} onChange={e => setB(+e.target.value)} aria-label="Bônus" />
          <button className="die" onClick={() => setB(bonus + 1)} aria-label="Aumentar bônus">+</button>
        </span>
      </div>
    </div>
  )
}
