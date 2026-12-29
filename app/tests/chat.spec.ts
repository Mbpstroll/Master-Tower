// Testes do chat: dados 3D (B-17), mensagens (B-22) e rolagens no chat. Modo local: mestre e jogador em abas do mesmo navegador.
import { test } from '@playwright/test'
import path from 'node:path'
import { check, openPair, openSheet, OUT, pickDice, readResult, results, rollDice, until, textOf, drawer } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

// número que cada dado 3D tem que mostrar pra uma rolagem do chat (d100 = dezena + unidade)
function expectedFaces(values: [number, number][]): string {
  return values.flatMap(([s, v]) => s === 100 ? [String(Math.floor((v % 100) / 10) * 10).padStart(2, '0'), String(v % 10)] : [String(v)]).join(',')
}
const lastShown = async (page: import('@playwright/test').Page) => ((await page.locator('.dice3d').getAttribute('data-shown')) ?? '').split(';').filter(Boolean).pop()?.split('=')[1] ?? ''
// mede dentro da página (sem o atraso do Playwright) quanto tempo a próxima entrada leva pra aparecer no chat
async function armChatTimer(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __t0: number; __t1: number | null; __diceAtReveal: boolean }
    const n = document.querySelectorAll('.panel.chat li.entry').length
    w.__t0 = performance.now(); w.__t1 = null
    const obs = new MutationObserver(() => {
      if (w.__t1 === null && document.querySelectorAll('.panel.chat li.entry').length > n) {
        w.__t1 = performance.now(); w.__diceAtReveal = !!document.querySelector('.dice3d canvas'); obs.disconnect()
      }
    })
    obs.observe(document.body, { childList: true, subtree: true })
  })
}
const chatDelay = (page: import('@playwright/test').Page) => page.evaluate(() => { const w = window as unknown as { __t0: number; __t1: number | null }; return w.__t1 === null ? -1 : Math.round(w.__t1 - w.__t0) })
const shownCount = async (page: import('@playwright/test').Page) => ((await page.locator('.dice3d').getAttribute('data-shown')) ?? '').split(';').filter(Boolean).length

test('dados 3D (B-17)', async ({ browser }) => {
  test.setTimeout(480_000) // duas abas com duas cenas 3D desenhando por software: cada passo é lento aqui
  const { ctx, host, player, errors } = await openPair(browser, { dice3d: true })
  for (const p of [player, host]) await drawer(p, 'opcoes', async d => check('"Dados 3D" vem ligado', await d.locator('.dice3d-toggle').isChecked()))
  check('sem rolagem, nenhuma camada 3D desenhando', (await player.locator('.dice3d canvas').count()) === 0)
  const chat = player.locator('.panel.chat'), hc = host.locator('.panel.chat')

  // jogador rola 2d6 + 1d20 + 2
  await pickDice(chat, 6, 6, 20)
  for (let i = 0; i < 2; i++) await chat.locator('[aria-label="Aumentar bônus"]').click()
  await armChatTimer(player)
  await chat.locator("button:has-text('Rolar')").click()
  await player.waitForSelector('.dice3d canvas', { timeout: 5000 })
  await host.waitForSelector('.dice3d canvas', { timeout: 5000 })
  check('dados aparecem nas duas telas', true)
  await player.waitForSelector('.panel.chat li.entry', { timeout: 10000 })
  await player.screenshot({ path: path.join(OUT, 'dados3d_parados_jogador.png') })
  await host.waitForSelector('.panel.chat li.entry', { timeout: 10000 })
  const dt = await chatDelay(player), why = (await player.locator('.dice3d').getAttribute('data-last')) ?? ''
  // medido dentro da página: a entrada não apareceu (nem piscou) enquanto os dados rolavam
  check('enquanto rolam, o chat não mostra o resultado', dt > 700, `${dt} ms desde o clique`)
  check('o resultado sai no chat porque os dados pararam (não pelo tempo limite)', why.startsWith('parou:') || (!!process.env.CI && why.startsWith('tempo:')), why) // no GitHub, sem placa de vídeo, a animação pode passar dos 6 s
  check('no momento em que o resultado sai, os dados continuam na tela, parados', await player.evaluate(() => (window as unknown as { __diceAtReveal: boolean }).__diceAtReveal))
  const rp = await readResult(player), rh = await readResult(host)
  const fp = await lastShown(player), fh = await lastShown(host)
  check('cada dado parou mostrando o número sorteado (jogador)', fp === expectedFaces(rp.values), `${fp} / ${JSON.stringify(rp.values)}`)
  check('cada dado parou mostrando o número sorteado (mestre)', fh === expectedFaces(rh.values), `${fh} / ${JSON.stringify(rh.values)}`)
  check('mestre e jogador veem o mesmo resultado', rp.total === rh.total && JSON.stringify(rp.values) === JSON.stringify(rh.values))
  // ficam parados 3 s e somem
  await player.waitForFunction(() => document.querySelector('.dice3d')?.getAttribute('data-rolling') === '0', undefined, { timeout: 8000 }).catch(() => {})
  check('depois de uns 3 s parados, os dados somem', (await player.locator('.dice3d canvas').count()) === 0)

  // d100 vira dois d10 (dezena e unidade) e vários dados de uma vez
  await pickDice(hc, 100, 4, 8, 10, 12)
  const before = await shownCount(player)
  await hc.locator("button:has-text('Rolar')").click()
  await player.waitForFunction(n => ((document.querySelector('.dice3d')?.getAttribute('data-shown') ?? '').split(';').filter(Boolean).length) > n, before, { timeout: 8000 })
  await player.screenshot({ path: path.join(OUT, 'dados3d_varios.png') })
  const r2 = await readResult(player), f2 = await lastShown(player)
  check('d100, d4, d8, d10 e d12 param no número sorteado', f2 === expectedFaces(r2.values), `${f2} / ${JSON.stringify(r2.values)}`)
  await player.waitForFunction(() => document.querySelector('.dice3d')?.getAttribute('data-rolling') === '0', undefined, { timeout: 8000 }).catch(() => {})

  // rolagem pela ficha: os dados passam por cima da ficha e o resultado no pé dela espera os dados
  await openSheet(player, 'Kira')
  await player.locator('[aria-label^="Rolar teste de"]').first().click()
  await player.waitForSelector('.dice3d canvas', { timeout: 5000 })
  check('ficha mostra "Rolando…" enquanto os dados rolam', (await player.locator('.sheet-toast').innerText()).includes('Rolando'))
  await player.screenshot({ path: path.join(OUT, 'dados3d_ficha.png') })
  await player.waitForSelector('.sheet-toast .sheet-toast-total', { timeout: 8000 })
  check('resultado aparece no pé da ficha quando os dados param', (await player.locator('.sheet-toast .sheet-toast-total').count()) === 1)
  await player.keyboard.press('Escape')
  await player.waitForFunction(() => document.querySelector('.dice3d')?.getAttribute('data-rolling') === '0', undefined, { timeout: 8000 }).catch(() => {})

  // animação travada: o resultado sai no chat no tempo limite mesmo assim
  await player.evaluate(() => { (globalThis as { __mesaDiceFreeze?: boolean }).__mesaDiceFreeze = true })
  const n0 = await chat.locator('li.entry').count()
  await armChatTimer(player)
  await rollDice(chat, 20)
  await player.waitForTimeout(4800) // fixa de propósito: o teste é sobre o que acontece depois de 4 s rolando
  check('rolando há mais de 4 s: o chat não diz que o mestre sumiu', !(await chat.locator('.composer').innerText()).includes('não respondeu'))
  await player.waitForFunction(n => document.querySelectorAll('.panel.chat li.entry').length > n, n0, { timeout: 10000 }).catch(() => {})
  const why2 = (await player.locator('.dice3d').getAttribute('data-last')) ?? ''
  const ms2 = Number(why2.split(':')[1])
  check('animação travada: resultado sai no chat pelo tempo limite (6 s)', why2.startsWith('tempo:') && ms2 >= 5900 && ms2 < 9000, why2)
  await player.evaluate(() => { (globalThis as { __mesaDiceFreeze?: boolean }).__mesaDiceFreeze = false })
  await player.waitForFunction(() => document.querySelector('.dice3d')?.getAttribute('data-rolling') === '0', undefined, { timeout: 8000 }).catch(() => {})

  // desligado: o resultado sai na hora e nenhum dado aparece (só pra quem desligou)
  await drawer(player, 'opcoes', d => d.locator('.dice3d-toggle').uncheck())
  const n1 = await chat.locator('li.entry').count()
  await rollDice(hc, 6)
  await player.waitForFunction(n => document.querySelectorAll('.panel.chat li.entry').length > n, n1, { timeout: 3000 }).catch(() => {})
  check('desligado: resultado no chat na hora', (await chat.locator('li.entry').count()) === n1 + 1)
  check('desligado: nenhum dado na tela de quem desligou', (await player.locator('.dice3d canvas').count()) === 0)
  check('quem deixou ligado continua vendo os dados', (await host.locator('.dice3d canvas').count()) === 1)
  const rejoin = async () => {
    await player.reload()
    await player.fill('.field input', 'Ana')
    await player.click("button:has-text('Entrar')")
    await player.waitForSelector('.tag', { timeout: 20000 })
  }
  await player.waitForTimeout(5000) // fixa de propósito: a última rolagem fica mais velha que a folga de 5 s do relógio
  await rejoin()
  await drawer(player, 'opcoes', async d => {
    check('"Dados 3D" desligado fica lembrado depois de recarregar', !(await d.locator('.dice3d-toggle').isChecked()))
    await d.locator('.dice3d-toggle').check()
  })
  await rejoin()
  await player.waitForTimeout(1500) // fixa de propósito: prova que NENHUM dado rola ao entrar
  check('rolagens que já estavam na mesa não rolam de novo ao entrar', (await player.locator('.dice3d canvas').count()) === 0)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('mensagens no chat (B-22)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const pc = player.locator('.panel.chat'), hc = host.locator('.panel.chat')
  check('campo de escrever e botão dos dados juntos, com a janela dos dados fechada', await pc.locator('.msg-input').isVisible() && await pc.locator('.dice-open').isVisible() && await pc.locator('.dice-fan').isHidden())
  check('Enviar desligado com campo vazio ou só espaço', await pc.locator('button.send').isDisabled())
  await pc.locator('.msg-input').fill('   ')
  check('só espaço também não envia', await pc.locator('button.send').isDisabled())

  // jogador manda; mestre vê
  await pc.locator('.msg-input').fill('Olá, mestre!')
  await pc.locator('.msg-input').press('Enter')
  await until(async () => (await hc.locator('li.entry.msg').count()) === 1)
  const hm = hc.locator('li.entry.msg').last()
  check('mestre vê a mensagem com o nome de quem mandou', (await hm.locator('.msg-text').innerText()) === 'Olá, mestre!' && (await hm.locator('.who').innerText()).includes('Ana'))
  const pm = pc.locator('li.entry.msg').last()
  check('quem mandou vê "você" e o campo limpa', (await pm.locator('.who').innerText()).includes('você') && (await pc.locator('.msg-input').inputValue()) === '')

  // Shift+Enter quebra linha; mensagem seguida da mesma pessoa não repete o nome
  await pc.locator('.msg-input').fill('linha 1')
  await pc.locator('.msg-input').press('Shift+Enter')
  await pc.locator('.msg-input').pressSequentially('linha 2')
  check('Shift+Enter quebra a linha sem enviar', (await pc.locator('.msg-input').inputValue()) === 'linha 1\nlinha 2')
  await pc.locator('.msg-input').press('Enter')
  await host.waitForFunction(() => document.querySelectorAll('.panel.chat li.entry.msg').length === 2, undefined, { timeout: 5000 }).catch(() => {})
  check('mensagem de duas linhas chega inteira', (await hc.locator('li.entry.msg .msg-text').last().innerText()) === 'linha 1\nlinha 2')
  check('mensagem seguida da mesma pessoa não repete o nome', (await hc.locator('li.entry.msg').last().getAttribute('class'))!.includes('cont'))

  // texto puro: HTML vira texto
  await pc.locator('.msg-input').fill('<b>negrito</b><img src=x onerror="window.__xss=1">')
  await pc.locator('button.send').click()
  await host.waitForFunction(() => document.querySelectorAll('.panel.chat li.entry.msg').length === 3, undefined, { timeout: 5000 }).catch(() => {})
  const last = hc.locator('li.entry.msg .msg-text').last()
  check('HTML na mensagem aparece como texto, sem virar elemento', (await last.innerText()).startsWith('<b>negrito</b>') && await last.locator('b, img').count() === 0 && !(await host.evaluate(() => (window as unknown as { __xss?: number }).__xss)))

  // limite de 500 caracteres
  await pc.locator('.msg-input').fill('x'.repeat(600))
  check('campo para em 500 caracteres e avisa quanto falta', (await pc.locator('.msg-input').inputValue()).length === 500 && (await pc.locator('.msg-left').innerText()).startsWith('0'))
  await pc.locator('.msg-input').fill('')

  // pedido forjado: nome e hora vêm do mestre, texto longo é cortado, texto vazio é ignorado
  await player.evaluate(() => {
    const net = (globalThis as unknown as { __mesaNet: { emit: (t: string, d: unknown) => void } }).__mesaNet
    net.emit('say', { id: 'forjada1', text: 'fingindo ser o mestre ' + 'y'.repeat(700), nick: 'Mestre', at: 1 })
    net.emit('say', { id: 'vazia1', text: '    ' })
  })
  await host.waitForFunction(() => document.querySelectorAll('.panel.chat li.entry.msg').length >= 4, undefined, { timeout: 5000 }).catch(() => {})
  await host.waitForTimeout(500) // fixa de propósito: prova que a mensagem vazia (mandada depois) NÃO entra
  const forged = await host.evaluate(() => {
    const st = (globalThis as unknown as { __mesaNet: { state: { log: { kind: string; id: string; nick?: string; text?: string; at: number }[] } } }).__mesaNet.state
    return { f: st.log.find(e => e.id === 'forjada1'), empty: st.log.some(e => e.id === 'vazia1') }
  })
  check('mensagem forjada: nome é o de quem mandou, não o que veio no pedido', forged.f?.nick === 'Ana')
  check('mensagem forjada: hora é a do mestre', !!forged.f && Math.abs(Date.now() - forged.f.at) < 60000)
  check('mensagem forjada: cortada em 500 caracteres', forged.f?.text?.length === 500)
  check('mensagem vazia não entra', !forged.empty)

  // mais de 5 mensagens em 5 s da mesma pessoa: o mestre ignora o resto
  await player.waitForTimeout(5200) // fixa de propósito: espera a janela de 5 s do limite de mensagens zerar
  await player.evaluate(() => {
    const net = (globalThis as unknown as { __mesaNet: { emit: (t: string, d: unknown) => void } }).__mesaNet
    for (let i = 0; i < 8; i++) net.emit('say', { id: 'rajada' + i, text: 'rajada ' + i })
  })
  await host.waitForTimeout(1500) // fixa de propósito: prova que as 3 a mais NÃO entram
  const burst = await host.evaluate(() => (globalThis as unknown as { __mesaNet: { state: { log: { id: string }[] } } }).__mesaNet.state.log.filter(e => e.id.startsWith('rajada')).length)
  check('rajada de 8 mensagens: só 5 entram', burst === 5, String(burst))

  // /r no campo de mensagem
  await pc.locator('.msg-input').fill('/r 2d6+3')
  await pc.locator('.msg-input').press('Enter')
  check('/r rola e entra na mesma lista, depois das mensagens', await until(async () => ((await pc.locator('.log li.entry').last().getAttribute('class')) ?? '').includes('roll')) && (await pc.locator('li.entry.msg').count()) > 0)
  const r = pc.locator('li.entry.roll').last()
  check('/r 2d6+3 vira 2 dados de 6 com bônus 3', (await r.getAttribute('data-values'))?.split(',').every(v => v.startsWith('6:')) === true
    && (await r.getAttribute('data-values'))?.split(',').length === 2 && (await r.getAttribute('data-bonus')) === '3')
  for (const [cmd, want] of [['/r 2d7', 'Não existe d7'], ['/x oi', 'Comando desconhecido'], ['/r 5', 'Faltou pelo menos um dado'], ['/r 1d20-1d4', 'não pode ser subtraído'], ['/roll', 'Faltou a rolagem']] as const) {
    await pc.locator('.msg-input').fill(cmd)
    await pc.locator('.msg-input').press('Enter')
    await until(async () => (await textOf(pc.locator('.msg-err'))).includes(want), 3000)
    const err = await textOf(pc.locator('.msg-err'))
    check(`"${cmd}" mostra erro e o texto fica no campo`, err.includes(want) && (await pc.locator('.msg-input').inputValue()) === cmd, err)
  }
  await pc.locator('.msg-input').fill('/roll d20 + d4 - 1')
  await pc.locator('.msg-input').press('Enter')
  await until(async () => (await pc.locator('li.entry.roll').count()) === 2) // a rolagem chegou
  const r2 = pc.locator('li.entry.roll').last()
  check('"/roll d20 + d4 - 1" também funciona', (await r2.getAttribute('data-values'))?.replace(/:\d+/g, '') === '20,4' && (await r2.getAttribute('data-bonus')) === '-1')

  await player.reload()
  await player.fill('.field input', 'Ana')
  await player.click("button:has-text('Entrar')")
  await player.waitForSelector('.tag', { timeout: 20000 })
  check('mensagens continuam na mesa depois de recarregar', (await pc.locator('li.entry.msg').count()) >= 4)
  await player.screenshot({ path: path.join(OUT, 'chat_mensagens_jogador.png') })
  await host.screenshot({ path: path.join(OUT, 'chat_mensagens_mestre.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('dados no chat', async ({ browser }) => {
  test.setTimeout(8 * 60_000) // 150 rolagens seguidas: com a bateria toda rodando, 5 min é pouco (B-52)
  const { ctx, host, player, errors } = await openPair(browser)
  const chat = player.locator('.panel.chat')
  check('chat aberto e vazio no começo', (await chat.count()) === 1 && (await chat.locator('li.entry').count()) === 0)
  await pickDice(chat, 6, 6, 20)
  for (let i = 0; i < 3; i++) await chat.locator('[aria-label="Aumentar bônus"]').click()
  check('fórmula montada', (await chat.locator('.pool').innerText()) === '2d6 + 1d20 + 3')
  await chat.locator("button:has-text('Rolar')").click()
  check('depois de rolar, a janela fecha e volta pra 1d20 sem bônus (B-58)', await until(() => chat.locator('.dice-fan').isHidden()) && (await chat.locator('.pool').textContent()) === '1d20' && (await chat.locator('[aria-label="Bônus"]').inputValue()) === '0')
  await host.waitForSelector('.panel.chat li.entry[data-values]')
  await player.waitForSelector('.panel.chat li.entry[data-values]')
  const rh = await readResult(host), rp = await readResult(player)
  const sides = rh.values.map(([s]) => s).sort((p, q) => p - q)
  check('jogador rolou 2d6 + 1d20 com bônus 3', JSON.stringify(sides) === '[6,6,20]' && rh.bonus === 3)
  check('cada dado dentro do intervalo', rh.values.every(([s, v]) => v >= 1 && v <= s), JSON.stringify(rh.values))
  check('total = soma dos dados + bônus', rh.total === rh.values.reduce((t, [, v]) => t + v, 0) + 3, String(rh.total))
  check('mestre e jogador veem a mesma rolagem no chat', rh.total === rp.total && JSON.stringify(rh.values) === JSON.stringify(rp.values))
  check('jogador vê "você", mestre vê o nome', rp.who.includes('você') && rh.who === 'Ana', `${rp.who} / ${rh.who}`)
  const vs = rp.values.map(([, v]) => v), shown = await textOf(player.locator('.panel.chat .roll-dice'))
  check('a linha do chat não pega estilo de outra tela', (await player.locator('.panel.chat li.entry').first().evaluate(el => getComputedStyle(el).padding)) === '0px')
  check('a rolagem mostra cada dado', shown === `2d6 (${vs[0]}, ${vs[1]}) + 1d20 (${vs[2]}) + 3`, shown)

  const hc = host.locator('.panel.chat')
  await pickDice(chat, 6)
  await rollDice(hc, 4)
  await chat.locator("button:has-text('Rolar')").click()
  await until(async () => (await host.locator('.panel.chat li.entry').count()) === 3 && (await player.locator('.panel.chat li.entry').count()) === 3)
  const nh = await host.locator('.panel.chat li.entry').count(), np = await player.locator('.panel.chat li.entry').count()
  check('rolagens ao mesmo tempo entram as duas no chat', nh === 3 && np === 3, `mestre ${nh} jogador ${np}`)

  // janela dos dados: Esc fecha e devolve o foco, e a escolha fica
  await pickDice(chat, 8)
  await player.keyboard.press('Escape')
  check('Esc fecha a janela dos dados e volta pro botão', await until(() => chat.locator('.dice-fan').isHidden()) && await player.evaluate(() => !!document.activeElement?.matches('.dice-open')))
  const last = async (n: number) => (await until(async () => (await player.locator('.panel.chat li.entry').count()) === n)) ? (await readResult(player)).values.map(([s]) => s).join() : 'não chegou'
  await rollDice(chat)
  const kept = await last(4)
  check('a escolha continuou lá', kept === '8', kept)

  // reduzido: uma linha por entrada, com o total. Sem escolher nada rola 1d20
  await player.locator('[aria-label="Reduzir o chat"]').click()
  await rollDice(chat)
  await last(5)
  const line = (await textOf(chat.locator('li.entry').last())).replace(/\s+/g, ' ').trim()
  check('reduzido: numa linha, com o nome e o total', new RegExp(`^Ana 1d20 ?${(await readResult(player)).total}$`).test(line), line)
  await player.screenshot({ path: path.join(OUT, 'chat_reduzido.png') })

  // celular (B-32): chat fechado vira botão com contador de não lidas, e a última mensagem aparece em cima dele
  await player.setViewportSize({ width: 390, height: 800 })
  await player.locator('.chat-fab').waitFor()
  await rollDice(hc, 4)
  await until(async () => (await player.locator('.chat-fab .badge').count()) === 1)
  const badge = (await player.locator('.chat-fab .badge').count()) ? await player.locator('.chat-fab .badge').innerText() : '0'
  check('chat fechado mostra rolagem não lida', badge === '1', badge)
  const news = player.locator('.chat-news button'), top = async () => Math.round((await chat.boundingBox())!.y)
  const total = await hc.locator('li.entry').last().getAttribute('data-total')
  const said = (await textOf(news)).replace(/\s+/g, ' ').trim()
  check('a última rolagem aparece na mesa, com nome e total', new RegExp(`^Mestre 1d4 ?${total}$`).test(said), said)
  await player.screenshot({ path: path.join(OUT, 'chat_celular_aviso.png') })
  await news.click()
  check('tocar nela abre o chat até a metade', await until(async () => (await player.locator('.panel.chat:not(.small)').count()) === 1) && (await top()) > 300, String(await top()))
  await rollDice(chat, 6)
  await last(7)
  check('dá pra rolar pela folha', (await chat.locator('li.entry').count()) === 7)
  await player.screenshot({ path: path.join(OUT, 'chat_celular.png') })
  await chat.locator('.grip-bar').click()
  check('a alça abre inteira', await until(async () => (await top()) === 64), String(await top()))
  await chat.locator('.x').click()
  check('fechar volta pro botão, sem não lidas', (await player.locator('.chat-fab').count()) === 1 && (await player.locator('.chat-fab .badge').count()) === 0)
  await player.locator('.chat-fab').click()
  await player.mouse.click(195, 200)
  check('tocar fora fecha sem mexer na mesa', await until(async () => (await chat.count()) === 0) && (await player.locator('.token-card').count()) === 0)
  await player.setViewportSize({ width: 1280, height: 800 })

  // passa do limite de 150 entradas (B-22: rolagens e mensagens juntas). Clique direto no botão: o clique de verdade
  // já foi testado acima, e muitos cliques do Playwright com a cena 3D desenhando por software levam minutos
  // (tudo dentro da página: ir e voltar 300 vezes do teste estourava o tempo, B-52)
  await hc.evaluate(async el => {
    const next = () => new Promise(r => setTimeout(r)) // dá tempo do React aplicar o clique anterior
    const btn = (text: string) => [...el.querySelectorAll('button')].find(b => b.textContent === text)!
    for (let i = 0; i < 150; i++) {
      btn('Rolar').click(); await next(); await next() // com uma folga só, o React desiste (50 atualizações coladas)
    }
  })
  await host.waitForFunction(() => document.querySelectorAll('.panel.chat li.entry').length >= 150, undefined, { timeout: 30_000 }).catch(() => {})
  await host.waitForTimeout(1000) // fixa de propósito: dá tempo de uma entrada a mais aparecer, se o limite falhasse
  const n = await host.locator('.panel.chat li.entry').count()
  check('chat guarda no máximo 150 entradas', n === 150, String(n))
  await host.screenshot({ path: path.join(OUT, 'chat_mestre.png') })
  await player.screenshot({ path: path.join(OUT, 'chat_jogador.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
