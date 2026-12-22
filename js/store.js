// Photos are kept in IndexedDB so they survive a reload. Nothing leaves the device.
const DB_NAME = "starlit-memories";
const STORE = "photos";

let dbPromise = null;

function openDb() {
  if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB unavailable"));
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}

export async function savePhoto(record) {
  try {
    await run("readwrite", (s) => s.put(record));
  } catch (e) {
    console.warn("Could not save photo", e);
    throw e;
  }
}

export async function loadPhotos(collection) {
  try {
    const rows = (await run("readonly", (s) => s.getAll())) || [];
    return rows
      .filter((row) => !collection || row.collection === collection)
      .sort((a, b) => a.added - b.added);
  } catch (e) {
    console.warn("Could not load photos", e);
    return [];
  }
}

export async function clearPhotos(collection) {
  try {
    if (!collection) {
      await run("readwrite", (s) => s.clear());
      return;
    }
    await run("readwrite", (s) => {
      const req = s.getAll();
      req.onsuccess = () => req.result.filter((row) => row.collection === collection).forEach((row) => s.delete(row.id));
      return req;
    });
  } catch (e) {
    console.warn("Could not clear photos", e);
  }
}

export async function deletePhoto(id) {
  try {
    await run("readwrite", (s) => s.delete(id));
  } catch (e) {
    console.warn("Could not remove duplicate photo", e);
    throw e;
  }
}
