import * as store from './store.js';
import { html, icon, mark, toast, report } from './ui.js';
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
  document.querySelector('meta[name=theme-color]').content = theme === 'light' ? '#eef2f9' : '#0b101a';
}

const creators = { tasks: taskForm, events: eventForm, projects: projectForm, goals: goalForm };
let lastPath = null;

// A navegação é criada uma vez, para o indicador poder deslizar entre as seções.
function buildNav() {
  $('nav').innerHTML = html`<a class="brand" href="#/">${mark()}STARK OS</a>
    <button class="btn primary side-new" type="button" data-new-task="">${icon('plus')}Nova tarefa</button>
    <ul>${NAV.map(([r, label, i], n) => html`<li class="${n === NAV.length - 1 ? 'last' : ''}"><a href="#/${r}" class="nav-${r || 'home'}">${icon(i)}<span>${label}</span></a></li>`)}</ul>`.toString();
}

function render() {
  const { name, id, params } = route();
  const view = routes[name];
  applySettings();
  const index = NAV.findIndex(n => n[0] === name);
  $('nav').querySelector('ul').style.setProperty('--i', index);
  $('nav').querySelectorAll('ul a').forEach((a, i) => i === index ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('top').innerHTML = html`${mark()}<h1>${view.title}</h1>`.toString();
  document.title = name ? `${view.title} · STARK OS` : 'STARK OS';
  // elemento novo a cada render: evita ouvintes duplicados
  const old = $('view'), main = old.cloneNode(false);
  const path = `${name}/${id}`;
  main.classList.toggle('enter', path !== lastPath);
  lastPath = path;
  const focused = document.activeElement?.dataset?.toggle;
  main.innerHTML = view.render(params, id).toString();
  old.replaceWith(main);
  view.mount?.(main, render);
  if (focused) [...main.querySelectorAll('[data-toggle]')].find(b => b.dataset.toggle === focused)?.focus();
  const fab = $('fab');
  const create = { tasks: taskForm, schedule: () => eventForm({ date: schedule.view.date || store.today() }), projects: id ? () => taskForm({ projectId: id }) : () => projectForm(), goals: goalForm }[name];
  const label = { schedule: 'Novo compromisso', projects: id ? 'Nova tarefa' : 'Novo projeto', goals: 'Novo objetivo' }[name] || 'Nova tarefa';
  fab.hidden = !create || (id && !store.get('projects', id));
  fab.innerHTML = icon('plus').toString();
  fab.setAttribute('aria-label', label);
  fab.title = label;
  fab.onclick = () => create();
  // na barra lateral, o botão principal acompanha a seção atual
  const side = $('nav').querySelector('.side-new');
  side.innerHTML = html`${icon('plus')}${create ? label : 'Nova tarefa'}`.toString();
  side.onclick = e => { e.stopPropagation(); (create || taskForm)(); };
  // no início, os atalhos da própria tela substituem o botão flutuante
}

const still = () => !store.state.settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;

async function toggle(button) {
  const id = button.dataset.toggle, task = store.get('tasks', id);
  if (!task || button.disabled) return;
  button.disabled = true;
  const row = button.closest('.task');
  try {
    if (!task.done) {
      row?.classList.add('completing');
      if (!still()) await new Promise(r => setTimeout(r, 240));
    }
    await store.toggleTask(id);
    if (!task.done) toast('Tarefa concluída', { label: 'Desfazer', timeout: 5000, action: () => store.toggleTask(id).catch(report) });
  } catch (err) { button.disabled = false; row?.classList.remove('completing'); report(err); }
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-toggle]');
  if (t) return void toggle(t);
  const edit = e.target.closest('[data-edit]');
  if (edit) {
    const record = store.get(edit.dataset.edit, edit.dataset.id);
    if (record) creators[edit.dataset.edit](record);
  }
  const nt = e.target.closest('[data-new-task]');
  if (nt) taskForm({ projectId: nt.dataset.newTask });
  const ne = e.target.closest('[data-new-event]');
  if (ne) eventForm({ date: ne.dataset.newEvent });
  const other = e.target.closest('[data-new]');
  if (other) creators[other.dataset.new]();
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
    window.starkBoot?.fail(err?.message);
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
  try { buildNav(); render(); } catch (err) { console.error(err); window.starkBoot?.fail('Uma tela não pôde ser desenhada.'); return; }
  window.starkBoot?.ready();
  navigator.storage?.persist?.().catch(() => {});
  registerSW();
})();
