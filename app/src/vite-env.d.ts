/// <reference types="vite/client" />

// Objeto que a página publicada no Claude injeta (versão de teste). Fora do Claude não existe.
interface Window {
  claude?: { use(name: string): Promise<unknown> }
}
