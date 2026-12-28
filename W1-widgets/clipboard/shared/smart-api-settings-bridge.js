/**
 * SmΔrt Widgets — common API Settings bridge
 *
 * One compatibility and security boundary for widgets applications:
 * - merges current and legacy API Settings storage schemas;
 * - accepts settings from the standalone cross-origin API Settings iframe;
 * - keeps the secure proxy token in sessionStorage only;
 * - exposes normalized provider/model, proxy, badge, and subscription helpers.
 */
(function installSmartApiSettingsBridge(global) {
  "use strict";

  if (global.SmartApiSettingsBridge) return;

  const PERSISTENT_KEYS = [
    "smart_api_settings",
    "smartApiSettings",
    "smdeltartApiSettings",
    "cadAiApiSettings",
  ];
  const SESSION_KEY = "cadAiApiSettings";
  const PRIVACY_STORAGE_KEYS = [
    ...PERSISTENT_KEYS,
    "smdeltartPreferences",
    "ai-api-settings",
    "smdeltartSmartSettings",
    "streamingStudioConfig",
  ];
  const PRIVATE_VOICE_FIELDS = new Set([
    "elevenlabsvoice",
    "elevenlabsvoiceid",
    "elevenlabscustomvoiceid",
    "elevenlabsvoicelist",
    "elevenlabsvoices",
    "defaultvoiceid",
    "voiceid",
  ]);
  const CHANGE_EVENT = "smrt-api-settings-changed";
  const TRUSTED_API_ORIGINS = new Set([
    "https://portal.smdeltart.com",
    "https://portal.smdeltart.com",
    "https://portal.smdeltart.com",
  ]);
  const KEYLESS_PROVIDERS = new Set([
    "browser",
    "ollama",
    "pollinations",
    "sambanova",
    "websim",
  ]);
  const MODEL_FIELDS = {
    anthropic: ["anthropicTextModel"],
    deepseek: ["deepseekModel", "deepseekTextModel"],
    google: ["googleTextModel", "geminiTextModel"],
    gemini: ["geminiTextModel", "googleTextModel"],
    groq: ["groqTextModel"],
    mistral: ["mistralTextModel", "mistralModel"],
    moonshot: ["kimiTextModel", "moonshotTextModel", "moonshotModel", "kimiModel"],
    ollama: ["ollamaModel"],
    openai: ["openaiTextModel"],
    openrouter: ["openrouterTextModel", "openrouterModel"],
    xai: ["xaiTextModel", "xaiModel"],
  };
  const DEFAULT_MODELS = {
    anthropic: "claude-3-5-sonnet-20241022",
    deepseek: "deepseek-chat",
    gemini: "gemini-2.0-flash",
    google: "gemini-2.0-flash",
    groq: "llama-3.3-70b-versatile",
    mistral: "mistral-small-latest",
    moonshot: "kimi-k3.1-pro",
    ollama: "llama3.2",
    openai: "gpt-4o",
    openrouter: "openai/gpt-4o-mini",
    xai: "grok-2-latest",
  };
  const OPENAI_MODEL_ALIASES = new Map([
    ["gpt-5.6 sol", "gpt-5.6-sol"],
    ["gpt-5.6-sol", "gpt-5.6-sol"],
    ["gpt-5.6 luna", "gpt-5.6-luna"],
    ["gpt-5.6-luna", "gpt-5.6-luna"],
  ]);

  function parseStorage(storage, key) {
    try {
      const value = JSON.parse(storage.getItem(key) || "null");
      return value && typeof value === "object" ? value : null;
    } catch (_) {
      return null;
    }
  }

  function assignNonEmpty(target, source) {
    if (!source || typeof source !== "object") return target;
    for (const [key, value] of Object.entries(source)) {
      target[key] = value;
    }
    return target;
  }

  function looksLikePrivateVoiceId(value) {
    return typeof value === "string" && value.length >= 12 && value.length <= 80 &&
      /^[A-Za-z0-9_-]+$/.test(value) && value !== "server-default";
  }

  function sanitizePrivateVoiceData(value, path = []) {
    if (Array.isArray(value)) {
      return value.map((entry, index) => sanitizePrivateVoiceData(entry, [...path, index]));
    }
    if (!value || typeof value !== "object") return value;
    const clean = {};
    const provider = String(value.provider || value.ttsProvider || "").toLowerCase();
    for (const [key, entry] of Object.entries(value)) {
      const normalized = key.replace(/[^a-z0-9]/gi, "").toLowerCase();
      if (PRIVATE_VOICE_FIELDS.has(normalized)) continue;
      if (key === "voiceAlias" && entry !== "" && entry !== "server-default") continue;
      if (
        key === "voice" &&
        looksLikePrivateVoiceId(entry) &&
        (provider.includes("elevenlabs") || /(tts|text|effect|vignette|active|package|streamingstudioconfig)/i.test(path.join(".")))
      ) continue;
      clean[key] = sanitizePrivateVoiceData(entry, [...path, key]);
    }
    if (clean.tts?.provider === "elevenlabs" && clean.tts.voice !== "server-default") {
      delete clean.tts.voice;
    }
    return clean;
  }

  function migratePrivateVoiceStorage() {
    const report = [];
    for (const [name, storage] of [["localStorage", localStorage], ["sessionStorage", sessionStorage]]) {
      for (const key of PRIVACY_STORAGE_KEYS) {
        try {
          const parsed = parseStorage(storage, key);
          if (!parsed) continue;
          const before = JSON.stringify(parsed);
          const clean = sanitizePrivateVoiceData(parsed);
          const after = JSON.stringify(clean);
          if (before !== after) {
            storage.setItem(key, after);
            report.push({ storage: name, key });
          }
        } catch (_) {}
      }
    }
    return report;
  }

  function withoutProxyToken(settings) { return global.SMART_API_SETTINGS_EDITION.sanitizeSettings(settings); }

  function purgePersistedProxyTokens() {
    for (const key of PERSISTENT_KEYS) {
      try {
        const settings = parseStorage(localStorage, key);
        if (!settings || !("smrtProxyToken" in settings)) continue;
        localStorage.setItem(
          key,
          JSON.stringify(withoutProxyToken(settings)),
        );
      } catch (_) {}
    }
  }

  function getSettings() {
    const merged = {};
    for (const key of PERSISTENT_KEYS) {
      assignNonEmpty(merged, sanitizePrivateVoiceData(parseStorage(localStorage, key)));
    }
    assignNonEmpty(merged, sanitizePrivateVoiceData(parseStorage(sessionStorage, SESSION_KEY)));
    return global.SMART_API_SETTINGS_EDITION.sanitizeSettings(merged);
  }

  function savePersistentSettings(patch) {
    if (!patch || typeof patch !== "object") return getSettings();
    const cleanPatch = sanitizePrivateVoiceData(withoutProxyToken(patch));
    for (const key of [
      "smartApiSettings",
      "smdeltartApiSettings",
      "cadAiApiSettings",
    ]) {
      try {
        const current = parseStorage(localStorage, key) || {};
        localStorage.setItem(
          key,
          JSON.stringify(assignNonEmpty(current, cleanPatch)),
        );
      } catch (_) {}
    }
    const session = parseStorage(sessionStorage, SESSION_KEY) || {};
    assignNonEmpty(session, cleanPatch);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (_) {}
    notify("settings-saved");
    return getSettings();
  }

  function getProviderMode() { return "byok"; }

  function normalizeProvider(provider) {
    const value = String(provider || "")
      .trim()
      .toLowerCase()
      .replace(/-(text|chat)$/, "");
    if (value === "kimi" || value === "kimi-k3") return "moonshot";
    if (value === "google-gemini") return "google";
    return value;
  }

  function firstValue(settings, fields) {
    for (const field of fields || []) {
      const value = settings[field];
      if (value !== "" && value !== null && value !== undefined) return value;
    }
    return "";
  }

  function normalizeConfiguredModel(provider, model) {
    if (typeof model !== "string") return model || "";
    const value = model.trim();
    return provider === "openai"
      ? OPENAI_MODEL_ALIASES.get(value.toLowerCase()) || value
      : value;
  }

  function getTextConfig(settings = getSettings()) {
    const mode = getProviderMode(settings);
    if (mode === "browser") {
      return {
        mode,
        tier: "browser",
        provider: "browser",
        model: "",
        apiKey: "",
        configured: true,
      };
    }

    const tier =
      settings.activeTextProvider ||
      (settings.paidTextApiRadio
        ? "paid"
        : settings.freeTextApiRadio
          ? "free"
          : settings.websimApiRadio
            ? "websim"
            : settings.paidTextApi
              ? "paid"
              : settings.freeTextApi
                ? "free"
                : "");
    let provider = "";
    let apiKey = "";
    if (tier === "paid") {
      provider = settings.paidTextApi;
      apiKey = settings.paidTextApiKey || "";
    } else if (tier === "free") {
      provider = settings.freeTextApi;
      apiKey = settings.freeTextApiKey || "";
    } else if (tier === "websim") {
      provider = "websim";
    } else {
      provider = settings.textProvider || settings.provider || "";
      apiKey =
        settings[`${provider}ApiKey`] ||
        settings[`${provider}Key`] ||
        settings.apiKey ||
        "";
    }

    provider = normalizeProvider(provider);
    const selectedModel =
      firstValue(settings, MODEL_FIELDS[provider]) ||
      settings.model ||
      DEFAULT_MODELS[provider] ||
      "";
    const model = normalizeConfiguredModel(provider, selectedModel);
    const proxyToken = String(settings.smrtProxyToken || "").trim();
    const configured =
      mode === "proxy"
        ? proxyToken.length >= 16
        : Boolean(apiKey) || KEYLESS_PROVIDERS.has(provider);

    return {
      mode,
      tier: tier || "legacy",
      provider,
      model,
      apiKey,
      configured,
      proxyTokenPresent: proxyToken.length >= 16,
    };
  }

  function providerLabel(provider) {
    const labels = {
      anthropic: "Anthropic",
      browser: "Browser",
      deepseek: "DeepSeek",
      google: "Google",
      gemini: "Google",
      groq: "Groq",
      mistral: "Mistral",
      moonshot: "Kimi",
      ollama: "Ollama",
      openai: "OpenAI",
      openrouter: "OpenRouter",
      xai: "xAI",
    };
    return labels[provider] || provider || "Not configured";
  }

  function badge(settings = getSettings()) {
    const config = getTextConfig(settings);
    const modeLabel =
      config.mode === "proxy"
        ? "Proxy"
        : config.mode === "browser"
          ? "Browser"
          : "BYOG";
    const provider = providerLabel(config.provider);
    const model = config.model ? ` · ${config.model}` : "";
    return {
      ...config,
      label: `${modeLabel} · ${provider}${model}`,
      kind: config.configured ? "ok" : config.provider ? "warn" : "off",
      title:
        config.mode === "proxy" && !config.proxyTokenPresent
          ? `${provider}${model} selected; secure proxy session is not connected`
          : `${provider}${model} · ${modeLabel}`,
    };
  }

  function getAppContext() {
    const hostname = String(global.location?.hostname || "").toLowerCase();
    const pathname = String(global.location?.pathname || "").toLowerCase();
    if (
      hostname.startsWith("studio.") ||
      hostname.startsWith("studio-") ||
      pathname.includes("/studio/")
    ) {
      return "studio";
    }
    if (
      hostname.startsWith("portal.") ||
      hostname.startsWith("portal-") ||
      pathname.includes("/portal/") ||
      pathname.includes("/release/portal/")
    ) {
      return "portal";
    }
    return "widgets";
  }

  function currentUrl() {
    try {
      return new URL(
        global.location?.href ||
          `${global.location?.origin || "http://localhost"}${
            global.location?.pathname || "/"
          }`,
      );
    } catch (_) {
      return new URL("http://localhost/");
    }
  }

  function widgetsRootUrl() {
    const url = currentUrl();
    const marker = "/W1-widgets/";
    const markerIndex = url.pathname.toLowerCase().indexOf(marker);
    if (markerIndex >= 0) {
      url.pathname = url.pathname.slice(0, markerIndex + marker.length);
    } else {
      url.pathname = "/";
    }
    url.search = "";
    url.hash = "";
    return url;
  }

  function getApiSettingsTarget() { return new URL("/00-api-settings/", location.origin).href; }
  function openApiSettings() { return window.PortalApiSettings.open(); }

  function getProxyConfig() { return {baseUrl:"",token:""}; }
  function proxyUrl() { throw new Error("Managed proxy unavailable in Portal"); }
  function proxyHeaders() { throw new Error("Managed proxy unavailable in Portal"); }

  function isTrustedOrigin(origin) { return origin === global.location.origin; }

  function isApiSettingsWindow(source) {
    if (!source) return false;
    for (const frame of global.document?.querySelectorAll?.('iframe') || []) {
      if (frame.contentWindow !== source) continue;
      try {
        const url = new URL(frame.getAttribute('src') || frame.src, global.location.href);
        if (url.origin === global.location.origin && url.pathname === '/00-api-settings/') return true;
      } catch (_) { return false; }
    }
    return false;
  }

  function notify(action) {
    global.dispatchEvent(
      new CustomEvent(CHANGE_EVENT, {
        detail: { action, settings: getSettings(), badge: badge() },
      }),
    );
  }

  function receiveMessage(event) {
    const message = event?.data;
    if (
      !message ||
      message.type !== "smart-widget" ||
      !isTrustedOrigin(event.origin) ||
      !isApiSettingsWindow(event.source)
    ) {
      return;
    }

    if (message.action === "api-settings-privacy-reset-request") {
      const version = Number(message.data?.version || 0);
      if (version !== 1) return;
      const report = migratePrivateVoiceStorage();
      notify("privacy-reset");
      event.source?.postMessage(
        {
          type: "smart-widget",
          action: "api-settings-privacy-reset-complete",
          data: {
            version,
            requestId: message.data?.requestId || "",
            origin: global.location.origin,
            clearedStores: report.length,
          },
        },
        event.origin,
      );
      return;
    }

    if (
      message.action === "settings-saved" ||
      message.action === "api-settings-saved"
    ) {
      savePersistentSettings(sanitizePrivateVoiceData(message.data || {}));
      return;
    }

    // Proxy session messages are intentionally unsupported.
  }

  function subscribe(callback) {
    if (typeof callback !== "function") return () => {};
    const onChange = (event) => callback(event.detail || {});
    const onStorage = (event) => {
      if (PERSISTENT_KEYS.includes(event.key)) {
        callback({ action: "storage", settings: getSettings(), badge: badge() });
      }
    };
    global.addEventListener(CHANGE_EVENT, onChange);
    global.addEventListener("storage", onStorage);
    return () => {
      global.removeEventListener(CHANGE_EVENT, onChange);
      global.removeEventListener("storage", onStorage);
    };
  }

  purgePersistedProxyTokens();
  migratePrivateVoiceStorage();
  global.addEventListener("message", receiveMessage);

  global.SmartApiSettingsBridge = Object.freeze({
    badge,
    getApiSettingsTarget,
    getAppContext,
    getProviderMode,
    getProxyConfig,
    getSettings,
    getTextConfig,
    isTrustedOrigin,
    openApiSettings,
    providerLabel,
    proxyHeaders,
    proxyUrl,
    savePersistentSettings,
    sanitizePrivateVoiceData,
    migratePrivateVoiceStorage,
    subscribe,
  });
})(window);
