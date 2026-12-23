// Barra de ferramentas da mesa (B-24, B-25): uma ferramenta ativa por vez, com atalho de teclado.
// A ferramenta escolhida é de cada pessoa: fica só neste navegador e não vai pela rede.
// Ferramentas do mesmo grupo (B-65) dividem um botão, que mostra a última usada; as outras abrem com o mouse em cima.
import { memo, useRef, useState } from 'react'
import { TOOLS, type Tool, type ToolDef } from './tools'

interface Props {
  tool: Tool
  setTool: (t: Tool) => void
  isHost: boolean
}

const nameOf = (t: ToolDef) => `${t.label} (${t.key.toUpperCase()})`

function ToolGroup({ items, tool, setTool }: { items: ToolDef[]; tool: Tool; setTool: (t: Tool) => void }) {
  const [last, setLast] = useState(items[0].id)
  const [open, setOpen] = useState<false | 'mouse' | 'keys'>(false)
  const btn = useRef<HTMLButtonElement>(null)
  // vale também pro atalho: apertar E faz o botão do lápis virar a Borracha
  if (tool !== last && items.some(t => t.id === tool)) setLast(tool)
  const shown = items.find(t => t.id === last)!
  const on = tool === shown.id
  return (
    <div className="tool-group"
      onPointerEnter={e => { if (e.pointerType === 'mouse') setOpen('mouse') }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') setOpen(false) }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(':hover')) setOpen(false) }}
      onKeyDown={e => {
        if (e.key === 'ArrowRight' && !open) setOpen('keys')
        else if (e.key === 'Escape' && open) { e.stopPropagation(); btn.current?.focus(); setOpen(false) }
      }}>
      <button ref={btn} type="button" className={`tool-btn ${on ? 'on' : ''}`} data-tool={shown.id}
        aria-pressed={on} aria-label={nameOf(shown)} aria-haspopup="true" aria-expanded={!!open}
        onClick={() => { if (on) setOpen('mouse'); else setTool(shown.id) }}>{/* tocar de novo abre: na tela de toque não tem hover */}
        {shown.icon}
        <kbd>{shown.key.toUpperCase()}</kbd>
      </button>
      {open && (
        <div className="tool-menu"><div>
          {items.map((t, i) => (
            <button key={t.id} type="button" className={`tool-item ${tool === t.id ? 'on' : ''}`} data-tool={t.id}
              aria-pressed={tool === t.id} aria-label={nameOf(t)} autoFocus={open === 'keys' && i === 0}
              onClick={() => { if (open === 'keys') btn.current?.focus(); setTool(t.id); setOpen(false) }}>
              {t.icon}{t.label}<kbd>{t.key.toUpperCase()}</kbd>
            </button>
          ))}
        </div></div>
      )}
    </div>
  )
}

function Toolbar({ tool, setTool, isHost }: Props) {
  const tools = TOOLS.filter(t => !t.hostOnly || isHost)
  return (
    <nav className="toolbar" aria-label="Ferramentas da mesa">
      {tools.map(t => {
        if (t.group) {
          const items = tools.filter(o => o.group === t.group)
          return items[0] === t ? <ToolGroup key={t.group} items={items} tool={tool} setTool={setTool} /> : null
        }
        return (
          <button key={t.id} type="button" className={`tool-btn ${tool === t.id ? 'on' : ''}`} data-tool={t.id}
            aria-pressed={tool === t.id} aria-label={nameOf(t)} title={nameOf(t)}
            onClick={() => setTool(t.id)}>
            {t.icon}
            <kbd>{t.key.toUpperCase()}</kbd>
          </button>
        )
      })}
    </nav>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(Toolbar)
