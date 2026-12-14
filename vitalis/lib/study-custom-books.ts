import type { StudyBookMeta } from "./study-books";

const DB_NAME = "clinic_study_library_v1";
const DB_VERSION = 2;
const STORE_META = "book_meta";
const STORE_DATA = "book_pdf_bytes";
const STORE_SEARCH_INDEX = "book_search_index";

export interface CachedSearchPage {
  page: number;
  text: string;
  lower: string;
  heading: string;
}

function openStudyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_DATA)) {
        db.createObjectStore(STORE_DATA, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_SEARCH_INDEX)) {
        db.createObjectStore(STORE_SEARCH_INDEX, { keyPath: "cacheKey" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listCustomBooks(): Promise<StudyBookMeta[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openStudyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, "readonly");
    const req = tx.objectStore(STORE_META).getAll();
    req.onsuccess = () => resolve((req.result as StudyBookMeta[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomBook(
  file: File,
  pageCount: number
): Promise<StudyBookMeta> {
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const bytes = await file.arrayBuffer();
  const cleanTitle = file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim();
  const sizeMb = (file.size / 1048576).toFixed(1);

  const meta: StudyBookMeta = {
    id,
    title: cleanTitle || "Uploaded Study PDF",
    shortTitle: cleanTitle.slice(0, 36) || "Personal PDF",
    author: "Personal Clinic Library",
    category: "Uploaded Study PDF",
    edition: "Custom PDF Upload",
    pages: pageCount,
    sizeLabel: `${sizeMb} MB`,
    fileUrl: "",
    description: "Privately uploaded reference book stored securely in this browser.",
    isCustom: true,
  };

  const db = await openStudyDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_DATA], "readwrite");
    tx.objectStore(STORE_META).put(meta);
    tx.objectStore(STORE_DATA).put({ id, bytes });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return meta;
}

export async function getCustomBookBytes(id: string): Promise<ArrayBuffer | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openStudyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DATA, "readonly");
    const req = tx.objectStore(STORE_DATA).get(id);
    req.onsuccess = () => {
      const rec = req.result as { id: string; bytes: ArrayBuffer } | undefined;
      resolve(rec?.bytes ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCustomBook(id: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openStudyDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_DATA], "readwrite");
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_DATA).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCachedBookTextIndex(
  cacheKey: string
): Promise<CachedSearchPage[] | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    const db = await openStudyDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SEARCH_INDEX, "readonly");
      const req = tx.objectStore(STORE_SEARCH_INDEX).get(cacheKey);
      req.onsuccess = () => {
        const rec = req.result as { cacheKey: string; pages: CachedSearchPage[] } | undefined;
        resolve(Array.isArray(rec?.pages) ? rec.pages : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveCachedBookTextIndex(
  cacheKey: string,
  pages: CachedSearchPage[]
): Promise<void> {
  if (typeof indexedDB === "undefined" || pages.length === 0) return;
  try {
    const db = await openStudyDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SEARCH_INDEX, "readwrite");
      tx.objectStore(STORE_SEARCH_INDEX).put({ cacheKey, pages });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort IndexedDB search cache
  }
}
