import type { Role } from '../table/types'

// Preferências deste navegador. Pode não existir: nunca guardar nada importante aqui.
// Todas as chaves ficam nesta lista. Não trocar os nomes: é o que já está salvo no navegador de cada um.
export const PREFS = [
  'mesa-nick', 'mesa-last-host', 'mesa-last-system', 'mesa-direct', // entrada
  'mesa-left-open', 'mesa-dice3d', // painéis
  'mesa-wall-view', 'mesa-wall-color', 'mesa-wall-h', 'mesa-floor-color', 'mesa-floor-h', // construir
  'mesa-area-shape', 'mesa-cone-angle', // área de efeito
  'mesa-music-vol', 'mesa-music-mute', // música
  'mesa-sfx-vol', // efeitos sonoros: volume de cada grupo, em JSON
  'mesa-sheet-rect', 'mesa-sheet-rect-dnd', 'mesa-sheet-rect-tower', 'mesa-sheet-theme', 'mesa-inv-view', // ficha
  'mesa-library', // biblioteca do mestre (B-62/B-33): personagens e inimigos salvos, em JSON (library/store.ts)
] as const
export type PrefKey = (typeof PREFS)[number]

// Papel com que esta aba entrou por último: recarregar ou sair volta pra mesma tela de entrada.
// É por aba, porque mestre e jogador podem estar no mesmo navegador (o link da mesa abre como jogador)
export const tabRole = {
  get: (): Role | null => { try { const r = sessionStorage.getItem('mesa-role'); return r === 'mestre' || r === 'jogador' ? r : null } catch { return null } },
  set: (r: Role): void => { try { sessionStorage.setItem('mesa-role', r) } catch { /* sem storage */ } },
}

export const store = {
  get: (k: PrefKey): string | null => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: PrefKey, v: string): void => { try { localStorage.setItem(k, v) } catch { /* sem storage: vale só nesta aba */ } },
}
