// Desempenho (B-50 parte 2): quanto a tela de cada um se redesenha quando alguém arrasta um token.
// Conta os redesenhos de cada parte (globalThis.__mesaRenders), as presenças enviadas (__mesaNet.presenceSent)
// e o tempo de JavaScript da aba (Performance.getMetrics do Chromium).
import { test, type Page } from '@playwright/test'
import { check, openPair, tagPos, until, drawer } from './helpers'

type Counts = Record<string, number>
const zero = (p: Page) => p.evaluate(() => {
  const g = globalThis as unknown as { __mesaRenders?: Counts; __mesaNet?: { presenceSent: number } }
  g.__mesaRenders = {}
  if (g.__mesaNet) g.__mesaNet.presenceSent = 0
})
const read = (p: Page) => p.evaluate(() => {
  const g = globalThis as unknown as { __mesaRenders?: Counts; __mesaNet?: { presenceSent: number } }
  return { renders: { ...g.__mesaRenders }, sent: g.__mesaNet?.presenceSent ?? 0 }
})
async function jsMs(p: Page) {
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Performance.enable')
  return async () => {
    const m = (await cdp.send('Performance.getMetrics')).metrics
    return Math.round((m.find(x => x.name === 'ScriptDuration')?.value ?? 0) * 1000)
  }
}

// arrasto com o mouse num ritmo de mouse de verdade (um evento a cada ~8 ms, uns 120 por segundo)
async function slowDrag(p: Page, name: string, moves: number) {
  const start = Date.now()
  const [x0, y0] = await tagPos(p, name)
  const x = x0 + 52, y = y0 + 100
  await p.mouse.move(x, y)
  await p.mouse.down()
  for (let i = 1; i <= moves; i++) {
    await p.mouse.move(x + Math.sin(i / 10) * 120, y - Math.min(i, 40) * 3)
    await p.waitForTimeout(8) // fixa de propósito: é o ritmo do mouse
  }
  await p.mouse.up()
  return Date.now() - start
}

const PANELS = ['ChatPanel', 'MusicPanel', 'TurnQueue', 'PeopleList', 'ViewPanel', 'TopBar', 'BoardTabs', 'MapPanel']

test('desempenho: arrasto não redesenha os painéis', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const hostJs = await jsMs(host)
  await until(async () => (await host.locator('.tag').count()) > 0)
  await drawer(host, 'mapa'); await drawer(player, 'opcoes') // gaveta aberta também não pode redesenhar
  for (const p of [host, player]) await zero(p)
  const t0 = await hostJs()
  const dragP = await slowDrag(player, 'Aria', 30)
  await host.waitForTimeout(500) // fixa de propósito: deixa chegar o que falta antes de contar
  const t1 = await hostJs()
  const onHost = await read(host), onPlayer = await read(player)
  console.log('jogador arrasta | mestre:', JSON.stringify(onHost), `js ${t1 - t0} ms`, `arrasto ${dragP} ms`, '| jogador:', JSON.stringify(onPlayer))

  for (const p of [host, player]) await zero(p)
  const dragH = await slowDrag(host, 'Bram', 30)
  await player.waitForTimeout(500) // fixa de propósito
  const hostOwn = await read(host), playerSees = await read(player)
  console.log('mestre arrasta | mestre:', JSON.stringify(hostOwn), `arrasto ${dragH} ms`, '| jogador:', JSON.stringify(playerSees))

  // antes do B-50 cada painel redesenhava uma vez por movimento (61 em 60). Agora só quando a mesa muda de verdade
  // (soltar o token vira ação: a seção Combate recebe a mesa nova), então poucos por arrasto
  const worst = (c: Counts) => Math.max(0, ...PANELS.map(k => c[k] || 0))
  check('mestre: painéis não se redesenham a cada movimento do jogador', worst(onHost.renders) <= 5, JSON.stringify(onHost.renders))
  check('jogador: painéis não se redesenham a cada movimento do próprio arrasto', worst(onPlayer.renders) <= 5, JSON.stringify(onPlayer.renders))
  check('jogador: painéis não se redesenham com o arrasto do mestre', worst(playerSees.renders) <= 5, JSON.stringify(playerSees.renders))
  check('a cena acompanha o arrasto (redesenha a cada movimento que chega)', (onHost.renders.Scene || 0) >= 15 && (playerSees.renders.Scene || 0) >= 15)

  // freio do envio: 200 movimentos de desenho de uma vez (mais rápido que qualquer mouse) viram poucas mensagens,
  // e o traço continua chegando ao vivo e depois salvo do outro lado
  await player.keyboard.press('d')
  await zero(player)
  const sentFast = await player.evaluate(() => {
    const st = document.querySelector('.stage')!, r = st.getBoundingClientRect()
    const ev = (type: string, i: number) => st.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', button: 0, buttons: 1, pointerId: 1, clientX: r.left + 500 + i, clientY: r.top + 400 - i / 2 }))
    ev('pointerdown', 0)
    for (let i = 1; i <= 200; i++) ev('pointermove', i)
    return (globalThis as unknown as { __mesaNet: { presenceSent: number } }).__mesaNet.presenceSent
  })
  check('desenho: 200 movimentos seguidos viram no máximo 2 envios', sentFast <= 2, `${sentFast}`)
  check('mestre vê o traço do jogador ao vivo', await until(async () => (await host.locator('.stage').getAttribute('data-live')) === '1'))
  await player.evaluate(() => document.querySelector('.stage')!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse', button: 0, pointerId: 1 })))
  check('traço fica salvo e o ao vivo some quando o jogador solta', await until(async () => (await host.locator('.stage').getAttribute('data-strokes')) === '1' && (await host.locator('.stage').getAttribute('data-live')) === '0'))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
