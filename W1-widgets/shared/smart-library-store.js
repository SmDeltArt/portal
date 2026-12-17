import {
  SMART_LIBRARY_ASSET_KINDS,
  SMART_LIBRARY_ROOT,
  assetPathFor,
  createLibraryUuid,
  createSmartLibraryManifest,
  inferAssetKind,
  isCompatibleLegacyLibrary,
  isLibraryUuid,
  isSmartLibraryV2,
  mergeLibraryItem,
  normalizeSmartLibraryManifest,
  sanitizeLibraryMetadata,
  sha256Blob,
  toCollectionRecord,
} from "./smart-library-schema.js";

const LEGACY_CLIPBOARD_FILES = Object.freeze([
  ["clips/clips.json", "clips"],
  ["assets/assets.json", "assets"],
  ["snippets/snippets.json", "snippets"],
  ["icons/icons.json", "icons"],
  ["emojis/emojis.json", "emojis"],
  ["assets/3d/models.json", "models3d"],
]);

function splitPath(path) {
  const segments = String(path || "").replace(/\\/g, "/").split("/").filter(Boolean);
  if (!segments.length || segments.some((part) => part === "." || part === "..")) throw new Error("Invalid Library path.");
  return segments;
}

async function getPathHandle(root, path, { create = false, directory = false } = {}) {
  const segments = splitPath(path);
  let folder = root;
  for (const segment of directory ? segments : segments.slice(0, -1)) {
    folder = await folder.getDirectoryHandle(segment, { create });
  }
  return directory ? folder : folder.getFileHandle(segments.at(-1), { create });
}

async function readJson(root, path) {
  const file = await (await getPathHandle(root, path)).getFile();
  return JSON.parse(await file.text());
}

async function readFileOrNull(root, path) {
  try {
    return await (await getPathHandle(root, path)).getFile();
  } catch (error) {
    if (error?.name === "NotFoundError") return null;
    throw error;
  }
}

async function getDirectoryOrNull(root, path) {
  try {
    return await getPathHandle(root, path, { directory: true });
  } catch (error) {
    if (error?.name === "NotFoundError") return null;
    throw error;
  }
}

async function* walkFiles(directory, prefix = "") {
  if (!directory?.values) return;
  for await (const handle of directory.values()) {
    const path = prefix ? `${prefix}/${handle.name}` : handle.name;
    if (handle.kind === "file") yield { path, file: await handle.getFile() };
    if (handle.kind === "directory") yield* walkFiles(handle, path);
  }
}

async function writeFile(root, path, value) {
  const handle = await getPathHandle(root, path, { create: true });
  const writable = await handle.createWritable();
  await writable.write(value);
  await writable.close();
}

async function ensureCanonicalFolders(root) {
  const assets = await root.getDirectoryHandle("assets", { create: true });
  for (const kind of SMART_LIBRARY_ASSET_KINDS) await assets.getDirectoryHandle(kind, { create: true });
  await root.getDirectoryHandle("previews", { create: true });
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function legacyRecords(document, section) {
  if (section === "snippets") {
    return [
      ...(Array.isArray(document?.folders) ? document.folders.map((record) => ({ ...record, legacyKind: "folder" })) : []),
      ...(Array.isArray(document?.items) ? document.items : []),
    ];
  }
  return Array.isArray(document?.items) ? document.items : [];
}

function collectionId(app, name) {
  return `${app}:${String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "items"}`;
}

export class SmartLibraryConflictError extends Error {
  constructor(expected, actual) {
    super(`Library revision conflict: expected ${expected}, found ${actual}. Reload before saving.`);
    this.name = "SmartLibraryConflictError";
    this.code = "REVISION_CONFLICT";
    this.expectedRevision = expected;
    this.actualRevision = actual;
  }
}

export class SmartLibraryStore {
  constructor(rootHandle) {
    if (!rootHandle || rootHandle.kind !== "directory") throw new Error("A Library directory handle is required.");
    this.root = rootHandle;
    this.writeQueue = Promise.resolve();
  }

  async readRawManifest() {
    return readJson(this.root, "library.json");
  }

  async readManifest() {
    return normalizeSmartLibraryManifest(await this.readRawManifest());
  }

  async initialize({ legacyManifest = null } = {}) {
    await ensureCanonicalFolders(this.root);
    if (legacyManifest) return this.migrateLegacy(legacyManifest);
    const existing = await readFileOrNull(this.root, "library.json");
    if (existing) return this.readManifest();
    const manifest = createSmartLibraryManifest();
    await this.writeManifest(manifest);
    return manifest;
  }

  async writeManifest(manifest) {
    await writeFile(this.root, "library.json", `${JSON.stringify(manifest, null, 2)}\n`);
  }

  enqueue(operation) {
    const next = this.writeQueue.then(operation, operation);
    this.writeQueue = next.catch(() => {});
    return next;
  }

  async transact(expectedRevision, operation) {
    return this.enqueue(async () => {
      const manifest = await this.readManifest();
      if (expectedRevision != null && Number(expectedRevision) !== manifest.revision) {
        throw new SmartLibraryConflictError(Number(expectedRevision), manifest.revision);
      }
      const result = await operation(manifest);
      manifest.revision += 1;
      manifest.updatedAt = new Date().toISOString();
      await this.writeManifest(manifest);
      return { manifest, result };
    });
  }

  async storeAsset(manifest, descriptor) {
    const blob = descriptor?.blob;
    if (!(blob instanceof Blob)) throw new TypeError("Library assets must be supplied as Blob values.");
    const sha256 = await sha256Blob(blob);
    const id = `sha256:${sha256}`;
    const existing = manifest.assets[id];
    if (existing) {
      const names = new Set([...(existing.originalFilenames || []), existing.originalFilename, descriptor.filename].filter(Boolean));
      const mimeTypes = new Set([...(existing.mimeTypes || []), existing.mimeType, descriptor.mimeType, blob.type].filter(Boolean));
      existing.originalFilenames = [...names];
      existing.mimeTypes = [...mimeTypes];
      if (!(await readFileOrNull(this.root, existing.path))) await writeFile(this.root, existing.path, blob);
      return { asset: existing, reused: true };
    }
    const mimeType = String(descriptor.mimeType || blob.type || "application/octet-stream");
    const originalFilename = String(descriptor.filename || blob.name || `${sha256}.bin`);
    const kind = descriptor.role === "thumbnail" || descriptor.role === "preview"
      ? "preview"
      : descriptor.kind || inferAssetKind(mimeType, originalFilename);
    const path = assetPathFor({
      sha256,
      role: descriptor.role,
      kind,
      filename: originalFilename,
      mimeType,
      previewVariant: descriptor.previewVariant,
      previewSourceSha256: descriptor.previewSourceSha256,
    });
    if (!(await readFileOrNull(this.root, path))) await writeFile(this.root, path, blob);
    const now = new Date().toISOString();
    const asset = {
      id,
      sha256,
      path,
      kind,
      originalFilename,
      originalFilenames: [originalFilename],
      mimeType,
      mimeTypes: [mimeType],
      size: blob.size,
      source: { kind: "local", uri: path },
      ...(Number(descriptor.width) > 0 ? { width: Number(descriptor.width) } : {}),
      ...(Number(descriptor.height) > 0 ? { height: Number(descriptor.height) } : {}),
      ...(Number.isFinite(Number(descriptor.duration)) ? { duration: Number(descriptor.duration) } : {}),
      ...(descriptor.previewVariant ? { previewVariant: String(descriptor.previewVariant) } : {}),
      createdAt: now,
    };
    manifest.assets[id] = asset;
    return { asset, reused: false };
  }

  async saveItem({ item = {}, assets = [], collections = [], expectedRevision = null, expectedItemRevision = null } = {}) {
    return this.transact(expectedRevision, async (manifest) => {
      const id = isLibraryUuid(item.id) ? String(item.id) : createLibraryUuid();
      const existing = manifest.items[id] || null;
      if (existing && expectedItemRevision != null && Number(expectedItemRevision) !== Number(existing.revision)) {
        throw new SmartLibraryConflictError(Number(expectedItemRevision), Number(existing.revision));
      }
      const refs = [];
      let reusedAssets = 0;
      const primary = assets.find((descriptor) => descriptor?.blob instanceof Blob && !["thumbnail", "preview"].includes(descriptor.role));
      const previewSourceSha256 = primary ? await sha256Blob(primary.blob) : null;
      for (const descriptor of assets) {
        const stored = await this.storeAsset(manifest, {
          ...descriptor,
          previewSourceSha256: descriptor.previewSourceSha256 || previewSourceSha256,
        });
        if (stored.reused) reusedAssets += 1;
        refs.push({ assetId: stored.asset.id, role: String(descriptor.role || "source") });
      }
      const collectionIds = [];
      for (const candidate of collections) {
        const record = toCollectionRecord(candidate, { app: item.app || "shared" });
        manifest.collections[record.id] = { ...(manifest.collections[record.id] || {}), ...record };
        collectionIds.push(record.id);
      }
      const merged = mergeLibraryItem(existing, {
        ...sanitizeLibraryMetadata(item),
        id,
        assetRefs: refs.length ? refs : item.assetRefs,
        collectionIds: collectionIds.length ? collectionIds : item.collectionIds,
      });
      manifest.items[id] = merged;
      return { item: merged, reusedAssets, addedAssets: assets.length - reusedAssets };
    });
  }

  async renameItem(itemId, label, { expectedRevision = null, filename = null, collectionIds = null } = {}) {
    const nextLabel = String(label ?? "").trim();
    if (!nextLabel) throw new Error("A non-empty label is required to rename a Library item.");
    const nextFilename = filename == null ? "" : String(filename).trim();
    return this.transact(expectedRevision, (manifest) => {
      const current = manifest.items[itemId];
      if (!current) throw new Error("The selected Library item does not exist.");
      const patch = {
        ...sanitizeLibraryMetadata(current),
        id: itemId,
        label: nextLabel,
      };
      if (nextFilename) patch.extensions = { widgets: { displayFilename: nextFilename } };
      if (Array.isArray(collectionIds)) {
        const normalized = [...new Set(collectionIds.filter(Boolean).map((entry) => String(entry)))];
        if (normalized.length) {
          for (const value of normalized) {
            const [app, ...rest] = String(value).split(":");
            const record = toCollectionRecord({ id: value, name: rest.join(":") || value, app: app || current.app || "shared" }, { app: current.app || "shared" });
            manifest.collections[record.id] = { ...(manifest.collections[record.id] || {}), ...record };
          }
          patch.collectionIds = normalized;
        }
      }
      const updated = mergeLibraryItem(current, patch);
      manifest.items[itemId] = updated;
      return { item: updated };
    });
  }

  async moveItem(itemId, collectionIds = [], { expectedRevision = null } = {}) {
    const incoming = Array.isArray(collectionIds) ? collectionIds : [collectionIds];
    const normalized = [...new Set(incoming.filter(Boolean).map((entry) => String(entry)))];
    if (!normalized.length) throw new Error("At least one destination collection is required.");
    return this.transact(expectedRevision, (manifest) => {
      const current = manifest.items[itemId];
      if (!current) throw new Error("The selected Library item does not exist.");
      for (const value of normalized) {
        const [app, ...rest] = String(value).split(":");
        const record = toCollectionRecord({
          id: value,
          name: rest.join(":") || value,
          app: app || current.app || "shared",
        }, { app: current.app || "shared" });
        manifest.collections[record.id] = { ...(manifest.collections[record.id] || {}), ...record };
      }
      const updated = mergeLibraryItem(current, {
        ...sanitizeLibraryMetadata(current),
        id: itemId,
        collectionIds: normalized,
      });
      manifest.items[itemId] = updated;
      return { item: updated };
    });
  }

  async duplicateItem(itemId, { label = null, collectionIds = null, expectedRevision = null } = {}) {
    return this.transact(expectedRevision, (manifest) => {
      const current = manifest.items[itemId];
      if (!current) throw new Error("The selected Library item does not exist.");
      const nextId = createLibraryUuid();
      const targetCollections = Array.isArray(collectionIds) ? collectionIds : Array.isArray(current.collectionIds) ? current.collectionIds : [];
      const duplicate = {
        ...clone(current),
        id: nextId,
        label: String(label || `${current.label || "Library item"} copy`).trim() || `${current.label || "Library item"} copy`,
        collectionIds: [...new Set(targetCollections)],
        revision: 1,
        revisions: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        extensions: {
          ...(current.extensions || {}),
          widgets: { ...(current.extensions?.widgets || {}), parent: { itemId: current.id, revision: current.revision } },
        },
      };
      manifest.items[nextId] = duplicate;
      return { item: duplicate };
    });
  }

  async bulkMoveItems(itemIds = [], collectionIds = [], { expectedRevision = null } = {}) {
    const ids = Array.isArray(itemIds) ? itemIds : [itemIds];
    const normalizedIds = [...new Set(ids.filter(Boolean).map((id) => String(id)))];
    if (!normalizedIds.length) return { items: [] };
    const targetCollections = Array.isArray(collectionIds) ? collectionIds : [collectionIds];
    const normalizedCollections = [...new Set(targetCollections.filter(Boolean).map((entry) => String(entry)))];
    if (!normalizedCollections.length) throw new Error("At least one destination collection is required.");
    return this.transact(expectedRevision, (manifest) => {
      const moved = [];
      for (const itemId of normalizedIds) {
        const current = manifest.items[itemId];
        if (!current) throw new Error(`The selected Library item does not exist: ${itemId}`);
        for (const value of normalizedCollections) {
          const [app, ...rest] = String(value).split(":");
          const record = toCollectionRecord({ id: value, name: rest.join(":") || value, app: app || current.app || "shared" }, { app: current.app || "shared" });
          manifest.collections[record.id] = { ...(manifest.collections[record.id] || {}), ...record };
        }
        const updated = mergeLibraryItem(current, {
          ...sanitizeLibraryMetadata(current),
          id: itemId,
          collectionIds: normalizedCollections,
        });
        manifest.items[itemId] = updated;
        moved.push(updated);
      }
      return { items: moved };
    });
  }

  async bulkDeleteItems(itemIds = [], { expectedRevision = null } = {}) {
    const ids = Array.isArray(itemIds) ? itemIds : [itemIds];
    const normalizedIds = [...new Set(ids.filter(Boolean).map((id) => String(id)))];
    if (!normalizedIds.length) return { removed: [] };
    return this.transact(expectedRevision, (manifest) => {
      const toDelete = normalizedIds.map((itemId) => manifest.items[itemId]).filter(Boolean);
      const referencedAssets = new Set();
      for (const item of Object.values(manifest.items)) {
        if (normalizedIds.includes(item.id)) continue;
        for (const ref of item.assetRefs || []) referencedAssets.add(ref.assetId);
      }
      const removed = [];
      for (const item of toDelete) {
        removed.push(item.id);
        for (const ref of item.assetRefs || []) {
          if (!referencedAssets.has(ref.assetId)) delete manifest.assets[ref.assetId];
        }
        delete manifest.items[item.id];
      }
      return { removed };
    });
  }

  async addLinkItem({
    url = "",
    label = "",
    collectionIds = ["widgets:links"],
    kind = null,
    expectedRevision = null,
    app = "widgets",
  } = {}) {
    const value = String(url || "").trim();
    if (!value) throw new Error("A link URL or path is required.");
    const linkKind = String(kind || (value.startsWith("http://") || value.startsWith("https://") ? "remote" : "local")).toLowerCase();
    const targetCollections = Array.isArray(collectionIds) && collectionIds.length ? collectionIds : ["widgets:links"];
    return this.transact(expectedRevision, (manifest) => {
      const itemId = createLibraryUuid();
      const linked = {
        id: itemId,
        app,
        type: "other",
        label: String(label || (linkKind === "remote" ? "External link" : "Library link")).trim() || "Library link",
        source: { kind: linkKind === "remote" ? "remote" : "local", uri: value },
        mimeType: "text/uri-list",
        tags: ["link", linkKind === "remote" ? "external" : "local"],
        collectionIds: [...new Set(targetCollections.map((entry) => String(entry)))],
        extensions: {
          widgets: {
            sourceUrl: value,
            linkKind: linkKind === "remote" ? "remote" : "local",
            linkType: "external",
          },
        },
      };
      for (const valueId of linked.collectionIds) {
        const [collectionApp, ...rest] = String(valueId).split(":");
        const record = toCollectionRecord({ id: valueId, name: rest.join(":") || valueId, app: collectionApp || app }, { app });
        manifest.collections[record.id] = { ...(manifest.collections[record.id] || {}), ...record };
      }
      manifest.items[itemId] = mergeLibraryItem(null, linked);
      return { item: manifest.items[itemId] };
    });
  }

  async listUnresolvedLinks() {
    const manifest = await this.readManifest();
    const unresolved = Object.values(manifest.items).filter((item) => {
      if (!item?.tags?.includes("link")) return false;
      const uri = String(item?.source?.uri || item?.extensions?.widgets?.sourceUrl || "").trim();
      if (!uri) return true;
      if (/^https?:\/\//i.test(uri)) return false;
      if (/^\//.test(uri)) return false;
      if (/^[a-z]+:\/\//i.test(uri)) return false;
      return true;
    }).map((item) => ({ id: item.id, label: item.label, uri: String(item.source?.uri || item.extensions?.widgets?.sourceUrl || ""), kind: item.source?.kind || "local" }));
    return { unresolved };
  }

  async findDuplicateLinks() {
    const manifest = await this.readManifest();
    const groups = new Map();
    for (const item of Object.values(manifest.items)) {
      if (!item?.tags?.includes("link")) continue;
      const uri = String(item?.source?.uri || item?.extensions?.widgets?.sourceUrl || "").trim();
      if (!uri) continue;
      const normalized = uri.toLowerCase();
      if (!groups.has(normalized)) groups.set(normalized, []);
      groups.get(normalized).push({ id: item.id, label: item.label, uri });
    }
    const duplicates = [];
    for (const [normalized, items] of groups.entries()) {
      if (items.length < 2) continue;
      duplicates.push({ normalized, items });
    }
    return { duplicates };
  }

  async updateItem(itemId, patch = {}, { expectedRevision = null } = {}) {
    return this.transact(expectedRevision, (manifest) => {
      const current = manifest.items[itemId];
      if (!current) throw new Error("The selected Library item does not exist.");
      const updated = mergeLibraryItem(current, {
        ...sanitizeLibraryMetadata(patch),
        id: itemId,
        assetRefs: patch.assetRefs || current.assetRefs,
        collectionIds: patch.collectionIds || current.collectionIds,
      });
      manifest.items[itemId] = updated;
      return { item: updated };
    });
  }

  async deleteItem(itemId, { expectedRevision = null } = {}) {
    return this.transact(expectedRevision, (manifest) => {
      const current = manifest.items[itemId];
      if (!current) throw new Error("The selected Library item does not exist.");
      const remainingItems = Object.values(manifest.items).filter((candidate) => candidate.id !== itemId);
      for (const ref of current.assetRefs || []) {
        const assetId = ref.assetId;
        const stillReferenced = remainingItems.some((candidate) => (candidate.assetRefs || []).some((candidateRef) => candidateRef.assetId === assetId));
        if (!stillReferenced) delete manifest.assets[assetId];
      }
      delete manifest.items[itemId];
      return { removed: itemId };
    });
  }

  async getAsset(assetId) {
    const manifest = await this.readManifest();
    const asset = manifest.assets[String(assetId)];
    if (!asset) throw new Error("The requested Library asset does not exist.");
    const file = await readFileOrNull(this.root, asset.path);
    if (!file) throw new Error(`Library asset is missing: ${asset.path}`);
    return { asset, blob: file };
  }

  async migrateLegacy(legacyManifest) {
    if (!isCompatibleLegacyLibrary(legacyManifest)) throw new Error("Unsupported legacy Library manifest.");
    return this.enqueue(async () => {
      await ensureCanonicalFolders(this.root);
      const manifest = createSmartLibraryManifest();
      const report = { imported: 0, reused: 0, conflicting: 0, missing: 0, backupAssetId: null };
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const backup = new Blob([`${JSON.stringify(legacyManifest, null, 2)}\n`], { type: "application/json" });
      const backupStored = await this.storeAsset(manifest, {
        blob: backup,
        filename: `library-v1-backup-${stamp}.json`,
        mimeType: "application/json",
        role: "source",
        kind: "package",
      });
      report.backupAssetId = backupStored.asset.id;

      const addLegacyItem = async ({ app, section, record, file = null, role = "source" }) => {
        const legacyId = record?.id || record?.itemId || record?.stableId || null;
        let id = isLibraryUuid(legacyId) ? String(legacyId) : createLibraryUuid();
        if (manifest.items[id]) {
          id = createLibraryUuid();
          report.conflicting += 1;
        }
        const refs = [];
        if (file) {
          const stored = await this.storeAsset(manifest, {
            blob: file,
            filename: file.name || record?.sourceFilename || record?.name,
            mimeType: file.type || record?.mimeType,
            role,
          });
          refs.push({ assetId: stored.asset.id, role });
          report[stored.reused ? "reused" : "imported"] += 1;
        }
        const collection = collectionId(app, section);
        manifest.collections[collection] ||= toCollectionRecord({ id: collection, name: section, app });
        manifest.items[id] = mergeLibraryItem(null, {
          id,
          type: record?.type || record?.packageKind || section,
          label: record?.label || record?.name || record?.sourceFilename || `${section} item`,
          assetRefs: refs,
          collectionIds: [collection],
          extensions: { [app]: { legacyId, legacy: sanitizeLibraryMetadata(record || {}) } },
        });
        if (!file && (record?.relativePath || record?.localPath)) report.missing += 1;
        report.imported += 1;
      };

      if (legacyManifest.schema === "smrt.streaming-studio.library") {
        const referencedAssets = new Set();
        for (const record of legacyManifest.items || []) {
          const path = record.relativePath;
          const file = path ? await readFileOrNull(this.root, path) : null;
          await addLegacyItem({ app: "studio", section: record.section || "Active Display", record, file, role: "package" });
          if (file) referencedAssets.add(`sha256:${await sha256Blob(file)}`);
        }
        const activeItems = await getDirectoryOrNull(this.root, "active-items");
        if (activeItems) {
          for await (const entry of walkFiles(activeItems, "active-items")) {
            const assetId = `sha256:${await sha256Blob(entry.file)}`;
            if (referencedAssets.has(assetId)) continue;
            await addLegacyItem({
              app: "studio",
              section: "Active Display",
              record: { label: entry.file.name, relativePath: entry.path },
              file: entry.file,
              role: /\.item\.zip$/i.test(entry.file.name) ? "package" : "source",
            });
            referencedAssets.add(assetId);
          }
        }
      } else {
        const referencedAssets = new Set();
        for (const [path, section] of LEGACY_CLIPBOARD_FILES) {
          const legacyFile = await readFileOrNull(this.root, path);
          if (!legacyFile) continue;
          let document;
          try { document = JSON.parse(await legacyFile.text()); } catch { report.conflicting += 1; continue; }
          for (const record of legacyRecords(document, section)) {
            const mediaPath = record?.localPath || record?.sourcePath || null;
            const file = mediaPath ? await readFileOrNull(this.root, mediaPath) : null;
            await addLegacyItem({ app: "widgets", section, record, file });
            if (file) {
              const digest = await sha256Blob(file);
              referencedAssets.add(`sha256:${digest}`);
            }
          }
        }
        for (const legacyPath of ["clips/assets", "clipboard/assets/images", "clipboard/assets/3d", "assets/images", "assets/audio", "assets/video", "assets/3d"]) {
          const directory = await getDirectoryOrNull(this.root, legacyPath);
          if (!directory) continue;
          for await (const entry of walkFiles(directory, legacyPath)) {
            const digest = await sha256Blob(entry.file);
            const assetId = `sha256:${digest}`;
            if (referencedAssets.has(assetId)) continue;
            await addLegacyItem({
              app: "widgets",
              section: "Imported media",
              record: { name: entry.file.name, localPath: entry.path },
              file: entry.file,
            });
            referencedAssets.add(assetId);
          }
        }
      }
      manifest.revision = 1;
      manifest.updatedAt = new Date().toISOString();
      manifest.migration = { sourceSchema: legacyManifest.schema, sourceVersion: legacyManifest.schemaVersion || legacyManifest.version, completedAt: manifest.updatedAt, report };
      await this.writeManifest(manifest);
      return { manifest, report };
    });
  }
}

export async function inspectSelectedLibraryRoot(selectedHandle) {
  if (!selectedHandle || selectedHandle.kind !== "directory") throw new Error(`Select the ${SMART_LIBRARY_ROOT} folder.`);
  if (selectedHandle.name !== SMART_LIBRARY_ROOT) {
    throw new Error(`Select the ${SMART_LIBRARY_ROOT} folder itself, not its parent or an application subfolder.`);
  }
  const readCandidate = async (handle) => {
    const file = await readFileOrNull(handle, "library.json");
    if (!file) return null;
    try {
      const manifest = JSON.parse(await file.text());
      if (!isSmartLibraryV2(manifest) && !isCompatibleLegacyLibrary(manifest)) {
        throw new Error("The selected folder contains an incompatible library.json. It was not changed.");
      }
      return { handle, manifest };
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error("The selected folder contains an unreadable library.json. It was not changed.");
      throw error;
    }
  };
  const direct = await readCandidate(selectedHandle);
  if (direct) return { ...direct, needsCreate: false };
  return { handle: selectedHandle, manifest: null, needsCreate: true };
}
