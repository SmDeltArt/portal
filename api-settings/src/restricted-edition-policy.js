/**
 * SmΔrt API Settings — restricted edition policy (BYOG / BYOK only).
 *
 * Loaded before every other API Settings script. The execution mode is a
 * constant of this edition: it is never read from a radio button, browser
 * storage, an imported file, a Vault backup or a URL parameter.
 *
 * The professional Secure Proxy, Local Proxy, proxy tokens, proxy-session
 * messages and developer activation do not exist here. A network guard
 * rejects any request that targets a managed professional endpoint, so a
 * failing personal provider produces a diagnostic and never a silent retry
 * through a professional service.
 */
(function (global) {
  "use strict";

  if (global.SMART_API_SETTINGS_EDITION) return;

  const EDITION_ID = "restricted-byok";
  const PROVIDER_MODE = "byok";

  const SETTINGS_KEYS = [
    "smdeltartApiSettings",
    "cadAiApiSettings",
    "smartApiSettings",
    "smdeltartPreferences",
    ...["smartCodingPortalLinkedApiPreferences"],
  ];
  // Session records that carry a managed-proxy credential for the host application.
  const PROXY_SESSION_KEYS = ["smartCodingPortalProxySessionV1"];
  const DEV_SESSION_KEYS = ["smdeltartDevUi", "smdeltartDevUiReset"];
  const PROXY_FIELDS = ["smrtProxyToken", "proxyBaseUrl"];
  const MANAGED_HOST =
    /(^|\.)(caddeltai\.com|smdeltart\.com)$|^[a-z0-9-]*caddeltai[a-z0-9-]*\.vercel\.app$/i;
  const MANAGED_ROUTE =
    /\/api\/(openai-chat|openai-image|openai-stt|openai-tts|moonshot-chat|elevenlabs-tts|elevenlabs-sound|elevenlabs-sound-effects|ai-health|ai-proxy|cloudinary-signature|cloudinary-assets|cloudinary-metadata|source-metadata)(?:[/?#]|$)/i;
  const MAX_BLOCKED_LOG = 50;

  const blocked = [];

  class RestrictedEditionError extends Error {
    constructor(message, detail) {
      super(message);
      this.name = "RestrictedEditionError";
      this.code = "RESTRICTED_EDITION_MANAGED_SERVICE_BLOCKED";
      this.detail = detail || "";
    }
  }

  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function isTruthyFlag(value) {
    return value === true || value === "true";
  }

  function declaresManagedMode(settings) {
    if (!isPlainObject(settings)) return false;
    const modes = [settings.providerMode, settings.normalized?.providerMode];
    return (
      modes.some((mode) =>
        ["proxy", "localproxy"].includes(String(mode || "").toLowerCase()),
      ) ||
      isTruthyFlag(settings.modeProxy) ||
      isTruthyFlag(settings.modeLocalProxy)
    );
  }

  // Returns a sanitized copy; the input is never mutated.
  function sanitizeSettings(settings) {
    if (!isPlainObject(settings)) return settings;
    const clean = { ...settings };
    PROXY_FIELDS.forEach((field) => delete clean[field]);
    clean.providerMode = PROVIDER_MODE;
    clean.modeByok = true;
    clean.modeProxy = false;
    clean.modeLocalProxy = false;
    clean.modeBrowser = false;
    clean.proxyTokenPresent = false;
    if ("enableFallback" in clean) clean.enableFallback = false;
    if (isPlainObject(clean.normalized)) {
      clean.normalized = {
        ...clean.normalized,
        providerMode: PROVIDER_MODE,
        proxyBaseUrl: "",
        proxyTokenPresent: false,
      };
    }
    return clean;
  }

  // Imports that declare a managed mode are rejected as a whole.
  function inspectImport(settings) {
    if (!isPlainObject(settings)) {
      return { accepted: false, reason: "The file does not contain a settings object." };
    }
    if (declaresManagedMode(settings)) {
      return {
        accepted: false,
        reason:
          "This backup uses Secure Proxy or Local Proxy mode, which this edition does not support. Re-export it from a BYOG / BYOK configuration.",
      };
    }
    return { accepted: true, settings: sanitizeSettings(settings) };
  }

  function rewriteStoredSettings(storage, nativeSetItem) {
    SETTINGS_KEYS.forEach((key) => {
      try {
        const raw = storage.getItem(key);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!isPlainObject(parsed)) return;
        const next = JSON.stringify(sanitizeSettings(parsed));
        if (next !== raw) nativeSetItem.call(storage, key, next);
      } catch (_) {
        /* unreadable or unavailable storage: leave it untouched */
      }
    });
  }

  // Removes only proxy fields from the settings records. Other personal
  // settings, the encrypted Vault and unrelated keys are never touched.
  function migrateStoredSettings() {
    const nativeSetItem = global.Storage?.prototype?.setItem;
    if (!nativeSetItem) return;
    [global.localStorage, global.sessionStorage].forEach((storage) => {
      try {
        if (storage) rewriteStoredSettings(storage, nativeSetItem);
      } catch (_) {
        /* storage blocked */
      }
    });
    try {
      DEV_SESSION_KEYS.concat(PROXY_SESSION_KEYS).forEach((key) =>
        global.sessionStorage?.removeItem(key),
      );
    } catch (_) {
      /* storage blocked */
    }
  }

  function installStorageGuard() {
    const proto = global.Storage?.prototype;
    const nativeSetItem = proto?.setItem;
    if (!nativeSetItem) return;
    proto.setItem = function guardedSetItem(key, value) {
      if (SETTINGS_KEYS.includes(String(key))) {
        try {
          const parsed = JSON.parse(value);
          if (isPlainObject(parsed)) {
            return nativeSetItem.call(this, key, JSON.stringify(sanitizeSettings(parsed)));
          }
        } catch (_) {
          /* not JSON: store unchanged */
        }
      }
      return nativeSetItem.call(this, key, value);
    };
  }

  function headerNames(headers) {
    const names = [];
    if (!headers) return names;
    try {
      if (Array.isArray(headers)) {
        headers.forEach((pair) => names.push(String(pair?.[0]).toLowerCase()));
      } else if (typeof headers.forEach === "function") {
        headers.forEach((_value, name) => names.push(String(name).toLowerCase()));
      } else {
        Object.keys(headers).forEach((name) => names.push(name.toLowerCase()));
      }
    } catch (_) {
      /* ignore malformed headers */
    }
    return names;
  }

  function describeManagedTarget(input, init) {
    let raw = "";
    let requestHeaders = null;
    if (typeof input === "string") raw = input;
    else if (input && typeof input.href === "string") raw = input.href;
    else if (input && typeof input.url === "string") {
      raw = input.url;
      requestHeaders = input.headers;
    }
    if (!raw) return "";
    let url;
    try {
      url = new URL(raw, global.location?.href);
    } catch (_) {
      return "";
    }
    if (MANAGED_HOST.test(url.hostname)) return url.origin + url.pathname;
    if (MANAGED_ROUTE.test(url.pathname)) return url.pathname;
    const names = headerNames(init?.headers).concat(headerNames(requestHeaders));
    if (names.includes("x-smrt-token")) return "x-smrt-token header";
    return "";
  }

  function block(kind, target) {
    const message =
      "Blocked: this edition uses your own provider keys or local models only. " +
      "Managed professional services are not available.";
    if (blocked.length >= MAX_BLOCKED_LOG) blocked.shift();
    blocked.push({ kind, target, at: Date.now() });
    try {
      console.warn(`[restricted-edition] ${kind} blocked: ${target}`);
      global.dispatchEvent?.(
        new CustomEvent("smart-api-settings:managed-request-blocked", {
          detail: { kind, target },
        }),
      );
    } catch (_) {
      /* diagnostics must never throw */
    }
    return new RestrictedEditionError(message, target);
  }

  function installNetworkGuard() {
    if (typeof global.fetch === "function") {
      const nativeFetch = global.fetch.bind(global);
      global.fetch = function guardedFetch(input, init) {
        const target = describeManagedTarget(input, init);
        if (target) return Promise.reject(block("fetch", target));
        return nativeFetch(input, init);
      };
    }

    const xhr = global.XMLHttpRequest?.prototype;
    if (xhr?.open) {
      const nativeOpen = xhr.open;
      xhr.open = function guardedOpen(method, url, ...rest) {
        const target = describeManagedTarget(url);
        if (target) throw block("xhr", target);
        return nativeOpen.call(this, method, url, ...rest);
      };
    }

    if (typeof global.navigator?.sendBeacon === "function") {
      const nativeBeacon = global.navigator.sendBeacon.bind(global.navigator);
      global.navigator.sendBeacon = function guardedBeacon(url, data) {
        const target = describeManagedTarget(url);
        if (target) {
          block("beacon", target);
          return false;
        }
        return nativeBeacon(url, data);
      };
    }

    ["WebSocket", "EventSource"].forEach((name) => {
      const Native = global[name];
      if (typeof Native !== "function") return;
      global[name] = new Proxy(Native, {
        construct(target, args, newTarget) {
          const blockedTarget = describeManagedTarget(String(args[0] || ""));
          if (blockedTarget) throw block(name.toLowerCase(), blockedTarget);
          return Reflect.construct(target, args, newTarget);
        },
      });
    });
  }

  const policy = Object.freeze({
    id: EDITION_ID,
    providerMode: PROVIDER_MODE,
    executionModeLabel: "BYOG / BYOK",
    managedProxy: false,
    localProxy: false,
    developerTools: false,
    externalFallback: false,
    sanitizeSettings,
    inspectImport,
    migrateStoredSettings,
    describeManagedTarget,
    RestrictedEditionError,
    get blockedRequests() {
      return blocked.slice();
    },
  });

  Object.defineProperty(global, "SMART_API_SETTINGS_EDITION", {
    value: policy,
    writable: false,
    configurable: false,
    enumerable: true,
  });

  installStorageGuard();
  installNetworkGuard();
  migrateStoredSettings();
  global.document?.documentElement?.setAttribute("data-api-edition", EDITION_ID);
})(window);
