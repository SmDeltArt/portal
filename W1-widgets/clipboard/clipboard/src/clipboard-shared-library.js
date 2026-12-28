import { createSmartLibraryClient } from "../../shared/smart-library-client.js";
import { appCollectionId, appLabel, createLibraryUuid, isLibraryUuid, normalizeLibraryType, sanitizeLibraryMetadata, sha256Blob } from "../../shared/smart-library-schema.js";

const CLIPBOARD_APP_COLLECTION = Object.freeze({
  id: appCollectionId("clipboard"),
  name: appLabel("clipboard"),
  app: "clipboard",
  kind: "app",
});

export const WIDGETS_LIBRARY_STATE_KEY = "smdeltart-widgets-library-v2-state";

function clone(value) {
  return JSON.parse(JSON.stringify(value ?? null));
}

function hashText(value) {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function mediaSource(record) {
  return [record?.content, record?.dataUrl, record?.url].find((value) => /^(?:data:|blob:|https?:)/i.test(String(value || ""))) || "";
}

function filenameFor(record, index, mimeType = "") {
  const extension = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "audio/mpeg": "mp3", "audio/wav": "wav", "video/mp4": "mp4", "video/webm": "webm", "model/gltf-binary": "glb" })[mimeType] || "bin";
  const candidate = String(record?.filename || record?.name || record?.id || `widgets-item-${index + 1}`).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "-").trim();
  return /\.[a-z0-9]{2,10}$/i.test(candidate) ? candidate : `${candidate || `widgets-item-${index + 1}`}.${extension}`;
}

async function assetFromRecord(record, index) {
  const source = mediaSource(record);
  if (!source) return null;
  try {
    const response = await fetch(source);
    if (!response.ok) return null;
    const blob = await response.blob();
    return { blob, filename: filenameFor(record, index, blob.type), mimeType: blob.type || record?.mimeType, role: "source" };
  } catch {
    return null;
  }
}

export class WidgetsSharedLibrary {
  constructor({ client = createSmartLibraryClient({ app: "widgets" }), storage = globalThis.localStorage } = {}) {
    this.client = client;
    this.storage = storage;
    this.status = { linked: false };
    this.manifest = null;
  }

  readState() {
    try {
      const state = JSON.parse(this.storage?.getItem(WIDGETS_LIBRARY_STATE_KEY) || "{}");
      return state && typeof state === "object" ? state : {};
    } catch {
      return {};
    }
  }

  writeState(state) {
    this.storage?.setItem(WIDGETS_LIBRARY_STATE_KEY, JSON.stringify(state));
  }

  async connect({ interactive = false } = {}) {
    await this.client.connect({ interactive });
    this.status = await this.client.status();
    if (this.status.linked && this.status.permission === "granted") this.manifest = await this.client.getManifest();
    return this.status;
  }

  async forget() {
    this.status = await this.client.forget();
    this.manifest = null;
    return this.status;
  }

  stableItemId(section, record, index = 0, state = this.readState()) {
    const identity = `${section}:${record?.id || record?.sourcePath || record?.path || record?.name || record?.text || record?.content?.slice?.(0, 80) || index}`;
    state.ids ||= {};
    if (!isLibraryUuid(state.ids[identity])) state.ids[identity] = createLibraryUuid();
    this.writeState(state);
    return state.ids[identity];
  }

  countUnsaved(sections) {
    const state = this.readState();
    const saved = state.fingerprints || {};
    let count = 0;
    Object.entries(sections).forEach(([section, records]) => {
      (Array.isArray(records) ? records : []).forEach((record, index) => {
        const id = this.stableItemId(section, record, index, state);
        if (saved[id] !== hashText(record)) count += 1;
      });
    });
    return count;
  }

  async saveSections(sections) {
    if (!this.manifest) await this.connect({ interactive: true });
    if (!this.status.linked || this.status.permission !== "granted") throw new Error("Choose or restore the shared Library folder in Library Hub.");
    const state = this.readState();
    state.fingerprints ||= {};
    let savedCount = 0;
    let reusedAssets = 0;
    for (const [section, records] of Object.entries(sections)) {
      for (let index = 0; index < (records || []).length; index += 1) {
        const record = records[index];
        const id = this.stableItemId(section, record, index, state);
        const fingerprint = hashText(record);
        if (state.fingerprints[id] === fingerprint) continue;
        const asset = await assetFromRecord(record, index);
        const existing = this.manifest.items?.[id];
        const response = await this.client.saveItem({
          expectedRevision: this.manifest.revision,
          expectedItemRevision: existing?.revision,
          item: {
            id,
            app: "widgets",
            type: normalizeLibraryType(record?.type || section, record?.mimeType, record?.filename || record?.name),
            label: String(record?.name || record?.label || record?.title || `${section} item`),
            extensions: { widgets: { section, record: sanitizeLibraryMetadata(record), fingerprint } },
          },
          assets: asset ? [asset] : [],
          collections: [{ id: `widgets:${section.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name: section, app: "widgets", kind: "virtual" }, CLIPBOARD_APP_COLLECTION],
        });
        this.manifest = response.manifest;
        state.fingerprints[id] = fingerprint;
        savedCount += 1;
        reusedAssets += response.result.reusedAssets;
      }
    }
    this.writeState(state);
    return { savedCount, reusedAssets, manifest: this.manifest };
  }

  async listCatalog() {
    await this.client.connect({ interactive: false });
    return this.client.listCatalog();
  }

  async saveCatalogAsset(item, { confirmed = false } = {}) {
    if (!confirmed) throw new Error("Save locally requires explicit confirmation.");
    if (!this.manifest) await this.connect({ interactive: true });
    const response = await this.client.materializeAsset({
      confirmed: true,
      expectedRevision: this.manifest.revision,
      expectedItemRevision: this.manifest.items?.[item.id]?.revision,
      source: item.source,
      name: item.name,
      mimeType: item.mimeType,
      width: item.width,
      height: item.height,
      duration: item.duration,
      item: { id: item.id, app: "widgets", type: item.type, label: item.name, tags: item.tags, source: item.source },
      collections: [{ id: `widgets:${item.type}`, name: item.type, app: "widgets", kind: "virtual" }, CLIPBOARD_APP_COLLECTION],
    });
    this.manifest = response.manifest;
    return response;
  }

  async saveImage({ blob, label = "AI generated image", itemId = null, expectedItemRevision = null, sourceBlob = null, maskBlob = null, extension = {}, saveAsNew = false } = {}) {
    if (!(blob instanceof Blob)) throw new TypeError("An image Blob is required.");
    if (!this.manifest) await this.connect({ interactive: true });
    if (!this.status.linked || this.status.permission !== "granted") throw new Error("Choose or restore the shared Library folder in Library Hub.");
    const existing = !saveAsNew && isLibraryUuid(itemId) ? this.manifest.items?.[itemId] : null;
    const id = existing ? itemId : createLibraryUuid();
    const resultAssetId = `sha256:${await sha256Blob(blob)}`;
    const sourceAssetId = extension.sourceAssetId || (sourceBlob ? `sha256:${await sha256Blob(sourceBlob)}` : resultAssetId);
    const maskAssetId = maskBlob ? `sha256:${await sha256Blob(maskBlob)}` : extension.maskAssetId || null;
    const assets = [];
    if (sourceBlob) assets.push({ blob: sourceBlob, filename: "image-edit-source.png", mimeType: sourceBlob.type || "image/png", role: "source" });
    assets.push({ blob, filename: "ai-edited-image.png", mimeType: blob.type || "image/png", role: extension.imageEditor ? "render" : "source" });
    if (maskBlob) assets.push({ blob: maskBlob, filename: "image-edit-mask.png", mimeType: "image/png", role: "mask", kind: "image" });
    const imageEditor = extension.imageEditor ? { ...clone(extension.imageEditor), sourceAssetId, resultAssetId, ...(maskAssetId ? { maskAssetId } : {}) } : undefined;
    const response = await this.client.saveItem({
      expectedRevision: this.manifest.revision,
      expectedItemRevision: existing ? expectedItemRevision ?? existing.revision : null,
      item: {
        id,
        app: "widgets",
        type: "image",
        label,
        extensions: { widgets: { ...clone(extension), ...(imageEditor ? { imageEditor } : {}), ...(saveAsNew && itemId ? { parent: { itemId, revision: expectedItemRevision || null } } : {}) } },
      },
      assets,
      collections: [{ id: "widgets:images", name: "Images", app: "widgets", kind: "virtual" }, CLIPBOARD_APP_COLLECTION],
    });
    this.manifest = response.manifest;
    return { ...response.result, manifest: response.manifest, resultAssetId, sourceAssetId, maskAssetId };
  }
}
