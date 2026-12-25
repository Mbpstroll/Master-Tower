// Aba "Ficha" do Tower Uno: retrato, barras, defesas, atributos, danos e uso rápido de magias, como na ficha do Vittorio.
import TextField from '../fields/TextField'
import FileButton from '../../FileButton'
import QuickMagics from './QuickMagics'
import { Bar, Num, SheetBarRow } from './parts'
import { useFileUrl } from '../../../assets/src'
import { LEN, MAX_ITEMS } from '../../../sheet/limits'
import type { PageProps } from '../types'

const DEFENSES = ['Armadura', 'Robustez', 'Espírito', 'Esquiva', 'Iniciativa', 'Alas']
const DAMAGES = ['Dano físico', 'Dano mágico', 'Dano crítico', 'Dano adicional']
const MAX = 9999 // vida e mana: o mesmo limite do Stat

export default function MainPage({ token, sheet, sys, op, add, patchToken, refs, roll, onPortrait, busy }: PageProps) {
  const img = useFileUrl(token.img).url
  // ficha feita no tempo do Livre pode ter número a mais ou sem par: só entram os do modelo
  const nums = (names: string[], className: string) => sheet.nums.filter(n => names.includes(n.name)).map(n =>
    <Num key={n.id} item={n} className={className} onCommit={v => op({ op: 'patch', list: 'nums', id: n.id, patch: { value: v } })} />)
  const barsFull = sheet.bars.length >= MAX_ITEMS.bars
  return (
    <div className="tw-main">
      <div className="tw-left">
        <section className="tw-panel tw-who" aria-label="Personagem">
          <TextField className="plain tw-name" value={token.name} max={40} label="Nome do personagem" onCommit={v => patchToken({ name: v })} />
          <TextField className="plain tw-title" value={sheet.title} max={LEN.title} label="Título ou descrição curta" placeholder="Título" onCommit={v => op({ op: 'text', field: 'title', value: v })} />
          <div className="tw-face" style={img ? undefined : { background: token.color }}>
            {img ? <img src={img} alt={`Retrato de ${token.name}`} /> : <span>{token.name.slice(0, 1)}</span>}
            {onPortrait && <FileButton className="tw-face-btn" accept="image/*" disabled={busy} onFile={onPortrait}>{token.img ? 'Trocar retrato' : 'Colocar retrato'}</FileButton>}
          </div>
        </section>
        <section className="tw-damages" aria-label="Danos">{nums(DAMAGES, 'damage')}</section>
      </div>

      <div className="tw-mid">
        <section className="tw-panel tw-bars" aria-label="Barras">
          {sheet.bars.map(b => <SheetBarRow key={b.id} bar={b} op={op} />)}
          <div className="tw-bar-row" data-name="Vitalidade"><h3>Vitalidade</h3><Bar name="Vida" kind="hp" cur={token.hp} max={token.hpMax} top={MAX} onCur={v => patchToken({ hp: v })} onMax={v => patchToken({ hpMax: v, hp: Math.min(token.hp, v) })} /></div>
          <div className="tw-bar-row" data-name="Mana"><h3>Mana</h3><Bar name="Mana" kind="mp" cur={token.mp} max={token.mpMax} top={MAX} onCur={v => patchToken({ mp: v })} onMax={v => patchToken({ mpMax: v, mp: Math.min(token.mp, v) })} /></div>
          <button className="tw-add-bar" disabled={barsFull} title={barsFull ? `O limite é ${MAX_ITEMS.bars} barras` : undefined} onClick={() => add('bars')}>+ Barra</button>
        </section>
        <section className="tw-defenses" aria-label="Defesas e movimento">{nums(DEFENSES, 'defense')}</section>
        <QuickMagics sheet={sheet} op={op} refs={refs} roll={roll} />
      </div>

      <div className="tw-sep" />
      <section className="tw-attrs" aria-label="Atributos">
        {sheet.attrs.filter(a => sys.attrs.some(m => m.name === a.name)).map(a =>
          <Num key={a.id} item={a} className="attr" onRoll={() => roll(sys.check(a.value), a.name)} onCommit={v => op({ op: 'patch', list: 'attrs', id: a.id, patch: { value: v } })} />)}
      </section>
      <p className="tw-credit">Ícones de Lorc, Delapouite e outros, <a href="https://game-icons.net" target="_blank" rel="noreferrer">game-icons.net</a>, CC BY 3.0</p>
    </div>
  )
}
