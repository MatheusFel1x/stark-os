import * as store from '../store.js';
import { html, report } from '../ui.js';
import { formatDate, toISO, daysBetween, relDay } from '../utils.js';
import { LABELS, progressForm } from '../forms.js';

export const title = 'Objetivos';

function card(g) {
  const done = g.status === 'done';
  const late = !done && g.deadline && g.deadline < store.today();
  // tempo já decorrido entre a criação e o prazo, para comparar com o progresso
  const created = toISO(new Date(g.createdAt));
  const span = g.deadline ? daysBetween(created, g.deadline) : 0;
  const elapsed = !done && !late && span > 0 ? Math.round(Math.min(1, Math.max(0, daysBetween(created, store.today()) / span)) * 100) : null;
  const note = [...g.history].reverse().find(h => h.note && h.note !== 'Concluído')?.note;
  return html`<article class="panel goal ${g.status}">
    <button class="body" data-edit="goals" data-id="${g.id}"><strong>${g.title}</strong><span class="tag ${g.status}">${LABELS.goal[g.status]}</span>
      ${g.description ? html`<span class="meta clip">${g.description}</span>` : ''}
      ${g.deadline ? html`<span class="meta"><span class="${late ? 'bad' : ''}">${late ? 'Atrasado · ' : ''}Prazo ${formatDate(g.deadline, store.state.settings.dateFormat)}${done ? '' : ` (${relDay(g.deadline)})`}</span></span>` : ''}</button>
    <span class="steps" role="progressbar" aria-label="Progresso de ${g.title}" aria-valuenow="${g.progress}" aria-valuemin="0" aria-valuemax="100"><i style="--p:${g.progress}%"></i></span>
    ${elapsed ? html`<p class="meta">${elapsed}% do tempo até o prazo já passou.</p>` : ''}
    ${note ? html`<p class="meta clip">Última anotação: ${note}</p>` : ''}
    <div class="goalfoot"><span class="pct">${g.progress}%</span><button class="btn" data-progress="${g.id}">Registrar progresso</button>
    ${done ? '' : html`<button class="btn" data-complete="${g.id}">Concluir</button>`}</div></article>`;
}

export function render() {
  const order = { active: 0, todo: 1, paused: 2, done: 3 };
  const list = [...store.state.goals].sort((a, b) => order[a.status] - order[b.status] || (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  return html`<div class="cards">${list.length ? list.map(card) : html`<div class="empty">Nenhum objetivo ainda.<br><button class="btn primary" data-new="goals">Criar objetivo</button></div>`}</div>`;
}

export function mount(root) {
  root.addEventListener('click', async e => {
    const p = e.target.closest('[data-progress]'), c = e.target.closest('[data-complete]');
    if (p) progressForm(store.get('goals', p.dataset.progress));
    if (c) {
      const g = store.get('goals', c.dataset.complete);
      c.disabled = true;
      try { await store.save('goals', { ...g, status: 'done', history: [...g.history, { at: new Date().toISOString(), progress: 100, note: 'Concluído' }] }); }
      catch (err) { c.disabled = false; report(err); }
    }
  });
}
