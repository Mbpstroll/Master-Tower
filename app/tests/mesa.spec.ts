// Testes da mesa e dos tokens (modo local: mestre e jogador em abas do mesmo navegador).
// Rodar com `npm test` em app/. Prints de cada cenário ficam em tests/output/.
// Os outros assuntos têm arquivo próprio: ferramentas.spec.ts, chat.spec.ts, ficha.spec.ts, rede.spec.ts e musica.spec.ts
// (dividido em 10/12/2026, B-50: cada arquivo roda num trabalhador, então arquivos menores dividem melhor a bateria).
import { test } from '@playwright/test'
import path from 'node:path'
import { PENDING_MS, settle } from '../src/screens/table/useLivePositions'
import { placeCard } from '../src/ui/placeCard'
import { noticeFor } from '../src/ui/notice'
import { check, dragOnto, dragToken, FIXTURES, openPair, OUT, results, samePoint, savedState, savedTokens, steady, synced, tagPos, tagText, hpText, openToken, until, addToken, openNewToken, drawer, sendMap, resumeTable, createTable, textOf } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

test('tela de entrada: jogador, mestre, avisos e Voltar (B-07)', async ({ browser }) => {
  const ctx = await browser.newContext(), page = await ctx.newPage()
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('./')
  const name = page.locator('.field input').first(), code = page.getByLabel('Código da mesa', { exact: true }), warn = page.locator('.lobby .warn')
  const enter = page.getByRole('button', { name: 'Entrar', exact: true })
  check('primeira vez: começa em "Sou jogador"', (await page.locator('.roles .on').innerText()) === 'Sou jogador' && (await page.locator('.system-opt').count()) === 0)
  await code.fill('ABC-12')
  check('o código fica só com letras e números', (await code.inputValue()) === 'abc12')
  await code.fill('zzzzzz')
  check('sem nome não entra', await enter.isDisabled())
  await name.fill('Ana')
  await page.screenshot({ path: path.join(OUT, 'entrada.png') })
  await name.press('Enter')
  check('Enter no nome entra, e código errado avisa na entrada', await until(async () => (await textOf(warn)).includes('Ainda não existe mesa')), await textOf(warn))
  await code.fill('torta')
  check('mexer no código tira o aviso', (await warn.count()) === 0)

  // mesa que não chega: a entrada espera, avisa a demora e o Voltar cancela
  await page.evaluate(() => localStorage.setItem('mesa-db:mesas/torta1', '{"v":"estragada"}'))
  await code.fill('torta1'); await enter.click()
  const opening = page.locator('.opening')
  check('mostra "Abrindo a mesa" com o código', await until(async () => (await textOf(opening.locator('strong'))) === 'Abrindo a mesa torta1'))
  await opening.locator('button').click()
  check('Voltar cancela e guarda o que foi digitado', await until(async () => (await opening.count()) === 0) && (await code.inputValue()) === 'torta1' && (await name.inputValue()) === 'Ana')
  await enter.click()
  check('depois de 10 s avisa a demora, sem parar de esperar', await until(async () => (await textOf(opening.locator('.warn'))).includes('demorando'), 15_000))
  await opening.locator('button').click()

  // mestre
  await page.locator('[data-role=mestre]').click()
  check('mestre escolhe entre 3 sistemas, Tower Uno marcado', (await page.locator('.system-opt').count()) === 3 && (await page.locator('.system-opt.on').innerText()).startsWith('Tower Uno') && (await warn.count()) === 0)
  await name.fill('')
  check('sem nome não cria', await page.getByRole('button', { name: 'Escreva seu nome pra criar' }).isDisabled())
  await page.setViewportSize({ width: 1280, height: 720 })
  check('na tela de notebook cabe tudo, sem rolar', await page.locator('.entry').evaluate(el => el.scrollHeight <= el.clientHeight))
  await createTable(page, 'Mestre')
  const made = await page.locator('.code-pill b').innerText()
  await until(() => page.evaluate(c => localStorage.getItem('mesa-db:mesas/' + c) !== null, made)) // o jogador lê dali

  // mesa cheia: 9 pessoas de mentira, mais o mestre
  await page.evaluate(c => {
    const bc = new BroadcastChannel('mesa-rpg-local')
    setInterval(() => { for (let i = 1; i < 10; i++) bc.postMessage({ room: 'mesa-' + c, from: 'falso' + i, t: 'pr', p: { nick: 'P' + i, role: 'jogador', joinedAt: i } }) }, 200)
  }, made)
  const late = await ctx.newPage()
  late.on('pageerror', e => errors.push(e.message))
  await late.goto('./#' + made)
  check('o link abre como jogador, com o código, mesmo onde já teve mestre', (await late.locator('.roles .on').innerText()) === 'Sou jogador' && (await late.getByLabel('Código da mesa', { exact: true }).inputValue()) === made)
  await late.fill('.field input', 'Atrasado')
  await late.getByRole('button', { name: 'Entrar', exact: true }).click()
  check('mesa cheia: volta pra entrada com o aviso', await until(async () => (await textOf(late.locator('.lobby .warn'))) === 'A mesa já está com 10 pessoas.', 15_000), await textOf(late.locator('.lobby .warn')))

  await page.reload()
  check('recarregar como mestre volta em "Sou o mestre", com o código pronto', (await page.locator('.roles .on').innerText()) === 'Sou o mestre' && (await page.getByLabel('Código da mesa pra retomar').inputValue()) === made)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('mesa básica (mestre + jogador)', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  check('as duas abas veem 6 tokens', (await host.locator('.tag').count()) === 6 && (await player.locator('.tag').count()) === 6)
  const names = await player.locator('.people li').allInnerTexts()
  check('lista de pessoas mostra mestre e jogador', names.length === 2 && names.some(n => n.includes('Mestre')) && names.some(n => n.includes('Ana')))

  const before = await tagPos(host, 'Aria')
  await dragToken(player, 'Aria', { release: false })
  const live = await until(async () => !samePoint(await tagPos(host, 'Aria'), before))
  const mid = await tagPos(host, 'Aria')
  check('mestre vê o arrasto ao vivo', live, `${before} -> ${mid}`)
  await player.mouse.up()
  await until(async () => (await savedState(host)).rev >= 1) // o mestre gravou o movimento
  await synced(host, player)
  const same = await until(async () => samePoint(await tagPos(host, 'Aria'), await tagPos(player, 'Aria')))
  const a = await tagPos(host, 'Aria'), b = await tagPos(player, 'Aria')
  check('posição final igual nas duas telas', same, `mestre ${a} jogador ${b}`)
  await player.waitForTimeout(3500) // fixa de propósito: prova que NÃO volta (a espera do movimento dura 3 s)
  check('token do jogador não volta depois de soltar', samePoint(await tagPos(player, 'Aria'), b))

  const [x, y] = await tagPos(player, 'Kira')
  await player.mouse.click(x + 52, y + 100)
  await player.locator('.token-card [aria-label="Vida atual"]').fill('20') // sem botões -5/+5 desde 04/12: digita o número
  check('vida editada pelo jogador chega no mestre', await until(async () => (await hpText(host, 'Kira')) === '20/26'))

  await addToken(host)
  check('token novo do mestre aparece pro jogador', await until(async () => (await player.locator('.tag').count()) === 7))

  await player.waitForTimeout(1500) // fixa de propósito: dá tempo de um laço de gravação aparecer (a versão subiria sozinha)
  const vh = await host.locator('.ver').innerText(), vp = await player.locator('.ver').innerText()
  check('mesma versão nas duas abas e sem laço de gravação', vh === vp && vh === 'v3', `mestre ${vh} jogador ${vp}`)
  await host.screenshot({ path: path.join(OUT, 'basico_mestre.png') })
  await player.screenshot({ path: path.join(OUT, 'basico_jogador.png') })

  await host.reload()
  await resumeTable(host, code)
  await host.waitForSelector('.tag')
  check('mestre retoma a mesa salva', await until(async () => (await host.locator('.tag').count()) === 7 && (await hpText(host, 'Kira')) === '20/26'))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('tipos de token: jogador e inimigo (B-01)', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  const enemyTag = (pg: typeof host, name: string) => pg.locator('.tag.enemy', { hasText: name }).count()
  check('Goblin e Chefe Goblin começam como inimigos (borda + ícone)',
    (await enemyTag(player, 'Goblin')) === 2 && (await player.locator('.tag.enemy').count()) === 2 && (await player.locator('.tag-enemy-icon').count()) === 2)

  // painel do mestre não tem mais troca de tipo (o tipo só se escolhe ao criar)
  let [x, y] = await tagPos(host, 'Kira')
  await host.mouse.click(x + 52, y + 100)
  await host.locator('.token-card').waitFor()
  check('painel do token do mestre sem troca de tipo', (await host.locator('.token-card').count()) === 1 && (await host.locator('.token-card .kind-switch').count()) === 0)
  await host.locator('.token-card [aria-label="Fechar"]').click()

  // jogador abre o Goblin (inimigo): tudo só pra leitura
  await player.locator('[aria-label="Reduzir o chat"]').click()
  await until(async () => (await player.locator('.panel.chat.small').count()) === 1)
  ;[x, y] = await tagPos(player, 'Goblin')
  await player.mouse.click(x + 52, y + 100)
  const ins = player.locator('.token-card')
  await ins.locator('.stat-value').first().waitFor()
  const values = await ins.locator('.stat-value').allInnerTexts()
  check('jogador vê o inimigo só pra leitura (sem botões nem texto explicativo)',
    (await ins.locator('.steps').count()) === 0 && (await ins.locator('input').count()) === 0 &&
    values.join(' | ') === '7 de 12 | 0 de 4' && !(await ins.innerText()).includes('só o mestre') &&
    (await ins.locator('.kind-switch').count()) === 0 && (await ins.locator('.card-more').count()) === 0,
    values.join(' | '))
  await ins.locator('[aria-label="Fechar"]').click()

  // jogador ainda move o inimigo
  const before = await tagPos(host, 'Goblin')
  await dragToken(player, 'Goblin', { dx: -15, dy: 12 })
  const moved = await until(async () => !samePoint(before, await tagPos(host, 'Goblin')))
  const after = await tagPos(host, 'Goblin')
  check('jogador move o inimigo', moved, `${before} -> ${after}`)

  // jogador abre um token de jogador: continua editável
  await synced(host, player) // o movimento do Goblin já voltou confirmado (a etiqueta parou)
  ;[x, y] = await tagPos(player, 'Thalos')
  await player.mouse.click(x + 52, y + 100)
  await until(async () => (await ins.locator('input.name').inputValue().catch(() => '')) === 'Thalos')
  check('token de jogador continua editável pro jogador', (await ins.locator('input:disabled').count()) === 0 && (await ins.locator('input[aria-label="Vida atual"]').count()) === 1 && (await ins.locator('.card-more').count()) === 1)
  await player.screenshot({ path: path.join(OUT, 'tipos_jogador.png') })
  await host.screenshot({ path: path.join(OUT, 'tipos_mestre.png') })

  // pedido forjado (fora da interface): o mestre ignora edição de inimigo e aceita a de jogador
  await player.evaluate(room => {
    const bc = new BroadcastChannel('mesa-rpg-local')
    const send = (data: unknown) => bc.postMessage({ room, from: 'pforjado', t: 'ev', msg: { topic: 'patch', data, peer: 'pforjado', by: 'pforjado', kind: 'viewer', guest: false } })
    send({ id: 't5', patch: { hp: 1, name: 'Hackeado' } })
    send({ id: 't1', patch: { hp: 1 } })
    bc.close()
  }, 'mesa-' + code)
  // os pedidos chegam na ordem: quando o da Aria já entrou, o do Goblin já foi tratado (e ignorado)
  const accepted = await until(async () => (await hpText(host, 'Aria')) === '1/34')
  const goblin = await tagText(host, 'Goblin')
  check('mestre ignora edição forjada de inimigo', goblin[0] === 'Goblin' && goblin[1] === '7/12', goblin.join(' | '))
  check('mestre aceita a mesma edição em token de jogador', accepted)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('novo token pelo formulário', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const form = host.locator('.new-token')
  await openNewToken(host)
  check('"Novo token" abre o formulário sem colocar nada na mesa', (await form.count()) === 1 && (await host.locator('.tag').count()) === 6)
  await form.getByRole('button', { name: 'Cancelar' }).click()
  await player.waitForTimeout(1000) // fixa de propósito: prova que NENHUM token novo chega no jogador
  check('cancelar fecha sem criar token', (await form.count()) === 0 && (await host.locator('.drawer .library').count()) === 1 && (await host.locator('.tag').count()) === 6 && (await player.locator('.tag').count()) === 6)

  await openNewToken(host)
  await form.getByRole('button', { name: 'Inimigo' }).click()
  await form.getByLabel('Nome do token').fill('Orc')
  await form.getByLabel('Vida máxima').fill('45')
  await form.getByLabel('Mana máxima').fill('3')
  await form.locator('input[type=file]').setInputFiles(path.join(FIXTURES, 'retrato.png'))
  check('imagem escolhida aparece como prévia', await until(async () => (await form.locator('img').count()) === 1))
  await host.screenshot({ path: path.join(OUT, 'novo_token_form.png') })
  await form.getByRole('button', { name: 'Adicionar' }).click()
  await until(async () => (await player.locator('.tag', { hasText: 'Orc' }).count()) === 1)
  const orc = await tagText(player, 'Orc')
  check('token entra com o tipo, a vida e a mana escolhidos',
    (await player.locator('.tag.enemy', { hasText: 'Orc' }).count()) === 1 && orc[1] === '45/45' && orc[2] === '3/3' && (await form.count()) === 0, orc.join(' | '))
  const img = async () => ((await savedTokens(host)).find(t => t.name === 'Orc') as { img?: string } | undefined)?.img
  await until(async () => !!(await img())) // o token chega no jogador antes de ser gravado no banco
  check('imagem enviada só no Adicionar e ligada ao token', String(await img()).startsWith('blob:'), String(await img()))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('clique abre o painel, arrasto não; tokens não se empilham', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  const panel = player.locator('.token-card')
  const aria0 = (await savedTokens(host)).find(t => t.id === 't1')!
  await dragToken(player, 'Aria')
  // o painel abriria ao soltar; quando o movimento já chegou no mestre, já teria dado tempo
  await until(async () => { const t = (await savedTokens(host)).find(t => t.id === 't1')!; return t.x !== aria0.x || t.z !== aria0.z })
  check('arrastar o token não abre o painel', (await panel.count()) === 0)
  const [x, y] = await tagPos(player, 'Kira')
  await player.mouse.click(x + 52, y + 100)
  check('clicar sem arrastar abre o painel', await until(async () => (await panel.count()) === 1 && (await panel.locator('input.name').inputValue()) === 'Kira'))
  await panel.locator('[aria-label="Fechar"]').click()

  // três tokens novos seguidos: cada um num quadrado livre
  for (let i = 0; i < 3; i++) {
    await addToken(host)
    await until(async () => (await host.locator('.tag').count()) === 7 + i)
  }
  await until(async () => (await savedTokens(host)).length === 9)
  const spots = (await savedTokens(host)).map(t => `${t.x},${t.z}`)
  check('tokens criados em lugares diferentes', spots.length === 9 && new Set(spots).size === 9, spots.slice(6).join(' | '))

  // soltar em cima de outro token: vai pro quadrado livre mais perto
  const thalos0 = (await savedTokens(host)).find(t => t.name === 'Thalos')!
  await dragOnto(player, 'Thalos', 'Bram')
  await until(async () => { const t = (await savedTokens(host)).find(t => t.name === 'Thalos')!; return t.x !== thalos0.x || t.z !== thalos0.z })
  const tk = await savedTokens(host)
  const th = tk.find(t => t.name === 'Thalos')!, br = tk.find(t => t.name === 'Bram')!
  const gap = Math.max(Math.abs(th.x - br.x), Math.abs(th.z - br.z))
  check('soltar em cima de outro token manda pro lado', gap >= 0.9 && gap <= 1.5, `Thalos ${th.x},${th.z} Bram ${br.x},${br.z}`)

  // dois pedidos pro mesmo quadrado ao mesmo tempo (de jogadores diferentes): o mestre não empilha
  const kira0 = (await savedTokens(host)).find(t => t.id === 't3')!
  await player.evaluate(room => {
    const bc = new BroadcastChannel('mesa-rpg-local')
    for (const [from, id] of [['pjogadorA', 't1'], ['pjogadorB', 't3']]) {
      bc.postMessage({ room, from, t: 'ev', msg: { topic: 'move', data: { id, x: -6.5, y: 0, z: 2.5 }, peer: from, by: from, kind: 'viewer', guest: false } })
    }
    bc.close()
  }, 'mesa-' + code)
  // os dois pedidos foram tratados: a Aria chegou e a Kira saiu do lugar
  await until(async () => {
    const tk = await savedTokens(host), a = tk.find(t => t.id === 't1')!, k = tk.find(t => t.id === 't3')!
    return a.x === -6.5 && a.z === 2.5 && (k.x !== kira0.x || k.z !== kira0.z)
  })
  const after = await savedTokens(host)
  const a = after.find(t => t.id === 't1')!, k = after.find(t => t.id === 't3')!
  check('dois movimentos pro mesmo quadrado não empilham', !(a.x === k.x && a.z === k.z) && a.x === -6.5 && a.z === 2.5, `Aria ${a.x},${a.z} Kira ${k.x},${k.z}`)
  await player.screenshot({ path: path.join(OUT, 'sem_empilhar.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('faixa de avisos: um por vez, na ordem certa (B-07, sem navegador)', () => {
  // tudo acontecendo junto; cada passo resolve o aviso da vez e o próximo tem que aparecer
  let n = { connected: false, gaveUp: false, direct: true, isHost: false, hostHere: false, busy: 'Enviando imagem…' as string | null, got: 46 as number | null, tip: { text: 'Oi', info: true } as { text: string; info: boolean } | null, saveErr: 'Erro' as string | null }
  const text = () => noticeFor(n)?.text ?? ''
  check('caiu: tentando voltar', text().includes('Tentando voltar') && !noticeFor(n)?.action)
  check('desistiu: oferece Reconectar', noticeFor({ ...n, gaveUp: true })?.action === 'reconnect')
  check('mestre e página do Claude: Reconectando', [{ isHost: true }, { direct: false }].every(o => noticeFor({ ...n, ...o })?.text === 'Reconectando…'))
  n = { ...n, connected: true }
  check('conectado sem o mestre avisa só o jogador', text().startsWith('O mestre não está') && noticeFor({ ...n, isHost: true })?.text === 'Enviando imagem…')
  n = { ...n, hostHere: true }
  check('arquivo indo, depois mapa chegando', text() === 'Enviando imagem…' && noticeFor({ ...n, busy: null })?.part === 46)
  n = { ...n, busy: null, got: null }
  check('mensagem rápida na frente do erro ao salvar', text() === 'Oi' && noticeFor({ ...n, tip: null })?.action === 'close')
  check('mapa em 0% ainda aparece, e nada pra dizer não mostra nada', noticeFor({ ...n, got: 0 })?.part === 0 && noticeFor({ ...n, tip: null, saveErr: null }) === null)
})

test('cartão do token: onde ele abre (B-07, sem navegador)', () => {
  const size = { w: 268, h: 340 }, screen = { w: 1280, h: 800 }, item = (x: number, y: number) => ({ x, y, w: 110, h: 130 })
  const chat = { x: 960, y: 304, w: 304, h: 480 }, panel = { x: 16, y: 68, w: 248, h: 670 }
  const hits = (a: { x: number; y: number }, b: typeof chat) => a.x < b.x + b.w && a.x + size.w > b.x && a.y < b.y + b.h && a.y + size.h > b.y
  const free = placeCard(item(500, 300), size, screen, 68, [])
  check('tela livre: à direita e centralizado no token', free.x === 622 && free.y === 195, JSON.stringify(free))
  const left = placeCard(item(780, 420), size, screen, 68, [panel, chat])
  check('com o chat à direita vai pra esquerda', left.x === 500 && !hits(left, chat), JSON.stringify(left))
  for (const [x, y] of [[-40, 80], [1200, 60], [1200, 760], [300, 760], [640, 60]]) {
    const c = placeCard(item(x, y), size, screen, 68, [panel, chat])
    check(`token em ${x},${y}: cartão inteiro na tela`, c.x >= 16 && c.x + size.w <= 1264 && c.y >= 68 && c.y + size.h <= 784, JSON.stringify(c))
  }
  const near = placeCard(item(505, 300), size, screen, 68, [], 'left-mid')
  check('não troca de lado à toa', near.spot === 'left-mid')
})

test('etiqueta com números no hover e cartão do objeto (B-07)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const nums = host.locator('.tag', { hasText: 'Bram' }).locator('.tag-nums')
  check('números escondidos sem o mouse', await nums.isHidden())
  const [x, y] = await tagPos(host, 'Bram')
  await host.mouse.move(x + 52, y + 85)
  check('mouse no token mostra vida e mana, só dele', await until(() => nums.isVisible()) && (await host.locator('.tag.hover').count()) === 1, await nums.textContent() ?? '')
  await host.mouse.move(600, 200)
  check('tirar o mouse esconde', await until(() => nums.isHidden()))

  type Obj = { id: string; name: string; x: number; z: number; rot: number; scale: number }
  const objs = async () => (await savedState(host)).assets as Obj[]
  const n0 = (await objs()).length
  await drawer(host, 'lib', d => d.getByRole('button', { name: 'Baú' }).click())
  const card = host.locator('.object-card')
  await card.locator('input[type=range]').first().fill('90')
  await card.locator('input[type=range]').last().fill('1.5')
  await until(async () => (await objs()).at(-1)?.scale === 1.5)
  await card.locator('.asset-copy').click()
  await until(async () => (await objs()).length === n0 + 2)
  const [a, b] = (await objs()).slice(-2)
  check('Duplicar põe a cópia ao lado, com o mesmo giro e tamanho', b.id !== a.id && b.name === a.name && b.x === a.x + 1 && b.z === a.z && b.scale === 1.5 && Math.abs(b.rot - Math.PI / 2) < 1e-6 && b.rot === a.rot, JSON.stringify([a, b]))
  check('o jogador recebe a cópia', await until(async () => (await player.evaluate(() => (globalThis as unknown as { __mesaNet: { state: { assets: { id: string }[] } } }).__mesaNet.state.assets.map(o => o.id))).includes(b.id)))
  await host.locator('.undo-btn.undo').click()
  check('desfazer tira só a cópia', await until(async () => (await objs()).length === n0 + 1) && (await objs()).at(-1)?.id === a.id)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('espera do movimento (B-43, sem navegador)', () => {
  const p = (x: number, z: number) => ({ x, y: 0, z })
  const t0 = 1000
  const wait = { pos: p(1, 1), from: p(0, 0), sent: [], t: t0 }
  check('mestre ainda não respondeu: continua esperando', settle(p(0, 0), wait, t0 + 500) === wait)
  check('mestre confirmou o lugar pedido: a espera acaba', settle(p(1, 1), wait, t0 + 500) === null)
  check('mestre pôs em outro quadrado: a espera acaba na hora (B-43)', settle(p(2, 1), wait, t0 + 500) === null)
  const twice = { pos: p(3, 3), from: p(0, 0), sent: [p(1, 1)], t: t0 }
  const next = settle(p(1, 1), twice, t0 + 500)
  check('confirmação de uma soltada anterior: continua esperando a última', !!next && next.pos.x === 3 && next.from?.x === 1 && next.sent.length === 0, JSON.stringify(next))
  check('passou de 3 s: a espera acaba', settle(p(0, 0), wait, t0 + PENDING_MS) === null)
})

test('token ajustado pelo mestre aparece no lugar certo na hora (B-43)', async ({ browser }) => {
  // banco sem aviso em tempo real: o jogador só fica sabendo das mudanças pelas ações do mestre
  const { ctx, host, player, code, errors } = await openPair(browser, { slowDb: true })
  const room = 'mesa-' + code
  const world = async (name: string) => (await savedTokens(host)).find(t => t.name === name)!
  // olha as etiquetas de Thalos e Kira na tela do jogador a cada 50 ms, dentro da página
  const watch = (ms: number) => player.evaluate(async (ms: number) => {
    const box = (n: string) => { const el = [...document.querySelectorAll('.tag')].find(e => e.textContent?.includes(n)); const r = el?.getBoundingClientRect(); return r ? [Math.round(r.x + r.width / 2), Math.round(r.bottom)] : null } // base da etiqueta: as alturas mudam com as barras
    const out: { t: number; th: number[] | null; ki: number[] | null }[] = []
    const t0 = performance.now()
    while (performance.now() - t0 < ms) { out.push({ t: Math.round(performance.now() - t0), th: box('Thalos'), ki: box('Kira') }); await new Promise(r => setTimeout(r, 50)) }
    return out
  }, ms)

  // 1) descobre um quadrado vazio W: leva Thalos até lá e traz de volta
  const start = await world('Thalos')
  const [p0x, p0y] = await tagPos(player, 'Thalos')
  const target = [p0x + 52, p0y + 100 - 11 * 14] // onde o mouse solta no fim do dragToken abaixo
  await dragToken(player, 'Thalos', { dx: 0, dy: -14 })
  const wentW = await until(async () => { const t = await world('Thalos'); return t.x !== start.x || t.z !== start.z })
  const w = await world('Thalos')
  check('Thalos foi pro quadrado vazio', wentW, `${w.x},${w.z}`)
  await synced(host, player)
  await dragToken(player, 'Thalos', { dx: 0, dy: 14 })
  await until(async () => { const t = await world('Thalos'); return t.x !== w.x || t.z !== w.z })
  await synced(host, player)
  await steady(player, 'Thalos') // pega Thalos de onde ele está parado na tela do jogador

  // 2) corrida: Kira (outro jogador) pede W e, no mesmo instante, este jogador solta Thalos em W.
  // A ação do mestre com a Kira "se perde" no caminho, então o jogador ainda vê W livre ao soltar
  // pega Thalos de onde ele está e leva até o mesmo ponto da tela do passo 1 (W)
  const [q0x, q0y] = await tagPos(player, 'Thalos')
  const from = [q0x + 52, q0y + 100]
  await player.mouse.move(from[0], from[1])
  await player.mouse.down()
  for (let i = 1; i <= 12; i++) { await player.mouse.move(from[0] + ((target[0] - from[0]) * i) / 12, from[1] + ((target[1] - from[1]) * i) / 12); await player.waitForTimeout(40) }
  await player.evaluate(({ room, w }) => {
    (globalThis as unknown as { __mesaNet: { dropNextAct: boolean } }).__mesaNet.dropNextAct = true
    const bc = new BroadcastChannel('mesa-rpg-local')
    bc.postMessage({ room, from: 'poutro', t: 'ev', msg: { topic: 'move', data: { id: 't3', x: w.x, y: 0, z: w.z }, peer: 'poutro', by: 'poutro', kind: 'viewer', guest: false } })
    bc.close()
  }, { room, w: { x: w.x, z: w.z } })
  await player.waitForTimeout(300) // fixa de propósito: o mestre trata o pedido da Kira antes do de Thalos (é a corrida do teste)
  await player.mouse.up()
  // a Kira só aparece em W quando o jogador pede a mesa inteira (pulou uma versão), uns 1 s depois.
  // Antes da correção, Thalos ficava em cima dela até a espera de 3 s acabar
  // (8 s: com a máquina carregada a mesa nova já demorou mais de 4 s pra chegar, B-52)
  const seen = await watch(8000)
  const same = (a: number[] | null, b: number[] | null) => !!a && !!b && Math.abs(a[0] - b[0]) < 6 && Math.abs(a[1] - b[1]) < 6
  const th = await world('Thalos'), ki = await world('Kira')
  check('o mestre ajustou Thalos (Kira ficou com o quadrado)', ki.x === w.x && ki.z === w.z && (th.x !== w.x || th.z !== w.z), `Thalos ${th.x},${th.z} Kira ${ki.x},${ki.z} W ${w.x},${w.z}`)
  // quando a Kira saiu do lugar dela na tela (mesa nova chegou) e quando Thalos saiu de W.
  // Conta em leituras, não em ms: com a cena 3D por software e 2 cenários juntos, cada leitura leva centenas de ms.
  // Thalos sai na mesma leitura da Kira ou na seguinte (um quadro depois). A regra em si é conferida
  // sem navegador no cenário "espera do movimento (B-43, sem navegador)"
  const kiIdx = seen.findIndex(s => !same(s.ki, seen[0].ki)), thIdx = seen.findIndex(s => !same(s.th, seen[0].th))
  const kiAt = kiIdx >= 0 ? seen[kiIdx].t : -1, thAt = thIdx >= 0 ? seen[thIdx].t : -1
  check('a mesa nova chegou no jogador (Kira andou)', kiAt >= 0, `em ${kiAt} ms`)
  // Os 3 s só servem de régua se a leitura seguinte à da Kira veio antes deles: com a máquina carregada (B-52)
  // cada leitura leva quase 1 s, e aí "saiu junto" e "esperou os 3 s" caem na mesma leitura. Nesse caso vale só a leitura
  const nextAt = seen[kiIdx + 1]?.t ?? Infinity
  check('Thalos sai de W junto com a mesa nova (não espera os 3 s)', thIdx >= 0 && thIdx - kiIdx <= 1 && (thAt < 3000 || nextAt >= 3000), `Kira andou aos ${kiAt} ms (leitura ${kiIdx}), Thalos saiu de W aos ${thAt} ms (leitura ${thIdx})`)
  await player.screenshot({ path: path.join(OUT, 'b43_ajustado.png') })

  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('banco sem aviso em tempo real (como pode acontecer no Claude)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser, { slowDb: true })
  await dragToken(player, 'Aria')
  await player.waitForTimeout(5000) // fixa de propósito: passa da espera do movimento (3 s) e prova que o token NÃO volta
  const a = await tagPos(host, 'Aria'), b = await tagPos(player, 'Aria')
  check('movimento do jogador se mantém sem o banco', samePoint(a, b), `mestre ${a} jogador ${b}`)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('mapa .glb enviado pelo mestre', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  await sendMap(host, 'glb', path.join(FIXTURES, 'teste_mapa.glb'))
  await until(() => host.evaluate(() => JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1)) ?? 'null')?.boards?.[0]?.map?.kind === 'glb'), 15000)
  await synced(host, player)
  await player.screenshot({ path: path.join(OUT, 'glb_jogador.png') })
  const kind = await host.evaluate(() => JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1)) ?? 'null')?.boards?.[0]?.map?.kind)
  check('mapa .glb salvo na mesa', kind === 'glb', String(kind))
  // parede (B-35) em cima do mapa .glb: nasce no chão do mapa e chega no jogador
  const b = (await host.locator('.stage').boundingBox())!
  await host.keyboard.press('w')
  await host.mouse.move(b.x + b.width / 2 - 200, b.y + b.height / 2 + 120); await host.mouse.down()
  await host.mouse.move(b.x + b.width / 2 + 150, b.y + b.height / 2 + 120, { steps: 8 }); await host.mouse.up()
  const walls = async (p: typeof host) => Number(await p.locator('.stage').getAttribute('data-walls'))
  check('parede em cima do mapa .glb', await until(async () => (await walls(host)) > 0 && (await walls(player)) === (await walls(host))))
  const y = await host.evaluate(() => (globalThis as unknown as { __mesaNet: { state: { walls: { y: number }[] } } }).__mesaNet.state.walls[0]?.y)
  check('parede nasce na altura do chão do mapa', y > 0.5, String(y))
  await host.screenshot({ path: path.join(OUT, 'parede_glb.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

// B-68: o campo do painel mostra o que a pessoa digita, não o que o mestre ainda não respondeu
test('painel do token: jogador digita rápido e nada se perde (B-68)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const token = async (id: string) => (await savedTokens(host)).find(t => t.id === id)!
  const kira = (await savedTokens(host)).find(t => t.name === 'Kira')!.id
  const ins = player.locator('.token-card')
  // tecla em cima de tecla dentro da página: a resposta do mestre nunca chega no meio
  const type = (sel: string, text: string) => player.evaluate(([sel, text]) => {
    const el = document.querySelector<HTMLInputElement>(sel)!
    el.focus()
    if (el.type !== 'number') el.setSelectionRange(el.value.length, el.value.length)
    for (const c of text) document.execCommand('insertText', false, c)
  }, [sel, text])

  await openToken(player, 'Kira')
  await type('.token-card input.name', ' da Lua')
  check('nome: aparece inteiro na hora', (await ins.locator('input.name').inputValue()) === 'Kira da Lua', await ins.locator('input.name').inputValue())
  check('nome: chega inteiro no mestre', await until(async () => (await token(kira)).name === 'Kira da Lua'), (await token(kira)).name)

  for (const [label, key, text, want] of [['Vida atual', 'hp', '17', 17], ['Mana atual', 'mp', '13', 13]] as const) {
    await ins.locator(`[aria-label="${label}"]`).fill('')
    await type(`.token-card [aria-label="${label}"]`, text)
    check(`${label}: chega certo no mestre`, await until(async () => (await token(kira))[key] === want), String((await token(kira))[key]))
  }

  // troca de token no meio da digitação: o texto fica no token de onde saiu
  await type('.token-card input.name', ' Nova')
  const [x, y] = await tagPos(player, 'Aria')
  await player.mouse.click(x + 52, y + 100)
  check('outro token: o painel mostra o nome dele', await until(async () => (await ins.locator('input.name').inputValue()) === 'Aria'))
  check('outro token: o texto vai pro token certo', await until(async () => (await token(kira)).name === 'Kira da Lua Nova'), (await token(kira)).name)
  // com a ficha aberta, painel e ficha são do mesmo token: não pode aparecer painel repetido
  await player.click('.open-sheet')
  await player.waitForSelector('.sheet')
  await ins.locator('[aria-label="Vida atual"]').fill('19')
  await until(async () => (await token('t1')).hp === 19)
  check('com a ficha aberta: um painel só', (await ins.count()) === 1, String(await ins.count()))
  check('outro token: o nome dele não muda', (await token('t1')).name === 'Aria')
  await player.screenshot({ path: path.join(OUT, 'painel_token.png') })
  check('sem erro na página', errors.length === 0, errors.join(' | '))
  await ctx.close()
})
