"""Atualização de uma instalação V1.5 para a V1.6 e volta, no mesmo endereço, com dados de amostra.
Uso: git archive 46dc196 | tar x -C /tmp/v15 && python3 tests/upgrade15.py /tmp/v15"""
import json, pathlib, shutil, sys, tempfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from serve import serve
from playwright.sync_api import sync_playwright

NEW = pathlib.Path(__file__).resolve().parent.parent
OLD = pathlib.Path(sys.argv[1]).resolve()
results = []
def check(name, ok):
    results.append(bool(ok)); print('OK   ' if ok else 'FALHA', name, flush=True)

PUT = """(rows) => new Promise(ok => { const q = indexedDB.open('stark-os'); q.onsuccess = () => {
  const t = q.result.transaction(['tasks','events','projects','goals'], 'readwrite');
  rows.forEach(([s, r]) => t.objectStore(s).put(r)); t.oncomplete = () => { q.result.close(); ok(); }; }; })"""
DUMP = """() => new Promise(ok => { const q = indexedDB.open('stark-os'); q.onsuccess = async () => { const db = q.result, out = {version: db.version};
  for (const s of db.objectStoreNames) out[s] = await new Promise(r => { const g = db.transaction(s).objectStore(s).getAll(); g.onsuccess = () => r(g.result); });
  db.close(); ok(out); }; })"""
STAMP = '2026-12-01T12:00:00.000Z'
ROWS = [
    ['projects', {'id': 'project-stark', 'name': 'PROJECT STARK', 'description': 'Plano mestre', 'color': '#22d3ee', 'status': 'active', 'deadline': '', 'createdAt': STAMP, 'updatedAt': STAMP}],
    ['tasks', {'id': 't1', 'title': 'Do Stark', 'projectId': 'project-stark', 'priority': 'high', 'done': False, 'createdAt': STAMP, 'updatedAt': STAMP}],
    ['events', {'id': 'e1', 'title': 'Sem horários'}],
    ['goals', {'id': 'g1', 'title': 'Meta', 'status': 'active', 'progress': 30, 'history': [], 'createdAt': STAMP, 'updatedAt': STAMP}]]

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    tmp = pathlib.Path(tmp); site = tmp / 'site'
    ignore = shutil.ignore_patterns('.git', '__pycache__')
    def publish(source):
        shutil.rmtree(site, ignore_errors=True); shutil.copytree(source, site, ignore=ignore)
        for f in site.rglob('*'): f.touch()  # data nova, como num deploy (senão o servidor de teste responde 304)
    publish(OLD)
    srv = serve(site); URL = f'http://127.0.0.1:{srv.server_port}/'
    ctx = p.chromium.launch_persistent_context(str(tmp / 'profile'), viewport={'width': 360, 'height': 740}, accept_downloads=True)
    pg = ctx.pages[0]; errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('.dash'); pg.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    pg.evaluate(PUT, ROWS); pg.reload(); pg.wait_for_selector('.dash')
    before = pg.evaluate(DUMP)
    pg.evaluate("location.hash='#/settings'"); pg.wait_for_selector('[data-export]')
    with pg.expect_download() as d: pg.click('[data-export]')
    old_backup = tmp / 'v15.json'; d.value.save_as(old_backup)
    pg.set_input_files('[data-file]', str(old_backup)); pg.wait_for_selector('.toast.error')
    check('(falha reproduzida) a V1.5 recusa o próprio backup', 'events' in pg.inner_text('.toast.error'))
    before = pg.evaluate(DUMP)

    publish(NEW); pg.reload(); pg.wait_for_selector('.toast button:text("Atualizar")')
    check('V1.5 oferece "Atualizar"', True)
    with pg.expect_navigation(): pg.click('.toast button:text("Atualizar")')
    pg.wait_for_selector('#view [data-undo-replace], [data-export]')
    check('V1.6 carregada', 'STARK OS 1.6.0' in pg.inner_text('#view'))
    after = pg.evaluate(DUMP)
    check('nenhum registro alterado pela atualização', after == before)
    check('banco continua na versão 1', after['version'] == 1)
    keys = pg.evaluate('caches.keys()')
    check(f'só o cache novo {keys}', keys == ['stark-os-v1.6.0'])

    pg.set_input_files('[data-file]', str(old_backup)); pg.click('[data-merge]'); pg.wait_for_selector('dialog.report')
    check('V1.6 importa o backup gerado pela V1.5', 'incomplet' in pg.inner_text('dialog.report'))
    pg.click('dialog.report [data-close]')
    stark = next(x for x in pg.evaluate(DUMP)['projects'] if x['id'] == 'project-stark')
    check('PROJECT STARK mantém descrição e status', stark['description'] == 'Plano mestre' and stark['status'] == 'active')

    srv.shutdown(); srv.server_close(); ctx.set_offline(True)
    pg.evaluate("location.hash='#/projects/project-stark'"); pg.reload(); pg.wait_for_selector('.task')
    pg.fill('.quick input', 'Offline na 1.6'); pg.press('.quick input', 'Enter'); pg.wait_for_selector('.task:has-text("Offline na 1.6")')
    check('abre e grava offline', True)

    ctx.set_offline(False); srv = serve(site, int(URL.rsplit(':', 1)[1].strip('/')))
    publish(OLD); pg.evaluate("location.hash='#/settings'"); pg.reload(); pg.wait_for_selector('.toast button:text("Atualizar")')
    with pg.expect_navigation(): pg.click('.toast button:text("Atualizar")')
    pg.wait_for_selector('[data-export]')
    check('voltar para a V1.5 continua possível, com os dados', 'STARK OS 1.5.0' in pg.inner_text('#view') and any(t['title'] == 'Offline na 1.6' for t in pg.evaluate(DUMP)['tasks']))
    check('sem erros ' + '; '.join(errors), not errors)
    ctx.close(); srv.shutdown()
print(f'\n{sum(results)}/{len(results)} verificações passaram'); sys.exit(sum(results) != len(results))
