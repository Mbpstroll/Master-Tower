// Testes da conexão direta (B-03: WebRTC) e da conferência do estado completo (B-40).
// A conexão usa um servidor de sinalização local (pacote peer) em vez do servidor público do PeerJS,
// e mestre e jogador ficam em contextos separados do navegador, como dois computadores diferentes.
import { test, type Browser, type Page } from '@playwright/test'
import path from 'node:path'
import { createServer, type Server } from 'node:http'
import express from 'express'
import { ExpressPeerServer } from 'peer'
import { check, dragToken, hpText, OUT, readResult, results, samePoint, tagPos } from './helpers'
import { defaultState } from '../src/table/state'
import { parseState } from '../src/table/validate'
import { applyAction } from '../src/table/actions'

const SIGNAL_PORT = 9000
const URL_DIRECT = `./?signal=127.0.0.1:${SIGNAL_PORT}`
let signal: Server | null = null

test.beforeAll(async () => {
  // servidor de sinalização local (só IPv4: a máquina dos testes não tem IPv6)
  const app = express()
  const server = createServer(app)
  app.use('/', ExpressPeerServer(server, { path: '/' }))
  await new Promise<void>(resolve => server.listen(SIGNAL_PORT, '127.0.0.1', () => resolve()))
  signal = server
})
test.afterAll(() => {
  signal?.close()
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

test('estado completo conferido (B-40, sem navegador)', () => {
  const base = defaultState('dnd5e')
  check('mesa inicial passa', parseState(JSON.parse(JSON.stringify(base))) !== null)
  const withSheet = applyAction(base, { type: 'sheet', tokenId: 't1', op: { op: 'add', list: 'weapons', id: 'w1' } })
  check('mesa com ficha passa', parseState(JSON.parse(JSON.stringify(withSheet)))?.sheets.t1?.weapons.length === 1)
  const bad = (f: (s: Record<string, unknown>) => void) => { const s = JSON.parse(JSON.stringify(base)) as Record<string, unknown>; f(s); return parseState(s) }
  check('tokens que não são lista: ignorado', bad(s => { s.tokens = 'x' }) === null)
  check('vida em texto: ignorado', bad(s => { (s.tokens as Record<string, unknown>[])[0].hp = '10' }) === null)
  check('mapa de tipo desconhecido: ignorado', bad(s => { s.map = { kind: 'video', scale: 1 } }) === null)
  check('retrato com id estranho: ignorado', bad(s => { (s.tokens as Record<string, unknown>[])[0].img = '../../etc' }) === null)
  check('sistema desconhecido: ignorado', bad(s => { s.system = 'gurps' }) === null)
  check('ficha mal formada: ignorado', bad(s => { s.sheets = { t1: { title: 5 } } }) === null)
  const extra = bad(s => { s.hack = '<script>'; (s.tokens as Record<string, unknown>[])[0].evil = 1 })
  check('campo a mais é descartado', !!extra && !('hack' in extra) && !('evil' in extra.tokens[0]))
})

// abre uma página de "outro computador" (contexto próprio) já com a conexão direta escolhida
async function openDirect(browser: Browser, hash = '') {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(URL_DIRECT + hash)
  await page.locator('.conn-opt', { hasText: 'Direta' }).click()
  return { ctx, page, errors }
}

async function joinAs(page: Page, nick: string) {
  await page.fill('.field input', nick)
  await page.click("button:has-text('Entrar')")
}

test('conexão direta (WebRTC) entre mestre e jogador', async ({ browser }) => {
  const H = await openDirect(browser)
  const host = H.page
  await host.fill('.field input', 'Mestre')
  await host.click('text=Criar mesa nova')
  await host.waitForSelector('.code-pill b', { timeout: 15000 })
  const code = await host.locator('.code-pill b').innerText()
  check('mestre abre a mesa na conexão direta', code.length === 6)

  const P = await openDirect(browser, '#' + code)
  const player = P.page
  await joinAs(player, 'Ana')
  await player.waitForSelector('.tag', { timeout: 20000 })
  await player.waitForTimeout(1000)
  check('jogador em outro "computador" recebe a mesa (6 tokens)', (await player.locator('.tag').count()) === 6)
  const names = await host.locator('.people li').allInnerTexts()
  check('mestre vê o jogador na lista de pessoas', names.length === 2 && names.some(n => n.includes('Ana')), names.join(' | '))
  const pnames = await player.locator('.people li').allInnerTexts()
  check('jogador vê o mestre na lista de pessoas', pnames.length === 2 && pnames.some(n => n.includes('Mestre')), pnames.join(' | '))

  const before = await tagPos(host, 'Aria')
  await dragToken(player, 'Aria', { release: false })
  await player.waitForTimeout(400)
  check('mestre vê o arrasto ao vivo', !samePoint(await tagPos(host, 'Aria'), before))
  await player.mouse.up()
  await player.waitForTimeout(1500)
  const a = await tagPos(host, 'Aria'), b = await tagPos(player, 'Aria')
  check('posição final igual nas duas telas', samePoint(a, b), `mestre ${a} jogador ${b}`)

  const [x, y] = await tagPos(player, 'Kira')
  await player.mouse.click(x + 52, y + 100)
  await player.waitForTimeout(400)
  await player.locator('.panel.right [aria-label="Vida atual"]').fill('20')
  await player.waitForTimeout(1500)
  check('vida editada pelo jogador chega no mestre', (await hpText(host, 'Kira')) === '20/26')

  const chat = player.locator('.panel.chat')
  await chat.locator('[aria-label="Adicionar d20"]').click()
  await chat.locator("button:has-text('Rolar')").click()
  await host.waitForSelector('.panel.chat li.entry')
  await player.waitForSelector('.panel.chat li.entry')
  const rh = await readResult(host), rp = await readResult(player)
  check('rolagem do jogador: mestre sorteia e os dois veem igual', rh.total === rp.total && rh.who === 'Ana' && rh.values[0]?.[0] === 20)

  await host.click('text=+ Token')
  await host.locator('.new-token').getByRole('button', { name: 'Adicionar' }).click()
  await player.waitForTimeout(1500)
  check('token novo do mestre aparece pro jogador', (await player.locator('.tag').count()) === 7)
  const vh = await host.locator('.ver').innerText(), vp = await player.locator('.ver').innerText()
  check('mesma versão nas duas telas', vh === vp, `mestre ${vh} jogador ${vp}`)
  await host.screenshot({ path: path.join(OUT, 'direta_mestre.png') })
  await player.screenshot({ path: path.join(OUT, 'direta_jogador.png') })

  // segundo jogador, em outro "computador", vê o que o primeiro já fez
  const P2 = await openDirect(browser, '#' + code)
  await joinAs(P2.page, 'Bia')
  await P2.page.waitForSelector('.tag', { timeout: 20000 })
  await P2.page.waitForTimeout(1500)
  check('segundo jogador entra e vê a mesa atual', (await P2.page.locator('.tag').count()) === 7 && (await hpText(P2.page, 'Kira')) === '20/26')
  check('lista de pessoas com 3 no primeiro jogador', (await player.locator('.people li').count()) === 3)

  // mestre abrindo a mesma mesa em outro lugar: aviso em vez de dois mestres (B-11 no modo direto)
  const H2 = await openDirect(browser)
  await H2.page.fill('.field input', 'Mestre 2')
  await H2.page.locator('input.code').nth(1).fill(code)
  await H2.page.click('text=Retomar mesa')
  await H2.page.waitForSelector('.lobby .warn', { timeout: 15000 })
  check('mestre repetido recebe aviso', (await H2.page.locator('.lobby .warn').innerText()).includes('já está aberta'))

  // código que não existe
  const P3 = await openDirect(browser, '#zzzzzz')
  await joinAs(P3.page, 'Caio')
  await P3.page.waitForSelector('.lobby .warn', { timeout: 20000 })
  check('código errado avisa que não achou a mesa', (await P3.page.locator('.lobby .warn').innerText()).includes('Não achei a mesa'))
  await P3.page.screenshot({ path: path.join(OUT, 'direta_codigo_errado.png') })

  // mestre fecha a página: o jogador fica sabendo
  // (fechar o contexto é como a página sumir de repente, sem dar tchau: o caso mais difícil)
  await H.ctx.close()
  const lost = await player.locator('.pill', { hasText: 'Sem conexão com o mestre' }).first().waitFor({ timeout: 20000 }).then(() => true, () => false)
  check('jogador vê que perdeu o mestre (em até 20 s)', lost, await player.locator('.pill').first().innerText())
  check('lista de pessoas esvazia quando o mestre some', (await player.locator('.people li').count()) === 1)
  await player.screenshot({ path: path.join(OUT, 'direta_sem_mestre.png') })

  const errors = [...H.errors, ...P.errors, ...P2.errors, ...H2.errors, ...P3.errors]
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  for (const c of [P.ctx, P2.ctx, H2.ctx, P3.ctx]) await c.close()
})

test('tela de entrada fora do Claude: escolha da conexão', async ({ page }) => {
  await page.goto('./')
  await page.waitForSelector('.lobby .card h1')
  check('duas opções de conexão', (await page.locator('.conn-opt').count()) === 2)
  check('no próprio computador começa em "Só entre abas"', (await page.locator('.conn-opt.on').innerText()).startsWith('Só entre abas'))
  check('os 3 sistemas continuam lá', (await page.locator('.system-opt').count()) === 3)
  await page.locator('.conn-opt', { hasText: 'Direta' }).click()
  await page.reload()
  await page.waitForSelector('.lobby .card h1')
  check('escolha lembrada depois de recarregar', (await page.locator('.conn-opt.on').innerText()).startsWith('Direta'))
  await page.screenshot({ path: path.join(OUT, 'entrada_conexao.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  const w = await page.evaluate(() => document.documentElement.scrollWidth)
  check('celular: nada passa da largura da tela', w <= 390, `${w}px`)
  await page.screenshot({ path: path.join(OUT, 'entrada_conexao_celular.png'), fullPage: true })
})
