import { normalizeLibraryType } from "./smart-library-schema.js";
import { smartSlug } from "./smart-asset-naming.js";

export const IMPORT_MODE_COPY = "copy";
export const IMPORT_MODE_LINK = "link";
export const IMPORT_SOURCE_LOCAL_FILE = "local-file";
export const IMPORT_SOURCE_FOLDER = "folder";
export const IMPORT_SOURCE_REMOTE = "remote";

export function isRemoteUri(value) {
  return /^https?:\/\//i.test(String(value || "").trim());
}

export function folderMainName(relativePath = "") {
  const parts = String(relativePath || "").replace(/\\/g, "/").split("/").filter(Boolean);
  return parts.length > 1 ? parts[0] : "";
}

export function filenameFromUri(uri = "") {
  const value = String(uri || "").trim();
  if (!value) return "linked-asset";
  try {
    const url = new URL(value);
    const base = url.pathname.split("/").filter(Boolean).pop() || url.hostname;
    return decodeURIComponent(base) || "linked-asset";
  } catch {
    return value.replace(/[?#].*$/, "").split(/[\\/]/).filter(Boolean).pop() || "linked-asset";
  }
}

export function detectImportType({ mimeType = "", filename = "" } = {}) {
  return normalizeLibraryType("", mimeType, filename);
}

export function importGroupName({ folderName = "", relativePath = "", type = "other" } = {}) {
  const main = folderName || folderMainName(relativePath);
  const slug = smartSlug(main);
  if (slug) return slug;
  return smartSlug(type) || "other";
}

export function groupCollectionId(group, app = "widgets") {
  const slug = smartSlug(group) || "imports";
  return `${app}:${slug}`;
}

export function buildImportCollections(group, app = "widgets") {
  const slug = smartSlug(group) || "imports";
  return [{ id: `${app}:${slug}`, name: group || "Imports", app, kind: "virtual" }];
}

export function smartImportMode({ sourceKind = IMPORT_SOURCE_LOCAL_FILE, uri = "" } = {}) {
  if (sourceKind === IMPORT_SOURCE_REMOTE || isRemoteUri(uri)) return IMPORT_MODE_LINK;
  return IMPORT_MODE_COPY;
}

export function canLinkWithoutCopy({ sourceKind = IMPORT_SOURCE_LOCAL_FILE, uri = "" } = {}) {
  if (sourceKind === IMPORT_SOURCE_REMOTE || isRemoteUri(uri)) return true;
  return Boolean(String(uri || "").trim());
}

export function buildImportEntry(input = {}) {
  const {
    id = "",
    filename = "",
    mimeType = "",
    sourceKind = IMPORT_SOURCE_LOCAL_FILE,
    uri = "",
    relativePath = "",
    folderName = "",
    byteSize = 0,
  } = input;
  const name = String(filename || filenameFromUri(uri) || "Imported item").trim() || "Imported item";
  const type = detectImportType({ mimeType, filename: name });
  const group = importGroupName({ folderName, relativePath, type });
  const linkable = canLinkWithoutCopy({ sourceKind, uri });
  let mode = smartImportMode({ sourceKind, uri });
  if (mode === IMPORT_MODE_LINK && !linkable) mode = IMPORT_MODE_COPY;
  return {
    id,
    name,
    type,
    group,
    mode,
    linkable,
    sourceKind,
    uri: String(uri || ""),
    relativePath: String(relativePath || ""),
    mimeType: String(mimeType || ""),
    byteSize: Number(byteSize) || 0,
  };
}

export function linkSourceKind({ sourceKind = IMPORT_SOURCE_LOCAL_FILE, uri = "" } = {}) {
  return sourceKind === IMPORT_SOURCE_REMOTE || isRemoteUri(uri) ? "remote" : "local";
}
