// Testes do tamanho do mapa de imagem (B-63): contas sem navegador, e mestre e jogador com imagens de verdade,
// conferindo pelos pixels da tela se a imagem e a grade ocupam a área que deviam.
import { test, type Page } from '@playwright/test'
import path from 'node:path'
import { applyAction } from '../src/table/actions'
import { clampCols, colsRange, defaultCols, mapCells, viewScale } from '../src/table/mapSize'
import { canDo } from '../src/table/permissions'
import { defaultState } from '../src/table/state'
import { parseState } from '../src/table/validate'
import type { MapState } from '../src/table/types'
import { check, openPair, OUT, results, synced, textOf, until } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

const img = (w: number, h: number, cols?: number): MapState => ({ kind: 'image', src: { id: 'blob:x', enc: 'raw' }, name: 'x', scale: 1, px: { w, h }, cols })
const size = (m: MapState) => { const c = mapCells(m); return `${c.cols}x${c.rows}` }

test('mapa de imagem: contas (sem navegador)', () => {
  check('imagem nova: 24 no lado maior', size(img(3000, 2000)) === '24x16' && size(img(2000, 3000)) === '16x24' && size(img(900, 900)) === '24x24')
  check('a altura sai da proporção', size(img(3000, 2000, 60)) === '60x40' && size(img(3000, 2000, 25)) === '25x17')
  check('limite de 8 a 100 vale no lado maior', clampCols({ w: 3000, h: 2000 }, 999) === 100 && clampCols({ w: 3000, h: 2000 }, 1) === 8 && size(img(1000, 2000, 999)) === '50x100' && size(img(1000, 2000, 1)) === '4x8')
  check('largura que não é número cai no mínimo', clampCols({ w: 100, h: 100 }, NaN) === 8)
  let bad = ''
  for (const [w, h] of [[4096, 10], [10, 4096], [4096, 4095], [1, 1], [777, 4096]]) for (let c = -5; c < 130; c++) {
    const { cols, rows } = mapCells(img(w, h, c)), [min, max] = colsRange({ w, h })
    if (![cols, rows].every(n => Number.isInteger(n) && n >= 1 && n <= 100) || min > max) bad = `${w}x${h} ${c}`
  }
  check('qualquer imagem dá quadrados inteiros de 1 a 100', !bad, bad)
  check('mesa salva antes, .glb e exemplo ficam com 24', size({ kind: 'image', src: { id: 'blob:x', enc: 'raw' }, name: 'x', scale: 1 }) === '24x24' && size({ kind: 'placeholder', scale: 1 }) === '24x24')
  check('câmera e luz só crescem', viewScale(img(100, 100, 8)) === 1 && viewScale(img(100, 100, 96)) === 4)
  const s = { ...defaultState(), map: img(3000, 2000, defaultCols({ w: 3000, h: 2000 })) }
  const s2 = applyAction(s, { type: 'setMapCols', cols: 500 })
  check('ação muda e respeita o limite', s2.map.kind === 'image' && s2.map.cols === 100 && applyAction(s2, { type: 'setMapCols', cols: 100 }) === s2)
  const d = defaultState()
  check('fora de mapa de imagem não faz nada', applyAction(d, { type: 'setMapCols', cols: 50 }) === d)
  check('só o mestre muda', canDo('mestre', { type: 'setMapCols', cols: 50 }, s) && !canDo('jogador', { type: 'setMapCols', cols: 50 }, s))
  const back = parseState(JSON.parse(JSON.stringify(s2)))
  check('o tamanho passa na conferência do jogador', !!back && size(back.map) === '100x67')
  check('tamanho absurdo é recusado', !parseState({ ...s2, map: { ...s2.map, cols: 1e6 } }))
})

// imagem toda magenta, w x h
const picture = async (page: Page, w: number, h: number, type = 'image/png') => {
  const url = await page.evaluate(([w, h, type]) => {
    const c = document.createElement('canvas'); c.width = w as number; c.height = h as number
    const g = c.getContext('2d')!; g.fillStyle = '#ff00ff'; g.fillRect(0, 0, c.width, c.height)
    return c.toDataURL(type as string)
  }, [w, h, type] as const)
  return { name: `mapa.${type.split('/')[1]}`, mimeType: type, buffer: Buffer.from(url.split(',')[1], 'base64') }
}
const mapOf = (page: Page) => page.evaluate(() => (globalThis as unknown as { __mesaNet: { state: { map: MapState } } }).__mesaNet.state.map)

// área da mesa coberta pela imagem, em quadrados, vista de cima (só a cena aparece): [x0, x1, z0, z1]
async function seen(page: Page, k: number, file: string) {
  await page.click("button:has-text('De cima')")
  const style = await page.addStyleTag({ content: '.app > :not(.stage), .stage > :not(:has(canvas)):not(canvas), .labels, .tag { visibility: hidden !important }' })
  await page.waitForTimeout(1500) // a câmera desacelera sozinha
  const b = (await page.locator('.stage').boundingBox())!
  const shot = (await page.screenshot({ path: path.join(OUT, file) })).toString('base64')
  await style.evaluate(e => (e as Element).remove())
  const px = await page.evaluate(async data => {
    const i = new Image(); i.src = 'data:image/png;base64,' + data; await i.decode()
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height
    const g = c.getContext('2d')!; g.drawImage(i, 0, 0)
    const d = g.getImageData(0, 0, i.width, i.height).data
    const cols = new Uint32Array(i.width), rows = new Uint32Array(i.height)
    for (let y = 0; y < i.height; y++) for (let x = 0; x < i.width; x++) {
      const p = (y * i.width + x) * 4
      if (d[p] > 90 && d[p + 2] > 90 && d[p + 1] < d[p] * 0.55) { cols[x]++; rows[y]++ }
    }
    const ends = (a: Uint32Array) => { const on = [...a.keys()].filter(n => a[n] > 40); return [on[0], on[on.length - 1] + 1] }
    return [...ends(cols), ...ends(rows)]
  }, shot)
  const unit = b.height / 2 / (30 * k * Math.tan(Math.PI / 8)), cx = b.x + b.width / 2, cy = b.y + b.height / 2
  return [(px[0] - cx) / unit, (px[1] - cx) / unit, (px[2] - cy) / unit, (px[3] - cy) / unit]
}
const near = (a: number[], b: number[], tol: number) => a.every((v, i) => Math.abs(v - b[i]) < tol)
const show = (a: number[]) => a.map(v => v.toFixed(2)).join(' ')

test('mapa de imagem: a área segue a imagem, no mestre e no jogador', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const file = host.locator('input[type=file][accept="image/*"]').first()
  const field = host.locator('.map-cols')
  check('sem imagem não tem campo de tamanho', await field.count() === 0)

  await file.setInputFiles(await picture(host, 1500, 1000))
  check('campo aparece com 24', await until(async () => await field.count() === 1 && await field.inputValue() === '24'))
  await synced(host, player)
  let a = await seen(host, 1, 'mapa_24_mestre.png')
  check('imagem deitada ocupa 24 x 16', near(a, [-12, 12, -8, 8], 0.3), show(a))
  a = await seen(player, 1, 'mapa_24_jogador.png')
  check('no jogador também', near(a, [-12, 12, -8, 8], 0.3), show(a))

  // tamanho ímpar: a borda tem que cair numa linha da grade
  await field.fill('27'); await field.press('Enter')
  check('27 de largura chega no jogador', await until(async () => size(await mapOf(player)) === '27x18'), size(await mapOf(player)))
  a = await seen(player, 27 / 24, 'mapa_27_jogador.png')
  check('imagem ímpar vai de -13 a 14', near(a, [-13, 14, -9, 9], 0.3), show(a))

  // mapa grande: aparece inteiro e com aviso de nitidez
  await field.fill('100'); await field.press('Enter')
  check('100 de largura chega no jogador', await until(async () => size(await mapOf(player)) === '100x67'), size(await mapOf(player)))
  a = await seen(player, 100 / 24, 'mapa_100_jogador.png')
  check('mapa de 100 aparece inteiro e claro', near(a, [-50, 50, -33, 34], 1), show(a))
  check('avisa que a imagem fica borrada', await host.locator('.map-blur').count() === 1 && (await textOf(host.locator('.map-info'))).includes('100 x 67'))
  await host.screenshot({ path: path.join(OUT, 'mapa_painel.png') })
  await player.click("button:has-text('Perspectiva')")
  await player.waitForTimeout(800) // só pro print
  await player.screenshot({ path: path.join(OUT, 'mapa_100_perspectiva.png') })

  await field.fill('5000'); await field.press('Enter')
  check('passou do limite: o campo volta pra 100', await until(async () => await field.inputValue() === '100'))
  await field.fill(''); await field.press('Tab')
  check('campo vazio volta pro valor da mesa', await field.inputValue() === '100')

  // imagem em pé, maior que 4096, em PNG
  await file.setInputFiles(await picture(host, 2500, 5000))
  await until(async () => { const m = await mapOf(player); return m.kind === 'image' && m.px?.h === 4096 }, 15000)
  const m = await mapOf(player)
  check('PNG grande é aceito e reduzido pra 4096', m.kind === 'image' && m.px?.w === 2048 && m.px.h === 4096 && size(m) === '12x24', JSON.stringify(m))
  const kind = m.kind === 'image' ? await host.evaluate(async u => (await (await fetch(u)).blob()).type, m.src.id) : ''
  check('guardado em JPEG', kind === 'image/jpeg', kind)
  a = await seen(player, 1, 'mapa_empe_jogador.png')
  check('imagem em pé ocupa 12 x 24', near(a, [-6, 6, -12, 12], 0.3), show(a))

  await file.setInputFiles({ name: 'foto.heic', mimeType: 'image/heic', buffer: Buffer.from('nada') })
  check('arquivo que não abre dá aviso claro', await until(async () => (await host.locator('body').innerText()).includes('Não consegui abrir essa imagem')))
  check('e o mapa continua o mesmo', size(await mapOf(host)) === '12x24' && (await mapOf(host)).name === 'mapa.png')
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
