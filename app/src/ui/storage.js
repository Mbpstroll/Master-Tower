// Preferências deste navegador (nome, última mesa). Pode não existir: nunca guardar nada importante aqui.
export const store = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* sem storage */ } },
}
