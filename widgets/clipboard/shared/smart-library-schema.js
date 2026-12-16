export const SMART_LIBRARY_SCHEMA = "smdeltart.library";
export const SMART_LIBRARY_VERSION = 2;
export const SMART_LIBRARY_ROOT = "SmDeltArt-Library";
export const SMART_LIBRARY_ASSET_KINDS = Object.freeze([
  "image",
  "audio",
  "video",
  "document",
  "3d",
  "package",
]);
export const SMART_LIBRARY_LOGICAL_TYPES = Object.freeze([
  "image", "audio", "video", "text", "document", "icon", "emoji",
  "model3d", "package", "other",
]);

const LOGICAL_TYPE_ALIASES = Object.freeze({
  image: "image", images: "image", img: "image",
  audio: "audio", sounds: "audio", sound: "audio",
  video: "video", videos: "video",
  text: "text", txt: "text", snippets: "text", snippet: "text",
  document: "document", documents: "document", pdf: "document",
  icon: "icon", icons: "icon",
  emoji: "emoji", emojis: "emoji",
  model3d: "model3d", "3d": "model3d", models: "model3d", models3d: "model3d",
  package: "package", zip: "package",
  other: "other",
});

const MIME_EXTENSIONS = Object.freeze({
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/flac": "flac",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "application/pdf": "pdf",
  "application/json": "json",
  "application/zip": "zip",
  "model/gltf-binary": "glb",
  "model/gltf+json": "gltf",
});
const PRIVATE_METADATA_KEY = /(api.?key|token|secret|password|authorization|credential|directory.?handle|file.?handle|blob)$/i;

export function sanitizeLibraryMetadata(value, key = "", seen = new WeakSet()) {
  if (PRIVATE_METADATA_KEY.test(key)) return undefined;
  if (value == null || typeof value === "boolean" || typeof value === "number") return value;
  if (typeof value === "string") return /^(?:data|blob):/i.test(value) ? undefined : value;
  if (typeof value !== "object" || value instanceof Blob || (typeof File !== "undefined" && value instanceof File)) return undefined;
  if (seen.has(value)) return undefined;
  seen.add(value);
  if (Array.isArray(value)) return value.map((entry) => sanitizeLibraryMetadata(entry, key, seen)).filter((entry) => entry !== undefined);
  const output = {};
  Object.entries(value).forEach(([childKey, childValue]) => {
    const clean = sanitizeLibraryMetadata(childValue, childKey, seen);
    if (clean !== undefined) output[childKey] = clean;
  });
  return output;
}

export function createLibraryUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (token) => {
    const value = Math.floor(Math.random() * 16);
    return (token === "x" ? value : (value & 3) | 8).toString(16);
  });
}

export function isLibraryUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}

export function stableLibraryUuid(value) {
  const source = String(value || "library-item");
  const words = [2166136261, 2246822507, 3266489909, 668265263];
  for (let index = 0; index < source.length; index += 1) {
    for (let word = 0; word < words.length; word += 1) {
      words[word] ^= source.charCodeAt(index) + word * 31;
      words[word] = Math.imul(words[word], 16777619 + word * 2) >>> 0;
    }
  }
  const hex = words.map((word) => word.toString(16).padStart(8, "0")).join("").split("");
  hex[12] = "5";
  hex[16] = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  const compact = hex.join("");
  return `${compact.slice(0, 8)}-${compact.slice(8, 12)}-${compact.slice(12, 16)}-${compact.slice(16, 20)}-${compact.slice(20)}`;
}

export function normalizeLibraryType(value, mimeType = "", filename = "") {
  const alias = LOGICAL_TYPE_ALIASES[String(value || "").trim().toLowerCase()];
  if (alias) return alias;
  const mime = String(mimeType || "").toLowerCase();
  const extension = String(filename || "").split(".").pop()?.toLowerCase() || "";
  if (extension === "ico" || mime === "image/x-icon" || mime === "image/vnd.microsoft.icon") return "icon";
  if (mime.startsWith("image/") || /^(png|jpe?g|gif|webp|svg|avif)$/.test(extension)) return "image";
  if (mime.startsWith("audio/") || /^(mp3|wav|ogg|m4a|aac|flac)$/.test(extension)) return "audio";
  if (mime.startsWith("video/") || /^(mp4|webm|mov|mkv)$/.test(extension)) return "video";
  if (mime.startsWith("text/") || /^(txt|md|csv)$/.test(extension)) return "text";
  if (mime.startsWith("model/") || /^(glb|gltf|obj|fbx|stl)$/.test(extension)) return "model3d";
  if (mime === "application/zip" || extension === "zip") return "package";
  if (mime === "application/pdf" || extension === "pdf") return "document";
  return "other";
}

export function normalizeAssetSource(source, fallbackPath = "") {
  const kind = ["bundled", "local", "remote", "generated"].includes(source?.kind)
    ? source.kind
    : fallbackPath ? "local" : "generated";
  const uri = String(source?.uri || fallbackPath || "");
  return { kind, ...(uri ? { uri } : {}) };
}

export function createSmartLibraryManifest({ libraryId = createLibraryUuid(), now = new Date().toISOString() } = {}) {
  return {
    schema: SMART_LIBRARY_SCHEMA,
    schemaVersion: SMART_LIBRARY_VERSION,
    libraryId,
    revision: 0,
    updatedAt: now,
    assets: {},
    items: {},
    collections: {},
  };
}

export function isSmartLibraryV2(value) {
  return value?.schema === SMART_LIBRARY_SCHEMA && Number(value?.schemaVersion) === SMART_LIBRARY_VERSION;
}

export function isCompatibleLegacyLibrary(value) {
  return (
    value?.schema === SMART_LIBRARY_SCHEMA && Number(value?.schemaVersion || value?.version) === 1
  ) || (
    value?.schema === "smrt.streaming-studio.library" && [1, 2].includes(Number(value?.schemaVersion))
  );
}

export function normalizeSmartLibraryManifest(value) {
  if (!isSmartLibraryV2(value)) throw new Error("The selected library.json is not a SmDeltArt Library v2 manifest.");
  if (!value.libraryId || typeof value.libraryId !== "string") throw new Error("The Library manifest has no stable libraryId.");
  return {
    ...value,
    revision: Math.max(0, Number(value.revision) || 0),
    updatedAt: value.updatedAt || new Date(0).toISOString(),
    assets: value.assets && typeof value.assets === "object" && !Array.isArray(value.assets) ? value.assets : {},
    items: value.items && typeof value.items === "object" && !Array.isArray(value.items) ? value.items : {},
    collections: value.collections && typeof value.collections === "object" && !Array.isArray(value.collections) ? value.collections : {},
  };
}

export function inferAssetKind(mimeType = "", filename = "") {
  const mime = String(mimeType).toLowerCase();
  const extension = String(filename).split(".").pop()?.toLowerCase() || "";
  if (mime.startsWith("image/") || /^(png|jpe?g|gif|webp|svg|avif|ico)$/.test(extension)) return "image";
  if (mime.startsWith("audio/") || /^(mp3|wav|ogg|m4a|aac|flac)$/.test(extension)) return "audio";
  if (mime.startsWith("video/") || /^(mp4|webm|mov|mkv)$/.test(extension)) return "video";
  if (mime.startsWith("model/") || /^(glb|gltf|obj|fbx|stl)$/.test(extension)) return "3d";
  if (mime === "application/zip" || /(?:^|\.)zip$/.test(extension)) return "package";
  return "document";
}

export function getAssetExtension(filename = "", mimeType = "") {
  const candidate = String(filename).match(/\.([a-z0-9]{1,10})$/i)?.[1]?.toLowerCase();
  return candidate || MIME_EXTENSIONS[String(mimeType).toLowerCase()] || "bin";
}

export async function sha256Blob(blob) {
  if (!(blob instanceof Blob)) throw new TypeError("A Blob is required for Library asset hashing.");
  if (!globalThis.crypto?.subtle) throw new Error("SHA-256 requires a secure browser context.");
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function assetPathFor({ sha256, role, kind, filename, mimeType, previewVariant, previewSourceSha256 }) {
  const extension = getAssetExtension(filename, mimeType);
  return role === "thumbnail" || role === "preview"
    ? `previews/${previewSourceSha256 || sha256}-${previewVariant || "256"}.${extension}`
    : `assets/${SMART_LIBRARY_ASSET_KINDS.includes(kind) ? kind : "document"}/${sha256}.${extension}`;
}

function mergeRecords(existing, incoming) {
  const output = { ...(existing || {}) };
  Object.entries(incoming || {}).forEach(([key, value]) => {
    if (value !== undefined) output[key] = value;
  });
  return output;
}

export function mergeLibraryItem(existing, incoming, { now = new Date().toISOString() } = {}) {
  const requestedId = incoming?.id || existing?.id;
  const id = isLibraryUuid(requestedId) ? String(requestedId) : createLibraryUuid();
  const extensions = { ...(existing?.extensions || {}) };
  Object.entries(incoming?.extensions || {}).forEach(([namespace, value]) => {
    extensions[namespace] = mergeRecords(extensions[namespace], value);
  });
  const revisions = Array.isArray(existing?.revisions) ? [...existing.revisions] : [];
  if (existing) {
    revisions.push({
      revision: existing.revision,
      updatedAt: existing.updatedAt,
      label: existing.label,
      type: existing.type,
      assetRefs: cloneRevisionValue(existing.assetRefs || []),
      collectionIds: cloneRevisionValue(existing.collectionIds || []),
      extensions: cloneRevisionValue(existing.extensions || {}),
    });
  }
  return {
    ...(existing || {}),
    ...(incoming || {}),
    id,
    createdAt: existing?.createdAt || incoming?.createdAt || now,
    updatedAt: now,
    revision: existing ? Math.max(1, Number(existing.revision) || 1) + 1 : Math.max(1, Number(incoming?.revision) || 1),
    assetRefs: Array.isArray(incoming?.assetRefs) ? incoming.assetRefs : Array.isArray(existing?.assetRefs) ? existing.assetRefs : [],
    collectionIds: Array.isArray(incoming?.collectionIds) ? incoming.collectionIds : Array.isArray(existing?.collectionIds) ? existing.collectionIds : [],
    extensions,
    revisions,
  };
}

function cloneRevisionValue(value) {
  return JSON.parse(JSON.stringify(value));
}

export function toCollectionRecord(value, { app = "shared", now = new Date().toISOString() } = {}) {
  const id = String(value?.id || createLibraryUuid());
  return {
    ...value,
    id,
    name: String(value?.name || "Collection"),
    app: String(value?.app || app),
    kind: String(value?.kind || "virtual"),
    createdAt: value?.createdAt || now,
    updatedAt: now,
  };
}

export const SMART_LIBRARY_APP_COLLECTION_PREFIX = "app:";

export const SMART_LIBRARY_APPS = Object.freeze([
  Object.freeze({ slug: "smart-editor", label: "Smart Editor" }),
  Object.freeze({ slug: "clipboard", label: "Clipboard" }),
  Object.freeze({ slug: "studio", label: "Studio" }),
  Object.freeze({ slug: "media-forge", label: "Media Forge" }),
]);

export function normalizeAppSlug(slug) {
  return String(slug || "")
    .toLowerCase()
    .replace(/^app:/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function appCollectionId(slug) {
  const normalized = normalizeAppSlug(slug);
  return normalized ? `${SMART_LIBRARY_APP_COLLECTION_PREFIX}${normalized}` : "";
}

export function isAppCollectionId(id) {
  return typeof id === "string" && id.startsWith(SMART_LIBRARY_APP_COLLECTION_PREFIX) && id.length > SMART_LIBRARY_APP_COLLECTION_PREFIX.length;
}

export function appSlugFromCollectionId(id) {
  return isAppCollectionId(id) ? id.slice(SMART_LIBRARY_APP_COLLECTION_PREFIX.length) : "";
}

export function appLabel(slug) {
  const normalized = normalizeAppSlug(slug);
  return SMART_LIBRARY_APPS.find((app) => app.slug === normalized)?.label
    || normalized.replace(/(^|-)([a-z])/g, (_, sep, char) => (sep ? " " : "") + char.toUpperCase());
}

export function appCollectionRecord(slug, { now } = {}) {
  const normalized = normalizeAppSlug(slug);
  return toCollectionRecord(
    { id: appCollectionId(normalized), name: appLabel(normalized), app: normalized, kind: "app" },
    { app: normalized, ...(now ? { now } : {}) },
  );
}
