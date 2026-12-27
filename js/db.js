// Adaptador de armazenamento. Para usar um banco online no futuro,
// crie outro objeto com os mesmos métodos: open, getAll, apply.
export const STORES = ['tasks', 'events', 'projects', 'goals', 'meta'];
let db;

export const idb = {
  open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('stark-os', 1);
      req.onupgradeneeded = () => STORES.forEach(s => {
        if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
      });
      req.onsuccess = () => {
        db = req.result;
        db.onversionchange = () => { db.close(); location.reload(); };
        resolve();
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Feche outras abas do STARK OS e tente novamente.'));
    });
  },
  getAll(store) {
    return new Promise((resolve, reject) => {
      const req = db.transaction(store).objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  /** Executa várias operações numa única transação: tudo é gravado, ou nada. */
  apply(ops) {
    if (!ops.length) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([...new Set(ops.map(o => o.store))], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('Falha ao gravar.'));
      try {
        for (const o of ops) {
          const s = tx.objectStore(o.store);
          if (o.type === 'put') s.put(o.value);
          else if (o.type === 'delete') s.delete(o.id);
          else s.clear();
        }
      } catch (err) { tx.abort(); reject(err); }
    });
  }
};
