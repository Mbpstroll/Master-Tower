// Camada dos dados 3D por cima da tela (B-17). Os data-* são lidos pelos testes.
import DiceOverlay from './DiceOverlay'
import type { useDice3d } from './useDice3d'

export default function Dice3d({ dice }: { dice: ReturnType<typeof useDice3d> }) {
  return (
    <div className="dice3d" data-rolling={dice.batches.length} data-hidden={dice.hidden.size} data-shown={dice.shown.join(';')} data-last={dice.last}>
      <DiceOverlay batches={dice.batches} onSettled={dice.onSettled} onDone={dice.onDone} />
    </div>
  )
}
