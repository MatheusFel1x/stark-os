import * as store from '../store.js';
import { html, icon } from '../ui.js';
import { addDays, weekStart, formatDate, longDate, weekdayShort, byDue } from '../utils.js';
import { taskRow } from './tasks.js';

export const title = 'Agenda';
export const view = { mode: 'day', date: '' };

export function eventRow(e, showDate = false) {
  return html`<article class="item event"><button class="body" data-edit="events" data-id="${e.id}">
    <span class="time">${showDate ? (e.date === store.today() ? 'Hoje · ' : formatDate(e.date, store.state.settings.dateFormat) + ' · ') : ''}${e.start}–${e.end}</span>
    <strong>${e.title}</strong>${e.description ? html`<span class="meta clip">${e.description}</span>` : ''}</button></article>`;
}

function dayBlock(date, compact) {
  const events = store.state.events.filter(e => e.date === date).sort((a, b) => a.start.localeCompare(b.start));
  const tasks = store.state.tasks.filter(t => t.date === date).sort(byDue);
  const clash = events.some((e, i) => events.some((o, j) => j > i && o.start < e.end));
  const empty = !events.length && !tasks.length;
  return html`<section class="day ${date === store.today() ? 'today' : ''}">
    ${compact ? html`<div class="shead"><button class="daylink" data-day="${date}">${weekdayShort(date)} · ${formatDate(date, store.state.settings.dateFormat)}</button>
      <button class="iconbtn" data-new-event="${date}" aria-label="Novo compromisso em ${formatDate(date, store.state.settings.dateFormat)}">${icon('plus')}</button></div>` : ''}
    ${clash ? html`<p class="warnline">Há compromissos com horários sobrepostos.</p>` : ''}
    <div class="list">${events.map(e => eventRow(e))}
    ${tasks.length ? html`<p class="eyebrow">Tarefas com prazo</p>${tasks.map(taskRow)}` : ''}
    ${empty ? html`<p class="empty">${compact ? 'Livre' : 'Nada marcado para este dia.'}</p>` : ''}</div></section>`;
}

export function render() {
  const date = view.date || store.today();
  const start = weekStart(date);
  const week = view.mode === 'week';
  const fmt = d => formatDate(d, store.state.settings.dateFormat);
  return html`<div class="toolbar">
    <div class="seg" role="group" aria-label="Visualização">
      <button data-mode="day" aria-pressed="${!week}">Dia</button><button data-mode="week" aria-pressed="${week}">Semana</button></div>
    <div class="pager"><button class="iconbtn" data-step="-1" aria-label="Anterior">${icon('left')}</button>
      <button class="btn" data-today>Hoje</button>
      <button class="iconbtn" data-step="1" aria-label="Próximo">${icon('right')}</button></div>
    <input type="date" value="${date}" aria-label="Ir para data" data-goto></div>
  <h2 class="range">${week ? `${fmt(start)} a ${fmt(addDays(start, 6))}` : longDate(date)}</h2>
  ${week ? html`<div class="week">${[0, 1, 2, 3, 4, 5, 6].map(i => dayBlock(addDays(start, i), true))}</div>` : dayBlock(date, false)}`;
}

export function mount(root, rerender) {
  root.querySelector('[data-goto]').addEventListener('change', e => { if (e.target.value) { view.date = e.target.value; rerender(); } });
  root.onclick = e => {
    const b = e.target.closest('[data-mode],[data-step],[data-today],[data-day]');
    if (!b) return;
    if (b.dataset.mode) view.mode = b.dataset.mode;
    if (b.dataset.step) view.date = addDays(view.date || store.today(), Number(b.dataset.step) * (view.mode === 'week' ? 7 : 1));
    if (b.hasAttribute('data-today')) view.date = '';
    if (b.dataset.day) { view.date = b.dataset.day; view.mode = 'day'; }
    rerender();
  };
}
