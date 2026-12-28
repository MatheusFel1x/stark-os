// Adaptador de armazenamento. Para usar um banco online no futuro,
// crie outro objeto com os mesmos métodos: open, getAll, apply, storeNames, snapshot.
// Nenhuma operação espera para sempre: toda promessa termina em sucesso ou erro.
export const STORES = ['tasks', 'events', 'projects', 'goals', 'meta']; // lista única de stores desta versão
const DB_NAME = 'stark-os';
export const DB_VERSION = 1; // mesma estrutura da V1.0: nenhuma migração necessária
const LIMIT = 8000;
let db = null;
let notify = () => {};

/** readOnly: o banco foi criado por uma versão mais nova do app; nada é gravado. */
export const status = { readOnly: false };
export const watchStatus = fn => { notify = fn; };
const setReadOnly = value => { if (status.readOnly !== value) { status.readOnly = value; notify(); } };

export class StorageTimeout extends Error {
  constructor(message) { super(message); this.name = 'StorageTimeout'; }
}
export class ReadOnlyError extends Error {
  constructor() {
    super('Somente leitura: estes dados são de uma versão mais nova do STARK OS. Nada foi alterado. Atualize o app.');
    this.name = 'ReadOnlyError';
  }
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

function request(version) {
  let cancelled = false;
  return guard((resolve, reject) => {
    const req = version ? indexedDB.open(DB_NAME, version) : indexedDB.open(DB_NAME);
    // sem versão só abrimos um banco que já existe: nunca criamos nem migramos nada aqui
    req.onupgradeneeded = () => {
      if (!version) return req.transaction.abort();
      STORES.forEach(s => {
        if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
      });
    };
    req.onsuccess = () => {
      if (cancelled) return req.result.close();
      db = req.result;
      db.onversionchange = e => { forget(); if (e.newVersion > DB_VERSION) setReadOnly(true); };
      db.onclose = () => { db = null; };
      setReadOnly(db.version > DB_VERSION);
      resolve();
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Feche as outras janelas do STARK OS e tente novamente.'));
  }, 'O armazenamento do aparelho não respondeu.', () => { cancelled = true; });
}

async function open() {
  if (db) return;
  try { await request(DB_VERSION); }
  catch (err) {
    if (err?.name !== 'VersionError') throw err;
    await request(); // banco mais novo: abre como está, sem reduzir a versão
  }
}

/** Executa uma transação; se a conexão tiver sido fechada pelo navegador, reabre uma vez. */
async function transact(stores, mode, work, message) {
  for (let attempt = 0; ; attempt++) {
    await open();
    if (mode === 'readwrite' && status.readOnly) throw new ReadOnlyError();
    let tx;
    try { tx = db.transaction(stores, mode); }
    catch (err) { forget(); if (attempt) throw err; continue; }
    try {
      return await guard((resolve, reject) => {
        const result = work(tx);
        tx.oncomplete = () => resolve(result?.());
        tx.onabort = tx.onerror = () => reject(tx.error || new Error('Falha ao gravar. Nada foi alterado.'));
      }, message, () => { try { tx.abort(); } catch { /* já encerrada */ } forget(); });
    } catch (err) {
      try { tx.abort(); } catch { /* já encerrada */ }
      throw err;
    }
  }
}

async function storeNames() { await open(); return [...db.objectStoreNames]; }

/** Lê várias stores de uma vez, numa única transação. Stores inexistentes vêm vazias. */
async function snapshot(stores) {
  const present = await storeNames();
  const wanted = stores.filter(s => present.includes(s));
  const found = wanted.length ? await transact(wanted, 'readonly', tx => {
    const requests = wanted.map(s => [s, tx.objectStore(s).getAll()]);
    return () => Object.fromEntries(requests.map(([s, r]) => [s, r.result]));
  }, 'A leitura dos dados demorou demais.') : {};
  return Object.fromEntries(stores.map(s => [s, found[s] || []]));
}

export const idb = {
  open,
  storeNames,
  snapshot,
  getAll: async store => (await snapshot([store]))[store],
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
