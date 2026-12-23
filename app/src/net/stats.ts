// Números da rede pros testes (quanto o mestre mandou de cada tipo), a última mesa, o acerto de relógio
// e ganchos pra simular perda ou mandar qualquer mensagem. Fica em globalThis.__mesaNet.
import type { SessionState, TableState } from '../table/types'

export type NetStats = {
  stBytes: number; stCount: number; actBytes: number; actCount: number; syncs: number; presenceSent: number; dropNextAct: boolean
  state?: TableState; session?: SessionState; emit?: (topic: string, data: unknown) => void; retryFor?: number; getFile?: (id: string) => Promise<number>; clock?: number
}
export const netStats = (): NetStats => {
  const w = globalThis as unknown as { __mesaNet?: NetStats }
  return (w.__mesaNet ||= { stBytes: 0, stCount: 0, actBytes: 0, actCount: 0, syncs: 0, presenceSent: 0, dropNextAct: false })
}
