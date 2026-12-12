export type FolderFiles = Map<string, Uint8Array>;

export type FolderStore = {
  readAll(): Promise<FolderFiles>;
  replaceAll(files: FolderFiles): Promise<void>;
  clear(): Promise<void>;
  close(): void;
};

const DEFAULT_DATABASE_NAME = "paraeus";
const DATABASE_VERSION = 1;
const STORE_NAME = "files";

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function transactionFinished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted."));
  });
}

function abortQuietly(transaction: IDBTransaction): void {
  try {
    transaction.abort();
  } catch {
    // The transaction already finished, so the original error is the one to report.
    return;
  }
}

function createStore(database: IDBDatabase): FolderStore {
  async function readAll(): Promise<FolderFiles> {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const [keys, values] = await Promise.all([
      requestResult(store.getAllKeys()),
      requestResult(store.getAll()),
    ]);

    const files: FolderFiles = new Map();
    keys.forEach((key, index) => {
      const value = values[index];
      if (value instanceof Uint8Array) {
        files.set(String(key), value);
      }
    });
    return files;
  }

  async function replaceAll(files: FolderFiles): Promise<void> {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const finished = transactionFinished(transaction);
    const store = transaction.objectStore(STORE_NAME);

    try {
      store.clear();
      for (const [path, bytes] of files) {
        store.put(bytes, path);
      }
    } catch (error) {
      // Aborting rolls back the clear and every put already queued, so the
      // previous folder survives a replacement that fails halfway.
      abortQuietly(transaction);
      await finished.catch(() => undefined);
      throw error;
    }

    await finished;
  }

  async function clear(): Promise<void> {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const finished = transactionFinished(transaction);
    transaction.objectStore(STORE_NAME).clear();
    await finished;
  }

  function close(): void {
    database.close();
  }

  return { readAll, replaceAll, clear, close };
}

export function openFolderStore(
  dbName = DEFAULT_DATABASE_NAME,
): Promise<FolderStore> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onerror = () =>
      reject(request.error ?? new Error("Could not open the IndexedDB database."));
    request.onsuccess = () => {
      const database = request.result;
      // Let another tab upgrade the database instead of blocking it forever.
      database.onversionchange = () => database.close();
      resolve(createStore(database));
    };
  });
}
