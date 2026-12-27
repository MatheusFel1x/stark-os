import * as store from '../store.js';
import { html, toast, report, confirmDialog, openDialog } from '../ui.js';
import { formatDate, todayISO } from '../utils.js';

export const title = 'Ajustes';
export const install = { prompt: null };

export function render() {
  const s = store.state.settings;
  const select = (name, value, options) => html`<select name="${name}">${options.map(([v, l]) => html`<option value="${v}" ${v === value ? 'selected' : ''}>${l}</option>`)}</select>`;
  const standalone = matchMedia('(display-mode: standalone)').matches;
  return html`<div class="settings">
  <section><h3>Perfil e aparência</h3><form class="panel" data-settings>
    <label>Nome de exibição<input name="name" maxlength="40" value="${s.name}" autocomplete="off"></label>
    <div class="row"><label>Tema${select('theme', s.theme, [['dark', 'Escuro'], ['light', 'Claro'], ['system', 'Do aparelho']])}</label>
    <label>Destaque${select('accent', s.accent, [['cyan', 'Ciano'], ['blue', 'Azul']])}</label></div>
    <label>Formato de data${select('dateFormat', s.dateFormat, [['dmy', 'DD/MM/AAAA'], ['mdy', 'MM/DD/AAAA'], ['ymd', 'AAAA-MM-DD']])}</label>
    <label class="inline"><input type="checkbox" name="motion" ${s.motion ? 'checked' : ''}> Animações</label>
    <button class="btn primary">Salvar ajustes</button>
  </form></section>
  <section><h3>Seus dados</h3><div class="panel">
    <p>Tudo fica somente neste aparelho. Último backup: ${s.lastBackup ? formatDate(s.lastBackup, s.dateFormat) : 'nunca'}.</p>
    <div class="action"><div><strong>Exportar</strong><p>Baixa um arquivo com seus dados, sem criptografia.</p></div><button class="btn primary" data-export>Exportar dados</button></div>
    <div class="action"><div><strong>Importar</strong><p>Mescla ou substitui usando um arquivo de backup.</p></div><button class="btn" data-import>Importar backup</button></div>
    <input type="file" accept=".json,application/json" hidden data-file></div></section>
  <section><h3>Aplicativo</h3><div class="panel">
    ${install.prompt ? html`<button class="btn primary" data-install>Instalar STARK OS</button>`
      : html`<p>${standalone ? 'O app está instalado neste aparelho.' : 'Para instalar no Android: menu ⋮ do Chrome, depois "Instalar app".'}</p>`}
    <p data-storage></p><p>STARK OS 1.5.0</p></div></section>
  <section class="danger-zone"><h3>Zona de risco</h3><div class="panel">
    <div class="action"><div><strong>Apagar tudo</strong><p>Remove tarefas, compromissos, projetos, objetivos e ajustes. Sem volta.</p></div>
    <button class="btn danger" data-wipe>Apagar todos os dados</button></div></div></section>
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
  root.addEventListener('click', async e => {
    try {
      if (e.target.closest('[data-export]')) await doExport();
      if (e.target.closest('[data-import]')) file.click();
      if (e.target.closest('[data-install]')) { install.prompt.prompt(); await install.prompt.userChoice; install.prompt = null; }
      if (e.target.closest('[data-wipe]') && await confirmDialog('Apagar todos os dados?', 'Não há como desfazer. Exporte um backup antes, se quiser guardar algo.', 'Apagar tudo', 'APAGAR')) {
        await store.wipe(); toast('Todos os dados foram apagados');
      }
    } catch (err) { report(err); }
  });
  navigator.storage?.persisted?.().then(p => {
    const el = root.querySelector('[data-storage]');
    if (el) el.textContent = p ? 'Armazenamento protegido contra limpeza automática.' : 'O navegador pode limpar os dados se faltar espaço. Instale o app e faça backups.';
  });
}
