import * as store from './store.js';
import { html, icon, toast, report } from './ui.js';
import { taskForm, eventForm, projectForm, goalForm } from './forms.js';
import * as dashboard from './views/dashboard.js';
import * as tasks from './views/tasks.js';
import * as schedule from './views/schedule.js';
import * as projects from './views/projects.js';
import * as goals from './views/goals.js';
import * as settings from './views/settings.js';

const routes = { '': dashboard, tasks, schedule, projects, goals, settings };
const NAV = [['', 'Início', 'home'], ['tasks', 'Tarefas', 'tasks'], ['schedule', 'Agenda', 'calendar'], ['projects', 'Projetos', 'projects'], ['goals', 'Metas', 'goals'], ['settings', 'Ajustes', 'settings']];
const $ = id => document.getElementById(id);

const route = () => {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const [name, id] = path.split('/');
  return { name: routes[name] ? name : '', id: id ? decodeURIComponent(id) : '', params: new URLSearchParams(query) };
};

function applySettings() {
  const s = store.state.settings, root = document.documentElement;
  const theme = s.theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : s.theme;
  Object.assign(root.dataset, { theme, accent: s.accent, motion: s.motion ? 'on' : 'off' });
  document.querySelector('meta[name=theme-color]').content = theme === 'light' ? '#f3f6fa' : '#0a0e15';
}

function render() {
  const { name, id, params } = route();
  const view = routes[name];
  applySettings();
  $('nav').innerHTML = html`<span class="brand">STARK<b>OS</b></span><nav>${NAV.map(([r, label, i]) =>
    html`<a href="#/${r}" class="nav-${r || 'home'}" ${r === name ? html`aria-current="page"` : ''}>${icon(i)}<span>${label}</span></a>`)}</nav>`.toString();
  $('top').innerHTML = html`<h1>${view.title}</h1><a class="iconbtn gear" href="#/settings" aria-label="Ajustes">${icon('settings')}</a>`.toString();
  // elemento novo a cada render: evita ouvintes duplicados
  const old = $('view'), main = old.cloneNode(false);
  main.innerHTML = view.render(params, id).toString();
  old.replaceWith(main);
  view.mount?.(main, render);
  const fab = $('fab');
  const create = { '': taskForm, tasks: taskForm, schedule: () => eventForm({ date: schedule.view.date || store.today() }), projects: id ? () => taskForm({ projectId: id }) : () => projectForm(), goals: goalForm }[name];
  const label = { schedule: 'Novo compromisso', projects: id ? 'Nova tarefa' : 'Novo projeto', goals: 'Novo objetivo' }[name] || 'Nova tarefa';
  fab.hidden = !create || (id && !store.get('projects', id));
  fab.innerHTML = icon('plus').toString();
  fab.setAttribute('aria-label', label);
  fab.title = label;
  fab.onclick = () => create();
}

document.addEventListener('click', async e => {
  const toggle = e.target.closest('[data-toggle]');
  if (toggle) {
    toggle.disabled = true;
    try { await store.toggleTask(toggle.dataset.toggle); } catch (err) { toggle.disabled = false; report(err); }
    return;
  }
  const edit = e.target.closest('[data-edit]');
  if (edit) {
    const { edit: c, id } = edit.dataset;
    const record = store.get(c, id);
    if (record) ({ tasks: taskForm, events: eventForm, projects: projectForm, goals: goalForm })[c](record);
  }
  const nt = e.target.closest('[data-new-task]');
  if (nt) taskForm({ projectId: nt.dataset.newTask });
  const ne = e.target.closest('[data-new-event]');
  if (ne) eventForm({ date: ne.dataset.newEvent });
});

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = w => toast('Nova versão disponível', { label: 'Atualizar', action: () => w.postMessage('skipWaiting') });
    if (reg.waiting && had) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
  }).catch(err => console.warn('Modo offline indisponível:', err));
}

addEventListener('beforeinstallprompt', e => { e.preventDefault(); settings.install.prompt = e; if (route().name === 'settings') render(); });

(async () => {
  try {
    await store.init();
  } catch (err) {
    console.error(err);
    $('view').innerHTML = html`<p class="empty">Não foi possível abrir o armazenamento local. ${err?.message || ''} Saia do modo anônimo e recarregue a página. Nada foi apagado.</p>`.toString();
    return;
  }
  store.subscribe(render);
  addEventListener('hashchange', () => {
    document.querySelectorAll('dialog').forEach(d => d.remove());
    render(); scrollTo(0, 0);
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', applySettings);
  // atualiza atrasos, saudação e virada do dia sem interromper a digitação
  const refresh = () => {
    if (document.visibilityState === 'visible' && !document.querySelector('dialog') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) && route().name !== 'settings') render();
  };
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
  render();
  navigator.storage?.persist?.().catch(() => {});
  registerSW();
})();
