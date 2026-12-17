export const SMART_LIBRARY_OPERATIONS = Object.freeze(new Set([
  "status", "forget", "getManifest", "listItems", "listCatalog",
  "getAsset", "getPreview", "saveItem", "materializeAsset", "generatePreview",
  "renameItem", "moveItem", "duplicateItem",
  "bulkMoveItems", "bulkDeleteItems", "addLinkItem",
  "listUnresolvedLinks", "findDuplicateLinks",
]));

function plainObject(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function validSource(source) {
  if (!plainObject(source) || !["bundled", "local", "remote", "generated"].includes(source.kind)) return false;
  if (source.kind === "generated") return true;
  return typeof source.uri === "string" && source.uri.length > 0 && source.uri.length <= 2048;
}

export function validateLibraryRequest(operation, payload = {}) {
  if (!SMART_LIBRARY_OPERATIONS.has(operation)) throw new Error(`Unsupported Library Hub operation: ${operation}`);
  if (!plainObject(payload)) throw new TypeError("Library Hub payload must be an object.");
  if (["status", "forget", "getManifest", "listItems", "listCatalog"].includes(operation)) return payload;
  if (["getAsset", "getPreview"].includes(operation)) {
    if (!/^sha256:[a-f0-9]{64}$/i.test(String(payload.assetId || ""))) throw new TypeError("A valid Library asset ID is required.");
    return payload;
  }
  if (operation === "saveItem") {
    if (!plainObject(payload.item) || !Array.isArray(payload.assets || [])) throw new TypeError("saveItem requires an item and assets array.");
    return payload;
  }
  if (["renameItem", "moveItem", "duplicateItem"].includes(operation)) {
    if (typeof payload.itemId !== "string" || !payload.itemId.trim()) throw new TypeError("A valid Library item ID is required.");
    if (operation === "renameItem") {
      if (typeof payload.label !== "string" || !payload.label.trim()) throw new TypeError("A non-empty label is required for renameItem.");
      return payload;
    }
    if (operation === "moveItem") {
      const groups = Array.isArray(payload.collectionIds) ? payload.collectionIds : [payload.collectionIds].filter((value) => value !== undefined && value !== null && value !== "");
      if (!groups.length) throw new TypeError("moveItem requires at least one target collection.");
      return { ...payload, collectionIds: groups };
    }
    if (payload.label !== undefined && typeof payload.label !== "string") throw new TypeError("duplicateItem label must be a string when provided.");
    return payload;
  }
  if (["bulkMoveItems", "bulkDeleteItems"].includes(operation)) {
    const selected = Array.isArray(payload.itemIds) ? payload.itemIds : [payload.itemIds].filter(Boolean);
    if (!selected.length) throw new TypeError("A non-empty item list is required.");
    if (operation === "bulkMoveItems") {
      const groups = Array.isArray(payload.collectionIds) ? payload.collectionIds : [payload.collectionIds].filter((value) => value !== undefined && value !== null && value !== "");
      if (!groups.length) throw new TypeError("bulkMoveItems requires at least one target collection.");
      return { ...payload, itemIds: selected, collectionIds: groups };
    }
    return { ...payload, itemIds: selected };
  }
  if (operation === "addLinkItem") {
    const url = String(payload.url || "").trim();
    if (!url) throw new TypeError("A link URL or path is required.");
    return { ...payload, url };
  }
  if (["listUnresolvedLinks", "findDuplicateLinks"].includes(operation)) return payload;
  if (!validSource(payload.source)) throw new TypeError("A valid bundled or remote source is required.");
  if (!["bundled", "remote"].includes(payload.source.kind)) throw new TypeError("Only bundled and remote sources can be fetched by the Hub.");
  if (operation === "materializeAsset" && payload.confirmed !== true) throw new Error("Save locally requires explicit confirmation.");
  if (!plainObject(payload.item)) throw new TypeError(`${operation} requires item metadata.`);
  return payload;
}
