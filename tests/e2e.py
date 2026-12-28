"""Teste ponta a ponta. Uso: pip install playwright && playwright install chromium && python3 tests/e2e.py"""
import functools, http.server, json, pathlib, sys, tempfile, threading
from datetime import date, timedelta
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json', '.js': 'text/javascript'}
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
results, errors = [], []

def check(name, cond):
    results.append((name, bool(cond))); print(('OK   ' if cond else 'FALHA'), name, flush=True)

with sync_playwright() as p, tempfile.TemporaryDirectory() as profile:
    def launch():
        c = p.chromium.launch_persistent_context(profile, viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True,
                                                 accept_downloads=True, locale='pt-BR', timezone_id='America/Sao_Paulo')
        pg = c.pages[0]
        pg.set_default_timeout(8000)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.goto(URL); pg.wait_for_selector('.dash')
        return c, pg
    ctx, page = launch()
    def go(route):
        page.evaluate(f"location.hash='#/{route}'"); page.wait_for_timeout(150)
    def save():
        page.click('dialog .btn.primary'); page.wait_for_selector('dialog', state='detached')
    def overflow():
        return page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    def shot(name):
        if SHOTS: page.wait_for_timeout(2700); page.screenshot(path=str(SHOTS / name))
    today = page.evaluate("new Date().toLocaleDateString('en-CA')")
    yesterday = str(date.fromisoformat(today) - timedelta(days=1))

    check('início vazio, sem dados fictícios', page.inner_text('[data-stat=pending]') == '0' and page.locator('.item').count() == 0)
    go('projects'); check('PROJECT STARK existe e está vazio', 'PROJECT STARK' in page.inner_text('#view') and 'Sem tarefas' in page.inner_text('#view'))

    page.click('#fab'); page.fill('dialog [name=name]', 'Casa'); save()
    check('criar projeto', page.locator('a.card', has_text='Casa').count() == 1)

    go('tasks'); page.click('#fab'); page.click('dialog .btn.primary')
    check('limite do título aplicado no campo', page.get_attribute('dialog [name=title]', 'maxlength') == '140')
    check('validação: título obrigatório', 'Título' in page.inner_text('.formerror'))
    page.fill('dialog [name=title]', 'Revisão <img src=x onerror=alert(1)>'); page.fill('dialog [name=time]', '10:00'); page.click('dialog .btn.primary')
    check('validação: horário exige data', 'data' in page.inner_text('.formerror'))
    page.fill('dialog [name=date]', yesterday); page.click('dialog label:has([value=high])'); page.select_option('dialog [name=projectId]', label='Casa'); save()
    check('criar tarefa atrasada', page.locator('.task.overdue').count() == 1)
    check('texto do usuário não vira HTML', page.locator('#view img').count() == 0)
    page.locator('.task .body').click(); page.fill('dialog [name=title]', 'Revisão elétrica'); save()
    check('editar tarefa', 'Revisão elétrica' in page.inner_text('#results'))

    go(''); page.fill('.quick input', 'Comprar café'); page.press('.quick input', 'Enter')
    page.wait_for_selector('[data-stat=pending]:text-is("2")')
    check('criação rápida atualiza o painel', True)

    pri = '.filters [name=priority]'
    go('tasks'); page.fill('[name=q]', 'revisao'); check('pesquisa ignora acentos', page.locator('.task').count() == 1)
    page.fill('[name=q]', ''); page.click('[data-filters]'); page.select_option(pri, 'medium'); check('filtro por prioridade', page.locator('.task').count() == 1)
    page.select_option(pri, ''); page.select_option('.filters [name=date]', 'today'); check('filtro por data', 'Comprar café' in page.inner_text('#results') and page.locator('.task').count() == 1)
    page.select_option('.filters [name=date]', 'day'); page.fill('[name=day]', yesterday); check('filtro por dia específico', page.locator('.task').count() == 1)
    page.select_option('.filters [name=date]', '')
    page.locator('.task', has_text='Revisão').locator('.check').click(); page.wait_for_selector('.toast:has-text("concluída")')
    page.click('.filters label:has([value=done])'); check('concluir tarefa', page.locator('.task.done').count() == 1)
    go('projects'); check('progresso do projeto calculado', '1 de 1 tarefa' in page.locator('a.card', has_text='Casa').inner_text())

    go('schedule'); page.click('#fab'); page.fill('dialog [name=title]', 'Reunião'); page.fill('dialog [name=start]', '14:00'); page.fill('dialog [name=end]', '13:00'); page.click('dialog .btn.primary')
    check('validação: término após início', 'depois' in page.inner_text('.formerror'))
    page.fill('dialog [name=end]', '15:00'); save()
    check('visão diária: compromisso e tarefa com prazo', page.locator('.event').count() == 1 and page.locator('.task').count() == 1)
    go('goals'); go('schedule'); check('compromisso permanece ao trocar de tela', page.locator('.event').count() == 1)
    page.click('[data-mode=week]'); check('visão semanal tem 7 dias', page.locator('.week .day').count() == 7 and page.locator('.event').count() == 1)
    check('sem rolagem horizontal (semana)', overflow() <= 0)
    page.click('[data-step="1"]'); check('próxima semana', page.locator('.event').count() == 0)
    page.click('[data-today]'); page.click('.event .body'); page.fill('dialog [name=title]', 'Reunião geral'); save()
    check('editar compromisso', 'Reunião geral' in page.inner_text('#view'))
    page.click('[data-mode=day]')

    go('goals'); page.click('#fab'); page.fill('dialog [name=title]', 'Ler 12 livros'); save()
    page.click('[data-progress]'); page.locator('[name=progress]').fill('40'); page.fill('[name=note]', 'Primeiros'); save()
    check('registrar progresso', '40%' in page.inner_text('.goal') and 'Em andamento' in page.inner_text('.goal'))
    page.click('[data-complete]'); page.wait_for_selector('.goal.done'); check('concluir objetivo', '100%' in page.inner_text('.goal'))

    go('settings'); page.fill('[data-settings] [name=name]', 'Teste'); page.select_option('[name=dateFormat]', 'ymd'); page.click('[data-settings] .primary'); page.wait_for_timeout(300)
    go(''); check('nome e formato de data aplicados', ', Teste' in page.inner_text('.hero') and today in page.inner_text('.hero'))

    ctx.close(); ctx, page = launch()
    check('dados persistem após fechar o navegador', ', Teste' in page.inner_text('.hero') and page.inner_text('[data-stat=pending]') == '1' and page.inner_text('[data-stat=done]') == '1')
    for width, height in [(360, 740), (320, 640)]:
        page.set_viewport_size({'width': width, 'height': height})
        for r in ['', 'tasks', 'schedule', 'projects', 'goals', 'settings']:
            go(r); check(f'sem rolagem horizontal {width}px: {r or "início"}', overflow() <= 0)
    page.set_viewport_size({'width': 360, 'height': 740})
    go(''); shot('inicio.png'); go('tasks'); shot('tarefas.png')

    go('settings')
    with page.expect_download() as d: page.click('[data-export]')
    backup = pathlib.Path(profile) / 'b.json'; d.value.save_as(backup)
    data = json.loads(backup.read_text())
    check('exportar backup', len(data['data']['tasks']) == 2 and len(data['data']['events']) == 1 and len(data['data']['goals']) == 1)
    page.click('[data-wipe]'); check('apagar exige digitar APAGAR', page.is_disabled('dialog [data-yes]'))
    page.fill('dialog input', 'APAGAR'); page.click('dialog [data-yes]'); page.wait_for_timeout(300)
    go(''); check('apagar tudo', page.inner_text('[data-stat=pending]') == '0' and page.inner_text('[data-stat=done]') == '0')
    go('settings')
    bad = pathlib.Path(profile) / 'bad.json'; bad.write_text('{"app":"stark-os","schema":1,"data":{"tasks":[]}}')  # arquivo truncado
    page.set_input_files('[data-file]', str(bad)); page.wait_for_selector('.toast.error'); check('backup inválido é recusado', page.locator('dialog').count() == 0)
    page.set_input_files('[data-file]', str(backup)); page.click('[data-replace]'); page.fill('dialog.confirm input', 'SUBSTITUIR'); page.click('dialog.confirm [data-yes]')
    page.wait_for_selector('dialog.report'); page.click('dialog.report [data-close]'); page.wait_for_selector('dialog', state='detached')
    go(''); check('importar (substituir)', page.inner_text('[data-stat=pending]') == '1' and ', Teste' in page.inner_text('.hero'))
    go('settings'); page.set_input_files('[data-file]', str(backup)); page.click('[data-merge]'); page.wait_for_selector('dialog.report'); page.click('dialog.report [data-close]'); page.wait_for_selector('dialog', state='detached')
    go('tasks'); page.click('.filters label:has([value=all])'); check('mesclar não duplica', page.locator('.task').count() == 2)

    page.locator('.task', has_text='café').locator('.body').click(); page.click('[data-delete]'); page.click('dialog.confirm [data-no]')
    check('cancelar exclusão preserva', page.locator('.task').count() == 2)
    page.click('[data-delete]'); page.click('dialog.confirm [data-yes]'); page.wait_for_selector('dialog', state='detached')
    check('excluir tarefa', page.locator('.task').count() == 1)
    go('projects'); page.click('a.card:has-text("Casa")'); page.click('[data-edit=projects]'); page.click('[data-delete]'); page.click('dialog.confirm [data-yes]'); page.wait_for_selector('dialog', state='detached')
    go('tasks'); page.click('.filters label:has([value=all])'); check('excluir projeto mantém tarefas', page.locator('.task').count() == 1)
    go('schedule'); page.click('.event .body'); page.click('[data-delete]'); page.click('dialog.confirm [data-yes]'); page.wait_for_selector('dialog', state='detached')
    check('excluir compromisso', page.locator('.event').count() == 0)
    go('goals'); page.click('.goal .body'); page.click('[data-delete]'); page.click('dialog.confirm [data-yes]'); page.wait_for_selector('dialog', state='detached')
    check('excluir objetivo', page.locator('.goal').count() == 0)

    page.evaluate('navigator.serviceWorker.ready.then(() => true)'); page.reload(); page.wait_for_selector('#nav ul a')
    cdp = ctx.new_cdp_session(page)
    man = cdp.send('Page.getAppManifest'); check('manifest sem erros', not man['errors'])
    inst = [e['errorId'] for e in cdp.send('Page.getInstallabilityErrors')['installabilityErrors']]
    check('critérios de instalação do Chrome ' + str(inst or ''), not [e for e in inst if e != 'in-incognito'])
    srv.shutdown(); srv.server_close(); ctx.set_offline(True)
    go(''); page.reload(); page.wait_for_selector('.dash')
    check('abre offline (servidor desligado)', page.inner_text('[data-stat=done]') == '1')
    page.fill('.quick input', 'Feita offline'); page.press('.quick input', 'Enter'); page.wait_for_selector('[data-stat=pending]:text-is("1")')
    check('cria tarefa offline', True)
    page.set_viewport_size({'width': 1366, 'height': 800})
    for r, t in [('', 'Início'), ('tasks', 'Tarefas'), ('schedule', 'Agenda'), ('projects', 'Projetos'), ('goals', 'Objetivos'), ('settings', 'Ajustes')]:
        page.click(f'#nav a.nav-{r or "home"}'); page.wait_for_timeout(100)
        check(f'navegação no computador: {t}', page.inner_text('h1') == t and overflow() <= 0)
    go(''); shot('computador.png')
    errors = [e for e in errors if 'Backup incompleto' not in e]  # erro esperado do arquivo truncado
    check('sem erros no console ' + '; '.join(errors), not errors)
    ctx.close()

ok = sum(r for _, r in results)
print(f'\n{ok}/{len(results)} verificações passaram'); sys.exit(ok != len(results))
