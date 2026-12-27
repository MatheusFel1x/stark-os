import * as store from '../store.js';
import { html, toast, report, confirmDialog, openDialog } from '../ui.js';
import { formatDate, todayISO } from '../utils.js';

export const title = 'Ajustes';
export const install = { prompt: null };

export function render() {
  const s = store.state.settings;
  const select = (name, value, options) => html`<select name="${name}">${options.map(([v, l]) => html`<option value="${v}" ${v === value ? 'selected' : ''}>${l}</option>`)}</select>`;
  return html`<div class="settings">
  <form class="panel" data-settings>
    <h3>Perfil e aparência</h3>
    <label>Nome de exibição<input name="name" maxlength="40" value="${s.name}" autocomplete="off"></label>
    <label>Tema${select('theme', s.theme, [['dark', 'Escuro'], ['light', 'Claro'], ['system', 'Seguir o aparelho']])}</label>
    <label>Cor de destaque${select('accent', s.accent, [['cyan', 'Ciano'], ['blue', 'Azul']])}</label>
    <label>Formato de data${select('dateFormat', s.dateFormat, [['dmy', 'DD/MM/AAAA'], ['mdy', 'MM/DD/AAAA'], ['ymd', 'AAAA-MM-DD']])}</label>
    <label class="inline"><input type="checkbox" name="motion" ${s.motion ? 'checked' : ''}> Animações sutis</label>
    <button class="btn primary">Salvar ajustes</button>
  </form>
  <section class="panel"><h3>Backup</h3>
    <p>Seus dados ficam somente neste aparelho. O arquivo de backup não é criptografado: guarde-o em local seguro.</p>
    <p class="meta">Último backup: ${s.lastBackup ? formatDate(s.lastBackup, s.dateFormat) : 'nunca'}</p>
    <button class="btn primary" data-export>Exportar dados</button>
    <button class="btn" data-import>Importar backup</button>
    <input type="file" accept=".json,application/json" hidden data-file></section>
  <section class="panel"><h3>Aplicativo</h3>
    ${install.prompt ? html`<button class="btn primary" data-install>Instalar STARK OS</button>`
      : html`<p>${matchMedia('(display-mode: standalone)').matches ? 'O app está instalado neste aparelho.' : 'Para instalar no Android: menu ⋮ do Chrome, depois "Instalar app" ou "Adicionar à tela inicial".'}</p>`}
    <p class="meta" data-storage></p><p class="meta">STARK OS 1.0.0</p></section>
  <section class="panel dangerzone"><h3>Zona de risco</h3>
    <p>Apaga tarefas, compromissos, projetos, objetivos e ajustes deste aparelho.</p>
    <button class="btn danger" data-wipe>Apagar todos os dados</button></section>
  </div>`;
}

async function doExport() {
  const blob = new Blob([JSON.stringify(store.exportData(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `stark-os-backup-${todayISO()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  await store.saveSettings({ lastBackup: todayISO() });
  toast('Backup gerado. Confira a pasta Downloads.');
}

async function doImport(file) {
  if (file.size > 10e6) throw new Error('Arquivo grande demais (máximo 10 MB).');
  const backup = store.parseBackup(await file.text());
  const d = backup.data;
  const dlg = openDialog('Importar backup', html`<p>O arquivo tem ${d.tasks.length} tarefas, ${d.events.length} compromissos, ${d.projects.length} projetos e ${d.goals.length} objetivos.</p>
    <div class="actions column"><button class="btn primary" data-merge>Mesclar com os dados atuais</button>
    <button class="btn danger" data-replace>Substituir tudo</button><button class="btn" data-close>Cancelar</button></div>`);
  const run = async mode => {
    if (mode === 'replace' && store.hasData() && !await confirmDialog('Substituir tudo?', 'Os dados atuais serão apagados e trocados pelos do arquivo.', 'Substituir')) return;
    try { await store.importBackup(backup, mode); dlg.close(); toast('Backup importado'); } catch (err) { report(err); }
  };
  dlg.el.querySelector('[data-merge]').onclick = () => run('merge');
  dlg.el.querySelector('[data-replace]').onclick = () => run('replace');
}

export function mount(root) {
  const f = root.querySelector('[data-settings]');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await store.saveSettings({ name: f.elements.name.value.trim(), theme: f.theme.value, accent: f.accent.value, dateFormat: f.dateFormat.value, motion: f.motion.checked });
      toast('Ajustes salvos');
    } catch (err) { report(err); }
  });
  const file = root.querySelector('[data-file]');
  file.onchange = async () => { if (!file.files[0]) return; try { await doImport(file.files[0]); } catch (err) { report(err); } file.value = ''; };
  root.onclick = async e => {
    try {
      if (e.target.closest('[data-export]')) await doExport();
      if (e.target.closest('[data-import]')) file.click();
      if (e.target.closest('[data-install]')) { install.prompt.prompt(); await install.prompt.userChoice; install.prompt = null; }
      if (e.target.closest('[data-wipe]') && await confirmDialog('Apagar todos os dados?', 'Não há como desfazer. Exporte um backup antes, se quiser guardar algo.', 'Apagar tudo', 'APAGAR')) {
        await store.wipe(); toast('Todos os dados foram apagados');
      }
    } catch (err) { report(err); }
  };
  navigator.storage?.persisted?.().then(p => {
    const el = root.querySelector('[data-storage]');
    if (el) el.textContent = p ? 'Armazenamento protegido contra limpeza automática.' : 'O navegador pode limpar os dados se faltar espaço. Instale o app e faça backups.';
  });
}
