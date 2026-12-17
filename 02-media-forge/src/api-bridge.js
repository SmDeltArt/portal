/**
 * SmΔrt Media Forge — API Bridge
 * Reads API keys saved by api-settings (smdeltart/cadAiApiSettings localStorage)
 * and exposes a simple interface for the rest of the app.
 *
 * Storage keys (in priority order):
 *   1. mediaForgeApiSettings  — app-specific override saved here
 *   2. smdeltartApiSettings   — saved by api-settings.js
 *   3. cadAiApiSettings       — legacy key (backward compat)
 *   4. smartApiSettings       — SVG editor compat key
 */

const STORAGE_KEY = "mediaForgeApiSettings";
const SHARED_KEYS = [
  "smdeltartApiSettings",
  "cadAiApiSettings",
  "smartApiSettings",
];

// ── Read ──────────────────────────────────────────────────────────────────────

/** Return the merged settings object (local override on top of shared keys). */
function loadSettings() {
  // Try app-specific key first (local save)
  const local = _tryParse(localStorage.getItem(STORAGE_KEY));
  if (local) return local;

  // Fall through to shared keys written by api-settings
  for (const key of SHARED_KEYS) {
    const shared = _tryParse(localStorage.getItem(key));
    if (shared) return shared;
  }
  return null;
}

/**
 * Get an API key for a specific field/provider.
 * @param {string} fieldId  — matches input IDs used in api-settings.html
 *   Common values: "paidTextApiKey", "paidImageApiKey", "freeTextApiKey"
 * @returns {string|null}
 */
export function getApiKey(fieldId) {
  const s = loadSettings();
  return (s && s[fieldId]) || null;
}

/**
 * Get the selected provider for a category.
 * @param {"paidTextApi"|"paidImageApi"|"freeTextApi"} selectId
 * @returns {string|null}
 */
export function getProvider(selectId) {
  const s = loadSettings();
  return (s && s[selectId]) || null;
}

/** Return the full settings object or null. */
export function getAllSettings() {
  return loadSettings();
}

// ── Write (local save) ────────────────────────────────────────────────────────

/**
 * Save a partial settings patch to the Media Forge local key.
 * Only fields explicitly passed are overwritten.
 * @param {Object} patch  e.g. { paidTextApiKey: "sk-...", paidTextApi: "openai" }
 */
export function saveLocalSettings(patch) {
  const existing = _tryParse(localStorage.getItem(STORAGE_KEY)) || {};
  const merged = {
    ...existing,
    ...patch,
    _savedBy: "media-forge",
    _ts: Date.now(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  console.log("💾 Media Forge: API settings saved locally");
}

/** Clear the Media Forge local override (falls back to shared keys). */
export function clearLocalSettings() {
  localStorage.removeItem(STORAGE_KEY);
  console.log("🗑️ Media Forge: local API override cleared");
}

// ── Status helpers ────────────────────────────────────────────────────────────

/**
 * Check connectivity / key presence.
 * Returns { hasTextKey, hasImageKey, provider, source }
 */
export function getBridgeStatus() {
  const s = loadSettings();
  if (!s)
    return {
      hasTextKey: false,
      hasImageKey: false,
      provider: null,
      source: null,
    };

  const source = localStorage.getItem(STORAGE_KEY) ? "local" : "shared";
  return {
    hasTextKey: !!(s.paidTextApiKey || s.freeTextApiKey),
    hasImageKey: !!s.paidImageApiKey,
    provider: s.paidTextApi || s.freeTextApi || null,
    source,
  };
}

/**
 * Returns an HTML badge string showing the current chat or image provider.
 * @param {"text"|"image"} type
 * @returns {string} HTML span (empty string if no provider)
 */
export function getModelBadgeHTML(type = "text") {
  const s = loadSettings();
  if (!s) return "";
  const provider =
    (type === "image" ? s.paidImageApi : s.paidTextApi) ||
    (type === "image" ? s.freeImageApi : s.freeTextApi) ||
    null;
  if (!provider || provider === "websim") return "";
  const palette = {
    openai: "#10a37f",
    "openai-dalle": "#10a37f",
    anthropic: "#d4a76a",
    groq: "#f55036",
    gemini: "#4285f4",
    pollinations: "#9333ea",
  };
  const color = palette[provider] || "#6366f1";
  const icon = type === "image" ? "🖼" : "💬";

  // Map each provider to the HTML select ID that stores its model choice
  const modelKeyMap = {
    // text providers
    openai: "openaiTextModel",
    ollama: "ollamaModel",
    deepseek: "deepseekCloudModel",
    // image providers
    "openai-dalle": "openaiImageModel",
    "ollama-vision": "ollamaVisionModel",
  };
  const s = loadSettings();
  const modelKey = modelKeyMap[provider];
  const model = (s && modelKey && s[modelKey]) || "";
  const label = model ? `${provider} / ${model}` : provider;
  return `<span style="display:inline-flex;align-items:center;gap:3px;font-size:10px;padding:1px 6px;background:${color}22;border:1px solid ${color}66;border-radius:10px;color:${color};font-weight:500;margin-left:6px">${icon} ${label}</span>`;
}

// ── Private ───────────────────────────────────────────────────────────────────

function _tryParse(str) {
  try {
    return str ? JSON.parse(str) : null;
  } catch {
    return null;
  }
}
