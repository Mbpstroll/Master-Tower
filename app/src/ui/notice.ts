// Qual aviso a faixa mostra agora: um por vez, na ordem conexão, arquivo, mensagem rápida e erro ao salvar (B-07, 1B)
export interface Tip { text: string; info: boolean }

// `info` = só informação (faixa escura); sem ele é problema (faixa lavanda)
export type Say = (text: string, info?: boolean) => void

export interface NoticeInput {
  connected: boolean
  gaveUp: boolean // jogador na conexão direta que desistiu de voltar sozinho
  direct: boolean
  isHost: boolean
  hostHere: boolean
  busy: string | null // arquivo indo
  got: number | null // mapa chegando, em %
  tip: Tip | null
  saveErr: string | null
}

export interface NoticeView {
  text: string
  info?: boolean
  spin?: boolean
  part?: number
  late?: boolean // espera um instante pra aparecer: queda de um segundo não pisca na tela
  action?: 'reconnect' | 'close'
}

export function noticeFor(n: NoticeInput): NoticeView | null {
  if (!n.connected) {
    if (n.isHost || !n.direct) return { text: 'Reconectando…', spin: true, late: true }
    return n.gaveUp ? { text: 'Sem conexão com o mestre.', action: 'reconnect' }
      : { text: 'Sem conexão com o mestre. Tentando voltar…', spin: true, late: true }
  }
  if (!n.isHost && !n.hostHere) return { text: 'O mestre não está na mesa. Dá pra olhar, mas os movimentos só valem com ele aqui.', late: true }
  if (n.busy) return { text: n.busy, info: true, spin: true }
  if (n.got !== null) return { text: `Recebendo mapa… ${n.got}%`, info: true, part: n.got }
  if (n.tip) return n.tip
  if (n.saveErr) return { text: n.saveErr, action: 'close' }
  return null
}
