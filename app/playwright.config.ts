// Testes da mesa no navegador (Playwright). Rodar com `npm test` dentro de app/:
// confere os tipos, gera o build e abre mestre e jogador em abas do mesmo navegador (modo local).
import { defineConfig } from '@playwright/test'

const PORT = 4173

export default defineConfig({
  testDir: './tests',
  outputDir: './tests/output/playwright',
  fullyParallel: false,
  // 2 cenários ao mesmo tempo (a máquina dos testes tem 2 núcleos). Cada cenário tem o próprio contexto
  // do navegador, então canal entre abas e localStorage não se misturam. Conferido estável em 05/12/2026.
  workers: 2,
  timeout: 300_000, // o cenário dos dados faz mais de 60 rolagens com a cena 3D renderizando por software
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      // WebGL por software, pra cena 3D rodar sem placa de vídeo
      // e WebRTC com o endereço local de verdade (sem mDNS), pra conexão direta funcionar entre contextos
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'],
    },
  },
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
  },
})
