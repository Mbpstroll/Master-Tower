// Câmera e grade (só local, não vai pra rede; o "Olhem pra cá" do mestre é a exceção)
interface Props {
  cam: (pos: [number, number, number]) => void
  showGrid: boolean
  setShowGrid: (v: boolean) => void
  snap: boolean
  setSnap: (v: boolean) => void
  onLookHere?: () => void // só o mestre: leva a câmera de todos pra visão dele (B-31)
}

export default function ViewPanel({ cam, showGrid, setShowGrid, snap, setSnap, onLookHere }: Props) {
  return (
    <section>
      <h2>Visão</h2>
      <div className="row">
        <button className="btn" onClick={() => cam([0, 30, 0.01])}>De cima</button>
        <button className="btn" onClick={() => cam([0, 11, 19])}>Perspectiva</button>
      </div>
      {onLookHere && <button className="btn wide look-here" onClick={onLookHere} title="Leva a câmera de todos os jogadores pra mesma visão que a sua, uma vez">Olhem pra cá</button>}
      <div className="row toggles">
        <label><input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)} /> Grade</label>
        <label><input type="checkbox" checked={snap} onChange={e => setSnap(e.target.checked)} /> Encaixar na grade</label>
      </div>
    </section>
  )
}
