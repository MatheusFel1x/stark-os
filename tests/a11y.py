"""Acessibilidade automática (WCAG 2.1 AA) e rolagem horizontal.
Uso: npm pack axe-core && tar xzf axe-core-*.tgz && python3 tests/a11y.py package/axe.min.js"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from serve import serve
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
AXE = pathlib.Path(sys.argv[1]).read_text()
srv = serve(ROOT); URL = f'http://127.0.0.1:{srv.server_port}/'
SEED = """async()=>{const s=await import('./js/store.js');const d=new Date().toLocaleDateString('en-CA');
await s.save('projects',{id:'casa',name:'Casa',status:'active',color:'#4c7dff'});
await s.save('tasks',{title:'Tarefa de hoje',date:d,priority:'high',projectId:'casa'});
await s.save('events',{title:'Reunião',date:d,start:'09:00',end:'10:00'});
await s.save('goals',{title:'Meta',status:'active',progress:40});}"""
found, screens = {}, 0
with sync_playwright() as p:
    browser = p.chromium.launch()
    for theme in ['dark', 'light']:
        for size in [{'width': 320, 'height': 640}, {'width': 1366, 'height': 860}]:
            ctx = browser.new_context(viewport=size, reduced_motion='reduce'); pg = ctx.new_page()
            pg.goto(URL); pg.wait_for_selector('.dash'); pg.evaluate(SEED)
            pg.evaluate(f"async()=>(await import('./js/store.js')).saveSettings({{theme:'{theme}'}})")
            def run(label):
                global screens
                screens += 1; pg.wait_for_timeout(250); pg.evaluate(AXE)
                for v in pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']}).then(r=>r.violations)"):
                    found.setdefault((theme, v['id']), (label, v['nodes'][0]['target']))
                wide = pg.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth')
                if wide > 0: found[(theme, 'rolagem horizontal', label)] = f"{wide}px em {size['width']}px"
            for route in ['', 'tasks', 'schedule', 'projects', 'projects/project-stark', 'goals', 'settings']:
                pg.evaluate(f"location.hash='#/{route}'"); run(route or 'início')
            pg.evaluate("location.hash='#/tasks'"); pg.wait_for_timeout(100); pg.click('#view .task .body'); run('janela de tarefa')
            ctx.close()
    browser.close()
srv.shutdown()
for k, v in found.items(): print('FALHA', k, v)
print(f'{screens} telas verificadas, {len(found)} problemas'); sys.exit(bool(found))
