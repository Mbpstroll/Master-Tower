// Música (B-04): uma faixa por vez, igual pra todos, pela hora do mestre.
// O YouTube de verdade não abre no ambiente de testes: aqui ele é o player falso (src/features/music/fake.ts),
// que carrega, toca pelo relógio da página e para no fim como o de verdade. O arquivo de áudio é de verdade.
import { test, type Page } from '@playwright/test'
import path from 'node:path'
import { check, FIXTURES, openPair, OUT, results, savedState, until, verOf, openSound } from './helpers'
import { musicTarget } from '../src/features/music/sync'
import { parseYouTube } from '../src/features/music/youtube'
import type { Music } from '../src/table/types'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

type Net = { __mesaNet: { clock?: number; emit: (t: string, d: unknown) => void } }
const sec = (p: Page) => p.locator('section.music')
const status = (p: Page) => sec(p).getAttribute('data-status')
const time = async (p: Page) => Number(await sec(p).getAttribute('data-time'))
// tempo das duas telas lido junto, pra comparar
const both = async (a: Page, b: Page) => { const [x, y] = await Promise.all([time(a), time(b)]); return { a: x, b: y, diff: Math.abs(x - y) } }
// clica num ponto da barra da música (0 a 1)
async function seekTo(p: Page, frac: number) {
  const input = sec(p).locator('.music-seek input')
  await until(async () => !(await input.isDisabled())) // a barra só funciona depois que o player sabe a duração
  // clique conferido pelo Playwright (espera a barra parar e garante que o clique cai nela), não por coordenada solta
  const bb = (await input.boundingBox())!
  await input.click({ position: { x: 8 + (bb.width - 16) * frac, y: bb.height / 2 } })
}

test('música: contas e links (sem navegador)', () => {
  const m: Music = { src: { kind: 'yt', id: 'dQw4w9WgXcQ' }, name: 'x', by: 'Ana', playing: true, pos: 10, at: 1000, loop: false }
  check('tocando: anda com a hora do mestre', musicTarget(m, 6000, 60).pos === 15)
  check('pausada: fica parada', musicTarget({ ...m, playing: false }, 60000, 60).pos === 10)
  const end = musicTarget(m, 1000 + 55_000, 60)
  check('passou do fim: terminou e para', end.ended && !end.playing && end.pos === 60)
  const lp = musicTarget({ ...m, loop: true }, 1000 + 55_000, 60)
  check('com repetir: volta pro começo', !lp.ended && lp.playing && Math.abs(lp.pos - 5) < 1e-9)
  check('sem saber a duração: só anda', musicTarget(m, 1000 + 55_000, null).pos === 65)
  const ok = ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtu.be/dQw4w9WgXcQ?t=42', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=x',
    'https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ']
  check('links do YouTube viram o id', ok.every(u => parseYouTube(u) === 'dQw4w9WgXcQ'), ok.map(parseYouTube).join(' '))
  const bad = ['https://vimeo.com/123', 'https://www.youtube.com/watch?v=curto', 'olá', 'https://evil.com/watch?v=dQw4w9WgXcQ']
  check('outros links não passam', bad.every(u => parseYouTube(u) === null), bad.map(parseYouTube).join(' '))
})

test('música: YouTube e arquivo entre mestre e jogador (B-04)', async ({ browser }) => {
  // o relógio do jogador adiantado 1 min: a música dele tem que bater mesmo assim
  const { ctx, host, player, code, errors } = await openPair(browser, { musicFake: { dur: 60, loadMs: 300 }, playerSkew: 60_000 })
  check('começa sem música', (await status(host)) === 'none' && (await status(player)) === 'none')

  await openSound(host); await openSound(player)
  // jogador cola um link que não é do YouTube, depois um que é
  await sec(player).locator('.music-link input').fill('https://vimeo.com/123')
  await sec(player).locator('.music-link button').click()
  check('link errado avisa e não toca', await until(async () => (await sec(player).locator('.note.warn').count()) === 1) && (await status(host)) === 'none')
  await sec(player).locator('.music-link input').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  await sec(player).locator('.music-link button').click()
  check('a música do jogador toca pros dois', await until(async () => (await status(host)) === 'playing' && (await status(player)) === 'playing'))
  check('topo mostra a faixa e quem colocou', (await host.locator('.music-pill').innerText()).includes('Faixa de teste · Ana'), await host.locator('.music-pill').innerText())
  const m0 = (await savedState(host)).music as Music | null
  check('mesa guarda a música com o nome de quem colocou', m0?.by === 'Ana' && m0.src.kind === 'yt' && m0.playing === true, JSON.stringify(m0))

  // acerto de relógio: o jogador descobre que está 1 min adiantado
  const off = await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.clock ?? 0)
  check('jogador acerta o relógio com o do mestre', Math.abs(off + 60_000) < 300, `${Math.round(off)} ms`)
  const s1 = await both(host, player)
  check('mesmo ponto da música nas duas telas', s1.diff < 1, `mestre ${s1.a} jogador ${s1.b}`)

  // mestre pausa: os dois param no mesmo ponto
  await sec(host).locator('.music-pause').click()
  check('pausar para pros dois', await until(async () => (await status(host)) === 'paused' && (await status(player)) === 'paused'))
  const p1 = await both(host, player)
  await player.waitForTimeout(1000) // fixa de propósito: prova que a música NÃO anda pausada
  const p2 = await both(host, player)
  check('pausada fica parada e igual', p1.diff < 0.6 && Math.abs(p2.a - p1.a) < 0.2 && Math.abs(p2.b - p1.b) < 0.2, `${JSON.stringify(p1)} -> ${JSON.stringify(p2)}`)

  // arrastar a barra e soltar fora dela: pula uma vez só, no ponto onde soltou (uns 10 s)
  const bar = sec(player).locator('.music-seek input')
  const bb = (await bar.boundingBox())!
  const yMid = bb.y + bb.height / 2
  await player.mouse.move(bb.x + 8 + (bb.width - 16) * (p2.b / 60), yMid)
  await player.mouse.down()
  await player.mouse.move(bb.x + bb.width * 0.4, yMid, { steps: 4 })
  await player.mouse.move(bb.x + 8 + (bb.width - 16) / 6, yMid, { steps: 4 })
  await player.mouse.move(bb.x + 8 + (bb.width - 16) / 6, yMid + 80, { steps: 2 })
  await player.mouse.up()
  check('arrastar e soltar fora da barra pula pros dois', await until(async () => { const t = await both(host, player); return t.a > 7 && t.a < 13 && t.diff < 0.6 }), JSON.stringify(await both(host, player)))
  // teclado: cada seta pula 1 s
  const k0 = await time(host)
  await bar.focus()
  for (let i = 0; i < 3; i++) await player.keyboard.press('ArrowRight')
  check('setas do teclado pulam pros dois', await until(async () => { const t = await both(host, player); return Math.abs(t.a - (Math.round(k0) + 3)) < 0.6 && t.diff < 0.6 }), `${k0} -> ${JSON.stringify(await both(host, player))}`)

  // jogador pula pra 2/3 da faixa (uns 40 s) e toca
  await seekTo(player, 2 / 3)
  check('pular leva os dois pro mesmo ponto', await until(async () => { const t = await both(host, player); return t.a > 35 && t.a < 45 && t.diff < 0.6 }), JSON.stringify(await both(host, player)))
  await sec(player).locator('.music-play').click()
  check('tocar de novo toca pros dois', await until(async () => (await status(host)) === 'playing' && (await status(player)) === 'playing'))

  // fim da faixa: para pros dois (sem repetir)
  await seekTo(host, 0.97)
  // o clique na barra pulou mesmo pro fim (se falhar aqui, o problema é o pulo, não o fim da faixa)
  check('pular pro fim leva os dois pra perto do fim', await until(async () => (await time(host)) > 55 && (await time(player)) > 55, 5000),
    `${JSON.stringify(await both(host, player))} mesa: ${JSON.stringify((await savedState(host)).music)}`)
  check('quando acaba, para pros dois', await until(async () => (await status(host)) === 'ended' && (await status(player)) === 'ended', 10_000))
  check('topo some quando a música acaba', (await host.locator('.music-pill').count()) === 0)
  // repetir: liga e a faixa volta a tocar do começo
  await sec(host).locator('.music-loop').click()
  check('repetir liga pros dois', await until(async () => (await sec(player).getAttribute('data-loop')) === '1'))
  check('com repetir, a faixa volta do começo nos dois', await until(async () => {
    const t = await both(host, player)
    return (await status(host)) === 'playing' && (await status(player)) === 'playing' && t.a < 10 && t.diff < 1
  }), JSON.stringify(await both(host, player)))
  await sec(host).locator('.music-loop').click()
  check('repetir desliga', await until(async () => (await sec(player).getAttribute('data-loop')) === '0'))

  // volume: só desta pessoa, não muda a mesa
  const rev0 = await verOf(host) // a versão na tela, e não a do banco, que grava um pouco depois
  await sec(player).locator('.music-vol input').fill('30')
  await player.locator('.music-pill .music-mute').click()
  await player.waitForTimeout(800) // fixa de propósito: prova que mexer no volume NÃO vira mudança na mesa
  check('volume não vai pra mesa', (await verOf(host)) === rev0)
  check('volume fica lembrado no navegador', await player.evaluate(() => localStorage.getItem('mesa-music-vol') === '30' && localStorage.getItem('mesa-music-mute') === '1'))
  await player.locator('.music-pill .music-mute').click()

  // jogador não coloca arquivo: nem botão, nem pedido forjado
  check('jogador não tem botão de arquivo', (await sec(player).locator('button', { hasText: 'Arquivo de áudio' }).count()) === 0)
  await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.emit('music', { m: { op: 'set', src: { kind: 'file', src: { id: 'AAAAAAAAAAAAAAAAAAAA', enc: 'raw' } }, name: 'forjada' } }))
  await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.emit('music', { m: { op: 'seek', pos: 1 } }))
  // os pedidos chegam na ordem: quando o pulo (permitido) entrou, o arquivo forjado já foi tratado
  await until(async () => (await time(host)) < 5)
  const mf = (await savedState(host)).music as Music | null
  check('mestre ignora arquivo mandado por jogador', mf?.src.kind === 'yt' && mf.name !== 'forjada', JSON.stringify(mf?.src))

  // mestre coloca um arquivo de áudio de verdade (20 s)
  await sec(host).locator('input[type=file]').setInputFiles(path.join(FIXTURES, 'musica.wav'))
  // espera o arquivo (20 s) tocar nos dois: antes disso o vídeo anterior também estava "tocando"
  check('arquivo do mestre toca pros dois', await until(async () => (await status(host)) === 'playing' && (await status(player)) === 'playing'
    && (await sec(host).getAttribute('data-dur')) === '20.0' && (await sec(player).getAttribute('data-dur')) === '20.0', 15_000),
    `${await status(host)} / ${await status(player)} ${(await sec(player).locator('.music-err').allInnerTexts()).join(' ')}`)
  check('arquivo tem a duração certa', Math.abs(Number(await sec(player).getAttribute('data-dur')) - 20) < 0.5, String(await sec(player).getAttribute('data-dur')))
  check('topo mostra o nome do arquivo', (await player.locator('.music-pill').innerText()).includes('musica · Mestre'))
  await until(async () => (await time(player)) > 1.5)
  const f1 = await both(host, player)
  check('arquivo no mesmo ponto nas duas telas', f1.diff < 1, JSON.stringify(f1))
  // o relógio da tela (m:ss / m:ss) nunca passa da duração da faixa (a barra não guarda arrasto da faixa anterior)
  const toS = (t: string) => t.split(':').reduce((acc, x) => acc * 60 + Number(x), 0)
  const clocks = await Promise.all([host, player].map(p => sec(p).locator('.music-clock').innerText()))
  check('relógio da música não passa da duração', clocks.every(c => { const [a, b] = c.split(' / '); return toS(a) <= toS(b) && toS(b) === 20 }), clocks.join(' | '))
  await host.screenshot({ path: path.join(OUT, 'musica_mestre.png') })

  // fechar a janela não para a música, e a cápsula pausa pra todo mundo
  await player.keyboard.press('Escape')
  const tShut = await time(player)
  check('com a janela fechada a música segue tocando', !(await sec(player).isVisible()) && await until(async () => (await time(player)) > tShut + 1))
  await player.locator('.music-pill .bar-play').click()
  check('pausar pela cápsula para nos dois', await until(async () => (await status(host)) === 'paused' && (await status(player)) === 'paused'))
  await openSound(player)

  // parar: some pros dois
  await sec(player).locator('.music-stop').click()
  check('parar tira a música pros dois', await until(async () => (await status(host)) === 'none' && (await status(player)) === 'none'))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('música: som barrado pelo navegador até um clique (B-04)', async ({ browser }) => {
  // no jogador o player falso finge que o navegador barrou o som até o primeiro clique depois da música aparecer
  const { ctx, host, player, errors } = await openPair(browser, { musicFake: { dur: 60 }, playerFake: { dur: 60, block: true } })
  await openSound(host)
  await sec(host).locator('.music-link input').fill('youtu.be/dQw4w9WgXcQ')
  await sec(host).locator('.music-link button').click()
  check('quem não clicou fica com o som barrado', await until(async () => (await status(player)) === 'blocked'))
  check('aparece "Ativar som" no topo', (await player.locator('.music-pill .music-unlock').count()) === 1)
  check('o mestre toca normal', (await status(host)) === 'playing')
  await player.locator('.music-pill .music-unlock').click()
  check('um clique libera e a música entra no ponto certo', await until(async () => (await status(player)) === 'playing' && (await both(host, player)).diff < 1),
    JSON.stringify(await both(host, player)))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
