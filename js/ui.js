// HTML seguro, ícones, avisos e janelas.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const part = v => v instanceof Safe ? v.s : Array.isArray(v) ? v.map(part).join('')
  : v === false || v == null ? '' : String(v).replace(/[&<>"']/g, c => ESC[c]);
/** Template que escapa automaticamente todo texto do usuário. */
export const html = (s, ...v) => new Safe(s.reduce((a, x, i) => a + part(v[i - 1]) + x));

const PATHS = {
  home: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  tasks: '<path d="M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  projects: '<path d="M12 3 3 8l9 5 9-5-9-5zM3 13l9 5 9-5"/>',
  goals: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12l5 5 9-10"/>',
  left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>'
};
export const mark = () => new Safe('<svg class="mark" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8 86 29V71L50 92 14 71V29Z" fill="none" stroke="var(--accent)" stroke-width="7" stroke-linejoin="round"/><path d="M50 30 69 67 50 58 31 67Z" fill="var(--accent-2)"/></svg>');

export function ring(percent, label = 'Progresso') {
  const c = 2 * Math.PI * 42;
  return new Safe(`<svg class="ring" viewBox="0 0 100 100" role="img" aria-label="${label}: ${percent}%"><circle class="track" cx="50" cy="50" r="42"/>${percent ? `<circle class="value" cx="50" cy="50" r="42" stroke-dasharray="${c * percent / 100} ${c}"/>` : ''}<text x="50" y="52">${percent}%</text></svg>`);
}

export const icon = n => new Safe(`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${PATHS[n]}</svg>`);

export function toast(message, { error = false, action, label, timeout } = {}) {
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  el.setAttribute('role', error ? 'alert' : 'status');
  el.textContent = message;
  if (action) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => { el.remove(); action(); };
    el.append(b);
  }
  const host = document.querySelector('dialog[open]') || document.getElementById('toasts');
  host.append(el);
  if (timeout || !action) setTimeout(() => el.remove(), timeout || (error ? 6000 : 2500));
}
export const report = err => { console.error(err); toast(err?.name === 'QuotaExceededError' ? 'Armazenamento cheio. Libere espaço no aparelho.' : err?.message || 'Algo deu errado.', { error: true }); };

/** Abre um <dialog>. Se o formulário foi alterado, pede confirmação antes de descartar. */
export function openDialog(title, body) {
  const d = document.createElement('dialog');
  d.innerHTML = html`<div class="dhead"><h2>${title}</h2><button type="button" class="iconbtn" data-close aria-label="Fechar">${icon('x')}</button></div>${body}`.toString();
  let dirty = false;
  const close = () => { d.close(); d.remove(); };
  const ask = async () => {
    if (!dirty || await confirmDialog('Descartar alterações?', 'O que você digitou não foi salvo.', 'Descartar')) close();
  };
  d.addEventListener('input', () => { dirty = true; });
  d.addEventListener('cancel', e => { e.preventDefault(); ask(); });
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target.closest('[data-close]')) ask(); });
  document.body.append(d);
  d.showModal();
  return { el: d, close };
}

export function confirmDialog(title, message, okLabel = 'Excluir', requireText = '') {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'confirm';
    d.innerHTML = html`<h2>${title}</h2><p>${message}</p>
      ${requireText ? html`<label>Digite ${requireText} para confirmar<input autocomplete="off"></label>` : ''}
      <div class="actions"><button type="button" class="btn" data-no>Cancelar</button>
      <button type="button" class="btn danger" data-yes ${requireText ? 'disabled' : ''}>${okLabel}</button></div>`.toString();
    const done = v => { d.close(); d.remove(); resolve(v); };
    d.querySelector('input')?.addEventListener('input', e => {
      d.querySelector('[data-yes]').disabled = e.target.value.trim().toUpperCase() !== requireText;
    });
    d.querySelector('[data-no]').onclick = () => done(false);
    d.querySelector('[data-yes]').onclick = () => done(true);
    d.addEventListener('cancel', e => { e.preventDefault(); done(false); });
    document.body.append(d);
    d.showModal();
  });
}
