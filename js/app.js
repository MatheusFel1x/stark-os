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
  // endereço digitado errado nunca derruba o app
  let decoded = id || '';
  try { decoded = decodeURIComponent(decoded); } catch { /* mantém como veio: não encontrará nada */ }
  return { name: Object.hasOwn(routes, name) ? name : '', id: decoded, params: new URLSearchParams(query) };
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
  const restore = path === lastPath ? keepTyped(old) : null;
  main.classList.toggle('enter', path !== lastPath);
  lastPath = path;
  const focused = document.activeElement?.dataset?.toggle;
  main.innerHTML = view.render(params, id).toString();
  old.replaceWith(main);
  view.mount?.(main, render);
  restore?.(main);
  const banner = $('banner');
  banner.hidden = !store.readOnly();
  banner.textContent = store.readOnly() ? 'Estes dados foram criados por uma versão mais nova do STARK OS. O app está em somente leitura: nada será alterado. Atualize o app; você ainda pode exportar um backup em Ajustes.' : '';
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

// Guarda o que está sendo digitado para devolver depois de redesenhar a tela.
function keepTyped(view) {
  const FORMS = ['form[data-quick]', 'form[data-settings]', '.filters'];
  const typed = [], active = document.activeElement;
  let focus = null;
  for (const form of FORMS) view.querySelector(form)?.querySelectorAll('input, select').forEach(el => {
    const at = `${form} [name="${el.name}"]`;
    const toggle = el.type === 'checkbox' || el.type === 'radio';
    if (el === active) focus = { at, start: el.selectionStart, end: el.selectionEnd };
    if (form === '.filters') return; // os filtros já ficam guardados pela própria tela
    if (toggle ? el.checked !== el.defaultChecked : el.tagName === 'SELECT' ? [...el.options].some(o => o.selected !== o.defaultSelected) : el.value !== el.defaultValue)
      typed.push({ at, value: el.value, checked: el.checked, toggle });
  });
  return next => {
    typed.forEach(t => { const el = next.querySelector(t.at); if (el) t.toggle ? el.checked = t.checked : el.value = t.value; });
    const el = focus && next.querySelector(focus.at);
    if (!el) return;
    el.focus();
    if (focus.start != null) el.setSelectionRange(focus.start, focus.end);
  };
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
  const reload = () => { reloading = true; location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had || reloading) return;
    // outra aba pediu a atualização: não descarta um formulário aberto nem um texto digitado
    const busy = document.querySelector('dialog') || [...document.querySelectorAll('form[data-quick] input')].some(i => i.value);
    busy ? toast('Nova versão pronta', { label: 'Recarregar', action: reload }) : reload();
  });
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
