import * as store from '../store.js';
import { html, toast, report } from '../ui.js';
import { longDate, formatDate, nowTime, taskState, byDue } from '../utils.js';
import { taskRow } from './tasks.js';
import { eventRow } from './schedule.js';
import { projectCard } from './projects.js';

export const title = 'Início';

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
  const priority = pending.filter(t => t.priority === 'high' || ['overdue', 'soon'].includes(taskState(t))).slice(0, 5);
  const active = projects.filter(p => p.status === 'active');
  const n = (q, one, many) => `${q} ${q === 1 ? one : many}`;
  return html`
  <section class="hero"><p class="eyebrow">${longDate(today)} · ${formatDate(today, settings.dateFormat)}</p>
    <h2>${greet}${settings.name ? `, ${settings.name}` : ''}</h2>
    <p>Hoje: ${n(dueToday.length, 'tarefa', 'tarefas')} com prazo e ${n(todayEvents.length, 'compromisso', 'compromissos')}.${overdue.length ? html` <a class="bad" href="#/tasks?date=overdue">${n(overdue.length, 'tarefa atrasada', 'tarefas atrasadas')}</a>` : ''}</p></section>
  <div class="stats">
    <a class="panel stat" href="#/tasks?status=pending"><b data-stat="pending">${pending.length}</b><span>Pendentes</span></a>
    <a class="panel stat" href="#/tasks?status=done"><b data-stat="done">${tasks.length - pending.length}</b><span>Concluídas</span></a>
  </div>
  <form class="quick panel" data-quick><input name="title" maxlength="140" placeholder="Nova tarefa para hoje" aria-label="Nova tarefa para hoje" autocomplete="off"><button class="btn primary">Adicionar</button></form>
  <div class="grid">
    <section><div class="shead"><h3>Próximos compromissos</h3><a href="#/schedule">Agenda</a></div>
      <div class="list">${upcoming.length ? upcoming.map(e => eventRow(e, true)) : html`<p class="empty">Nenhum compromisso à frente.</p>`}</div></section>
    <section><div class="shead"><h3>Tarefas prioritárias</h3><a href="#/tasks">Todas</a></div>
      <div class="list">${priority.length ? priority.map(taskRow) : html`<p class="empty">Nada urgente. Aqui aparecem as de prioridade alta, atrasadas ou que vencem em 48 h.</p>`}</div></section>
    <section class="wide"><div class="shead"><h3>Projetos ativos</h3><a href="#/projects">Projetos</a></div>
      <div class="cards">${active.length ? active.map(projectCard) : html`<p class="empty">Nenhum projeto ativo.</p>`}</div></section>
  </div>`;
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
    f.title.value = '';
    try { await store.save('tasks', { title: value, date: store.today(), priority: 'medium' }); toast('Tarefa criada para hoje'); }
    catch (err) { f.title.value = value; report(err); }
    busy = false;
  });
}
