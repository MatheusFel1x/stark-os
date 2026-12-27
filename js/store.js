// Regras de negócio, validação e backup. As telas só falam com este módulo.
import { idb } from './db.js';
import { isDate, isTime, todayISO } from './utils.js';

export const STARK_ID = 'project-stark';
export const COLLECTIONS = ['tasks', 'events', 'projects', 'goals'];
const DEFAULTS = { id: 'settings', name: '', theme: 'dark', accent: 'cyan', motion: true, dateFormat: 'dmy', lastBackup: '' };

export const state = { tasks: [], events: [], projects: [], goals: [], settings: { ...DEFAULTS } };

let db = idb;
const listeners = new Set();
const channel = 'BroadcastChannel' in self ? new BroadcastChannel('stark-os') : null;
export const subscribe = fn => listeners.add(fn);
const emit = () => listeners.forEach(fn => fn());

export const newId = () => crypto.randomUUID ? crypto.randomUUID()
  : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// Padrões aplicados só na leitura: um registro incompleto não derruba o app nem é apagado.
const SAFE = {
  tasks: { title: '(sem título)', description: '', priority: 'medium', date: '', time: '', projectId: '', done: false, completedAt: '' },
  events: { title: '(sem título)', description: '', date: '', start: '00:00', end: '00:00' },
  projects: { name: '(sem nome)', description: '', color: '#22d3ee', status: 'planned', deadline: '' },
  goals: { title: '(sem título)', description: '', deadline: '', status: 'todo', progress: 0, history: [] }
};
const readable = (c, r) => ({
  ...SAFE[c], createdAt: '1970-01-01T00:00:00.000Z', updatedAt: '1970-01-01T00:00:00.000Z',
  ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== undefined))
});

async function load() {
  for (const c of COLLECTIONS) state[c] = (await db.getAll(c)).map(r => readable(c, r));
  const meta = await db.getAll('meta');
  state.settings = { ...DEFAULTS, ...meta.find(m => m.id === 'settings') };
}

const starkProject = () => {
  const now = new Date().toISOString();
  return { id: STARK_ID, name: 'PROJECT STARK', description: '', color: '#22d3ee', status: 'planned', deadline: '', createdAt: now, updatedAt: now };
};

export async function init(adapter = idb) {
  db = adapter;
  await db.open();
  await load();
  if (!state.projects.some(p => p.id === STARK_ID)) {
    await db.apply([{ type: 'put', store: 'projects', value: starkProject() }]);
    await load();
  }
  if (channel) channel.onmessage = async () => { await load(); emit(); };
}

async function commit(ops) {
  await db.apply(ops);
  await load();
  channel?.postMessage('changed');
  emit();
}

// ---------- validação ----------
const ENUMS = {
  priority: ['low', 'medium', 'high'],
  project: ['planned', 'active', 'paused', 'done'],
  goal: ['todo', 'active', 'paused', 'done']
};
const fail = msg => { throw new Error(msg); };
const text = (v, max, label, required) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) fail(`Preencha o campo "${label}".`);
  if (s.length > max) fail(`"${label}" deve ter no máximo ${max} caracteres.`);
  return s;
};
const date = (v, label, required) => {
  if (!v) return required ? fail(`Informe: ${label}.`) : '';
  return isDate(v) ? v : fail(`${label} inválida.`);
};
const oneOf = (v, list, fallback) => list.includes(v) ? v : fallback;
const stamp = v => typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : new Date().toISOString();

const validators = {
  tasks(r) {
    const d = date(r.date, 'Data');
    const time = r.time || '';
    if (time && !isTime(time)) fail('Horário inválido.');
    if (time && !d) fail('Para definir um horário, escolha também a data.');
    return {
      title: text(r.title, 140, 'Título', true), description: text(r.description, 4000, 'Descrição'),
      priority: oneOf(r.priority, ENUMS.priority, 'medium'), date: d, time,
      projectId: typeof r.projectId === 'string' ? r.projectId : '',
      done: r.done === true, completedAt: r.done === true ? stamp(r.completedAt) : ''
    };
  },
  events(r) {
    if (!isTime(r.start) || !isTime(r.end)) fail('Informe os horários de início e término.');
    if (r.end <= r.start) fail('O término deve ser depois do início.');
    return {
      title: text(r.title, 140, 'Título', true), description: text(r.description, 4000, 'Descrição'),
      date: date(r.date, 'Data', true), start: r.start, end: r.end
    };
  },
  projects(r) {
    return {
      name: text(r.name, 80, 'Nome', true), description: text(r.description, 4000, 'Descrição'),
      color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#22d3ee',
      status: oneOf(r.status, ENUMS.project, 'planned'), deadline: date(r.deadline, 'Prazo')
    };
  },
  goals(r) {
    let status = oneOf(r.status, ENUMS.goal, 'todo');
    let progress = Math.round(Number(r.progress) || 0);
    if (progress < 0 || progress > 100) fail('O progresso deve estar entre 0 e 100.');
    if (status === 'done') progress = 100;
    const history = (Array.isArray(r.history) ? r.history : []).slice(-200).map(h => ({
      at: stamp(h?.at), progress: Math.min(100, Math.max(0, Math.round(Number(h?.progress) || 0))),
      note: String(h?.note || '').slice(0, 500)
    }));
    return {
      title: text(r.title, 140, 'Título', true), description: text(r.description, 4000, 'Descrição'),
      deadline: date(r.deadline, 'Prazo'), status, progress, history
    };
  }
};

function normalize(collection, record) {
  if (!record || typeof record !== 'object') fail('Registro inválido.');
  if (typeof record.id !== 'string' || !record.id || record.id.length > 100) fail('Registro sem identificador válido.');
  return { id: record.id, createdAt: stamp(record.createdAt), updatedAt: stamp(record.updatedAt), ...validators[collection](record) };
}

// ---------- operações ----------
export const get = (collection, id) => state[collection].find(r => r.id === id);

/** Cria ou atualiza. O mesmo id nunca gera duplicata. */
export async function save(collection, data) {
  const old = data.id ? get(collection, data.id) : null;
  const now = new Date().toISOString();
  const record = normalize(collection, { ...old, ...data, id: data.id || newId(), createdAt: old?.createdAt || now, updatedAt: now });
  if (collection === 'tasks' && record.projectId && !get('projects', record.projectId)) record.projectId = '';
  await commit([{ type: 'put', store: collection, value: record }]);
  return record;
}

/** Exclui. Ao excluir projeto, as tarefas são mantidas sem vínculo. */
export async function remove(collection, id) {
  if (id === STARK_ID) fail('A área PROJECT STARK é fixa.');
  const ops = [{ type: 'delete', store: collection, id }];
  if (collection === 'projects') {
    state.tasks.filter(t => t.projectId === id)
      .forEach(t => ops.push({ type: 'put', store: 'tasks', value: { ...t, projectId: '', updatedAt: new Date().toISOString() } }));
  }
  await commit(ops);
}

export const toggleTask = id => {
  const t = get('tasks', id);
  return t && save('tasks', { ...t, done: !t.done, completedAt: t.done ? '' : new Date().toISOString() });
};

export function progressOf(projectId) {
  const list = state.tasks.filter(t => t.projectId === projectId);
  const done = list.filter(t => t.done).length;
  return { total: list.length, done, percent: list.length ? Math.round(done / list.length * 100) : 0 };
}

export const saveSettings = patch => commit([{ type: 'put', store: 'meta', value: { ...state.settings, ...patch, id: 'settings' } }]);

// ---------- backup ----------
export function exportData() {
  const { id, lastBackup, ...settings } = state.settings;
  return {
    app: 'stark-os', schema: 1, exportedAt: new Date().toISOString(), settings,
    data: Object.fromEntries(COLLECTIONS.map(c => [c, state[c]]))
  };
}

/** Valida o arquivo inteiro antes de qualquer gravação. */
export function parseBackup(json) {
  let file;
  try { file = JSON.parse(json); } catch { fail('O arquivo não é um JSON válido.'); }
  if (file?.app !== 'stark-os' || file.schema !== 1 || !file.data) fail('Este arquivo não é um backup compatível do STARK OS.');
  const data = {};
  for (const c of COLLECTIONS) {
    if (!Array.isArray(file.data[c])) fail(`Backup incompleto: falta "${c}".`);
    const byId = new Map();
    file.data[c].forEach((r, i) => {
      try { byId.set(r?.id, normalize(c, r)); }
      catch (e) { fail(`Item ${i + 1} de "${c}" inválido: ${e.message}`); }
    });
    data[c] = [...byId.values()];
  }
  const s = file.settings || {};
  const settings = {
    name: String(s.name || '').slice(0, 40), theme: oneOf(s.theme, ['dark', 'light', 'system'], 'dark'),
    accent: oneOf(s.accent, ['cyan', 'blue'], 'cyan'), motion: s.motion !== false,
    dateFormat: oneOf(s.dateFormat, ['dmy', 'mdy', 'ymd'], 'dmy')
  };
  return { data, settings, exportedAt: file.exportedAt };
}

/** mode 'replace' substitui tudo; 'merge' mantém a versão mais recente de cada item. */
export async function importBackup({ data, settings }, mode) {
  const ops = [];
  // tarefas que apontam para um projeto inexistente ficam sem projeto
  const known = new Set([STARK_ID, ...data.projects.map(p => p.id), ...(mode === 'merge' ? state.projects.map(p => p.id) : [])]);
  data = { ...data, tasks: data.tasks.map(t => t.projectId && !known.has(t.projectId) ? { ...t, projectId: '' } : t) };
  for (const c of COLLECTIONS) {
    if (mode === 'replace') ops.push({ type: 'clear', store: c });
    for (const r of data[c]) {
      const old = mode === 'merge' && get(c, r.id);
      if (!old || r.updatedAt > old.updatedAt) ops.push({ type: 'put', store: c, value: r });
    }
  }
  if (mode === 'replace') {
    if (!data.projects.some(p => p.id === STARK_ID)) ops.push({ type: 'put', store: 'projects', value: starkProject() });
    ops.push({ type: 'put', store: 'meta', value: { ...DEFAULTS, ...settings } });
  }
  await commit(ops);
}

export async function wipe() {
  await commit([...COLLECTIONS, 'meta'].map(store => ({ type: 'clear', store }))
    .concat({ type: 'put', store: 'projects', value: starkProject() }));
}

export const hasData = () => state.tasks.length + state.events.length + state.goals.length > 0 ||
  state.projects.some(p => p.id !== STARK_ID || p.description);
export const today = todayISO;
