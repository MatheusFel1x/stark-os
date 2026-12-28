// Regras dos registros, sem banco e sem tela.
import { isDate, isTime } from './utils.js';

export const STARK_ID = 'project-stark';
export const COLLECTIONS = ['tasks', 'events', 'projects', 'goals'];
export const EPOCH = '1970-01-01T00:00:00.000Z';
export const ENUMS = {
  priority: ['low', 'medium', 'high'],
  project: ['planned', 'active', 'paused', 'done'],
  goal: ['todo', 'active', 'paused', 'done']
};
export const COLOR = '#22d3ee';

/** Registro inicial do PROJECT STARK. A data zero garante que ele nunca vence dados reais. */
export const starkProject = () => ({
  id: STARK_ID, name: 'PROJECT STARK', description: '', color: COLOR, status: 'planned', deadline: '', createdAt: EPOCH, updatedAt: EPOCH
});

export const fail = msg => { throw new Error(msg); };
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
export const oneOf = (v, list, fallback) => list.includes(v) ? v : fallback;
const stamp = v => typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : new Date().toISOString();
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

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
      color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : COLOR,
      status: oneOf(r.status, ENUMS.project, 'planned'), deadline: date(r.deadline, 'Prazo')
    };
  },
  goals(r) {
    let status = oneOf(r.status, ENUMS.goal, 'todo');
    let progress = Math.round(Number(r.progress) || 0);
    if (progress < 0 || progress > 100) fail('O progresso deve estar entre 0 e 100.');
    if (status === 'done') progress = 100;
    const history = (Array.isArray(r.history) ? r.history : []).filter(isObject).map(h => ({
      ...h, at: stamp(h.at), progress: Math.min(100, Math.max(0, Math.round(Number(h.progress) || 0))),
      note: String(h.note || '').slice(0, 500)
    }));
    return {
      title: text(r.title, 140, 'Título', true), description: text(r.description, 4000, 'Descrição'),
      deadline: date(r.deadline, 'Prazo'), status, progress, history
    };
  }
};

/** Valida o que o usuário salvou. Campos que esta versão não conhece são mantidos. */
export function normalize(collection, record) {
  if (!isObject(record)) fail('Registro inválido.');
  if (typeof record.id !== 'string' || !record.id || record.id.length > 100) fail('Registro sem identificador válido.');
  return { ...record, createdAt: stamp(record.createdAt), updatedAt: stamp(record.updatedAt), ...validators[collection](record) };
}

// ---------- classificação para importação (não altera o registro) ----------
const str = max => v => typeof v === 'string' && v.trim().length <= max;
const day = v => v === '' || (typeof v === 'string' && isDate(v));
const hour = v => v === '' || (typeof v === 'string' && isTime(v));
const among = list => v => list.includes(v);
const any = v => typeof v === 'string';
const SHAPE = {
  tasks: { title: str(140), description: str(4000), priority: among(ENUMS.priority), date: day, time: hour, projectId: any, done: v => typeof v === 'boolean', completedAt: any },
  events: { title: str(140), description: str(4000), date: day, start: hour, end: hour },
  projects: { name: str(80), description: str(4000), color: v => /^#[0-9a-f]{6}$/i.test(v), status: among(ENUMS.project), deadline: day },
  goals: { title: str(140), description: str(4000), deadline: day, status: among(ENUMS.goal),
    progress: v => typeof v === 'number' && v >= 0 && v <= 100, history: v => Array.isArray(v) && v.every(h => isObject(h) && ['note', 'at'].every(k => h[k] === undefined || typeof h[k] === 'string') &&
      (h.progress === undefined || typeof h.progress === 'number')) }
};
const FIELD = { title: 'título', name: 'nome', description: 'descrição', priority: 'prioridade', date: 'data', time: 'horário', projectId: 'projeto',
  done: 'conclusão', completedAt: 'data de conclusão', start: 'início', end: 'término', color: 'cor', status: 'status', deadline: 'prazo',
  progress: 'progresso', history: 'histórico', createdAt: 'data de criação', updatedAt: 'data de alteração' };
const REQUIRED = { tasks: ['title'], events: ['title', 'date', 'start', 'end'], projects: ['name'], goals: ['title'] };

/**
 * ok: completo. incomplete: faltam dados, mas o app sabe exibir. invalid: vai para a quarentena.
 */
export function classify(collection, r) {
  const bad = reason => ({ kind: 'invalid', reason });
  if (!isObject(r)) return bad('não é um registro');
  if (typeof r.id !== 'string' || !r.id || r.id.length > 100) return bad('sem identificador válido');
  const has = k => r[k] !== undefined && r[k] !== null;
  for (const [k, ok] of Object.entries({ ...SHAPE[collection], createdAt: any, updatedAt: any }))
    if (has(k) && !ok(r[k])) return bad(`campo "${FIELD[k]}" inválido`);
  // 00:00 às 00:00 é como a V1.5 exportava um compromisso sem horários
  const zeroed = r.start === '00:00' && r.end === '00:00';
  if (collection === 'events' && r.start && r.end && r.end <= r.start && !zeroed) return bad('o término não é depois do início');
  const missing = REQUIRED[collection].filter(k => !has(k) || !String(r[k]).trim()).map(k => FIELD[k]);
  if (zeroed && collection === 'events') missing.push('horários');
  if (collection === 'tasks' && r.time && !r.date) missing.push('data do horário');
  return missing.length ? { kind: 'incomplete', reason: `sem ${missing.join(', ')}` } : { kind: 'ok' };
}
