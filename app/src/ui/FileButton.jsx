import { useRef } from 'react'

// Botão que abre o seletor de arquivo
export default function FileButton({ accept, onFile, children, className = 'btn', disabled }) {
  const ref = useRef()
  return (
    <>
      <button className={className} disabled={disabled} onClick={() => ref.current.click()}>{children}</button>
      <input ref={ref} type="file" accept={accept} hidden
        onChange={e => { const f = e.target.files[0]; if (f) onFile(f); e.target.value = '' }} />
    </>
  )
}
