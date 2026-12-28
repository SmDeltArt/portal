function readStorage(storage, key) {
  if (!storage) return '';
  try {
    return storage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeStorage(storage, key, value) {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

const SESSION_API_BASE_KEY = 'SMRT_API_BASE_URL';
const SESSION_PROXY_TOKEN_KEYS = ['smrt-proxy-token', 'SMRT_PROXY_TOKEN'];
const MODEL_ROLES = ['chat', 'image', 'tts', 'stt'];
let bridgedModels = {};

export function getProxyToken() {
  const session = typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  return SESSION_PROXY_TOKEN_KEYS.map(key => readStorage(session, key)).find(Boolean)?.trim() || '';
}

export function getApiBaseUrl() {
  return (
    readStorage(typeof sessionStorage !== 'undefined' ? sessionStorage : null, SESSION_API_BASE_KEY) ||
    readStorage(typeof sessionStorage !== 'undefined' ? sessionStorage : null, 'smrt-api-base-url') ||
    // Keep the existing local development override working. Parent settings always
    // take the session-storage path above and the proxy token is never read here.
    readStorage(typeof localStorage !== 'undefined' ? localStorage : null, 'SMRT_API_BASE_URL') ||
    readStorage(typeof localStorage !== 'undefined' ? localStorage : null, 'smrt-api-base-url') ||
    ''
  ).trim().replace(/\/$/, '');
}

export function apiUrl(path) {
  const base = getApiBaseUrl();
  return base ? base + path : path;
}

export function getBridgedModels() {
  return { ...bridgedModels };
}

function normalizeApiBaseUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const parsed = new URL(value.trim(), location.origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.href.replace(/\/$/, '');
  } catch {
    return '';
  }
}

function mergeBridgedModels(models) {
  if (!models || typeof models !== 'object' || Array.isArray(models)) return;
  MODEL_ROLES.forEach(role => {
    if (!Array.isArray(models[role])) return;
    const values = models[role].filter(value => typeof value === 'string' && value.trim());
    if (values.length) bridgedModels[role] = [...values];
  });
}

function publishStatus(message) {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  window.dispatchEvent(new CustomEvent('media-forge:ai-status', {
    detail: { message },
  }));
}

function handleAPISettingsMessage(event) {
  const payload = event?.data;
  if (!payload || payload.type !== 'media-forge:api-settings' || payload.source !== 'media-forge') return false;

  if (typeof location !== 'undefined' && event.origin && event.origin !== location.origin) return false;
  if (typeof window !== 'undefined' && window.parent !== window && event.source && event.source !== window.parent) return false;

  const baseUrl = normalizeApiBaseUrl(payload.apiBaseUrl);
  if (baseUrl) writeStorage(typeof sessionStorage !== 'undefined' ? sessionStorage : null, SESSION_API_BASE_KEY, baseUrl);
  if (typeof payload.proxyToken === 'string' && payload.proxyToken.trim()) {
    writeStorage(typeof sessionStorage !== 'undefined' ? sessionStorage : null, 'smrt-proxy-token', payload.proxyToken.trim());
  }
  mergeBridgedModels(payload.models);

  publishStatus('API bridge connected');
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('media-forge:api-settings-applied', {
      detail: { apiBaseUrl: baseUrl || getApiBaseUrl(), models: getBridgedModels() },
    }));
  }
  return true;
}

if (typeof window !== 'undefined') {
  window.addEventListener('message', handleAPISettingsMessage);
}

export function requestAPISettings() {
  if (typeof window === 'undefined' || !window.parent?.postMessage) return;
  // Parent Media Forge should answer mf-smil-studio:request-api-settings with
  // media-forge:api-settings. This child keeps direct API fetch as the main mode.
  window.parent.postMessage({
    type: 'mf-smil-studio:request-api-settings',
    source: 'mf-smil-studio',
  }, location.origin);
}
