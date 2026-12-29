import { memo } from 'react'
import type { ReactNode } from 'react'
import { rendered } from '../renders'

// Opções: dados 3D, grade e câmera (só local, não vai pra rede; o "Olhem pra cá" do mestre é a exceção)
interface Props {
  cam: (pos: [number, number, number]) => void
  showGrid: boolean
  setShowGrid: (v: boolean) => void
  snap: boolean
  setSnap: (v: boolean) => void
  dice3d: boolean // dados 3D ligados (B-17): só deste navegador
  setDice3d: (v: boolean) => void
  onLookHere?: () => void // só o mestre: leva a câmera de todos pra visão dele (B-31)
  wallButton?: ReactNode // só no celular: lá não tem a barra, onde esse botão fica no desktop
}

function ViewPanel({ cam, showGrid, setShowGrid, snap, setSnap, dice3d, setDice3d, onLookHere, wallButton }: Props) {
  rendered('ViewPanel')
  return (
    <section className="view-panel">
      <h2>Opções</h2>
      <label className="switch" title="Mostra os dados rolando no meio da tela. Desligado, o resultado sai direto no chat">Dados 3D<input type="checkbox" className="dice3d-toggle" checked={dice3d} onChange={e => setDice3d(e.target.checked)} /></label>
      <label className="switch">Grade<input type="checkbox" className="grid-toggle" checked={showGrid} onChange={e => setShowGrid(e.target.checked)} /></label>
      <label className="switch">Encaixar na grade<input type="checkbox" checked={snap} onChange={e => setSnap(e.target.checked)} /></label>
      {wallButton}
      <div className="win-part">
        <b>Câmera</b>
        <div className="row">
          <button className="btn" onClick={() => cam([0, 30, 0.01])}>De cima</button>
          <button className="btn" onClick={() => cam([0, 11, 19])}>Perspectiva</button>
        </div>
        {onLookHere && <button className="btn primary wide look-here" onClick={onLookHere} title="Leva a câmera de todos os jogadores pra mesma visão que a sua, uma vez">Olhem pra cá</button>}
      </div>
    </section>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(ViewPanel)
