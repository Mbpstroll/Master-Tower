// Peças da ficha do Tower Uno: ícone, número com ícone, barra e estrelas de nível.
import NumField from '../fields/NumField'
import TextField from '../fields/TextField'
import RemoveButton from '../fields/RemoveButton'
import { ICONS } from './icons'
import { BAR_COLORS } from '../../../sheet/create'
import { LEN, NUM } from '../../../sheet/limits'
import type { SheetBar, SheetNum } from '../../../sheet/types'
import type { PageProps } from '../types'

export function Icon({ name }: { name: string }) {
  const i = ICONS[name]
  return <svg className="tw-icon" viewBox="0 0 512 512" aria-hidden="true"><path fill="currentColor" d={i.d} transform={i.flip && 'translate(512 0) scale(-1 1)'} /></svg>
}

// nome, ícone e número. onRoll (atributos): clicar no nome ou no ícone rola o teste
export function Num({ item, className, onCommit, onRoll }: { item: SheetNum; className: string; onCommit: (v: number) => void; onRoll?: () => void }) {
  const head = <><span className="tw-label">{item.name}</span><Icon name={item.name} /></>
  return (
    <div className={`tw-num ${className}`} data-name={item.name}>
      {onRoll
        ? <button className="tw-num-head" aria-label={`Rolar teste de ${item.name}`} title="Rolar teste" onClick={onRoll}>{head}</button>
        : <div className="tw-num-head">{head}</div>}
      <NumField className="tw-box" value={item.value} min={NUM.min} max={NUM.max} label={item.name} onCommit={onCommit} />
    </div>
  )
}

interface BarProps { name: string; kind: string; cur: number; max: number; top: number; curMax?: number; color?: string; onCur: (v: number) => void; onMax: (v: number) => void }

export function Bar({ name, kind, cur, max, top, curMax = top, color, onCur, onMax }: BarProps) {
  return (
    <div className={`tw-bar ${kind}`}>
      <i style={{ width: `${Math.max(0, Math.min(100, (cur / Math.max(1, max)) * 100))}%`, background: color }} />
      <NumField value={cur} min={0} max={curMax} label={`${name} atual`} onCommit={onCur} />/
      <NumField value={max} min={1} max={top} label={`${name} máximo`} onCommit={onMax} />
    </div>
  )
}

// barra da ficha: a Proteção é fixa; as que a pessoa criou têm nome, cor e tirar
export function SheetBarRow({ bar, op }: { bar: SheetBar; op: PageProps['op'] }) {
  const set = (patch: Partial<Omit<SheetBar, 'id'>>) => op({ op: 'patch', list: 'bars', id: bar.id, patch })
  const fixed = bar.name === 'Proteção'
  return (
    <div className="tw-bar-row" data-name={bar.name}>
      {fixed ? <h3>{bar.name}</h3> : <div className="tw-bar-edit">
        <TextField className="plain" value={bar.name} max={LEN.name} label="Nome da barra" onCommit={v => set({ name: v })} />
        <button className="sheet-color" style={{ background: bar.color }} aria-label="Trocar cor da barra" title="Trocar cor" onClick={() => set({ color: BAR_COLORS[(BAR_COLORS.indexOf(bar.color) + 1) % BAR_COLORS.length] })} />
        <RemoveButton label={bar.name} onRemove={() => op({ op: 'remove', list: 'bars', id: bar.id })} />
      </div>}
      <Bar name={bar.name} kind="extra" cur={bar.cur} max={bar.max} top={NUM.max} curMax={bar.max} color={fixed ? undefined : bar.color} onCur={v => set({ cur: v })} onMax={v => set({ max: v })} />
    </div>
  )
}

// nível em 5 estrelas: clicar numa põe o nível nela; na última acesa, tira uma. Sem onChange, só mostra
export function Stars({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <div className="tw-stars" role="group" aria-label={`Nível ${value} de 5`}>
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} className={n <= value ? 'on' : ''} aria-label={`Nível ${n}`} aria-pressed={n <= value} disabled={!onChange} onClick={() => onChange?.(n === value ? n - 1 : n)}>
          <svg viewBox="50 50 412 412" aria-hidden="true">
            <path d="M110 110h292v292H110zM256 49.500 462.500 256 256 462.500 49.500 256z" fill="none" stroke="currentColor" strokeWidth="16" opacity=".75" />
            <circle cx="256" cy="256" r="122" fill="currentColor" />
          </svg>
        </button>
      ))}
    </div>
  )
}
