// Keep the scan and incremental price changes on device. IndexedDB also
// works in WebViews without Cache Storage. One transaction per update
// prevents a partially written scan from replacing the last good one.
function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("marketlens", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("scan");
      request.result.createObjectStore("changes");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function transaction(mode, run) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(["scan", "changes"], mode);
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve();
      try {
        run(tx.objectStore("scan"), tx.objectStore("changes"));
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally {
    db.close();
  }
}

export function saveSnapshot(items, updated, scope) {
  return transaction("readwrite", (scan, changes) => {
    changes.clear();
    scan.clear();
    scan.put({ updated, scope }, 0);
    // Keep individual records below browser object size limits.
    for (let i = 0; i < items.length; i += 1000)
      scan.put(items.slice(i, i + 1000), i + 1);
  });
}

export function saveChanges(updates, updated) {
  return transaction("readwrite", (scan, changes) => {
    const meta = scan.get(0);
    meta.onsuccess = () => {
      // Another tab may already have published a newer scan.
      if (meta.result?.updated !== updated) return;
      for (const [id, item] of updates) changes.put({ id, item }, id);
    };
  });
}

// Never add a starred market outside the original scan to Explore.
export function applyChanges(items, updates) {
  return items
    .map((item) => (updates.has(item.id) ? updates.get(item.id) : item))
    .filter(Boolean);
}

export async function readSnapshot() {
  try {
    let chunks, edits;
    await transaction("readonly", (scan, changes) => {
      chunks = scan.getAll();
      edits = changes.getAll();
    });
    const [meta, ...parts] = chunks.result;
    if (meta?.updated && meta.scope) {
      const updates = new Map(edits.result.map(({ id, item }) => [id, item]));
      return { ...meta, items: applyChanges(parts.flat(), updates) };
    }
  } catch {
    // Older builds stored one complete response in Cache Storage.
  }
  try {
    const response = await caches.match("/api/markets?catalog=complete", {
      cacheName: "marketlens-catalog-v3",
    });
    const data = await response?.json();
    if (Array.isArray(data?.items) && data.scope && data.updated) {
      saveSnapshot(data.items, data.updated, data.scope).catch(() => {});
      return data;
    }
  } catch {
    // Storage is optional.
  }
}
