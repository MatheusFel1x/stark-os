// Campo de tarefa rápida (Início e Projeto). Repetir após um erro reaproveita o mesmo id.
import * as store from './store.js';
import { toast, report } from './ui.js';

const attempts = new Map(); // por campo: texto e id da tentativa que ainda não deu certo
const saving = new Set();

export function quickAdd(root, key, data, done) {
  const form = root.querySelector('form[data-quick]');
  form?.addEventListener('submit', async e => {
    e.preventDefault();
    const value = form.elements.title.value.trim();
    if (saving.has(key)) return;
    if (!value) return toast('Digite o título da tarefa.', { error: true });
    saving.add(key);
    const previous = attempts.get(key);
    const id = previous?.value === value ? previous.id : store.newId();
    attempts.set(key, { value, id });
    const button = form.querySelector('button');
    button.disabled = true; button.textContent = 'Salvando…';
    form.elements.title.value = '';
    try {
      await store.save('tasks', { ...data(), title: value, id });
      attempts.delete(key);
      toast(done);
    } catch (err) {
      const input = document.querySelector('form[data-quick] input'); // a tela pode ter sido redesenhada
      if (input && !input.value) input.value = value;
      report(err);
    }
    saving.delete(key);
    button.disabled = false; button.textContent = 'Adicionar';
  });
}
