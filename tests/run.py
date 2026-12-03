"""Testes da mesa (modo local: mestre e jogador em abas do mesmo navegador).

Como rodar (depois de `npm run build` em app/):
    python3 tests/run.py

Precisa de Python 3 com Playwright (pip install playwright && playwright install chromium).
Prints de cada cenário ficam em tests/output/.
"""
import asyncio
import functools
import http.server
import os
import socketserver
import sys
import threading

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, '..', 'app', 'dist')
OUT = os.path.join(ROOT, 'output')
FIX = os.path.join(ROOT, 'fixtures')
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]

results = []


def check(name, ok, detail=''):
    results.append((name, ok))
    print(f"  {'OK   ' if ok else 'FALHOU'} {name}{'  (' + detail + ')' if detail else ''}")


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=DIST)
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{httpd.server_address[1]}/"


async def tag_pos(page, name):
    b = await page.locator('.tag', has_text=name).first.bounding_box()
    return (round(b['x']), round(b['y']))


async def tag_text(page, name):
    return (await page.locator('.tag', has_text=name).first.inner_text()).split('\n')


async def drag_token(page, name, dx=15, dy=-12, steps=12, release=True):
    x, y = await tag_pos(page, name)
    x += 52; y += 100  # do topo da etiqueta até a base do token
    await page.mouse.move(x, y)
    await page.mouse.down()
    for i in range(steps):
        await page.mouse.move(x + i * dx, y + i * dy)
        await page.wait_for_timeout(40)
    if release:
        await page.mouse.up()


async def open_pair(browser, url, slow_db=False):
    ctx = await browser.new_context(viewport={"width": 1280, "height": 800})
    host, player = await ctx.new_page(), await ctx.new_page()
    errors = []
    for n, pg in (('mestre', host), ('jogador', player)):
        pg.on('pageerror', lambda e, n=n: errors.append(f'{n}: {e}'))
    await host.goto(url)
    await host.evaluate("localStorage.clear()")
    if slow_db:
        await host.evaluate("localStorage.setItem('mesa-test-nosnap','1')")
    await host.wait_for_timeout(300)
    await host.fill('.field input', 'Mestre')
    await host.click('text=Criar mesa nova')
    await host.wait_for_selector('.code-pill b')
    await host.wait_for_timeout(1500)
    code = await host.locator('.code-pill b').inner_text()
    await player.goto(url + '#' + code)
    await player.wait_for_timeout(300)
    await player.fill('.field input', 'Ana')
    await player.click("button:has-text('Entrar')")
    await player.wait_for_selector('.tag')
    await player.wait_for_timeout(1500)
    return ctx, host, player, code, errors


async def scenario_basic(browser, url):
    print('\nCenário: mesa básica (mestre + jogador)')
    ctx, host, player, code, errors = await open_pair(browser, url)
    check('as duas abas veem 6 tokens', await host.locator('.tag').count() == 6 and await player.locator('.tag').count() == 6)
    names = await player.locator('.people li').all_inner_texts()
    check('lista de pessoas mostra mestre e jogador', len(names) == 2 and any('Mestre' in n for n in names) and any('Ana' in n for n in names))

    before = await tag_pos(host, 'Aria')
    await drag_token(player, 'Aria', release=False)
    await player.wait_for_timeout(400)
    mid = await tag_pos(host, 'Aria')
    check('mestre vê o arrasto ao vivo', mid != before, f'{before} -> {mid}')
    await player.mouse.up()
    await player.wait_for_timeout(1500)
    a, b = await tag_pos(host, 'Aria'), await tag_pos(player, 'Aria')
    check('posição final igual nas duas telas', a == b, f'mestre {a} jogador {b}')
    await player.wait_for_timeout(3500)
    check('token do jogador não volta depois de soltar', await tag_pos(player, 'Aria') == b)

    x, y = await tag_pos(player, 'Kira')
    await player.mouse.click(x + 52, y + 100)
    await player.wait_for_timeout(400)
    await player.locator('.panel.right .stat >> nth=0').locator('text=-5').click()
    await player.wait_for_timeout(1500)
    check('vida editada pelo jogador chega no mestre', (await tag_text(host, 'Kira'))[1] == '20/26')

    await host.click('text=+ Token')
    await player.wait_for_timeout(1500)
    check('token novo do mestre aparece pro jogador', await player.locator('.tag').count() == 7)

    vh = await host.locator('.ver').inner_text(); vp = await player.locator('.ver').inner_text()
    check('mesma versão nas duas abas e sem laço de gravação', vh == vp == 'v3', f'mestre {vh} jogador {vp}')
    await host.screenshot(path=os.path.join(OUT, 'basico_mestre.png'))
    await player.screenshot(path=os.path.join(OUT, 'basico_jogador.png'))

    await host.reload()
    await host.wait_for_timeout(500)
    await host.fill('input.code >> nth=1', code)
    await host.click('text=Retomar mesa')
    await host.wait_for_selector('.tag')
    await host.wait_for_timeout(1500)
    check('mestre retoma a mesa salva', await host.locator('.tag').count() == 7 and (await tag_text(host, 'Kira'))[1] == '20/26')
    check('sem erros de JavaScript', not errors, '; '.join(errors))
    await ctx.close()


async def scenario_slow_db(browser, url):
    print('\nCenário: banco sem aviso em tempo real (como pode acontecer no Claude)')
    ctx, host, player, code, errors = await open_pair(browser, url, slow_db=True)
    await drag_token(player, 'Aria')
    await player.wait_for_timeout(5000)
    a, b = await tag_pos(host, 'Aria'), await tag_pos(player, 'Aria')
    check('movimento do jogador se mantém sem o banco', a == b, f'mestre {a} jogador {b}')
    check('sem erros de JavaScript', not errors, '; '.join(errors))
    await ctx.close()


async def scenario_glb(browser, url):
    print('\nCenário: mapa .glb enviado pelo mestre')
    ctx, host, player, code, errors = await open_pair(browser, url)
    await host.locator('input[type=file] >> nth=0').set_input_files(os.path.join(FIX, 'teste_mapa.glb'))
    await host.wait_for_timeout(3500)
    await player.screenshot(path=os.path.join(OUT, 'glb_jogador.png'))
    kind = await host.evaluate("JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1))).map.kind")
    check('mapa .glb salvo na mesa', kind == 'glb', kind)
    check('sem erros de JavaScript', not errors, '; '.join(errors))
    await ctx.close()


async def read_result(page, nth=-1):
    entries = page.locator('.panel.chat .log li.entry')
    n = await entries.count()
    el = entries.nth(n - 1 if nth == -1 else nth)
    vals = [tuple(map(int, x.split(':'))) for x in (await el.get_attribute('data-values')).split(',')]
    return {
        'total': int(await el.get_attribute('data-total')),
        'bonus': int(await el.get_attribute('data-bonus')),
        'values': vals,
        'who': await el.locator('.who').inner_text(),
    }


async def scenario_dice(browser, url):
    print('\nCenário: dados no chat')
    ctx, host, player, code, errors = await open_pair(browser, url)
    chat = player.locator('.panel.chat')
    check('chat aberto e vazio no começo', await chat.count() == 1 and await chat.locator('li.entry').count() == 0)
    await chat.locator('[aria-label="Adicionar d6"]').click(); await chat.locator('[aria-label="Adicionar d6"]').click(); await chat.locator('[aria-label="Adicionar d20"]').click()
    for _ in range(3):
        await chat.locator('[aria-label="Aumentar bônus"]').click()
    check('fórmula montada', (await chat.locator('.pool').inner_text()) == '2d6 + 1d20 + 3')
    await chat.locator("button:has-text('Rolar')").click()
    await host.wait_for_selector('.panel.chat li.entry')
    await player.wait_for_selector('.panel.chat li.entry')
    await player.wait_for_timeout(500)
    rh, rp = await read_result(host), await read_result(player)
    sides = sorted(s for s, _ in rh['values'])
    check('jogador rolou 2d6 + 1d20 com bônus 3', sides == [6, 6, 20] and rh['bonus'] == 3)
    check('cada dado dentro do intervalo', all(1 <= v <= s for s, v in rh['values']), str(rh['values']))
    check('total = soma dos dados + bônus', rh['total'] == sum(v for _, v in rh['values']) + 3, str(rh['total']))
    check('mestre e jogador veem a mesma rolagem no chat', rh['total'] == rp['total'] and rh['values'] == rp['values'])
    check('jogador vê "você", mestre vê o nome', 'você' in rp['who'] and rh['who'] == 'Ana', f"{rp['who']} / {rh['who']}")
    bk = await player.locator('.panel.chat li.entry .breakdown .chip').count()
    check('rolagem mais nova aberta com cada dado', bk == 3, f'{bk} dados')

    hc = host.locator('.panel.chat')
    await hc.locator('[aria-label="Adicionar d4"]').click()
    await hc.locator("button:has-text('Rolar')").click()
    await chat.locator("button:has-text('Rolar')").click()
    await player.wait_for_timeout(1500)
    nh = await host.locator('.panel.chat li.entry').count(); np_ = await player.locator('.panel.chat li.entry').count()
    check('rolagens ao mesmo tempo entram as duas no chat', nh == np_ == 3, f'mestre {nh} jogador {np_}')
    opened = await player.locator('.panel.chat .card.open').count()
    check('só a mais nova fica aberta', opened == 1, str(opened))
    await player.locator('.panel.chat li.entry >> nth=0').locator('.card').click()
    check('rolagem antiga abre com clique', await player.locator('.panel.chat .card.open').count() == 2)

    # chat fechado: botão com contador de não lidas
    await player.locator('[aria-label="Fechar chat"]').click()
    await hc.locator("button:has-text('Rolar')").click()
    await player.wait_for_timeout(1200)
    badge = await player.locator('.chat-fab .badge').inner_text() if await player.locator('.chat-fab .badge').count() else '0'
    check('chat fechado mostra rolagem não lida', badge == '1', badge)
    await player.locator('.chat-fab').click()

    for _ in range(62):  # passa do limite de 60 entradas
        await hc.locator("button:has-text('Rolar')").click()
    await host.wait_for_timeout(1000)
    n = await host.locator('.panel.chat li.entry').count()
    check('chat guarda no máximo 60 entradas', n == 60, str(n))
    await host.screenshot(path=os.path.join(OUT, 'chat_mestre.png'))
    await player.screenshot(path=os.path.join(OUT, 'chat_jogador.png'))
    check('sem erros de JavaScript', not errors, '; '.join(errors))
    await ctx.close()


async def main():
    if not os.path.isdir(DIST):
        print('Rode `npm run build` em app/ antes dos testes.')
        sys.exit(2)
    os.makedirs(OUT, exist_ok=True)
    httpd, url = serve()
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=ARGS)
        for sc in (scenario_basic, scenario_slow_db, scenario_glb, scenario_dice):
            try:
                await sc(browser, url)
            except Exception as e:  # um cenário quebrado não para os outros
                check(f'{sc.__name__} rodou até o fim', False, str(e).split('\n')[0])
        await browser.close()
    httpd.shutdown()
    failed = [n for n, ok in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} verificações passaram")
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    asyncio.run(main())
