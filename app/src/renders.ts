// Conta quantas vezes cada parte da tela se redesenha (pros testes de desempenho). Fica em globalThis.__mesaRenders.
export function rendered(name: string) {
  const g = globalThis as unknown as { __mesaRenders?: Record<string, number> }
  const r = (g.__mesaRenders ||= {})
  r[name] = (r[name] || 0) + 1
}
