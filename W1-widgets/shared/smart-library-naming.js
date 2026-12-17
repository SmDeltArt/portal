import { smartSlug } from "./smart-asset-naming.js";
import { isAppCollectionId } from "./smart-library-schema.js";

export const SMART_RENAME_APPEND_MODES = Object.freeze(["none", "date", "number", "version"]);
export const SMART_RENAME_BASE_MODES = Object.freeze(["keep", "blank", "custom"]);

export function smartPad(value, width = 3) {
  const number = Math.max(0, Math.trunc(Number(value) || 0));
  return String(number).padStart(Math.max(1, Number(width) || 1), "0");
}

export function smartDateToken(date = new Date()) {
  const instance = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const year = instance.getFullYear();
  const month = String(instance.getMonth() + 1).padStart(2, "0");
  const day = String(instance.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

export function splitExtension(name = "") {
  const value = String(name == null ? "" : name).trim();
  const match = value.match(/\.([a-z0-9]{1,8})$/i);
  if (!match) return { stem: value, ext: "" };
  return { stem: value.slice(0, -match[0].length), ext: match[1].toLowerCase() };
}

export function composeSmartName(parts = [], { slugify = true, separator = "-" } = {}) {
  return parts
    .map((part) => (part == null ? "" : String(part).trim()))
    .map((part) => (slugify ? smartSlug(part) : part))
    .filter(Boolean)
    .join(separator);
}

export function buildSmartName({
  prefix = "",
  base = "",
  suffix = "",
  append = "none",
  counter = 1,
  numberPad = 3,
  versionPad = 3,
  date = new Date(),
  slugify = true,
} = {}) {
  let tail = "";
  if (append === "date") tail = smartDateToken(date);
  else if (append === "number") tail = smartPad(counter, numberPad);
  else if (append === "version") tail = `v${smartPad(counter, versionPad)}`;
  return composeSmartName([prefix, base, suffix, tail], { slugify });
}

export function withExtension(stem = "", ext = "") {
  const clean = String(stem || "").trim();
  const extension = String(ext || "").replace(/^\.+/, "").toLowerCase();
  if (!clean) return extension ? `.${extension}` : "";
  return extension ? `${clean}.${extension}` : clean;
}

export function batchRenamePlan(items = [], options = {}) {
  const {
    prefix = "",
    suffix = "",
    baseMode = "keep",
    customBase = "",
    append = "none",
    startNumber = 1,
    numberPad = 3,
    startVersion = 1,
    versionPad = 3,
    date = new Date(),
    slugify = true,
    preserveExtension = true,
    find = "",
    replace = "",
  } = options;
  const list = Array.isArray(items) ? items : [];
  const seed = append === "version" ? Number(startVersion) || 1 : Number(startNumber) || 1;
  return list.map((item, index) => {
    const original = String(item?.name ?? item?.label ?? "");
    const { stem, ext } = splitExtension(original);
    let base;
    if (baseMode === "blank") base = "";
    else if (baseMode === "custom") base = customBase;
    else base = find ? stem.split(find).join(String(replace ?? "")) : stem;
    const counter = seed + index;
    const newStem = buildSmartName({ prefix, base, suffix, append, counter, numberPad, versionPad, date, slugify });
    const resolvedStem = newStem || splitExtension(original).stem;
    const newName = preserveExtension ? withExtension(resolvedStem, ext) : resolvedStem;
    return {
      id: item?.id ?? null,
      oldName: original,
      newName: newName || original,
      stem: resolvedStem,
      ext,
      changed: (newName || original) !== original,
    };
  });
}

export function buildSmartLink({ origin = "", app = "widgets", itemId = "", slug = "", path = "library-hub.html" } = {}) {
  const base = String(origin || "").replace(/\/+$/, "");
  const params = new URLSearchParams();
  if (app) params.set("app", smartSlug(app) || String(app));
  if (itemId) params.set("item", String(itemId));
  if (slug) params.set("slug", smartSlug(slug));
  const query = params.toString();
  const route = String(path || "library-hub.html").replace(/^\/+/, "");
  return `${base}/${route}${query ? `?${query}` : ""}`;
}

export function isShareableLink(href = "") {
  try {
    const url = new URL(String(href));
    if (url.protocol === "file:") return false;
    if (["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(url.hostname)) return false;
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function findItemMatches(items = [], query = "") {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return [];
  const matches = [];
  (Array.isArray(items) ? items : []).forEach((item, index) => {
    if (String(item?.name ?? item?.label ?? "").toLowerCase().includes(needle)) matches.push(index);
  });
  return matches;
}

export function replaceLabel(label = "", find = "", replace = "") {
  const original = String(label == null ? "" : label);
  if (!find) return original;
  return original.split(find).join(String(replace ?? ""));
}

export function collectionGroupName(id = "") {
  const value = String(id || "");
  const index = value.indexOf(":");
  return index >= 0 ? value.slice(index + 1) : value;
}

export function knownGroupsFromItems(items = []) {
  const groups = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    for (const collection of item?.collections || []) {
      if (isAppCollectionId(collection)) continue;
      const group = collectionGroupName(collection);
      if (group) groups.add(group);
    }
  }
  return [...groups].sort();
}

export function itemsInGroup(items = [], group = "", app = "widgets") {
  const slug = smartSlug(group);
  const target = `${app}:${slug}`;
  return (Array.isArray(items) ? items : []).filter((item) =>
    (item?.collections || []).some((collection) => {
      if (collection === target) return true;
      return !isAppCollectionId(collection) && collectionGroupName(collection) === slug;
    }),
  );
}
