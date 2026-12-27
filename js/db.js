// Adaptador de armazenamento. Para usar um banco online no futuro,
// crie outro objeto com os mesmos métodos: open, getAll, apply.
// Nenhuma operação espera para sempre: toda promessa termina em sucesso ou erro.
export const STORES = ['tasks', 'events', 'projects', 'goals', 'meta'];
const DB_NAME = 'stark-os';
const DB_VERSION = 1; // mesma estrutura da V1.0: nenhuma migração necessária
const LIMIT = 8000;
let db = null;

export class StorageTimeout extends Error {
  constructor(message) { super(message); this.name = 'StorageTimeout'; }
}

/** Rejeita se a operação não terminar no prazo. `onTimeout` cancela o que for possível. */
function guard(run, message, onTimeout) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const end = (fn, value) => { if (!settled) { settled = true; clearTimeout(timer); fn(value); } };
    const timer = setTimeout(() => { end(reject, new StorageTimeout(message)); onTimeout?.(); }, LIMIT);
    try { run(v => end(resolve, v), e => end(reject, e)); } catch (e) { end(reject, e); }
  });
}

const forget = () => { try { db?.close(); } catch { /* já fechado */ } db = null; };

function open() {
  if (db) return Promise.resolve();
  let cancelled = false;
  return guard((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => STORES.forEach(s => {
      if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
    });
    req.onsuccess = () => {
      if (cancelled) return req.result.close();
      db = req.result;
      db.onversionchange = forget;
      db.onclose = () => { db = null; };
      resolve();
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Feche as outras janelas do STARK OS e tente novamente.'));
  }, 'O armazenamento do aparelho não respondeu.', () => { cancelled = true; });
}

/** Executa uma transação; se a conexão tiver sido fechada pelo navegador, reabre uma vez. */
async function transact(stores, mode, work, message) {
  for (let attempt = 0; ; attempt++) {
    await open();
    let tx;
    try { tx = db.transaction(stores, mode); }
    catch (err) { forget(); if (attempt) throw err; continue; }
    try {
      return await guard((resolve, reject) => {
        const result = work(tx);
        tx.oncomplete = () => resolve(result?.result);
        tx.onabort = tx.onerror = () => reject(tx.error || new Error('Falha ao gravar. Nada foi alterado.'));
      }, message, () => { try { tx.abort(); } catch { /* já encerrada */ } forget(); });
    } catch (err) {
      try { tx.abort(); } catch { /* já encerrada */ }
      throw err;
    }
  }
}

export const idb = {
  open,
  getAll: store => transact(store, 'readonly', tx => tx.objectStore(store).getAll(), 'A leitura dos dados demorou demais.'),
  /** Várias operações numa única transação: tudo é gravado, ou nada. */
  apply(ops) {
    if (!ops.length) return Promise.resolve();
    return transact([...new Set(ops.map(o => o.store))], 'readwrite', tx => {
      for (const o of ops) {
        const s = tx.objectStore(o.store);
        if (o.type === 'put') s.put(o.value);
        else if (o.type === 'delete') s.delete(o.id);
        else s.clear();
      }
    }, 'O aparelho não confirmou a gravação. Toque em Salvar para tentar de novo.');
  }
};
