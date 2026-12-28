import * as store from '../store.js';
import { html, icon } from '../ui.js';
import { formatDate, taskState, byDue, fold, addDays, relDay } from '../utils.js';
import { LABELS } from '../forms.js';

export const title = 'Tarefas';
const EMPTY = { q: '', status: 'pending', priority: '', date: '', day: '', project: '' };
const filters = { ...EMPTY };
let expanded = false;

export function taskRow(t, { showProject = true } = {}) {
  const s = taskState(t);
  const project = showProject && store.get('projects', t.projectId);
  const near = t.date && Math.abs(Date.parse(t.date) - Date.parse(store.today())) <= 6 * 864e5;
  const day = t.date ? (near ? relDay(t.date) : formatDate(t.date, store.state.settings.dateFormat)) : '';
  const due = day ? `${day[0].toUpperCase()}${day.slice(1)}${t.time ? ' às ' + t.time : ''}` : '';
  return html`<article class="item task p-${t.priority} ${s}">
    <button class="check" data-toggle="${t.id}" aria-pressed="${t.done}" aria-label="${t.done ? 'Reabrir' : 'Concluir'}: ${t.title}">${t.done ? icon('check') : ''}</button>
    <button class="body" data-edit="tasks" data-id="${t.id}"><strong>${t.title}</strong>
      <span class="meta">${s === 'overdue' ? html`<span class="bad">Atrasada · ${due}</span>` : s === 'soon' ? html`<span class="warn">Vence em breve · ${due}</span>` : due ? html`<span>${due}</span>` : ''}
      <span>${LABELS.priority[t.priority]}<span class="sr"> prioridade</span></span>
      ${project ? html`<span><i class="dot" style="background:${project.color}"></i>${project.name}</span>` : ''}</span></button>
  </article>`;
}

function group(label, list, cls = '') {
  return list.length ? html`<section class="group ${cls}"><h3>${label} <span>${list.length}</span></h3><div class="list">${list.map(t => taskRow(t))}</div></section>` : '';
}

function results() {
  const today = store.today(), q = fold(filters.q);
  const list = store.state.tasks.filter(t =>
    (filters.status === 'all' || t.done === (filters.status === 'done')) &&
    (!filters.priority || t.priority === filters.priority) &&
    (!filters.project || (filters.project === 'none' ? !store.get('projects', t.projectId) : t.projectId === filters.project)) &&
    (!q || fold(`${t.title} ${t.description}`).includes(q)) &&
    (!filters.date ||
      (filters.date === 'overdue' && taskState(t) === 'overdue') ||
      (filters.date === 'today' && t.date === today) ||
      (filters.date === 'week' && t.date >= today && t.date <= addDays(today, 7)) ||
      (filters.date === 'none' && !t.date) ||
      (filters.date === 'day' && (!filters.day || t.date === filters.day)))
  );
  if (!list.length) return html`<div class="empty">${store.state.tasks.length ? 'Nenhuma tarefa com esses filtros.' : 'Nenhuma tarefa ainda.'}<br>
    ${store.state.tasks.length ? html`<button class="btn" data-clear>Limpar filtros</button>` : html`<button class="btn primary" data-new-task="">Criar tarefa</button>`}</div>`;
  const open = list.filter(t => !t.done).sort(byDue);
  const late = open.filter(t => taskState(t) === 'overdue');
  const rest = open.filter(t => !late.includes(t));
  const done = list.filter(t => t.done).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  return html`${group('Atrasadas', late, 'overdue')}
    ${group('Hoje', rest.filter(t => t.date === today))}
    ${group('Próximas', rest.filter(t => t.date > today))}
    ${group('Sem data', rest.filter(t => !t.date))}
    ${group('Datas anteriores', rest.filter(t => t.date && t.date < today))}
    ${group('Concluídas', done)}`;
}

const activeCount = () => ['priority', 'date', 'project'].filter(k => filters[k]).length;

export function render(params) {
  if ([...params.keys()].length) {
    // só aceita filtros conhecidos, com valores conhecidos
    const valid = { q: () => true, day: () => true, project: () => true, status: v => ['pending', 'done', 'all'].includes(v),
      priority: v => ['', 'low', 'medium', 'high'].includes(v), date: v => ['', 'overdue', 'today', 'week', 'none', 'day'].includes(v) };
    Object.assign(filters, EMPTY, { status: 'all' });
    for (const [k, v] of params) if (Object.hasOwn(valid, k) && valid[k](v)) filters[k] = v;
  }
  const select = (name, label, options) => html`<select name="${name}" aria-label="${label}">${options.map(([v, l]) => html`<option value="${v}" ${filters[name] === v ? 'selected' : ''}>${l}</option>`)}</select>`;
  const show = expanded || activeCount() > 0;
  return html`<div class="filters">
    <input type="search" name="q" placeholder="Pesquisar tarefas" aria-label="Pesquisar tarefas" value="${filters.q}">
    <div class="filterline"><div class="seg" role="radiogroup" aria-label="Status">${[['pending', 'Pendentes'], ['done', 'Concluídas'], ['all', 'Todas']].map(([v, l]) =>
      html`<label><input type="radio" name="status" value="${v}" ${filters.status === v ? 'checked' : ''}>${l}</label>`)}</div>
      <button class="btn" data-filters aria-expanded="${show}">Filtros${activeCount() ? ` (${activeCount()})` : ''}</button></div>
    <div class="more" ${show ? '' : 'hidden'}>
    ${select('priority', 'Prioridade', [['', 'Prioridades'], ['high', 'Alta'], ['medium', 'Média'], ['low', 'Baixa']])}
    ${select('date', 'Data', [['', 'Qualquer data'], ['overdue', 'Atrasadas'], ['today', 'Hoje'], ['week', 'Próximos 7 dias'], ['none', 'Sem data'], ['day', 'Escolher dia']])}
    ${select('project', 'Projeto', [['', 'Todo projeto'], ['none', 'Sem projeto'], ...store.state.projects.map(p => [p.id, p.name])])}
    <input type="date" name="day" aria-label="Dia" value="${filters.day}" ${filters.date === 'day' ? '' : 'hidden'}>
    </div></div><div id="results">${results()}</div>`;
}

export function mount(root, rerender) {
  const box = root.querySelector('.filters');
  box.addEventListener('input', e => {
    filters[e.target.name] = e.target.value;
    box.querySelector('[name=day]').hidden = filters.date !== 'day';
    box.querySelector('[data-filters]').textContent = `Filtros${activeCount() ? ` (${activeCount()})` : ''}`;
    root.querySelector('#results').innerHTML = results().toString();
  });
  root.addEventListener('click', e => {
    const toggle = e.target.closest('[data-filters]');
    if (toggle) {
      const more = box.querySelector('.more');
      if (!more.hidden && activeCount()) return; // não esconde filtros em uso
      expanded = more.hidden; more.hidden = !expanded; toggle.setAttribute('aria-expanded', expanded);
    }
    if (e.target.closest('[data-clear]')) { Object.assign(filters, EMPTY, { status: 'all' }); rerender(); }
  });
  // os filtros da URL valem só na chegada
  if (location.hash.includes('?')) history.replaceState(null, '', '#/tasks');
}
