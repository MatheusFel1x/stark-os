import * as store from '../store.js';
import { html, icon } from '../ui.js';
import { formatDate, byDue, toISO } from '../utils.js';
import { LABELS } from '../forms.js';
import { taskRow } from './tasks.js';

export const title = 'Projetos';

const bar = (p) => html`<span class="bar" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p}%"></i></span>`;

export function projectCard(p) {
  const pr = store.progressOf(p.id);
  return html`<a class="panel card" href="#/projects/${encodeURIComponent(p.id)}" style="border-left-color:${p.color}">
    <span class="cardtop"><strong>${p.name}</strong><span class="tag">${LABELS.project[p.status]}</span></span>
    ${bar(pr.percent)}<span class="meta">${pr.percent}% · ${pr.done}/${pr.total} tarefas${p.deadline ? ` · prazo ${formatDate(p.deadline, store.state.settings.dateFormat)}` : ''}</span></a>`;
}

export function render(params, id) {
  const fmt = d => formatDate(d, store.state.settings.dateFormat);
  if (id) {
    const p = store.get('projects', id);
    if (!p) return html`<p class="empty">Projeto não encontrado. <a href="#/projects">Voltar</a></p>`;
    const pr = store.progressOf(id);
    const tasks = store.state.tasks.filter(t => t.projectId === id).sort((a, b) => a.done - b.done || byDue(a, b));
    return html`<a class="back" href="#/projects">${icon('left')} Projetos</a>
      <section class="panel detail" style="border-left-color:${p.color}">
        <div class="cardtop"><h2>${p.name}</h2><span class="tag">${LABELS.project[p.status]}</span></div>
        <p class="pre">${p.description || 'Sem informações ainda. Toque em "Editar projeto" para adicionar.'}</p>
        <p class="meta">Criado em ${fmt(toISO(new Date(p.createdAt)))}${p.deadline ? ` · prazo ${fmt(p.deadline)}` : ''}</p>
        ${bar(pr.percent)}<p class="meta">${pr.percent}% concluído (${pr.done} de ${pr.total} tarefas)</p>
        <button class="btn" data-edit="projects" data-id="${p.id}">Editar projeto</button></section>
      <div class="shead"><h3>Tarefas do projeto</h3><button class="btn primary" data-new-task="${p.id}">Nova tarefa</button></div>
      <div class="list">${tasks.length ? tasks.map(taskRow) : html`<p class="empty">Nenhuma tarefa neste projeto.</p>`}</div>`;
  }
  const order = { active: 0, planned: 1, paused: 2, done: 3 };
  const stark = store.get('projects', store.STARK_ID);
  const list = store.state.projects.filter(p => p.id !== store.STARK_ID).sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  return html`<p class="eyebrow">Ecossistema</p><div class="cards">${projectCard(stark)}</div>
    <p class="eyebrow">Meus projetos</p><div class="cards">${list.length ? list.map(projectCard) : html`<p class="empty">Nenhum projeto pessoal ainda. Toque em + para criar.</p>`}</div>`;
}
