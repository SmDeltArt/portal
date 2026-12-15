// Source-controlled development opt-in only. Browser storage never chooses a transport.
export const EXPERIMENTAL_MULTIPLAYER = Object.freeze({
  enabled: false,
  endpoint: '',
  approvedOrigins: Object.freeze([]),
});

export function isSecureVercelEndpoint(endpoint, pageProtocol = globalThis.location?.protocol, approvedOrigins = []) {
  if (pageProtocol !== 'https:' || typeof endpoint !== 'string' || !endpoint.trim()) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === 'wss:' && !url.username && !url.password && !url.hash &&
      Array.isArray(approvedOrigins) && approvedOrigins.includes(url.origin);
  } catch { return false; }
}

export function getMultiplayerConfig({
  development = EXPERIMENTAL_MULTIPLAYER,
  pageProtocol = globalThis.location?.protocol,
} = {}) {
  if (development?.enabled === true && isSecureVercelEndpoint(development.endpoint, pageProtocol, development.approvedOrigins)) {
    return {transport:'vercel', endpoint:development.endpoint, development:true, approvedOrigins:[...development.approvedOrigins]};
  }
  return {transport:'websim'};
}
