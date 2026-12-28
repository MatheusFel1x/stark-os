// Script clássico, sem dependências: garante que o app nunca fique preso em "Carregando".
(() => {
  let ready = false, shown = false;
  const view = () => document.getElementById('view');

  // Exportação de emergência: lê o banco diretamente, sem usar o restante do app.
  // Percorre todas as stores que existirem, inclusive as de versões mais novas.
  async function rescue() {
    const db = await new Promise((res, rej) => {
      const q = indexedDB.open('stark-os');
      q.onupgradeneeded = () => { q.transaction.abort(); };
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
      setTimeout(() => rej(new Error('sem resposta')), 8000);
    });
    const all = {};
    for (const name of db.objectStoreNames) all[name] = await new Promise((res, rej) => {
      const q = db.transaction(name).objectStore(name).getAll();
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
    db.close();
    const meta = all.meta || [], find = id => meta.find(m => m.id === id) || {};
    const { id, lastBackup, ...settings } = find('settings');
    const data = { tasks: [], events: [], projects: [], goals: [] }, extraStores = { ...find('held-stores').stores };
    for (const [name, rows] of Object.entries(all))
      if (name in data) data[name] = rows;
      else if (name !== 'meta') extraStores[name] = [...new Map([...[].concat(extraStores[name] || []), ...rows].map(r => [JSON.stringify(r), r])).values()];
    const backup = { app: 'stark-os', schema: 1, exportedAt: new Date().toISOString(), settings, data,
      quarantine: find('quarantine').items || [], extraStores,
      meta: meta.filter(m => !['settings', 'quarantine', 'held-stores', 'pre-replace'].includes(m.id)) };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    a.download = 'stark-os-backup-emergencia.json';
    a.click();
  }
  // Remove apenas os arquivos do app em cache. O IndexedDB (seus dados) não é tocado.
  async function repair() {
    const regs = await navigator.serviceWorker?.getRegistrations() || [];
    const scope = new URL('./', location.href).href;
    await Promise.all(regs.filter(r => r.scope === scope).map(r => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('stark-os-')).map(k => caches.delete(k)));
    location.reload();
  }

  function fail(detail) {
    if (shown || !view()) return;
    shown = true;
    const box = document.createElement('section');
    box.className = 'recovery';
    box.setAttribute('role', 'alert');
    box.innerHTML = '<h2>O STARK OS não conseguiu abrir</h2><p>Nada foi apagado. Feche outras janelas do app e tente novamente.</p><p class="detail"></p>' +
      '<button class="btn primary" data-recover="retry">Tentar novamente</button>' +
      '<button class="btn" data-recover="repair">Reparar arquivos do app</button>' +
      '<button class="btn" data-recover="export">Exportar meus dados</button><p class="status" aria-live="polite"></p>';
    box.querySelector('.detail').textContent = detail || '';
    const status = box.querySelector('.status');
    box.onclick = async e => {
      const action = e.target.dataset.recover;
      if (!action) return;
      try {
        if (action === 'retry') location.reload();
        if (action === 'repair') {
          if (!navigator.onLine) { status.textContent = 'Conecte-se à internet antes de reparar.'; return; }
          status.textContent = 'Reparando…'; await repair();
        }
        if (action === 'export') { status.textContent = 'Lendo os dados…'; await rescue(); status.textContent = 'Backup gerado. Confira os downloads.'; }
      } catch { status.textContent = 'Não foi possível concluir. Reinicie o aparelho e tente de novo.'; }
    };
    view().replaceChildren(box);
  }

  const timer = setTimeout(() => { if (!ready) fail('A abertura demorou mais que o esperado.'); }, 12000);
  addEventListener('error', e => { if (!ready && e.target?.tagName === 'SCRIPT') fail('Um arquivo do aplicativo não carregou.'); }, true);
  window.starkBoot = {
    ready() { ready = true; shown = false; clearTimeout(timer); },
    fail(detail) { clearTimeout(timer); shown = false; fail(detail); }
  };
})();
