"""Integridade de dados, backup, compatibilidade e estabilidade (V1.6).
Uso: python3 tests/v16.py  (bancos descartáveis, um por cenário)"""
import json, pathlib, sys, tempfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from serve import serve
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
srv = serve(ROOT); URL = f'http://127.0.0.1:{srv.server_port}/'
TMP = pathlib.Path(tempfile.mkdtemp())
results = []

RAW_PUT = """([store, rec]) => new Promise((ok, no) => { const q = indexedDB.open('stark-os'); q.onsuccess = () => {
  const t = q.result.transaction(store, 'readwrite'); t.objectStore(store).put(rec);
  t.oncomplete = () => { q.result.close(); ok(); }; t.onerror = () => no(t.error); }; })"""
RAW_ALL = """(store) => new Promise((ok) => { const q = indexedDB.open('stark-os'); q.onsuccess = () => {
  const r = q.result.transaction(store).objectStore(store).getAll(); r.onsuccess = () => { q.result.close(); ok(r.result); }; }; })"""
UPGRADE_V2 = """() => new Promise((ok, no) => { const q = indexedDB.open('stark-os', 2);
  q.onupgradeneeded = () => q.result.createObjectStore('knowledge', { keyPath: 'id' });
  q.onsuccess = () => { const t = q.result.transaction('knowledge', 'readwrite');
    t.objectStore('knowledge').put({ id: 'k1', title: 'Do futuro' }); t.oncomplete = () => { q.result.close(); ok(); }; };
  q.onerror = () => no(q.error); })"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    contexts = []

    def app(path='', init=None, sw='block'):
        ctx = browser.new_context(viewport={'width': 360, 'height': 740}, accept_downloads=True, service_workers=sw,
                                  locale='pt-BR', timezone_id='America/Sao_Paulo')
        contexts.append(ctx)
        if init: ctx.add_init_script(init)
        pg = ctx.new_page(); pg.set_default_timeout(5000)
        pg.errors = []; pg.on('pageerror', lambda e: pg.errors.append(str(e)))
        pg.goto(URL + path); pg.wait_for_selector('#view > *:not(.loading)')
        return pg

    def check(name, fn):
        try: ok = bool(fn()); extra = ''
        except Exception as e: ok = False; extra = f'  ({type(e).__name__}: {str(e).splitlines()[0][:110]})'
        results.append(ok); print('OK   ' if ok else 'FALHA', name + extra, flush=True)
        while contexts: contexts.pop().close()

    go = lambda pg, route: (pg.evaluate(f"location.hash='#/{route}'"), pg.wait_for_timeout(200))
    put = lambda pg, store, rec: pg.evaluate(RAW_PUT, [store, rec])
    raw = lambda pg, store: pg.evaluate(RAW_ALL, store)
    by_id = lambda pg, store, i: next((r for r in raw(pg, store) if r['id'] == i), None)
    quarantine = lambda pg: (next((m for m in raw(pg, 'meta') if m['id'] == 'quarantine'), {}) or {}).get('items', [])

    def reload(pg):
        pg.reload(); pg.wait_for_selector('#view > *:not(.loading)')

    def export(pg):
        go(pg, 'settings')
        with pg.expect_download() as d: pg.click('[data-export]')
        path = TMP / f'b{len(list(TMP.iterdir()))}.json'; d.value.save_as(path)
        return path

    def file_of(data=None, **top):
        base = {'tasks': [], 'events': [], 'projects': [], 'goals': []}
        base.update(data or {})
        path = TMP / f'f{len(list(TMP.iterdir()))}.json'
        path.write_text(json.dumps({'app': 'stark-os', 'schema': 1, 'exportedAt': '2026-01-01T00:00:00.000Z', 'settings': {}, 'data': base, **top}))
        return path

    def imp(pg, path, mode='merge'):
        go(pg, 'settings')
        pg.set_input_files('[data-file]', str(path))
        pg.click(f'[data-{mode}]')
        if mode == 'replace':
            pg.fill('dialog.confirm input', 'SUBSTITUIR')
            with pg.expect_download():
                pg.click('dialog.confirm [data-yes]')
        pg.wait_for_selector('dialog.report')
        text = pg.inner_text('dialog.report')
        pg.click('dialog.report [data-close]'); pg.wait_for_selector('dialog', state='detached')
        return text

    def stark(pg, **fields):
        go(pg, 'projects/project-stark'); pg.click('[data-edit=projects]')
        if 'description' in fields: pg.fill('dialog [name=description]', fields['description'])
        if 'status' in fields: pg.select_option('dialog [name=status]', fields['status'])
        pg.click('dialog .btn.primary'); pg.wait_for_selector('dialog', state='detached')

    STARK = lambda **k: {'id': 'project-stark', 'name': 'PROJECT STARK', 'description': '', 'color': '#22d3ee', 'status': 'planned',
                         'deadline': '', 'createdAt': '2026-01-01T00:00:00.000Z', 'updatedAt': '2026-01-01T00:00:00.000Z', **k}

    # ---------- A. PROJECT STARK e mesclagem ----------
    def merge_new():
        a = app(); stark(a, description='Plano mestre', status='active'); f = export(a)
        b = app(); b.wait_for_timeout(50); imp(b, f); s = by_id(b, 'projects', 'project-stark')
        return s['description'] == 'Plano mestre' and s['status'] == 'active' and len(raw(b, 'projects')) == 1
    check('mesclar em instalação nova preserva descrição e status do PROJECT STARK', merge_new)

    def merge_keeps_local():
        a = app(); f = export(a)  # arquivo com o registro inicial, sem personalização
        b = app(); stark(b, description='Só neste aparelho', status='paused'); imp(b, f)
        s = by_id(b, 'projects', 'project-stark')
        return s['description'] == 'Só neste aparelho' and s['status'] == 'paused'
    check('mesclar registro inicial não sobrescreve um PROJECT STARK preenchido', merge_keeps_local)

    def legacy_seed():
        b = app(); put(b, 'projects', STARK(createdAt='2026-12-27T10:00:00.000Z', updatedAt='2026-12-27T10:00:00.000Z')); reload(b)
        imp(b, file_of({'projects': [STARK(description='Antiga e real', status='active', updatedAt='2026-02-01T00:00:00.000Z')]}))
        s = by_id(b, 'projects', 'project-stark')
        return s['description'] == 'Antiga e real' and s['status'] == 'active'
    check('registro inicial criado pela V1.5 (data recente) não vence dados reais mais antigos', legacy_seed)

    def conflict():
        b = app(); put(b, 'projects', STARK(description='Texto local', status='active', deadline='2027-05-01')); reload(b)
        report = imp(b, file_of({'projects': [STARK(status='paused', updatedAt='2026-06-01T00:00:00.000Z')]}))
        s = by_id(b, 'projects', 'project-stark'); q = quarantine(b)
        return (s['status'] == 'paused' and s['description'] == 'Texto local' and s['deadline'] == '2027-05-01'
                and any(i['record'].get('status') == 'active' for i in q) and 'onflito' in report)
    check('conflito: mais novo vence, campo vazio não apaga, versão anterior fica guardada', conflict)

    # ---------- B. backup ----------
    incomplete = {'id': 'ev-incompleto', 'title': 'Sem horários'}
    def incomplete_roundtrip():
        a = app(); put(a, 'events', incomplete); put(a, 'tasks', {'id': 't1', 'title': 'Boa'}); reload(a); f = export(a)
        b = app(); report = imp(b, f)
        return by_id(b, 'events', 'ev-incompleto') == incomplete and by_id(b, 'tasks', 't1') and 'incomplet' in report
    check('compromisso incompleto: exporta, reimporta igual e é relatado', incomplete_roundtrip)

    def legacy_zeroes():
        b = app()
        ev = {'id': 'e0', 'title': 'Do backup 1.5', 'description': '', 'date': '', 'start': '00:00', 'end': '00:00',
              'createdAt': '1970-01-01T00:00:00.000Z', 'updatedAt': '1970-01-01T00:00:00.000Z'}
        imp(b, file_of({'events': [ev]}))
        return by_id(b, 'events', 'e0') == ev
    check('backup antigo da V1.5 com horários 00:00 é aceito sem alteração', legacy_zeroes)

    bad = {'events': [{'id': 'bad-ev', 'title': 'Invertido', 'date': '2026-03-01', 'start': '10:00', 'end': '09:00'}],
           'tasks': [{'id': 'ok-t', 'title': 'Válida'}, {'id': 'bad-t', 'title': 123}, 'isto não é um registro'],
           'projects': [], 'goals': [{'id': 'bad-g', 'title': 'Meta', 'progress': 900}]}
    def partial():
        b = app(); report = imp(b, file_of(bad))
        q = quarantine(b)
        return (by_id(b, 'tasks', 'ok-t') and not by_id(b, 'tasks', 'bad-t') and not by_id(b, 'events', 'bad-ev')
                and len(q) == 4 and any(i['record'] == bad['events'][0] for i in q) and 'quarentena' in report.lower()
                and 'Invertido' in report)
    check('registro inválido vai para quarentena intacto e não impede os demais', partial)

    def quarantine_survives():
        a = app(); imp(a, file_of(bad)); f = export(a)
        b = app(); imp(b, f, 'replace'); n = len(quarantine(b))
        imp(b, f, 'merge')
        go(b, 'settings')
        with b.expect_download() as d: b.click('[data-quarantine]')
        return n == 4 and len(quarantine(b)) == 4 and len(json.loads(pathlib.Path(d.value.path()).read_text())['quarantine']) == 4
    check('quarentena entra no backup, não duplica e pode ser baixada', quarantine_survives)

    def roundtrip():
        a = app()
        put(a, 'projects', STARK(description='Completo', status='active', extra={'a': [1, 2]}))
        put(a, 'projects', {'id': 'p1', 'name': 'Casa', 'color': '#22d3ee', 'status': 'active', 'futureFlag': True})
        put(a, 'tasks', {'id': 't1', 'title': '  com espaços  ', 'projectId': 'p1', 'priority': 'high', 'done': False, 'tags': ['x']})
        put(a, 'tasks', {'id': 't2', 'title': 'Órfã', 'projectId': 'nao-existe'})
        put(a, 'events', incomplete)
        put(a, 'goals', {'id': 'g1', 'title': 'Meta', 'progress': 40, 'history': [{'at': '2026-01-02T00:00:00.000Z', 'progress': 40, 'note': '', 'mood': 'ok'}]})
        put(a, 'meta', {'id': 'settings', 'name': 'Ana', 'theme': 'dark', 'futureSetting': 7})
        put(a, 'meta', {'id': 'futuro', 'valor': 1})
        reload(a); f = export(a); first = json.loads(f.read_text())
        b = app(); imp(b, f, 'replace'); second = json.loads(export(b).read_text())
        for d in (first, second):
            d.pop('exportedAt')
            for rows in d['data'].values(): rows.sort(key=lambda r: r['id'])
        same = first == second
        return (same and by_id(b, 'tasks', 't1')['title'] == '  com espaços  ' and by_id(b, 'tasks', 't2')['projectId'] == 'nao-existe'
                and by_id(b, 'meta', 'futuro') == {'id': 'futuro', 'valor': 1} and by_id(b, 'meta', 'settings')['futureSetting'] == 7)
    check('exportar, restaurar em outra instalação e exportar de novo: conteúdo idêntico', roundtrip)

    def replace_protected():
        a = app(); put(a, 'tasks', {'id': 'antigo', 'title': 'Antes'}); reload(a)
        f = file_of({'tasks': [{'id': 'novo', 'title': 'Depois'}]})
        go(a, 'settings'); a.set_input_files('[data-file]', str(f)); a.click('[data-replace]')
        blocked = a.is_disabled('dialog.confirm [data-yes]'); a.click('dialog.confirm [data-no]'); a.click('dialog [data-close]')
        kept = by_id(a, 'tasks', 'antigo') is not None
        imp(a, f, 'replace'); replaced = [t['id'] for t in raw(a, 'tasks')] == ['novo']
        go(a, 'settings'); a.click('[data-undo-replace]'); a.click('dialog.confirm [data-yes]'); a.wait_for_timeout(500)
        return blocked and kept and replaced and [t['id'] for t in raw(a, 'tasks')] == ['antigo']
    check('substituir exige digitar SUBSTITUIR, baixa os dados atuais e pode ser desfeito', replace_protected)

    def garbage():
        a = app(); put(a, 'tasks', {'id': 'fica', 'title': 'Fica'}); reload(a); go(a, 'settings')
        f = TMP / 'lixo.json'; f.write_text('{"app":"outro"}')
        a.set_input_files('[data-file]', str(f)); a.wait_for_selector('.toast.error')
        return a.locator('dialog').count() == 0 and by_id(a, 'tasks', 'fica')
    check('arquivo que não é backup é recusado sem alterar nada', garbage)

    # ---------- D. campos desconhecidos ----------
    def unknown_fields():
        a = app()
        put(a, 'tasks', {'id': 't9', 'title': 'Original', 'tags': ['casa'], 'rev': 4})
        put(a, 'goals', {'id': 'g9', 'title': 'Meta', 'status': 'active', 'progress': 10, 'owner': 'eu',
                         'history': [{'at': '2026-01-02T00:00:00.000Z', 'progress': 10, 'note': '', 'mood': 'ok'}]})
        put(a, 'meta', {'id': 'settings', 'name': '', 'futureSetting': 7}); reload(a)
        go(a, 'tasks'); a.click('.task .body'); a.fill('dialog [name=title]', 'Novo título'); a.click('dialog .btn.primary'); a.wait_for_selector('dialog', state='detached')
        a.click('.task .check'); a.wait_for_timeout(600)
        go(a, 'goals'); a.click('[data-complete]'); a.wait_for_timeout(400)
        go(a, 'settings'); a.fill('[name=name]', 'Bia'); a.click('[data-settings] .btn.primary'); a.wait_for_timeout(300)
        t, g, s = by_id(a, 'tasks', 't9'), by_id(a, 'goals', 'g9'), by_id(a, 'meta', 'settings')
        return (t['title'] == 'Novo título' and t['done'] and t['tags'] == ['casa'] and t['rev'] == 4
                and g['owner'] == 'eu' and g['history'][0]['mood'] == 'ok' and s['futureSetting'] == 7 and s['name'] == 'Bia')
    check('editar, concluir e salvar ajustes preservam campos desconhecidos', unknown_fields)

    def project_delete_untouched():
        a = app(); put(a, 'projects', {'id': 'px', 'name': 'Apagar'}); put(a, 'tasks', {'id': 'tx', 'title': 'Solta', 'projectId': 'px', 'tags': [1]}); reload(a)
        go(a, 'projects/px'); a.click('[data-edit=projects]'); a.click('[data-delete]'); a.click('dialog.confirm [data-yes]'); a.wait_for_timeout(400)
        t = by_id(a, 'tasks', 'tx')
        return t['projectId'] == '' and t['tags'] == [1] and 'priority' not in t
    check('excluir projeto só desvincula: a tarefa não ganha valores inventados', project_delete_untouched)

    # ---------- C. versão superior do banco ----------
    def newer_db():
        a = app(); put(a, 'tasks', {'id': 'v', 'title': 'Já existia'}); a.evaluate(UPGRADE_V2); reload(a)
        banner = a.inner_text('#banner')
        go(a, 'tasks'); shown = 'Já existia' in a.inner_text('#view')
        a.click('.task .check'); a.wait_for_selector('.toast.error')
        go(a, 'settings'); f = export(a); d = json.loads(f.read_text())
        version = a.evaluate("indexedDB.databases().then(l => l.find(d => d.name === 'stark-os').version)")
        return (shown and 'somente leitura' in banner and version == 2 and not by_id(a, 'tasks', 'v').get('done')
                and d['extraStores']['knowledge'][0]['title'] == 'Do futuro' and not a.errors)
    check('banco de versão superior: abre em somente leitura, avisa, exporta tudo e não altera nada', newer_db)

    def newer_while_open():
        a = app(); b = a.context.new_page(); b.goto(URL); b.wait_for_selector('.dash'); b.evaluate(UPGRADE_V2)
        a.wait_for_selector('#banner:not([hidden])')
        return 'somente leitura' in a.inner_text('#banner')
    check('banco atualizado com o app aberto: a tela avisa', newer_while_open)

    def extra_store_restore():
        a = app(); a.evaluate(UPGRADE_V2); reload(a); f = export(a)
        b = app(); report = imp(b, f)
        kept = json.loads(export(b).read_text())
        return 'knowledge' in report and kept['extraStores']['knowledge'][0]['title'] == 'Do futuro'
    check('dados de stores desconhecidas não se perdem ao importar na V1.6', extra_store_restore)

    # ---------- P2 ----------
    FAIL_READ = """const g=IDBObjectStore.prototype.getAll;IDBObjectStore.prototype.getAll=function(){
      if(window.__noRead) throw new DOMException('falha simulada','UnknownError'); return g.apply(this,arguments)}"""
    def read_after_write():
        a = app(init=FAIL_READ); a.evaluate('window.__noRead=1')
        a.fill('.quick input', 'Uma vez'); a.press('.quick input', 'Enter'); a.wait_for_selector('[data-stat=pending]:text-is("1")')
        cleared = a.input_value('.quick input') == ''
        a.evaluate('window.__noRead=0')
        return cleared and len(raw(a, 'tasks')) == 1
    check('falha na releitura não vira erro de gravação nem duplica', read_after_write)

    FAIL_ONCE = """const tr=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(s,m){
      const t=tr.apply(this,arguments); if(m==='readwrite'&&window.__abortAfter){window.__abortAfter=0;
      const done=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,'oncomplete');
      Object.defineProperty(t,'oncomplete',{set(fn){done.set.call(t,()=>{t.onabort()})}})} return t}"""
    def retry_quick():
        ok = True
        for route in ('', 'projects/project-stark'):
            a = app(init=FAIL_ONCE); go(a, route); a.evaluate('window.__abortAfter=1')  # grava, mas o app recebe erro
            a.fill('.quick input', 'Repetida'); a.press('.quick input', 'Enter'); a.wait_for_selector('.toast.error')
            ok = ok and a.input_value('.quick input') == 'Repetida'
            a.press('.quick input', 'Enter'); a.wait_for_timeout(500)
            ok = ok and len(raw(a, 'tasks')) == 1 and a.input_value('.quick input') == ''
        return ok
    check('repetir a tarefa rápida após erro não duplica (início e projeto)', retry_quick)

    def drafts():
        a = app(); put(a, 'tasks', {'id': 'h', 'title': 'Marcar', 'priority': 'high'}); reload(a)
        a.fill('.quick input', 'rascunho'); a.click('.task .check'); a.wait_for_timeout(700)
        one = a.input_value('.quick input') == 'rascunho'
        go(a, 'projects/project-stark'); a.fill('.quick input', 'outro');
        a.evaluate("import('./js/store.js').then(s => s.save('tasks', {title: 'fundo'}))"); a.wait_for_timeout(400)
        two = a.input_value('.quick input') == 'outro' and a.evaluate("document.activeElement.name") == 'title'
        go(a, 'settings'); a.fill('[name=name]', 'Digitando'); a.select_option('[name=theme]', 'light')
        a.evaluate("import('./js/store.js').then(s => s.save('tasks', {title: 'fundo 2'}))"); a.wait_for_timeout(400)
        three = a.input_value('[name=name]') == 'Digitando' and a.input_value('[name=theme]') == 'light'
        return one and two and three
    check('texto digitado sobrevive a atualizações da tela', drafts)

    def routes():
        a = app()
        for h in ['projects/%', 'projects/%E0%A4%A', 'toString', '__proto__', 'constructor/x', 'projects/nao-existe',
                  'tasks?status=zzz&priority=x&date=y', 'tasks?__proto__=1']:
            a.evaluate(f"location.hash='#/{h}'"); a.wait_for_timeout(150)
            if a.locator('#view > *').count() == 0: return False
        put(a, 'tasks', {'id': 'r', 'title': 'Visível'}); reload(a); go(a, 'tasks?status=zzz&priority=x')
        a2 = app('#/projects/%')
        return 'Visível' in a.inner_text('#view') and not a.errors and not a2.errors and a2.locator('#view > *').count()
    check('endereços malformados não travam o app', routes)

    # ---------- recuperação ----------
    def rescue():
        a = app(); put(a, 'tasks', {'id': 's', 'title': 'Salva', 'tags': [1]}); put(a, 'meta', {'id': 'quarantine', 'items': [{'collection': 'tasks', 'reason': 'x', 'record': {'id': 'q'}}]})
        a.evaluate(UPGRADE_V2)
        a.route('**/views/goals.js', lambda r: r.abort()); a.reload(); a.wait_for_selector('[data-recover=export]', timeout=20000)
        with a.expect_download() as d: a.click('[data-recover=export]')
        f = json.loads(pathlib.Path(d.value.path()).read_text())
        return f['data']['tasks'][0]['tags'] == [1] and f['extraStores']['knowledge'] and len(f['quarantine']) == 1
    check('exportação de emergência inclui campos extras, quarentena e todas as stores', rescue)

    # ---------- regressão PROJECT STARK ----------
    def stark_tasks():
        a = app('#/projects/project-stark')
        a.click('#view [data-new-task]'); a.fill('dialog [name=title]', 'Criar'); a.dblclick('dialog .btn.primary'); a.wait_for_selector('dialog', state='detached')
        a.fill('.quick input', 'Rápida'); a.press('.quick input', 'Enter'); a.wait_for_timeout(400); reload(a)
        a.click('.task .body:has-text("Criar")'); a.fill('dialog [name=title]', 'Editada'); a.click('dialog .btn.primary'); a.wait_for_selector('dialog', state='detached')
        a.click('[aria-label="Concluir: Editada"]'); a.wait_for_timeout(700); reload(a)
        rows = raw(a, 'tasks')
        return (sorted(r['title'] for r in rows) == ['Editada', 'Rápida'] and all(r['projectId'] == 'project-stark' for r in rows)
                and next(r for r in rows if r['title'] == 'Editada')['done'] and not a.errors)
    check('PROJECT STARK: criar, salvar, editar, concluir e recarregar sem duplicar', stark_tasks)

    # ---------- casos encontrados na revisão independente ----------
    def odd_stores():
        a = app(); a.evaluate("""() => new Promise(ok => { const q = indexedDB.open('stark-os', 2);
          q.onupgradeneeded = () => q.result.createObjectStore('habits', { keyPath: 'key' });
          q.onsuccess = () => { const t = q.result.transaction('habits', 'readwrite'); ['a','b','c'].forEach(key => t.objectStore('habits').put({ key }));
            t.oncomplete = () => { q.result.close(); ok(); }; }; })"""); reload(a)
        f = export(a); first = json.loads(f.read_text())['extraStores']['habits']
        b = app(); imp(b, f)
        return len(first) == 3 and len(json.loads(export(b).read_text())['extraStores']['habits']) == 3
    check('stores futuras com outra chave não perdem linhas no backup', odd_stores)

    def replace_always_backs_up():
        a = app(); put(a, 'projects', STARK(status='paused', deadline='2027-01-01', color='#ff0000')); reload(a)
        go(a, 'settings'); a.set_input_files('[data-file]', str(file_of())); a.click('[data-replace]'); a.fill('dialog.confirm input', 'SUBSTITUIR')
        with a.expect_download() as d: a.click('dialog.confirm [data-yes]')
        return next(x for x in json.loads(pathlib.Path(d.value.path()).read_text())['data']['projects'])['status'] == 'paused'
    check('substituir sempre baixa os dados atuais antes', replace_always_backs_up)

    def hostile():
        a = app()
        report = imp(a, file_of({'goals': [{'id': 'h', 'title': 'Hostil', 'history': [{'note': {'toString': None}}]}],
                                  'tasks': [{'id': 'x', 'title': {'toString': 1}}]}))
        go(a, 'goals'); reload(a)
        return 'quarentena' in report.lower() and len(quarantine(a)) == 2 and a.locator('.recovery').count() == 0 and not a.errors
    check('arquivo malformado vai para a quarentena sem derrubar telas', hostile)

    def wrong_types_stored():
        a = app()
        put(a, 'tasks', {'id': 'n1', 'title': 'Um', 'createdAt': 5, 'description': 7}); put(a, 'tasks', {'id': 'n2', 'title': 'Dois', 'createdAt': 6})
        put(a, 'goals', {'id': 'g', 'title': 'Meta', 'history': [{'note': {'toString': None}}, None]})
        reload(a); go(a, 'tasks'); n = a.locator('.task').count(); go(a, 'goals')
        return n == 2 and a.locator('.goal').count() == 1 and not a.errors
    check('registros gravados com tipos errados não derrubam o app', wrong_types_stored)

    def toggle_is_minimal():
        a = app(); put(a, 'tasks', {'id': 'm', 'description': 7}); put(a, 'goals', {'id': 'g', 'extra': 1}); reload(a)
        go(a, 'tasks'); a.click('.task .check'); a.wait_for_timeout(600)
        go(a, 'goals'); a.click('[data-complete]'); a.wait_for_timeout(400)
        t, g = by_id(a, 'tasks', 'm'), by_id(a, 'goals', 'g')
        return (t['done'] and t['description'] == 7 and 'title' not in t and 'priority' not in t
                and g['status'] == 'done' and g['extra'] == 1 and 'title' not in g)
    check('concluir altera só a conclusão, sem gravar textos de exibição', toggle_is_minimal)

    def newer_without_stark():
        a = app(); a.evaluate(UPGRADE_V2); a.evaluate("""() => new Promise(ok => { const q = indexedDB.open('stark-os'); q.onsuccess = () => {
          const t = q.result.transaction('projects', 'readwrite'); t.objectStore('projects').clear(); t.oncomplete = () => { q.result.close(); ok(); }; }; })""")
        reload(a); go(a, 'projects')
        return a.inner_text('h1') == 'Projetos' and 'Meus projetos' in a.inner_text('#view') and not a.errors
    check('banco mais novo sem PROJECT STARK: tela de Projetos abre', newer_without_stark)

    def note_only():
        a = app(); put(a, 'goals', {'id': 'g', 'title': 'Meta', 'status': 'active', 'progress': 43}); reload(a)
        go(a, 'goals'); a.click('[data-progress]'); a.fill('dialog [name=note]', 'só anotação'); a.click('dialog .btn.primary'); a.wait_for_selector('dialog', state='detached')
        return by_id(a, 'goals', 'g')['progress'] == 43
    check('registrar só uma anotação não muda o progresso', note_only)

    def rescue_unites():
        a = app(); put(a, 'meta', {'id': 'held-stores', 'stores': {'knowledge': [{'id': 'guardado'}]}}); a.evaluate(UPGRADE_V2)
        a.route('**/views/goals.js', lambda r: r.abort()); a.reload(); a.wait_for_selector('[data-recover=export]', timeout=20000)
        with a.expect_download() as d: a.click('[data-recover=export]')
        rows = json.loads(pathlib.Path(d.value.path()).read_text())['extraStores']['knowledge']
        return sorted(r['id'] for r in rows) == ['guardado', 'k1']
    check('exportação de emergência não sobrepõe dados guardados', rescue_unites)

    # ---------- banco e service worker ----------
    def version_one():
        a = app()
        info = a.evaluate("""new Promise(r => { const q = indexedDB.open('stark-os'); q.onsuccess = () =>
          r([q.result.version, [...q.result.objectStoreNames].sort()]) })""")
        return info == [1, ['events', 'goals', 'meta', 'projects', 'tasks']]
    check('banco continua na versão 1, com as mesmas 5 stores', version_one)

    def files():
        sw = (ROOT / 'sw.js').read_text()
        missing = [f'./{f.relative_to(ROOT).as_posix()}' for d in ('js', 'css', 'fonts', 'icons') for f in (ROOT / d).rglob('*')
                   if f.suffix in ('.js', '.css', '.woff2', '.png', '.svg') and f"'./{f.relative_to(ROOT).as_posix()}'" not in sw]
        return not missing and "'stark-os-v1.6.0'" in sw
    check('service worker: cache 1.6.0 e todos os arquivos listados', files)

    browser.close()

srv.shutdown()
print(f'\n{sum(results)}/{len(results)} verificações passaram'); sys.exit(sum(results) != len(results))
