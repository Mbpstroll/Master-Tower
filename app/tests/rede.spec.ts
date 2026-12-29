// Testes da conexão direta (B-03: WebRTC) e da conferência do estado completo (B-40).
// A conexão usa um servidor de sinalização local (pacote peer) em vez do servidor público do PeerJS,
// e mestre e jogador ficam em contextos separados do navegador, como dois computadores diferentes.
import { test, type Browser, type Page } from '@playwright/test'
import type { TableState } from '../src/table/types'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import express from 'express'
import { ExpressPeerServer } from 'peer'
import { check, dragToken, FIXTURES, hpText, openPair, openToken, openSheet, OUT, readResult, results, samePoint, savedTokens, steady, tagPos, until, textOf, projector, addBoard, boardMenu, openSound, toggleBoard } from './helpers'
import { defaultState } from '../src/table/state'
import { parseState } from '../src/table/validate'
import { applyAction } from '../src/table/actions'
import { fileHash } from '../src/assets/fileStore'
import { fileLink, FileRefused, LinkClosed } from '../src/net/fileLink'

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
// musicFake: player falso do YouTube (B-04); skew: relógio deste "computador" adiantado em ms
async function openDirect(browser: Browser, hash = '', { musicFake, skew = 0 }: { musicFake?: object; skew?: number } = {}) {
  const ctx = await browser.newContext()
  if (musicFake) await ctx.addInitScript(f => { (globalThis as unknown as { __mesaMusicFake: object }).__mesaMusicFake = f }, musicFake)
  if (skew) await ctx.addInitScript(off => { const real = Date.now.bind(Date); Date.now = () => real() + off }, skew)
  // dados 3D (B-17) desligados: as rolagens daqui aparecem no chat na hora
  await ctx.addInitScript(() => { if (localStorage.getItem('mesa-dice3d') === null) localStorage.setItem('mesa-dice3d', '0') })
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
  // os dois já se veem na lista de pessoas
  await until(async () => (await host.locator('.people li').count()) === 2 && (await player.locator('.people li').count()) === 2)
  check('jogador em outro "computador" recebe a mesa (6 tokens)', (await player.locator('.tag').count()) === 6)
  const names = await host.locator('.people li').allInnerTexts()
  check('mestre vê o jogador na lista de pessoas', names.length === 2 && names.some(n => n.includes('Ana')), names.join(' | '))
  const pnames = await player.locator('.people li').allInnerTexts()
  check('jogador vê o mestre na lista de pessoas', pnames.length === 2 && pnames.some(n => n.includes('Mestre')), pnames.join(' | '))

  const before = await tagPos(host, 'Aria')
  await dragToken(player, 'Aria', { release: false })
  check('mestre vê o arrasto ao vivo', await until(async () => !samePoint(await tagPos(host, 'Aria'), before)))
  await player.mouse.up()
  // o movimento foi gravado (versão 1) e chegou de volta no jogador
  await until(async () => (await host.locator('.ver').innerText()) === 'v1' && (await player.locator('.ver').innerText()) === 'v1')
  const same = await until(async () => samePoint(await tagPos(host, 'Aria'), await tagPos(player, 'Aria')))
  const a = await tagPos(host, 'Aria'), b = await tagPos(player, 'Aria')
  check('posição final igual nas duas telas', same, `mestre ${a} jogador ${b}`)

  await openToken(player, 'Kira')
  await player.locator('.panel.right [aria-label="Vida atual"]').fill('20')
  check('vida editada pelo jogador chega no mestre', await until(async () => (await hpText(host, 'Kira')) === '20/26'))

  const chat = player.locator('.panel.chat')
  await chat.locator('[aria-label="Adicionar d20"]').click()
  await chat.locator("button:has-text('Rolar')").click()
  await host.waitForSelector('.panel.chat li.entry')
  await player.waitForSelector('.panel.chat li.entry')
  const rh = await readResult(host), rp = await readResult(player)
  check('rolagem do jogador: mestre sorteia e os dois veem igual', rh.total === rp.total && rh.who === 'Ana' && rh.values[0]?.[0] === 20)

  // mensagem de texto (B-22) pela conexão direta: tópico novo 'say'
  await chat.locator('.chat-tab', { hasText: 'Chat' }).click()
  await chat.locator('.msg-input').fill('Oi pela internet')
  await chat.locator('.msg-input').press('Enter')
  await host.locator('.panel.chat .chat-tab', { hasText: 'Chat' }).click()
  await host.waitForSelector('.panel.chat li.entry.msg', { timeout: 8000 }).catch(() => {})
  await until(async () => (await textOf(host.locator('.panel.chat li.entry.msg').last())).includes('Oi pela internet'))
  const hm = await textOf(host.locator('.panel.chat li.entry.msg').last())
  check('mensagem do jogador chega no mestre pela conexão direta, com o nome dele', hm.includes('Oi pela internet') && hm.includes('Ana'), hm)
  await chat.locator('.chat-tab', { hasText: 'Dados' }).click()
  await host.locator('.panel.chat .chat-tab', { hasText: 'Dados' }).click()

  await host.click('text=+ Token')
  await host.locator('.new-token').getByRole('button', { name: 'Adicionar' }).click()
  check('token novo do mestre aparece pro jogador', await until(async () => (await player.locator('.tag').count()) === 7))
  await until(async () => (await host.locator('.ver').innerText()) === (await player.locator('.ver').innerText()))
  const vh = await host.locator('.ver').innerText(), vp = await player.locator('.ver').innerText()
  check('mesma versão nas duas telas', vh === vp, `mestre ${vh} jogador ${vp}`)

  // chão em blocos (B-54) pela conexão direta: chega no jogador, e o token em cima sobe nas duas telas
  const at = await projector(host)
  const kira = (p: Page) => p.evaluate(() => (globalThis as unknown as { __mesaNet: { state?: TableState } }).__mesaNet.state?.tokens.find(t => t.id === 't3')?.y ?? -1)
  const floors = (p: Page) => p.evaluate(() => document.querySelector('.stage')?.getAttribute('data-floors'))
  await host.keyboard.press('w')
  await host.locator('[data-mode="floor"]').click()
  await host.mouse.move(...at(0.5, 3.5)); await host.mouse.down(); await host.mouse.move(...at(4.5, 7.5), { steps: 6 }); await host.mouse.up()
  check('chão do mestre chega no jogador e o token sobe junto', await until(async () => (await floors(player)) === '25' && (await kira(host)) === 0.5 && (await kira(player)) === 0.5, 15000), `${await floors(player)} ${await kira(player)}`)
  await host.locator('[data-mode="erase"]').click(); await host.locator('[data-door="erase-1"]').click()
  await host.locator('.clear-walls').click(); await host.locator('.clear-walls-yes').click()
  check('tirar o chão também chega', await until(async () => (await floors(player)) === '0' && Math.abs(await kira(player)) < 1e-3, 15000))
  await host.keyboard.press('v')
  await host.screenshot({ path: path.join(OUT, 'direta_mestre.png') })
  await player.screenshot({ path: path.join(OUT, 'direta_jogador.png') })

  // segundo jogador, em outro "computador", vê o que o primeiro já fez
  const P2 = await openDirect(browser, '#' + code)
  await joinAs(P2.page, 'Bia')
  await P2.page.waitForSelector('.tag', { timeout: 20000 })
  check('segundo jogador entra e vê a mesa atual', await until(async () => (await P2.page.locator('.tag').count()) === 7 && (await hpText(P2.page, 'Kira')) === '20/26'))
  check('lista de pessoas com 3 no primeiro jogador', await until(async () => (await player.locator('.people li').count()) === 3))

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

  // B-44 na conexão direta: o jogador não tem banco, então uma ação perdida só se conserta pedindo a mesa inteira
  await zeroNet(host); await zeroNet(player)
  await player.evaluate(() => { (globalThis as unknown as { __mesaNet: Net }).__mesaNet.dropNextAct = true })
  for (let i = 0; i < 2; i++) { // a primeira "se perde", a segunda revela o buraco
    await host.click('text=+ Token')
    await host.locator('.new-token').getByRole('button', { name: 'Adicionar' }).click()
    await until(async () => (await host.locator('.tag').count()) === 8 + i) // um token de cada vez: a primeira ação sai sozinha
  }
  // o jogador se recuperou (o buraco foi preenchido pela mesa inteira)
  await until(async () => await sameState(host, player) && (await player.locator('.tag').count()) === 9)
  const dn = await net(player), dh = await net(host)
  // normalmente o jogador pede a mesa; se o reenvio de segurança (30 s) cair bem no meio, ele conserta antes
  check('direta: mestre mandou a mesa inteira (a pedido do jogador ou no reenvio de segurança)', dh.stCount >= 1, `${dn.syncs} pedidos do jogador, ${dh.stCount} mesas inteiras`)
  check('direta: jogador se recuperou (mesa idêntica, 9 tokens)', await sameState(host, player) && (await player.locator('.tag').count()) === 9)
  check('direta: o outro jogador também está igual', await sameState(host, P2.page))

  // mestre fecha a página: o jogador fica sabendo
  // (fechar o contexto é como a página sumir de repente, sem dar tchau: o caso mais difícil)
  await H.ctx.close()
  const lost = await player.locator('.notice', { hasText: 'Sem conexão com o mestre' }).waitFor({ timeout: 20000 }).then(() => true, () => false)
  check('jogador vê que perdeu o mestre (em até 20 s)', lost, await textOf(player.locator('.notice')))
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

// ---- B-44: só a mudança vai pela rede ----
type Net = { stBytes: number; stCount: number; actBytes: number; actCount: number; syncs: number; dropNextAct: boolean; state?: unknown }
const net = (p: Page) => p.evaluate(() => (globalThis as unknown as { __mesaNet: Net }).__mesaNet)
const zeroNet = (p: Page) => p.evaluate(() => { const n = (globalThis as unknown as { __mesaNet: Net }).__mesaNet; Object.assign(n, { stBytes: 0, stCount: 0, actBytes: 0, actCount: 0, syncs: 0 }) })
// mestre e jogador com a mesa idêntica, campo por campo
// (ordem dos campos não importa: a conferência do Zod reordena, então compara com as chaves em ordem)
const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canon(x)])) : v
const sameState = async (a: Page, b: Page) => JSON.stringify(canon((await net(a)).state)) === JSON.stringify(canon((await net(b)).state))

test('só a mudança vai pela rede (B-44)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser, { system: 'D&D 5e' })
  await player.waitForTimeout(800) // fixa de propósito: deixa a troca inicial (mesa inteira de quem entra) terminar antes de zerar os contadores
  const fullSize = JSON.stringify((await net(host)).state).length
  await zeroNet(host); await zeroNet(player)
  const zeroAt = Date.now()

  // uma rodada normal: mover, editar vida, rolar, ficha, token novo
  const aria0 = (await savedTokens(host)).find(t => t.id === 't1')!
  await dragToken(player, 'Aria')
  await until(async () => { const t = (await savedTokens(host)).find(t => t.id === 't1')!; return t.x !== aria0.x || t.z !== aria0.z })
  await openToken(player, 'Kira')
  await player.locator('.panel.right [aria-label="Vida atual"]').fill('15')
  await until(async () => (await hpText(host, 'Kira')) === '15/26')
  const chat = player.locator('.panel.chat')
  for (let i = 0; i < 3; i++) {
    await chat.locator('[aria-label="Adicionar d20"]').click()
    await chat.locator("button:has-text('Rolar')").click()
    await until(async () => (await host.locator('.panel.chat li.entry').count()) === i + 1)
  }
  await host.click('text=+ Token')
  await host.locator('.new-token').getByRole('button', { name: 'Adicionar' }).click()
  await until(async () => (await player.locator('.tag').count()) === 7 && await sameState(host, player))
  const n1 = await net(host)
  check('mudanças foram como ações', n1.actCount >= 6, `${n1.actCount} ações, ${n1.actBytes} bytes`)
  // (só o reenvio de segurança, 1 a cada 30 s: em máquina lenta esta rodada passa de 1 min, B-52)
  const resends = 1 + Math.floor((Date.now() - zeroAt) / 30_000)
  check('mesa inteira não vai a cada mudança', n1.stCount <= resends && n1.stCount < n1.actCount, `${n1.stCount} vezes, até ${resends} pelo reenvio`)
  check('ação média bem menor que a mesa inteira', n1.actBytes / n1.actCount < fullSize / 5, `${Math.round(n1.actBytes / n1.actCount)} bytes por ação; mesa inteira ${fullSize}`)
  check('mesa idêntica nas duas telas (campo por campo)', await sameState(host, player))
  check('jogador vê o token novo e a vida editada', (await player.locator('.tag').count()) === 7 && (await hpText(player, 'Kira')) === '15/26')

  // mensagem perdida (aqui o banco também conserta; o pedido da mesa inteira é testado na conexão direta)
  await player.evaluate(() => { (globalThis as unknown as { __mesaNet: Net }).__mesaNet.dropNextAct = true })
  await host.click('text=+ Token')
  await host.locator('.new-token').getByRole('button', { name: 'Adicionar' }).click()
  await until(async () => await sameState(host, player) && (await player.locator('.tag').count()) === 8)
  check('jogador se recupera de uma ação perdida', await sameState(host, player) && (await player.locator('.tag').count()) === 8)

  // ação grande demais (anotações longas) vai como mesa inteira
  await host.keyboard.press('Escape')
  await zeroNet(host)
  await openSheet(player, 'Bram') // a Aria fica atrás dos tokens novos nesta altura
  await player.click('.sheet-tab:has-text("História")')
  const long = 'Diário da campanha. '.repeat(200)
  await player.locator('[aria-label="Anotações"]').fill(long)
  await player.locator('[aria-label="Anotações"]').blur()
  await until(async () => (await net(host)).stCount >= 1 && await sameState(host, player))
  const nb = await net(host)
  check('anotação longa foi como mesa inteira', nb.stCount >= 1 && nb.actCount === 0, `${nb.stCount} mesas, ${nb.actCount} ações`)
  check('mesa idêntica depois da anotação longa', await sameState(host, player))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('régua, ping e câmera do mestre na conexão direta (B-26, B-27, B-31)', async ({ browser }) => {
  const H = await openDirect(browser)
  const host = H.page
  await host.fill('.field input', 'Mestre')
  await host.click('text=Criar mesa nova')
  await host.waitForSelector('.code-pill b', { timeout: 15000 })
  const code = await host.locator('.code-pill b').innerText()
  const A = await openDirect(browser, '#' + code), B = await openDirect(browser, '#' + code)
  await joinAs(A.page, 'Ana'); await joinAs(B.page, 'Bruno')
  for (const p of [A.page, B.page]) await p.waitForSelector('.tag', { timeout: 20000 })
  // os três se veem na lista de pessoas
  await until(async () => { for (const p of [host, A.page, B.page]) if ((await p.locator('.people li').count()) !== 3) return false; return true })

  // régua da Ana chega no Bruno passando pelo mestre
  const box = (await A.page.locator('.stage').boundingBox())!
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2
  await A.page.keyboard.press('r')
  await A.page.mouse.move(cx - 200, cy + 150); await A.page.mouse.down()
  await A.page.mouse.move(cx + 60, cy + 150, { steps: 8 })
  const cellsOf = (p: Page) => p.evaluate(() => document.querySelector('.ruler-label')?.getAttribute('data-cells') ?? null)
  // quem mede e quem vê têm que chegar na mesma medida (a de quem mede é a final)
  const same = (p: Page) => until(async () => { const a = await cellsOf(A.page); return !!a && a === (await cellsOf(p)) })
  check('direta: régua de um jogador chega no outro jogador', await same(B.page), `${await cellsOf(A.page)} / ${await cellsOf(B.page)}`)
  check('direta: e no mestre', await same(host), `${await cellsOf(A.page)} / ${await cellsOf(host)}`)
  await A.page.mouse.up()
  check('direta: a régua some ao soltar', await until(async () => (await B.page.locator('.ruler-label').count()) === 0 && (await host.locator('.ruler-label').count()) === 0),
    `jogador ${await B.page.locator('.ruler-label').count()}, mestre ${await host.locator('.ruler-label').count()}`)

  // ping do Bruno chega na Ana e no mestre
  await B.page.keyboard.press('p')
  await B.page.mouse.click(cx + 40, cy + 230)
  check('direta: ping chega em todos', await until(async () =>
    (await A.page.locator('.stage').getAttribute('data-pings')) === '1' && (await host.locator('.stage').getAttribute('data-pings')) === '1', 2500),
    `pings: jogador ${await A.page.locator('.stage').getAttribute('data-pings')}, mestre ${await host.locator('.stage').getAttribute('data-pings')}, quem clicou ${await B.page.locator('.stage').getAttribute('data-pings')}`)

  // desenho e área (B-28, B-29): o do Bruno chega na Ana passando pelo mestre, ao vivo e salvo
  const n = (p: Page, attr: string) => p.evaluate(a => Number(document.querySelector('.stage')?.getAttribute(a)), attr)
  await B.page.keyboard.press('d')
  await B.page.mouse.move(cx - 250, cy + 240); await B.page.mouse.down()
  await B.page.mouse.move(cx - 120, cy + 250, { steps: 6 })
  check('direta: traço ao vivo chega no outro jogador', await until(async () => (await n(A.page, 'data-live')) >= 1))
  await B.page.mouse.move(cx - 40, cy + 240, { steps: 4 }); await B.page.mouse.up()
  check('direta: traço salvo chega em todos', await until(async () => (await n(A.page, 'data-strokes')) === 1 && (await n(host, 'data-strokes')) === 1))
  await B.page.keyboard.press('a')
  await B.page.mouse.move(cx + 100, cy + 240); await B.page.mouse.down(); await B.page.mouse.move(cx + 200, cy + 240, { steps: 6 }); await B.page.mouse.up()
  check('direta: área chega em todos', await until(async () => (await n(A.page, 'data-areas')) === 1 && (await n(host, 'data-areas')) === 1))
  await A.page.keyboard.press('e')
  await A.page.mouse.click(cx - 120, cy + 247)
  check('direta: borracha de um jogador apaga o traço de outro', await until(async () => (await n(B.page, 'data-strokes')) === 0 && (await n(host, 'data-strokes')) === 0))

  // paredes (B-35): o mestre constrói e apaga, os dois jogadores recebem
  await host.keyboard.press('w')
  await host.mouse.move(cx - 200, cy + 240); await host.mouse.down(); await host.mouse.move(cx + 100, cy + 240, { steps: 6 }); await host.mouse.up()
  const wn = await until(async () => (await n(host, 'data-walls')) > 0) ? await n(host, 'data-walls') : -1
  check('direta: parede chega em todos', await until(async () => (await n(A.page, 'data-walls')) === wn && (await n(B.page, 'data-walls')) === wn), `${wn} quadrados`)
  await host.locator('[data-mode="door"]').click(); await host.locator('.build-opts .lock').click()
  await host.mouse.click(cx - 50, cy + 225)
  check('direta: porta chega em todos', await until(async () => (await n(A.page, 'data-openings')) === 1 && (await n(B.page, 'data-openings')) === 1))
  // tentar abrir a trancada (B-55): um jogador tenta, o mestre e o outro jogador veem tremer
  const shakes = (p: typeof host) => p.evaluate(() => (globalThis as unknown as { __mesaWalls: { shakes: number } }).__mesaWalls.shakes)
  await A.page.evaluate(() => { const g = (globalThis as unknown as { __mesaNet: { state: { openings: { d: string; x: number; z: number }[] }; emit: (t: string, d: unknown) => void } }).__mesaNet, o = g.state.openings[0]; g.emit('knock', { d: o.d, x: o.x, z: o.z }) })
  check('direta: porta trancada treme pra todos', await until(async () => (await shakes(host)) === 1 && (await shakes(B.page)) === 1), `${await shakes(host)} ${await shakes(B.page)}`)
  await host.locator('[data-mode="erase"]').click(); await host.locator('.clear-walls').click(); await host.locator('.clear-walls-yes').click()
  check('direta: limpar paredes chega em todos', await until(async () => (await n(A.page, 'data-walls')) === 0 && (await n(B.page, 'data-walls')) === 0))
  await host.keyboard.press('v')

  // "look" mandado por um jogador é ignorado; o do mestre vale
  const before = await tagPos(B.page, 'Kira')
  await A.page.evaluate(() => (globalThis as unknown as { __mesaNet: { emit: (t: string, d: unknown) => void } }).__mesaNet.emit('look', { p: [0, 30, 0.01], t: [0, 0, 0] }))
  await B.page.waitForTimeout(1000) // fixa de propósito: prova que a câmera do Bruno NÃO se mexe
  check('direta: câmera mandada por jogador é ignorada', samePoint(before, await tagPos(B.page, 'Kira')))
  await host.locator('button', { hasText: 'De cima' }).click()
  await steady(host, 'Kira') // a câmera do mestre terminou de ir pra cima
  const hostTag = await tagPos(host, 'Kira')
  await host.locator('.look-here').click()
  await until(async () => { const p = await tagPos(B.page, 'Kira'); return Math.abs(p[0] - hostTag[0]) <= 6 && Math.abs(p[1] - hostTag[1]) <= 6 })
  const after = await tagPos(B.page, 'Kira')
  check('direta: "Olhem pra cá" do mestre leva a câmera dos jogadores',
    Math.abs(after[0] - hostTag[0]) <= 6 && Math.abs(after[1] - hostTag[1]) <= 6, `mestre ${hostTag}, jogador ${before} → ${after}`)
  await B.page.screenshot({ path: path.join(OUT, 'direta_camera_mestre.png') })
  const errors = [...H.errors, ...A.errors, ...B.errors]
  check('direta: sem erros de JavaScript', !errors.length, errors.join('; '))
  for (const c of [H.ctx, A.ctx, B.ctx]) await c.close()
})

test('jogador volta sozinho quando o mestre sai e retoma a mesa', async ({ browser }) => {
  const H = await openDirect(browser)
  const host = H.page
  await host.fill('.field input', 'Mestre')
  await host.click('text=Criar mesa nova')
  await host.waitForSelector('.code-pill b', { timeout: 15000 })
  const code = await host.locator('.code-pill b').innerText()
  const P = await openDirect(browser, '#' + code)
  const player = P.page
  await joinAs(player, 'Ana')
  await player.waitForSelector('.tag', { timeout: 20000 })
  await until(async () => (await host.locator('.people li').count()) === 2 && (await player.locator('.people li').count()) === 2)
  const lost = player.locator('.notice', { hasText: 'Sem conexão com o mestre' })
  const people = (p: Page) => p.locator('.people li').count()

  // 1) mestre sai e volta logo pelo "Retomar mesa" (código já preenchido): o jogador volta sozinho
  await host.click('text=Sair da mesa')
  check('jogador percebe que o mestre saiu', await until(async () => (await lost.count()) === 1))
  check('e avisa que está tentando voltar', (await textOf(lost)).includes('Tentando voltar'), await textOf(lost))
  check('"Retomar mesa" já vem com o código', (await host.locator('input[aria-label="Código da mesa pra retomar"]').inputValue()) === code)
  await host.click('text=Retomar mesa')
  await host.waitForSelector('.code-pill b', { timeout: 15000 })
  check('jogador reconecta sozinho, sem recarregar', await until(async () => (await lost.count()) === 0, 15000))
  check('os dois se veem na lista de novo', await until(async () => (await people(host)) === 2 && (await people(player)) === 2, 20_000),
    `mestre ${await people(host)}, jogador ${await people(player)}`)
  // mexer token depois de voltar: o do jogador chega no mestre e o do mestre chega no jogador
  const h0 = await tagPos(host, 'Aria')
  await dragToken(player, 'Aria')
  check('movimento do jogador chega no mestre', await until(async () => !samePoint(h0, await tagPos(host, 'Aria'))))
  const p0 = await tagPos(player, 'Bram')
  await dragToken(host, 'Bram')
  check('movimento do mestre chega no jogador', await until(async () => !samePoint(p0, await tagPos(player, 'Bram'))))
  check('mesma versão da mesa nos dois', await until(async () => (await host.locator('.ver').innerText()) === (await player.locator('.ver').innerText())))

  // 2) mestre fica fora mais tempo que o limite (encurtado no teste): aparece "Reconectar"
  await player.evaluate(() => { (globalThis as unknown as { __mesaNet: { retryFor: number } }).__mesaNet.retryFor = 12_000 })
  await host.click('text=Sair da mesa')
  const btn = player.locator('button.reconnect')
  check('sem "Reconectar" enquanto ainda tenta', await until(async () => (await lost.count()) === 1) && (await btn.count()) === 0)
  check('depois do limite, desiste e mostra "Reconectar"', await until(async () => (await btn.count()) === 1, 40_000))
  check('e para de dizer que está tentando', !(await textOf(lost)).includes('Tentando'), await textOf(lost))
  await player.screenshot({ path: path.join(OUT, 'reconectar.png') })
  await host.click('text=Retomar mesa')
  await host.waitForSelector('.code-pill b', { timeout: 15000 })
  await host.waitForTimeout(1500) // fixa de propósito: prova que o jogador NÃO volta sem clicar
  check('sem clicar, continua desconectado', (await btn.count()) === 1)
  // o limite volta ao normal: com 12 s cabem poucas tentativas, pouco pra máquina lenta (B-52)
  await player.evaluate(() => { (globalThis as unknown as { __mesaNet: { retryFor: number } }).__mesaNet.retryFor = 0 })
  await btn.click({ timeout: 8000 })
  check('"Reconectar" traz o jogador de volta', await until(async () => (await lost.count()) === 0 && (await btn.count()) === 0, 15000))
  check('e os dois se veem de novo', await until(async () => (await people(host)) === 2 && (await people(player)) === 2, 8000))
  const errors = [...H.errors, ...P.errors]
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  for (const c of [H.ctx, P.ctx]) await c.close()
})

test('música na conexão direta (B-04)', async ({ browser }) => {
  // dois "computadores", o do jogador com o relógio 2 min atrasado
  const H = await openDirect(browser, '', { musicFake: { dur: 60 } })
  const host = H.page
  await host.fill('.field input', 'Mestre')
  await host.click('text=Criar mesa nova')
  await host.waitForSelector('.code-pill b', { timeout: 15000 })
  const code = await host.locator('.code-pill b').innerText()
  const P = await openDirect(browser, '#' + code, { musicFake: { dur: 60 }, skew: -120_000 })
  const player = P.page
  await joinAs(player, 'Ana')
  await player.waitForSelector('.tag', { timeout: 20000 })
  await until(async () => (await host.locator('.people li').count()) === 2 && (await player.locator('.people li').count()) === 2)
  const sec = (p: Page) => p.locator('section.music')
  const st = (p: Page) => sec(p).getAttribute('data-status')
  const tm = async (p: Page) => Number(await sec(p).getAttribute('data-time'))

  const off = await until(async () => Math.abs(((await player.evaluate(() => (globalThis as unknown as { __mesaNet: { clock?: number } }).__mesaNet.clock)) ?? 0) - 120_000) < 500, 10_000)
  check('direta: jogador acerta o relógio com o do mestre', off, String(await player.evaluate(() => (globalThis as unknown as { __mesaNet: { clock?: number } }).__mesaNet.clock)))
  await openSound(host); await openSound(player)
  await sec(player).locator('.music-link input').fill('https://youtu.be/dQw4w9WgXcQ')
  await sec(player).locator('.music-link button').click()
  check('direta: música do jogador toca pros dois', await until(async () => (await st(host)) === 'playing' && (await st(player)) === 'playing', 10_000))
  await until(async () => (await tm(host)) > 1.5)
  const [a, b] = await Promise.all([tm(host), tm(player)])
  check('direta: mesmo ponto da música nos dois', Math.abs(a - b) < 1, `mestre ${a} jogador ${b}`)
  await sec(host).locator('.music-pause').click()
  check('direta: pausa do mestre chega no jogador', await until(async () => (await st(player)) === 'paused', 10_000))

  // arquivo do mestre: chega no jogador pela conexão e toca nos dois no mesmo ponto (B-47)
  await sec(host).locator('input[type=file]').setInputFiles(path.join(FIXTURES, 'musica.wav'))
  check('direta: arquivo toca pro mestre', await until(async () => (await st(host)) === 'playing', 15_000), String(await st(host)))
  check('direta: arquivo do mestre toca no jogador', await until(async () => (await st(player)) === 'playing', 15_000), String(await st(player)))
  const [fa, fb] = await Promise.all([tm(host), tm(player)])
  check('direta: arquivo no mesmo ponto nos dois', Math.abs(fa - fb) < 1.5, `mestre ${fa} jogador ${fb}`)
  check('direta: sem erros de JavaScript', !H.errors.length && !P.errors.length, [...H.errors, ...P.errors].join('; '))
  await P.ctx.close(); await H.ctx.close()
})

test('combate na conexão direta (B-16)', async ({ browser }) => {
  const H = await openDirect(browser)
  const host = H.page
  await host.fill('.field input', 'Mestre')
  await host.click('text=Criar mesa nova')
  await host.waitForSelector('.code-pill b', { timeout: 15000 })
  const code = await host.locator('.code-pill b').innerText()
  const P = await openDirect(browser, '#' + code)
  const player = P.page
  await joinAs(player, 'Ana')
  await player.waitForSelector('.tag', { timeout: 20000 })
  const banner = (p: Page) => p.locator('.turn-banner')
  const row = (p: Page, name: string) => p.locator('.combat .init-row', { has: p.locator('.iname', { hasText: new RegExp(`^${name}$`) }) })

  await host.locator('.combat-start').click()
  check('direta: combate chega no jogador', await until(async () => (await banner(player).count()) === 1 && (await player.locator('.combat .init-row').count()) === 6))
  await row(player, 'Kira').locator('.init-roll').click()
  check('direta: iniciativa rolada pelo jogador chega no mestre', await until(async () => /\d/.test(await row(host, 'Kira').locator('.init-val').inputValue())))
  const kira = Number(await row(host, 'Kira').locator('.init-val').inputValue())
  check('direta: mesmo valor nas duas telas', await until(async () => (await textOf(row(player, 'Kira').locator('.init-val'))) === String(kira)), `${kira}`)
  await row(host, 'Kira').locator('.iname').click() // mestre passa a vez direto pra Kira
  check('direta: vez da Kira no jogador', await until(async () => (await textOf(banner(player).locator('.who'))) === 'Vez de Kira'))
  await banner(player).locator('.turn-end').click()
  check('direta: jogador termina o turno e o mestre vê a vez mudar', await until(async () => !(await textOf(banner(host).locator('.who'))).includes('Kira')), await textOf(banner(host)))
  await host.locator('.combat-end').click()
  check('direta: encerrar chega no jogador', await until(async () => (await banner(player).count()) === 0))
  const errors = [...H.errors, ...P.errors]
  check('direta: sem erros de JavaScript (combate)', !errors.length, errors.join('; '))
  for (const c of [H.ctx, P.ctx]) await c.close()
})

test('várias mesas na conexão direta (B-36)', async ({ browser }) => {
  const H = await openDirect(browser)
  const host = H.page
  await host.fill('.field input', 'Mestre')
  await host.click('text=Criar mesa nova')
  await host.waitForSelector('.code-pill b', { timeout: 15000 })
  const code = await host.locator('.code-pill b').innerText()
  const P = await openDirect(browser, '#' + code)
  const player = P.page
  await joinAs(player, 'Ana')
  await player.waitForSelector('.tag', { timeout: 20000 })
  const cur = (p: Page) => p.locator('.board-tabs').getAttribute('data-current')
  const names = (p: Page) => p.evaluate(() => (globalThis as unknown as { __mesaNet: { state: { tokens: { name: string }[] } } }).__mesaNet.state.tokens.map(t => t.name))
  await addBoard(host)
  check('direta: mesa escondida não chega no jogador', await until(async () => (await cur(host)) !== 'm1') && (await player.locator('.board-tabs').count()) === 0)
  const m2 = (await cur(host))!
  await toggleBoard(host)
  check('direta: liberar mostra as abas pro jogador', await until(async () => (await player.locator('.board-tab[role=tab]').count()) === 2))
  await openToken(player, 'Kira')
  await player.locator(`.to-board button[data-board=${m2}]`).click()
  check('direta: o jogador leva a Kira e vai junto', await until(async () => (await cur(player)) === m2 && (await names(player)).includes('Kira')))
  check('direta: a Kira chega na mesa do mestre', await until(async () => (await names(host)).includes('Kira')))
  await host.locator('.board-tab[data-board=m1]').click()
  check('direta: mestre na Mesa 1 não vê mais a Kira', await until(async () => !(await names(host)).includes('Kira')))
  // "Olhem pra cá" puxa quem está em outra mesa
  await host.locator('.look-here').click()
  check('direta: "Olhem pra cá" traz o jogador da Mesa 2 pra Mesa 1', await until(async () => (await cur(player)) === 'm1'))
  await host.locator(`.board-tab[data-board=${m2}]`).click()
  await until(async () => (await cur(host)) === m2)
  await host.locator('.look-here').click()
  check('direta: e leva ele de volta pra Mesa 2', await until(async () => (await cur(player)) === m2 && (await names(player)).includes('Kira')))
  await toggleBoard(host)
  check('direta: esconder manda o jogador pra Mesa 1', await until(async () => (await player.locator('.board-tabs').count()) === 0 && (await names(player)).includes('Thalos')))
  const errors = [...H.errors, ...P.errors]
  check('direta: sem erros de JavaScript (mesas)', !errors.length, errors.join('; '))
  for (const c of [H.ctx, P.ctx]) await c.close()
})

test('névoa na conexão direta: nada coberto sai do computador do mestre (B-30)', async ({ browser }) => {
  // guarda o texto de cada mensagem que o mestre põe no canal, antes de qualquer tratamento do jogador
  const H = await openDirect(browser), host = H.page
  await host.evaluate(() => {
    const w = globalThis as unknown as { __sent: string[] }, send = RTCDataChannel.prototype.send, dec = new TextDecoder('latin1')
    w.__sent = []
    RTCDataChannel.prototype.send = function (this: RTCDataChannel, d: never) {
      const x = d as unknown
      w.__sent.push(typeof x === 'string' ? x : x instanceof ArrayBuffer ? dec.decode(x) : ArrayBuffer.isView(x) ? dec.decode(x) : '?')
      return send.call(this, d)
    }
  })
  // id de verdade: entre aspas (texto) ou com o marcador de texto de 2 letras do PeerJS (\xb2). Solto, "t6" também
  // aparece por acaso num código sorteado ou num número em binário
  const has = (txt: string, id: string) => txt.includes(`"${id}"`) || txt.includes(`\xb2${id}`)
  const sent = () => host.evaluate(() => (globalThis as unknown as { __sent: string[] }).__sent.splice(0))
  type Net = { __mesaNet: { state?: TableState; syncs: number; dropNextAct: boolean } }
  const state = (p: Page) => p.evaluate(() => (globalThis as unknown as Net).__mesaNet.state)
  await host.fill('.field input', 'Mestre'); await host.click('text=Criar mesa nova'); await host.waitForSelector('.code-pill b', { timeout: 15000 })
  const code = await host.locator('.code-pill b').innerText()
  const at = await projector(host)
  // névoa ligada antes de alguém entrar: o primeiro pacote já tem que ir filtrado
  await host.keyboard.press('n'); await host.locator('.fog-switch').click()
  const P = await openDirect(browser, '#' + code), player = P.page
  await joinAs(player, 'Ana')
  await player.waitForSelector('.tag', { timeout: 20000 })
  check('jogador entra só com o que está à vista', await until(async () => (await player.locator('.tag').count()) === 4))
  let all = (await sent()).join('\n')
  check('o primeiro envio da mesa não tem inimigo nem objeto coberto', all.includes('Aria') && !/goblin|barril/i.test(all) && !has(all, 't5') && !has(all, 't6'), `${all.length} letras`)

  // ---- arrastar inimigo no escuro: nem ao vivo, nem ao soltar ----
  await host.keyboard.press('v')
  const [gx, gy] = await tagPos(host, 'Goblin')
  await host.mouse.move(gx + 52, gy + 100); await host.mouse.down(); await host.mouse.move(...at(4.5, -2.5), { steps: 10 }); await host.waitForTimeout(300); await host.mouse.up() // passo do mouse: a presença tem tempo de sair
  await until(async () => (await state(host))!.tokens.find(t => t.id === 't5')!.x !== 7.5)
  await until(async () => (await state(player))!.rev === (await state(host))!.rev)
  all = (await sent()).join('\n')
  check('arrastar inimigo no escuro não manda nada dele', !has(all, 't5') && !/goblin/i.test(all))
  check('e o jogador continua na mesma versão, sem pedir a mesa de novo', (await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.syncs)) <= 1 && (await state(player))!.rev === (await state(host))!.rev)

  // ---- revelar: aí sim ----
  await host.keyboard.press('n')
  await host.mouse.move(...at(3.5, -3.5)); await host.mouse.down(); await host.mouse.move(...at(5.5, -1.5), { steps: 5 }); await host.mouse.up()
  check('revelou a sala: o inimigo aparece pro jogador', await until(async () => (await player.locator('.tag').count()) === 5, 15000))
  all = (await sent()).join('\n')
  check('e só ele: o Chefe Goblin continua fora', has(all, 't5') && !has(all, 't6') && !/chefe/i.test(all))

  // ---- mensagem perdida: pede a mesa, que vem filtrada ----
  await player.evaluate(() => { (globalThis as unknown as Net).__mesaNet.dropNextAct = true })
  await host.mouse.click(...at(0.5, 0.5)); await host.waitForTimeout(300); await host.mouse.click(...at(1.5, 2.5)) // passo do mouse: duas mudanças, a primeira se perde
  check('perdeu uma mensagem e se recuperou', await until(async () => JSON.stringify((await state(player))!.fog) === JSON.stringify((await state(host))!.fog), 15000))
  all = (await sent()).join('\n')
  check('a mesa reenviada também vai filtrada', !has(all, 't6') && !/chefe/i.test(all))
  check('sem erros de JavaScript', !H.errors.length && !P.errors.length, [...H.errors, ...P.errors].join('; '))
  await P.ctx.close(); await H.ctx.close()
})

// dois canais ligados um no outro, com a fila do WebRTC de mentira (sem navegador)
function channels() {
  class Fake extends EventTarget {
    readyState = 'open'; binaryType = ''; bufferedAmount = 0; bufferedAmountLowThreshold = 0; peak = 0; sent = 0
    other!: Fake
    send(d: string | ArrayBuffer) {
      if (this.readyState !== 'open') throw new Error('fechado')
      const n = typeof d === 'string' ? d.length : d.byteLength
      this.sent += n; this.bufferedAmount += n; this.peak = Math.max(this.peak, this.bufferedAmount)
      setTimeout(() => {
        this.bufferedAmount -= n
        if (this.other.readyState === 'open') this.other.dispatchEvent(new MessageEvent('message', { data: d }))
        if (this.bufferedAmount <= this.bufferedAmountLowThreshold) this.dispatchEvent(new Event('bufferedamountlow'))
      }, 0)
    }
    close() { if (this.readyState === 'closed') return; this.readyState = 'closed'; this.dispatchEvent(new Event('close')); this.other.close() }
  }
  const a = new Fake(), b = new Fake()
  a.other = b; b.other = a
  return { a, b, dc: (f: Fake) => f as unknown as RTCDataChannel }
}

test('arquivos: canal de envio (B-47, sem navegador)', async () => {
  const bytes = (n: number, seed: number) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = (i * 31 + seed + (i >> 8)) & 255; return u }
  const file = async (n: number, seed: number, type = 'image/jpeg') => { const blob = new Blob([bytes(n, seed)], { type }); return { id: await fileHash(blob), blob } }
  const big = await file(3_000_000, 1), small = await file(5000, 2), portrait = await file(30_000, 3)
  const have = new Map([[big.id, big.blob], [small.id, small.blob]])
  const kind = (e: unknown) => (e instanceof FileRefused ? 'recusado' : e instanceof LinkClosed ? 'fechou' : String(e))
  const fail = (p: Promise<unknown>) => p.then(() => 'veio', kind)
  const kept: string[] = []
  const c = channels()
  fileLink(c.dc(c.a), { maxIn: 100_000, read: async id => have.get(id) ?? null, accept: async b => { kept.push(await fileHash(b)); return true } })
  const p = fileLink(c.dc(c.b), { maxIn: 4_000_000 })

  const done: string[] = [], parts: number[] = []
  const [g1, g2, no] = await Promise.all([
    p.get(big.id, x => parts.push(x)).then(b => { done.push('big'); return b }),
    p.get(small.id, () => {}).then(b => { done.push('small'); return b }),
    fail(p.get('0'.repeat(64), () => {})),
  ])
  check('arquivo grande chega igual, com o tipo', await fileHash(g1) === big.id && g1.type === 'image/jpeg')
  check('dois pedidos juntos não se misturam', await fileHash(g2) === small.id)
  check('o andamento vai de 0 a 1', parts.length > 50 && parts[0] < 0.1 && parts[parts.length - 1] === 1 && parts.every((x, i) => !i || x >= parts[i - 1]))
  check('pouca coisa na fila (não atrasa a mesa)', c.a.peak <= 160 * 1024, String(c.a.peak))
  check('o que o mestre não entrega é recusado', no === 'recusado', no)

  await p.put(portrait.id, portrait.blob)
  check('jogador manda retrato pro mestre', kept.length === 1 && kept[0] === portrait.id)
  check('envio grande demais é recusado', await fail(p.put(big.id, big.blob)) === 'recusado' && kept.length === 1)
  check('envio com id trocado é recusado', await fail(p.put(small.id, portrait.blob)) === 'recusado' && kept.length === 1)
  check('depois das recusas o canal segue funcionando', await fileHash(await p.get(small.id, () => {})) === small.id)

  const half = fail(p.get(big.id, x => { if (x > 0.3) c.a.close() }))
  check('conexão que cai no meio avisa pra tentar de novo', await half === 'fechou')
  check('pedido em canal fechado também', await fail(p.get(small.id, () => {})) === 'fechou')
})

test('arquivos do mestre e do jogador na conexão direta (B-47)', async ({ browser }) => {
  test.setTimeout(300_000)
  type Net = { state: TableState; getFile: (id: string) => Promise<number> }
  const net = <T,>(p: Page, f: (n: Net) => T) => p.evaluate(`(${f.toString()})(globalThis.__mesaNet)`) as Promise<T>
  const mapId = (p: Page) => net(p, n => (n.state.map.kind === 'image' ? n.state.map.src.id : ''))
  const has = (p: Page, id: string) => p.evaluate(id => new Promise<number>(res => {
    const r = indexedDB.open('mesa-files', 1)
    r.onsuccess = () => { const g = r.result.transaction('files').objectStore('files').get(id); g.onsuccess = () => { res((g.result as Blob | undefined)?.size ?? 0); r.result.close() } }
    r.onerror = () => res(0)
  }), id)
  // quanto da cena está magenta (a cor das imagens de teste)
  const pink = async (p: Page) => p.evaluate(async data => {
    const i = new Image(); i.src = 'data:image/png;base64,' + data; await i.decode()
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height
    const g = c.getContext('2d')!; g.drawImage(i, 0, 0)
    const d = g.getImageData(0, 0, i.width, i.height).data
    let n = 0
    for (let k = 0; k < d.length; k += 4) if (d[k] > 70 && d[k + 2] > 70 && d[k + 1] < d[k] * 0.6) n++
    return n / (d.length / 4)
  }, (await p.screenshot()).toString('base64'))
  const picture = async (p: Page, w: number, h: number, name: string) => {
    const url = await p.evaluate(([w, h]) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h
      const g = c.getContext('2d')!, d = g.createImageData(w, h)
      for (let k = 0; k < d.data.length; k += 4) { d.data[k] = 200 + Math.random() * 55; d.data[k + 1] = Math.random() * 60; d.data[k + 2] = 200 + Math.random() * 55; d.data[k + 3] = 255 }
      g.putImageData(d, 0, 0)
      return c.toDataURL('image/jpeg', 0.95)
    }, [w, h])
    return { name, mimeType: 'image/jpeg', buffer: Buffer.from(url.split(',')[1], 'base64') }
  }
  // guarda tudo que o aviso "Recebendo mapa" mostrou
  const spy = (c: { addInitScript: (f: () => void) => Promise<unknown> }) => c.addInitScript(() => {
    const seen: string[] = (globalThis as unknown as { __prog: string[] }).__prog = []
    new MutationObserver(() => { const t = document.querySelector('.notice')?.textContent; if (t?.startsWith('Recebendo mapa') && seen[seen.length - 1] !== t) seen.push(t) }).observe(document, { subtree: true, childList: true, characterData: true })
  })
  const seen = (p: Page) => p.evaluate(() => (globalThis as unknown as { __prog: string[] }).__prog)

  const H = await openDirect(browser), host = H.page
  await host.fill('.field input', 'Mestre')
  await host.click('text=Criar mesa nova')
  await host.waitForSelector('.code-pill b', { timeout: 15000 })
  const code = await host.locator('.code-pill b').innerText()
  const A = await openDirect(browser, '#' + code), ana = A.page
  await spy(A.ctx); await ana.reload(); await ana.locator('.conn-opt', { hasText: 'Direta' }).click()
  await joinAs(ana, 'Ana')
  await ana.waitForSelector('.tag', { timeout: 20000 })

  // o caso do Miguel: mesa 2 liberada, imagem colocada nela, jogador vai pra ela
  await addBoard(host)
  await until(async () => (await host.locator('.board-tabs').getAttribute('data-current')) !== 'm1')
  const file = host.locator('input[type=file][accept="image/*"]').first()
  await file.setInputFiles(await picture(host, 2400, 1600, 'mapa.jpg'))
  check('mapa: aparece pro mestre', await until(async () => (await pink(host)) > 0.05, 40_000))
  const id = await mapId(host)
  const size = await has(host, id)
  check('mapa: guardado no navegador do mestre', size > 1_000_000, String(size))
  check('mapa: jogador não consegue pedir arquivo de mesa escondida', await ana.evaluate(id => (globalThis as unknown as { __mesaNet: Net }).__mesaNet.getFile(id).then(() => 'veio', () => 'recusado'), id) === 'recusado')
  await toggleBoard(host)
  await ana.locator('.board-tab[role=tab]').nth(1).click()
  check('mapa: a imagem chega e aparece pro jogador', await until(async () => (await pink(ana)) > 0.05, 30_000), String(await pink(ana)))
  check('mapa: chega inteira', (await has(ana, id)) === size, `${await has(ana, id)} de ${size}`)
  const prog = await seen(ana)
  check('mapa: mostra quanto já chegou e some no fim', prog.length > 1 && prog[0].startsWith('Recebendo mapa') && (await ana.locator('.notice', { hasText: 'Recebendo' }).count()) === 0, prog.join(' | '))
  await ana.screenshot({ path: path.join(OUT, 'direta_mapa_jogador.png') })

  // jogador recarrega: usa a cópia dele, sem baixar de novo
  await ana.reload(); await ana.locator('.conn-opt', { hasText: 'Direta' }).click()
  await joinAs(ana, 'Ana')
  await ana.waitForSelector('.board-tab', { timeout: 20000 })
  await ana.locator('.board-tab[role=tab]').nth(1).click()
  check('jogador recarrega e a imagem volta', await until(async () => (await pink(ana)) > 0.05, 20_000))
  check('...sem baixar de novo', (await seen(ana)).length === 0, (await seen(ana)).join())

  // retrato: o jogador envia, o mestre e um segundo jogador recebem
  const B = await openDirect(browser, '#' + code), bia = B.page
  await joinAs(bia, 'Bia')
  await bia.waitForSelector('.tag', { timeout: 20000 })
  await ana.locator('.board-tab[role=tab]').first().click()
  await until(async () => (await ana.locator('.tag').count()) > 0)
  await openToken(ana, 'Kira')
  await ana.locator('.panel.right input[type=file]').setInputFiles(await picture(ana, 400, 500, 'kira.jpg'))
  const img = (p: Page) => net(p, n => n.state.tokens.find(t => t.name === 'Kira')?.img ?? '')
  check('retrato do jogador entra na mesa', await until(async () => !!(await img(bia)), 15_000))
  const pid = await img(bia)
  check('retrato chega no mestre e no outro jogador', await until(async () => (await has(host, pid)) > 0 && (await has(bia, pid)) > 0, 15_000))
  await bia.screenshot({ path: path.join(OUT, 'direta_retrato.png') })

  // mestre recarrega e retoma: a imagem continua lá, e quem nunca baixou ainda consegue
  await host.reload(); await host.locator('.conn-opt', { hasText: 'Direta' }).click()
  await host.fill('.field input', 'Mestre')
  await host.click("button:has-text('Retomar')")
  await host.waitForSelector('.board-tab', { timeout: 20000 })
  await host.locator('.board-tab[role=tab]').nth(1).click()
  check('mestre recarrega e a imagem continua', await until(async () => (await pink(host)) > 0.05, 20_000))
  await until(async () => (await bia.locator('.board-tab[role=tab]').count()) === 2 && (await bia.locator('.people li').count()) >= 2, 30_000)
  // mapa grande visto de cima: a câmera do mestre está mais longe do que a mesa 1 (onde a Bia está) deixaria
  await host.locator('.map-cols').fill('100'); await host.locator('.map-cols').press('Enter')
  await host.locator('button', { hasText: 'De cima' }).click()
  let hp = -1
  await until(async () => { const v = await pink(host), same = Math.abs(v - hp) < 0.002; hp = v; return same && v > 0.05 }, 15_000)
  await host.locator('.look-here').click()
  check('"Olhem pra cá" leva a Bia pra mesa 2, e a imagem chega', await until(async () => (await mapId(bia)) === id && (await pink(bia)) > 0.05, 30_000))
  check('...com a câmera na mesma distância do mestre', await until(async () => Math.abs((await pink(bia)) - (await pink(host))) < 0.04, 10_000), `${await pink(bia)} e ${await pink(host)}`)
  await bia.screenshot({ path: path.join(OUT, 'direta_olhem_bia.png') })
  const errors = [...H.errors, ...A.errors, ...B.errors]
  check('arquivos: sem erros de JavaScript', !errors.length, errors.join('; '))
  for (const c of [H.ctx, A.ctx, B.ctx]) await c.close()
})

test('exportar e importar mesa em outro computador (B-37)', async ({ browser }) => {
  type B = { name: string; open: boolean; map: { kind: string; src?: { id: string } }; tokens: { name: string; img: string | null }[]; assets: { kind: string; src?: { id: string } }[] }
  const boards = (p: Page) => p.evaluate(() => (globalThis as unknown as { __mesaNet: { session: { boards: B[] } } }).__mesaNet.session.boards)
  // tamanho do arquivo como a mesa consegue ler (0 = não tem)
  const size = (p: Page, id: string) => p.evaluate(id => (globalThis as unknown as { __mesaNet: { getFile: (id: string) => Promise<number> } }).__mesaNet.getFile(id).catch(() => 0), id)
  const create = async (p: Page, system: string) => {
    await p.fill('.field input', 'Mestre')
    await p.locator('.system-opt', { hasText: system }).click()
    await p.click('text=Criar mesa nova')
    await p.waitForSelector('.board-tab', { timeout: 15000 })
  }
  const importIn = async (p: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) => { await p.locator('.board-add').click(); await p.locator('input[accept=".mesa"]').setInputFiles(file) }

  // computador 1: mapa de imagem, retrato e o mesmo .glb duas vezes
  const H = await openDirect(browser), host = H.page
  await create(host, 'Tower Uno')
  await host.locator('input[type=file][accept="image/*"]').first().setInputFiles(path.join(FIXTURES, 'retrato.png'))
  await until(async () => (await boards(host))[0].map.kind === 'image')
  for (const n of [1, 2]) {
    await host.locator('input[type=file][accept=".glb"]').last().setInputFiles(path.join(FIXTURES, 'teste_asset.glb'))
    await until(async () => (await boards(host))[0].assets.filter(a => a.kind === 'glb').length === n)
  }
  await openToken(host, 'Aria')
  await host.locator('.panel.right input[type=file]').setInputFiles(path.join(FIXTURES, 'retrato.png'))
  await until(async () => !!(await boards(host))[0].tokens.find(t => t.name === 'Aria')!.img)
  // e um item com imagem na ficha dela
  await host.click('.open-sheet')
  await host.click('.sheet-tab:has-text("Inventário")')
  await host.click('button:has-text("+ Item")')
  await host.locator('.tw-pic input[type=file]').setInputFiles(path.join(FIXTURES, 'retrato.png'))
  const itemImg = (p: Page) => p.evaluate(() => Object.values((globalThis as unknown as { __mesaNet: { session: { sheets: Record<string, { items: { img?: string }[] }> } } }).__mesaNet.session.sheets).find(s => s.items[0]?.img)?.items[0].img ?? '')
  await until(async () => !!(await itemImg(host)))
  const item = await itemImg(host)
  await host.click('[aria-label="Fechar ficha"]')
  await host.keyboard.press('Escape')

  const download = async (name: string, players: boolean) => {
    await boardMenu(host)
    await host.locator('.board-export').click()
    const box = host.locator('.board-with input')
    if (players) check('a caixinha dos personagens vem marcada', await box.isChecked())
    else await box.uncheck()
    if (players) await host.screenshot({ path: path.join(OUT, 'mesa_exportar.png') })
    const [d] = await Promise.all([host.waitForEvent('download'), host.locator('.board-download').click()])
    check('baixa com o nome da mesa', d.suggestedFilename() === 'Mesa 1.mesa', d.suggestedFilename())
    const to = path.join(OUT, name)
    await d.saveAs(to)
    return to
  }
  const full = await download('completa.mesa', true)
  const bare = await download('sem_personagens.mesa', false)
  const from = (await boards(host))[0], glb = from.assets.find(a => a.kind === 'glb')!.src!.id
  const used = [from.map.src!.id, glb, from.tokens.find(t => t.name === 'Aria')!.img!, item]
  const sizes = await Promise.all(used.map(id => size(host, id)))
  const bytes = readFileSync(full)
  check('o .glb usado duas vezes entra uma vez só', bytes.length < sizes.reduce((a, b) => a + b, 0) + 20_000, `${bytes.length} e ${sizes}`)
  await H.ctx.close() // o computador 1 sai: nada pode vir dele

  // computador 2, sem nenhum arquivo guardado
  const C = await openDirect(browser), other = C.page
  await create(other, 'Tower Uno')
  await importIn(other, { name: 'x.mesa', mimeType: '', buffer: bytes.subarray(0, bytes.length - 50) })
  check('arquivo cortado é recusado com aviso', await until(async () => (await textOf(other.locator('.notice'))).includes('incompleto')) && (await boards(other)).length === 1)
  await importIn(other, full)
  check('a mesa entra como a segunda, escondida, e o mestre vai pra ela', await until(async () => (await boards(other)).length === 2 && (await other.locator('.board-tabs').getAttribute('data-current')) !== 'm1') && !(await boards(other))[1].open)
  const got = (await boards(other))[1]
  check('mapa, objetos e tokens vieram', got.map.src?.id === used[0] && got.assets.filter(a => a.src?.id === glb).length === 2 && got.tokens.length === 6 && got.tokens.find(t => t.name === 'Aria')!.img === used[2])
  check('os arquivos vieram inteiros', (await Promise.all(used.map(id => size(other, id)))).join() === sizes.join() && sizes.every(n => n > 0))
  await importIn(other, bare)
  check('sem personagens: só os inimigos, e com 3 mesas o "+" some', await until(async () => (await boards(other)).length === 3 && (await other.locator('.board-add').count()) === 0) && (await boards(other))[2].tokens.length === 2)

  // jogador entra: só vê quando o mestre libera, e o mapa chega nele
  const code = await other.locator('.code-pill b').innerText()
  const P = await openDirect(browser, '#' + code), ana = P.page
  await joinAs(ana, 'Ana')
  await ana.waitForSelector('.tag', { timeout: 20000 })
  check('jogador não recebe a mesa importada escondida', (await boards(ana)).length === 1)
  await other.locator('.board-tab[role=tab]').nth(1).click()
  await toggleBoard(other)
  await ana.locator('.board-tab[role=tab]').nth(1).click()
  check('liberada: o mapa importado chega no jogador', await until(async () => (await size(ana, used[0])) === sizes[0], 20_000))
  check('a imagem do item também chega nele', (await itemImg(ana)) === item && (await size(ana, item)) === sizes[3], String(sizes[3]))
  await other.screenshot({ path: path.join(OUT, 'mesa_importada.png') })

  // outro sistema de RPG
  const D = await openDirect(browser)
  await create(D.page, 'D&D')
  await importIn(D.page, full)
  check('sessão de outro sistema recusa e explica', await until(async () => (await textOf(D.page.locator('.notice'))).includes('não combinam')) && (await boards(D.page)).length === 1)
  const errors = [...H.errors, ...C.errors, ...P.errors, ...D.errors]
  check('mesa em arquivo: sem erros de JavaScript', !errors.length, errors.join('; '))
  for (const c of [C.ctx, P.ctx, D.ctx]) await c.close()
})
