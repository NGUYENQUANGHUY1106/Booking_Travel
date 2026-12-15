type StoredRoomDraft<T> = {
  form: T;
  step: number;
  furthestStep: number;
  createdRoomId: string | null;
  files: File[];
};

const DB_NAME = 'booking-travel-room-drafts';
const STORE_NAME = 'drafts';

function openRoomDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withRoomDraftDb<T>(work: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openRoomDraftDb();
  try { return await work(db); }
  finally { db.close(); }
}

export function loadRoomWebDraft<T>(key: string): Promise<StoredRoomDraft<T> | null> {
  return withRoomDraftDb((db) => new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
    request.onsuccess = () => resolve((request.result as StoredRoomDraft<T> | undefined) ?? null);
    request.onerror = () => reject(request.error);
  }));
}

export function saveRoomWebDraft<T>(key: string, value: StoredRoomDraft<T>): Promise<void> {
  return withRoomDraftDb((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  }));
}

export function clearRoomWebDraft(key: string): Promise<void> {
  return withRoomDraftDb((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  }));
}
