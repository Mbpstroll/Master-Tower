// Testes do Ctrl+Z do cenário (B-69): regras sem navegador e um cenário com mestre e jogador.
import path from 'node:path'
import { test, type Page } from '@playwright/test'
import { PLAIN } from '../src/table/openings'
import { canDoSession } from '../src/table/permissions'
import { applySession, boardOf, defaultSession } from '../src/table/session'
import { MAX_STEPS, record, takeStep, type History } from '../src/table/undo'
import type { Action, SessionState } from '../src/table/types'
import { check, openPair, OUT, projector, results, until } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

test('desfazer: regras (sem navegador)', () => {
  let s: SessionState = defaultSession(), h: History = {}, now = 0
  const start = () => { s = defaultSession(); h = {}; now = 0 }
  const run = (a: Action, dt = 5000) => { now += dt; const n = applySession(s, a); if (n !== s) h = record(h, s, n, a, now); s = n }
  const step = (dir: 'undo' | 'redo', b = 'm1') => { const r = takeStep(h, b, dir); if (!r) return false; h = r.history; s = applySession(s, { type: 'restore', b, set: r.set }); return true }
  const pic = (b = 'm1') => { const { walls, openings, floors, assets, map } = boardOf(s, b)!; return JSON.stringify([walls, openings, floors, assets, map]) }
  const wall = (z: number): Action => ({ type: 'addWalls', walls: [{ d: 'x', x: 0, z, len: 4, y: 0, h: 1.6, color: '#8c8276' }] })
  const at = { d: 'x' as const, x: 1, z: 0 }
  const door = (o: { open?: boolean }) => boardOf(s, 'm1')!.openings.some(p => p.kind === 'door' && p.open === !!o.open)

  // uma sequência com tudo: volta passo a passo até o começo e refaz até o fim
  start()
  const all: Action[] = [wall(0), { type: 'putOpening', at, kind: 'door', look: PLAIN, over: null }, { type: 'moveOpening', from: at, to: { ...at, x: 2 } },
    { type: 'addFloors', floors: [{ x: 0, z: 0, w: 3, l: 3, h: 1, color: '#8c8276' }] }, { type: 'eraseFloors', rects: [{ x: 1, z: 1, w: 1, l: 1 }] },
    { type: 'addAsset', id: 'n1', kind: 'crate', name: 'Caixa' }, { type: 'moveAsset', id: 'a1', pos: { x: 3.5, y: 0, z: 3.5 } }, { type: 'patchAsset', id: 'a1', patch: { rot: 1 } },
    { type: 'remove', kind: 'asset', id: 'a2' }, { type: 'setMap', map: { kind: 'image', src: { id: 'a'.repeat(64), enc: 'raw' }, name: 'm', scale: 1, px: { w: 200, h: 100 }, cols: 40 } },
    { type: 'setMapCols', cols: 60 }, { type: 'clearWalls' }]
  const pics = [pic()]
  for (const a of all) { run(a); pics.push(pic()) }
  check('cada mudança é um passo', new Set(pics).size === all.length + 1 && h.m1.past.length === all.length)
  let ok = true
  for (let i = all.length - 1; i >= 0; i--) ok = step('undo') && pic() === pics[i] && ok
  check('desfazer volta passo a passo até o começo', ok && !step('undo'))
  for (let i = 1; i <= all.length; i++) ok = step('redo') && pic() === pics[i] && ok
  check('refazer vai até o fim', ok && !step('redo'))
  step('undo'); run(wall(7))
  check('mudança nova depois de desfazer apaga o refazer', !step('redo'))

  // um gesto = um passo
  start()
  run({ type: 'moveAsset', id: 'a1', pos: { x: 1.5, y: 0, z: 1.5 } }); run({ type: 'moveAsset', id: 'a2', pos: { x: 2.5, y: 0, z: 1.5 } }, 1)
  check('grupo movido junto é um passo só', h.m1.past.length === 1 && step('undo') && pic() === pics[0])
  start()
  for (const scale of [1.1, 1.5, 2]) run({ type: 'patchAsset', id: 'a1', patch: { scale } }, 60)
  run({ type: 'patchAsset', id: 'a1', patch: { rot: 1 } }, 60); run({ type: 'patchAsset', id: 'a1', patch: { rot: 2 } }, 60)
  check('arrastar o tamanho é um passo; cada giro é o seu', h.m1.past.length === 3)

  // jogo não entra, e desfazer não mexe nele
  start(); run(wall(0)); run({ type: 'putOpening', at, kind: 'door', look: PLAIN, over: null }); run(wall(5))
  run({ type: 'setDoor', at, open: true }); run({ type: 'moveToken', id: 't1', pos: { x: 8.5, y: 0, z: 8.5 } }); run({ type: 'patchToken', id: 't1', patch: { hp: 3 } })
  run({ type: 'fogOn', on: true }); run({ type: 'remove', kind: 'token', id: 't5' })
  check('token, porta e névoa não viram passo', h.m1.past.length === 3)
  step('undo')
  const t1 = boardOf(s, 'm1')!.tokens.find(t => t.id === 't1')!
  check('desfazer a parede não fecha a porta aberta depois, nem mexe em token e névoa', door({ open: true }) && t1.hp === 3 && t1.x === 8.5 && boardOf(s, 'm1')!.fog.on)

  // por mesa, limite e permissão
  start(); run({ type: 'addBoard', id: 'm2', name: '' }); run(wall(0)); run({ ...wall(3), b: 'm2' } as Action)
  const m1 = pic()
  check('cada mesa tem o próprio histórico', step('undo', 'm2') && !step('undo', 'm2') && pic() === m1 && step('undo'))
  start()
  for (let i = 0; i < MAX_STEPS + 5; i++) run({ type: 'patchAsset', id: 'a1', patch: { rot: i + 1 } })
  check(`guarda no máximo ${MAX_STEPS} passos`, h.m1.past.length === MAX_STEPS)
  check('jogador não pode mandar restaurar', !canDoSession('jogador', { type: 'restore', set: { walls: [] } }, s))
})

test('desfazer: mestre com teclado e botões, jogador vendo (B-69)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const at = await projector(host)
  const walls = (p: Page) => p.locator('.stage').getAttribute('data-walls')
  const both = (n: number) => until(async () => (await walls(host)) === String(n) && (await walls(player)) === String(n))
  const undo = host.locator('.undo-btn.undo'), redo = host.locator('.undo-btn.redo')
  check('só o mestre tem os botões, e eles começam apagados', (await player.locator('.undo-btn').count()) === 0 && await undo.isDisabled() && await redo.isDisabled())
  const line = async (z: number) => { await host.mouse.move(...at(-3, z)); await host.mouse.down(); await host.mouse.move(...at(1, z), { steps: 6 }); await host.mouse.up() }
  await host.keyboard.press('w')
  await line(1); await both(4)
  await line(3); await both(8)
  await host.screenshot({ path: path.join(OUT, 'desfazer.png') })
  await host.keyboard.press('Control+z')
  check('Ctrl+Z tira a última parede, pros dois', await both(4))
  await host.keyboard.press('Control+z')
  check('de novo tira a primeira', await both(0) && await undo.isDisabled())
  await host.keyboard.press('Control+Shift+Z')
  check('Ctrl+Shift+Z refaz', await both(4))
  await host.keyboard.press('Control+y')
  check('Ctrl+Y também', await both(8) && await redo.isDisabled())
  await undo.click()
  check('o botão desfaz', await both(4))
  await player.keyboard.press('Control+z')
  await host.locator('.panel.left input[type=text], .panel.left input:not([type])').first().click()
  await host.keyboard.press('Control+z')
  await host.waitForTimeout(800) // fixa de propósito: prova que NADA mudou
  check('jogador não desfaz, e dentro de um campo de texto o Ctrl+Z é do texto', (await walls(host)) === '4' && (await walls(player)) === '4')
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
