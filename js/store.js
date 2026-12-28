// Operações sobre os dados. As telas só falam com este módulo.
import { idb, STORES, status, watchStatus } from './db.js';
import { COLLECTIONS, STARK_ID, EPOCH, COLOR, starkProject, normalize, fail } from './rules.js';
import { buildBackup, planImport, planRestore, QUARANTINE, SNAPSHOT } from './backup.js';
import { todayISO } from './utils.js';

export { STARK_ID, COLLECTIONS };
export { parseBackup } from './backup.js';
const DEFAULTS = { id: 'settings', name: '', theme: 'dark', accent: 'cyan', motion: true, dateFormat: 'dmy', lastBackup: '' };

export const state = { tasks: [], events: [], projects: [], goals: [], settings: { ...DEFAULTS }, quarantine: [], snapshotAt: '' };
// registros como estão gravados, sem os padrões de exibição
const raw = Object.fromEntries(COLLECTIONS.map(c => [c, new Map()]));

let db = idb;
const listeners = new Set();
const channel = 'BroadcastChannel' in self ? new BroadcastChannel('stark-os') : null;
export const subscribe = fn => listeners.add(fn);
// um erro ao desenhar a tela não pode parecer falha de gravação
const emit = () => listeners.forEach(fn => { try { fn(); } catch (err) { console.error(err); } });
export const readOnly = () => status.readOnly;

export const newId = () => crypto.randomUUID ? crypto.randomUUID()
  : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// Padrões aplicados só na leitura: um registro incompleto não derruba o app nem é apagado.
const SAFE = {
  tasks: { title: '(sem título)', description: '', priority: 'medium', date: '', time: '', projectId: '', done: false, completedAt: '' },
  events: { title: '(sem título)', description: '', date: '', start: '00:00', end: '00:00' },
  projects: { name: '(sem nome)', description: '', color: COLOR, status: 'planned', deadline: '' },
  goals: { title: '(sem título)', description: '', deadline: '', status: 'todo', progress: 0, history: [] }
};
const sameType = (v, model) => Array.isArray(model) ? Array.isArray(v) : typeof v === typeof model;
const string = v => typeof v === 'string' ? v : '';
// só para exibir: valor com tipo errado aparece como o padrão, e o gravado fica como está
function readable(c, r) {
  const base = { ...SAFE[c], createdAt: EPOCH, updatedAt: EPOCH };
  const out = { ...base, ...r };
  for (const [k, model] of Object.entries(base)) if (!sameType(out[k], model)) out[k] = model;
  if (c === 'goals') out.history = out.history.filter(h => h && typeof h === 'object')
    .map(h => ({ ...h, at: string(h.at), note: string(h.note), progress: Number(h.progress) || 0 }));
  return out;
}

function show(collection, rows) {
  raw[collection] = new Map(rows.map(r => [r.id, r]));
  state[collection] = rows.map(r => readable(collection, r));
}
function showMeta(rows) {
  state.settings = { ...DEFAULTS, ...rows.find(m => m.id === 'settings') };
  state.quarantine = rows.find(m => m.id === QUARANTINE)?.items || [];
  state.snapshotAt = rows.find(m => m.id === SNAPSHOT)?.at || '';
}

async function load() {
  const all = await db.snapshot(STORES);
  COLLECTIONS.forEach(c => show(c, all[c]));
  showMeta(all.meta);
}

export async function init(adapter = idb) {
  db = adapter;
  await db.open();
  await load();
  if (!status.readOnly && !raw.projects.has(STARK_ID)) await commit([{ type: 'put', store: 'projects', value: starkProject() }]);
  watchStatus(async () => { try { await load(); } catch (err) { console.warn(err); } emit(); });
  if (channel) channel.onmessage = async () => { try { await load(); emit(); } catch (err) { console.warn(err); } };
}

/** Reflete na memória o que acabou de ser gravado, mesmo que a releitura falhe. */
function mirror(ops) {
  const meta = new Map([['settings', state.settings], [QUARANTINE, { id: QUARANTINE, items: state.quarantine }], [SNAPSHOT, { id: SNAPSHOT, at: state.snapshotAt }]]);
  for (const c of COLLECTIONS) {
    const mine = ops.filter(o => o.store === c);
    if (!mine.length) continue;
    const rows = new Map(raw[c]);
    for (const o of mine) o.type === 'clear' ? rows.clear() : o.type === 'delete' ? rows.delete(o.id) : rows.set(o.value.id, o.value);
    show(c, [...rows.values()]);
  }
  for (const o of ops.filter(o => o.store === 'meta')) o.type === 'clear' ? meta.clear() : o.type === 'delete' ? meta.delete(o.id) : meta.set(o.value.id, o.value);
  showMeta([...meta.values()]);
}

async function commit(ops) {
  await db.apply(ops); // só um erro daqui significa que nada foi gravado
  mirror(ops);
  try { await load(); } catch (err) { console.warn('Gravado, mas a releitura falhou:', err); }
  channel?.postMessage('changed');
  emit();
}

// ---------- operações ----------
export const get = (collection, id) => state[collection].find(r => r.id === id);

/** Cria ou atualiza. O mesmo id nunca gera duplicata. */
export async function save(collection, data) {
  const old = data.id ? get(collection, data.id) : null;
  const now = new Date().toISOString();
  const record = normalize(collection, { ...old, ...data, id: data.id || newId(), createdAt: old?.createdAt || now, updatedAt: now });
  // um vínculo novo para um projeto que não existe é descartado; um antigo é preservado
  if (collection === 'tasks' && record.projectId && record.projectId !== old?.projectId && !get('projects', record.projectId)) record.projectId = '';
  await commit([{ type: 'put', store: collection, value: record }]);
  return record;
}

/** Altera só os campos informados do registro gravado, sem revalidar nem preencher o resto. */
export async function patch(collection, id, changes) {
  const old = raw[collection].get(id);
  if (!old) fail('Este item foi excluído em outra janela.');
  await commit([{ type: 'put', store: collection, value: { ...old, ...changes, updatedAt: new Date().toISOString() } }]);
}

/** Acrescenta uma entrada ao histórico gravado do objetivo (a mesma entrada não se repete). */
export const recordProgress = (id, entry, changes) => {
  const stored = raw.goals.get(id)?.history;
  const history = (Array.isArray(stored) ? stored : []).filter(h => h?.at !== entry.at);
  return patch('goals', id, { ...changes, progress: entry.progress, history: [...history, entry] });
};

/** Exclui. Ao excluir projeto, as tarefas são mantidas sem vínculo. */
export async function remove(collection, id) {
  if (id === STARK_ID) fail('A área PROJECT STARK é fixa.');
  const ops = [{ type: 'delete', store: collection, id }];
  if (collection === 'projects') {
    for (const t of raw.tasks.values())
      if (t.projectId === id) ops.push({ type: 'put', store: 'tasks', value: { ...t, projectId: '', updatedAt: new Date().toISOString() } });
  }
  await commit(ops);
}

export const toggleTask = id => {
  const t = get('tasks', id);
  return t && patch('tasks', id, { done: !t.done, completedAt: t.done ? '' : new Date().toISOString() });
};

export function progressOf(projectId) {
  const list = state.tasks.filter(t => t.projectId === projectId);
  const done = list.filter(t => t.done).length;
  return { total: list.length, done, percent: list.length ? Math.round(done / list.length * 100) : 0 };
}

export const saveSettings = patch => commit([{ type: 'put', store: 'meta', value: { ...state.settings, ...patch, id: 'settings' } }]);

// ---------- backup ----------
const readAll = async () => db.snapshot([...new Set([...STORES, ...await db.storeNames()])]);

/** Exporta tudo o que está gravado, inclusive campos e stores desconhecidos. */
export const exportData = async () => buildBackup(await readAll());

/** mode 'replace' substitui tudo (guardando cópia); 'merge' combina. Devolve o relatório. */
export async function importBackup(backup, mode) {
  const { ops, report } = planImport(await readAll(), backup, mode);
  await commit(ops);
  return report;
}

export const restorePrevious = async () => commit(planRestore(await readAll()));

export async function wipe() {
  await commit([...COLLECTIONS, 'meta'].map(store => ({ type: 'clear', store }))
    .concat({ type: 'put', store: 'projects', value: starkProject() }));
}

export const today = todayISO;
