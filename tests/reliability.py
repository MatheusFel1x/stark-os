"""Falhas de armazenamento e carregamento, e tarefas dentro de projetos. Uso: python3 tests/reliability.py"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from serve import serve
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
srv = serve(ROOT); URL = f'http://127.0.0.1:{srv.server_port}/'
results = []
def check(name, fn):
    try: ok = bool(fn())
    except Exception as e: ok = False; name += f'  ({type(e).__name__}: {str(e).splitlines()[0][:80]})'
    results.append(ok); print("OK   " if ok else "FALHA", name, flush=True)

# Simula armazenamento que aceita a gravação e nunca a conclui / que nunca abre.
STALL_WRITE = """const o=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(s,m){
 const t=o.apply(this,arguments);if(m==='readwrite'&&window.__stall){const k=t.objectStore([].concat(s)[0]);
 const spin=()=>{k.count().onsuccess=spin};spin()}return t}"""
STALL_OPEN = "indexedDB.open=()=>({})"

with sync_playwright() as p:
    browser = p.chromium.launch()
    def open_app(path='', init=None, block=None, sw='block'):
        ctx = browser.new_context(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True, service_workers=sw)
        if init: ctx.add_init_script(init)
        pg = ctx.new_page(); pg.set_default_timeout(4000)
        if block: pg.route(block, lambda r: r.abort())
        pg.goto(URL + path)
        return pg

    STARK = '#/projects/project-stark'
    for how, sel in [('botão', '#view [data-new-task]'), ('botão +', '#fab')]:
        pg = open_app(STARK)
        def create():
            pg.click(sel); pg.fill('dialog [name=title]', 'Tarefa Stark'); pg.click('dialog .btn.primary')
            pg.wait_for_selector('dialog', state='detached'); return pg.locator('.task').count() == 1
        check(f'criar tarefa no PROJECT STARK ({how})', create)
        def persist():
            pg.reload(); pg.wait_for_selector('.task'); return 'Tarefa Stark' in pg.inner_text('#view')
        check(f'persiste após recarregar ({how})', persist)
        def edit():
            pg.click('.task .body'); pg.fill('dialog [name=title]', 'Editada'); pg.click('dialog .btn.primary')
            pg.wait_for_selector('dialog', state='detached'); pg.reload(); pg.wait_for_selector('.task')
            return 'Editada' in pg.inner_text('#view')
        check(f'editar tarefa do projeto ({how})', edit)
        def complete():
            pg.click('.task .check'); pg.wait_for_selector('.toast'); pg.click('[data-tab=done]'); pg.reload(); pg.wait_for_selector('[data-tab=done]'); pg.click('[data-tab=done]'); pg.wait_for_selector('.task.done')
            return '100%' in pg.inner_text('#view')
        check(f'concluir e recalcular progresso ({how})', complete)
        def delete():
            pg.click('.task .body'); pg.click('[data-delete]'); pg.click('dialog.confirm [data-yes]')
            pg.wait_for_selector('.task', state='detached'); pg.reload(); pg.wait_for_selector('#view [data-new-task]')
            return pg.locator('.task').count() == 0
        check(f'excluir tarefa do projeto ({how})', delete)
        pg.context.close()

    pg = open_app(STARK, init=STALL_WRITE)
    def stalled():
        pg.wait_for_selector('#view [data-new-task]'); pg.evaluate('window.__stall=1')
        pg.click('#view [data-new-task]'); pg.fill('dialog [name=title]', 'Travada'); pg.click('dialog .btn.primary')
        pg.wait_for_selector('dialog .formerror:not(:empty)', timeout=15000)
        return pg.is_enabled('dialog .btn.primary')
    check('gravação travada: avisa e libera o botão', stalled)
    def retry():
        pg.evaluate('window.__stall=0'); pg.click('dialog .btn.primary'); pg.wait_for_selector('dialog', state='detached', timeout=15000)
        pg.reload(); pg.wait_for_selector('.task'); return pg.locator('.task').count() == 1
    check('tentar de novo salva uma única vez', retry)

    for label, kw in [('armazenamento não abre', {'init': STALL_OPEN}), ('um arquivo do app falha', {'block': '**/views/goals.js'})]:
        pg = open_app(**kw)
        check(f'{label}: tela de recuperação', lambda: pg.wait_for_selector('[data-recover=retry]', timeout=20000))

    pg = open_app(init="window.__x=1")
    def broken_record():
        pg.wait_for_selector('.dash')
        pg.evaluate("""new Promise(r=>{const q=indexedDB.open('stark-os');q.onsuccess=()=>{const t=q.result.transaction('tasks','readwrite');
          t.objectStore('tasks').put({id:'velho',title:'Registro incompleto'});t.oncomplete=r}})""")
        pg.reload(); pg.wait_for_selector('.dash')
        pg.evaluate("location.hash='#/tasks'"); pg.wait_for_selector('.task')
        return 'Registro incompleto' in pg.inner_text('#view')
    check('registro incompleto não derruba o app', broken_record)
    pg = open_app(STARK)
    def recovery_tools():
        pg.wait_for_selector('#view [data-new-task]'); pg.click('#view [data-new-task]'); pg.fill('dialog [name=title]', 'Preservada'); pg.click('dialog .btn.primary')
        pg.wait_for_selector('dialog', state='detached')
        pg.route('**/views/goals.js', lambda r: r.abort()); pg.reload(); pg.wait_for_selector('[data-recover=export]', timeout=20000)
        with pg.expect_download() as d: pg.click('[data-recover=export]')
        data = json.loads(pathlib.Path(d.value.path()).read_text())
        return data['app'] == 'stark-os' and data['data']['tasks'][0]['title'] == 'Preservada'
    check('recuperação: exportar dados de emergência', recovery_tools)
    def repair():
        pg.unroute('**/views/goals.js'); pg.click('[data-recover=repair]'); pg.wait_for_selector('.task', timeout=20000)
        return 'Preservada' in pg.inner_text('#view')
    check('recuperação: reparar mantém os dados', repair)
    browser.close()

srv.shutdown()
print(f'\n{sum(results)}/{len(results)} verificações passaram'); sys.exit(sum(results) != len(results))
