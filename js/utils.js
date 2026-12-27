const pad = n => String(n).padStart(2, '0');
export const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISO(new Date());
export const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const weekStart = iso => addDays(iso, -((parseISO(iso).getDay() + 6) % 7)); // segunda-feira
export const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(parseISO(s)) === s;
export const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

export function formatDate(iso, format = 'dmy') {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return format === 'mdy' ? `${m}/${d}/${y}` : format === 'ymd' ? iso : `${d}/${m}/${y}`;
}
export const longDate = iso => parseISO(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
export const weekdayShort = iso => parseISO(iso).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
export const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** 'done' | 'overdue' | 'soon' (vence em até 48 h) | '' */
export function taskState(t, now = new Date()) {
  if (t.done) return 'done';
  if (!t.date) return '';
  const due = parseISO(t.date);
  if (t.time) due.setHours(...t.time.split(':').map(Number), 0, 0);
  else due.setHours(23, 59, 59, 999);
  if (due < now) return 'overdue';
  return due - now <= 48 * 3600e3 ? 'soon' : '';
}
const RANK = { high: 0, medium: 1, low: 2 };
export const byDue = (a, b) =>
  (a.date || '9999').localeCompare(b.date || '9999') ||
  (a.time || '99').localeCompare(b.time || '99') ||
  RANK[a.priority] - RANK[b.priority] ||
  a.createdAt.localeCompare(b.createdAt);

export const daysBetween = (from, to) => Math.round((parseISO(to) - parseISO(from)) / 864e5);
/** "hoje", "amanhã", "em 5 dias", "há 2 dias" */
export function relDay(iso, today = todayISO()) {
  const n = daysBetween(today, iso);
  return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : n > 0 ? `em ${n} dias` : `há ${-n} dias`;
}
export const toMinutes = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
