// Ajudantes dos testes: abrir mestre + jogador, ler etiquetas, arrastar tokens e registrar verificações.
import { expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

export const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url))
export const OUT = fileURLToPath(new URL('./output/', import.meta.url))

// Cada verificação vira uma linha no terminal ("OK" ou "FALHOU") e um expect.soft:
// uma falha não para o cenário, as outras verificações continuam rodando.
export const results: { name: string; ok: boolean }[] = []
export function check(name: string, ok: boolean, detail = '') {
  results.push({ name, ok })
  console.log(`  ${ok ? 'OK    ' : 'FALHOU'} ${name}${detail ? `  (${detail})` : ''}`)
  expect.soft(ok, `${name}${detail ? ` (${detail})` : ''}`).toBe(true)
}

// Espera até a condição valer, conferindo a cada 50 ms; devolve false se o limite estourar (B-46).
// Use no lugar de "espere N ms" quando o teste espera algo ACONTECER: segue assim que acontece.
// Pra provar que algo NÃO aconteceu não tem como esperar até mudar: ali a espera fixa continua,
// marcada com o comentário "fixa de propósito".
export async function until(fn: () => Promise<boolean> | boolean, ms = process.env.CI ? 20_000 : 8000): Promise<boolean> {
  const end = Date.now() + ms
  for (;;) {
    if (await Promise.resolve().then(fn).catch(() => false)) return true
    if (Date.now() > end) return false
    await new Promise(r => setTimeout(r, 50))
  }
}

// espera a etiqueta do token parar de se mexer na tela (câmera ou token animando):
// a mesma posição em 3 leituras seguidas, com 150 ms e pelo menos 2 quadros da cena entre elas. A etiqueta só anda
// quando a cena desenha: em máquina lenta um quadro passa de 1 s, e só pelo relógio a posição velha parecia parada (B-52)
export async function steady(page: Page, name: string, ms = process.env.CI ? 20_000 : 8000): Promise<boolean> {
  const end = Date.now() + ms
  let last = '', same = 0
  while (Date.now() < end) {
    const p = (await tagPos(page, name).catch(() => [NaN, NaN])).join()
    same = p === last ? same + 1 : 0
    last = p
    if (same >= 2) return true
    await new Promise(r => setTimeout(r, 150))
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
  }
  return false
}

// ---- barra de cima (B-07, 1C) ----
export const openSound = async (page: Page) => { await page.locator('.sound-open').click() }
// gavetas: abre (se já não estiver aberta), faz e, com fn, fecha no fim
export async function drawer(page: Page, id: 'lib' | 'mapa' | 'opcoes', fn?: (box: Locator) => Promise<unknown>) {
  const btn = page.locator(`[data-drawer=${id}]`)
  if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click()
  if (!fn) return
  await fn(page.locator('.drawer'))
  await page.locator('.drawer > .x').click()
}
export const camera = (page: Page, name: 'De cima' | 'Perspectiva') => drawer(page, 'opcoes', d => d.locator('button', { hasText: name }).click())
export const lookHere = (page: Page) => drawer(page, 'opcoes', d => d.locator('.look-here').click())
export const leaveTable = async (page: Page) => { await drawer(page, 'opcoes'); await page.locator('.leave').click() }
// manda o arquivo do mapa e deixa a gaveta aberta
export async function sendMap(page: Page, kind: 'image' | 'glb', file: Parameters<Locator['setInputFiles']>[0]) {
  await drawer(page, 'mapa')
  await page.locator(`[data-map=${kind}]`).click()
  await page.locator('.map-file input[type=file]').setInputFiles(file)
}
export async function openNewToken(page: Page, tab: 'character' | 'enemy' = 'character') {
  await drawer(page, 'lib')
  await page.locator(`[data-tab=${tab}]`).click()
  await page.locator('.new-open').click()
}
// token novo com o que o formulário sugere
export async function addToken(page: Page) {
  await openNewToken(page)
  await page.locator('.new-token').getByRole('button', { name: 'Adicionar' }).click()
}
// mestre: menu da mesa aberta (se já não estiver aberto)
export async function boardMenu(page: Page) {
  if (!(await page.locator('.board-menu').count())) await page.locator('.board-tab.on').click()
}
export async function addBoard(page: Page) {
  await page.locator('.board-add').click()
  await page.locator('.board-empty').click()
}
// liberar ou esconder a mesa aberta, e fecha o menu
export async function toggleBoard(page: Page) {
  await boardMenu(page)
  await page.locator('.board-open').click()
  await page.keyboard.press('Escape')
}

// texto do (primeiro) elemento, ou '' se ele não existe agora. Nunca usar innerText() em algo que pode não existir:
// o Playwright fica esperando ele aparecer até estourar o tempo do cenário (o check vira timeout em vez de falha)
export const textOf = async (l: Locator) => (await l.allInnerTexts())[0] ?? ''

// versão da mesa que cada aba mostra no topo ("v3")
export const verOf = (page: Page) => page.locator('.ver').innerText()
// espera o jogador estar com a mesma versão da mesa que o mestre (a última mudança já chegou nele)
export async function synced(host: Page, player: Page, ms?: number): Promise<boolean> {
  return until(async () => (await verOf(host)) === (await verOf(player)), ms)
}

type Point = [number, number]

// ponto de referência do token: 52 pra direita e 100 pra baixo dele dá na base (a etiqueta muda de largura com o mouse em cima)
export async function tagPos(page: Page, name: string): Promise<Point> {
  const b = await page.locator('.tag', { hasText: name }).first().boundingBox()
  if (!b) throw new Error(`etiqueta ${name} não encontrada`)
  return [Math.round(b.x + b.width / 2 - 52), Math.round(b.y + b.height - 66)]
}

// nome e números da etiqueta: [nome, extras com valor..., vida, mana]
export async function tagText(page: Page, name: string): Promise<string[]> {
  return page.locator('.tag', { hasText: name }).first().evaluate(el => [el.querySelector('.tag-name > span')!.textContent!, ...[...el.querySelectorAll<HTMLElement>('.bar')].map(b => b.dataset.n!)])
}

// texto da barra de vida na etiqueta do token (as barras extras da ficha vêm antes dela)
export async function hpText(page: Page, name: string): Promise<string> {
  return (await page.locator('.tag', { hasText: name }).first().locator('.bar.hp').getAttribute('data-n')) ?? ''
}

export const samePoint = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]

export async function dragToken(page: Page, name: string, { dx = 15, dy = -12, steps = 12, release = true } = {}) {
  let [x, y] = await tagPos(page, name)
  x += 52; y += 100 // do topo da etiqueta até a base do token
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 0; i < steps; i++) {
    await page.mouse.move(x + i * dx, y + i * dy)
    await page.waitForTimeout(40)
  }
  if (release) await page.mouse.up()
}

// arrasta o token "name" até a base do token "target"
export async function dragOnto(page: Page, name: string, target: string, steps = 12) {
  const [x0, y0] = await tagPos(page, name), [x1, y1] = await tagPos(page, target)
  const from = [x0 + 52, y0 + 100], to = [x1 + 52, y1 + 100]
  await page.mouse.move(from[0], from[1])
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps)
    await page.waitForTimeout(40)
  }
  await page.mouse.up()
}

// tokens salvos da primeira mesa (modo local), lidos do localStorage da aba
export async function savedTokens(page: Page): Promise<{ id: string; name: string; x: number; z: number; hp: number; mp: number }[]> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1)) ?? 'null')?.boards?.[0]?.tokens ?? [])
}

export interface Pair {
  ctx: BrowserContext
  host: Page
  player: Page
  code: string
  errors: string[]
}

// tela de entrada: mestre cria, mestre retoma (com code, troca o código que já vem) e escolha da conexão direta
export async function createTable(page: Page, nick = 'Mestre', system?: string) {
  await page.fill('.field input', nick)
  await page.click('[data-role=mestre]')
  if (system) await page.locator('.system-opt', { hasText: system }).click()
  await page.click('text=Criar mesa nova')
}
export async function resumeTable(page: Page, code?: string) {
  await page.click('[data-role=mestre]')
  if (code) await page.fill('.resume input', code)
  await page.click("button:has-text('Retomar')")
}
export async function goDirect(page: Page) {
  if ((await page.locator('.conn b').innerText()) !== 'direta pela internet') await page.locator('.conn button').click()
}

// Mestre cria a mesa numa aba (no sistema escolhido), jogador entra com o código em outra
// dice3d: dados 3D (B-17) ligados. Desligados por padrão: as rolagens aparecem no chat na hora
// e os cenários antigos não esperam animação. O cenário dos dados 3D liga.
// musicFake: player falso do YouTube (B-04) nas duas abas; playerFake: o mesmo só no jogador (sobrepõe)
// playerSkew: adianta o relógio do jogador em ms (testa o acerto de relógio da música)
interface PairOpts { slowDb?: boolean; system?: string; dice3d?: boolean; bigSheet?: boolean; musicFake?: object; playerFake?: object; playerSkew?: number }
export async function openPair(browser: Browser, { slowDb = false, system = 'Tower Uno', dice3d = false, bigSheet = true, musicFake, playerFake, playerSkew = 0 }: PairOpts = {}): Promise<Pair> {
  const ctx = await browser.newContext()
  const host = await ctx.newPage(), player = await ctx.newPage()
  if (musicFake) await host.addInitScript(f => { (globalThis as unknown as { __mesaMusicFake: object }).__mesaMusicFake = f }, musicFake)
  if (musicFake || playerFake) await player.addInitScript(f => { (globalThis as unknown as { __mesaMusicFake: object }).__mesaMusicFake = f }, playerFake ?? musicFake ?? {})
  if (playerSkew) await player.addInitScript(off => { const real = Date.now.bind(Date); Date.now = () => real() + off }, playerSkew)
  const errors: string[] = []
  for (const [n, pg] of [['mestre', host], ['jogador', player]] as const) pg.on('pageerror', e => errors.push(`${n}: ${e.message}`))
  await host.goto('./')
  await host.evaluate(() => localStorage.clear())
  // ficha grande e centralizada: os cenários da ficha conferem o arranjo largo das páginas. bigSheet: false abre no lugar padrão (B-59)
  if (bigSheet) await host.evaluate(() => { for (const k of ['mesa-sheet-rect', 'mesa-sheet-rect-dnd', 'mesa-sheet-rect-tower']) localStorage.setItem(k, JSON.stringify({ x: 150, y: 40, w: 980, h: 720 })) })
  if (!dice3d) await host.evaluate(() => localStorage.setItem('mesa-dice3d', '0'))
  if (slowDb) await host.evaluate(() => localStorage.setItem('mesa-test-nosnap', '1'))
  await createTable(host, 'Mestre', system)
  await host.waitForSelector('.code-pill b')
  const code = await host.locator('.code-pill b').innerText()
  // a mesa nova já está salva (o jogador lê dali ao entrar)
  await until(() => host.evaluate(c => localStorage.getItem('mesa-db:mesas/' + c) !== null, code))
  await player.goto('./#' + code)
  await player.fill('.field input', 'Ana')
  await player.click("button:has-text('Entrar')")
  await player.waitForSelector('.tag')
  // os dois se veem na lista de pessoas e estão na mesma versão da mesa
  await until(async () => (await host.locator('.people li').count()) === 2 && (await player.locator('.people li').count()) === 2)
  await synced(host, player)
  return { ctx, host, player, code, errors }
}

export interface RollRead {
  total: number
  bonus: number
  values: [number, number][] // [lados, valor]
  who: string
}

// lê uma rolagem do chat pelos atributos data-* (última, ou a de índice nth)
export async function readResult(page: Page, nth = -1): Promise<RollRead> {
  const entries = page.locator('.panel.chat .log li.entry')
  const n = await entries.count()
  const el = entries.nth(nth === -1 ? n - 1 : nth)
  const values = ((await el.getAttribute('data-values')) ?? '').split(',').map(x => x.split(':').map(Number) as [number, number])
  return {
    total: Number(await el.getAttribute('data-total')),
    bonus: Number(await el.getAttribute('data-bonus')),
    values,
    who: await el.locator('.who').innerText(),
  }
}

// a lista do combate abre no lugar da fila de turnos (computador)
export async function openTurns(page: Page) {
  if (await page.locator('.turns-open').count()) await page.locator('.turns-open').click()
}

// abre a janela dos dados e escolhe; rollDice também rola. Depois de rolar ela fecha e volta pro começo (B-58)
export async function pickDice(chat: Locator, ...sides: number[]) {
  if ((await chat.locator('.dice-open').getAttribute('aria-expanded')) === 'false') await chat.locator('.dice-open').click()
  for (const s of sides) await chat.locator(`[aria-label="Adicionar d${s}"]`).click()
}
export async function rollDice(chat: Locator, ...sides: number[]) {
  await pickDice(chat, ...sides)
  await chat.locator("button:has-text('Rolar')").click()
}

// estado salvo (modo local), como a primeira mesa vista por dentro: o que é da sessão + o que é dessa mesa (B-36).
// boards continua junto, pra quem quiser olhar as outras mesas
export async function savedState(page: Page): Promise<Record<string, unknown> & { rev: number; sheets: Record<string, Record<string, unknown>> }> {
  return page.evaluate(() => { const s = JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1)) ?? 'null'); return s && { ...s, ...s.boards?.[0] } })
}

// ficha de um token na mesa salva (modo local), só com os campos que os testes leem
export interface SavedSheet {
  alignment?: string
  attrs?: { name: string; value: number }[]
  weapons?: { name: string; attack: string }[]
  skills?: { name: string; damage: string }[]
  items?: { name: string; desc: string }[]
}
export async function savedSheet(page: Page, tokenId: string): Promise<SavedSheet> {
  return ((await savedState(page))?.sheets?.[tokenId] ?? {}) as SavedSheet
}

// clica no token (pela etiqueta) e abre a ficha dele
// clica no token até o painel dele abrir. Logo depois de entrar ou trocar de mesa a etiqueta aparece antes de a cena 3D
// aceitar clique, e em máquina lenta o primeiro clique se perde (B-52)
export async function openToken(page: Page, name: string) {
  const open = async () => (await page.locator('.token-card input.name').evaluateAll(l => l.map(e => (e as HTMLInputElement).value))).includes(name)
  for (let i = 0; i < 4; i++) {
    // o cartão de outro token pode estar em cima deste
    if (await page.locator('.token-card').count()) await page.locator('.token-card .x').click()
    await steady(page, name)
    const [x, y] = await tagPos(page, name)
    await page.mouse.click(x + 52, y + 100)
    // o cartão nasce invisível e só aparece no desenho seguinte da cena: antes disso não aceita foco nem texto
    if (await until(async () => await open() && await page.locator('.token-card').isVisible(), 8000)) return
  }
  throw new Error(`o painel de ${name} não abriu`)
}

export async function openSheet(page: Page, name: string) {
  await openToken(page, name)
  await page.waitForSelector('.open-sheet')
  await page.click('.open-sheet')
  await page.waitForSelector('.sheet')
}

// digita num campo da ficha como uma pessoa (tecla por tecla) e sai do campo
// last: usa o último elemento que bate com o seletor (ex: item que acabou de entrar no fim da lista)
export async function typeInto(page: Page, selector: string, text: string, { clear = true, delay = 25, last = false } = {}) {
  const el = last ? page.locator(selector).last() : page.locator(selector).first()
  await el.click()
  if (clear) { await el.press('ControlOrMeta+a'); await el.press('Backspace') }
  await el.pressSequentially(text, { delay })
  await el.blur()
}

// ponto da mesa -> ponto da tela, com a câmera inicial (posição 0, 11, 19 olhando pro centro, fov 45)
export async function projector(page: Page) {
  const b = (await page.locator('.stage').boundingBox())!
  const c = { x: 0, y: 11, z: 19 }, L = Math.hypot(c.y, c.z), f = { y: -c.y / L, z: -c.z / L }, k = b.height / 2 / Math.tan(Math.PI / 8)
  return (x: number, z: number, y = 0): [number, number] => {
    const dy = y - c.y, dz = z - c.z
    const depth = dy * f.y + dz * f.z, up = dy * -f.z + dz * f.y
    return [b.x + b.width / 2 + (x * k) / depth, b.y + b.height / 2 - (up * k) / depth]
  }
}
