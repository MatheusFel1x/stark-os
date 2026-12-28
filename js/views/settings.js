import * as store from '../store.js';
import { html, toast, report, confirmDialog, openDialog } from '../ui.js';
import { formatDate, todayISO, plural } from '../utils.js';
import { APP_VERSION, label } from '../backup.js';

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
    ${store.state.snapshotAt ? html`<div class="action"><div><strong>Desfazer substituição</strong><p>Volta aos dados de antes da última substituição (${new Date(store.state.snapshotAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}).</p></div><button class="btn" data-undo-replace>Restaurar anteriores</button></div>` : ''}
    ${store.state.quarantine.length ? html`<div class="action"><div><strong>Quarentena</strong><p>${plural(store.state.quarantine.length, 'registro guardado', 'registros guardados')} que não puderam ser usados. Nada foi apagado e eles entram no backup.</p></div><button class="btn" data-quarantine>Baixar quarentena</button></div>` : ''}
    <input type="file" accept=".json,application/json" hidden data-file></div></section>
  <section><h3>Aplicativo</h3><div class="panel">
    ${install.prompt ? html`<button class="btn primary" data-install>Instalar STARK OS</button>`
      : html`<p>${standalone ? 'O app está instalado neste aparelho.' : 'Para instalar no Android: menu ⋮ do Chrome, depois "Instalar app".'}</p>`}
    <p data-storage></p><p>STARK OS ${APP_VERSION}</p></div></section>
  <section class="danger-zone"><h3>Zona de risco</h3><div class="panel">
    <div class="action"><div><strong>Apagar tudo</strong><p>Remove tarefas, compromissos, projetos, objetivos e ajustes. Sem volta.</p></div>
    <button class="btn danger" data-wipe>Apagar todos os dados</button></div></div></section>
  </div>`;
}

function download(content, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

async function doExport() {
  download(await store.exportData(), `stark-os-backup-${todayISO()}.json`);
  if (!store.readOnly()) await store.saveSettings({ lastBackup: todayISO() });
  toast('Backup gerado. Confira a pasta Downloads.');
}

const NAMES = { tasks: 'Tarefa', events: 'Compromisso', projects: 'Projeto', goals: 'Objetivo' };
const problems = items => html`<ul class="problems">${items.slice(0, 20).map(i => html`<li>${NAMES[i.collection]} "${label(i.record)}": ${i.reason}</li>`)}
  ${items.length > 20 ? html`<li>e mais ${items.length - 20}.</li>` : ''}</ul>`;

function showReport(r) {
  const d = openDialog('Resultado da importação', html`
    <p>${r.mode === 'replace' ? `${plural(r.added, 'registro restaurado', 'registros restaurados')}.`
      : `${plural(r.added, 'registro novo', 'registros novos')}, ${r.updated} atualizados, ${r.kept} mantidos como estavam.`}</p>
    ${r.conflicts ? html`<p>Conflito no PROJECT STARK: a versão que não prevaleceu foi guardada na quarentena.</p>` : ''}
    ${r.incomplete.length ? html`<h3>Importados incompletos (${r.incomplete.length})</h3><p>Estão como vieram no arquivo. Revise quando puder.</p>${problems(r.incomplete)}` : ''}
    ${r.rejected.length ? html`<h3>Em quarentena (${r.rejected.length})</h3><p>Não entraram nas listas, mas foram guardados intactos.</p>${problems(r.rejected)}` : ''}
    ${r.orphans ? html`<p>${plural(r.orphans, 'tarefa aponta', 'tarefas apontam')} para um projeto que não veio. O vínculo foi preservado.</p>` : ''}
    ${r.held.length ? html`<p>Dados de outra versão (${r.held.join(', ')}) foram guardados e voltam nos próximos backups.</p>` : ''}
    <div class="actions"><button class="btn primary" data-close>Fechar</button></div>`);
  d.el.classList.add('report');
}

async function doImport(file) {
  if (file.size > 50e6) throw new Error('Arquivo grande demais (máximo 50 MB).');
  const backup = store.parseBackup(await file.text());
  const d = backup.data;
  const dlg = openDialog('Importar backup', html`<p>O arquivo tem ${plural(d.tasks.length, 'tarefa', 'tarefas')}, ${plural(d.events.length, 'compromisso', 'compromissos')}, ${plural(d.projects.length, 'projeto', 'projetos')} e ${plural(d.goals.length, 'objetivo', 'objetivos')}.</p>
    ${backup.rejected.length ? html`<p>${plural(backup.rejected.length, 'registro com problema vai', 'registros com problema vão')} para a quarentena.</p>` : ''}
    <p class="muted">Para levar seus dados a um aparelho novo, prefira "Substituir tudo". Se o destino já tiver dados, exporte um backup dele antes.</p>
    <div class="actions column"><button class="btn primary" data-replace>Substituir tudo</button>
    <button class="btn" data-merge>Mesclar com os dados atuais</button><button class="btn" data-close>Cancelar</button></div>`);
  let running = false;
  const run = async mode => {
    if (running) return;
    running = true;
    try {
      if (mode === 'replace') {
        if (!await confirmDialog('Substituir tudo?', 'Os dados atuais serão trocados pelos do arquivo. Antes, um backup deles será baixado e uma cópia ficará guardada no app.', 'Substituir', 'SUBSTITUIR')) return;
        download(await store.exportData(), `stark-os-antes-de-substituir-${todayISO()}.json`);
      }
      const report_ = await store.importBackup(backup, mode);
      dlg.close();
      showReport(report_);
    } catch (err) { report(err); }
    finally { running = false; }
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
      if (e.target.closest('[data-quarantine]')) download({ app: 'stark-os', quarantine: store.state.quarantine }, `stark-os-quarentena-${todayISO()}.json`);
      if (e.target.closest('[data-undo-replace]') && await confirmDialog('Restaurar os dados anteriores?', 'Os dados atuais serão trocados pela cópia guardada. Você poderá desfazer outra vez.', 'Restaurar')) {
        await store.restorePrevious(); toast('Dados anteriores restaurados');
      }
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
