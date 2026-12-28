import { libraryRecords, validateLibraryAsset, prepareLibraryAsset, mergeLibraryRecords } from './library-integrity.js';
const DEFAULT_KEY = 'mf-smil-studio-library-v1';
const copy = value => JSON.parse(JSON.stringify(value));
const bytes = value => new Blob([JSON.stringify(value)]).size;
const request = req => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
});
const completed = tx => new Promise((resolve, reject) => {
  tx.oncomplete = resolve;
  tx.onabort = tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
});

// The only local Library store. The app adapter owns cloud policy and UI.
export function createLibraryStore({ key = DEFAULT_KEY, initial = [], databaseName = 'mf-smil-studio-library-v96' } = {}) {
  let assets = copy(initial), dbPromise, queue = Promise.resolve(), loaded = false, diskRevision = null;
  const listeners = new Set();
  const notify = () => listeners.forEach(listener => listener(copy(assets)));
  const enqueue = task => { const next = queue.then(task); queue = next.catch(() => {}); return next; };
  const failed = error => ({ success:false, storage:'indexeddb', error:error.message, unsaved:true });
  async function db() {
    if (!globalThis.indexedDB) throw new Error('IndexedDB is unavailable. Enable browser storage or export a JSON backup.');
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(databaseName, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('assets', { keyPath:'id' });
        req.result.createObjectStore('history', { keyPath:'revisionId' });
        req.result.createObjectStore('meta');
      };
      req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); dbPromise = null; }; resolve(req.result); };
      req.onerror = () => { dbPromise = null; reject(req.error); };
      req.onblocked = () => { dbPromise = null; reject(new Error('Library database upgrade blocked. Close older Studio tabs, then retry.')); };
    });
    return dbPromise;
  }
  async function readAll() {
    const database = await db(), tx = database.transaction('assets', 'readonly');
    const done = completed(tx), result = await request(tx.objectStore('assets').getAll());
    await done; return result;
  }
  async function persist(next, { allowDamaged = false, migration = false } = {}) {
    const ids = new Set();
    for (const asset of next) {
      if (!asset.id || ids.has(asset.id)) throw new Error('Every Library asset must have a unique stable ID.');
      ids.add(asset.id);
      const previous = assets.find(a => a.id === asset.id);
      if (asset._localConflict) throw new Error('A newer local revision conflicts with unsaved edits. Use Library Check & Repair to choose a recovery source.');
      if (!allowDamaged && (!previous || previous.svgContent !== asset.svgContent)) validateLibraryAsset(asset);
    }
    const database = await db(), clean = copy(next).map(a => { delete a._dirty;delete a._baseRevision;delete a._localConflict;return a; });
    const tx = database.transaction(['assets','history','meta'], 'readwrite'), done = completed(tx);
    const revision = crypto.randomUUID();
    try {
      const prior = await request(tx.objectStore('meta').get('lastSave'));
      if ((prior?.revision || null) !== diskRevision) throw new Error('Another Studio tab changed the Library. Export unsaved changes, then reload the Library before retrying.');
      const store = tx.objectStore('assets');
      const previousAssets = await request(store.getAll());
      store.clear();
      for (const asset of clean) store.put(asset);
      for (const previous of previousAssets) {
        const changed = clean.find(a => a.id === previous.id);
        if (!changed || JSON.stringify(changed) !== JSON.stringify(previous)) {
          const original=copy(previous);delete original.versionHistory;delete original._dirty;
          tx.objectStore('history').put({ revisionId:crypto.randomUUID(), assetId:previous.id, savedAt:new Date().toISOString(), asset:original });
        }
      }
      tx.objectStore('meta').put({ savedAt:new Date().toISOString(), migration, revision }, 'lastSave');
      await done;
    } catch (error) {
      try { tx.abort(); } catch (abortError) { if (abortError.name !== 'InvalidStateError') console.warn(abortError); }
      await done.catch(() => {});
      throw error;
    }
    diskRevision = revision;
    const restored = await readAll();
    if (restored.length !== clean.length || clean.some(asset => JSON.stringify(restored.find(a => a.id === asset.id)) !== JSON.stringify(asset))) throw new Error('Local save read-back did not match. Keep this tab open and export a backup.');
    assets = clean; notify();
    return { success:true, storage:'indexeddb', bytes:bytes(clean), count:clean.length };
  }
  const api = {
    get assets() { return copy(assets); },
    get dirty() { return assets.some(a => a._dirty); },
    subscribe(listener) { listeners.add(listener); listener(copy(assets)); return () => listeners.delete(listener); },
    loadLocal() { return enqueue(async () => {
      try {
        const stored = await readAll(), database = await db();
        const tx = database.transaction('meta','readonly'), done = completed(tx);
        const marker = await request(tx.objectStore('meta').get('lastSave')); await done;
        diskRevision = marker?.revision || null;
        const pending = assets.filter(a=>a._dirty);
        assets = stored;
        let raw = null;
        try { raw = localStorage.getItem(key); } catch (error) { if (!marker) throw error; }
        if (!marker && raw) {
          const ids = new Set();
          const migrated = libraryRecords(JSON.parse(raw)).map(a => {
            let id = a.id;
            if (!id || ids.has(id)) id = crypto.randomUUID();
            ids.add(id); return { ...a, id, storageChoice:a.storageChoice || 'local' };
          });
          await persist(migrated, { allowDamaged:true, migration:true });
          // Retain the entire legacy record, even after successful migration.
          try { localStorage.setItem(key + '-migration', JSON.stringify({ database:databaseName, verifiedAt:new Date().toISOString(), count:assets.length })); }
          catch (error) { console.warn('Migration marker unavailable; originals remain in localStorage.', error); }
        } else {
          for (const asset of pending) {
            const index = assets.findIndex(a=>a.id===asset.id);
            if (index < 0) assets.push(asset);
            else assets[index] = asset._baseRevision && asset._baseRevision !== diskRevision ?
              {...asset,_localConflict:assets[index]} : asset;
          }
          notify();
        }
        loaded = true;
        return { success:true, storage:'indexeddb', assets:copy(assets), bytes:bytes(assets) };
      } catch (error) {
        try { if (!assets.length) assets = libraryRecords(JSON.parse(localStorage.getItem(key) || '[]')).map(a => ({ ...a, id:a.id || crypto.randomUUID(), _dirty:true })); }
        catch (legacyError) { console.warn('Legacy library could not be read', legacyError); }
        notify(); return failed(error);
      }
    }); },
    saveLocal(next) { return enqueue(async () => {
      try {
        if (!loaded) throw new Error('Library has not loaded successfully. Retry loading before overwriting local storage.');
        return await persist(next || assets);
      } catch (error) {
        if (next?.length) assets = copy(next).map(a => {
          const old = assets.find(p => p.id === a.id);
          try { validateLibraryAsset(a); return { ...a, _dirty:true }; }
          catch (invalid) { return { ...(old || a), _dirty:true }; }
        });
        notify(); return failed(error);
      }
    }); },
    mergeRemote(records) { return enqueue(async () => {
      try {
        if (!loaded) throw new Error('Local Library is unavailable; remote updates were not applied.');
        const merged = mergeLibraryRecords(assets, records);
        // Subscriptions send empty/unchanged snapshots on connection too. A
        // read-only tab must not invalidate another tab's local revision, or
        // turn a dirty candidate into a saved revision, through a no-op merge.
        if (JSON.stringify(merged) === JSON.stringify(assets)) {
          return { success:true, storage:'indexeddb', unchanged:true, bytes:bytes(assets), count:assets.length };
        }
        return await persist(merged);
      } catch (error) { return failed(error); }
    }); },
    create(data) { return enqueue(async () => {
      let asset;
      try {
        if (!loaded) throw new Error('Library is still loading or storage is unavailable. Retry or export a backup.');
        const now = new Date().toISOString();
        asset = await prepareLibraryAsset({ ...copy(data), id:data.id || crypto.randomUUID(), version:Number(data.version) || 1, dateAdded:data.dateAdded || now, dateModified:data.dateModified || now });
        validateLibraryAsset(asset);
        if (assets.some(a => a.id === asset.id)) throw new Error('Asset ID already exists. Update the existing asset or save with a new ID.');
        const result = await persist([...assets, asset]);
        return { ...result, assetId:asset.id };
      } catch (error) {
        if (asset && !assets.some(a => a.id === asset.id)) {
          try { validateLibraryAsset(asset); assets.push({ ...asset, _dirty:true, _baseRevision:diskRevision || 'unsaved-empty' }); } catch (invalid) { console.warn(invalid.message); }
          notify();
        }
        return failed(error);
      }
    }); },
    add(data) { return api.create(data); },
    update(id, changes) { return enqueue(async () => {
      let updated, prepared = false;
      try {
        if (!loaded) throw new Error('Library storage is unavailable. Retry loading first.');
        const old = assets.find(a => a.id === id);
        if (!old) throw new Error('Library asset was not found.');
        updated = { ...old, ...copy(changes), id, version:Math.max(Number(old.version) || 1, Number(changes.version) || 0) + (Number(changes.version) > Number(old.version) ? 0 : 1), dateModified:changes.dateModified || new Date().toISOString() };
        if (Object.hasOwn(changes,'svgContent')) updated = await prepareLibraryAsset(updated);
        prepared = true;
        const result = await persist(assets.map(a => a.id === id ? updated : a));
        return { ...result, assetId:id };
      } catch (error) {
        if (updated && prepared) try { validateLibraryAsset(updated); assets = assets.map(a => a.id === id ? { ...updated, _dirty:true, _baseRevision:diskRevision } : a); } catch (invalid) { console.warn('Original Library SVG retained:', invalid.message); }
        notify(); return failed(error);
      }
    }); },
    remove(id) { return enqueue(async () => {
      try {
        if (!loaded) throw new Error('Library storage is unavailable.');
        return await persist(assets.filter(a => a.id !== id));
      } catch (error) { return failed(error); }
    }); },
    async history(id) {
      const database = await db(), tx = database.transaction('history','readonly'), done = completed(tx);
      const rows = await request(tx.objectStore('history').getAll()); await done;
      const archived = assets.find(a=>a.id===id)?.versionHistory || [];
      return [...rows.filter(r => r.assetId === id), ...archived].sort((a,b) => String(b.savedAt).localeCompare(String(a.savedAt)));
    },
    async exportRecords(records = assets) {
      const result = [];
      for (const asset of records) {
        let history = asset.versionHistory || [];
        try { history = await api.history(asset.id); }
        catch (error) { console.warn('Backup retains current originals; stored version history unavailable.', error); }
        const seen = new Set();
        result.push({ ...asset, versionHistory:history.filter(r => { if(seen.has(r.revisionId))return false;seen.add(r.revisionId);return true; }) });
      }
      return result;
    },
    async usage() {
      const estimate = await globalThis.navigator?.storage?.estimate?.();
      return { bytes:bytes(assets), usage:estimate?.usage, quota:estimate?.quota, dirty:api.dirty };
    },
  };
  return api;
}

