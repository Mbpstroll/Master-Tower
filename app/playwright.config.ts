// Testes da mesa no navegador (Playwright). Rodar com `npm test` dentro de app/:
// confere os tipos, gera o build e abre mestre e jogador em abas do mesmo navegador (modo local).
import { defineConfig } from '@playwright/test'

const PORT = 4173

export default defineConfig({
  testDir: './tests',
  outputDir: './tests/output/playwright',
  fullyParallel: false,
  workers: 1, // os cenários dividem o mesmo navegador e o mesmo canal entre abas
  timeout: 300_000, // o cenário dos dados faz mais de 60 rolagens com a cena 3D renderizando por software
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      // WebGL por software, pra cena 3D rodar sem placa de vídeo
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
  },
})
