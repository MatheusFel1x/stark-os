import * as store from '../store.js';
import { html, icon } from '../ui.js';
import { addDays, weekStart, formatDate, longDate, weekdayShort, byDue, nowTime, toMinutes, relDay } from '../utils.js';
import { taskRow } from './tasks.js';

export const title = 'Agenda';
export const view = { mode: 'day', date: '' };

export function eventRow(e, showDate = false) {
  const past = e.date < store.today() || (e.date === store.today() && e.end <= nowTime());
  return html`<article class="item event ${past ? 'past' : ''}"><button class="body" data-edit="events" data-id="${e.id}">
    <span class="when">${e.start}<small>${e.end}</small></span>
    <span class="what"><strong>${e.title}</strong>${showDate ? html`<span class="meta">${relDay(e.date)}${e.date === store.today() ? '' : ', ' + formatDate(e.date, store.state.settings.dateFormat)}</span>` : ''}
    ${e.description ? html`<span class="meta clip">${e.description}</span>` : ''}</span></button></article>`;
}

const duration = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}` : `${m} min`;

function timeline(events, date) {
  const now = date === store.today() ? nowTime() : null;
  const rows = [];
  let placed = false, lastEnd = '';
  for (const e of events) {
    if (now && !placed && e.start > now) { rows.push(html`<div class="nowline">Agora ${now}</div>`); placed = true; }
    if (lastEnd && e.start > lastEnd && toMinutes(e.start) - toMinutes(lastEnd) >= 30)
      rows.push(html`<div class="gap">${duration(toMinutes(e.start) - toMinutes(lastEnd))} livres</div>`);
    rows.push(eventRow(e));
    if (e.end > lastEnd) lastEnd = e.end;
  }
  if (now && !placed && events.length) rows.push(html`<div class="nowline">Agora ${now}</div>`);
  return rows;
}

function dayBlock(date, compact) {
  const events = store.state.events.filter(e => e.date === date).sort((a, b) => a.start.localeCompare(b.start));
  const tasks = store.state.tasks.filter(t => t.date === date).sort(byDue);
  const clash = events.some((e, i) => events.some((o, j) => j > i && o.start < e.end));
  const fmt = formatDate(date, store.state.settings.dateFormat);
  return html`<section class="day ${date === store.today() ? 'today' : ''}">
    ${compact ? html`<div class="shead"><button class="daylink" data-day="${date}">${weekdayShort(date)} ${date.slice(8)}</button>
      <button class="iconbtn" data-new-event="${date}" aria-label="Novo compromisso em ${fmt}">${icon('plus')}</button></div>` : ''}
    ${clash ? html`<p class="warnline">Há horários sobrepostos.</p>` : ''}
    ${events.length ? html`<div class="list">${compact ? events.map(e => eventRow(e)) : timeline(events, date)}</div>`
      : compact ? '' : html`<div class="empty">Nenhum compromisso neste dia.<br><button class="btn" data-new-event="${date}">Marcar compromisso</button></div>`}
    ${tasks.length ? html`<h3>Tarefas com prazo</h3><div class="list">${tasks.map(t => taskRow(t, { showProject: !compact }))}</div>` : ''}
    ${compact && !events.length && !tasks.length ? html`<p class="empty">Livre</p>` : ''}</section>`;
}

export function render() {
  const date = view.date || store.today();
  const start = weekStart(date);
  const week = view.mode === 'week';
  const fmt = d => formatDate(d, store.state.settings.dateFormat);
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(start, i));
  const busy = d => store.state.events.some(e => e.date === d) || store.state.tasks.some(t => t.date === d && !t.done);
  return html`<div class="toolbar">
    <div class="seg" role="group" aria-label="Visualização">
      <button data-mode="day" aria-pressed="${!week}">Dia</button><button data-mode="week" aria-pressed="${week}">Semana</button></div>
    <div class="pager"><button class="iconbtn" data-step="-1" aria-label="Anterior">${icon('left')}</button>
      <button class="btn" data-today>Hoje</button>
      <button class="iconbtn" data-step="1" aria-label="Próximo">${icon('right')}</button></div>
    <input type="date" value="${date}" aria-label="Ir para data" data-goto></div>
  <h2 class="range">${week ? `${fmt(start)} a ${fmt(addDays(start, 6))}` : longDate(date)}</h2>
  ${week ? html`<div class="week">${days.map(d => dayBlock(d, true))}</div>`
    : html`<div class="strip">${days.map(d => html`<button class="${d === store.today() ? 'today' : ''}" data-pick="${d}" aria-pressed="${d === date}" aria-label="${longDate(d)}${busy(d) ? ', com itens' : ''}">${weekdayShort(d)}<b>${d.slice(8)}</b><i class="${busy(d) ? 'has' : ''}"></i></button>`)}</div>${dayBlock(date, false)}`}`;
}

export function mount(root, rerender) {
  root.querySelector('[data-goto]').addEventListener('change', e => { if (e.target.value) { view.date = e.target.value; rerender(); } });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-mode],[data-step],[data-today],[data-day],[data-pick]');
    if (!b) return;
    if (b.dataset.mode) view.mode = b.dataset.mode;
    if (b.dataset.step) view.date = addDays(view.date || store.today(), Number(b.dataset.step) * (view.mode === 'week' ? 7 : 1));
    if (b.hasAttribute('data-today')) view.date = '';
    if (b.dataset.pick) view.date = b.dataset.pick;
    if (b.dataset.day) { view.date = b.dataset.day; view.mode = 'day'; }
    rerender();
  });
}
