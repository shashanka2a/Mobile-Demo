'use client';

import type {
  AssetProgressRecord,
  GeotaggedPhoto,
  MapPreferences,
  ParsedSiteModel,
  StoredSiteRecord,
} from './types';

const DB_NAME = 'uv-field-map-db';
const DB_VERSION = 1;

const STORE_SITES = 'sites';
const STORE_PARSED = 'parsed_cache';
const STORE_PROGRESS = 'progress';
const STORE_PHOTOS = 'photos';
const STORE_PREFS = 'prefs';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SITES)) {
        db.createObjectStore(STORE_SITES, { keyPath: 'contentHash' });
      }
      if (!db.objectStoreNames.contains(STORE_PARSED)) {
        db.createObjectStore(STORE_PARSED, { keyPath: 'contentHash' });
      }
      if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
        const store = db.createObjectStore(STORE_PROGRESS, { keyPath: 'key' });
        store.createIndex('by_site', 'siteHash', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        const store = db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
        store.createIndex('by_site', 'siteHash', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PREFS)) {
        db.createObjectStore(STORE_PREFS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

// --- Sites & Parsed Feature Cache (invalidated only when contentHash or parserVersion changes) ---

export async function saveStoredSite(record: StoredSiteRecord): Promise<void> {
  await runTx(STORE_SITES, 'readwrite', (s) => s.put(record));
}

export async function getStoredSite(contentHash: string): Promise<StoredSiteRecord | undefined> {
  return runTx(STORE_SITES, 'readonly', (s) => s.get(contentHash));
}

export async function getAllStoredSites(): Promise<StoredSiteRecord[]> {
  return runTx(STORE_SITES, 'readonly', (s) => s.getAll());
}

export async function saveParsedSiteCache(model: ParsedSiteModel): Promise<void> {
  await runTx(STORE_PARSED, 'readwrite', (s) => s.put(model));
}

export async function getParsedSiteCache(
  contentHash: string,
  expectedParserVersion: number
): Promise<ParsedSiteModel | undefined> {
  const cached = await runTx<ParsedSiteModel | undefined>(STORE_PARSED, 'readonly', (s) =>
    s.get(contentHash)
  );
  if (!cached || cached.parserVersion !== expectedParserVersion) {
    return undefined;
  }
  return cached;
}

// --- Asset Progress (Mowing, Spraying, Wicking) ---

export async function saveAssetProgress(record: AssetProgressRecord): Promise<void> {
  await runTx(STORE_PROGRESS, 'readwrite', (s) => s.put(record));
}

export async function getProgressForSite(siteHash: string): Promise<AssetProgressRecord[]> {
  return openDb().then(
    (db) =>
      new Promise<AssetProgressRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_PROGRESS, 'readonly');
        const idx = tx.objectStore(STORE_PROGRESS).index('by_site');
        const req = idx.getAll(siteHash);
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      })
  );
}

export async function clearProgressForSite(siteHash: string): Promise<void> {
  const items = await getProgressForSite(siteHash);
  if (!items.length) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROGRESS, 'readwrite');
    const store = tx.objectStore(STORE_PROGRESS);
    for (const item of items) {
      store.delete(item.key);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- Geotagged Photos ---

export async function savePhoto(photo: GeotaggedPhoto): Promise<void> {
  await runTx(STORE_PHOTOS, 'readwrite', (s) => s.put(photo));
}

export async function deletePhoto(id: string): Promise<void> {
  await runTx(STORE_PHOTOS, 'readwrite', (s) => s.delete(id));
}

export async function getPhotosForSite(siteHash: string): Promise<GeotaggedPhoto[]> {
  return openDb().then(
    (db) =>
      new Promise<GeotaggedPhoto[]>((resolve, reject) => {
        const tx = db.transaction(STORE_PHOTOS, 'readonly');
        const idx = tx.objectStore(STORE_PHOTOS).index('by_site');
        const req = idx.getAll(siteHash);
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      })
  );
}

// --- Preferences ---

const DEFAULT_PREFS: MapPreferences = {
  id: 'default',
  basemap: 'satellite',
  showSampleData: true,
  layerVisibility: {},
};

export async function getMapPreferences(): Promise<MapPreferences> {
  try {
    const prefs = await runTx<MapPreferences | undefined>(STORE_PREFS, 'readonly', (s) =>
      s.get('default')
    );
    return prefs ? { ...DEFAULT_PREFS, ...prefs } : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export async function saveMapPreferences(prefs: MapPreferences): Promise<void> {
  await runTx(STORE_PREFS, 'readwrite', (s) => s.put({ ...prefs, id: 'default' }));
}
