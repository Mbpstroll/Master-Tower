// Câmera e grade (só local, não vai pra rede)
interface Props {
  cam: (pos: [number, number, number]) => void
  showGrid: boolean
  setShowGrid: (v: boolean) => void
  snap: boolean
  setSnap: (v: boolean) => void
}

export default function ViewPanel({ cam, showGrid, setShowGrid, snap, setSnap }: Props) {
  return (
    <section>
      <h2>Visão</h2>
      <div className="row">
        <button className="btn" onClick={() => cam([0, 30, 0.01])}>De cima</button>
        <button className="btn" onClick={() => cam([0, 11, 19])}>Perspectiva</button>
      </div>
      <div className="row toggles">
        <label><input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)} /> Grade</label>
        <label><input type="checkbox" checked={snap} onChange={e => setSnap(e.target.checked)} /> Encaixar na grade</label>
      </div>
    </section>
  )
}
