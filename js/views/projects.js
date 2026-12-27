import * as store from '../store.js';
import { html, icon, ring, toast, report } from '../ui.js';
import { formatDate, byDue, toISO, relDay, plural } from '../utils.js';
import { LABELS } from '../forms.js';
import { taskRow } from './tasks.js';

export const title = 'Projetos';
let tab = 'pending', tabOf = '';

function deadline(p) {
  if (!p.deadline) return '';
  const late = p.status !== 'done' && p.deadline < store.today();
  return html`<span class="${late ? 'bad' : ''}">Prazo ${formatDate(p.deadline, store.state.settings.dateFormat)}${p.status === 'done' ? '' : ` (${relDay(p.deadline)})`}</span>`;
}

export function projectCard(p) {
  const pr = store.progressOf(p.id);
  return html`<a class="panel card ${p.id === store.STARK_ID ? 'stark' : ''}" href="#/projects/${encodeURIComponent(p.id)}" style="--tone:${p.color}">
    ${ring(pr.percent)}<div><strong>${p.name}</strong><span class="tag ${p.status}">${LABELS.project[p.status]}</span>
    <span class="meta"><span>${pr.total ? `${pr.done} de ${plural(pr.total, 'tarefa', 'tarefas')}` : 'Sem tarefas'}</span>${deadline(p)}</span></div></a>`;
}

export function render(params, id) {
  if (id) {
    const p = store.get('projects', id);
    if (!p) return html`<p class="empty">Projeto não encontrado. <a href="#/projects">Voltar</a></p>`;
    if (tabOf !== id) { tab = 'pending'; tabOf = id; }
    const pr = store.progressOf(id);
    const all = store.state.tasks.filter(t => t.projectId === id);
    const list = all.filter(t => tab === 'all' || t.done === (tab === 'done')).sort((a, b) => a.done - b.done || byDue(a, b));
    return html`<a class="back" href="#/projects">${icon('left')} Todos os projetos</a>
      <section class="panel detail ${id === store.STARK_ID ? 'stark' : ''}" style="--tone:${p.color}">
        <div class="detailhead">${ring(pr.percent)}<div><h2>${p.name}</h2><span class="tag ${p.status}">${LABELS.project[p.status]}</span>
          <span class="meta"><span>${pr.done} de ${plural(pr.total, 'tarefa', 'tarefas')}</span>${deadline(p)}</span></div></div>
        <p class="pre">${p.description || 'Sem informações ainda. Use "Editar projeto" para descrever.'}</p>
        <p class="meta">Criado em ${formatDate(toISO(new Date(p.createdAt)), store.state.settings.dateFormat)}</p>
        <button class="btn" data-edit="projects" data-id="${p.id}">Editar projeto</button></section>
      <div class="projtools"><div class="shead"><h3>Tarefas do projeto</h3><button class="btn primary" data-new-task="${p.id}">Nova tarefa</button></div>
        <form class="quick" data-quick="${p.id}"><input name="title" maxlength="140" placeholder="Adicionar tarefa rápida" aria-label="Adicionar tarefa rápida a ${p.name}" autocomplete="off" enterkeyhint="done"><button class="btn">Adicionar</button></form>
        <div class="seg" role="group" aria-label="Mostrar">${[['pending', 'Pendentes', pr.total - pr.done], ['done', 'Concluídas', pr.done], ['all', 'Todas', pr.total]].map(([v, l, n]) => html`<button data-tab="${v}" aria-pressed="${tab === v}">${l} (${n})</button>`)}</div></div>
      ${list.length ? html`<div class="list">${list.map(t => taskRow(t, { showProject: false }))}</div>`
        : html`<p class="empty">${!all.length ? 'Nenhuma tarefa neste projeto.' : tab === 'pending' ? 'Tudo concluído neste projeto.' : 'Nenhuma tarefa concluída.'}</p>`}`;
  }
  const order = { active: 0, planned: 1, paused: 2, done: 3 };
  const stark = store.get('projects', store.STARK_ID);
  const list = store.state.projects.filter(p => p.id !== store.STARK_ID).sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  return html`<div class="cards">${projectCard(stark)}</div>
    <h3 class="section-title">Meus projetos</h3><div class="cards">${list.length ? list.map(projectCard) : html`<div class="empty">Nenhum projeto pessoal ainda.<br><button class="btn primary" data-new="projects">Criar projeto</button></div>`}</div>`;
}

export function mount(root, rerender) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (b) { tab = b.dataset.tab; rerender(); }
  });
  const f = root.querySelector('form[data-quick]');
  f?.addEventListener('submit', async e => {
    e.preventDefault();
    const button = f.querySelector('button'), value = f.title.value.trim();
    if (button.disabled) return;
    if (!value) return toast('Digite o título da tarefa.', { error: true });
    button.disabled = true; button.textContent = 'Salvando…';
    try { await store.save('tasks', { title: value, projectId: f.dataset.quick }); toast('Tarefa adicionada'); }
    catch (err) { button.disabled = false; button.textContent = 'Adicionar'; report(err); }
  });
}
