"""Atualização de uma instalação V1.0 para esta versão, no mesmo endereço.
Uso: python3 tests/upgrade.py /caminho/para/pasta-da-v1.0"""
import pathlib, shutil, sys, tempfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from serve import serve
from playwright.sync_api import sync_playwright

NEW = pathlib.Path(__file__).resolve().parent.parent
OLD = pathlib.Path(sys.argv[1]).resolve()
results = []
def check(name, ok):
    results.append(bool(ok)); print('OK   ' if ok else 'FALHA', name, flush=True)

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    site = pathlib.Path(tmp) / 'site'
    ignore = shutil.ignore_patterns('.git', '__pycache__')
    shutil.copytree(OLD, site, ignore=ignore)
    srv = serve(site); URL = f'http://127.0.0.1:{srv.server_port}/'
    ctx = p.chromium.launch_persistent_context(str(pathlib.Path(tmp) / 'profile'), viewport={'width': 360, 'height': 740})
    pg = ctx.pages[0]; errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('.stats'); pg.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    pg.fill('.quick input', 'Criada na 1.0'); pg.press('.quick input', 'Enter'); pg.wait_for_selector('.item')
    pg.reload(); pg.wait_for_selector('.stats')
    shutil.rmtree(site); shutil.copytree(NEW, site, ignore=ignore)
    pg.reload(); pg.wait_for_selector('.toast button')
    check('V1.0 oferece "Atualizar"', 'Nova versão' in pg.inner_text('.toast'))
    with pg.expect_navigation(): pg.click('.toast button')
    pg.wait_for_selector('.dash')
    check('interface nova carregada', pg.locator('.dayline').count() == 1)
    check('dados da 1.0 preservados', 'Criada na 1.0' in pg.inner_text('#view'))
    keys = pg.evaluate('caches.keys()')
    check(f'cache antigo removido {keys}', keys == ['stark-os-v1.6.0'])
    srv.shutdown(); srv.server_close(); ctx.set_offline(True); pg.reload(); pg.wait_for_selector('.dash')
    pg.evaluate('document.fonts.ready.then(()=>true)')
    check('offline com fontes locais', pg.evaluate("document.fonts.check('16px Barlow')") and 'Criada na 1.0' in pg.inner_text('#view'))
    check('sem erros ' + '; '.join(errors), not errors)
    ctx.close()
print(f'\n{sum(results)}/{len(results)} verificações passaram'); sys.exit(sum(results) != len(results))
