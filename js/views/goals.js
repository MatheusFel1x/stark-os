import * as store from '../store.js';
import { html, report } from '../ui.js';
import { formatDate } from '../utils.js';
import { LABELS, progressForm } from '../forms.js';

export const title = 'Objetivos';

function card(g) {
  const late = g.status !== 'done' && g.deadline && g.deadline < store.today();
  return html`<article class="panel goal ${g.status}">
    <button class="body" data-edit="goals" data-id="${g.id}"><span class="cardtop"><strong>${g.title}</strong><span class="tag ${g.status === 'done' ? 'ok' : ''}">${LABELS.goal[g.status]}</span></span>
      ${g.description ? html`<span class="meta clip">${g.description}</span>` : ''}
      ${g.deadline ? html`<span class="meta">Prazo ${formatDate(g.deadline, store.state.settings.dateFormat)}${late ? html` <span class="tag bad">Atrasado</span>` : ''}</span>` : ''}</button>
    <span class="bar"><i style="width:${g.progress}%"></i></span>
    <div class="goalfoot"><b>${g.progress}%</b><button class="btn" data-progress="${g.id}">Progresso</button>
    ${g.status !== 'done' ? html`<button class="btn" data-complete="${g.id}">Concluir</button>` : ''}</div></article>`;
}

export function render() {
  const order = { active: 0, todo: 1, paused: 2, done: 3 };
  const list = [...store.state.goals].sort((a, b) => order[a.status] - order[b.status] || (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  return html`<div class="cards">${list.length ? list.map(card) : html`<p class="empty">Nenhum objetivo ainda. Toque em + para criar o primeiro.</p>`}</div>`;
}

export function mount(root) {
  root.onclick = async e => {
    const p = e.target.closest('[data-progress]'), c = e.target.closest('[data-complete]');
    if (p) progressForm(store.get('goals', p.dataset.progress));
    if (c) {
      const g = store.get('goals', c.dataset.complete);
      c.disabled = true;
      try { await store.save('goals', { ...g, status: 'done', history: [...g.history, { at: new Date().toISOString(), progress: 100, note: 'Concluído' }] }); }
      catch (err) { report(err); }
    }
  };
}
