// Faixa única de avisos, em cima e no meio (B-07, 1B). O que ela mostra é decidido no notice.ts
import { memo } from 'react'
import { useFileProgress } from '../assets/src'
import { noticeFor, type NoticeInput } from './notice'

interface Props extends Omit<NoticeInput, 'got'> {
  mapFile: string | null // arquivo do mapa: mostra quanto já chegou do computador do mestre (B-47)
  onReconnect: () => void
  onCloseErr: () => void
}

function Notice({ mapFile, onReconnect, onCloseErr, ...rest }: Props) {
  const n = noticeFor({ ...rest, got: useFileProgress(mapFile) })
  return (
    // o role fica no lugar fixo: leitor de tela só anuncia o que muda dentro de algo que já estava na página
    <div className="notices" role="status">
      {n && (
        <div className={`notice ${n.info ? 'info' : ''} ${n.late ? 'late' : ''}`}>
          {n.spin && <span className="spin" aria-hidden />}
          <span className="notice-text">{n.text}</span>
          {n.action === 'reconnect' && <button className="btn primary reconnect" onClick={onReconnect}>Reconectar</button>}
          {n.action === 'close' && <button className="x" onClick={onCloseErr} aria-label="Fechar o aviso">×</button>}
          {n.part !== undefined && <span className="notice-bar" style={{ width: `${n.part}%` }} />}
        </div>
      )}
    </div>
  )
}

export default memo(Notice)
