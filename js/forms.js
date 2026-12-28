// Formulários de criação e edição.
import * as store from './store.js';
import { html, openDialog, confirmDialog, toast, report } from './ui.js';
import { addDays } from './utils.js';

const field = (label, control) => html`<label>${label}${control}</label>`;
const input = (name, type, value, extra = '') => // extra: só html`` (atributos fixos)
  html`<input name="${name}" type="${type}" value="${value ?? ''}" ${extra}>`;
const area = (name, value) => html`<textarea name="${name}" rows="3" maxlength="4000">${value ?? ''}</textarea>`;
const select = (name, value, options) => html`<select name="${name}">${options.map(([v, l]) =>
  html`<option value="${v}" ${v === value ? 'selected' : ''}>${l}</option>`)}</select>`;

const segmented = (name, legend, value, options) => html`<fieldset><legend>${legend}</legend><div class="seg">${options.map(([v, l]) =>
  html`<label><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''}>${l}</label>`)}</div></fieldset>`;

export const LABELS = {
  priority: { low: 'Baixa', medium: 'Média', high: 'Alta' },
  project: { planned: 'Planejado', active: 'Ativo', paused: 'Pausado', done: 'Concluído' },
  goal: { todo: 'Não iniciado', active: 'Em andamento', paused: 'Pausado', done: 'Concluído' }
};
const opts = k => Object.entries(LABELS[k]);

function form({ collection, record, noun, fields, canDelete = true, transform = d => d }) {
  const editing = !!record.id;
  const id = record.id || store.newId(); // id fixo: toque duplo não duplica
  const dlg = openDialog(editing ? `Editar ${noun}` : `Criar ${noun}`, html`<form novalidate>${fields}
    <p class="formerror" role="alert"></p>
    <div class="actions">${editing && canDelete ? html`<button type="button" class="btn danger ghost" data-delete>Excluir</button>` : ''}
    <button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = dlg.el.querySelector('form');
  const button = f.querySelector('.primary');
  f.addEventListener('click', e => {
    const chip = e.target.closest('[data-date]');
    if (!chip) return;
    const n = chip.dataset.date;
    f.elements.date.value = n === '' ? '' : addDays(store.today(), Number(n));
    if (n === '') f.elements.time.value = '';
    f.dispatchEvent(new Event('input', { bubbles: true })); // conta como alteração não salva
  });
  if (!editing) f.querySelector('input:not([readonly])')?.focus();
  f.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'Salvando…';
    f.querySelector('.formerror').textContent = '';
    try {
      // lê o registro atual, para não sobrescrever mudanças feitas enquanto o formulário estava aberto
      const current = editing ? store.get(collection, id) : record;
      if (editing && !current) throw new Error('Este item foi excluído em outra janela.');
      await store.save(collection, { ...current, ...transform(Object.fromEntries(new FormData(f)), current), id });
      dlg.close();
      toast('Salvo');
    } catch (err) {
      f.querySelector('.formerror').textContent = err.message || 'Não foi possível salvar.';
      button.disabled = false;
      button.textContent = 'Salvar';
    }
  });
  f.querySelector('[data-delete]')?.addEventListener('click', async () => {
    const extra = collection === 'projects' ? ' As tarefas relacionadas serão mantidas, sem projeto.' : '';
    if (!await confirmDialog(`Excluir ${noun}?`, `"${record.title || record.name}" será excluído de forma permanente.${extra}`)) return;
    try { await store.remove(collection, id); dlg.close(); toast('Excluído'); } catch (err) { report(err); }
  });
}

export function taskForm(record = {}) {
  const projects = [['', 'Sem projeto'], ...store.state.projects.map(p => [p.id, p.name])];
  // vínculo com um projeto que não está aqui (ex.: em quarentena) não é apagado ao editar
  if (record.projectId && !store.get('projects', record.projectId)) projects.push([record.projectId, 'Projeto não encontrado']);
  form({ collection: 'tasks', record, noun: 'tarefa', fields: [
    field('Título', input('title', 'text', record.title, html`maxlength="140" autocomplete="off"`)),
    field('Descrição', area('description', record.description)),
    segmented('priority', 'Prioridade', record.priority || 'medium', opts('priority')),
    html`<div class="row">${field('Data', input('date', 'date', record.date))}${field('Horário', input('time', 'time', record.time))}</div>`,
    html`<div class="quickdates"><button type="button" class="chip" data-date="0">Hoje</button><button type="button" class="chip" data-date="1">Amanhã</button><button type="button" class="chip" data-date="">Sem data</button></div>`,
    field('Projeto', select('projectId', record.projectId || '', projects))
  ] });
}

export function eventForm(record = {}) {
  form({ collection: 'events', record, noun: 'compromisso', fields: [
    field('Título', input('title', 'text', record.title, html`maxlength="140" autocomplete="off"`)),
    field('Data', input('date', 'date', record.date || store.today())),
    html`<div class="row">${field('Início', input('start', 'time', record.start || '09:00'))}${field('Término', input('end', 'time', record.end || '10:00'))}</div>`,
    field('Descrição', area('description', record.description))
  ] });
}

export function projectForm(record = {}) {
  form({ collection: 'projects', record, noun: 'projeto', canDelete: record.id !== store.STARK_ID, fields: [
    field('Nome', input('name', 'text', record.name, html`maxlength="80" autocomplete="off" ${record.id === store.STARK_ID ? 'readonly' : ''}`)),
    field('Descrição', area('description', record.description)),
    html`<div class="row">${field('Status', select('status', record.status || 'active', opts('project')))}${field('Cor', input('color', 'color', record.color || '#3b82f6'))}</div>`,
    field('Prazo (opcional)', input('deadline', 'date', record.deadline))
  ] });
}

export function goalForm(record = {}) {
  form({ collection: 'goals', record, noun: 'objetivo', fields: [
    field('Título', input('title', 'text', record.title, html`maxlength="140" autocomplete="off"`)),
    field('Descrição', area('description', record.description)),
    html`<div class="row">${field('Prazo', input('deadline', 'date', record.deadline))}${field('Status', select('status', record.status || 'todo', opts('goal')))}</div>`
  ], transform: (d, old) => {
    // reabrir um objetivo concluído volta o progresso ao último valor registrado abaixo de 100
    if (old.status === 'done' && d.status !== 'done')
      d.progress = [...(old.history || [])].reverse().find(h => h.progress < 100)?.progress || 0;
    return d;
  } });
}

export function progressForm(goal) {
  const dlg = openDialog('Registrar progresso', html`<form novalidate><p>${goal.title}</p>
    <label>Progresso: <output>${goal.progress}%</output><input type="range" name="progress" min="0" max="100" step="1" value="${goal.progress}"></label>
    <label>Anotação (opcional)<textarea name="note" rows="2" maxlength="500"></textarea></label>
    <p class="formerror" role="alert"></p>
    <div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Registrar</button></div></form>
    ${goal.history.length ? html`<h3>Histórico</h3><ul class="history">${[...goal.history].reverse().map(h =>
      html`<li><b>${h.progress}%</b> <span>${new Date(h.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span> ${h.note}</li>`)}</ul>` : ''}`);
  const f = dlg.el.querySelector('form');
  const at = new Date().toISOString(); // fixo por janela: repetir após erro não duplica a anotação
  f.addEventListener('input', () => { f.querySelector('output').textContent = f.progress.value + '%'; });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const button = f.querySelector('.primary');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const g = store.get('goals', goal.id);
      if (!g) throw new Error('Este objetivo foi excluído.');
      const progress = Number(f.progress.value);
      const status = progress === 100 ? 'done' : g.status === 'done' || (g.status === 'todo' && progress) ? 'active' : g.status;
      await store.recordProgress(goal.id, { at, progress, note: f.note.value.trim() }, { status });
      dlg.close();
      toast('Progresso registrado');
    } catch (err) { f.querySelector('.formerror').textContent = err.message; button.disabled = false; }
  });
}
