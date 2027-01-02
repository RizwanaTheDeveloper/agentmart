// The last workspace shown, so Seller Studio opens at once while the fresh one loads.
// IndexedDB, because a workspace with photos is larger than localStorage allows.
const KEY = 'workspace';
let opened: Promise<IDBDatabase> | undefined;

function open() {
  return opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('seller-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('cache');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => { opened = undefined; throw error; });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const transaction = (await open()).transaction('cache', mode);
  const request = work(transaction.objectStore('cache'));
  return new Promise<T>((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}

// A browser that blocks storage simply loads from the server each time.
export const readWorkspaceCopy = <T>() => run<T | undefined>('readonly', store => store.get(KEY)).catch(() => undefined);
export const saveWorkspaceCopy = (data: unknown) => { void run('readwrite', store => store.put(data, KEY)).catch(() => undefined); };
export const clearWorkspaceCopy = () => {
  try { localStorage.removeItem('seller-workspace-cache'); } catch { /* Where the copy was kept before. */ }
  void run('readwrite', store => store.delete(KEY)).catch(() => undefined);
};
