import * as store from '../store.js';
import { html, icon } from '../ui.js';
import { formatDate, taskState, byDue, fold, addDays } from '../utils.js';
import { LABELS } from '../forms.js';

export const title = 'Tarefas';
const filters = { q: '', status: 'pending', priority: '', date: '', day: '', project: '' };

export function taskRow(t) {
  const s = taskState(t);
  const project = store.get('projects', t.projectId);
  const due = t.date ? `${t.date === store.today() ? 'Hoje' : formatDate(t.date, store.state.settings.dateFormat)}${t.time ? ' ' + t.time : ''}` : '';
  return html`<article class="item task ${s}">
    <button class="check" data-toggle="${t.id}" aria-pressed="${t.done}" aria-label="${t.done ? 'Reabrir' : 'Concluir'}: ${t.title}">${t.done ? icon('check') : ''}</button>
    <button class="body" data-edit="tasks" data-id="${t.id}"><strong>${t.title}</strong>
      <span class="meta"><span class="tag p-${t.priority}">${LABELS.priority[t.priority]}</span>
      ${s === 'overdue' ? html`<span class="tag bad">Atrasada</span>` : s === 'soon' ? html`<span class="tag warn">Vence em breve</span>` : s === 'done' ? html`<span class="tag ok">Concluída</span>` : ''}
      ${due ? html`<span>${due}</span>` : ''}${project ? html`<span><i class="dot" style="background:${project.color}"></i>${project.name}</span>` : ''}</span></button>
  </article>`;
}

function results() {
  const today = store.today(), q = fold(filters.q);
  const list = store.state.tasks.filter(t =>
    (filters.status === 'all' || t.done === (filters.status === 'done')) &&
    (!filters.priority || t.priority === filters.priority) &&
    (!filters.project || (filters.project === 'none' ? !t.projectId : t.projectId === filters.project)) &&
    (!q || fold(`${t.title} ${t.description}`).includes(q)) &&
    (!filters.date ||
      (filters.date === 'overdue' && taskState(t) === 'overdue') ||
      (filters.date === 'today' && t.date === today) ||
      (filters.date === 'week' && t.date >= today && t.date <= addDays(today, 7)) ||
      (filters.date === 'none' && !t.date) ||
      (filters.date === 'day' && (!filters.day || t.date === filters.day)))
  ).sort((a, b) => a.done - b.done || (a.done ? b.completedAt.localeCompare(a.completedAt) : byDue(a, b)));
  return html`<p class="count">${list.length} ${list.length === 1 ? 'tarefa' : 'tarefas'}</p>
    <div class="list">${list.length ? list.map(taskRow) : html`<p class="empty">${store.state.tasks.length ? 'Nenhuma tarefa com esses filtros.' : 'Você ainda não criou tarefas. Toque em + para começar.'}</p>`}</div>`;
}

export function render(params) {
  if ([...params.keys()].length) Object.assign(filters, { q: '', status: 'all', priority: '', date: '', day: '', project: '' }, Object.fromEntries(params));
  const select = (name, label, options) => html`<select name="${name}" aria-label="${label}">${options.map(([v, l]) => html`<option value="${v}" ${filters[name] === v ? 'selected' : ''}>${l}</option>`)}</select>`;
  return html`<div class="filters">
    <input type="search" name="q" placeholder="Pesquisar tarefas" aria-label="Pesquisar tarefas" value="${filters.q}">
    ${select('status', 'Status', [['pending', 'Pendentes'], ['done', 'Concluídas'], ['all', 'Todos os status']])}
    ${select('priority', 'Prioridade', [['', 'Prioridades'], ['high', 'Alta'], ['medium', 'Média'], ['low', 'Baixa']])}
    ${select('date', 'Data', [['', 'Qualquer data'], ['overdue', 'Atrasadas'], ['today', 'Hoje'], ['week', 'Próximos 7 dias'], ['none', 'Sem data'], ['day', 'Escolher dia']])}
    ${select('project', 'Projeto', [['', 'Todo projeto'], ['none', 'Sem projeto'], ...store.state.projects.map(p => [p.id, p.name])])}
    <input type="date" name="day" aria-label="Dia" value="${filters.day}" ${filters.date === 'day' ? '' : 'hidden'}>
  </div><div id="results">${results()}</div>`;
}

export function mount(root) {
  const box = root.querySelector('.filters');
  box.addEventListener('input', e => {
    filters[e.target.name] = e.target.value;
    box.querySelector('[name=day]').hidden = filters.date !== 'day';
    root.querySelector('#results').innerHTML = results().toString();
  });
  // os filtros da URL valem só na chegada
  if (location.hash.includes('?')) history.replaceState(null, '', '#/tasks');
}
