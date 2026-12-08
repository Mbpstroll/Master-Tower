// Ajudantes dos testes: abrir mestre + jogador, ler etiquetas, arrastar tokens e registrar verificações.
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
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

type Point = [number, number]

export async function tagPos(page: Page, name: string): Promise<Point> {
  const b = await page.locator('.tag', { hasText: name }).first().boundingBox()
  if (!b) throw new Error(`etiqueta ${name} não encontrada`)
  return [Math.round(b.x), Math.round(b.y)]
}

export async function tagText(page: Page, name: string): Promise<string[]> {
  return (await page.locator('.tag', { hasText: name }).first().innerText()).split('\n')
}

// texto da barra de vida na etiqueta do token (as barras extras da ficha vêm antes dela)
export async function hpText(page: Page, name: string): Promise<string> {
  return page.locator('.tag', { hasText: name }).first().locator('.bar.hp').innerText()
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

// estado salvo da mesa (modo local), lido do localStorage da aba
export async function savedTokens(page: Page): Promise<{ id: string; name: string; x: number; z: number }[]> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1)) ?? 'null')?.tokens ?? [])
}

export interface Pair {
  ctx: BrowserContext
  host: Page
  player: Page
  code: string
  errors: string[]
}

// Mestre cria a mesa numa aba (no sistema escolhido), jogador entra com o código em outra
// dice3d: dados 3D (B-17) ligados. Desligados por padrão: as rolagens aparecem no chat na hora
// e os cenários antigos não esperam animação. O cenário dos dados 3D liga.
export async function openPair(browser: Browser, { slowDb = false, system = 'Livre', dice3d = false } = {}): Promise<Pair> {
  const ctx = await browser.newContext()
  const host = await ctx.newPage(), player = await ctx.newPage()
  const errors: string[] = []
  for (const [n, pg] of [['mestre', host], ['jogador', player]] as const) pg.on('pageerror', e => errors.push(`${n}: ${e.message}`))
  await host.goto('./')
  await host.evaluate(() => localStorage.clear())
  if (!dice3d) await host.evaluate(() => localStorage.setItem('mesa-dice3d', '0'))
  if (slowDb) await host.evaluate(() => localStorage.setItem('mesa-test-nosnap', '1'))
  await host.waitForTimeout(300)
  await host.fill('.field input', 'Mestre')
  await host.locator('.system-opt', { hasText: system }).click()
  await host.click('text=Criar mesa nova')
  await host.waitForSelector('.code-pill b')
  await host.waitForTimeout(1500)
  const code = await host.locator('.code-pill b').innerText()
  await player.goto('./#' + code)
  await player.waitForTimeout(300)
  await player.fill('.field input', 'Ana')
  await player.click("button:has-text('Entrar')")
  await player.waitForSelector('.tag')
  await player.waitForTimeout(1500)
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

// estado inteiro salvo da mesa (modo local)
export async function savedState(page: Page): Promise<Record<string, unknown> & { rev: number; sheets: Record<string, Record<string, unknown>> }> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1)) ?? 'null'))
}

// clica no token (pela etiqueta) e abre a ficha dele
export async function openSheet(page: Page, name: string) {
  const [x, y] = await tagPos(page, name)
  await page.mouse.click(x + 52, y + 100)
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
