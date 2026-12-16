// Opções da ferramenta Construir (B-35), ao lado da barra: Parede, Porta, Janela, Chão (B-54) ou Apagar, cor, altura,
// variações da porta (B-55) e, no Apagar, o que sai (paredes ou chão) e o "Limpar".
import { useState } from 'react'
import { WALL_COLORS, WALL_MAX_H, WALL_MIN_H } from '../table/walls'
import { DOOR_COLORS } from '../table/openings'
import { FLOOR_COLORS, FLOOR_MAX_H, FLOOR_STEP, floorHeightText } from '../table/floors'
import type { DoorLook } from '../table/types'
import { wallHeightText, type BuildMode, type EraseWhat } from '../screens/table/useBuildTool'

const MODES: [BuildMode, string][] = [['wall', 'Parede'], ['door', 'Porta'], ['window', 'Janela'], ['floor', 'Chão'], ['erase', 'Apagar']]

interface Props {
  mode: BuildMode
  setMode: (m: BuildMode) => void
  look: DoorLook
  setLook: (p: Partial<DoorLook>) => void
  color: string
  setColor: (c: string) => void
  height: number
  setHeight: (h: number) => void
  floorColor: string
  setFloorColor: (c: string) => void
  floorH: number
  setFloorH: (h: number) => void
  erase: EraseWhat
  setErase: (e: EraseWhat) => void
  canClear: boolean // tem o que limpar (do que está escolhido no Apagar)
  onClear: () => void
}

export default function BuildOptions({ mode, setMode, look, setLook, color, setColor, height, setHeight, floorColor, setFloorColor, floorH, setFloorH, erase, setErase, canClear, onClear }: Props) {
  const [asking, setAsking] = useState(false) // "Limpar" pede confirmação aqui mesmo
  return (
    <div className="tool-opts build-opts" role="toolbar" aria-label="Opções de construir">
      <div className="opt-row">{MODES.map(([m, label]) => (
        <button key={m} className={`opt ${mode === m ? 'on' : ''}`} data-mode={m} aria-pressed={mode === m} onClick={() => { setMode(m); setAsking(false) }}>{label}</button>
      ))}</div>
      {mode === 'wall' && (
        <div className="opt-row">
          <Colors what="parede" list={WALL_COLORS} color={color} setColor={setColor} />
          <label className="opt-group wall-height">Altura
            {/* solta o foco no fim, senão os atalhos da mesa ficam parados */}
            <input type="range" min={WALL_MIN_H} max={WALL_MAX_H} step={0.1} value={height} aria-label="Altura da parede"
              onChange={e => setHeight(Number(e.target.value))} onPointerUp={e => e.currentTarget.blur()} />
            <b>{wallHeightText(height)}</b>
          </label>
        </div>
      )}
      {mode === 'floor' && (
        <div className="opt-row">
          <Colors what="chão" list={FLOOR_COLORS} color={floorColor} setColor={setFloorColor} />
          <label className="opt-group wall-height floor-height">Altura
            <input type="range" min={0} max={FLOOR_MAX_H} step={FLOOR_STEP} value={floorH} aria-label="Altura do chão" aria-valuetext={floorHeightText(floorH)}
              onChange={e => setFloorH(Number(e.target.value))} onPointerUp={e => e.currentTarget.blur()} />
            <b>{floorHeightText(floorH)}</b>
          </label>
        </div>
      )}
      {mode === 'door' && (
        <div className="opt-row">
          <Pair name="size" options={['Simples', 'Dupla']} second={look.wide} set={wide => setLook({ wide })} />
          <Pair name="material" options={['Madeira', 'Metal']} second={look.metal} set={metal => setLook({ metal })} />
          <Colors what="porta" list={DOOR_COLORS} color={look.color} setColor={c => setLook({ color: c })} />
          <span className="opt-group"><button className={`opt lock ${look.locked ? 'on' : ''}`} aria-pressed={look.locked} onClick={() => setLook({ locked: !look.locked })}>Trancada</button></span>
        </div>
      )}
      {mode === 'erase' && <div className="opt-row">
        <Pair name="erase" options={['Paredes', 'Chão']} second={erase === 'floor'} set={f => { setErase(f ? 'floor' : 'walls'); setAsking(false) }} />
        {asking && canClear
          ? <>{erase === 'floor' ? 'Tirar todo o chão?' : 'Tirar todas?'}
            <button className="opt sm clear-walls-yes" onClick={() => { onClear(); setAsking(false) }}>Sim</button>
            <button className="opt sm" onClick={() => setAsking(false)}>Não</button></>
          : <button className="opt clear-walls" disabled={!canClear} onClick={() => setAsking(true)}>{erase === 'floor' ? 'Limpar chão' : 'Limpar paredes'}</button>}
      </div>}
    </div>
  )
}

function Colors({ what, list, color, setColor }: { what: string; list: string[]; color: string; setColor: (c: string) => void }) {
  return (
    <span className="opt-group swatches">
      {list.map(c => (
        <button key={c} className={`sw ${c === color ? 'on' : ''}`} style={{ background: c }} aria-label={`Cor da ${what} ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} />
      ))}
      <input type="color" className="wall-color" value={color} title="Outra cor" aria-label={`Outra cor de ${what}`} onChange={e => setColor(e.target.value)} />
    </span>
  )
}

function Pair({ name, options, second, set }: { name: string; options: [string, string]; second: boolean; set: (second: boolean) => void }) {
  return (
    <span className="opt-group">
      {options.map((label, i) => (
        <button key={label} className={`opt sm ${second === !!i ? 'on' : ''}`} data-door={`${name}-${i}`} aria-pressed={second === !!i} onClick={() => set(!!i)}>{label}</button>
      ))}
    </span>
  )
}
