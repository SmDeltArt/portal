export const API_PROVIDER_MODEL_CONTRACT_VERSION = 1;
export const MODEL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const MAX_MODEL_IDS = 5000;
const MAX_MODEL_ID_LENGTH = 256;

export function normalizeProviderModelIds(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const models = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const id = value.trim();
    if (!id || id.length > MAX_MODEL_ID_LENGTH || seen.has(id)) continue;
    seen.add(id);
    models.push(id);
    if (models.length >= MAX_MODEL_IDS) break;
  }
  return models;
}

export function includeSavedProviderModel(models, selected) {
  const ids = normalizeProviderModelIds(models);
  const saved = typeof selected === "string" ? selected.trim() : "";
  return saved && !ids.includes(saved) ? [...ids, saved] : ids;
}

export function createProviderModelCacheEntry(models, ts = Date.now(), source = "provider-api") {
  return {
    contractVersion: API_PROVIDER_MODEL_CONTRACT_VERSION,
    ts,
    source,
    models: normalizeProviderModelIds(models),
  };
}

export function isProviderModelCacheFresh(entry, now = Date.now()) {
  if (!entry || !Array.isArray(entry.models) || !Number.isFinite(entry.ts)) {
    return false;
  }
  const age = now - entry.ts;
  return age >= 0 && age < MODEL_CACHE_TTL_MS;
}
