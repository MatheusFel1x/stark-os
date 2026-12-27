import * as store from '../store.js';
import { html, icon, toast, report } from '../ui.js';
import { longDate, formatDate, nowTime, taskState, byDue, addDays, toISO, toMinutes, plural, weekdayShort } from '../utils.js';
import { taskRow } from './tasks.js';
import { eventRow } from './schedule.js';

export const title = 'Início';

// Linha do dia: compromissos como blocos, prazos como losangos, "agora" como marcador.
function dayline(events, tasks, time) {
  const timed = tasks.filter(t => t.time);
  const mins = [...events.flatMap(e => [toMinutes(e.start), toMinutes(e.end)]), ...timed.map(t => toMinutes(t.time))];
  const from = Math.min(6, ...mins.map(m => Math.floor(m / 60))) * 60;
  const to = Math.max(23, ...mins.map(m => Math.ceil(m / 60))) * 60;
  const x = m => Math.min(100, Math.max(0, (m - from) / (to - from) * 100));
  const lanes = [];
  const blocks = [...events].sort((a, b) => a.start.localeCompare(b.start)).map(e => {
    let lane = lanes.findIndex(end => end <= e.start);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = e.end;
    return { e, lane };
  });
  const h = 40 / Math.max(1, lanes.length);
  const current = events.find(e => e.start <= time && e.end > time);
  const next = events.filter(e => e.start > time).sort((a, b) => a.start.localeCompare(b.start))[0];
  const status = current ? `Agora: ${current.title}, até ${current.end}.`
    : next ? `Livre até ${next.start}. Depois: ${next.title}.`
    : events.length ? 'Sem mais compromissos hoje.' : 'Dia sem compromissos marcados.';
  const nowM = toMinutes(time);
  const mid = Math.round((from + to) / 120);
  return html`<section class="dayline" aria-label="Linha do dia"><h3>Linha do dia</h3>
    <div class="track" style="--hour:${100 / ((to - from) / 60)}%" aria-hidden="true">
      ${blocks.map(({ e, lane }) => html`<span class="block ${e.end <= time ? 'past' : ''}" title="${e.start} ${e.title}" style="left:${x(toMinutes(e.start))}%;width:${x(toMinutes(e.end)) - x(toMinutes(e.start))}%;--y:${8 + lane * h}px;--h:${h}px"></span>`)}
      ${timed.map(t => html`<span class="pin" title="${t.time} ${t.title}" style="left:${x(toMinutes(t.time))}%"></span>`)}
      ${nowM >= from && nowM <= to ? html`<span class="now" style="left:${x(nowM)}%"></span>` : ''}
    </div>
    <div class="hours" aria-hidden="true"><span>${from / 60}h</span><span>${mid}h</span><span>${to / 60}h</span></div>
    <p>${status}</p></section>`;
}

function week(tasks, today) {
  const days = [6, 5, 4, 3, 2, 1, 0].map(n => addDays(today, -n));
  const count = days.map(d => tasks.filter(t => t.done && t.completedAt && toISO(new Date(t.completedAt)) === d).length);
  const max = Math.max(1, ...count), total = count.reduce((a, b) => a + b, 0);
  return html`<section><div class="shead"><h3>Seu ritmo</h3></div><div class="panel">
    <p class="muted">${total ? `${plural(total, 'tarefa concluída', 'tarefas concluídas')} nos últimos 7 dias.` : 'Nenhuma tarefa concluída nos últimos 7 dias.'}</p>
    <div class="weekstats"><svg viewBox="0 0 210 92" role="img" aria-label="Concluídas por dia: ${days.map((d, i) => `${weekdayShort(d)} ${count[i]}`).join(', ')}">
      ${new Array(7).fill(0).map((_, i) => {
        const h = count[i] ? Math.max(8, count[i] / max * 56) : 2, cx = 15 + i * 30;
        return svg(cx, h, count[i], weekdayShort(days[i]), i === 6);
      })}</svg></div>
    <div class="counts"><a href="#/tasks?status=pending"><b data-stat="pending">${tasks.filter(t => !t.done).length}</b> pendentes</a>
      <a href="#/tasks?status=done"><b data-stat="done">${tasks.filter(t => t.done).length}</b> concluídas</a></div></div></section>`;
}
// fragmentos dentro de <svg> precisam ser montados pelo mesmo template seguro
const svg = (cx, h, n, label, today) => html`<rect class="${today ? 'today' : ''}" x="${cx - 9}" y="${74 - h}" width="18" height="${h}" rx="2"></rect>
  ${n ? html`<text x="${cx}" y="${68 - h}">${n}</text>` : ''}<text x="${cx}" y="89">${label}</text>`;

export function render() {
  const { tasks, events, projects, settings } = store.state;
  const today = store.today(), time = nowTime(), hour = new Date().getHours();
  const greet = hour < 5 ? 'Boa noite' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const pending = tasks.filter(t => !t.done).sort(byDue);
  const overdue = pending.filter(t => taskState(t) === 'overdue');
  const dueToday = pending.filter(t => t.date === today);
  const todayEvents = events.filter(e => e.date === today);
  const upcoming = events.filter(e => e.date > today || (e.date === today && e.end > time))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 4);
  const rank = t => (taskState(t) === 'overdue' ? 0 : t.date === today ? 1 : taskState(t) === 'soon' ? 2 : 3) * 3 + { high: 0, medium: 1, low: 2 }[t.priority];
  const important = pending.filter(t => t.priority === 'high' || t.date === today || ['overdue', 'soon'].includes(taskState(t)))
    .sort((a, b) => rank(a) - rank(b) || byDue(a, b));
  const [focus, ...others] = important;
  const active = projects.filter(p => p.status === 'active');
  return html`<div class="dash">
  <section class="hero wide"><h2>${greet}${settings.name ? `, ${settings.name}` : ''}</h2>
    <p>${longDate(today)[0].toUpperCase() + longDate(today).slice(1)} (${formatDate(today, settings.dateFormat)})</p>
    <p>${plural(dueToday.length, 'tarefa', 'tarefas')} para hoje e ${plural(todayEvents.length, 'compromisso', 'compromissos')}.${overdue.length ? html` <a class="bad" href="#/tasks?date=overdue">${plural(overdue.length, 'tarefa atrasada', 'tarefas atrasadas')}</a>` : ''}</p></section>
  <div class="col">
    ${dayline(todayEvents, tasks.filter(t => t.date === today && !t.done), time)}
    ${focus ? html`<section class="focus"><h3>Comece por aqui</h3>${taskRow(focus)}</section>` : ''}
    <form class="quick" data-quick><input name="title" maxlength="140" placeholder="Nova tarefa para hoje" aria-label="Nova tarefa para hoje" autocomplete="off" enterkeyhint="done"><button class="btn primary">Adicionar</button></form>
    <div class="shortcuts">
      <button data-new-task="">${icon('tasks')}Tarefa</button><button data-new-event="${today}">${icon('calendar')}Compromisso</button>
      <button data-new="projects">${icon('projects')}Projeto</button><button data-new="goals">${icon('goals')}Objetivo</button></div>
    <section><div class="shead"><h3>Prioridades</h3><a href="#/tasks">Ver tarefas</a></div>
      ${others.length ? html`<div class="list">${others.slice(0, 5).map(t => taskRow(t))}</div>` : html`<p class="empty">${focus ? 'Nada mais urgente além da tarefa acima.' : 'Nada urgente. Entram aqui tarefas de hoje, atrasadas ou de prioridade alta.'}</p>`}</section>
  </div>
  <div class="col">
    <section><div class="shead"><h3>Próximos compromissos</h3><a href="#/schedule">Ver agenda</a></div>
      ${upcoming.length ? html`<div class="list">${upcoming.map(e => eventRow(e, true))}</div>` : html`<p class="empty">Nenhum compromisso à frente.</p>`}</section>
    <section><div class="shead"><h3>Projetos ativos</h3><a href="#/projects">Ver projetos</a></div>
      ${active.length ? html`<div class="list">${active.map(p => { const pr = store.progressOf(p.id); return html`<a class="projrow" href="#/projects/${encodeURIComponent(p.id)}" style="--tone:${p.color}">
        <span><strong>${p.name}</strong><span class="muted">${pr.done}/${pr.total}</span></span><span class="bar"><i style="width:${pr.percent}%"></i></span></a>`; })}</div>` : html`<p class="empty">Marque um projeto como "Ativo" para acompanhá-lo aqui.</p>`}</section>
    ${week(tasks, today)}
  </div></div>`;
}

export function mount(root) {
  const f = root.querySelector('[data-quick]');
  let busy = false;
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const value = f.title.value.trim();
    if (!value) return toast('Digite o título da tarefa.', { error: true });
    if (busy) return;
    busy = true;
    const button = f.querySelector('button');
    button.disabled = true; button.textContent = 'Salvando…';
    f.title.value = '';
    try { await store.save('tasks', { title: value, date: store.today(), priority: 'medium' }); toast('Tarefa criada para hoje'); }
    catch (err) { f.title.value = value; report(err); }
    button.disabled = false; button.textContent = 'Adicionar';
    busy = false;
  });
}
