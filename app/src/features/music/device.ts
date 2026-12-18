// "Aparelho" que toca a música neste navegador (B-04): o player do YouTube ou um arquivo de áudio.
// Os dois têm a mesma forma, e o useMusic (screens/) só conversa com ela.
export interface MusicDevice {
  ready(): boolean // já dá pra tocar e pular (sabe a duração)
  failed(): string | null // mensagem pra pessoa, se não deu pra carregar
  play(): Promise<void> // rejeita com Error('blocked') se o navegador barrou o som (falta um clique na página)
  pause(): void
  seek(s: number): void
  time(): number
  duration(): number | null
  playing(): boolean
  setVolume(v: number): void // 0 a 1 (o mudo já vem como 0)
  title(): string | null // título que o player achou (YouTube)
  onChange(fn: () => void): void // carregou, mudou de estado, acabou, deu erro, achou o título
  destroy(): void
}

export const BLOCKED = 'blocked'
