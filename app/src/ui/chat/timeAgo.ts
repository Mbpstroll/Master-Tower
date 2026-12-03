// "agora", "há 3 min", "há 2 h", "há 3 dias"
export function timeAgo(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000))
  if (s < 30) return 'agora'
  const m = Math.round(s / 60)
  if (m < 60) return m <= 1 ? 'há 1 min' : `há ${m} min`
  const h = Math.round(m / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'há 1 dia' : `há ${d} dias`
}
