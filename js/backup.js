// Formato do backup, leitura de arquivos e plano de importação. Sem banco e sem tela.
import { COLLECTIONS, STARK_ID, COLOR, classify, fail, starkProject } from './rules.js';

export const APP_VERSION = '1.6.0';
// registros internos da store `meta`, que não são dados do usuário em si
export const QUARANTINE = 'quarantine', HELD = 'held-stores', SNAPSHOT = 'pre-replace';
const INTERNAL = ['settings', QUARANTINE, HELD, SNAPSHOT];

const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const list = v => Array.isArray(v) ? v : [];
const same = (a, b) => JSON.stringify(a, keys) === JSON.stringify(b, keys);
const keys = (_, v) => isObject(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v;
const time = r => Date.parse(r?.updatedAt) || 0;
export const label = r => {
  const v = [r?.title, r?.name, r?.id, r].find(x => (typeof x === 'string' && x) || typeof x === 'number');
  return v === undefined ? '(sem nome)' : String(v).slice(0, 80);
};

/** Junta listas de quarentena sem repetir o mesmo registro. */
export function uniqueItems(...groups) {
  const seen = new Map();
  groups.flat().forEach(i => { const k = JSON.stringify([i.collection, i.record], keys); if (!seen.has(k)) seen.set(k, i); });
  return [...seen.values()];
}
// Nada é descartado aqui: linhas sem `id` (stores futuras) são comparadas pelo conteúdo inteiro.
function uniteStores(...groups) {
  const out = new Map();
  for (const g of groups) for (const [name, value] of Object.entries(g || {})) {
    const rows = out.get(name) || new Map();
    for (const r of Array.isArray(value) ? value : [value])
      rows.set(JSON.stringify(isObject(r) && r.id !== undefined ? ['id', r.id] : ['row', r], keys), r);
    out.set(name, rows);
  }
  return Object.fromEntries([...out].map(([name, rows]) => [name, [...rows.values()]]));
}

/** `all` = { nomeDaStore: registros }, como está gravado. */
export function buildBackup(all) {
  const meta = all.meta || [];
  const find = id => meta.find(m => m.id === id);
  const { id, lastBackup, ...settings } = find('settings') || {};
  const unknown = Object.fromEntries(Object.entries(all).filter(([name]) => name !== 'meta' && !COLLECTIONS.includes(name)));
  return {
    app: 'stark-os', schema: 1, appVersion: APP_VERSION, exportedAt: new Date().toISOString(), settings,
    data: Object.fromEntries(COLLECTIONS.map(c => [c, all[c] || []])),
    quarantine: list(find(QUARANTINE)?.items),
    extraStores: uniteStores(find(HELD)?.stores, unknown),
    meta: meta.filter(m => !INTERNAL.includes(m.id))
  };
}

const SETTINGS = {
  name: v => typeof v === 'string' && v.length <= 40, theme: v => ['dark', 'light', 'system'].includes(v),
  accent: v => ['cyan', 'blue'].includes(v), motion: v => typeof v === 'boolean', dateFormat: v => ['dmy', 'mdy', 'ymd'].includes(v)
};
// valores conhecidos inválidos são ignorados; o que esta versão não conhece é mantido
const readSettings = s => Object.fromEntries(Object.entries(isObject(s) ? s : {})
  .filter(([k, v]) => !['id', 'lastBackup'].includes(k) && (!Object.hasOwn(SETTINGS, k) || SETTINGS[k](v))));

/** Lê o arquivo inteiro sem gravar nada. Um registro ruim não impede os outros. */
export function parseBackup(json) {
  let file;
  try { file = JSON.parse(json); } catch { fail('O arquivo não é um JSON válido.'); }
  if (file?.app !== 'stark-os' || file.schema !== 1 || !isObject(file.data)) fail('Este arquivo não é um backup compatível do STARK OS.');
  const data = {}, rejected = [], incomplete = [];
  const at = new Date().toISOString();
  for (const c of COLLECTIONS) {
    if (!Array.isArray(file.data[c])) fail(`Backup incompleto: falta "${c}".`);
    const byId = new Map();
    for (const r of file.data[c]) {
      const { kind, reason } = classify(c, r);
      if (kind === 'invalid') { rejected.push({ collection: c, reason, record: r, at }); continue; }
      const other = byId.get(r.id);
      if (!other) { byId.set(r.id, r); continue; }
      const [keep, drop] = time(r) > time(other) ? [r, other] : [other, r];
      byId.set(r.id, keep);
      if (!same(keep, drop)) rejected.push({ collection: c, reason: 'identificador repetido no arquivo', record: drop, at });
    }
    data[c] = [...byId.values()];
    data[c].forEach(r => { const k = classify(c, r); if (k.kind === 'incomplete') incomplete.push({ collection: c, reason: k.reason, record: r }); });
  }
  return {
    data, rejected, incomplete, settings: readSettings(file.settings),
    quarantine: list(file.quarantine).filter(isObject),
    extraStores: isObject(file.extraStores) ? file.extraStores : {},
    meta: list(file.meta).filter(m => isObject(m) && typeof m.id === 'string' && !INTERNAL.includes(m.id)),
    exportedAt: file.exportedAt
  };
}

// ---------- PROJECT STARK ----------
const FIELDS = ['description', 'color', 'status', 'deadline'];
const DEFAULT = { description: '', color: COLOR, status: 'planned', deadline: '' };
const isDefault = (k, v) => v === undefined || v === null || v === '' || v === DEFAULT[k];
const BASE_KEYS = ['id', 'name', 'createdAt', 'updatedAt', ...FIELDS];
/** Registro inicial, nunca preenchido pelo usuário (inclusive o criado pela V1.5 com data atual). */
export const isPristine = p => (p.name ?? 'PROJECT STARK') === 'PROJECT STARK' && FIELDS.every(k => isDefault(k, p[k])) &&
  Object.keys(p).every(k => BASE_KEYS.includes(k));

/**
 * Regras: registro inicial nunca vence; campo vazio ou padrão nunca apaga um preenchido;
 * se os dois foram preenchidos, vale o mais recente (empate: o local) e a outra versão é guardada.
 */
export function mergeStark(local, incoming) {
  if (isPristine(incoming)) return { record: local };
  if (isPristine(local)) return { record: { ...local, ...incoming } };
  const [winner, loser] = time(incoming) > time(local) ? [incoming, local] : [local, incoming];
  const record = { ...loser, ...winner };
  FIELDS.forEach(k => { if (isDefault(k, record[k]) && !isDefault(k, loser[k])) record[k] = loser[k]; });
  const lost = Object.keys(loser).some(k => !['id', 'createdAt', 'updatedAt'].includes(k) &&
    (FIELDS.includes(k) ? !isDefault(k, loser[k]) : true) && !same(loser[k], record[k]));
  return { record, discarded: lost ? loser : null };
}

// ---------- plano de importação ----------
/**
 * Não grava nada: devolve as operações (aplicadas numa única transação) e o relatório.
 * `all` é o conteúdo atual do banco; `mode` é 'merge' ou 'replace'.
 */
export function planImport(all, backup, mode) {
  const current = buildBackup(all);
  const currentMeta = id => (all.meta || []).find(m => m.id === id);
  const ops = [];
  const put = (store, value) => ops.push({ type: 'put', store, value });
  const report = { mode, added: 0, updated: 0, kept: 0, conflicts: 0, incomplete: backup.incomplete, rejected: backup.rejected, orphans: 0, held: [] };
  const conflicts = [];

  if (mode === 'replace') [...COLLECTIONS, 'meta'].forEach(store => ops.push({ type: 'clear', store }));
  for (const c of COLLECTIONS) {
    const local = new Map(current.data[c].map(r => [r.id, r]));
    for (const r of backup.data[c]) {
      const old = local.get(r.id);
      if (mode === 'replace') { put(c, r); report.added++; continue; }
      if (!old) { put(c, r); report.added++; continue; }
      let next = old;
      if (c === 'projects' && r.id === STARK_ID) {
        const merged = mergeStark(old, r);
        next = merged.record;
        if (merged.discarded) {
          report.conflicts++;
          conflicts.push({ collection: c, reason: 'conflito de mesclagem: outra versão do PROJECT STARK', record: merged.discarded, at: new Date().toISOString() });
        }
      } else if (time(r) > time(old)) next = { ...old, ...r };
      if (same(next, old)) report.kept++;
      else { put(c, next); report.updated++; }
    }
  }

  const hasStark = backup.data.projects.some(p => p.id === STARK_ID);
  if (mode === 'replace' && !hasStark) put('projects', current.data.projects.find(p => p.id === STARK_ID) || starkProject());

  const known = new Set([STARK_ID, ...backup.data.projects.map(p => p.id), ...(mode === 'merge' ? current.data.projects.map(p => p.id) : [])]);
  report.orphans = backup.data.tasks.filter(t => t.projectId && !known.has(t.projectId)).length;

  const quarantine = uniqueItems(current.quarantine, backup.quarantine, backup.rejected, conflicts);
  const extra = uniteStores(currentMeta(HELD)?.stores, backup.extraStores);
  report.held = Object.keys(backup.extraStores);
  if (quarantine.length) put('meta', { id: QUARANTINE, items: quarantine });
  if (Object.keys(extra).length) put('meta', { id: HELD, stores: extra });

  if (mode === 'replace') {
    const lastBackup = currentMeta('settings')?.lastBackup;
    put('meta', { ...backup.settings, ...(lastBackup ? { lastBackup } : {}), id: 'settings' });
    backup.meta.forEach(m => put('meta', m));
    put('meta', snapshotOf(all));
  } else {
    backup.meta.filter(m => !currentMeta(m.id)).forEach(m => put('meta', m));
  }
  return { ops, report };
}

/** Cópia exata do que existe agora, guardada antes de substituir. */
export const snapshotOf = all => ({
  id: SNAPSHOT, at: new Date().toISOString(),
  stores: Object.fromEntries([...COLLECTIONS, 'meta'].map(s => [s, (all[s] || []).filter(r => r.id !== SNAPSHOT)]))
});

/** Volta exatamente ao conteúdo da cópia; o estado atual passa a ser a nova cópia. */
export function planRestore(all) {
  const snap = (all.meta || []).find(m => m.id === SNAPSHOT);
  if (!snap) fail('Não há cópia anterior guardada.');
  const ops = [...COLLECTIONS, 'meta'].map(store => ({ type: 'clear', store }));
  for (const [store, rows] of Object.entries(snap.stores)) rows.forEach(value => ops.push({ type: 'put', store, value }));
  // o que foi para a quarentena depois da substituição continua guardado
  const items = uniqueItems(buildBackup({ meta: snap.stores.meta }).quarantine, buildBackup(all).quarantine);
  if (items.length) ops.push({ type: 'put', store: 'meta', value: { id: QUARANTINE, items } });
  ops.push({ type: 'put', store: 'meta', value: snapshotOf(all) });
  return ops;
}
