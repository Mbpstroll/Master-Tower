// O que a tela sabe da música tocando neste navegador (B-04): o useMusic (screens/table) monta,
// o painel (ui/MusicPanel) e o topo mostram.
import type { MusicTarget } from './sync'

export type MusicStatus = 'none' | 'loading' | 'playing' | 'paused' | 'ended' | 'blocked' | 'error'

export interface MusicView {
  slotRef: (el: HTMLDivElement | null) => void // onde o vídeo pequeno do YouTube aparece
  status: MusicStatus
  failed: string | null // aviso pra pessoa (YouTube na página do Claude, arquivo na conexão direta, erro do player)
  blocked: boolean // o navegador barrou o som: falta um clique
  unlock: () => void
  time: number // segundo da faixa neste player
  dur: number | null
  target: MusicTarget | null // onde a faixa deveria estar pela hora do mestre
  title: string | null // título que o player achou (YouTube)
  vol: number // 0 a 100, só desta pessoa
  setVol: (v: number) => void
  muted: boolean
  setMuted: (v: boolean) => void
}
