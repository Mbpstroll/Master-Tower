import { useRef, type ReactNode } from 'react'

interface Props {
  accept: string
  onFile: (f: File) => void
  children: ReactNode
  className?: string
  disabled?: boolean
}

// Botão que abre o seletor de arquivo
export default function FileButton({ accept, onFile, children, className = 'btn', disabled }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button className={className} disabled={disabled} onClick={() => ref.current?.click()}>{children}</button>
      <input ref={ref} type="file" accept={accept} hidden
        onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
    </>
  )
}
