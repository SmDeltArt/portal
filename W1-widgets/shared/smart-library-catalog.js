import {
  normalizeAssetSource,
  normalizeLibraryType,
  stableLibraryUuid,
} from "./smart-library-schema.js";

const TEXT_LIMIT = 240;

function dimensions(value) {
  const match = String(value || "").match(/^(\d+)\s*[x×]\s*(\d+)$/i);
  return match ? { width: Number(match[1]), height: Number(match[2]) } : {};
}

function cleanExcerpt(value) {
  return String(value || "").replace(/<[^>]*>/g, " ").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, TEXT_LIMIT);
}

function joinAssetPath(basePath, categoryPath, filename) {
  return `${String(basePath || "assets/").replace(/\/+$/, "/")}${String(categoryPath || "").replace(/^\/+/, "").replace(/\/+$/, "/")}${String(filename || "").replace(/^\/+/, "")}`;
}

export function adaptBundledLibraryMetadata(metadata = {}) {
  const items = [];
  for (const [category, categoryData] of Object.entries(metadata.categories || {})) {
    for (const record of categoryData?.files || []) {
      const uri = joinAssetPath(metadata.basePath, categoryData.path || `${category}/`, record.name);
      const type = normalizeLibraryType(category, record.type, record.name);
      const previewUri = record.preview?.uri || record.previewUri || record.thumbnail || "";
      items.push({
        id: stableLibraryUuid(`bundled:${uri}`),
        assetId: `bundled:${uri}`,
        name: String(record.name || "Bundled asset"),
        type,
        source: { kind: "bundled", uri },
        preview: previewUri ? {
          uri: previewUri,
          directUri: previewUri,
          width: Number(record.preview?.width) || undefined,
          height: Number(record.preview?.height) || undefined,
        } : null,
        mimeType: String(record.type || "application/octet-stream"),
        ...dimensions(record.size),
        byteSize: Number(record.byteSize) || 0,
        duration: Number(record.duration) || undefined,
        tags: Array.isArray(record.tags) ? [...record.tags] : [],
        collections: [`widgets:${type}`],
        availability: "Online",
        excerpt: type === "text" ? cleanExcerpt(record.excerpt || record.text) : "",
        metadata: { bundledCategory: category },
      });
    }
  }
  return items;
}

export function adaptLocalLibraryManifest(manifest = {}) {
  return Object.values(manifest.items || {}).map((item) => {
    const refs = Array.isArray(item.assetRefs) ? item.assetRefs : [];
    const sourceRef = refs.find((ref) => ["source", "render", "package", "audio"].includes(ref.role));
    const previewRef = refs.find((ref) => ref.role === "thumbnail" || ref.role === "preview");
    const asset = sourceRef ? manifest.assets?.[sourceRef.assetId] : null;
    const previewAsset = previewRef ? manifest.assets?.[previewRef.assetId] : null;
    const externalSource = item.source ? normalizeAssetSource(item.source) : null;
    const source = asset
      ? normalizeAssetSource(asset.source, asset.path)
      : externalSource || normalizeAssetSource(null);
    const local = !!asset;
    const online = externalSource && ["bundled", "remote"].includes(externalSource.kind);
    return {
      id: item.id,
      assetId: sourceRef?.assetId || null,
      previewAssetId: previewRef?.assetId || null,
      name: String(item.label || asset?.originalFilename || "Library item"),
      type: normalizeLibraryType(item.type, asset?.mimeType, asset?.originalFilename),
      source,
      preview: previewAsset ? {
        uri: previewAsset.source?.uri || previewAsset.path,
        width: previewAsset.width,
        height: previewAsset.height,
        assetId: previewAsset.id,
      } : null,
      mimeType: asset?.mimeType || item.mimeType || "application/octet-stream",
      width: Number(asset?.width || item.width) || undefined,
      height: Number(asset?.height || item.height) || undefined,
      duration: Number(asset?.duration || item.duration) || undefined,
      byteSize: Number(asset?.size || item.byteSize) || 0,
      sha256: asset?.sha256 || null,
      tags: Array.isArray(item.tags) ? [...item.tags] : [],
      collections: Array.isArray(item.collectionIds) ? [...item.collectionIds] : [],
      availability: local && online ? "Both" : local ? "Local" : online ? "Online" : "Missing",
      excerpt: normalizeLibraryType(item.type, asset?.mimeType, asset?.originalFilename) === "text"
        ? cleanExcerpt(item.excerpt || item.extensions?.widgets?.record?.text || item.extensions?.widgets?.record?.content)
        : "",
      revision: item.revision,
      updatedAt: item.updatedAt,
      extensions: item.extensions || {},
    };
  });
}

export function mergeCatalogItems(...catalogs) {
  const output = new Map();
  catalogs.flat().forEach((item) => {
    const key = item.sha256 || `${item.source?.kind}:${item.source?.uri}` || item.id;
    const existing = output.get(key);
    if (!existing) output.set(key, item);
    else output.set(key, {
      ...existing,
      ...item,
      availability: existing.availability === item.availability ? item.availability : "Both",
      tags: [...new Set([...(existing.tags || []), ...(item.tags || [])])],
      collections: [...new Set([...(existing.collections || []), ...(item.collections || [])])],
    });
  });
  return [...output.values()];
}
