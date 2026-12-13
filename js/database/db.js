const DB_NAME = 'my-health-tracker';
const DB_VERSION = 1;
const STORES = ['reports', 'markers', 'results', 'settings', 'metadata'];
let dbPromise;

export function openDatabase() {
  if (!('indexedDB' in globalThis)) return Promise.reject(new Error('IndexedDB is not available in this browser.'));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('reports')) db.createObjectStore('reports', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('markers')) db.createObjectStore('markers', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('results')) {
        const store = db.createObjectStore('results', { keyPath: 'id' });
        store.createIndex('markerId', 'markerId', { unique: false });
        store.createIndex('reportId', 'reportId', { unique: false });
        store.createIndex('reportDate', 'reportDate', { unique: false });
      }
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('metadata')) db.createObjectStore('metadata', { keyPath: 'key' });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); dbPromise = undefined; };
      resolve(db);
    };
    request.onerror = () => { dbPromise = undefined; reject(request.error || new Error('Could not open local database.')); };
    request.onblocked = () => reject(new Error('Database upgrade is blocked by another open tab. Close other app tabs and reload.'));
  });
  return dbPromise;
}

export async function getAll(storeName) {
  const db = await openDatabase();
  if (!STORES.includes(storeName)) throw new Error(`Unknown store: ${storeName}`);
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error(`Could not read ${storeName}.`));
  });
}

export async function putRecord(storeName, record) {
  const db = await openDatabase();
  if (!STORES.includes(storeName)) throw new Error(`Unknown store: ${storeName}`);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error || new Error(`Could not save to ${storeName}.`));
    tx.onabort = () => reject(tx.error || new Error(`Save to ${storeName} was cancelled.`));
  });
}

export async function getSetting(key) {
  const rows = await getAll('settings');
  return rows.find(row => row.key === key)?.value;
}

export async function setSetting(key, value) {
  return putRecord('settings', { key, value });
}

export function closeDatabase() {
  if (dbPromise) dbPromise.then(db => db.close()).catch(() => {});
  dbPromise = undefined;
}

export async function deleteRecord(storeName, id) {
  const db = await openDatabase();
  if (!STORES.includes(storeName)) throw new Error(`Unknown store: ${storeName}`);
  return new Promise((resolve, reject) => { const tx = db.transaction(storeName, 'readwrite'); tx.objectStore(storeName).delete(id); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error || new Error(`Could not delete from ${storeName}.`)); tx.onabort = () => reject(tx.error || new Error(`Delete from ${storeName} was cancelled.`)); });
}
