// Preferências deste navegador (nome, última mesa). Pode não existir: nunca guardar nada importante aqui.
export const store = {
  get: (k: string): string | null => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string): void => { try { localStorage.setItem(k, v) } catch { /* sem storage */ } },
}
