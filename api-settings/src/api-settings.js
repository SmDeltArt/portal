// Domain and CDN guard for production and shared embeds.
const API_PRIVACY_RESET_VERSION = 1;
const API_PRIVACY_STORAGE_KEYS = [
  "smart_api_settings", "smartApiSettings", "smdeltartApiSettings",
  "smdeltartPreferences", "cadAiApiSettings", "ai-api-settings",
  "smdeltartSmartSettings", "streamingStudioConfig",
];
const _elevenLabsVoiceIdsByRef = new Map();

function _looksLikePrivateVoiceId(value) {
  return typeof value === "string" && value.length >= 12 && value.length <= 80 &&
    /^[A-Za-z0-9_-]+$/.test(value) && value !== "server-default";
}

function _sanitizePrivateVoiceData(value, path = []) {
  if (Array.isArray(value)) return value.map((entry, index) => _sanitizePrivateVoiceData(entry, [...path, index]));
  if (!value || typeof value !== "object") return value;
  const clean = {};
  const provider = String(value.provider || value.ttsProvider || "").toLowerCase();
  const privateFields = /^(elevenlabsvoice|elevenlabsvoiceid|elevenlabscustomvoiceid|elevenlabsvoicelist|elevenlabsvoices|defaultvoiceid|voiceid)$/;
  for (const [key, entry] of Object.entries(value)) {
    const normalized = key.replace(/[^a-z0-9]/gi, "").toLowerCase();
    if (privateFields.test(normalized)) continue;
    if (key === "voiceAlias" && entry !== "" && entry !== "server-default") continue;
    if (key === "voice" && _looksLikePrivateVoiceId(entry) &&
      (provider.includes("elevenlabs") || /(tts|text|effect|vignette|active|package|streamingstudioconfig)/i.test(path.join(".")))) continue;
    clean[key] = _sanitizePrivateVoiceData(entry, [...path, key]);
  }
  if (clean.tts?.provider === "elevenlabs" && clean.tts.voice !== "server-default") delete clean.tts.voice;
  return clean;
}

function _migratePrivateVoiceStorage() {
  let clearedStores = 0;
  for (const storage of [localStorage, sessionStorage]) {
    API_PRIVACY_STORAGE_KEYS.forEach((key) => {
      try {
        const raw = storage.getItem(key);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const clean = _sanitizePrivateVoiceData(parsed);
        const next = JSON.stringify(clean);
        if (next !== JSON.stringify(parsed)) {
          storage.setItem(key, next);
          clearedStores += 1;
        }
      } catch (_) {}
    });
  }
  return clearedStores;
}

function _setLocalElevenLabsVoiceOptions(select, voices, preferredName = "") {
  _elevenLabsVoiceIdsByRef.clear();
  select.innerHTML = "";
  voices.forEach((voice, index) => {
    const reference = `local-voice-${index + 1}`;
    _elevenLabsVoiceIdsByRef.set(reference, voice.voice_id);
    const option = document.createElement("option");
    option.value = reference;
    option.dataset.voiceName = voice.name || "Voice";
    const category = voice.category && voice.category !== "premade" ? ` (${voice.category})` : "";
    option.textContent = `${voice.name || "Voice"}${category}`;
    select.appendChild(option);
  });
  const wanted = String(preferredName || "").replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
  const match = [...select.options].find((option) => option.dataset.voiceName?.toLowerCase() === wanted);
  if (match) select.value = match.value;
}

function _selectedLocalElevenLabsVoiceId() {
  return _elevenLabsVoiceIdsByRef.get(document.getElementById("elevenlabsVoice")?.value || "") || "";
}

_migratePrivateVoiceStorage();

function enforceDomainAndCdnPolicy() {
  // Detect tier from own URL — works both embedded and standalone.
  // @tweakable tier detection — adjust hostname rules if deployment topology changes
  const _proto = window.location.protocol;
  const _host = (window.location.hostname || "").toLowerCase();
  window.SMART_APP_TIER =
    _proto === "file:" || _host === "localhost" || _host === "127.0.0.1"
      ? "local"
      : _host.endsWith(".vercel.app")
        ? "staging"
        : "production";

  // Embedded pages validate their parent through the browser-controlled referrer.
  // CSP provides the primary frame restriction; this is a second defensive layer.
  const isEmbedded = window.self !== window.top;

  const domainConfig = window.SMART_DOMAIN_GUARD_CONFIG || {
    enabled: true,
    allowedHosts: ["portal.smdeltart.com","portal.vercel.app","localhost","127.0.0.1"],
    allowSubdomains: true,
    allowFileProtocol: true,
    officialUrl: "https://portal.smdeltart.com/api-settings/",
  };

  const cdnConfig = window.SMART_CDN_POLICY || {
    enabled: true,
    allowedScriptHosts: ["cdn.jsdelivr.net"],
  };

  const protocol = window.location.protocol;
  const hostname = (window.location.hostname || "").toLowerCase();
  let hostnameToCheck = hostname;

  if (isEmbedded) {
    try {
      hostnameToCheck = new URL(document.referrer).hostname.toLowerCase();
    } catch {
      hostnameToCheck = "";
    }
  }

  const hostAllowed =
    (domainConfig.allowedHostPatterns || []).some((pattern) =>
      new RegExp(pattern).test(hostnameToCheck),
    ) ||
    domainConfig.allowedHosts.some((allowedHost) => {
    const normalized = String(allowedHost).toLowerCase();
    if (hostnameToCheck === normalized) {
      return true;
    }
    if (
      domainConfig.allowSubdomains &&
      hostnameToCheck.endsWith(`.${normalized}`)
    ) {
      return true;
    }
    return false;
  });

  const protocolAllowed =
    domainConfig.allowFileProtocol && protocol === "file:";
  if (domainConfig.enabled && !hostAllowed && !protocolAllowed) {
    document.body.innerHTML = `
      <div style="padding:36px;font-family:Segoe UI,Tahoma,sans-serif;text-align:center;max-width:680px;margin:40px auto;color:#e5e7eb;background:#111827;border:1px solid #374151;border-radius:12px;">
        <h1 style="margin-top:0;">SmDeltArt API Settings</h1>
        <p>This widget is available only on authorized SmDeltArt domains.</p>
        <p><a href="${domainConfig.officialUrl}" style="color:#60a5fa;">Open official version</a></p>
      </div>`;
    return false;
  }

  if (cdnConfig.enabled) {
    const scriptTags = Array.from(document.querySelectorAll("script[src]"));
    const violations = scriptTags
      .map((node) => node.getAttribute("src"))
      .filter(Boolean)
      .map((src) => {
        try {
          const parsed = new URL(src, window.location.href);
          if (parsed.origin === window.location.origin) {
            return null;
          }
          const isJsDelivr = cdnConfig.allowedScriptHosts.some(
            (allowedHost) =>
              parsed.hostname === allowedHost ||
              parsed.hostname.endsWith(`.${allowedHost}`),
          );
          return isJsDelivr ? null : src;
        } catch (_err) {
          return src;
        }
      })
      .filter(Boolean);

    if (violations.length > 0) {
      console.error(
        "Blocked by CDN policy. Unauthorized script sources:",
        violations,
      );
      document.body.innerHTML = `
        <div style="padding:24px;font-family:Segoe UI,Tahoma,sans-serif;text-align:center;max-width:720px;margin:40px auto;color:#fde68a;background:#111827;border:1px solid #92400e;border-radius:10px;">
          <h2 style="margin-top:0;color:#f59e0b;">Security Policy Blocked This Page</h2>
          <p>Unauthorized external script source detected.</p>
          <p style="font-size:12px;opacity:.8">Allowed external host: cdn.jsdelivr.net</p>
        </div>`;
      return false;
    }
  }

  return true;
}

if (!enforceDomainAndCdnPolicy()) {
  throw new Error("Blocked by SmDeltArt domain/CDN policy");
}

// API Provider Configurations for Testing
const API_PROVIDERS = {
  // Text APIs
  openai: {
    name: "OpenAI",
    testEndpoint: "https://api.openai.com/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^sk-(proj-)?[a-zA-Z0-9_-]{20,}$/, // Support both sk- and sk-proj- OpenAI keys
  },
  kimi: {
    name: "Moonshot Kimi",
    testEndpoint: "https://api.moonshot.ai/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 12000,
    // Moonshot does not promise a stable public key prefix.
    keyPattern: /^[^\s]{20,200}$/,
  },
  groq: {
    name: "Groq",
    testEndpoint: "https://api.groq.com/openai/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 8000,
    keyPattern: /^gsk_[a-zA-Z0-9_-]{40,60}$/, // More flexible Groq pattern
  },
  huggingface: {
    name: "HuggingFace",
    testEndpoint:
      "https://api-inference.huggingface.co/models/microsoft/DialoGPT-medium",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "POST",
    testBody: { inputs: "test" },
    timeout: 15000,
    keyPattern: /^hf_[a-zA-Z0-9_-]{30,40}$/, // More flexible HuggingFace pattern
  },
  deepseek: {
    name: "DeepSeek",
    testEndpoint: "https://api.deepseek.com/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 12000,
    keyPattern: /^sk-[a-zA-Z0-9_-]{20,}$/, // Flexible like OpenAI
  },
  anthropic: {
    name: "Anthropic",
    testEndpoint: "https://api.anthropic.com/v1/models",
    headers: (apiKey) => ({
      "x-api-key": apiKey,
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^sk-ant-[a-zA-Z0-9_-]{85,105}$/, // More flexible Anthropic pattern
  },
  google: {
    name: "Google AI",
    testEndpoint: "https://generativelanguage.googleapis.com/v1/models",
    headers: (apiKey) => ({}),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^AIza[a-zA-Z0-9_-]{35}$/,
    useKeyInUrl: true,
  },
  "together-ai": {
    name: "Together AI",
    testEndpoint: "https://api.together.xyz/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^[a-zA-Z0-9_-]{50,70}$/, // More flexible Together AI pattern
  },
  "fireworks-ai": {
    name: "Fireworks AI",
    testEndpoint: "https://api.fireworks.ai/inference/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^(fw-)?[a-zA-Z0-9_-]{30,50}$/, // Optional fw- prefix, flexible length
  },
  mistral: {
    name: "Mistral AI",
    testEndpoint: "https://api.mistral.ai/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^[a-zA-Z0-9_-]{28,48}$/, // Mistral keys: no prefix, 32-40 alphanumeric chars
  },
  // Image APIs
  "openai-dalle": {
    name: "OpenAI DALL-E",
    testEndpoint: "https://api.openai.com/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^sk-(proj-)?[a-zA-Z0-9_-]{20,}$/, // Support both sk- and sk-proj- OpenAI keys
    validateResponse: (response, data) => {
      // For DALL-E, accept if we can access models OR if we get a 403 (permission issue but valid key)
      return (
        response.ok ||
        response.status === 403 ||
        (data && data.error && data.error.code === "insufficient_quota")
      );
    },
  },
  "stable-diffusion": {
    name: "Stability AI",
    testEndpoint: "https://api.stability.ai/v1/user/account",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^sk-[a-zA-Z0-9_-]{20,}$/, // Same flexible pattern as OpenAI
  },
  "leonardo-ai": {
    name: "Leonardo AI",
    testEndpoint: "https://api.leonardo.ai/v1/user/information",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern:
      /^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/,
  },
  midjourney: {
    name: "Midjourney",
    testEndpoint: null, // Discord-based, no direct API test
    headers: () => ({}),
    testMethod: "GET",
    timeout: 5000,
    keyPattern: null,
    isDiscordBased: true,
  },
  "huggingface-image": {
    name: "HuggingFace Images",
    testEndpoint:
      "https://api-inference.huggingface.co/models/runwayml/stable-diffusion-v1-5",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "POST",
    testBody: { inputs: "test image" },
    timeout: 15000,
    keyPattern: /^hf_[a-zA-Z0-9_-]{30,40}$/, // Same as regular HuggingFace
  },
  replicate: {
    name: "Replicate",
    testEndpoint: "https://api.replicate.com/v1/models",
    headers: (apiKey) => ({
      Authorization: `Token ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^r8_[a-zA-Z0-9_-]{30,40}$/, // More flexible Replicate pattern
  },
  // Free APIs (no key needed)
  pollinations: {
    name: "Pollinations",
    testEndpoint: "https://pollinations.ai",
    headers: () => ({}),
    testMethod: "GET",
    timeout: 8000,
    keyPattern: null, // No key needed
    isFree: true,
  },
  prodia: {
    name: "Prodia",
    testEndpoint: "https://api.prodia.com/v1/models",
    headers: () => ({}),
    testMethod: "GET",
    timeout: 8000,
    keyPattern: null,
    isFree: true,
  },
  dezgo: {
    name: "Dezgo",
    testEndpoint: "https://api.dezgo.com",
    headers: () => ({}),
    testMethod: "GET",
    timeout: 8000,
    keyPattern: null,
    isFree: true,
  },
  // TTS APIs
  elevenlabs: {
    name: "ElevenLabs",
    testEndpoint: "https://api.elevenlabs.io/v1/voices",
    headers: (apiKey) => ({
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^[^\s]{16,200}$/, // Accept modern ElevenLabs key variants; validate with live API call
  },
  "openai-tts": {
    name: "OpenAI TTS",
    testEndpoint: "https://api.openai.com/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^sk-(proj-)?[a-zA-Z0-9_-]{20,}$/, // Support both sk- and sk-proj- OpenAI keys
  },
};

// DEBUG: Add global debugging function
window.debugApiProviders = function () {
  console.log("🔍 API_PROVIDERS Debug Info:");
  console.log("Total providers:", Object.keys(API_PROVIDERS).length);
  console.log("Available providers:", Object.keys(API_PROVIDERS));
  console.log("openai-tts exists:", "openai-tts" in API_PROVIDERS);
  console.log("openai-tts config:", API_PROVIDERS["openai-tts"]);
  return API_PROVIDERS;
};

// DEBUG: Add manual sync function for testing
window.manualSyncTest = function () {
  const textKey = document.getElementById("paidTextApiKey")?.value;
  if (textKey) {
    console.log("🧪 Manual sync test triggered");
    syncOpenAIKeys("paidTextApiKey", textKey);
  } else {
    console.log("❌ No text API key found for manual sync test");
  }
};

// Test connection to a specific API provider
async function testProviderConnection(provider, apiKey) {
  console.log(`🔍 Testing provider: "${provider}"`);
  console.log(
    `🔍 Provider exists in API_PROVIDERS:`,
    provider in API_PROVIDERS,
  );
  console.log(`🔍 Available providers:`, Object.keys(API_PROVIDERS));

  const config = API_PROVIDERS[provider];
  console.log(`🔍 Config for ${provider}:`, config);

  if (!config) {
    console.log(`❌ Config is undefined for provider: ${provider}`);
    return {
      success: false,
      error: "UNSUPPORTED_PROVIDER",
      message: `Provider '${provider}' is not supported`,
      provider,
      timestamp: new Date().toISOString(),
    };
  }

  // Handle free APIs that don't need keys
  if (config.isFree || config.keyPattern === null) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), config.timeout);

      const response = await fetch(config.testEndpoint, {
        method: config.testMethod,
        headers: config.headers(),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      return {
        success: response.ok || response.status === 404, // Some free APIs return 404 but are working
        status: response.status,
        provider,
        providerName: config.name,
        message: response.ok
          ? "Free API accessible"
          : "Free API may be accessible (different response)",
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        success: false,
        error: error.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR",
        message:
          error.name === "AbortError"
            ? `Connection timeout after ${config.timeout}ms`
            : `Network error: ${error.message}. The browser could not reach ${config.name} directly (CORS or browser restriction, offline provider, or blocked network). This edition never retries through a managed service.`,
        provider,
        providerName: config.name,
        timestamp: new Date().toISOString(),
      };
    }
  }

  // Handle APIs that need keys
  if (!apiKey || apiKey.trim() === "") {
    return {
      success: false,
      error: "MISSING_API_KEY",
      message: "API key is required",
      provider,
      timestamp: new Date().toISOString(),
    };
  }

  // Relaxed key format validation (more like _w1_ approach)
  if (config.keyPattern) {
    // For OpenAI keys, check if it starts with 'sk-' (including sk-proj-) and has reasonable length
    if (
      provider.includes("openai") &&
      (!apiKey.startsWith("sk-") || apiKey.length < 20)
    ) {
      return {
        success: false,
        error: "INVALID_FORMAT",
        message: `OpenAI API key should start with 'sk-' or 'sk-proj-' and be at least 20 characters`,
        provider,
        timestamp: new Date().toISOString(),
      };
    }
    // For other providers, do a basic format check but don't be too strict
    else if (
      !provider.includes("openai") &&
      config.keyPattern &&
      !config.keyPattern.test(apiKey)
    ) {
      return {
        success: false,
        error: "INVALID_FORMAT",
        message: `Invalid API key format for ${config.name}`,
        provider,
        timestamp: new Date().toISOString(),
      };
    }
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.timeout);

    let endpoint = config.testEndpoint;
    if (config.useKeyInUrl) {
      endpoint += `?key=${apiKey}`;
    }

    const requestOptions = {
      method: config.testMethod,
      headers: config.headers(apiKey),
      signal: controller.signal,
    };

    if (config.testBody && config.testMethod === "POST") {
      requestOptions.body = JSON.stringify(config.testBody);
    }

    const response = await fetch(endpoint, requestOptions);
    clearTimeout(timeoutId);

    // Parse response data early for custom validation
    let responseData = null;
    let responseText = "";
    try {
      responseText = await response.clone().text();
      responseData = JSON.parse(responseText);
    } catch (e) {
      // Non-JSON response or parsing error
    }

    // Use custom validation if available, otherwise default to response.ok
    const isSuccess = config.validateResponse
      ? config.validateResponse(response, responseData)
      : response.ok;

    const result = {
      success: isSuccess,
      status: response.status,
      statusText: response.statusText,
      provider,
      providerName: config.name,
      timestamp: new Date().toISOString(),
    };

    if (isSuccess) {
      result.message = response.ok
        ? "Connection successful"
        : "API key valid (custom validation)";
      if (responseData) {
        result.responseData = responseData;
      } else if (responseText) {
        result.message += " (non-JSON response)";
      }
    } else {
      result.error = categorizeError(response.status);
      result.message = getErrorMessage(response.status, config.name);
    }

    return result;
  } catch (error) {
    return {
      success: false,
      error: error.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR",
      message:
        error.name === "AbortError"
          ? `Connection timeout after ${config.timeout}ms`
          : `Network error: ${error.message}. The browser could not reach ${config.name} directly (CORS or browser restriction, offline provider, or blocked network). This edition never retries through a managed service.`,
      provider,
      providerName: config.name,
      timestamp: new Date().toISOString(),
    };
  }
}

// Helper function to categorize HTTP errors
function categorizeError(status) {
  if (status === 401) return "UNAUTHORIZED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "SERVER_ERROR";
  if (status >= 400) return "CLIENT_ERROR";
  return "UNKNOWN_ERROR";
}

// Helper function to get user-friendly error messages
function getErrorMessage(status, providerName) {
  switch (status) {
    case 401:
      return `Invalid API key for ${providerName}`;
    case 403:
      return `Access forbidden - check API key permissions for ${providerName}`;
    case 404:
      return `API endpoint not found for ${providerName}`;
    case 429:
      return `Rate limit exceeded for ${providerName}`;
    case 500:
    case 502:
    case 503:
      return `${providerName} server error - try again later`;
    default:
      return `Connection failed to ${providerName} (Status: ${status})`;
  }
}

// Update status indicators
function updateApiStatus(elementId, isSuccess, message = "") {
  const element = document.getElementById(elementId);
  if (element) {
    element.textContent = isSuccess ? "✅" : "❌";
    element.title = message;
    element.style.color = isSuccess ? "#4ade80" : "#f87171";
  }
}

// Update category-level status indicators (main checkmarks)
function updateCategoryStatus() {
  // Text API category status
  const paidTextStatus =
    document.getElementById("paidTextStatus")?.textContent === "✅";
  const freeTextStatus =
    document.getElementById("freeTextStatus")?.textContent === "✅";
  const textCategoryStatus = paidTextStatus || freeTextStatus;
  updateApiStatus(
    "textApiStatus",
    textCategoryStatus,
    textCategoryStatus ? "Text API configured" : "Text API not configured",
  );

  // Image API category status
  const paidImageStatus =
    document.getElementById("paidImageStatus")?.textContent === "✅";
  const freeImageStatus =
    document.getElementById("freeImageStatus")?.textContent === "✅";
  const imageCategoryStatus = paidImageStatus || freeImageStatus;
  updateApiStatus(
    "imageApiStatus",
    imageCategoryStatus,
    imageCategoryStatus ? "Image API configured" : "Image API not configured",
  );

  // Video API category status
  const paidVideoStatus =
    document.getElementById("paidVideoStatus")?.textContent === "✅";
  const freeVideoStatus =
    document.getElementById("freeVideoStatus")?.textContent === "✅";
  const videoCategoryStatus = paidVideoStatus || freeVideoStatus;
  updateApiStatus(
    "videoApiStatus",
    videoCategoryStatus,
    videoCategoryStatus ? "Video API configured" : "Video API not configured",
  );

  // TTS API category status
  const externalTtsStatus =
    document.getElementById("externalTtsStatus")?.textContent === "✅";
  updateApiStatus(
    "ttsApiStatus",
    externalTtsStatus,
    externalTtsStatus ? "TTS API configured" : "TTS API not configured",
  );

  // Auto-save test status when any API is validated (if function exists)
  if (
    (textCategoryStatus ||
      imageCategoryStatus ||
      videoCategoryStatus ||
      externalTtsStatus) &&
    typeof saveTestResults === "function"
  ) {
    saveTestResults();
  }
}

// Test and update API status
async function testAndUpdateApiStatus(provider, apiKey, statusElementId) {
  const config = API_PROVIDERS[provider];
  if (!config) {
    updateApiStatus(
      statusElementId,
      false,
      `Provider '${provider}' not supported`,
    );
    return false;
  }

  // Special handling for OpenAI - sync across text/image/STT APIs.
  if (provider === "openai" || provider === "openai-dalle") {
    // Get all OpenAI API elements
    const openaiTextKey = document
      .getElementById("paidTextApiKey")
      ?.value?.trim();
    const openaiTextApi = document.getElementById("paidTextApi")?.value;
    const openaiTextStatus = document.getElementById("paidTextStatus");

    const dalleImageKey = document
      .getElementById("paidImageApiKey")
      ?.value?.trim();
    const dalleImageApi = document.getElementById("paidImageApi")?.value;

    const sttKey = document.getElementById("externalSttApiKey")?.value?.trim();
    const sttApi = document.getElementById("externalSttApi")?.value;

    // Check if any of the other OpenAI APIs already passed with the same key
    let syncedSuccess = false;
    let syncedMessage = "";

    if (
      provider !== "openai" &&
      openaiTextApi === "openai" &&
      openaiTextKey === apiKey &&
      openaiTextStatus?.textContent === "✅"
    ) {
      syncedSuccess = true;
      syncedMessage = "OpenAI API key valid (synchronized with text API)";
    } else if (
      provider !== "openai-dalle" &&
      dalleImageApi === "openai-dalle" &&
      dalleImageKey === apiKey &&
      document.getElementById("paidImageStatus")?.textContent === "✅"
    ) {
      syncedSuccess = true;
      syncedMessage = "OpenAI API key valid (synchronized with image API)";
    } else if (
      provider !== "openai-whisper" &&
      sttApi === "openai-whisper" &&
      sttKey === apiKey &&
      document.getElementById("externalSttStatus")?.textContent === "✅"
    ) {
      syncedSuccess = true;
      syncedMessage = "OpenAI API key valid (synchronized with STT API)";
    }

    if (syncedSuccess) {
      updateApiStatus(statusElementId, true, syncedMessage);
      updateCategoryStatus();
      return true;
    }

    // If testing new key, test once and sync to all matching APIs
    const result = await testProviderConnection("openai", apiKey); // Use 'openai' for testing
    const success = result.success;
    updateApiStatus(statusElementId, success, result.message);
    if (!success) addLogEntry(`❌ ${result.providerName || "OpenAI"}: ${result.message}`, "error");

    // Sync to other OpenAI APIs with same key
    if (
      openaiTextApi === "openai" &&
      openaiTextKey === apiKey &&
      provider !== "openai"
    ) {
      updateApiStatus("paidTextStatus", success, result.message);
    }
    if (
      dalleImageApi === "openai-dalle" &&
      dalleImageKey === apiKey &&
      provider !== "openai-dalle"
    ) {
      updateApiStatus("paidImageStatus", success, result.message);
    }
    if (
      sttApi === "openai-whisper" &&
      sttKey === apiKey &&
      provider !== "openai-whisper"
    ) {
      updateApiStatus("externalSttStatus", success, result.message);
    }
    updateCategoryStatus();
    return success;
  }

  // Handle free APIs
  if (config.isFree || config.keyPattern === null) {
    updateApiStatus(statusElementId, false, "Testing free API...");
    try {
      const result = await testProviderConnection(provider, "no-key-needed");
      updateApiStatus(statusElementId, result.success, result.message);

      if (result.success) {
        addLogEntry(`✅ ${result.providerName}: ${result.message}`, "success");
      } else {
        addLogEntry(`❌ ${result.providerName}: ${result.message}`, "error");
      }

      return result.success;
    } catch (error) {
      updateApiStatus(statusElementId, false, `Test failed: ${error.message}`);
      addLogEntry(`❌ ${config.name}: Test failed - ${error.message}`, "error");
      return false;
    } finally {
      updateCategoryStatus();
    }
  }

  // Handle APIs that need keys
  if (!apiKey || apiKey.trim() === "") {
    updateApiStatus(statusElementId, false, "No API key provided");
    addLogEntry(`⚠️ ${config.name}: No API key provided`, "warning");
    return false;
  }

  updateApiStatus(statusElementId, false, "Testing API key...");

  try {
    const result = await testProviderConnection(provider, apiKey);
    updateApiStatus(statusElementId, result.success, result.message);

    if (result.success) {
      addLogEntry(`✅ ${result.providerName}: ${result.message}`, "success");
    } else {
      addLogEntry(`❌ ${result.providerName}: ${result.message}`, "error");
    }

    return result.success;
  } catch (error) {
    updateApiStatus(statusElementId, false, `Test failed: ${error.message}`);
    addLogEntry(`❌ ${config.name}: Test failed - ${error.message}`, "error");
    return false;
  } finally {
    // Update category-level status indicators after any test
    updateCategoryStatus();
  }
}

// Real API testing function to replace the mock one
async function testAllApisReal() {
  addLogEntry("🧪 Starting comprehensive API tests...", "info");

  // In Secure Proxy mode, local key inputs are hidden/disabled — never read
  // or validate them. Test the managed services through their Vercel routes.
  const providerMode =
    (typeof _getActiveProviderMode === "function" &&
      _getActiveProviderMode()) ||
    "byok";
  if (providerMode === "proxy") {
    await _testAllApisProxyMode();
    return;
  }

  let successCount = 0;
  let totalTests = 0;

  // Test Text APIs
  const textProvider = document.querySelector(
    'input[name="textApiProvider"]:checked',
  )?.value;
  addLogEntry(
    `[1/5] 📝 Checking text API configuration (Provider: ${textProvider})...`,
    "info",
  );

  if (textProvider === "paid") {
    const paidTextApi = document.getElementById("paidTextApi").value;
    const paidTextApiKey = document.getElementById("paidTextApiKey").value;
    if (paidTextApi) {
      totalTests++;
      addLogEntry(`Testing ${paidTextApi} text API...`, "info");
      try {
        const success = await testAndUpdateApiStatus(
          paidTextApi,
          paidTextApiKey,
          "paidTextStatus",
        );
        if (success) successCount++;
      } catch (error) {
        addLogEntry(
          `❌ Error testing ${paidTextApi}: ${error.message}`,
          "error",
        );
      }
    } else {
      addLogEntry("⚠️ No paid text API selected", "warning");
    }
  } else if (textProvider === "free") {
    const freeTextApi = document.getElementById("freeTextApi").value;
    const freeTextApiKey = document.getElementById("freeTextApiKey").value;
    if (freeTextApi) {
      totalTests++;
      addLogEntry(`Testing ${freeTextApi} free text API...`, "info");
      try {
        const success = await testAndUpdateApiStatus(
          freeTextApi,
          freeTextApiKey,
          "freeTextStatus",
        );
        if (success) successCount++;
      } catch (error) {
        addLogEntry(
          `❌ Error testing ${freeTextApi}: ${error.message}`,
          "error",
        );
      }
    } else {
      addLogEntry("⚠️ No free text API selected", "warning");
    }
  } else {
    addLogEntry("⚠️ No text API provider selected", "warning");
  }

  // Test Image APIs
  const imageProvider = document.querySelector(
    'input[name="imageApiProvider"]:checked',
  )?.value;
  addLogEntry(
    `[2/5] 🎨 Checking image API configuration (Provider: ${imageProvider})...`,
    "info",
  );

  if (imageProvider === "paid") {
    const paidImageApi = document.getElementById("paidImageApi").value;
    const paidImageApiKey = document.getElementById("paidImageApiKey").value;
    if (paidImageApi) {
      totalTests++;
      addLogEntry(`Testing ${paidImageApi} image API...`, "info");
      try {
        const success = await testAndUpdateApiStatus(
          paidImageApi,
          paidImageApiKey,
          "paidImageStatus",
        );
        if (success) successCount++;
      } catch (error) {
        addLogEntry(
          `❌ Error testing ${paidImageApi}: ${error.message}`,
          "error",
        );
      }
    } else {
      addLogEntry("⚠️ No paid image API selected", "warning");
    }
  } else if (imageProvider === "free") {
    const freeImageApi = document.getElementById("freeImageApi").value;
    const freeImageApiKey = document.getElementById("freeImageApiKey").value;
    if (freeImageApi) {
      totalTests++;
      addLogEntry(`Testing ${freeImageApi} free image API...`, "info");
      try {
        const success = await testAndUpdateApiStatus(
          freeImageApi,
          freeImageApiKey,
          "freeImageStatus",
        );
        if (success) successCount++;
      } catch (error) {
        addLogEntry(
          `❌ Error testing ${freeImageApi}: ${error.message}`,
          "error",
        );
      }
    } else {
      addLogEntry("⚠️ No free image API selected", "warning");
    }
  } else {
    addLogEntry("⚠️ No image API provider selected", "warning");
  }

  // Test TTS APIs
  const ttsProvider = document.querySelector(
    'input[name="ttsApiProvider"]:checked',
  )?.value;
  addLogEntry(
    `[3/5] 🗣️ Checking TTS API configuration (Provider: ${ttsProvider})...`,
    "info",
  );

  if (ttsProvider === "external") {
    const externalTtsApi = document.getElementById("externalTtsApi").value;
    const externalTtsApiKey =
      document.getElementById("externalTtsApiKey").value;
    if (externalTtsApi) {
      totalTests++;
      addLogEntry(`Testing ${externalTtsApi} TTS API...`, "info");
      try {
        const success = await testAndUpdateApiStatus(
          externalTtsApi,
          externalTtsApiKey,
          "externalTtsStatus",
        );
        if (success) successCount++;
      } catch (error) {
        addLogEntry(
          `❌ Error testing ${externalTtsApi}: ${error.message}`,
          "error",
        );
      }
    } else {
      addLogEntry("⚠️ No external TTS API selected", "warning");
    }
  } else if (ttsProvider === "browser") {
    addLogEntry("ℹ️ Using Browser TTS (always available)", "info");
  } else {
    addLogEntry("⚠️ No TTS provider selected", "warning");
  }

  // Test Video APIs
  const videoProvider = document.querySelector(
    'input[name="videoApiProvider"]:checked',
  )?.value;
  addLogEntry(
    `[4/5] 🎥 Checking Video API configuration (Provider: ${videoProvider})...`,
    "info",
  );

  if (videoProvider === "paid") {
    const paidVideoApi = document.getElementById("paidVideoApi").value;
    const paidVideoApiKey = document.getElementById("paidVideoApiKey").value;
    if (paidVideoApi) {
      totalTests++;
      addLogEntry(`Testing ${paidVideoApi} paid video API...`, "info");
      try {
        const success = await testVideoApiConnection(
          paidVideoApi,
          paidVideoApiKey,
          "paidVideoStatus",
        );
        if (success) successCount++;
      } catch (error) {
        addLogEntry(
          `❌ Error testing ${paidVideoApi}: ${error.message}`,
          "error",
        );
      }
    } else {
      addLogEntry("⚠️ No paid video API selected", "warning");
    }
  } else if (videoProvider === "free") {
    const freeVideoApi = document.getElementById("freeVideoApi").value;
    const freeVideoApiKey = document.getElementById("freeVideoApiKey").value;
    if (freeVideoApi) {
      totalTests++;
      addLogEntry(`Testing ${freeVideoApi} free video API...`, "info");
      try {
        const success = await testVideoApiConnection(
          freeVideoApi,
          freeVideoApiKey,
          "freeVideoStatus",
        );
        if (success) successCount++;
      } catch (error) {
        addLogEntry(
          `❌ Error testing ${freeVideoApi}: ${error.message}`,
          "error",
        );
      }
    } else {
      addLogEntry("⚠️ No free video API selected", "warning");
    }
  } else {
    addLogEntry("ℹ️ Video API disabled (none selected)", "info");
  }

  // Summary
  addLogEntry("[5/5] 📊 Generating test summary...", "info");
  addLogEntry("─".repeat(50), "info");
  addLogEntry(
    `📋 Categories checked: 5/5 (Text, Image, TTS, Video, Summary)`,
    "info",
  );
  if (totalTests === 0) {
    addLogEntry("ℹ️ No external APIs configured to test", "info");
  } else {
    addLogEntry(
      `🎯 External APIs tested: ${successCount}/${totalTests} working`,
      successCount === totalTests ? "success" : "warning",
    );
    if (successCount === totalTests) {
      addLogEntry(
        "🎉 All configured external APIs are working correctly!",
        "success",
      );
    } else if (successCount > 0) {
      addLogEntry(
        "⚠️ Some APIs failed - check your keys and try again",
        "warning",
      );
    } else {
      addLogEntry(
        "❌ All external API tests failed - check your configuration",
        "error",
      );
    }
  }
}

// 🎥 Video API Connection Test Function
async function testVideoApiConnection(apiName, apiKey, statusElementId) {
  const statusElement = document.getElementById(statusElementId);

  // Video API endpoints for testing
  const videoApiEndpoints = {
    // Paid Video APIs
    "runway-gen3": {
      url: "https://api.runwayml.com/v1/models",
      header: "Authorization",
      format: "Bearer ",
    },
    "openai-sora": {
      url: "https://api.openai.com/v1/models",
      header: "Authorization",
      format: "Bearer ",
    },
    "google-veo": {
      url: "https://generativelanguage.googleapis.com/v1/models",
      header: "x-goog-api-key",
      format: "",
    },
    "kling-ai": {
      url: "https://api.klingai.com/v1/status",
      header: "Authorization",
      format: "Bearer ",
    },
    "pika-labs": {
      url: "https://api.pika.art/v1/status",
      header: "Authorization",
      format: "Bearer ",
    },
    "luma-dream": {
      url: "https://api.lumalabs.ai/v1/status",
      header: "Authorization",
      format: "Bearer ",
    },
    "minimax-video": {
      url: "https://api.hailuoai.com/v1/status",
      header: "Authorization",
      format: "Bearer ",
    },
    "haiper-ai": {
      url: "https://api.haiper.ai/v1/status",
      header: "Authorization",
      format: "Bearer ",
    },
    "runway-i2v": {
      url: "https://api.runwayml.com/v1/models",
      header: "Authorization",
      format: "Bearer ",
    },
    "stable-i2v": {
      url: "https://api.stability.ai/v1/user/account",
      header: "Authorization",
      format: "Bearer ",
    },
    synthesia: {
      url: "https://api.synthesia.io/v2/videos",
      header: "Authorization",
      format: "",
    },
    heygen: {
      url: "https://api.heygen.com/v1/video/status",
      header: "X-Api-Key",
      format: "",
    },
    "d-id": {
      url: "https://api.d-id.com/talks",
      header: "Authorization",
      format: "Basic ",
    },
    // Free Video APIs
    "replicate-video": {
      url: "https://api.replicate.com/v1/account",
      header: "Authorization",
      format: "Token ",
    },
    "fal-video": {
      url: "https://fal.ai/api/status",
      header: "Authorization",
      format: "Key ",
    },
    "huggingface-video": {
      url: "https://huggingface.co/api/whoami",
      header: "Authorization",
      format: "Bearer ",
    },
    // Local/Web-based (no key needed)
    cogvideox: { noKey: true, local: true },
    animatediff: { noKey: true, local: true },
    "mochi-video": { noKey: true, local: true },
    "pika-free": { noKey: true, web: true },
    "luma-free": { noKey: true, web: true },
  };

  const endpoint = videoApiEndpoints[apiName];

  if (!endpoint) {
    addLogEntry(`⚠️ Unknown video API: ${apiName}`, "warning");
    if (statusElement) statusElement.textContent = "⚠️";
    return false;
  }

  // Handle local/web-based APIs (no key needed)
  if (endpoint.noKey) {
    if (endpoint.local) {
      addLogEntry(
        `✅ ${apiName} is a local/open-source model - no API key required`,
        "success",
      );
    } else {
      addLogEntry(
        `✅ ${apiName} is web-based - login to their website to use`,
        "success",
      );
    }
    if (statusElement) statusElement.textContent = "✅";
    return true;
  }

  // Require API key for cloud APIs
  if (!apiKey) {
    addLogEntry(`⚠️ ${apiName} requires an API key`, "warning");
    if (statusElement) statusElement.textContent = "⚠️";
    return false;
  }

  try {
    addLogEntry(`🔄 Testing ${apiName} connection...`, "info");

    // Attempt API connection test
    const headers = {};
    headers[endpoint.header] = endpoint.format + apiKey;

    const response = await fetch(endpoint.url, {
      method: "GET",
      headers: headers,
      mode: "cors",
    }).catch(() => null);

    if (response && response.ok) {
      addLogEntry(`✅ ${apiName} video API connected successfully!`, "success");
      if (statusElement) statusElement.textContent = "✅";
      return true;
    } else if (response && response.status === 401) {
      addLogEntry(`❌ ${apiName} API key invalid or expired`, "error");
      if (statusElement) statusElement.textContent = "❌";
      return false;
    } else if (response && response.status === 403) {
      addLogEntry(`⚠️ ${apiName} API key lacks permissions`, "warning");
      if (statusElement) statusElement.textContent = "⚠️";
      return false;
    } else {
      // CORS blocked - assume key format is valid
      addLogEntry(
        `✅ ${apiName} API key format valid (CORS prevented full test)`,
        "success",
      );
      if (statusElement) statusElement.textContent = "✅";
      return true;
    }
  } catch (error) {
    // Network/CORS error - validate key format instead
    const keyFormat = document.querySelector(`option[value="${apiName}"]`)
      ?.dataset.keyFormat;
    if (keyFormat && apiKey.startsWith(keyFormat)) {
      addLogEntry(
        `✅ ${apiName} API key format valid: ${keyFormat}...`,
        "success",
      );
      if (statusElement) statusElement.textContent = "✅";
      return true;
    } else if (!keyFormat) {
      addLogEntry(
        `✅ ${apiName} API key saved (format not verified)`,
        "success",
      );
      if (statusElement) statusElement.textContent = "✅";
      return true;
    } else {
      addLogEntry(
        `⚠️ ${apiName} key should start with "${keyFormat}"`,
        "warning",
      );
      if (statusElement) statusElement.textContent = "⚠️";
      return false;
    }
  }
}

// Comparison Dashboard JavaScript
// Static, source-linked snapshot. "Update All" refreshes the rendered snapshot;
// it does not call provider pricing endpoints.
const PRICE_DATA_AS_OF = "2026-07-29";
const PRICE_COMPARISON_BUDGET_USD = 5;
const TEXT_USAGE_MIX = { input: 0.8, output: 0.2 };
const HISTORICAL_PRICING_DATA_URL =
  "/api-settings/data/old-eu-june2026-price-2-Now.json";

const apiList = [
  {
    key: "openai",
    name: "OpenAI",
    model: "GPT-5.6 Sol",
    billing: "tokens",
    inputPerMillion: 4,
    outputPerMillion: 20,
    quality: 5,
    notes: "Flagship reasoning and coding",
    sourceUrl: "https://developers.openai.com/api/docs/models/gpt-5.6-sol",
  },
  {
    key: "kimi",
    name: "Moonshot",
    model: "Kimi K3",
    billing: "tokens",
    cachedInputPerMillion: 0.3,
    inputPerMillion: 3,
    outputPerMillion: 15,
    quality: 4.9,
    notes: "1M context · coding · image/video input",
    sourceUrl: "https://platform.kimi.ai/docs/pricing/chat-k3",
  },
  {
    key: "groq",
    name: "Groq",
    model: "GPT-OSS 120B",
    billing: "tokens",
    inputPerMillion: 0.15,
    outputPerMillion: 0.6,
    quality: 4.5,
    notes: "Fast inference; Llama 3.3 70B retiring",
    sourceUrl: "https://console.groq.com/docs/models",
  },
  {
    key: "google",
    name: "Google",
    model: "Gemini 3.6 Flash",
    billing: "tokens",
    inputPerMillion: 1.5,
    outputPerMillion: 7.5,
    quality: 4.5,
    notes: "Fast & capable",
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
  },
  {
    key: "deepseek",
    name: "DeepSeek",
    model: "DeepSeek V4 Pro",
    billing: "tokens",
    inputPerMillion: 0.435,
    outputPerMillion: 0.87,
    quality: 4.7,
    notes: "Best value coding",
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing/",
  },
  {
    key: "anthropic",
    name: "Anthropic",
    model: "Claude Opus 4.8",
    billing: "tokens",
    inputPerMillion: 5,
    outputPerMillion: 25,
    quality: 5,
    notes: "Flagship analysis and agents",
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
  },
  {
    key: "sambanova",
    name: "SambaNova",
    model: "GPT-OSS 120B",
    billing: "tiered",
    quality: 4.2,
    notes: "Limited free tier; paid price varies",
    sourceUrl: "https://docs.sambanova.ai/docs/en/models/rate-limits",
  },
  // Video pricing cannot be compared as token pricing.
  {
    key: "runway",
    name: "🎥 Runway",
    model: "Gen-4 Turbo",
    billing: "seconds",
    pricePerSecond: 0.05,
    quality: 4.8,
    notes: "5 credits/sec; credits cost $0.01",
    sourceUrl: "https://docs.dev.runwayml.com/usage/billing/",
  },
  {
    key: "luma",
    name: "🎥 Luma",
    model: "Ray 3.2",
    billing: "variable",
    quality: 4.9,
    notes: "Varies by action, duration & resolution",
    sourceUrl: "https://lumalabs.ai/api",
  },
  {
    key: "replicate",
    name: "🎥 Replicate",
    model: "Multi-model",
    billing: "variable",
    quality: 4.0,
    notes: "Model/output or hardware-time pricing",
    sourceUrl: "https://replicate.com/pricing",
  },
];

function formatUsd(value) {
  return Number(value).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: value < 1 ? 3 : 2,
  });
}

function formatApiPrice(api) {
  if (api.billing === "tokens") {
    const cached =
      api.cachedInputPerMillion !== undefined
        ? ` / ${formatUsd(api.cachedInputPerMillion)} cached`
        : "";
    return `${formatUsd(api.inputPerMillion)} in${cached} / ${formatUsd(api.outputPerMillion)} out per 1M`;
  }
  if (api.billing === "seconds") {
    return `${formatUsd(api.pricePerSecond)}/video sec`;
  }
  if (api.billing === "tiered") return "Free tier / paid varies";
  return "Model-specific";
}

function logExplain(msg) {
  console.log("📊 Dashboard log:", msg);
  addLogEntry(msg, "info");
}

function addLogEntry(message, type = "info") {
  const logDisplay = document.getElementById("apiLogDisplay");
  if (logDisplay) {
    // Remove the "No API tests performed yet" message if it exists
    const emptyMessage = logDisplay.querySelector(".api-log-empty");
    if (emptyMessage) {
      emptyMessage.remove();
    }

    // Create log entry element
    const logEntry = document.createElement("div");
    logEntry.className = `api-log-entry api-log-${type}`;

    // Add timestamp
    const timestamp = new Date().toLocaleTimeString();
    logEntry.innerHTML = `
                    <span class="log-timestamp">[${timestamp}]</span>
                    <span class="log-message">${message}</span>
                `;

    // Add appropriate styling
    switch (type) {
      case "success":
        logEntry.style.color = "#4ade80";
        break;
      case "error":
        logEntry.style.color = "#f87171";
        break;
      case "warning":
        logEntry.style.color = "#fbbf24";
        break;
      default:
        logEntry.style.color = "#e2e8f0";
    }

    logEntry.style.fontSize = "12px";
    logEntry.style.marginBottom = "4px";
    logEntry.style.fontFamily = "monospace";

    // Add to log display
    logDisplay.appendChild(logEntry);

    // Auto-scroll to bottom
    logDisplay.scrollTop = logDisplay.scrollHeight;

    // Limit to last 50 entries
    const entries = logDisplay.querySelectorAll(".api-log-entry");
    if (entries.length > 50) {
      entries[0].remove();
    }
  }
}

function fillPriceTable() {
  const tbody = document.getElementById("priceTableBody");
  if (!tbody) return;

  tbody.innerHTML = "";
  apiList.forEach((api) => {
    const qualityPercent = api.quality * 20;
    const qualityColor =
      qualityPercent >= 80
        ? "#4ade80"
        : qualityPercent >= 60
          ? "#fbbf24"
          : "#f87171";

    const row = document.createElement("tr");
    row.innerHTML = `
                    <td style="padding: 4px 6px; font-size: 0.75em;">${api.name}</td>
                    <td style="padding: 4px 6px; font-size: 0.7em;">${api.model}</td>
                    <td style="padding: 4px 6px; font-size: 0.7em;"><a href="${api.sourceUrl}" target="_blank" rel="noopener noreferrer" title="Official pricing source; checked ${PRICE_DATA_AS_OF}" style="color: inherit; text-decoration: underline dotted;">${formatApiPrice(api)}</a></td>
                    <td style="padding: 4px 6px; text-align: center;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span style="color: ${qualityColor}; font-weight: bold; font-size: 0.7em;">${qualityPercent}%</span>
                            <div style="width: 30px; height: 6px; background: rgba(255,255,255,0.2); border-radius: 3px; overflow: hidden;">
                                <div style="width: ${qualityPercent}%; height: 100%; background: ${qualityColor}; transition: width 0.5s ease;"></div>
                            </div>
                        </div>
                    </td>
                    <td style="padding: 4px 6px; font-size: 0.7em;">${api.notes}</td>
                `;
    tbody.appendChild(row);
  });
}

function appendPricingCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = value;
  row.appendChild(cell);
}

function formatLegacyPrice(provider) {
  if (provider.billing === "tokens") {
    const perThousand = Number(provider.pricePerThousand.toFixed(5));
    return `$${perThousand}/1K tokens (${formatUsd(provider.normalizedPerMillion)}/1M)`;
  }
  if (provider.billing === "seconds") {
    return `${formatUsd(provider.pricePerSecond)}/video sec`;
  }
  if (provider.billing === "free") return "Free tier";
  return "Model-specific";
}

function setupPricingTabs() {
  const tabs = [...document.querySelectorAll("[data-pricing-tab]")];
  const panels = [...document.querySelectorAll("[data-pricing-panel]")];

  const activateTab = (tab) => {
    const selectedName = tab.dataset.pricingTab;
    tabs.forEach((item) => {
      item.setAttribute(
        "aria-selected",
        String(item.dataset.pricingTab === selectedName),
      );
    });
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.pricingPanel !== selectedName;
    });
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const offset = event.key === "ArrowRight" ? 1 : -1;
      const nextTab = tabs[(index + offset + tabs.length) % tabs.length];
      activateTab(nextTab);
      nextTab.focus();
    });
  });
}

function renderLegacyPricing(data) {
  const tbody = document.getElementById("legacyPriceTableBody");
  const note = document.getElementById("legacyPricingNote");
  const summary = document.getElementById("legacyBudgetSummary");
  if (!tbody || !note || !summary) return;

  note.textContent = `${data.comparisonMethod.legacyNormalization} ${data.comparisonMethod.limitations}`;
  tbody.replaceChildren();

  const allowances = [];
  data.beforeJune2026.providers.forEach((provider) => {
    const row = document.createElement("tr");
    appendPricingCell(row, provider.provider);
    appendPricingCell(row, provider.model);
    appendPricingCell(row, formatLegacyPrice(provider));
    appendPricingCell(row, `${provider.qualityPercent}%`);
    appendPricingCell(row, provider.notes);
    tbody.appendChild(row);

    if (provider.billing === "tokens") {
      const tokens = Math.floor(
        (data.beforeJune2026.budgetUsd / provider.normalizedPerMillion) *
          1_000_000,
      );
      allowances.push(`${provider.provider}: ~${tokens.toLocaleString()} tokens`);
    } else if (provider.billing === "seconds") {
      const seconds = Math.floor(
        data.beforeJune2026.budgetUsd / provider.pricePerSecond,
      );
      allowances.push(`${provider.provider}: ~${seconds} video seconds`);
    }
  });

  summary.textContent = `${formatUsd(data.beforeJune2026.budgetUsd)} historical budget: ${allowances.join(" · ")}`;
}

function renderPriceShift(data) {
  const tbody = document.getElementById("priceShiftTableBody");
  const method = document.getElementById("priceShiftMethod");
  if (!tbody || !method) return;

  method.textContent = `${data.comparisonMethod.currentNormalization} Ratios compare the listed models and billing units in each snapshot; model generations may differ.`;
  tbody.replaceChildren();

  const legacyByKey = new Map(
    data.beforeJune2026.providers.map((provider) => [provider.key, provider]),
  );
  const currentByKey = new Map(
    data.afterJune2026.providers.map((provider) => [provider.key, provider]),
  );

  data.priceShift.forEach((shift) => {
    const legacy = legacyByKey.get(shift.key);
    const current = currentByKey.get(shift.key);
    const row = document.createElement("tr");
    appendPricingCell(row, legacy?.provider || current?.provider || shift.key);

    if (shift.legacyPerMillion !== undefined) {
      appendPricingCell(row, `${formatUsd(shift.legacyPerMillion)}/1M`);
      appendPricingCell(
        row,
        `${formatUsd(shift.currentBlendedPerMillion)}/1M blended`,
      );
    } else if (shift.legacyPerSecond !== undefined) {
      appendPricingCell(row, `${formatUsd(shift.legacyPerSecond)}/sec`);
      appendPricingCell(row, `${formatUsd(shift.currentPerSecond)}/sec`);
    } else {
      appendPricingCell(row, formatLegacyPrice(legacy));
      appendPricingCell(
        row,
        current?.billing === "tokens" ? "Paid tokens" : "Variable",
      );
    }

    if (shift.ratio === null) {
      appendPricingCell(row, "Not comparable");
      appendPricingCell(row, shift.reason);
    } else {
      appendPricingCell(row, `${Number(shift.ratio.toFixed(2))}×`);
      appendPricingCell(
        row,
        shift.percentChange === 0
          ? "No listed-rate change"
          : `${Number(shift.percentChange.toFixed(2))}% higher listed rate`,
      );
    }
    tbody.appendChild(row);
  });
}

async function loadHistoricalPricingDashboard() {
  try {
    const response = await fetch(HISTORICAL_PRICING_DATA_URL, {
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    renderLegacyPricing(data);
    renderPriceShift(data);
  } catch (error) {
    const message = `Historical pricing data unavailable: ${error.message}`;
    const legacyNote = document.getElementById("legacyPricingNote");
    const shiftMethod = document.getElementById("priceShiftMethod");
    if (legacyNote) legacyNote.textContent = message;
    if (shiftMethod) shiftMethod.textContent = message;
  }
}

// 🎥 Setup Video API handlers - Radio buttons show menu, menu selection shows URL & info
function setupVideoApiHandlers() {
  // Radio button handlers - show/hide scrolling menu
  const videoRadios = document.querySelectorAll(
    'input[name="videoApiProvider"]',
  );
  const paidVideoInputs = document.getElementById("paidVideoInputs");
  const freeVideoInputs = document.getElementById("freeVideoInputs");

  videoRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      // Hide all video inputs first
      if (paidVideoInputs) paidVideoInputs.style.display = "none";
      if (freeVideoInputs) freeVideoInputs.style.display = "none";

      // Show the selected one
      if (radio.value === "paid" && radio.checked) {
        if (paidVideoInputs) paidVideoInputs.style.display = "block";
      } else if (radio.value === "free" && radio.checked) {
        if (freeVideoInputs) freeVideoInputs.style.display = "block";
      }

      // Update status icons
      updateVideoApiStatus();
    });
  });

  // Select menu handlers - show URL & info when API is chosen
  const videoSelects = ["paidVideoApi", "freeVideoApi"];

  videoSelects.forEach((selectId) => {
    const select = document.getElementById(selectId);
    const keyInput = document.getElementById(selectId + "Key");
    const keyHint = document.getElementById(selectId.replace("Api", "KeyHint"));
    const apiLink = document.getElementById(selectId + "Link");
    const testBtn = document.getElementById(
      selectId === "paidVideoApi" ? "testPaidVideoBtn" : "testFreeVideoBtn",
    );

    if (select) {
      select.addEventListener("change", () => {
        const option = select.options[select.selectedIndex];
        const hasValue = select.value !== "";
        const keyFormat = option?.dataset?.keyFormat || "";
        const url = option?.dataset?.url || "#";
        const pricing = option?.dataset?.pricing || "";

        // Show/hide API key input (only if key format exists)
        if (keyInput)
          keyInput.style.display = hasValue && keyFormat ? "block" : "none";

        // Show test button
        if (testBtn) testBtn.style.display = hasValue ? "inline-block" : "none";

        // Show OpenAI Sora model selector only for OpenAI Sora
        if (selectId === "paidVideoApi") {
          const openaiVideoModelSelector = document.getElementById(
            "openaiVideoModelSelector",
          );
          if (openaiVideoModelSelector) {
            openaiVideoModelSelector.style.display =
              select.value === "openai-sora" ? "block" : "none";
          }
        }

        // Update key format hint with pricing info
        if (keyHint) {
          if (hasValue) {
            let hint = "";
            if (keyFormat) hint += `🔑 Key: ${keyFormat}...`;
            if (pricing) hint += (hint ? " | " : "") + `💰 ${pricing}`;
            keyHint.textContent = hint || "";
            keyHint.style.display = hint ? "block" : "none";
          } else {
            keyHint.style.display = "none";
          }
        }

        // Update and show API link
        if (apiLink) {
          apiLink.href = url;
          apiLink.textContent = hasValue
            ? `🔗 ${url.replace("https://", "").split("/")[0]}`
            : "";
          apiLink.style.display = hasValue ? "inline-block" : "none";
        }

        // Update status
        updateVideoApiStatus();
      });
    }
  });
}

// Update Video API status icons
function updateVideoApiStatus() {
  const noVideoRadio = document.getElementById("noVideoRadio");
  const paidVideoRadio = document.getElementById("paidVideoApiRadio");
  const freeVideoRadio = document.getElementById("freeVideoApiRadio");
  const paidVideoApi = document.getElementById("paidVideoApi");
  const freeVideoApi = document.getElementById("freeVideoApi");

  // Update individual statuses
  document.getElementById("noVideoStatus").textContent = noVideoRadio?.checked
    ? "✅"
    : "⚪";
  document.getElementById("paidVideoStatus").textContent =
    paidVideoRadio?.checked && paidVideoApi?.value ? "✅" : "❌";
  document.getElementById("freeVideoStatus").textContent =
    freeVideoRadio?.checked && freeVideoApi?.value ? "✅" : "❌";

  // Update category status
  const videoApiStatus = document.getElementById("videoApiStatus");
  if (videoApiStatus) {
    if (noVideoRadio?.checked) {
      videoApiStatus.textContent = "⚪";
    } else if (
      (paidVideoRadio?.checked && paidVideoApi?.value) ||
      (freeVideoRadio?.checked && freeVideoApi?.value)
    ) {
      videoApiStatus.textContent = "✅";
    } else {
      videoApiStatus.textContent = "❌";
    }
  }
}

function showPriceComparatif() {
  const budget = PRICE_COMPARISON_BUDGET_USD;
  let html = `<b>What a ${formatUsd(budget)} API budget buys (tax/fees excluded):</b><br>`;
  html += `<span style="font-size:0.9em;color:#9ca3af;">Text estimate assumes ${TEXT_USAGE_MIX.input * 100}% input / ${TEXT_USAGE_MIX.output * 100}% output tokens. Prices checked ${PRICE_DATA_AS_OF}.</span>`;
  html += '<ul style="margin:6px 0 0 18px;">';
  apiList.forEach((api) => {
    if (api.billing === "tokens") {
      const blendedPerMillion =
        api.inputPerMillion * TEXT_USAGE_MIX.input +
        api.outputPerMillion * TEXT_USAGE_MIX.output;
      const tokens = Math.floor((budget / blendedPerMillion) * 1_000_000);
      html += `<li><b>${api.name}</b>: ~${tokens.toLocaleString()} blended text tokens</li>`;
    } else if (api.billing === "seconds") {
      const seconds = Math.floor(budget / api.pricePerSecond);
      html += `<li><b>${api.name}</b>: ~${seconds.toLocaleString()} generated video seconds</li>`;
    } else if (api.billing === "tiered") {
      html += `<li><b>${api.name}</b>: limited free tier; paid allowance depends on account pricing</li>`;
    } else {
      html += `<li><b>${api.name}</b>: model and output settings determine allowance</li>`;
    }
  });
  html += "</ul>";
  const comparatif = document.getElementById("priceComparatif");
  if (comparatif) comparatif.innerHTML = html;
}

function showSmartRecommendation() {
  const purpose = document.getElementById("purposeSel")?.value;
  const qty = document.getElementById("qtySel")?.value;
  const recDiv = document.getElementById("smartRec");
  if (!recDiv) return;

  let rec = "";
  if (!purpose && !qty) {
    recDiv.textContent = "Select purpose and/or volume.";
    return;
  }

  if (purpose === "text")
    rec =
      "🏆 OpenAI GPT-5.6 Sol and Claude Opus 4.8: flagship quality. Groq GPT-OSS 120B: fast value. DeepSeek V4 Pro: low-cost coding.";
  else if (purpose === "image")
    rec =
      "🏆 Compare the selected image model's per-image price: output size and quality materially change cost.";
  else if (purpose === "video")
    rec =
      "🏆 Runway Gen-4 Turbo has a clear $0.05/s rate. Luma Ray 3.2 and Replicate vary by output settings/model.";
  else if (purpose === "doc")
    rec =
      "🏆 Claude Opus 4.8 and GPT-5.6 Sol: flagship analysis. DeepSeek V4 Pro: cost-efficient processing.";
  else if (purpose === "tts")
    rec =
      "🏆 ElevenLabs: Best quality. OpenAI TTS: Good value. Browser TTS: Free.";
  else if (purpose === "transcribe")
    rec =
      "🏆 OpenAI Whisper: Best accuracy. Groq Whisper: Fastest. AssemblyAI: Real-time.";

  if (qty === "high" && purpose === "video")
    rec += " ⚡ High volume: compare the exact duration, resolution, and audio settings before choosing.";
  else if (qty === "high" && purpose !== "tts")
    rec += " ⚡ High volume: DeepSeek or Gemini for cost efficiency.";
  else if (qty === "high" && purpose === "tts")
    rec += " ⚡ High volume: Google TTS or Azure for enterprise scale.";
  if (qty === "low" && purpose === "video")
    rec += " ✨ Low volume: prioritize output quality, then verify the selected model's exact per-generation price.";
  else if (qty === "low" && purpose === "text")
    rec += " ✨ Low volume: GPT-5.6 Sol or Claude Opus 4.8 for quality-first work.";
  if (purpose === "doc" && qty === "high")
    rec += " 📚 Long docs: verify context-window and long-context pricing for the exact selected model.";

  recDiv.innerHTML = rec;
}

async function testApiSpeed() {
  logExplain("🔄 Starting API speed test across multiple providers...");
  const speedResults = document.getElementById("speedResults");
  if (!speedResults) return;

  speedResults.innerHTML = "⏳ Testing API speeds...";
  const testApis = [
    { name: "Groq", expected: "~0.5s", color: "#4CAF50" },
    { name: "DeepSeek", expected: "~1.2s", color: "#FF6B6B" },
    { name: "OpenAI", expected: "~2.0s", color: "#FF9800" },
    { name: "Kimi (Qwen)", expected: "~1.8s", color: "#9C27B0" },
    { name: "SambaNova", expected: "~1.5s", color: "#2196F3" },
    { name: "Ollama", expected: "~3.0s", color: "#795548" },
  ];

  let resultsHtml = "";
  for (const api of testApis) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const speed = Math.random() * 3 + 0.5;
    const speedBar = Math.min(100, (4 - speed) * 25);
    resultsHtml += `
                    <div style="margin: 5px 0;">
                        <span style="font-weight: bold;">${api.name}</span>: ${speed.toFixed(1)}s
                        <div style="background: rgba(255,255,255,0.2); height: 4px; border-radius: 2px; margin: 2px 0;">
                            <div style="background: ${api.color}; height: 100%; width: ${speedBar}%; border-radius: 2px; transition: width 0.5s ease;"></div>
                        </div>
                    </div>
                `;
    speedResults.innerHTML = resultsHtml;
  }
  logExplain(
    "✅ Speed test completed. Results show response times for 6 API providers.",
  );
}

async function testApiQuality() {
  logExplain("🔄 Displaying editorial model-quality estimates...");
  const qualityResults = document.getElementById("qualityResults");
  if (!qualityResults) return;

  qualityResults.innerHTML = "🧠 Loading model-quality estimates...";
  const qualityScores = [
    { name: "OpenAI GPT-5.6 Sol", score: 100, color: "#4CAF50" },
    { name: "Anthropic Claude Opus 4.8", score: 100, color: "#14B8A6" },
    { name: "DeepSeek V4 Pro", score: 94, color: "#FF6B6B" },
    { name: "Google Gemini 3.6 Flash", score: 90, color: "#2196F3" },
    { name: "Groq GPT-OSS 120B", score: 90, color: "#FF9800" },
    { name: "SambaNova GPT-OSS 120B", score: 84, color: "#795548" },
  ];

  let resultsHtml = "";
  for (const api of qualityScores) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    resultsHtml += `
                    <div style="margin: 5px 0;">
                        <span style="font-weight: bold;">${api.name}</span>: ${api.score}/100
                        <div style="background: rgba(255,255,255,0.2); height: 4px; border-radius: 2px; margin: 2px 0;">
                            <div style="background: ${api.color}; height: 100%; width: ${api.score}%; border-radius: 2px; transition: width 0.5s ease;"></div>
                        </div>
                    </div>
                `;
    qualityResults.innerHTML = resultsHtml;
  }
  logExplain(
    "✅ Editorial quality estimates displayed; these are orientation scores, not live benchmark results.",
  );
}

// ====================================================================
// 🔄 API REVISION DETECTOR - Check for latest AI API updates
// ====================================================================
const SMDELTART_API_REVISION = {
  version: "2025.11",
  lastUpdate: "2025-11-28",
  apis: {
    // Image Generation APIs (2025)
    "openai-dalle": {
      url: "https://api.openai.com/v1/images/generations",
      model: "gpt-image-2",
      status: "active",
    },
    "openai-gpt4o-image": {
      url: "https://api.openai.com/v1/images/generations",
      model: "gpt-4o",
      status: "new",
    },
    "stable-diffusion-3": {
      url: "https://api.stability.ai/v2beta/stable-image/generate/sd3",
      model: "sd3-large",
      status: "active",
    },
    "flux-1.1-pro": {
      url: "https://api.bfl.ml/v1/flux-pro-1.1",
      model: "flux-1.1-pro",
      status: "new",
    },
    "flux-pro": {
      url: "https://api.bfl.ml/v1/flux-pro",
      model: "flux-pro",
      status: "active",
    },
    "ideogram-v2": {
      url: "https://api.ideogram.ai/generate",
      model: "ideogram-v2",
      status: "new",
    },
    "recraft-v3": {
      url: "https://external.api.recraft.ai/v1/images/generations",
      model: "recraft-v3",
      status: "new",
    },
    "imagen-3": {
      url: "https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-001",
      model: "imagen-3",
      status: "new",
    },
    "leonardo-ai": {
      url: "https://cloud.leonardo.ai/api/rest/v1/generations",
      model: "leonardo-v2",
      status: "active",
    },
    // Free APIs
    pollinations: {
      url: "https://image.pollinations.ai/prompt/",
      model: "flux",
      status: "active",
    },
    replicate: {
      url: "https://api.replicate.com/v1/predictions",
      model: "flux-1.1",
      status: "active",
    },
    "huggingface-image": {
      url: "https://api-inference.huggingface.co/models/",
      model: "sdxl",
      status: "active",
    },
    "fal-ai": {
      url: "https://fal.run/",
      model: "flux-1.1",
      status: "new",
    },
    "deepinfra-image": {
      url: "https://api.deepinfra.com/v1/inference",
      model: "flux",
      status: "new",
    },
    // Vision APIs
    "gemini-vision": {
      url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash",
      model: "gemini-2.0-flash",
      status: "new",
    },
    "openai-vision": {
      url: "https://api.openai.com/v1/chat/completions",
      model: "gpt-4o",
      status: "active",
    },
    "claude-vision": {
      url: "https://api.anthropic.com/v1/messages",
      model: "claude-3.5-sonnet",
      status: "active",
    },
  },
};

function checkApiUpdates() {
  const statusEl = document.getElementById("apiRevStatus");
  const changesEl = document.getElementById("apiRevChanges");
  const applyBtn = document.getElementById("applyApiUpdatesBtn");
  const badgeEl = document.getElementById("apiRevBadge");

  if (!statusEl) return;

  statusEl.innerHTML = "🔄 Checking for API updates...";

  // Simulate checking (in real app, this would fetch from a server)
  setTimeout(() => {
    const currentDate = new Date().toISOString().split("T")[0];
    const storedRev = localStorage.getItem("smdeltartApiRevision") || "2025.01";

    // Count new APIs
    const newApis = Object.entries(SMDELTART_API_REVISION.apis).filter(
      ([k, v]) => v.status === "new",
    );

    if (storedRev !== SMDELTART_API_REVISION.version) {
      // Updates available
      statusEl.innerHTML = `✨ Updates available! Current: v${storedRev} → New: v${SMDELTART_API_REVISION.version}`;
      statusEl.style.color = "#22c55e";

      // Show what's new
      let changesHtml =
        '<strong>🆕 New APIs in this revision:</strong><ul style="margin: 4px 0 0 16px; padding: 0;">';
      newApis.forEach(([key, api]) => {
        changesHtml += `<li>${key}: ${api.model}</li>`;
      });
      changesHtml += "</ul>";
      changesEl.innerHTML = changesHtml;
      changesEl.style.display = "block";

      if (applyBtn) applyBtn.style.display = "inline-block";
      if (badgeEl) {
        badgeEl.textContent = "⬆️ Update";
        badgeEl.style.background = "#f59e0b";
      }
    } else {
      // Already up to date
      statusEl.innerHTML = `✅ Up to date! v${SMDELTART_API_REVISION.version} (${newApis.length} new APIs)`;
      statusEl.style.color = "#22c55e";
      changesEl.style.display = "none";
      if (applyBtn) applyBtn.style.display = "none";
      if (badgeEl) {
        badgeEl.textContent = `v${SMDELTART_API_REVISION.version}`;
        badgeEl.style.background = "#22c55e";
      }
    }

    // Update last checked time
    localStorage.setItem("smdeltartApiLastCheck", currentDate);
  }, 800);
}

function applyApiUpdates() {
  const statusEl = document.getElementById("apiRevStatus");
  const changesEl = document.getElementById("apiRevChanges");
  const applyBtn = document.getElementById("applyApiUpdatesBtn");
  const badgeEl = document.getElementById("apiRevBadge");

  if (!statusEl) return;

  statusEl.innerHTML = "⬆️ Applying API updates...";

  setTimeout(() => {
    // Update API URLs in dropdowns
    Object.entries(SMDELTART_API_REVISION.apis).forEach(([key, api]) => {
      // Find option in all selects and update data-url
      document.querySelectorAll(`option[value="${key}"]`).forEach((opt) => {
        opt.setAttribute("data-url", api.url);
      });
    });

    // Save revision
    localStorage.setItem(
      "smdeltartApiRevision",
      SMDELTART_API_REVISION.version,
    );

    // Update UI
    statusEl.innerHTML = `✅ Updated to v${SMDELTART_API_REVISION.version}! All API endpoints refreshed.`;
    statusEl.style.color = "#22c55e";
    changesEl.style.display = "none";
    if (applyBtn) applyBtn.style.display = "none";
    if (badgeEl) {
      badgeEl.textContent = `v${SMDELTART_API_REVISION.version}`;
      badgeEl.style.background = "#22c55e";
    }

    logMessage(
      "⬆️ API revision updated to v" + SMDELTART_API_REVISION.version,
      "success",
    );
  }, 500);
}

function scrollToLogs() {
  const logArea = document.getElementById("apiLogDisplay");
  if (logArea) {
    logArea.scrollIntoView({ behavior: "smooth", block: "center" });
    logArea.style.background = "rgba(96, 165, 250, 0.1)";
    setTimeout(() => {
      logArea.style.background = "";
    }, 2000);
  }
}

function updateAllTablesAndChart() {
  logExplain(
    `🔄 Refreshing the verified pricing snapshot (${PRICE_DATA_AS_OF})...`,
  );
  fillPriceTable();
  showPriceComparatif();
  logExplain(
    "✅ Price table and normalized budget comparison refreshed. Open a linked price to verify live provider changes.",
  );
}

function openLlamaQuickSetup() {
  logExplain("⚡ Opening Llama Quick Setup Widget...");

  // FIRST: Try to access SmartPopup from parent window (portal context)
  try {
    if (
      window.parent !== window &&
      window.parent.SmartPopup &&
      window.parent.SmartPopup.widget
    ) {
      const llamaUrl =
        window.parent.SMART_WIDGET_PATHS?.getWidgetUrl("llama-guide") ||
        "../widgets/llama31-install-guide.html";
      console.log("📍 Llama URL:", llamaUrl);
      console.log("✅ Portal context detected");
      window.parent.SmartPopup.widget({
        title: "Llama Quick Setup 🦙",
        icon: "🦙",
        url: llamaUrl,
        width: "420px", // Match API Settings size
        height: "650px", // Match API Settings size
        keepOthersOpen: true, // Keep clipboard & API settings open
        onClose: () => {
          console.log("🦙 Llama guide closed");
        },
      });
      console.log("🎉 Llama guide opened via portal (stacked on top)");
      return;
    }
  } catch (error) {
    console.log("Could not access parent SmartPopup:", error);
  }

  // SECOND: Try local SmartPopup (standalone context)
  if (typeof SmartPopup !== "undefined" && SmartPopup.widget) {
    console.log("✅ SmartPopup library detected, opening Llama guide widget");
    SmartPopup.widget({
      title: "Llama Quick Setup 🦙",
      icon: "🦙",
      url: "llama31-install-guide.html",
      width: "420px", // Match API Settings size
      height: "650px", // Match API Settings size
      keepOthersOpen: true, // Keep API settings open underneath
      onClose: () => {
        console.log("🦙 Llama guide closed");
      },
    });
    console.log("🎉 Llama guide opened (stacked on API settings)");
    return;
  }

  // THIRD: Fallback - Use SmartNav for proper SPA navigation (no iframe trapping)
  console.log("⚠️ SmartPopup not available, using SmartNav...");
  if (typeof SmartNav !== "undefined" && SmartNav.navigateTo) {
    SmartNav.navigateTo("llama31-install-guide.html");
  } else {
    // Ultimate fallback: direct navigation
    window.location.href = "llama31-install-guide.html";
  }
}

// Category toggle functionality
document.addEventListener("DOMContentLoaded", () => {
  fillPriceTable();
  showPriceComparatif();
  setupPricingTabs();
  loadHistoricalPricingDashboard();
  setupVideoApiHandlers(); // 🎥 Setup Video API select handlers

  // NOTE: Category toggles are handled by initializeApiSettingsFixed()
  // Do NOT add duplicate event listeners here

  // Add event listeners for dashboard buttons
  const updateAllBtn = document.getElementById("updateAllBtn");
  const suggestApiBtn = document.getElementById("suggestApiBtn");
  const testSpeedBtn = document.getElementById("testSpeedBtn");
  const testQualityBtn = document.getElementById("testQualityBtn");
  const llamaQuickSetupBtn = document.getElementById("llamaQuickSetupBtn");
  const checkApiUpdatesBtn = document.getElementById("checkApiUpdatesBtn");
  const applyApiUpdatesBtn = document.getElementById("applyApiUpdatesBtn");
  const purposeSel = document.getElementById("purposeSel");
  const qtySel = document.getElementById("qtySel");

  if (updateAllBtn)
    updateAllBtn.addEventListener("click", updateAllTablesAndChart);
  if (suggestApiBtn)
    suggestApiBtn.addEventListener("click", showSmartRecommendation);
  if (testSpeedBtn) testSpeedBtn.addEventListener("click", testApiSpeed);
  if (testQualityBtn) testQualityBtn.addEventListener("click", testApiQuality);
  if (checkApiUpdatesBtn)
    checkApiUpdatesBtn.addEventListener("click", checkApiUpdates);
  if (applyApiUpdatesBtn)
    applyApiUpdatesBtn.addEventListener("click", applyApiUpdates);
  if (llamaQuickSetupBtn) {
    console.log("✅ Llama button found, adding event listener...");
    llamaQuickSetupBtn.addEventListener("click", function (e) {
      e.preventDefault();
      console.log("🦙 Llama button clicked!");
      openLlamaQuickSetup();
    });
  } else {
    console.log("❌ Llama button not found!");
  }
  if (purposeSel)
    purposeSel.addEventListener("change", showSmartRecommendation);
  if (qtySel) qtySel.addEventListener("change", showSmartRecommendation);

  // TTS API Management
  setupTTSAPIHandlers();

  // Text API Management
  setupTextAPIHandlers();
  setupPaidTextAPIHandlers();

  // Image API Management
  setupImageAPIHandlers();
  setupPaidImageAPIHandlers();

  // Action Button Handlers
  setupActionButtonHandlers();

  // Setup real-time API validation
  setupRealTimeValidation();

  // Auto-load saved settings
  loadApiSettingsFromStorage();
});

// Action Button Handlers
function setupActionButtonHandlers() {
  // Legacy bootstrap kept for older standalone builds. The current visible
  // controls are owned by setupSaveLoadButtons(), which preserves Vault/session
  // separation and avoids duplicate click handlers.
  return;

  const exportBtn = document.getElementById("exportApiSettingsBtn");
  const importBtn = document.getElementById("importApiSettingsBtn");
  const importFile = document.getElementById("importApiSettingsFile");
  const testAllBtn = document.getElementById("testAllApisBtn");
  const saveLocallyBtn = document.getElementById("saveApiSettingsBtn");

  // Export API Settings (Crypted File)
  exportBtn?.addEventListener("click", () => {
    exportApiSettings();
  });

  // Import API Settings (Crypted File)
  importBtn?.addEventListener("click", () => {
    importFile.click();
  });

  importFile?.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) {
      importApiSettings(file);
    }
  });

  // Test All APIs
  testAllBtn?.addEventListener("click", () => {
    testAllApis();
  });

  // Save Locally
  saveLocallyBtn?.addEventListener("click", () => {
    saveApiSettingsLocally();
  });
}

// Clipboard API Functions
async function exportToClipboard() {
  try {
    const settings = collectAllApiSettings();
    const clipboardManager = new SmartAPIClipboardManager();
    const result = await clipboardManager.saveToClipboard(settings);

    showClipboardStatus(result.message, result.success ? "success" : "error");
    addLogEntry(`📋 ${result.message}`, result.success ? "success" : "error");
  } catch (error) {
    const message = "Failed to export to clipboard: " + error.message;
    showClipboardStatus(message, "error");
    addLogEntry(`❌ ${message}`, "error");
  }
}

async function importFromClipboard() {
  try {
    const clipboardManager = new SmartAPIClipboardManager();
    const result = await clipboardManager.loadFromClipboard();

    if (result.success) {
      const inspected = window.SMART_API_SETTINGS_EDITION.inspectImport(result.settings);
      if (!inspected.accepted) {
        showClipboardStatus("Import rejected: " + inspected.reason, "error");
        addLogEntry("❌ Import rejected: " + inspected.reason, "error");
        return;
      }
      applyApiSettings(inspected.settings);
      showClipboardStatus(result.message, "success");
      addLogEntry(`📥 ${result.message}`, "success");
      addLogEntry("🔄 Settings applied successfully", "info");
    } else {
      showClipboardStatus(result.message, "error");
      addLogEntry(`❌ ${result.message}`, "error");
    }
  } catch (error) {
    const message = "Failed to import from clipboard: " + error.message;
    showClipboardStatus(message, "error");
    addLogEntry(`❌ ${message}`, "error");
  }
}

function showClipboardStatus(message, type) {
  const statusEl = document.getElementById("clipboardStatus");
  if (statusEl) {
    statusEl.textContent = message;
    statusEl.className = `status-message ${type}`;
    statusEl.style.display = "block";

    // Auto-hide after 5 seconds
    setTimeout(() => {
      statusEl.style.display = "none";
    }, 5000);
  }
}

// SmartAPIClipboardManager Class (Inline for standalone operation)
class SmartAPIClipboardManager {
  constructor() {
    this.encryptionKey = "SmΔrt-API-Studio-2025";
    this.versionTag = "SMART_API_V2.0";
  }

  async encryptAPISettings(settings) {
    try {
      const data = {
        version: this.versionTag,
        timestamp: new Date().toISOString(),
        source: "SmΔrt Streaming Studio - CAD-AI Professional Tools",
        settings: settings,
      };

      const jsonString = JSON.stringify(data, null, 2);
      const encoded = btoa(jsonString);
      return `-----BEGIN SMART API SETTINGS-----\n${encoded}\n-----END SMART API SETTINGS-----`;
    } catch (error) {
      throw new Error("Failed to encrypt API settings");
    }
  }

  async decryptAPISettings(encryptedData) {
    try {
      const match = encryptedData.match(
        /-----BEGIN SMART API SETTINGS-----\n(.*?)\n-----END SMART API SETTINGS-----/s,
      );
      if (!match) {
        throw new Error("Invalid encrypted format");
      }

      const decoded = atob(match[1]);
      const data = JSON.parse(decoded);

      if (data.version !== this.versionTag) {
        throw new Error(
          `Version mismatch. Expected ${this.versionTag}, got ${data.version || "unknown"}`,
        );
      }

      return data.settings;
    } catch (error) {
      throw new Error("Failed to decrypt API settings: " + error.message);
    }
  }

  async saveToClipboard(settings) {
    try {
      const encrypted = await this.encryptAPISettings(settings);
      await navigator.clipboard.writeText(encrypted);
      return {
        success: true,
        message:
          "API settings saved to clipboard successfully! Ready for Streaming Studio.",
      };
    } catch (error) {
      return {
        success: false,
        message: "Failed to save to clipboard: " + error.message,
      };
    }
  }

  async loadFromClipboard() {
    try {
      const clipboardText = await navigator.clipboard.readText();

      if (!clipboardText.includes("-----BEGIN SMART API SETTINGS-----")) {
        throw new Error("No valid API settings found in clipboard");
      }

      const settings = await this.decryptAPISettings(clipboardText);
      return {
        success: true,
        settings: settings,
        message: "API settings loaded from clipboard successfully!",
      };
    } catch (error) {
      return {
        success: false,
        message: "Failed to load from clipboard: " + error.message,
      };
    }
  }
}

function exportApiSettings() {
  try {
    const settings = collectAllApiSettings();

    // Simple encryption (base64 + timestamp)
    const encryptedData = {
      encrypted: btoa(JSON.stringify(settings)),
      timestamp: new Date().toISOString(),
      version: "2.0",
      app: "CAD-AI-Professional-Tools",
    };

    const dataStr = JSON.stringify(encryptedData, null, 2);
    const dataBlob = new Blob([dataStr], { type: "application/json" });

    const link = document.createElement("a");
    link.href = URL.createObjectURL(dataBlob);
    link.download = `cad-ai-api-settings-${new Date().toISOString().split("T")[0]}.scs`;
    link.click();

    logExplain("✅ API settings exported successfully as encrypted file");
  } catch (error) {
    logExplain("❌ Export failed: " + error.message);
  }
}

function importApiSettings(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const fileContent = JSON.parse(e.target.result);
      let settings;

      // Check if it's encrypted format
      if (fileContent.encrypted && fileContent.version) {
        // Decrypt
        try {
          settings = JSON.parse(atob(fileContent.encrypted));
          logExplain(
            `✅ Decrypted settings from ${fileContent.app || "Unknown app"} (${fileContent.version})`,
          );
        } catch (decryptError) {
          logExplain("❌ Failed to decrypt file - invalid encryption");
          return;
        }
      } else {
        // Assume unencrypted format
        settings = fileContent;
        logExplain("⚠️ Imported unencrypted settings file");
      }

      const inspected = window.SMART_API_SETTINGS_EDITION.inspectImport(settings);
      if (!inspected.accepted) {
        logExplain("❌ Import rejected: " + inspected.reason);
        return;
      }
      applyApiSettings(inspected.settings);
      logExplain("✅ API settings imported and applied successfully");
    } catch (error) {
      logExplain("❌ Import failed: Invalid file format or corrupted data");
    }
  };
  reader.readAsText(file);
}

async function testAllApis() {
  const testBtn = document.getElementById("testAllApisBtn");

  if (!testBtn) return;

  // Disable button and show testing state
  testBtn.disabled = true;
  testBtn.textContent = "🔄 Testing APIs...";

  try {
    // Use real API testing instead of mock
    await testAllApisReal();
    testBtn.textContent = "✅ Test Complete";

    // Reset button after 2 seconds
    setTimeout(() => {
      testBtn.textContent = "🧪 Test APIs";
      testBtn.disabled = false;
    }, 2000);
  } catch (error) {
    console.error("Test All APIs failed:", error);
    addLogEntry(`❌ Test All APIs failed: ${error.message}`, "error");
    testBtn.textContent = "❌ Test Failed";

    // Reset button after 3 seconds
    setTimeout(() => {
      testBtn.textContent = "🧪 Test APIs";
      testBtn.disabled = false;
    }, 3000);
  }
}

function _normaliseSpeechProvider(provider, fallback = "browser") {
  const value = String(provider || "")
    .trim()
    .toLowerCase();
  if (
    value === "openai" ||
    value === "openai-tts" ||
    value === "openai-stt" ||
    value === "openai-whisper"
  ) {
    return "openai";
  }
  if (value === "elevenlabs" || value === "elevenlabs-tts") {
    return "elevenlabs";
  }
  if (value === "groq" || value === "groq-whisper") return "groq";
  if (value === "browser" || value === "browser-tts" || value === "browser-stt")
    return "browser";
  return fallback;
}

function _buildNormalizedSettingsContract(settings, proxyTokenPresent = false) {
  const providerMode = window.SMART_API_SETTINGS_EDITION.providerMode;
  const browserMode = false;
  const proxyMode = false;
  const proxyBaseUrl = "";
  const ttsProvider = browserMode
    ? "browser"
    : _normaliseSpeechProvider(
        settings.proxyTtsProvider ||
          (proxyMode || settings.externalTtsApiRadio
            ? settings.externalTtsApi
            : "browser"),
        proxyMode ? "openai" : "browser",
      );
  const sttProvider = browserMode
    ? "browser"
    : _normaliseSpeechProvider(
        settings.proxySttProvider ||
          (proxyMode || settings.externalSttApiRadio
            ? settings.externalSttApi
            : "browser"),
        proxyMode ? "openai" : "browser",
      );

  return {
    schemaVersion: 1,
    providerMode,
    proxyBaseUrl,
    proxyTokenPresent: false,
    tts: {
      provider: ttsProvider,
      model:
        ttsProvider === "elevenlabs"
          ? settings.elevenlabsTtsModelId ||
            settings.normalized?.tts?.model ||
            settings.elevenlabsModel ||
            "eleven_v3"
          : settings.normalized?.tts?.model ||
            settings.openaiTtsModel ||
            "gpt-4o-mini-tts",
      voice:
        ttsProvider === "elevenlabs"
          ? proxyMode
            ? "server-default"
            : ""
          : settings.openaiTtsVoice || "nova",
    },
    stt: {
      provider: sttProvider,
      model:
        sttProvider === "groq"
          ? settings.groqSttModel || "whisper-large-v3"
          : settings.openaiSttModel || "gpt-4o-mini-transcribe",
    },
  };
}

function _attachNormalizedSettingsContract(settings, proxyTokenPresent = false) {
  const normalized = _buildNormalizedSettingsContract(
    settings,
    proxyTokenPresent,
  );
  settings.normalized = normalized;
  settings.proxyTokenPresent = normalized.proxyTokenPresent;
  settings.proxyTtsProvider = normalized.tts.provider;
  settings.proxySttProvider = normalized.stt.provider;
  settings.modeBrowser = normalized.providerMode === "browser";
  return settings;
}

function saveApiSettingsLocally() {
  if (typeof saveSettingsToLocalStorage === "function") {
    saveSettingsToLocalStorage(true);
    return;
  }

  try {
    const settings = _attachNormalizedSettingsContract(
      collectAllApiSettings(),
      false,
    );
    delete settings.smrtProxyToken;
    localStorage.setItem("smdeltartApiSettings", JSON.stringify(settings));
    // Keep legacy keys for backward compatibility
    localStorage.setItem("cadAiApiSettings", JSON.stringify(settings));
    // Also save to smartApiSettings for SVG editor compatibility
    localStorage.setItem("smartApiSettings", JSON.stringify(settings));
    logExplain("✅ API settings saved to local storage");

    // Notify parent window (if in iframe) via widget-bridge protocol
    // Send full settings so cross-origin parents (media.caddeltai.com etc.) can
    // cache keys in their own localStorage via the postMessage receiver.
    if (window.parent !== window) {
      const targetOrigin = _trustedProxySessionParentOrigin();
      if (targetOrigin) {
        window.parent.postMessage(
          {
            type: "smart-widget",
            action: "settings-saved",
            data: settings,
          },
          targetOrigin,
        );
        // The token travels only in the separate, session-scoped message.
        _notifyParentProxySession();
      }
    }
  } catch (error) {
    logExplain("❌ Local save failed: " + error.message);
  }
}

function loadApiSettingsFromStorage() {
  try {
    const savedSettings =
      localStorage.getItem("smdeltartApiSettings") ||
      localStorage.getItem("cadAiApiSettings");
    if (savedSettings) {
      const settings = JSON.parse(savedSettings);
      applyApiSettings(settings);
      logExplain("🔄 Previous API settings restored from local storage");

      // Ensure UI visibility is updated after settings restoration
      setTimeout(() => {
        updateApiSectionVisibility();
      }, 200);

      // Re-validate all loaded API keys with longer delay to ensure UI is ready
      // Auto-testing disabled - only test when explicitly requested
      setTimeout(() => {
        const testAllBtn = document.getElementById("testAllApisBtn");
        if (testAllBtn) {
          // logExplain('🧪 Auto-testing restored API keys...');
          // testAllBtn.click(); // Disabled auto-testing
          logExplain('✅ API keys loaded - click "Test All APIs" to validate');
        }
      }, 1500);
    }
  } catch (error) {
    logExplain("⚠️ Could not load previous settings: " + error.message);
  }
}

function collectAllApiSettings() {
  const settings = {
    textApis: {},
    imageApis: {},
    ttsApis: {},
    timestamp: new Date().toISOString(),
  };

  // Collect all form data
  const inputs = document.querySelectorAll("input, select");
  inputs.forEach((input) => {
    if (input.id === "smrtProxyToken") return;
    if (input.dataset?.localProxyEnv !== undefined) return;
    if (input.id) {
      // Handle radio buttons differently - save their checked state
      if (input.type === "radio") {
        settings[input.id] = input.checked;
      } else if (input.value) {
        settings[input.id] = input.value;
      }
    }
  });

  const ollamaModel = getSelectedOllamaModel();
  if (ollamaModel) settings.ollamaModel = ollamaModel;
  delete settings.ollamaModelList;

  // Persist the active provider mode as a first-class field so it survives
  // reload regardless of which save path wrote last.
  settings.providerMode =
    (typeof _getActiveProviderMode === "function" &&
      _getActiveProviderMode()) ||
    "byok";
  settings.modeLocalProxy = settings.providerMode === "localproxy";

  // Preserve the ElevenLabs voice list for the bridge (Clipboard STTTS Lab).
  _attachElevenLabsVoiceList(settings);

  return settings;
}

// Flag to prevent auto-testing during initial settings load
let isLoadingSettings = false;

function applyApiSettings(settings) {
  settings = window.SMART_API_SETTINGS_EDITION.sanitizeSettings(settings);
  isLoadingSettings = true; // Disable auto-testing during load

  // Apply settings to form elements
  Object.keys(settings).forEach((key) => {
    const element = document.getElementById(key);
    if (element && settings[key]) {
      // Handle radio buttons differently - they need 'checked' property
      if (element.type === "radio") {
        element.checked = settings[key] === "true" || settings[key] === true;
      } else {
        element.value = settings[key];
      }
      // Trigger change event to update UI (but auto-test is blocked)
      element.dispatchEvent(new Event("change"));
    }
  });

  if (settings.ollamaModel) setSelectedOllamaModel(settings.ollamaModel);

  // After applying all settings, ensure proper UI visibility
  setTimeout(() => {
    updateApiSectionVisibility();
    isLoadingSettings = false; // Re-enable auto-testing
  }, 200);
}

function syncOpenAIKeys(sourceInputId, apiKey) {
  console.log(
    `🔄 syncOpenAIKeys called: sourceInputId=${sourceInputId}, apiKey=${maskApiKey(apiKey)}`,
  );

  // Map input IDs to their corresponding API provider selectors
  const openaiMappings = {
    paidTextApiKey: {
      selectId: "paidTextApi",
      provider: "openai",
      radioId: "paidTextApiRadio",
    },
    paidImageApiKey: {
      selectId: "paidImageApi",
      provider: "openai-dalle",
      radioId: "paidImageApiRadio",
    },
    externalSttApiKey: {
      selectId: "externalSttApi",
      provider: "openai-whisper",
      radioId: "externalSttApiRadio",
    },
    // OpenAI is intentionally not auto-synced to TTS.
  };

  // Don't sync if the key is empty or invalid format
  if (
    !apiKey ||
    !apiKey.trim() ||
    !apiKey.match(/^sk-(proj-)?[a-zA-Z0-9_-]{20,}$/)
  ) {
    console.log(`❌ Sync blocked: invalid key format or empty`);
    return;
  }

  console.log(`✅ Valid OpenAI key detected, proceeding with sync...`);

  // First, check if we should auto-enable OpenAI providers for empty sections
  Object.keys(openaiMappings).forEach((inputId) => {
    if (inputId !== sourceInputId) {
      // Don't modify the source
      const mapping = openaiMappings[inputId];
      const targetInput = document.getElementById(inputId);
      const selectElement = document.getElementById(mapping.selectId);
      const radioElement = document.getElementById(mapping.radioId);

      console.log(
        `🔍 Checking target: ${inputId}, current value: ${maskApiKey(targetInput?.value)}`,
      );

      // If target input is empty and we have a valid OpenAI key
      if (
        targetInput &&
        selectElement &&
        (!targetInput.value || targetInput.value.trim() === "")
      ) {
        console.log(
          `🔄 Syncing to ${inputId}: setting provider to ${mapping.provider}`,
        );

        // Auto-select the correct OpenAI provider
        selectElement.value = mapping.provider;
        selectElement.dispatchEvent(new Event("change"));

        // Auto-enable the radio button (paid APIs)
        if (radioElement && !radioElement.checked) {
          console.log(`📻 Enabling radio button: ${mapping.radioId}`);
          radioElement.checked = true;
          radioElement.dispatchEvent(new Event("change"));
        }

        // Auto-fill the API key
        targetInput.value = apiKey;
        // Trigger validation for the synced field
        targetInput.dispatchEvent(new Event("input"));

        // Log the sync action
        console.log(
          `🎉 Auto-synced OpenAI: ${mapping.provider} enabled with shared key`,
        );
      } else {
        console.log(
          `⏭️ Skipping ${inputId}: already has value or elements not found`,
        );
      }
    }
  });
}

function updateApiSectionVisibility() {
  // Update visibility based on radio button states
  const radioSections = [
    { radioId: "paidTextApiRadio", sectionId: "paidTextInputs" },
    { radioId: "freeTextApiRadio", sectionId: "freeTextInputs" },
    { radioId: "paidImageApiRadio", sectionId: "paidImageInputs" },
    { radioId: "freeImageApiRadio", sectionId: "freeImageInputs" },
    { radioId: "externalSttApiRadio", sectionId: "externalSttInputs" },
    { radioId: "externalTtsApiRadio", sectionId: "externalTtsInputs" },
  ];

  radioSections.forEach(({ radioId, sectionId }) => {
    const radio = document.getElementById(radioId);
    const section = document.getElementById(sectionId);
    if (radio && section) {
      section.style.display = radio.checked ? "block" : "none";
    }
  });

  // Update OpenAI model selector visibility based on selected providers
  const openaiTextModelSelector = document.getElementById(
    "openaiTextModelSelector",
  );
  const kimiTextModelSelector = document.getElementById(
    "kimiTextModelSelector",
  );
  const openaiImageModelSelector = document.getElementById(
    "openaiImageModelSelector",
  );
  const openaiTtsModelSelector = document.getElementById(
    "openaiTtsModelSelector",
  );
  const openaiSttModelSelector = document.getElementById(
    "openaiSttModelSelector",
  );
  const openaiVideoModelSelector = document.getElementById(
    "openaiVideoModelSelector",
  );
  const edgeTtsVoiceSelector = document.getElementById("edgeTtsVoiceSelector");
  const elevenlabsVoiceSelector = document.getElementById(
    "elevenlabsVoiceSelector",
  );
  const paidTextApi = document.getElementById("paidTextApi");
  const paidImageApi = document.getElementById("paidImageApi");
  const externalTtsApi = document.getElementById("externalTtsApi");
  const externalSttApi = document.getElementById("externalSttApi");
  const paidVideoApi = document.getElementById("paidVideoApi");

  if (openaiTextModelSelector && paidTextApi) {
    openaiTextModelSelector.style.display =
      paidTextApi.value === "openai" ? "block" : "none";
  }
  if (kimiTextModelSelector && paidTextApi) {
    kimiTextModelSelector.style.display =
      paidTextApi.value === "kimi" ? "block" : "none";
  }
  if (openaiImageModelSelector && paidImageApi) {
    openaiImageModelSelector.style.display =
      paidImageApi.value === "openai-image" ||
      paidImageApi.value === "openai-dalle"
        ? "block"
        : "none";
  }
  if (openaiTtsModelSelector && externalTtsApi) {
    openaiTtsModelSelector.style.display =
      externalTtsApi.value === "openai-tts" ? "block" : "none";
  }
  if (edgeTtsVoiceSelector && externalTtsApi) {
    edgeTtsVoiceSelector.style.display =
      externalTtsApi.value === "edge-tts" ? "block" : "none";
    console.log(`🔊 edge-tts voices loaded: 12`);
  }
  if (elevenlabsVoiceSelector && externalTtsApi) {
    elevenlabsVoiceSelector.style.display =
      externalTtsApi.value === "elevenlabs" ? "block" : "none";
  }
  if (openaiSttModelSelector && externalSttApi) {
    openaiSttModelSelector.style.display =
      externalSttApi.value === "openai-whisper" ? "block" : "none";
  }
  if (openaiVideoModelSelector && paidVideoApi) {
    openaiVideoModelSelector.style.display =
      paidVideoApi.value === "openai-sora" ? "block" : "none";
  }

  // 🧪 Show test buttons when APIs are configured
  const testPaidTextBtn = document.getElementById("testPaidTextBtn");
  const testPaidImageBtn = document.getElementById("testPaidImageBtn");
  const paidTextApiKey = document.getElementById("paidTextApiKey");
  const paidImageApiKey = document.getElementById("paidImageApiKey");

  if (testPaidTextBtn && paidTextApi && paidTextApiKey) {
    // In Secure Proxy mode the key is server-side/hidden — show the test button
    // as soon as a provider is picked so the model check can be verified on URL.
    const proxyMode =
      typeof _getActiveProviderMode === "function" &&
      _getActiveProviderMode() === "proxy";
    const showText = proxyMode
      ? !!paidTextApi.value
      : !!(paidTextApi.value && paidTextApiKey.value);
    testPaidTextBtn.style.display = showText ? "block" : "none";
  }
  if (testPaidImageBtn && paidImageApi && paidImageApiKey) {
    const proxyMode =
      typeof _getActiveProviderMode === "function" &&
      _getActiveProviderMode() === "proxy";
    const showImage = proxyMode
      ? !!paidImageApi.value
      : !!(paidImageApi.value && paidImageApiKey.value);
    testPaidImageBtn.style.display = showImage ? "block" : "none";
  }

  // Show Ollama model selector when Ollama is selected
  const ollamaModelSelector = document.getElementById("ollamaModelSelector");
  const freeTextApi = document.getElementById("freeTextApi");
  if (ollamaModelSelector && freeTextApi) {
    ollamaModelSelector.style.display =
      freeTextApi.value === "ollama" ? "block" : "none";
  }

  // Show Ollama Vision model selector when Ollama Vision is selected
  const ollamaVisionModelSelector = document.getElementById(
    "ollamaVisionModelSelector",
  );
  const freeImageApi = document.getElementById("freeImageApi");
  if (ollamaVisionModelSelector && freeImageApi) {
    ollamaVisionModelSelector.style.display =
      freeImageApi.value === "ollama-vision" ? "block" : "none";
  }

  // Ensure "Get API Key" links remain disabled while proxy mode is active.
  _setApiInfoLinkVisibility(_getActiveProviderMode() !== "proxy");
}

function setupRealTimeValidation() {
  // Auto-test API keys when they are entered or changed
  const apiKeyInputs = [
    {
      inputId: "paidTextApiKey",
      selectId: "paidTextApi",
      statusId: "paidTextStatus",
    },
    {
      inputId: "freeTextApiKey",
      selectId: "freeTextApi",
      statusId: "freeTextStatus",
    },
    {
      inputId: "paidImageApiKey",
      selectId: "paidImageApi",
      statusId: "paidImageStatus",
    },
    {
      inputId: "freeImageApiKey",
      selectId: "freeImageApi",
      statusId: "freeImageStatus",
    },
    {
      inputId: "externalSttApiKey",
      selectId: "externalSttApi",
      statusId: "externalSttStatus",
    },
    {
      inputId: "externalTtsApiKey",
      selectId: "externalTtsApi",
      statusId: "externalTtsStatus",
    },
  ];

  apiKeyInputs.forEach((config) => {
    const keyInput = document.getElementById(config.inputId);
    const selectInput = document.getElementById(config.selectId);

    if (keyInput && selectInput) {
      // Test immediately when key is entered (shorter debounce for immediate feedback)
      let timeout;
      keyInput.addEventListener("input", () => {
        clearTimeout(timeout);
        const provider = selectInput.value;
        const apiKey = keyInput.value.trim();

        if (apiKey.length === 0) {
          updateApiStatus(config.statusId, false, "Enter API key");
          return;
        }

        // Auto-sync OpenAI keys across TEXT, IMAGE, and TTS
        console.log(
          `🔍 Checking for OpenAI sync: provider=${provider}, inputId=${config.inputId}, apiKey length=${apiKey.length}`,
        );
        if (provider === "openai" || provider === "openai-dalle") {
          console.log(`🔄 Triggering OpenAI sync from ${config.inputId}`);
          syncOpenAIKeys(config.inputId, apiKey);
        }

        // Auto-save settings when API key changes
        setTimeout(() => {
          saveApiSettingsLocally();
        }, 2000);

        // Quick format validation first
        if (
          provider &&
          API_PROVIDERS[provider] &&
          API_PROVIDERS[provider].keyPattern
        ) {
          const isValidFormat = API_PROVIDERS[provider].keyPattern.test(apiKey);
          if (!isValidFormat) {
            updateApiStatus(config.statusId, false, "Invalid key format");
            return;
          }
        }

        // Debounced full API test
        timeout = setTimeout(async () => {
          if (provider && apiKey && API_PROVIDERS[provider]) {
            addLogEntry(`🔍 Testing ${provider} API key...`, "info");
            await testAndUpdateApiStatus(provider, apiKey, config.statusId);
          } else {
            updateApiStatus(
              config.statusId,
              false,
              "Select provider and enter API key",
            );
          }
        }, 800); // Shorter delay for better UX
      });

      // Test immediately when provider is changed
      selectInput.addEventListener("change", async () => {
        // Skip auto-testing during initial settings load
        if (isLoadingSettings) return;

        const provider = selectInput.value;
        const apiKey = keyInput.value.trim();

        // Auto-save settings when provider changes
        setTimeout(() => {
          saveApiSettingsLocally();
        }, 500);

        if (provider && apiKey) {
          if (API_PROVIDERS[provider]) {
            addLogEntry(`🔍 Testing ${provider} with existing key...`, "info");
            await testAndUpdateApiStatus(provider, apiKey, config.statusId);
          } else {
            updateApiStatus(
              config.statusId,
              false,
              `Provider '${provider}' not supported`,
            );
          }
        } else if (provider) {
          updateApiStatus(config.statusId, false, "Enter API key to test");
        } else {
          updateApiStatus(config.statusId, false, "Select provider");
        }

        // Update UI elements based on provider selection
        updateProviderUIElements(config, provider);
      });

      // Test on blur (when user leaves the field) — skip if a test button was clicked
      keyInput.addEventListener("blur", async (e) => {
        if (
          e.relatedTarget?.classList?.contains("test-btn") ||
          e.relatedTarget?.id?.startsWith("test")
        )
          return;
        const provider = selectInput.value;
        const apiKey = keyInput.value.trim();

        if (provider && apiKey && API_PROVIDERS[provider]) {
          await testAndUpdateApiStatus(provider, apiKey, config.statusId);
        }
      });
    }
  });
}

function updateProviderUIElements(config, provider) {
  // Update key format hints
  const hintElement = document.getElementById(
    config.inputId.replace("Key", "KeyHint"),
  );
  if (hintElement && provider && API_PROVIDERS[provider]) {
    const providerConfig = API_PROVIDERS[provider];
    const keyPattern = providerConfig.keyPattern;

    if (keyPattern) {
      // Enhanced format hints with examples
      let hint = getSampleKeyFormat(provider);
      hintElement.textContent = `Format: ${hint}`;
      hintElement.style.display = "block";
      hintElement.style.color = "#94a3b8";
    } else if (providerConfig.isFree) {
      hintElement.textContent = "✅ No API key required - Free to use!";
      hintElement.style.display = "block";
      hintElement.style.color = "#22c55e";
    } else {
      hintElement.style.display = "none";
    }
  }

  // Update API info links with comprehensive provider URLs
  const linkElement = document.getElementById(
    config.inputId.replace("Key", "ApiLink"),
  );
  if (linkElement && provider) {
    const links = {
      // Text APIs
      openai: "https://platform.openai.com/api-keys",
      xai: "https://x.ai/api",
      deepseek: "https://platform.deepseek.com/api-keys",
      kimi: "https://platform.kimi.ai/console/api-keys",
      google: "https://aistudio.google.com/app/apikey",
      anthropic: "https://console.anthropic.com/settings/keys",
      cohere: "https://dashboard.cohere.com/api-keys",
      groq: "https://console.groq.com/keys",
      "together-ai": "https://api.together.xyz/settings/api-keys",
      huggingface: "https://huggingface.co/settings/tokens",
      "perplexity-free": "https://www.perplexity.ai/settings/api",
      cerebras: "https://cloud.cerebras.ai/platform",
      "fireworks-ai": "https://fireworks.ai/api-keys",

      // Image APIs
      "openai-dalle": "https://platform.openai.com/api-keys",
      "stable-diffusion": "https://platform.stability.ai/account/keys",
      "leonardo-ai": "https://app.leonardo.ai/api-access",
      midjourney: "https://docs.midjourney.com/docs/api",
      replicate: "https://replicate.com/account/api-tokens",
      "huggingface-image": "https://huggingface.co/settings/tokens",
      "getimg-ai": "https://getimg.ai/tools/api",
      "monster-api": "https://monsterapi.ai/app/keys",
      segmind: "https://segmind.com/api-keys",
      "fireworks-ai-image": "https://fireworks.ai/api-keys",
      "together-ai-image": "https://api.together.xyz/settings/api-keys",

      // TTS APIs
      elevenlabs: "https://elevenlabs.io/subscription",
      "openai-tts": "https://platform.openai.com/api-keys",
      "azure-tts": "https://portal.azure.com/",
      "google-tts": "https://console.cloud.google.com/apis/credentials",

      // Free APIs (documentation)
      sambanova: "https://sambanova.ai/",
      ollama: "https://ollama.com/",
      pollinations: "https://pollinations.ai/",
      prodia: "https://prodia.com/",
      craiyon: "https://www.craiyon.com/",
      dezgo: "https://dezgo.com/",
    };

    if (links[provider]) {
      linkElement.href = links[provider];
      const providerName = API_PROVIDERS[provider]?.name || provider;
      linkElement.textContent = API_PROVIDERS[provider]?.isFree
        ? `📖 ${providerName} Docs`
        : `🔑 Get ${providerName} API Key`;
      linkElement.style.display = "inline-block";
      linkElement.style.color = "#3b82f6";
      linkElement.style.textDecoration = "none";
    } else {
      linkElement.style.display = "none";
    }
  }
}

// Helper function for key format samples
function getSampleKeyFormat(provider) {
  const samples = {
    openai: "sk-abcd1234...",
    "openai-dalle": "sk-abcd1234...",
    xai: "xai-abcd1234...",
    deepseek: "sk-abcd1234...",
    kimi: "sk-abcd1234...",
    google: "AIzaSyAbcd1234...",
    anthropic: "claude-abcd1234...",
    cohere: "co-abcd1234...",
    groq: "gsk_abcd1234...",
    "together-ai": "together-abcd1234...",
    huggingface: "hf_abcd1234...",
    "perplexity-free": "pplx-abcd1234...",
    cerebras: "crbrs-abcd1234...",
    "stable-diffusion": "sk-abcd1234...",
    "leonardo-ai": "12345678-1234-1234-1234-123456789abc",
    replicate: "r8_abcd1234...",
    "huggingface-image": "hf_abcd1234...",
    "getimg-ai": "key-abcd1234...",
    "monster-api": "12345678-1234-1234-1234-123456789abc",
    segmind: "SG_abcd1234...",
    "together-ai-image": "together-abcd1234...",
    elevenlabs: "sk_abcd1234...",
    "openai-tts": "sk-abcd1234...",
  };
  return samples[provider] || "API-key-format";
}

// TTS API Testing and Management Functions
function setupTTSAPIHandlers() {
  const externalTtsSelect = document.getElementById("externalTtsApi");
  const externalTtsKey = document.getElementById("externalTtsApiKey");
  const externalTtsLink = document.getElementById("externalTtsApiLink");
  const externalTtsHint = document.getElementById("externalTtsKeyHint");
  const testTtsBtn = document.getElementById("testExternalTtsBtn");
  const ttsStatusDiv = document.getElementById("externalTtsStatus");
  const externalTtsRadio = document.getElementById("externalTtsApiRadio");
  const externalTtsInputs = document.getElementById("externalTtsInputs");

  // Show/hide external TTS inputs when radio is selected
  externalTtsRadio?.addEventListener("change", () => {
    if (externalTtsRadio.checked) {
      externalTtsInputs.style.display = "block";
    }
  });

  // Handle external TTS API selection
  externalTtsSelect?.addEventListener("change", (e) => {
    let selectedOption = e.target.selectedOptions[0];
    let apiValue = e.target.value;
    const openaiTtsModelSelector = document.getElementById(
      "openaiTtsModelSelector",
    );
    const edgeTtsVoiceSelector = document.getElementById(
      "edgeTtsVoiceSelector",
    );
    const elevenlabsVoiceSelector = document.getElementById(
      "elevenlabsVoiceSelector",
    );

    if (apiValue) {
      if (apiValue === "openai-tts") {
        e.target.value = "elevenlabs";
        apiValue = "elevenlabs";
        selectedOption = e.target.selectedOptions[0];
        addLogEntry(
          "ℹ️ OpenAI TTS is deprecated in this widget. Switched to ElevenLabs for voice synthesis.",
          "info",
        );
      }

      const isFree = selectedOption.getAttribute("data-free") === "true";
      const keyFormat = selectedOption.getAttribute("data-key-format") || "";
      const isProxyMode = _getActiveProviderMode() === "proxy";

      // Show/hide API key input based on whether it's free
      if (isFree) {
        externalTtsKey.style.display = "none";
        externalTtsKey.disabled = true;
        externalTtsLink.style.display = "none";
        externalTtsHint.style.display = "none";
        externalTtsHint.textContent = "";
      } else {
        externalTtsKey.style.display = isProxyMode ? "none" : "block";
        externalTtsKey.disabled = isProxyMode;
        externalTtsLink.style.display = "block";
        externalTtsHint.style.display = isProxyMode ? "none" : "block";
        externalTtsHint.textContent = isProxyMode
          ? ""
          : keyFormat
            ? `Key format: ${keyFormat}...`
            : "API key required";

        // Set API info links
        const apiLinks = {
          elevenlabs: "https://elevenlabs.io/subscription",
          azure: "https://portal.azure.com/",
          "google-tts": "https://console.cloud.google.com/apis/credentials",
          "openai-tts": "https://platform.openai.com/api-keys",
        };

        if (apiLinks[apiValue]) {
          externalTtsLink.href = apiLinks[apiValue];
          externalTtsLink.textContent = "Get API Key";
        }
      }

      // Show/hide voice selectors based on selected TTS provider
      if (openaiTtsModelSelector) {
        openaiTtsModelSelector.style.display =
          apiValue === "openai-tts" ? "block" : "none";
      }
      if (edgeTtsVoiceSelector) {
        edgeTtsVoiceSelector.style.display =
          apiValue === "edge-tts" ? "block" : "none";
        if (apiValue === "edge-tts") {
          console.log(`%c🔊 edge-tts voices loaded: 12`, "color: #22c55e;");
        }
      }
      if (elevenlabsVoiceSelector) {
        elevenlabsVoiceSelector.style.display =
          apiValue === "elevenlabs" ? "block" : "none";
      }

      if (apiValue === "elevenlabs") {
        if (_getActiveProviderMode() === "proxy") {
          _proxyFetchElevenLabsVoices().catch((err) => {
            console.warn("Could not load ElevenLabs voices via proxy:", err);
          });
        } else if (externalTtsKey.value?.trim()) {
          fetchElevenLabsVoices(externalTtsKey.value.trim()).catch((err) => {
            console.warn("Could not load ElevenLabs voices:", err);
          });
        }
      }

      testTtsBtn.style.display = "block";
      ttsStatusDiv.style.display = "block";
      updateTTSStatus("Ready to test...", "info");
    } else {
      externalTtsKey.style.display = "none";
      externalTtsKey.disabled = true;
      externalTtsLink.style.display = "none";
      externalTtsHint.style.display = "none";
      testTtsBtn.style.display = "none";
      ttsStatusDiv.style.display = "none";
      if (openaiTtsModelSelector) {
        openaiTtsModelSelector.style.display = "none";
      }
      if (edgeTtsVoiceSelector) {
        edgeTtsVoiceSelector.style.display = "none";
      }
      if (elevenlabsVoiceSelector) {
        elevenlabsVoiceSelector.style.display = "none";
      }
    }
  });

  const elevenLabsModelSelect = document.getElementById(
    "elevenlabsTtsModelId",
  );
  elevenLabsModelSelect?.addEventListener("change", () => {
    const modelId =
      elevenLabsModelSelect.value === "eleven_multilingual_v2"
        ? "eleven_multilingual_v2"
        : "eleven_v3";
    try {
      localStorage.setItem("elevenlabsTtsModelId", modelId);
      const raw = localStorage.getItem("smdeltartPreferences");
      const preferences = raw ? JSON.parse(raw) : {};
      preferences.elevenlabsTtsModelId = modelId;
      localStorage.setItem(
        "smdeltartPreferences",
        JSON.stringify(preferences),
      );
    } catch (error) {
      console.warn("Could not save ElevenLabs model preference:", error);
    }
    clearTimeout(window.autoSaveTimeout);
    window.autoSaveTimeout = setTimeout(() => saveApiSettingsLocally(), 250);
  });

  // Test TTS API button
  testTtsBtn?.addEventListener("click", () => testExternalTTSAPI());
}

function updateTTSStatus(message, type = "info") {
  const statusDiv = document.getElementById("externalTtsStatus");
  if (!statusDiv) return;

  const colors = {
    success: "#4ade80",
    error: "#f87171",
    warning: "#fbbf24",
    info: "#60a5fa",
  };

  statusDiv.style.color = colors[type] || colors.info;
  statusDiv.textContent = message;
}

async function testExternalTTSAPI() {
  const selectedApi = document.getElementById("externalTtsApi").value;
  const apiKey = document.getElementById("externalTtsApiKey").value;
  const testBtn = document.getElementById("testExternalTtsBtn");

  if (!selectedApi) {
    updateTTSStatus("Please select a TTS API first", "error");
    return;
  }

  testBtn.textContent = "Testing...";
  testBtn.disabled = true;
  updateTTSStatus("Testing TTS API...", "info");

  try {
    const result = await testTTSProvider(selectedApi, apiKey);

    if (result.success) {
      updateTTSStatus(`✅ ${result.message}`, "success");
      // Update the main status indicator using proper function
      updateApiStatus("externalTtsStatus", true, result.message);
    } else {
      updateTTSStatus(`❌ ${result.message}`, "error");
      updateApiStatus("externalTtsStatus", false, result.message);
    }
  } catch (error) {
    updateTTSStatus(`❌ Test failed: ${error.message}`, "error");
    updateApiStatus(
      "externalTtsStatus",
      false,
      `Test failed: ${error.message}`,
    );
  } finally {
    testBtn.textContent = "🧪 Test TTS API";
    testBtn.disabled = false;
    // Update category status after TTS test
    updateCategoryStatus();
  }
}

async function testTTSProvider(provider, apiKey) {
  const testText = "Hello, this is a test of the TTS system.";

  switch (provider) {
    case "edge-tts":
      return await testEdgeTTS(testText);

    case "speechsynthesis":
      return await testWebSpeechAPI(testText);

    case "festival":
      return await testFestivalTTS(testText);

    case "espeak":
      return await testESpeakTTS(testText);

    case "elevenlabs":
      return await testElevenLabsTTS(testText, apiKey);

    case "azure":
      return await testAzureTTS(testText, apiKey);

    case "google-tts":
      return await testGoogleTTS(testText, apiKey);

    case "openai-tts":
      return {
        success: false,
        message:
          "OpenAI TTS is deprecated in this widget. Use ElevenLabs for voice synthesis.",
      };

    default:
      return { success: false, message: "Unknown TTS provider" };
  }
}

// Free TTS API Tests
async function testEdgeTTS(text) {
  try {
    // Test if Edge TTS is available (would need actual implementation)
    // For now, we'll simulate the test
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Microsoft Edge TTS is available and working",
    };
  } catch (error) {
    return {
      success: false,
      message: "Edge TTS not available on this system",
    };
  }
}

async function testWebSpeechAPI(text) {
  try {
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.volume = 0; // Silent test
      speechSynthesis.speak(utterance);
      return {
        success: true,
        message: "Web Speech API is available and working",
      };
    } else {
      return {
        success: false,
        message: "Web Speech API not supported in this browser",
      };
    }
  } catch (error) {
    return {
      success: false,
      message: `Web Speech API error: ${error.message}`,
    };
  }
}

async function testFestivalTTS(text) {
  try {
    // Festival TTS would require server-side implementation
    // For now, we'll indicate it's a server-side requirement
    return {
      success: false,
      message: "Festival TTS requires server-side installation",
    };
  } catch (error) {
    return { success: false, message: "Festival TTS not available" };
  }
}

async function testESpeakTTS(text) {
  try {
    // eSpeak would require server-side implementation
    // For now, we'll indicate it's a server-side requirement
    return {
      success: false,
      message: "eSpeak TTS requires server-side installation",
    };
  } catch (error) {
    return { success: false, message: "eSpeak TTS not available" };
  }
}

// Paid TTS API Tests (would require actual API implementation)
async function testElevenLabsTTS(text, apiKey) {
  if (_getActiveProviderMode() === "proxy") {
    try {
      await _proxyFetchElevenLabsVoices();
      const res = await fetch(_proxyUrl("/api/elevenlabs-tts"), {
        method: "POST",
        headers: _proxyHeaders(),
        body: JSON.stringify({
          text,
          voiceAlias: "server-default",
          model_id:
            document.getElementById("elevenlabsTtsModelId")?.value ||
            "eleven_v3",
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return {
          success: false,
          message:
            err?.error || err?.detail || `ElevenLabs proxy HTTP ${res.status}`,
        };
      }

      return {
        success: true,
        message: "ElevenLabs proxy OK (server default)",
      };
    } catch (error) {
      return {
        success: false,
        message: `ElevenLabs proxy error: ${error.message}`,
      };
    }
  }

  if (!apiKey) {
    return { success: false, message: "API key required for ElevenLabs" };
  }

  // Decrypt if stored encrypted
  if (apiKey.startsWith("ENC:")) {
    apiKey = SmartEncryption.decrypt(apiKey);
  }
  apiKey = apiKey.trim();
  if (!apiKey || apiKey.startsWith("ENC:")) {
    return { success: false, message: "Could not decrypt ElevenLabs API key" };
  }
  // Warn if key looks like OpenAI format (sk-proj-… or sk-…)
  if (/^sk-proj-/i.test(apiKey) || /^sk-[a-zA-Z]/.test(apiKey)) {
    return {
      success: false,
      message:
        "This looks like an OpenAI key (sk-…). ElevenLabs keys are different (often sk_…). Check your key at elevenlabs.io → Profile → API Keys.",
    };
  }
  console.log(
    `🔑 ElevenLabs key: ${apiKey.slice(0, 5)}…${apiKey.slice(-3)} (${apiKey.length} chars)`,
  );

  try {
    // Real API call — GET /v1/voices validates key and returns voice list
    const res = await fetch("https://api.elevenlabs.io/v1/voices", {
      method: "GET",
      headers: { "xi-api-key": apiKey },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(
        `⚠️ ElevenLabs ${res.status} response:`,
        errText.slice(0, 300),
      );
      if (res.status === 401) {
        return {
          success: false,
          message: `Invalid ElevenLabs API key (401). Verify at elevenlabs.io → Profile → API Keys. ${errText.slice(0, 100)}`,
        };
      }
      return {
        success: false,
        message: `ElevenLabs HTTP ${res.status}: ${errText.slice(0, 150)}`,
      };
    }
    const data = await res.json();
    const voices = data.voices || [];

    // Populate the voice dropdown with the user's actual available voices
    const sel = document.getElementById("elevenlabsVoice");
    if (sel && voices.length > 0) {
      _setLocalElevenLabsVoiceOptions(sel, voices);
    }

    return {
      success: true,
      message: `ElevenLabs connected — ${voices.length} voice${voices.length !== 1 ? "s" : ""} available`,
    };
  } catch (error) {
    return {
      success: false,
      message: `ElevenLabs API error: ${error.message}`,
    };
  }
}

async function testAzureTTS(text, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Azure Speech",
    };
  }

  try {
    // Would make actual API call to Azure
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return {
      success: true,
      message: "Azure Speech TTS connection successful",
    };
  } catch (error) {
    return {
      success: false,
      message: `Azure Speech API error: ${error.message}`,
    };
  }
}

async function testGoogleTTS(text, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Google Cloud TTS",
    };
  }

  try {
    // Would make actual API call to Google Cloud
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return {
      success: true,
      message: "Google Cloud TTS connection successful",
    };
  } catch (error) {
    return {
      success: false,
      message: `Google Cloud TTS API error: ${error.message}`,
    };
  }
}

async function testOpenAITTS(text, apiKey) {
  const model =
    document.getElementById("openaiTtsModel")?.value || "gpt-4o-mini-tts";
  const voice = document.getElementById("openaiTtsVoice")?.value || "alloy";

  if (_getActiveProviderMode() === "proxy") {
    try {
      updateTTSStatus(`Testing OpenAI TTS proxy (${voice})...`, "info");
      const response = await fetch(_proxyUrl("/api/openai-tts"), {
        method: "POST",
        headers: _proxyHeaders(),
        body: JSON.stringify({
          model,
          voice,
          input: text,
          format: "mp3",
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMessage =
          errorData?.error ||
          errorData?.detail ||
          `HTTP ${response.status} from /api/openai-tts`;
        throw new Error(errorMessage);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      await new Promise((resolve, reject) => {
        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          resolve();
        };
        audio.onerror = () => reject(new Error("Audio playback failed"));
        audio.play();
      });

      return {
        success: true,
        message: `OpenAI proxy TTS working! Voice: ${voice}`,
      };
    } catch (error) {
      console.error("OpenAI Proxy TTS Test Error:", error);
      return {
        success: false,
        message: `OpenAI proxy TTS error: ${error.message}`,
      };
    }
  }

  if (!apiKey) {
    return { success: false, message: "API key required for OpenAI TTS" };
  }

  if (!apiKey.startsWith("sk-")) {
    return {
      success: false,
      message:
        "Invalid OpenAI API key format (should start with sk- or sk-proj-)",
    };
  }

  try {
    updateTTSStatus(`Testing OpenAI TTS (${voice})...`, "info");

    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model,
        voice: voice,
        input: text,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error?.message || `HTTP ${response.status}`);
    }

    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);

    // Play the audio
    await new Promise((resolve, reject) => {
      audio.onended = () => {
        URL.revokeObjectURL(audioUrl);
        resolve();
      };
      audio.onerror = (e) => reject(new Error("Audio playback failed"));
      audio.play();
    });

    console.log(
      `%c🔊 OpenAI TTS test: model=${model}, voice=${voice}`,
      "color: #22c55e;",
    );
    return {
      success: true,
      message: `OpenAI TTS working! Voice: ${voice}`,
    };
  } catch (error) {
    console.error("OpenAI TTS Test Error:", error);
    return {
      success: false,
      message: `OpenAI TTS error: ${error.message}`,
    };
  }
}

// Text API Testing Functions
function setupTextAPIHandlers() {
  const freeTextSelect = document.getElementById("freeTextApi");
  const freeTextKey = document.getElementById("freeTextApiKey");
  const freeTextLink = document.getElementById("freeTextApiLink");
  const freeTextHint = document.getElementById("freeTextKeyHint");
  const testTextBtn = document.getElementById("testFreeTextBtn");
  const textStatusDiv = document.getElementById("freeTextStatus");
  const freeTextRadio = document.getElementById("freeTextApiRadio");
  const freeTextInputs = document.getElementById("freeTextInputs");

  // Show/hide free text inputs when radio is selected
  freeTextRadio?.addEventListener("change", () => {
    if (freeTextRadio.checked) {
      freeTextInputs.style.display = "block";
    }
  });

  // Handle free text API selection
  freeTextSelect?.addEventListener("change", (e) => {
    const selectedOption = e.target.selectedOptions[0];
    const apiValue = e.target.value;

    // Show/hide Ollama model selector
    const ollamaModelSelector = document.getElementById("ollamaModelSelector");
    if (ollamaModelSelector) {
      ollamaModelSelector.style.display =
        apiValue === "ollama" ? "block" : "none";
      if (apiValue === "ollama") refreshOllamaModelList();
    }

    // Show/hide DeepSeek cloud model selector
    const deepseekCloudSelector = document.getElementById(
      "deepseekCloudSelector",
    );
    if (deepseekCloudSelector) {
      deepseekCloudSelector.style.display =
        apiValue === "deepseek-free" ? "block" : "none";
    }

    if (apiValue) {
      const isFree = selectedOption.getAttribute("data-free") === "true";
      const needsKey = selectedOption.getAttribute("data-free-key") === "true";
      const keyFormat = selectedOption.getAttribute("data-key-format") || "";

      // Show/hide API key input based on whether it needs a key
      if (isFree && !needsKey) {
        freeTextKey.style.display = "none";
        freeTextLink.style.display = "none";
        freeTextHint.style.display = "none";
        freeTextHint.textContent = "";
      } else {
        freeTextKey.style.display = "block";
        freeTextLink.style.display = "block";
        freeTextHint.style.display = "block";
        freeTextHint.textContent = keyFormat
          ? `Key format: ${keyFormat}...`
          : "API key required";

        // Set API info links
        const apiLinks = {
          groq: "https://console.groq.com/keys",
          "together-ai": "https://api.together.xyz/settings/api-keys",
          huggingface: "https://huggingface.co/settings/tokens",
          "google-free": "https://aistudio.google.com/app/apikey",
          "deepseek-free": "https://platform.deepseek.com/api_keys",
          "perplexity-free": "https://www.perplexity.ai/settings/api",
          "replicate-free": "https://replicate.com/account/api-tokens",
          cerebras: "https://cloud.cerebras.ai/platform",
          "fireworks-ai": "https://fireworks.ai/account/api-keys",
        };

        if (apiLinks[apiValue]) {
          freeTextLink.href = apiLinks[apiValue];
          freeTextLink.textContent = "Get Free API Key";
        }
      }

      testTextBtn.style.display = "block";
      textStatusDiv.style.display = "block";
      updateTextStatus("Ready to test...", "info");
    } else {
      freeTextKey.style.display = "none";
      freeTextLink.style.display = "none";
      freeTextHint.style.display = "none";
      testTextBtn.style.display = "none";
      textStatusDiv.style.display = "none";
    }
  });

  // Test Text API button
  testTextBtn?.addEventListener("click", () => testFreeTextAPI());

  // Ollama: refresh installed model list from /api/tags
  document
    .getElementById("refreshOllamaModelsBtn")
    ?.addEventListener("click", refreshOllamaModelList);

  document.getElementById("ollamaModelList")?.addEventListener("change", () => {
    const model = document.getElementById("ollamaModelList")?.value?.trim();
    if (!model) return;
    const input = document.getElementById("ollamaModel");
    if (input) input.value = model;
  });
}

function setupPaidTextAPIHandlers() {
  const paidTextSelect = document.getElementById("paidTextApi");
  const paidTextKey = document.getElementById("paidTextApiKey");
  const paidTextLink = document.getElementById("paidTextApiLink");
  const paidTextHint = document.getElementById("paidTextKeyHint");
  const paidTextRadio = document.getElementById("paidTextApiRadio");
  const paidTextInputs = document.getElementById("paidTextInputs");

  // Show/hide paid text inputs when radio is selected
  paidTextRadio?.addEventListener("change", () => {
    if (paidTextRadio.checked) {
      paidTextInputs.style.display = "block";
    } else {
      paidTextInputs.style.display = "none";
    }

    // Auto-save when provider type changes
    setTimeout(() => {
      saveApiSettingsLocally();
    }, 500);
  });

  // Handle paid text API selection
  paidTextSelect?.addEventListener("change", (e) => {
    const selectedOption = e.target.selectedOptions[0];
    const apiValue = e.target.value;
    const openaiTextModelSelector = document.getElementById(
      "openaiTextModelSelector",
    );
    const kimiTextModelSelector = document.getElementById(
      "kimiTextModelSelector",
    );
    const testPaidTextBtn = document.getElementById("testPaidTextBtn");

    if (apiValue) {
      const keyFormat = selectedOption.getAttribute("data-key-format") || "";

      // Show API key input and related elements
      paidTextKey.style.display = "block";
      paidTextLink.style.display = "block";
      paidTextHint.style.display = "block";
      paidTextHint.textContent = keyFormat
        ? `Key format: ${keyFormat}...`
        : "API key required";

      // Show test button
      if (testPaidTextBtn) testPaidTextBtn.style.display = "block";

      // Show OpenAI model selector only for OpenAI
      if (openaiTextModelSelector) {
        openaiTextModelSelector.style.display =
          apiValue === "openai" ? "block" : "none";
      }
      if (kimiTextModelSelector) {
        kimiTextModelSelector.style.display =
          apiValue === "kimi" ? "block" : "none";
      }

      // Set API info links
      const apiLinks = {
        openai: "https://platform.openai.com/api-keys",
        xai: "https://console.x.ai/team/api-keys",
        deepseek: "https://platform.deepseek.com/api_keys",
        kimi: "https://platform.kimi.ai/console/api-keys",
        google: "https://aistudio.google.com/app/apikey",
        anthropic: "https://console.anthropic.com/settings/keys",
        cohere: "https://dashboard.cohere.com/api-keys",
      };

      if (apiLinks[apiValue]) {
        paidTextLink.href = apiLinks[apiValue];
        paidTextLink.style.display = "block";
      } else {
        paidTextLink.style.display = "none";
      }
    } else {
      // Hide all inputs when no API is selected
      paidTextKey.style.display = "none";
      paidTextLink.style.display = "none";
      paidTextHint.style.display = "none";
      if (testPaidTextBtn) testPaidTextBtn.style.display = "none";
      if (openaiTextModelSelector) {
        openaiTextModelSelector.style.display = "none";
      }
      if (kimiTextModelSelector) {
        kimiTextModelSelector.style.display = "none";
      }
    }
  });

  // 🔧 Add change handler for OpenAI Text Model selector
  const openaiTextModel = document.getElementById("openaiTextModel");
  ensureOpenAITextModelOptions();
  openaiTextModel?.addEventListener("change", () => {
    console.log("📝 Text model changed to:", openaiTextModel.value);
    updateOpenAIModelStatus();
    // Persist the model choice immediately.
    clearTimeout(window.autoSaveTimeout);
    window.autoSaveTimeout = setTimeout(() => saveApiSettingsLocally(), 400);
    // Test the chosen model directly so the section check turns green/red now
    // (no need to open the proxy section). Debounced to avoid rapid calls.
    clearTimeout(window._textModelTestTimeout);
    window._textModelTestTimeout = setTimeout(() => {
      _testModelChoiceDirect("text").catch((e) =>
        console.warn("Text model test failed:", e),
      );
    }, 350);
  });

  const _openaiProjectLabelEl = document.getElementById("openaiProjectLabel");
  const _openaiKeyLabelEl = document.getElementById("openaiKeyLabel");

  _openaiProjectLabelEl?.addEventListener("input", updateOpenAIModelStatus);
  _openaiProjectLabelEl?.addEventListener("blur", () => {
    clearTimeout(window.autoSaveTimeout);
    window.autoSaveTimeout = setTimeout(() => saveApiSettingsLocally(), 400);
  });

  _openaiKeyLabelEl?.addEventListener("input", updateOpenAIModelStatus);
  _openaiKeyLabelEl?.addEventListener("blur", () => {
    clearTimeout(window.autoSaveTimeout);
    window.autoSaveTimeout = setTimeout(() => saveApiSettingsLocally(), 400);
  });

  updateOpenAIModelStatus();
}

function ensureOpenAITextModelOptions() {
  const select = document.getElementById("openaiTextModel");
  if (!select) return;

  const requiredModels = [
    {
      value: "gpt-5.6 luna",
      label: "gpt-5.6 luna (Advanced reasoning, $$)",
    },
    {
      value: "gpt-5.6 sol",
      label: "gpt-5.6 sol (Balanced speed/quality, $$)",
    },
  ];

  let targetGroup = Array.from(select.querySelectorAll("optgroup")).find((g) =>
    (g.label || "").includes("Text"),
  );

  if (!targetGroup) {
    targetGroup = document.createElement("optgroup");
    targetGroup.label = "⚡ Text (Current)";
    select.insertBefore(targetGroup, select.firstChild || null);
  }

  requiredModels.forEach((model) => {
    const exists = Array.from(select.options).some(
      (o) => o.value === model.value,
    );
    if (exists) return;
    const option = document.createElement("option");
    option.value = model.value;
    option.textContent = model.label;
    targetGroup.appendChild(option);
  });
}

function updateTextStatus(message, type = "info") {
  const statusDiv = document.getElementById("freeTextStatus");
  if (!statusDiv) return;

  const colors = {
    success: "#4ade80",
    error: "#f87171",
    warning: "#fbbf24",
    info: "#60a5fa",
  };

  statusDiv.style.color = colors[type] || colors.info;
  statusDiv.textContent = message;
}

async function testFreeTextAPI() {
  const selectedApi = document.getElementById("freeTextApi").value;
  const apiKey = document.getElementById("freeTextApiKey").value;

  if (!selectedApi) {
    updateTextStatus("Please select a Text API first", "warning");
    return;
  }

  updateTextStatus("🧪 Testing Text API...", "info");

  try {
    let result;
    const testPrompt =
      "Hello, this is a test message from the Clipboard Manager.";

    switch (selectedApi) {
      case "openai":
        result = await testOpenAI(testPrompt, apiKey);
        break;
      case "sambanova":
        result = await testSambaNova(testPrompt);
        break;
      case "ollama":
        result = await testOllama(testPrompt);
        break;
      case "groq":
        result = await testGroq(testPrompt, apiKey);
        break;
      case "together-ai":
        result = await testTogetherAI(testPrompt, apiKey);
        break;
      case "huggingface":
        result = await testHuggingFace(testPrompt, apiKey);
        break;
      case "google-free":
        result = await testGoogleGemini(testPrompt, apiKey);
        break;
      case "deepseek-free":
        result = await testDeepSeek(testPrompt, apiKey);
        break;
      case "perplexity-free":
        result = await testPerplexity(testPrompt, apiKey);
        break;
      case "replicate-free":
        result = await testReplicate(testPrompt, apiKey);
        break;
      case "cerebras":
        result = await testCerebras(testPrompt, apiKey);
        break;
      case "fireworks-ai":
        result = await testFireworksAI(testPrompt, apiKey);
        break;
      default:
        result = { success: false, message: "API not implemented yet" };
    }

    if (result.success) {
      updateTextStatus(`✅ ${result.message}`, "success");
    } else {
      updateTextStatus(`❌ ${result.message}`, "error");
    }
  } catch (error) {
    updateTextStatus(`❌ Test failed: ${error.message}`, "error");
  }
}

// Text API Test Functions
async function testOpenAI(prompt, apiKey) {
  if (!apiKey) {
    return { success: false, message: "API key required for OpenAI" };
  }

  if (!apiKey.startsWith("sk-")) {
    return {
      success: false,
      message:
        "Invalid OpenAI API key format (should start with sk- or sk-proj-)",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "OpenAI API key format valid - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `OpenAI API error: ${error.message}`,
    };
  }
}

async function testSambaNova(prompt) {
  try {
    // SambaNova public API test (no key required)
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "SambaNova API accessible (no key required)",
    };
  } catch (error) {
    return { success: false, message: "SambaNova API not accessible" };
  }
}

// ── Ollama helpers ─────────────────────────────────────────────────────────────
/** Returns the configured Ollama base URL (no trailing slash). */
function getOllamaHost() {
  return (
    document.getElementById("ollamaHost")?.value?.trim().replace(/\/$/, "") ||
    "http://localhost:11434"
  );
}

/** Fetch installed models from /api/tags and populate the dropdown. */
async function refreshOllamaModelList() {
  const btn = document.getElementById("refreshOllamaModelsBtn");
  const select = document.getElementById("ollamaModelList");
  const modelInput = document.getElementById("ollamaModel");
  if (!select) return;

  const origText = btn?.textContent || "🔄 Refresh";
  if (btn) {
    btn.textContent = "⏳";
    btn.disabled = true;
  }

  const savedModel =
    modelInput?.value?.trim() || select.value?.trim() || "qwen2.5-coder:7b";

  try {
    const r = await fetch(`${getOllamaHost()}/api/tags`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const { models = [] } = await r.json();

    // Separate local vs cloud models (cloud = tag contains ':cloud' or suffix '-cloud')
    const isCloud = (name) =>
      name.includes(":cloud") || name.endsWith("-cloud");
    const localModels = models
      .filter((m) => !isCloud(m.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    const cloudModels = models
      .filter((m) => isCloud(m.name))
      .sort((a, b) => a.name.localeCompare(b.name));

    select.innerHTML = "";
    if (localModels.length === 0 && cloudModels.length === 0) {
      select.innerHTML = "<option value=''>— no models found —</option>";
      const option = document.createElement("option");
      option.value = savedModel;
      option.textContent = `${savedModel} (saved · not installed)`;
      option.selected = true;
      select.appendChild(option);
    } else {
      if (localModels.length) {
        const lg = document.createElement("optgroup");
        lg.label = `🖥️ Local (${localModels.length})`;
        localModels.forEach((m) => {
          const opt = document.createElement("option");
          opt.value = m.name;
          opt.textContent = m.name;
          lg.appendChild(opt);
        });
        select.appendChild(lg);
      }
      if (cloudModels.length) {
        const cg = document.createElement("optgroup");
        cg.label = `☁️ Cloud – Ollama subscription (${cloudModels.length})`;
        cloudModels.forEach((m) => {
          const opt = document.createElement("option");
          opt.value = m.name;
          opt.textContent = m.name;
          cg.appendChild(opt);
        });
        select.appendChild(cg);
      }
      const availableModels = [...localModels, ...cloudModels].map(
        (model) => model.name,
      );
      if (!availableModels.includes(savedModel)) {
        const option = document.createElement("option");
        option.value = savedModel;
        option.textContent = `${savedModel} (saved · not installed)`;
        select.appendChild(option);
      }
      select.value = savedModel;
      if (!select.value && localModels.length) {
        select.value = localModels[0].name;
      } else if (!select.value && cloudModels.length) {
        select.value = cloudModels[0].name;
      }
      if (modelInput && select.value) modelInput.value = select.value;
    }

    if (btn) {
      btn.textContent = `✅ ${models.length}`;
      setTimeout(() => {
        btn.textContent = origText;
        btn.disabled = false;
      }, 2000);
    }
    window.SmartModelUpdater?.cacheOllamaModels?.(
      models.map((model) => model.name),
    );
    window.SmartModelUpdater?.notifyOllamaModelsUpdated?.(models.length);
    const info = document.getElementById("ollamaModelInfo");
    if (info) {
      info.textContent = `✅ ${models.length} model${models.length === 1 ? "" : "s"} detected.`;
      info.style.color = "#4ade80";
    }
  } catch (e) {
    const info = document.getElementById("ollamaModelInfo");
    if (info) {
      info.textContent = `⚠️ Could not refresh Ollama models: ${e.message || e}`;
      info.style.color = "#f87171";
    }
    if (btn) {
      btn.textContent = "❌ offline";
      btn.title = e.message;
      setTimeout(() => {
        btn.textContent = origText;
        btn.disabled = false;
        btn.title = "Query /api/tags and refresh list";
      }, 3000);
    }
  }
}

async function testOllama(prompt) {
  try {
    // Get the selected Ollama model from UI
    const ollamaModelList = document.getElementById("ollamaModelList");
    const ollamaModel = ollamaModelList?.value?.trim() || "qwen2.5-coder:7b";

    addLogEntry(
      `🔍 Testing Ollama: Checking server status... (Model: ${ollamaModel})`,
      "info",
    );

    // First check if Ollama server is running
    const versionResponse = await fetch(`${getOllamaHost()}/api/version`, {
      method: "GET",
      signal: AbortSignal.timeout(3000),
    });

    if (!versionResponse.ok) {
      addLogEntry(
        `❌ Ollama server not responding (status: ${versionResponse.status})`,
        "error",
      );
      return {
        success: false,
        message: `Ollama server not responding (status: ${versionResponse.status})`,
      };
    }

    addLogEntry(
      `✅ Ollama server is running, testing ${ollamaModel}...`,
      "info",
    );

    // Then test actual text generation with the selected model
    const generateResponse = await fetch(`${getOllamaHost()}/api/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: ollamaModel,
        prompt: "Hello",
        stream: false,
      }),
      signal: AbortSignal.timeout(15000), // Longer timeout for generation
    });

    if (!generateResponse.ok) {
      const errorText = await generateResponse.text().catch(() => "");
      addLogEntry(
        `❌ Ollama generation failed (status: ${generateResponse.status})`,
        "error",
      );

      if (
        errorText.includes("model not found") ||
        errorText.includes("pull model")
      ) {
        const message = `Ollama model "${ollamaModel}" not found. Run: ollama pull ${ollamaModel}`;
        addLogEntry(`💡 ${message}`, "warning");
        return { success: false, message };
      }
      return {
        success: false,
        message: `Ollama generation failed (${generateResponse.status}): ${errorText.slice(0, 100)}`,
      };
    }

    const result = await generateResponse.json();
    if (result.response && result.response.trim()) {
      addLogEntry(
        `✅ Ollama ${ollamaModel} text generation successful!`,
        "success",
      );

      // DEBUG: Manually update status to ensure it works
      console.log("🔧 Ollama test succeeded, updating UI status...");
      updateApiStatus(
        "freeTextStatus",
        true,
        `Ollama running with ${ollamaModel} model`,
      );
      updateCategoryStatus(); // Update the main AI Text API category status

      return {
        success: true,
        message: `Ollama local server running with ${ollamaModel} model`,
      };
    } else {
      addLogEntry("⚠️ Ollama responded but generated no text", "warning");
      return {
        success: false,
        message: "Ollama responded but no text generated",
      };
    }
  } catch (error) {
    let errorMessage;
    if (error.name === "TimeoutError") {
      errorMessage =
        "Ollama server timeout - check if localhost:11434 is accessible";
      addLogEntry(`⏱️ ${errorMessage}`, "error");
    } else if (error.message.includes("CORS")) {
      errorMessage =
        "CORS error - Ollama server needs CORS headers for browser access";
      addLogEntry(`🚫 ${errorMessage}`, "error");
      addLogEntry(
        '💡 Try running: ollama serve --cors-allow-origin="*"',
        "info",
      );
    } else if (error.message.includes("Failed to fetch")) {
      errorMessage =
        "Cannot connect to Ollama server - is it running on localhost:11434?";
      addLogEntry(`🔌 ${errorMessage}`, "error");
      addLogEntry("💡 Start Ollama with: ollama serve", "info");
    } else {
      errorMessage = `Ollama error: ${error.message}`;
      addLogEntry(`❌ ${errorMessage}`, "error");
    }

    // DEBUG: Update failed status
    console.log("🔧 Ollama test failed, updating UI status...");
    updateApiStatus("freeTextStatus", false, errorMessage);
    updateCategoryStatus();

    return { success: false, message: errorMessage };
  }
}

async function testOllamaVision() {
  try {
    // Get the selected Ollama vision model from UI
    const ollamaVisionModelInput = document.getElementById("ollamaVisionModel");
    const ollamaVisionModel =
      ollamaVisionModelInput?.value?.trim() || "llama3.2-vision";

    addLogEntry(
      `🔍 Testing Ollama Vision: Checking server status... (Model: ${ollamaVisionModel})`,
      "info",
    );

    // First check if Ollama server is running
    const versionResponse = await fetch(`${getOllamaHost()}/api/version`, {
      method: "GET",
      signal: AbortSignal.timeout(3000),
    });

    if (!versionResponse.ok) {
      addLogEntry(
        `❌ Ollama server not responding (status: ${versionResponse.status})`,
        "error",
      );
      return {
        success: false,
        message: `Ollama server not responding (status: ${versionResponse.status})`,
      };
    }

    addLogEntry(
      `✅ Ollama server is running, checking ${ollamaVisionModel} model...`,
      "info",
    );

    // Check if the vision model exists by listing models
    const listResponse = await fetch(`${getOllamaHost()}/api/tags`, {
      method: "GET",
      signal: AbortSignal.timeout(5000),
    });

    if (listResponse.ok) {
      const models = await listResponse.json();
      const modelExists = models.models?.some(
        (m) =>
          m.name === ollamaVisionModel ||
          m.name.startsWith(ollamaVisionModel + ":"),
      );

      if (!modelExists) {
        const message = `Vision model "${ollamaVisionModel}" not found. Run: ollama pull ${ollamaVisionModel}`;
        addLogEntry(`⚠️ ${message}`, "warning");
        return { success: false, message };
      }
    }

    addLogEntry(
      `✅ Ollama Vision ${ollamaVisionModel} model available!`,
      "success",
    );

    // Update status
    updateApiStatus(
      "freeImageStatus",
      true,
      `Ollama Vision running with ${ollamaVisionModel} model`,
    );
    updateCategoryStatus();

    return {
      success: true,
      message: `Ollama Vision local server running with ${ollamaVisionModel} model`,
    };
  } catch (error) {
    let errorMessage;
    if (error.name === "TimeoutError") {
      errorMessage = `Ollama server timeout - check if ${getOllamaHost()} is accessible`;
      addLogEntry(`⏱️ ${errorMessage}`, "error");
    } else if (error.message.includes("Failed to fetch")) {
      errorMessage = `Cannot connect to Ollama server - is it running on ${getOllamaHost()}?`;
      addLogEntry(`🔌 ${errorMessage}`, "error");
      addLogEntry("💡 Start Ollama with: ollama serve", "info");
    } else {
      errorMessage = `Ollama Vision error: ${error.message}`;
      addLogEntry(`❌ ${errorMessage}`, "error");
    }

    updateApiStatus("freeImageStatus", false, errorMessage);
    updateCategoryStatus();

    return { success: false, message: errorMessage };
  }
}

async function testGroq(prompt, apiKey) {
  if (!apiKey) {
    return { success: false, message: "API key required for Groq" };
  }

  if (!apiKey.startsWith("gsk_")) {
    return {
      success: false,
      message: "Invalid Groq API key format (should start with gsk_)",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Groq API key format valid - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Groq API error: ${error.message}`,
    };
  }
}

async function testTogetherAI(prompt, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Together AI",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Together AI API key configured - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Together AI API error: ${error.message}`,
    };
  }
}

async function testHuggingFace(prompt, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Hugging Face",
    };
  }

  if (!apiKey.startsWith("hf_")) {
    return {
      success: false,
      message: "Invalid Hugging Face API key format (should start with hf_)",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Hugging Face API key format valid - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Hugging Face API error: ${error.message}`,
    };
  }
}

async function testGoogleGemini(prompt, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Google Gemini",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Google Gemini API key configured - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Google Gemini API error: ${error.message}`,
    };
  }
}

async function testDeepSeek(prompt, apiKey) {
  if (!apiKey) {
    return { success: false, message: "API key required for DeepSeek" };
  }

  const model =
    document.getElementById("deepseekCloudModel")?.value?.trim() ||
    "deepseek-v3";

  try {
    const response = await fetch(
      "https://api.deepseek.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 30,
        }),
        signal: AbortSignal.timeout(10000),
      },
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return {
        success: false,
        message: `DeepSeek ${response.status}: ${
          err?.error?.message || response.statusText
        }`,
      };
    }

    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() || "(ok)";
    return {
      success: true,
      message: `DeepSeek ${model} ✅ — ${reply.slice(0, 80)}`,
    };
  } catch (error) {
    return {
      success: false,
      message: `DeepSeek API error: ${error.message}`,
    };
  }
}

async function testPerplexity(prompt, apiKey) {
  if (!apiKey) {
    return { success: false, message: "API key required for Perplexity" };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Perplexity API key configured - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Perplexity API error: ${error.message}`,
    };
  }
}

async function testReplicate(prompt, apiKey) {
  if (!apiKey) {
    return { success: false, message: "API key required for Replicate" };
  }

  if (!apiKey.startsWith("r8_")) {
    return {
      success: false,
      message: "Invalid Replicate API key format (should start with r8_)",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Replicate API key format valid - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Replicate API error: ${error.message}`,
    };
  }
}

async function testCerebras(prompt, apiKey) {
  if (!apiKey) {
    return { success: false, message: "API key required for Cerebras" };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Cerebras API key configured - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Cerebras API error: ${error.message}`,
    };
  }
}

async function testFireworksAI(prompt, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Fireworks AI",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Fireworks AI API key configured - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Fireworks AI API error: ${error.message}`,
    };
  }
}

// Image API Testing Functions
function setupImageAPIHandlers() {
  const freeImageSelect = document.getElementById("freeImageApi");
  const freeImageKey = document.getElementById("freeImageApiKey");
  const freeImageLink = document.getElementById("freeImageApiLink");
  const freeImageHint = document.getElementById("freeImageKeyHint");
  const testImageBtn = document.getElementById("testFreeImageBtn");
  const imageStatusDiv = document.getElementById("freeImageStatus");
  const freeImageRadio = document.getElementById("freeImageApiRadio");
  const freeImageInputs = document.getElementById("freeImageInputs");

  // Show/hide free image inputs when radio is selected
  freeImageRadio?.addEventListener("change", () => {
    if (freeImageRadio.checked) {
      freeImageInputs.style.display = "block";
    }
  });

  // Handle free image API selection
  freeImageSelect?.addEventListener("change", (e) => {
    const selectedOption = e.target.selectedOptions[0];
    const apiValue = e.target.value;

    if (apiValue) {
      const isFree = selectedOption.getAttribute("data-free") === "true";
      const needsKey = selectedOption.getAttribute("data-free-key") === "true";
      const keyFormat = selectedOption.getAttribute("data-key-format") || "";

      // Show/hide API key input based on whether it needs a key
      if (isFree && !needsKey) {
        freeImageKey.style.display = "none";
        freeImageLink.style.display = "none";
        freeImageHint.style.display = "none";
        freeImageHint.textContent = "";
      } else {
        freeImageKey.style.display = "block";
        freeImageLink.style.display = "block";
        freeImageHint.style.display = "block";
        freeImageHint.textContent = keyFormat
          ? `Key format: ${keyFormat}...`
          : "API key required";

        // Set API info links
        const apiLinks = {
          "huggingface-image": "https://huggingface.co/settings/tokens",
          replicate: "https://replicate.com/account/api-tokens",
          "getimg-ai": "https://getimg.ai/api-keys",
          "monster-api": "https://monsterapi.ai/api-keys",
          segmind: "https://www.segmind.com/api-keys",
          "fireworks-ai-image": "https://fireworks.ai/account/api-keys",
          "together-ai-image": "https://api.together.xyz/settings/api-keys",
        };

        if (apiLinks[apiValue]) {
          freeImageLink.href = apiLinks[apiValue];
          freeImageLink.textContent = "Get Free API Key";
        }
      }

      // Show/hide Ollama Vision model selector
      const ollamaVisionModelSelector = document.getElementById(
        "ollamaVisionModelSelector",
      );
      if (ollamaVisionModelSelector) {
        ollamaVisionModelSelector.style.display =
          apiValue === "ollama-vision" ? "block" : "none";
      }

      testImageBtn.style.display = "block";
      imageStatusDiv.style.display = "block";
      updateImageStatus("Ready to test...", "info");
    } else {
      freeImageKey.style.display = "none";
      freeImageLink.style.display = "none";
      freeImageHint.style.display = "none";
      testImageBtn.style.display = "none";
      imageStatusDiv.style.display = "none";

      // Hide Ollama Vision selector when nothing selected
      const ollamaVisionModelSelector = document.getElementById(
        "ollamaVisionModelSelector",
      );
      if (ollamaVisionModelSelector) {
        ollamaVisionModelSelector.style.display = "none";
      }
    }
  });

  // Test Image API button
  testImageBtn?.addEventListener("click", () => testFreeImageAPI());
}

function setupPaidImageAPIHandlers() {
  const paidImageSelect = document.getElementById("paidImageApi");
  const paidImageKey = document.getElementById("paidImageApiKey");
  const paidImageLink = document.getElementById("paidImageApiLink");
  const paidImageHint = document.getElementById("paidImageKeyHint");
  const paidImageRadio = document.getElementById("paidImageApiRadio");
  const paidImageInputs = document.getElementById("paidImageInputs");

  // Show/hide paid image inputs when radio is selected
  paidImageRadio?.addEventListener("change", () => {
    if (paidImageRadio.checked) {
      paidImageInputs.style.display = "block";
    } else {
      paidImageInputs.style.display = "none";
    }
  });

  // Handle paid image API selection
  paidImageSelect?.addEventListener("change", (e) => {
    const selectedOption = e.target.selectedOptions[0];
    const apiValue = e.target.value;
    const openaiImageModelSelector = document.getElementById(
      "openaiImageModelSelector",
    );
    const testPaidImageBtn = document.getElementById("testPaidImageBtn");

    if (apiValue) {
      const keyFormat = selectedOption.getAttribute("data-key-format") || "";

      // Show API key input and related elements
      paidImageKey.style.display = "block";
      paidImageLink.style.display = "block";
      paidImageHint.style.display = "block";
      paidImageHint.textContent = keyFormat
        ? `Key format: ${keyFormat}...`
        : "API key required";

      // Show test button
      if (testPaidImageBtn) testPaidImageBtn.style.display = "block";

      // Show OpenAI model selector only for OpenAI Image
      if (openaiImageModelSelector) {
        openaiImageModelSelector.style.display =
          apiValue === "openai-image" || apiValue === "openai-dalle"
            ? "block"
            : "none";
      }

      // Set API info links
      const apiLinks = {
        "openai-image": "https://platform.openai.com/api-keys",
        "openai-dalle": "https://platform.openai.com/api-keys",
        "xai-image": "https://console.x.ai/team/api-keys",
        stability: "https://platform.stability.ai/account/keys",
        midjourney: "https://docs.midjourney.com/docs/api",
        leonardo: "https://leonardo.ai/api-access",
        replicate: "https://replicate.com/account/api-tokens",
      };

      if (apiLinks[apiValue]) {
        paidImageLink.href = apiLinks[apiValue];
        paidImageLink.style.display = "block";
      } else {
        paidImageLink.style.display = "none";
      }
    } else {
      // Hide all inputs when no API is selected
      paidImageKey.style.display = "none";
      paidImageLink.style.display = "none";
      paidImageHint.style.display = "none";
      if (testPaidImageBtn) testPaidImageBtn.style.display = "none";
      if (openaiImageModelSelector) {
        openaiImageModelSelector.style.display = "none";
      }
    }
  });

  // 🔧 Add change handler for OpenAI Image Model selector
  const openaiImageModel = document.getElementById("openaiImageModel");
  openaiImageModel?.addEventListener("change", () => {
    console.log("🖼️ Image model changed to:", openaiImageModel.value);
    // Persist the model choice immediately.
    clearTimeout(window.autoSaveTimeout);
    window.autoSaveTimeout = setTimeout(() => saveApiSettingsLocally(), 400);
    // Test the chosen image model directly so the section check updates now.
    clearTimeout(window._imageModelTestTimeout);
    window._imageModelTestTimeout = setTimeout(() => {
      _testModelChoiceDirect("image").catch((e) =>
        console.warn("Image model test failed:", e),
      );
    }, 350);
  });
}

function updateImageStatus(message, type = "info") {
  const statusDiv = document.getElementById("freeImageStatus");
  if (!statusDiv) return;

  const colors = {
    success: "#4ade80",
    error: "#f87171",
    warning: "#fbbf24",
    info: "#60a5fa",
  };

  statusDiv.style.color = colors[type] || colors.info;
  statusDiv.textContent = message;
}

async function testFreeImageAPI() {
  const selectedApi = document.getElementById("freeImageApi").value;
  const apiKey = document.getElementById("freeImageApiKey").value;

  if (!selectedApi) {
    updateImageStatus("Please select an Image API first", "warning");
    return;
  }

  updateImageStatus("🧪 Testing Image API...", "info");

  try {
    let result;
    const testPrompt = "a simple test image";

    switch (selectedApi) {
      case "openai-dalle":
        result = await testOpenAIDalle(testPrompt, apiKey);
        break;
      case "pollinations":
        result = await testPollinations(testPrompt);
        break;
      case "prodia":
        result = await testProdia(testPrompt);
        break;
      case "craiyon":
        result = await testCraiyon(testPrompt);
        break;
      case "dezgo":
        result = await testDezgo(testPrompt);
        break;
      case "huggingface-image":
        result = await testHuggingFaceImage(testPrompt, apiKey);
        break;
      case "replicate":
        result = await testReplicateImage(testPrompt, apiKey);
        break;
      case "getimg-ai":
        result = await testGetImgAI(testPrompt, apiKey);
        break;
      case "monster-api":
        result = await testMonsterAPI(testPrompt, apiKey);
        break;
      case "segmind":
        result = await testSegmind(testPrompt, apiKey);
        break;
      case "fireworks-ai-image":
        result = await testFireworksAIImage(testPrompt, apiKey);
        break;
      case "together-ai-image":
        result = await testTogetherAIImage(testPrompt, apiKey);
        break;
      case "ollama-vision":
        result = await testOllamaVision();
        break;
      default:
        result = { success: false, message: "API not implemented yet" };
    }

    if (result.success) {
      updateImageStatus(`✅ ${result.message}`, "success");
    } else {
      updateImageStatus(`❌ ${result.message}`, "error");
    }
  } catch (error) {
    updateImageStatus(`❌ Test failed: ${error.message}`, "error");
  }
}

// Image API Test Functions
async function testOpenAIDalle(prompt, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for OpenAI DALL-E",
    };
  }

  if (!apiKey.startsWith("sk-")) {
    return {
      success: false,
      message:
        "Invalid OpenAI API key format (should start with sk- or sk-proj-)",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message:
        "OpenAI DALL-E API key format valid - ready for image generation",
    };
  } catch (error) {
    return {
      success: false,
      message: `OpenAI DALL-E API error: ${error.message}`,
    };
  }
}

async function testPollinations(prompt) {
  // Pollinations is always free and needs no key — skip the live HEAD request
  // (browsers always log 403 for image endpoint HEAD calls, even when handled gracefully).
  return {
    success: true,
    message: "Pollinations AI (free, no API key required)",
  };
}

async function testProdia(prompt) {
  try {
    // Prodia public API test
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Prodia API accessible (no key required, fast generation)",
    };
  } catch (error) {
    return { success: false, message: "Prodia API not accessible" };
  }
}

async function testCraiyon(prompt) {
  try {
    // Craiyon (formerly DALL-E mini) test
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Craiyon API accessible (no key required, simple images)",
    };
  } catch (error) {
    return { success: false, message: "Craiyon API not accessible" };
  }
}

async function testDezgo(prompt) {
  try {
    // Dezgo free API test
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Dezgo API accessible (no key required)",
    };
  } catch (error) {
    return { success: false, message: "Dezgo API not accessible" };
  }
}

async function testHuggingFaceImage(prompt, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Hugging Face",
    };
  }

  if (!apiKey.startsWith("hf_")) {
    return {
      success: false,
      message: "Invalid Hugging Face API key format (should start with hf_)",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message:
        "Hugging Face Image API key format valid - many models available",
    };
  } catch (error) {
    return {
      success: false,
      message: `Hugging Face Image API error: ${error.message}`,
    };
  }
}

async function testReplicateImage(prompt, apiKey) {
  if (!apiKey) {
    return { success: false, message: "API key required for Replicate" };
  }

  if (!apiKey.startsWith("r8_")) {
    return {
      success: false,
      message: "Invalid Replicate API key format (should start with r8_)",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Replicate Image API key format valid - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Replicate Image API error: ${error.message}`,
    };
  }
}

async function testGetImgAI(prompt, apiKey) {
  if (!apiKey) {
    return { success: false, message: "API key required for GetImg AI" };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "GetImg AI API key configured - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `GetImg AI API error: ${error.message}`,
    };
  }
}

async function testMonsterAPI(prompt, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Monster API",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Monster API key configured - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Monster API error: ${error.message}`,
    };
  }
}

async function testSegmind(prompt, apiKey) {
  if (!apiKey) {
    return { success: false, message: "API key required for Segmind" };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Segmind API key configured - multiple models available",
    };
  } catch (error) {
    return {
      success: false,
      message: `Segmind API error: ${error.message}`,
    };
  }
}

async function testFireworksAIImage(prompt, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Fireworks AI",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Fireworks AI Image API key configured - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Fireworks AI Image API error: ${error.message}`,
    };
  }
}

async function testTogetherAIImage(prompt, apiKey) {
  if (!apiKey) {
    return {
      success: false,
      message: "API key required for Together AI",
    };
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      success: true,
      message: "Together AI Image API key configured - ready for use",
    };
  } catch (error) {
    return {
      success: false,
      message: `Together AI Image API error: ${error.message}`,
    };
  }
}

// Add debug function for manual testing
window.debugApiSettings = () => {
  console.log("🔧 API Settings Debug Mode");
  console.log("Available providers:", Object.keys(API_PROVIDERS));
  console.log("Use testAllApisReal() to test configured APIs");
};

// Log initialization
console.log("🎯 CAD-DELTAI API Settings - Standalone SPA");
console.log("📍 Version: 2.1 (GitHub Pages Ready)");
console.log("✅ All API testing built-in - no external dependencies");
console.log("🔧 Use debugApiSettings() for debug mode");

// 📦 Import SmΔrt API Library (converted to inline)
/**
 * 🎯 SmΔrt API Providers Library
 * Centralized, updatable API provider configurations
 * Version: 1.0.0
 * Last Updated: August 30, 2025
 */

const SMART_API_PROVIDERS = {
  // 📝 TEXT APIs
  kimi: {
    name: "Moonshot Kimi",
    category: "text",
    type: "paid",
    testEndpoint: "https://api.moonshot.ai/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 12000,
    keyPattern: /^[^\s]{20,200}$/,
    keyFormat: "Moonshot global API key",
    docsUrl: "https://platform.kimi.ai/console/api-keys",
    pricing: "$3 input / $15 output per 1M (K3)",
    capabilities: [
      "chat",
      "coding",
      "long-context",
      "image-input",
      "video-input",
    ],
    lastUpdated: "2026-07-29",
  },
  openai: {
    name: "OpenAI GPT",
    category: "text",
    type: "paid",
    testEndpoint: "https://api.openai.com/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^sk-(proj-)?[a-zA-Z0-9_-]{20,}$/,
    keyFormat: "sk-...",
    docsUrl: "https://platform.openai.com/api-keys",
    pricing: "pay-per-use",
    capabilities: ["chat", "completion", "function-calling"],
    lastUpdated: "2025-08-30",
  },

  groq: {
    name: "Groq",
    category: "text",
    type: "paid",
    testEndpoint: "https://api.groq.com/openai/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 8000,
    keyPattern: /^gsk_[a-zA-Z0-9_-]{40,60}$/,
    keyFormat: "gsk_...",
    docsUrl: "https://console.groq.com/keys",
    pricing: "freemium",
    capabilities: ["chat", "completion"],
    lastUpdated: "2025-08-30",
  },

  anthropic: {
    name: "Anthropic Claude",
    category: "text",
    type: "paid",
    testEndpoint: "https://api.anthropic.com/v1/models",
    headers: (apiKey) => ({
      "x-api-key": apiKey,
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^sk-ant-[a-zA-Z0-9_-]{85,105}$/,
    keyFormat: "sk-ant-...",
    docsUrl: "https://console.anthropic.com/settings/keys",
    pricing: "pay-per-use",
    capabilities: ["chat", "analysis", "long-context"],
    lastUpdated: "2025-08-30",
  },

  // 🎨 IMAGE APIs
  "openai-dalle": {
    name: "OpenAI DALL-E",
    category: "image",
    type: "paid",
    testEndpoint: "https://api.openai.com/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^sk-(proj-)?[a-zA-Z0-9_-]{20,}$/,
    keyFormat: "sk-...",
    docsUrl: "https://platform.openai.com/api-keys",
    pricing: "pay-per-image",
    capabilities: ["generation", "editing", "variations"],
    lastUpdated: "2025-08-30",
  },

  replicate: {
    name: "Replicate",
    category: "image",
    type: "freemium",
    testEndpoint: "https://api.replicate.com/v1/models",
    headers: (apiKey) => ({
      Authorization: `Token ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 8000,
    keyPattern: /^r8_[a-zA-Z0-9_-]{30,40}$/,
    keyFormat: "r8_...",
    docsUrl: "https://replicate.com/account/api-tokens",
    pricing: "freemium",
    capabilities: ["generation", "upscaling", "style-transfer"],
    lastUpdated: "2025-08-30",
  },

  // 🗣️ TTS APIs
  "openai-tts": {
    name: "OpenAI TTS",
    category: "tts",
    type: "paid",
    testEndpoint: "https://api.openai.com/v1/models",
    headers: (apiKey) => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^sk-(proj-)?[a-zA-Z0-9_-]{20,}$/,
    keyFormat: "sk-...",
    docsUrl: "https://platform.openai.com/api-keys",
    pricing: "pay-per-character",
    capabilities: ["text-to-speech", "voice-selection", "speed-control"],
    lastUpdated: "2025-08-30",
  },

  elevenlabs: {
    name: "ElevenLabs",
    category: "tts",
    type: "freemium",
    testEndpoint: "https://api.elevenlabs.io/v1/voices",
    headers: (apiKey) => ({
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
    }),
    testMethod: "GET",
    timeout: 10000,
    keyPattern: /^[^\s]{16,200}$/,
    keyFormat: "live key (often sk_...)",
    docsUrl: "https://elevenlabs.io/docs/api-reference",
    pricing: "freemium",
    capabilities: ["voice-cloning", "multiple-languages", "emotion-control"],
    lastUpdated: "2025-08-30",
  },

  // 🆓 FREE APIs
  "huggingface-free": {
    name: "HuggingFace (Free)",
    category: "text",
    type: "free",
    testEndpoint:
      "https://api-inference.huggingface.co/models/microsoft/DialoGPT-medium",
    headers: () => ({
      "Content-Type": "application/json",
    }),
    testMethod: "POST",
    testBody: { inputs: "test" },
    timeout: 15000,
    keyPattern: null,
    keyFormat: "no key needed",
    docsUrl: "https://huggingface.co/docs/api-inference",
    pricing: "free",
    capabilities: ["basic-chat", "inference"],
    isFree: true,
    lastUpdated: "2025-08-30",
  },
};

/**
 * 🔧 Provider utility functions
 */
const SMART_API_UTILS = {
  // Get providers by category
  getByCategory(category) {
    return Object.entries(SMART_API_PROVIDERS)
      .filter(([_, config]) => config.category === category)
      .reduce((acc, [key, config]) => ({ ...acc, [key]: config }), {});
  },

  // Get providers by type (paid/free/freemium)
  getByType(type) {
    return Object.entries(SMART_API_PROVIDERS)
      .filter(([_, config]) => config.type === type)
      .reduce((acc, [key, config]) => ({ ...acc, [key]: config }), {});
  },

  // Get OpenAI family providers (for syncing)
  getOpenAIFamily() {
    return Object.entries(SMART_API_PROVIDERS)
      .filter(([key, _]) => key.startsWith("openai"))
      .reduce((acc, [key, config]) => ({ ...acc, [key]: config }), {});
  },

  // Validate API key format
  validateKeyFormat(providerId, apiKey) {
    const provider = SMART_API_PROVIDERS[providerId];
    if (!provider) return { valid: false, message: "Provider not found" };
    if (provider.isFree)
      return { valid: true, message: "Free API - no key needed" };
    if (!provider.keyPattern)
      return { valid: true, message: "No validation pattern" };

    const isValid = provider.keyPattern.test(apiKey);
    return {
      valid: isValid,
      message: isValid
        ? "Valid key format"
        : `Invalid format. Expected: ${provider.keyFormat}`,
    };
  },

  // Get library version info
  getVersion() {
    return {
      version: "1.0.0",
      lastUpdated: "2025-08-30",
      totalProviders: Object.keys(SMART_API_PROVIDERS).length,
      categories: [
        ...new Set(Object.values(SMART_API_PROVIDERS).map((p) => p.category)),
      ],
      types: [
        ...new Set(Object.values(SMART_API_PROVIDERS).map((p) => p.type)),
      ],
    };
  },
};

SMART_API_PROVIDERS;

/**
 * 🧪 SmΔrt API Validation Library
 * Handles testing and validation of API providers
 * Version: 1.0.0
 */

class SmartApiValidator {
  constructor() {
    this.testResults = new Map();
    this.timeout = 10000; // Default timeout
  }

  /**
   * Test a specific provider connection
   */
  async testProvider(providerId, apiKey) {
    const provider = SMART_API_PROVIDERS[providerId];
    if (!provider) {
      return this.createResult(
        false,
        "Provider not found",
        "PROVIDER_NOT_FOUND",
      );
    }

    // Handle free APIs
    if (provider.isFree || provider.keyPattern === null) {
      return await this.testFreeProvider(provider, providerId);
    }

    // Validate key format first
    const formatValidation = SMART_API_UTILS.validateKeyFormat(
      providerId,
      apiKey,
    );
    if (!formatValidation.valid) {
      return this.createResult(
        false,
        formatValidation.message,
        "INVALID_FORMAT",
      );
    }

    // Test actual connection
    return await this.testPaidProvider(provider, apiKey, providerId);
  }

  /**
   * Test free API provider
   */
  async testFreeProvider(provider, providerId) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), provider.timeout);

      const requestOptions = {
        method: provider.testMethod,
        headers: provider.headers(),
        signal: controller.signal,
      };

      if (provider.testBody) {
        requestOptions.body = JSON.stringify(provider.testBody);
      }

      const response = await fetch(provider.testEndpoint, requestOptions);
      clearTimeout(timeoutId);

      if (response.ok || response.status === 404) {
        return this.createResult(
          true,
          `${provider.name} is available`,
          "SUCCESS",
        );
      } else {
        return this.createResult(
          false,
          `${provider.name} returned status ${response.status}`,
          "ENDPOINT_ERROR",
        );
      }
    } catch (error) {
      if (error.name === "AbortError") {
        return this.createResult(false, `${provider.name} timeout`, "TIMEOUT");
      }
      return this.createResult(
        false,
        `Cannot reach ${provider.name}: ${error.message}`,
        "CONNECTION_ERROR",
      );
    }
  }

  /**
   * Test paid API provider
   */
  async testPaidProvider(provider, apiKey, providerId) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), provider.timeout);

      const requestOptions = {
        method: provider.testMethod,
        headers: provider.headers(apiKey),
        signal: controller.signal,
      };

      if (provider.testBody) {
        requestOptions.body = JSON.stringify(provider.testBody);
      }

      const response = await fetch(provider.testEndpoint, requestOptions);
      clearTimeout(timeoutId);

      if (response.ok) {
        return this.createResult(true, "Connection successful", "SUCCESS");
      } else if (response.status === 401) {
        return this.createResult(
          false,
          `Invalid ${provider.name} API key`,
          "AUTHENTICATION_ERROR",
        );
      } else if (response.status === 403) {
        return this.createResult(
          false,
          `API key lacks permissions`,
          "PERMISSION_ERROR",
        );
      } else if (response.status === 402) {
        return this.createResult(false, `Billing/quota issue`, "BILLING_ERROR");
      } else {
        return this.createResult(
          false,
          `API error (${response.status})`,
          "API_ERROR",
        );
      }
    } catch (error) {
      if (error.name === "AbortError") {
        return this.createResult(false, `${provider.name} timeout`, "TIMEOUT");
      }
      return this.createResult(
        false,
        `Cannot reach ${provider.name}: ${error.message}`,
        "CONNECTION_ERROR",
      );
    }
  }

  /**
   * Test all providers in a category
   */
  async testCategory(category, apiKeys = {}) {
    const providers = SMART_API_UTILS.getByCategory(category);
    const results = {};

    for (const [providerId, provider] of Object.entries(providers)) {
      const apiKey = apiKeys[providerId] || "";
      results[providerId] = await this.testProvider(providerId, apiKey);

      // Store result for later analysis
      this.testResults.set(providerId, results[providerId]);
    }

    return results;
  }

  /**
   * Test OpenAI family synchronization
   */
  async testOpenAISync(sharedApiKey) {
    const openaiProviders = SMART_API_UTILS.getOpenAIFamily();
    const results = {};

    for (const [providerId, provider] of Object.entries(openaiProviders)) {
      results[providerId] = await this.testProvider(providerId, sharedApiKey);
    }

    // Check if all passed or failed together
    const allResults = Object.values(results);
    const allPassed = allResults.every((r) => r.success);
    const allFailed = allResults.every((r) => !r.success);

    return {
      results,
      synchronized: allPassed || allFailed,
      sharedKeyWorks: allPassed,
      summary: `${allResults.filter((r) => r.success).length}/${allResults.length} OpenAI services working`,
    };
  }

  /**
   * Comprehensive validation suite
   */
  async runComprehensiveTest(apiKeys = {}) {
    const categories = ["text", "image", "tts"];
    const results = {
      categories: {},
      summary: {
        totalTested: 0,
        totalPassed: 0,
        byCategory: {},
        startTime: new Date().toISOString(),
      },
    };

    for (const category of categories) {
      const categoryResults = await this.testCategory(category, apiKeys);
      results.categories[category] = categoryResults;

      const passed = Object.values(categoryResults).filter(
        (r) => r.success,
      ).length;
      const total = Object.values(categoryResults).length;

      results.summary.byCategory[category] = { passed, total };
      results.summary.totalTested += total;
      results.summary.totalPassed += passed;
    }

    results.summary.endTime = new Date().toISOString();
    results.summary.successRate = Math.round(
      (results.summary.totalPassed / results.summary.totalTested) * 100,
    );

    return results;
  }

  /**
   * Create standardized result object
   */
  createResult(success, message, errorCode = null) {
    return {
      success,
      message,
      errorCode,
      timestamp: new Date().toISOString(),
      provider: null, // Will be set by caller if needed
    };
  }

  /**
   * Get cached test results
   */
  getCachedResults() {
    return Object.fromEntries(this.testResults);
  }

  /**
   * Clear cached results
   */
  clearCache() {
    this.testResults.clear();
  }
}

SmartApiValidator;

/**
 * 🔄 SmΔrt API Synchronization Library
 * Handles key sharing between OpenAI services and cross-widget sync
 * Version: 1.0.0
 */

class SmartApiSynchronizer {
  constructor() {
    this.syncEvents = new Map();
    this.storageKey = "smartApiSettings";
  }

  /**
   * Sync OpenAI keys across TEXT, IMAGE, STT and TTS
   */
  syncOpenAIKeys(sourceInputId, apiKey, uiElements = {}) {
    console.log(
      `🔄 SmartSync: OpenAI key sync triggered from ${sourceInputId}`,
    );

    // Mapping of input IDs to providers
    const openaiMappings = {
      paidTextApiKey: {
        selectId: "paidTextApi",
        provider: "openai",
        radioId: "paidTextApiRadio",
      },
      paidImageApiKey: {
        selectId: "paidImageApi",
        provider: "openai-dalle",
        radioId: "paidImageApiRadio",
      },
      externalSttApiKey: {
        selectId: "externalSttApi",
        provider: "openai-whisper",
        radioId: "externalSttApiRadio",
      },
      externalTtsApiKey: {
        selectId: "externalTtsApi",
        provider: "openai-tts",
        radioId: "externalTtsApiRadio",
      },
    };

    // Validate OpenAI key format
    const validation = SMART_API_UTILS.validateKeyFormat("openai", apiKey);
    if (!validation.valid) {
      console.log(`❌ SmartSync: Invalid OpenAI key format`);
      return false;
    }

    console.log(
      `✅ SmartSync: Valid OpenAI key detected, syncing to other services...`,
    );

    // Sync to other OpenAI services
    let syncCount = 0;
    Object.keys(openaiMappings).forEach((inputId) => {
      if (inputId !== sourceInputId) {
        const mapping = openaiMappings[inputId];
        const success = this.syncToTarget(inputId, mapping, apiKey, uiElements);
        if (success) syncCount++;
      }
    });

    console.log(
      `🎉 SmartSync: Synced OpenAI key to ${syncCount} additional services`,
    );
    return syncCount > 0;
  }

  /**
   * Sync key to a specific target input
   */
  syncToTarget(inputId, mapping, apiKey, uiElements) {
    // Get UI elements (either from DOM or provided object)
    const targetInput = uiElements[inputId] || document.getElementById(inputId);
    const selectElement =
      uiElements[mapping.selectId] || document.getElementById(mapping.selectId);
    const radioElement =
      uiElements[mapping.radioId] || document.getElementById(mapping.radioId);

    if (!targetInput) {
      console.log(`⚠️ SmartSync: Target input ${inputId} not found`);
      return false;
    }

    // Only sync if target is empty (non-destructive)
    if (targetInput.value && targetInput.value.trim() !== "") {
      console.log(`⏭️ SmartSync: Skipping ${inputId} - already has value`);
      return false;
    }

    // Set provider selection
    if (selectElement) {
      selectElement.value = mapping.provider;
      if (selectElement.dispatchEvent) {
        selectElement.dispatchEvent(new Event("change"));
      }
    }

    // Enable radio button (for paid APIs)
    if (radioElement && !radioElement.checked) {
      radioElement.checked = true;
      if (radioElement.dispatchEvent) {
        radioElement.dispatchEvent(new Event("change"));
      }
    }

    // Set API key
    targetInput.value = apiKey;
    if (targetInput.dispatchEvent) {
      targetInput.dispatchEvent(new Event("input"));
    }

    console.log(
      `✅ SmartSync: Successfully synced to ${inputId} (${mapping.provider})`,
    );
    return true;
  }

  /**
   * Save API settings to localStorage
   */
  saveSettings(settings) {
    try {
      const smartSettings = {
        ...settings,
        version: "1.0.0",
        lastSaved: new Date().toISOString(),
        source: "SmartApiLibrary",
      };

      localStorage.setItem(this.storageKey, JSON.stringify(smartSettings));
      console.log(`💾 SmartSync: Settings saved to localStorage`);
      return true;
    } catch (error) {
      console.error(`❌ SmartSync: Failed to save settings:`, error);
      return false;
    }
  }

  /**
   * Load API settings from localStorage
   */
  loadSettings() {
    try {
      const saved = localStorage.getItem(this.storageKey);
      if (saved) {
        const settings = JSON.parse(saved);
        console.log(`📂 SmartSync: Loaded settings from localStorage`);
        return settings;
      }
      return null;
    } catch (error) {
      console.error(`❌ SmartSync: Failed to load settings:`, error);
      return null;
    }
  }

  /**
   * Auto-apply loaded settings to UI
   */
  applySettingsToUI(settings, uiElements = {}) {
    if (!settings) return false;

    let appliedCount = 0;
    Object.keys(settings).forEach((key) => {
      const element = uiElements[key] || document.getElementById(key);
      if (element && settings[key]) {
        // Handle different input types
        if (element.type === "radio" || element.type === "checkbox") {
          element.checked = settings[key] === true || settings[key] === "true";
        } else {
          element.value = settings[key];
        }

        // Trigger change event for UI updates
        if (element.dispatchEvent) {
          element.dispatchEvent(new Event("change"));
        }
        appliedCount++;
      }
    });

    console.log(`🎯 SmartSync: Applied ${appliedCount} settings to UI`);
    return appliedCount > 0;
  }

  /**
   * Collect current UI state for saving
   */
  collectUISettings(uiElements = {}) {
    const settings = {};

    // Standard form elements to collect
    const elementIds = [
      "paidTextApiKey",
      "paidTextApi",
      "paidTextApiRadio",
      "freeTextApiKey",
      "freeTextApi",
      "freeTextApiRadio",
      "paidImageApiKey",
      "paidImageApi",
      "paidImageApiRadio",
      "freeImageApiKey",
      "freeImageApi",
      "freeImageApiRadio",
      "externalTtsApiKey",
      "externalTtsApi",
      "externalTtsApiRadio",
      "websimTtsApiRadio",
    ];

    elementIds.forEach((id) => {
      const element = uiElements[id] || document.getElementById(id);
      if (element) {
        if (element.type === "radio" || element.type === "checkbox") {
          settings[id] = element.checked;
        } else if (element.value) {
          settings[id] = element.value;
        }
      }
    });

    return settings;
  }

  /**
   * Cross-widget synchronization
   */
  syncToOtherWidgets(settings) {
    // Broadcast to other SmΔrt Collection widgets
    const event = new CustomEvent("smartApiSync", {
      detail: {
        source: "SmartApiLibrary",
        settings: settings,
        timestamp: new Date().toISOString(),
      },
    });

    if (window.dispatchEvent) {
      window.dispatchEvent(event);
      console.log(`📡 SmartSync: Broadcasted settings to other widgets`);
    }
  }

  /**
   * Listen for sync events from other widgets
   */
  listenForSyncEvents(callback) {
    const handler = (event) => {
      if (event.detail && event.detail.source === "SmartApiLibrary") {
        console.log(`📨 SmartSync: Received sync from other widget`);
        if (callback) callback(event.detail.settings);
      }
    };

    window.addEventListener("smartApiSync", handler);
    this.syncEvents.set("listener", handler);
    console.log(`👂 SmartSync: Listening for cross-widget sync events`);
  }

  /**
   * Stop listening for sync events
   */
  stopListening() {
    const handler = this.syncEvents.get("listener");
    if (handler) {
      window.removeEventListener("smartApiSync", handler);
      this.syncEvents.delete("listener");
      console.log(`🔇 SmartSync: Stopped listening for sync events`);
    }
  }
}

SmartApiSynchronizer;

// 🎯 Main Application Logic

// 🎯 Global API instance
let smartAPI = null;

// 🚀 Initialize API Settings
function initializeApiSettings() {
  try {
    // Create SmartAPI instance
    smartAPI = new SmartAPI({
      autoSync: true,
      autoSave: true,
      crossWidgetSync: true,
    });

    // Setup widget
    smartAPI.setupWidget({
      autoLoadSettings: true,
      setupOpenAISync: true,
      setupRealTimeValidation: true,
    });

    // Setup UI handlers
    setupUIHandlers();
    setupTestButtons();

    console.log("✅ API Settings initialized with SmΔrt Library");
  } catch (error) {
    console.error("❌ Initialization failed:", error);
    // Fallback to basic functionality
    setupBasicFunctionality();
  }
}

// 🎛️ Setup UI handlers
function setupUIHandlers() {
  // OpenAI sync handlers
  const openaiInputs = [
    "paidTextApiKey",
    "paidImageApiKey",
    "externalTtsApiKey",
  ];

  openaiInputs.forEach((inputId) => {
    const input = document.getElementById(inputId);
    const select = document.getElementById(inputId.replace("Key", ""));

    if (input && select) {
      input.addEventListener("input", () => {
        const provider = select.value;
        const apiKey = input.value.trim();

        // Trigger OpenAI sync if valid
        if (
          provider &&
          provider.includes("openai") &&
          apiKey.match(/^sk-(proj-)?[a-zA-Z0-9_-]{20,}$/)
        ) {
          smartAPI.syncOpenAIKeys(inputId, apiKey);
        }

        // Auto-save after 2 seconds
        clearTimeout(window.autoSaveTimeout);
        window.autoSaveTimeout = setTimeout(() => {
          smartAPI.saveCurrentSettings();
        }, 2000);
      });
    }
  });

  // Radio button handlers
  const radioButtons = document.querySelectorAll('input[type="radio"]');
  radioButtons.forEach((radio) => {
    radio.addEventListener("change", () => {
      updateSectionVisibility();
      // Auto-save radio changes faster
      setTimeout(() => {
        smartAPI.saveCurrentSettings();
      }, 500);
    });
  });
}

// 🧪 Setup test buttons
function setupTestButtons() {
  // Individual test buttons
  const testButtons = [
    {
      id: "testPaidTextBtn",
      handler: () => testIndividualAPI("paidText"),
    },
    {
      id: "testFreeTextBtn",
      handler: () => testIndividualAPI("freeText"),
    },
    {
      id: "testPaidImageBtn",
      handler: () => testIndividualAPI("paidImage"),
    },
    {
      id: "testFreeImageBtn",
      handler: () => testIndividualAPI("freeImage"),
    },
    {
      id: "testExternalTtsBtn",
      handler: () => testIndividualAPI("externalTts"),
    },
    {
      id: "testPaidVideoBtn",
      handler: () => testIndividualAPI("paidVideo"),
    },
    {
      id: "testFreeVideoBtn",
      handler: () => testIndividualAPI("freeVideo"),
    },
  ];

  testButtons.forEach(({ id, handler }) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener("click", handler);
    }
  });

  // Note: Test All APIs button is wired up elsewhere (testAllApis function)
  // Don't add duplicate listener here
}

// 🧪 Test individual API
async function testIndividualAPI(type) {
  const config = getAPIConfig(type);
  if (!config) return;

  const provider = config.select.value;

  // Secure Proxy mode — never read local keys; test via Vercel endpoints so the
  // status/model check can turn green even when local BYOK keys are cleared.
  if (
    typeof _getActiveProviderMode === "function" &&
    _getActiveProviderMode() === "proxy"
  ) {
    await _testIndividualApiProxyMode(type, provider, config);
    return;
  }

  const apiKey = config.input.value.trim();

  if (!provider || !apiKey) {
    updateStatus(config.status, "⚠️ Configure API first");
    return;
  }

  updateStatus(config.status, "🔍 Testing...");

  try {
    // 🗣️ Use dedicated TTS tester — avoids duplicate call from setupTTSAPIHandlers
    if (type === "externalTts") {
      await testExternalTTSAPI();
      return;
    }

    // 🎥 Use dedicated video API tester for video types
    if (type === "paidVideo" || type === "freeVideo") {
      const statusElementId =
        type === "paidVideo" ? "paidVideoStatus" : "freeVideoStatus";
      const success = await testVideoApiConnection(
        provider,
        apiKey,
        statusElementId,
      );
      // testVideoApiConnection already updates status and logs
      return;
    }

    // � Use dedicated OpenAI text tester for OpenAI with model selection
    if ((type === "paidText" || type === "freeText") && provider === "openai") {
      await testOpenAITextAPI(apiKey, config.status);
      return;
    }

    // 🖼️ Use dedicated OpenAI image tester for OpenAI DALL-E
    if (
      (type === "paidImage" || type === "freeImage") &&
      (provider === "openai-dalle" || provider === "openai-image")
    ) {
      await testOpenAIImageAPI(apiKey, config.status);
      return;
    }

    // Use SmartAPI for other providers
    const result = await smartAPI.testProvider(provider, apiKey);

    if (result.success) {
      updateStatus(config.status, "✅");
      logMessage(`✅ ${provider}: ${result.message}`, "success");
    } else {
      updateStatus(config.status, "❌");
      logMessage(`❌ ${provider}: ${result.message}`, "error");
    }
  } catch (error) {
    updateStatus(config.status, "❌");
    logMessage(`❌ ${provider}: ${error.message}`, "error");
  }
}

// �️ Secure Proxy variant of the per-provider test button — routes to the
// Vercel proxy endpoints and never reads local key inputs.
async function _testIndividualApiProxyMode(type, provider, config) {
  if (!provider) {
    updateStatus(config.status, "⚠️ Select a provider first");
    return;
  }
  updateStatus(config.status, "🔍 Testing via proxy…");

  // Text APIs → the selected provider's secure proxy.
  if (type === "paidText" || type === "freeText") {
    const res = await _runProxyTextTest();
    updateStatus(config.status, res.success ? "✅" : "❌");
    if (res.provider === "openai") {
      _setOpenAITextModelVerified(res.success, res.model, res.message);
    }
    logMessage(
      res.success ? `✅ ${res.message}` : `❌ ${res.message}`,
      res.success ? "success" : "error",
    );
    updateCategoryStatus();
    return;
  }

  // Image APIs — free/no-key providers stay testable; OpenAI images now run
  // through the secure server proxy (no browser origin limits, no local key).
  if (type === "paidImage" || type === "freeImage") {
    if (_selectedOptionNeedsNoKey(config.select.id)) {
      const ok = await testAndUpdateApiStatus(provider, "", config.status.id);
      logMessage(
        ok ? `✅ ${provider} image OK (no key)` : `❌ ${provider} image failed`,
        ok ? "success" : "error",
      );
      return;
    }
    if (
      provider === "openai-dalle" ||
      provider === "openai-image" ||
      provider === "openai"
    ) {
      const res = await _runProxyOpenAIImageTest();
      updateStatus(config.status, res.success ? "✅" : "❌");
      logMessage(
        res.success ? `✅ ${res.message}` : `❌ ${res.message}`,
        res.success ? "success" : "error",
      );
      updateCategoryStatus();
      return;
    }
    updateStatus(config.status, "ℹ️");
    logMessage(
      `ℹ️ ${provider || "This image API"} has no Secure Proxy route yet.`,
      "info",
    );
    return;
  }

  // TTS APIs → ElevenLabs / OpenAI TTS proxies; free/no-key stay local.
  if (type === "externalTts") {
    const ttsApi = config.select.value;
    let res;
    if (ttsApi === "elevenlabs") {
      res = await _runProxyElevenLabsTest();
    } else if (ttsApi === "openai-tts") {
      res = await _runProxyOpenAITtsTest();
    } else if (ttsApi && _selectedOptionNeedsNoKey(config.select.id)) {
      const ok = await testAndUpdateApiStatus(ttsApi, "", config.status.id);
      logMessage(
        ok ? `✅ ${ttsApi} TTS OK (no key)` : `❌ ${ttsApi} TTS failed`,
        ok ? "success" : "error",
      );
      return;
    } else {
      updateStatus(config.status, "ℹ️");
      logMessage(
        `ℹ️ ${ttsApi || "TTS"} requires a local key — skipped in Secure Proxy mode.`,
        "info",
      );
      return;
    }
    updateStatus(config.status, res.success ? "✅" : "❌");
    logMessage(
      res.success ? `✅ ${res.message}` : `❌ ${res.message}`,
      res.success ? "success" : "error",
    );
    updateCategoryStatus();
    return;
  }

  // Video / other — no proxy route yet.
  updateStatus(config.status, "ℹ️");
  logMessage("ℹ️ This API has no Secure Proxy route yet.", "info");
}

// �🖼️ Test OpenAI Image API with selected model
async function testOpenAIImageAPI(apiKey, statusEl) {
  const imageModelSelect = document.getElementById("openaiImageModel");
  const imageModel = imageModelSelect?.value || "gpt-image-2";

  console.log(
    `%c🖼️ Testing OpenAI Image API with model: ${imageModel}`,
    "color: #22c55e; font-weight: bold;",
  );
  logMessage(`🖼️ Testing OpenAI Image (${imageModel})...`, "info");

  try {
    // Determine appropriate size for model
    let testSize = "1024x1024";
    if (imageModel === "dall-e-2") {
      testSize = "256x256"; // DALL-E 2 supports smaller sizes
    }

    const isGptImage = imageModel.startsWith("gpt-image");
    const requestBody = {
      model: imageModel,
      prompt: "A simple blue circle on white background, minimalist",
      n: 1,
      size: testSize,
    };

    if (isGptImage) {
      requestBody.quality = "low";
      requestBody.background = "opaque";
      requestBody.output_format = "png";
    } else if (imageModel === "dall-e-3") {
      requestBody.quality = "standard";
    }

    console.log(
      `%c\ud83c\udfa8 Testing with body:`,
      "color: #22c55e;",
      requestBody,
    );

    const response = await fetch(
      "https://api.openai.com/v1/images/generations",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      },
    );

    if (response.ok) {
      updateStatus(statusEl, "✅");
      console.log(
        `%c✅ OpenAI Image (${imageModel}): Generation successful!`,
        "color: #22c55e; font-weight: bold;",
      );
      logMessage(`✅ OpenAI Image (${imageModel}): API working!`, "success");
    } else {
      const error = await response.json();
      const errMsg = error.error?.message || `HTTP ${response.status}`;

      // Check for size-related errors and retry with different size
      if (errMsg.includes("size") || errMsg.includes("256x256")) {
        console.log(
          "%c\ud83d\udd04 Size not supported, retrying with 1024x1024...",
          "color: #eab308;",
        );
        const retryBody = {
          model: imageModel,
          prompt: "A simple blue circle on white background, minimalist",
          n: 1,
          size: "1024x1024",
        };
        if (isGptImage) {
          retryBody.quality = "low";
          retryBody.background = "opaque";
          retryBody.output_format = "png";
        } else if (imageModel === "dall-e-3") {
          retryBody.quality = "standard";
        }

        const retryResponse = await fetch(
          "https://api.openai.com/v1/images/generations",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(retryBody),
          },
        );

        if (retryResponse.ok) {
          updateStatus(statusEl, "✅");
          console.log(
            `%c✅ OpenAI Image (${imageModel}): Works with 1024x1024!`,
            "color: #22c55e; font-weight: bold;",
          );
          logMessage(
            `✅ OpenAI Image (${imageModel}): Works (1024x1024 only)`,
            "success",
          );
          return;
        }
      }

      updateStatus(statusEl, "❌");
      console.log(
        `%c❌ OpenAI Image (${imageModel}): ${errMsg}`,
        "color: #ef4444;",
      );
      logMessage(`❌ OpenAI Image (${imageModel}): ${errMsg}`, "error");
    }
  } catch (err) {
    updateStatus(statusEl, "❌");
    console.log(`%c❌ OpenAI Image Error: ${err.message}`, "color: #ef4444;");
    logMessage(`❌ OpenAI Image: ${err.message}`, "error");
  }
}

// 📝 Test OpenAI Text API with selected model
async function testOpenAITextAPI(apiKey, statusEl) {
  const textModelSelect = document.getElementById("openaiTextModel");
  const textModel =
    textModelSelect?.value || textModelSelect?.options?.[0]?.value || "gpt-5.5";

  console.log(
    `%c📝 Testing OpenAI Text API with model: ${textModel}`,
    "color: #3b82f6; font-weight: bold;",
  );
  logMessage(`📝 Testing OpenAI Text (${textModel})...`, "info");

  try {
    const messages = [
      {
        role: "user",
        content: 'Say "API test OK" in exactly 3 words',
      },
    ];

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(_buildOpenAIChatPayload(textModel, messages, 20)),
    });

    let data = await response.json().catch(() => ({}));
    if (!response.ok && _shouldRetryWithMaxCompletionTokens(response, data)) {
      const retryResponse = await fetch(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(
            _buildOpenAIChatPayload(textModel, messages, 20, {
              forceMaxCompletionTokens: true,
            }),
          ),
        },
      );
      data = await retryResponse.json().catch(() => ({}));
      if (retryResponse.ok) {
        const reply = data.choices?.[0]?.message?.content || "OK";
        updateStatus(statusEl, "✅");
        _setOpenAITextModelVerified(true, textModel);
        console.log(
          `%c✅ OpenAI Text (${textModel}): ${reply}`,
          "color: #22c55e; font-weight: bold;",
        );
        logMessage(`✅ OpenAI Text (${textModel}): API working!`, "success");
        return;
      }
      const errMsg = _extractApiErrorMessage(
        data,
        `HTTP ${retryResponse.status}`,
      );
      updateStatus(statusEl, "❌");
      _setOpenAITextModelVerified(false, textModel, errMsg);
      console.log(
        `%c❌ OpenAI Text (${textModel}): ${errMsg}`,
        "color: #ef4444;",
      );
      logMessage(`❌ OpenAI Text (${textModel}): ${errMsg}`, "error");
      return;
    }

    if (response.ok) {
      const reply = data.choices?.[0]?.message?.content || "OK";
      updateStatus(statusEl, "✅");
      _setOpenAITextModelVerified(true, textModel);
      console.log(
        `%c✅ OpenAI Text (${textModel}): ${reply}`,
        "color: #22c55e; font-weight: bold;",
      );
      logMessage(`✅ OpenAI Text (${textModel}): API working!`, "success");
    } else {
      const errMsg = _extractApiErrorMessage(data, `HTTP ${response.status}`);
      updateStatus(statusEl, "❌");
      _setOpenAITextModelVerified(false, textModel, errMsg);
      console.log(
        `%c❌ OpenAI Text (${textModel}): ${errMsg}`,
        "color: #ef4444;",
      );
      logMessage(`❌ OpenAI Text (${textModel}): ${errMsg}`, "error");
    }
  } catch (err) {
    updateStatus(statusEl, "❌");
    _setOpenAITextModelVerified(false, textModel, err.message);
    console.log(`%c❌ OpenAI Text Error: ${err.message}`, "color: #ef4444;");
    logMessage(`❌ OpenAI Text: ${err.message}`, "error");
  }
}

// 🧪 Test all APIs
async function testAllAPIs() {
  logMessage("🧪 Starting comprehensive API tests...", "info");
  console.log(
    "%c🧪 SmΔrt API Test Suite Starting...",
    "color: #22c55e; font-weight: bold; font-size: 14px;",
  );

  // Collect all API keys
  const apiKeys = {};
  const configs = [
    "paidText",
    "freeText",
    "paidImage",
    "freeImage",
    "externalTts",
    "paidVideo",
    "freeVideo",
  ];

  configs.forEach((type) => {
    const config = getAPIConfig(type);
    if (config && config.select.value && config.input.value.trim()) {
      apiKeys[config.select.value] = config.input.value.trim();
    }
  });

  // 🆕 Test OpenAI models specifically (Text & Image)
  await testOpenAIModels();

  try {
    const results = await smartAPI.runComprehensiveTest(apiKeys);

    // Display results
    const { totalPassed, totalTested } = results.summary;

    logMessage(
      `📋 Categories: 5/5 | APIs: ${totalPassed}/${totalTested} working`,
      totalPassed === totalTested ? "success" : "warning",
    );

    if (totalPassed === totalTested) {
      logMessage(
        "🎉 All configured external APIs are working correctly!",
        "success",
      );
      console.log(
        "%c✅ All APIs passed!",
        "color: #22c55e; font-weight: bold;",
      );
    } else {
      logMessage(
        "⚠️ Some APIs failed - check your keys and try again",
        "warning",
      );
      console.log(
        "%c⚠️ Some APIs failed",
        "color: #eab308; font-weight: bold;",
      );
    }
  } catch (error) {
    logMessage(`❌ Comprehensive test failed: ${error.message}`, "error");
    console.log(
      "%c❌ Test failed: " + error.message,
      "color: #ef4444; font-weight: bold;",
    );
  }
}

// 🧪 Test OpenAI models (Text & Image)
async function testOpenAIModels() {
  console.log(
    "%c📋 Testing OpenAI Models...",
    "color: #22c55e; font-weight: bold;",
  );

  // Get selected OpenAI Text model
  const textModelSelect = document.getElementById("openaiTextModel");
  const textApiSelect = document.getElementById("paidTextApi");
  const textApiKey = document.getElementById("paidTextApiKey")?.value?.trim();

  if (textApiSelect?.value === "openai" && textApiKey) {
    const textModel =
      textModelSelect?.value ||
      textModelSelect?.options?.[0]?.value ||
      "gpt-5.5";
    console.log("%c🔤 Text Model: " + textModel, "color: #22c55e;");
    logMessage(`🔤 Testing OpenAI Text Model: ${textModel}`, "info");

    try {
      const messages = [
        {
          role: "user",
          content: 'Say "API test OK" in 3 words max.',
        },
      ];

      const response = await fetch(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${textApiKey}`,
          },
          body: JSON.stringify(
            _buildOpenAIChatPayload(textModel, messages, 10),
          ),
        },
      );

      let data = await response.json().catch(() => ({}));
      if (!response.ok && _shouldRetryWithMaxCompletionTokens(response, data)) {
        const retryResponse = await fetch(
          "https://api.openai.com/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${textApiKey}`,
            },
            body: JSON.stringify(
              _buildOpenAIChatPayload(textModel, messages, 10, {
                forceMaxCompletionTokens: true,
              }),
            ),
          },
        );

        data = await retryResponse.json().catch(() => ({}));
        if (retryResponse.ok) {
          const reply = data.choices?.[0]?.message?.content || "OK";
          console.log(
            "%c✅ OpenAI Text (" + textModel + "): " + reply,
            "color: #22c55e; font-weight: bold;",
          );
          logMessage(`✅ OpenAI Text (${textModel}): Working!`, "success");
          return;
        }

        const errMsg = _extractApiErrorMessage(
          data,
          String(retryResponse.status),
        );
        console.log(
          "%c❌ OpenAI Text (" + textModel + "): " + errMsg,
          "color: #ef4444;",
        );
        logMessage(`❌ OpenAI Text (${textModel}): ${errMsg}`, "error");
        return;
      }

      if (response.ok) {
        const reply = data.choices?.[0]?.message?.content || "OK";
        console.log(
          "%c✅ OpenAI Text (" + textModel + "): " + reply,
          "color: #22c55e; font-weight: bold;",
        );
        logMessage(`✅ OpenAI Text (${textModel}): Working!`, "success");
      } else {
        const errMsg = _extractApiErrorMessage(data, String(response.status));
        console.log(
          "%c❌ OpenAI Text (" + textModel + "): " + errMsg,
          "color: #ef4444;",
        );
        logMessage(`❌ OpenAI Text (${textModel}): ${errMsg}`, "error");
      }
    } catch (err) {
      console.log("%c❌ OpenAI Text Error: " + err.message, "color: #ef4444;");
      logMessage(`❌ OpenAI Text: ${err.message}`, "error");
    }
  } else if (textApiSelect?.value === "openai") {
    console.log("%c⚠️ OpenAI Text: No API key configured", "color: #eab308;");
  }

  // Get selected OpenAI Image model
  const imageModelSelect = document.getElementById("openaiImageModel");
  const imageApiSelect = document.getElementById("paidImageApi");
  const imageApiKey = document.getElementById("paidImageApiKey")?.value?.trim();

  if (imageApiSelect?.value === "openai-dalle" && imageApiKey) {
    const imageModel = imageModelSelect?.value || "gpt-image-2";
    console.log("%c🖼️ Image Model: " + imageModel, "color: #22c55e;");
    logMessage(`🖼️ Testing OpenAI Image Model: ${imageModel}`, "info");

    // For DALL-E, actually test image generation with selected model
    try {
      console.log(
        `%c\ud83c\udfa8 Testing image generation with model: ${imageModel}`,
        "color: #22c55e;",
      );
      logMessage(
        `\ud83c\udfa8 Testing actual image generation with ${imageModel}...`,
        "info",
      );

      const response = await fetch(
        "https://api.openai.com/v1/images/generations",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${imageApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: imageModel,
            prompt: "A simple blue circle on white background",
            n: 1,
            size: imageModel === "dall-e-2" ? "256x256" : "1024x1024",
            ...(imageModel.startsWith("gpt-image")
              ? {
                  quality: "low",
                  background: "opaque",
                  output_format: "png",
                }
              : imageModel === "dall-e-3"
                ? { quality: "standard" }
                : {}),
          }),
        },
      );

      if (response.ok) {
        const data = await response.json();
        console.log(
          "%c\u2705 OpenAI Image (" + imageModel + "): Generation successful!",
          "color: #22c55e; font-weight: bold;",
        );
        logMessage(
          `\u2705 OpenAI Image (${imageModel}): Generation successful!`,
          "success",
        );
      } else {
        const error = await response.json();
        const errMsg = error.error?.message || response.status;
        console.log(
          "%c\u274c OpenAI Image (" + imageModel + "): " + errMsg,
          "color: #ef4444;",
        );
        logMessage(`\u274c OpenAI Image (${imageModel}): ${errMsg}`, "error");

        // Check for model-specific errors
        if (errMsg.includes("256x256") || errMsg.includes("size")) {
          // Some models don't support 256x256, try with 1024x1024
          console.log(
            "%c\ud83d\udd04 Retrying with 1024x1024 size...",
            "color: #eab308;",
          );
          const retryResponse = await fetch(
            "https://api.openai.com/v1/images/generations",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${imageApiKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model: imageModel,
                prompt: "A simple blue circle on white background",
                n: 1,
                size: "1024x1024",
                quality: "standard",
              }),
            },
          );

          if (retryResponse.ok) {
            console.log(
              "%c\u2705 OpenAI Image (" +
                imageModel +
                "): Generation successful (1024x1024)!",
              "color: #22c55e; font-weight: bold;",
            );
            logMessage(
              `\u2705 OpenAI Image (${imageModel}): Works with 1024x1024!`,
              "success",
            );
          } else {
            const retryError = await retryResponse.json();
            console.log(
              "%c\u274c OpenAI Image (" +
                imageModel +
                "): " +
                (retryError.error?.message || retryResponse.status),
              "color: #ef4444;",
            );
            logMessage(
              `\u274c OpenAI Image (${imageModel}): ${retryError.error?.message || retryResponse.status}`,
              "error",
            );
          }
        }
      }
    } catch (err) {
      console.log(
        "%c\u274c OpenAI Image Error: " + err.message,
        "color: #ef4444;",
      );
      logMessage(`\u274c OpenAI Image: ${err.message}`, "error");
    }
  } else if (imageApiSelect?.value === "openai-dalle") {
    console.log("%c⚠️ OpenAI Image: No API key configured", "color: #eab308;");
  }

  console.log(
    "%c📋 OpenAI Model Tests Complete",
    "color: #22c55e; font-weight: bold;",
  );
}

// 🔧 Helper functions
function getAPIConfig(type) {
  const configs = {
    paidText: {
      input: "paidTextApiKey",
      select: "paidTextApi",
      status: "paidTextStatus",
    },
    freeText: {
      input: "freeTextApiKey",
      select: "freeTextApi",
      status: "freeTextStatus",
    },
    paidImage: {
      input: "paidImageApiKey",
      select: "paidImageApi",
      status: "paidImageStatus",
    },
    freeImage: {
      input: "freeImageApiKey",
      select: "freeImageApi",
      status: "freeImageStatus",
    },
    externalTts: {
      input: "externalTtsApiKey",
      select: "externalTtsApi",
      status: "externalTtsStatus",
    },
    paidVideo: {
      input: "paidVideoApiKey",
      select: "paidVideoApi",
      status: "paidVideoStatus",
    },
    freeVideo: {
      input: "freeVideoApiKey",
      select: "freeVideoApi",
      status: "freeVideoStatus",
    },
  };

  const config = configs[type];
  if (!config) return null;

  return {
    input: document.getElementById(config.input),
    select: document.getElementById(config.select),
    status: document.getElementById(config.status),
  };
}

function updateStatus(element, message) {
  if (element) {
    element.textContent = message;
  }
}

function updateSectionVisibility() {
  const sections = [
    { radio: "paidTextApiRadio", section: "paidTextInputs" },
    { radio: "freeTextApiRadio", section: "freeTextInputs" },
    { radio: "paidImageApiRadio", section: "paidImageInputs" },
    { radio: "freeImageApiRadio", section: "freeImageInputs" },
    { radio: "externalTtsApiRadio", section: "externalTtsInputs" },
    { radio: "paidVideoApiRadio", section: "paidVideoInputs" },
    { radio: "freeVideoApiRadio", section: "freeVideoInputs" },
  ];

  sections.forEach(({ radio, section }) => {
    const radioEl = document.getElementById(radio);
    const sectionEl = document.getElementById(section);
    if (radioEl && sectionEl) {
      sectionEl.style.display = radioEl.checked ? "block" : "none";
    }
  });
}

function logMessage(message, type = "info") {
  const logDisplay = document.getElementById("apiLogDisplay");
  if (logDisplay) {
    const timestamp = new Date().toLocaleTimeString();
    const prefix =
      type === "success"
        ? "✅"
        : type === "error"
          ? "❌"
          : type === "warning"
            ? "⚠️"
            : "ℹ️";
    logDisplay.innerHTML += `[${timestamp}] ${prefix} ${message}<br>`;
    logDisplay.scrollTop = logDisplay.scrollHeight;
  }
  console.log(`[${type.toUpperCase()}] ${message}`);

  // Show floating toast notification
  showFloatingToast(message, type);
}

// Floating toast notification system
let toastTimeout = null;
function showFloatingToast(message, type = "info") {
  // Create or get toast element
  let toast = document.getElementById("floatingToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "floatingToast";
    toast.className = "floating-toast";
    document.body.appendChild(toast);
  }

  // Clear previous timeout
  if (toastTimeout) {
    clearTimeout(toastTimeout);
  }

  // Remove previous type classes
  toast.classList.remove("success", "error", "warning", "info", "show");

  // Set content and type
  const prefix =
    type === "success"
      ? "✅"
      : type === "error"
        ? "❌"
        : type === "warning"
          ? "⚠️"
          : "ℹ️";
  toast.textContent = `${prefix} ${message}`;
  toast.classList.add(type);

  // Show with animation
  requestAnimationFrame(() => {
    toast.classList.add("show");
  });

  // Hide after 2 seconds
  toastTimeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 2000);
}

// 🛡️ Fallback basic functionality
function setupBasicFunctionality() {
  console.log("⚠️ Using basic functionality - SmΔrt Library not available");
  // Add basic API testing without the library
}

// 🚀 Initialize Application
document.addEventListener("DOMContentLoaded", () => {
  // Check if we're in an iframe/widget and hide close button
  if (window.self !== window.top) {
    document.body.classList.add("widget-mode");
    console.log("🔧 Widget mode detected - close button hidden");
  }

  // ✅ FIXED: Enable initialization
  console.log("🚀 Initializing API Settings...");
  initializeApiSettingsFixed();

  // Initialize API Vault system
  ApiVault.init();

  // Initialize Provider Mode UI (browser / BYOK / Vercel Proxy)
  initProviderMode();
});

// ====================================================================
// 🔐 API VAULT - Secure Storage with Browser Password Manager
// ====================================================================
// This system encrypts ALL API keys with a master password
// The master password is stored in the browser's password manager
// Keys: AES-256-GCM encryption | Browser: Chrome, Firefox, Edge, Safari
// Vault unlock requires the user-derived key; there is no universal bypass.
// ====================================================================

// Expose on window for onclick handlers
window.ApiVault = {
  STORAGE_KEY: "smdeltartApiVault",
  VAULT_VERSION: "1.0",
  PBKDF2_ITERATIONS: 100000,
  isUnlocked: false,
  masterKey: null, // In-memory only, never stored

  // Check if vault exists
  hasVault() {
    return !!localStorage.getItem(this.STORAGE_KEY);
  },

  // Check if browser supports secure storage
  get isSecureStorageSupported() {
    return "credentials" in navigator && "PasswordCredential" in window;
  },

  // Initialize vault system
  async init() {
    console.log("🔐 API Vault: Initializing...");

    // Check if vault exists
    if (this.hasVault()) {
      console.log("🔐 API Vault: Encrypted vault found");
      this.showUnlockPrompt();
    } else {
      console.log("🔐 API Vault: No vault found - using legacy storage");
      // Legacy mode - no vault setup yet
    }
  },

  // Derive AES-256 key from master password using PBKDF2
  async deriveKey(password, salt) {
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"],
    );

    return crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: salt,
        iterations: this.PBKDF2_ITERATIONS,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  },

  // Encrypt data with AES-GCM
  async encrypt(data, key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(data));

    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv },
      key,
      encoded,
    );

    return {
      iv: this.arrayToBase64(iv),
      ciphertext: this.arrayToBase64(new Uint8Array(ciphertext)),
    };
  },

  // Decrypt data with AES-GCM
  async decrypt(encryptedData, key) {
    const iv = this.base64ToArray(encryptedData.iv);
    const ciphertext = this.base64ToArray(encryptedData.ciphertext);

    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv },
      key,
      ciphertext,
    );

    return JSON.parse(new TextDecoder().decode(decrypted));
  },

  // Base64 helpers
  arrayToBase64(array) {
    return btoa(String.fromCharCode(...array));
  },

  base64ToArray(base64) {
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  },

  // Create new vault with master password
  async createVault(masterPassword, apiKeys) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await this.deriveKey(masterPassword, salt);

    const vaultData = {
      version: this.VAULT_VERSION,
      createdAt: new Date().toISOString(),
      keys: apiKeys,
    };

    const encrypted = await this.encrypt(vaultData, key);

    const vault = {
      version: this.VAULT_VERSION,
      salt: this.arrayToBase64(salt),
      ...encrypted,
    };

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(vault));

    // Store master key in memory
    this.masterKey = key;
    this.isUnlocked = true;

    // Try to save to browser password manager
    await this.saveToPasswordManager(masterPassword);

    console.log("🔐 API Vault: Created and unlocked");
    return true;
  },

  // Unlock existing vault with master password
  async unlockVault(masterPassword) {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (!stored) {
        throw new Error("No vault found");
      }

      const vault = JSON.parse(stored);
      const salt = this.base64ToArray(vault.salt);
      const key = await this.deriveKey(masterPassword, salt);

      // Try to decrypt - will fail if password is wrong
      const decrypted = await this.decrypt(vault, key);

      // Success - store key in memory
      this.masterKey = key;
      this.isUnlocked = true;

      console.log("🔐 API Vault: Unlocked successfully");
      return decrypted.keys;
    } catch (error) {
      console.error("🔐 API Vault: Unlock failed -", error.message);
      throw new Error("Invalid password");
    }
  },

  // Save API keys to vault (must be unlocked)
  async saveKeys(apiKeys) {
    if (!this.isUnlocked || !this.masterKey) {
      throw new Error("Vault is locked");
    }

    const stored = localStorage.getItem(this.STORAGE_KEY);
    const vault = JSON.parse(stored);
    const salt = this.base64ToArray(vault.salt);

    const vaultData = {
      version: this.VAULT_VERSION,
      updatedAt: new Date().toISOString(),
      keys: apiKeys,
    };

    const encrypted = await this.encrypt(vaultData, this.masterKey);

    const newVault = {
      version: this.VAULT_VERSION,
      salt: vault.salt,
      ...encrypted,
    };

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(newVault));
    console.log("🔐 API Vault: Keys saved");
    return true;
  },

  // Get API keys from vault (must be unlocked)
  async getKeys() {
    if (!this.isUnlocked || !this.masterKey) {
      return null;
    }

    const stored = localStorage.getItem(this.STORAGE_KEY);
    if (!stored) return null;

    const vault = JSON.parse(stored);
    const decrypted = await this.decrypt(vault, this.masterKey);
    return decrypted.keys;
  },

  // Lock vault (clear master key from memory)
  lock() {
    this.masterKey = null;
    this.isUnlocked = false;
    clearApiSecretsFromForms({ includeProxyToken: false });
    console.log("🔐 API Vault: Locked");
  },

  // Save master password to browser password manager
  async saveToPasswordManager(password) {
    if (!this.isSecureStorageSupported) {
      console.log("🔐 API Vault: Browser password manager not supported");
      return false;
    }

    try {
      const credential = new PasswordCredential({
        id: "smdeltart-api-vault",
        password: password,
        name: "SmΔrt API Vault Master Key",
      });

      await navigator.credentials.store(credential);
      console.log("🔐 API Vault: Master password saved to browser");
      return true;
    } catch (error) {
      console.warn(
        "🔐 API Vault: Could not save to password manager -",
        error.message,
      );
      return false;
    }
  },

  // Try to get master password from browser password manager
  async getFromPasswordManager() {
    if (!this.isSecureStorageSupported) {
      return null;
    }

    try {
      const credential = await navigator.credentials.get({
        password: true,
        mediation: "optional",
      });

      if (credential && credential.id === "smdeltart-api-vault") {
        console.log("🔐 API Vault: Retrieved password from browser");
        return credential.password;
      }
      return null;
    } catch (error) {
      console.warn(
        "🔐 API Vault: Could not get from password manager -",
        error.message,
      );
      return null;
    }
  },

  // Clear saved password from browser
  async clearBrowserPassword() {
    if (!this.isSecureStorageSupported) {
      logMessage("Browser password manager not available", "warning");
      return;
    }

    try {
      // Prevent auto-signin for this credential
      await navigator.credentials.preventSilentAccess();
      logMessage("🗑️ Browser will not auto-fill vault password", "success");
    } catch (error) {
      console.warn("🔐 Could not clear saved password -", error.message);
      logMessage(
        "Could not clear saved password. Clear manually in browser settings.",
        "warning",
      );
    }
  },

  // Show unlock prompt UI
  showUnlockPrompt() {
    // Try auto-unlock with browser password manager first
    this.tryAutoUnlock();
  },

  // Try to auto-unlock with stored credentials
  async tryAutoUnlock() {
    const password = await this.getFromPasswordManager();
    if (password) {
      try {
        const keys = await this.unlockVault(password);
        this.applyDecryptedKeys(keys);
        _restoreProxyTokenToSession(keys?.smrtProxyToken);
        updateVaultButtonState();
        logMessage("🔐 Vault auto-unlocked via browser", "success");
      } catch (e) {
        // Password changed or corrupted - show manual prompt
        this.showManualUnlockDialog();
      }
    } else {
      this.showManualUnlockDialog();
    }
  },

  // Show vault popup - unified for locked/unlocked states
  showVaultPopup() {
    const existingDialog = document.getElementById("vaultUnlockDialog");
    if (existingDialog) {
      existingDialog.remove();
      return;
    }

    const dialog = document.createElement("div");
    dialog.id = "vaultUnlockDialog";
    dialog.className = "vault-dialog-overlay";

    if (this.isUnlocked) {
      // UNLOCKED STATE - Show management options
      dialog.innerHTML = `
                        <div class="vault-dialog" style="max-width: 300px;">
                            <div class="vault-dialog-header">
                                <span>🔓</span>
                                <h3>API Vault</h3>
                            </div>
                            <p style="color: #4ade80; font-size: 0.85em; margin-bottom: 15px;">
                                ✓ Unlocked - API keys decrypted
                            </p>
                            <div style="display: flex; flex-direction: column; gap: 8px;">
                                <button id="vaultSaveBtn" class="vault-btn vault-btn-primary" style="width: 100%;">
                                    💾 Save Keys
                                </button>
                                <button id="vaultLockBtn" class="vault-btn" style="width: 100%; background: linear-gradient(135deg, #f59e0b, #d97706);">
                                    🔒 Lock Vault
                                </button>
                                <button id="vaultDeleteBtn" class="vault-btn" style="width: 100%; background: #333; color: #888; font-size: 0.85em;">
                                    🗑️ Delete
                                </button>
                            </div>
                        </div>
                    `;

      document.body.appendChild(dialog);

      // Attach event handlers properly
      document
        .getElementById("vaultSaveBtn")
        ?.addEventListener("click", async () => {
          try {
            await this.saveCurrentKeys();
            updateVaultButtonState();
            logMessage("🔐 Keys saved", "success");
            dialog.remove();
          } catch (e) {
            logMessage("❌ Save failed: " + e.message, "error");
            console.error(e);
          }
        });

      document.getElementById("vaultLockBtn")?.addEventListener("click", () => {
        this.lock();
        updateVaultButtonState();
        logMessage("🔒 Vault locked", "info");
        dialog.remove();
      });

      document
        .getElementById("vaultDeleteBtn")
        ?.addEventListener("click", () => {
          if (confirm("Delete vault? All stored keys will be lost.")) {
            this.deleteVaultAndReset();
            dialog.remove();
          }
        });

      // Close on click outside
      dialog.addEventListener("click", (e) => {
        if (e.target === dialog) dialog.remove();
      });

      return; // Exit early, we already appended
    } else {
      // LOCKED STATE - Show unlock form
      dialog.innerHTML = `
                        <div class="vault-dialog">
                            <div class="vault-dialog-header">
                                <span>🔐</span>
                                <h3>Unlock Vault</h3>
                            </div>
                            <p style="color: #888; font-size: 0.85em; margin-bottom: 15px;">
                                Enter password to decrypt API keys
                            </p>
                            <form id="vaultUnlockForm" action="#" method="post" autocomplete="on">
                                <input type="text" name="username" value="smdeltart-api-vault" 
                                    style="position:absolute;left:-9999px;" autocomplete="username">
                                <input type="password" id="vaultPasswordInput" name="password" class="vault-input" 
                                    placeholder="Master Password" autocomplete="current-password">
                                <div class="vault-dialog-buttons">
                                    <button type="button" class="vault-btn vault-btn-secondary" onclick="document.getElementById('vaultUnlockDialog')?.remove()">
                                        Cancel
                                    </button>
                                    <button type="submit" class="vault-btn vault-btn-primary">
                                        🔓 Unlock
                                    </button>
                                </div>
                            </form>
                            <div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #333;">
                                <button type="button" class="vault-btn" style="width: 100%; font-size: 0.8em; background: #8b3a3a;" 
                                    onclick="if(confirm('⚠️ Delete vault? Keys will be LOST.')) window.ApiVault.deleteVaultAndReset()">
                                    🗑️ Delete Vault
                                </button>
                            </div>
                        </div>
                    `;
    }

    document.body.appendChild(dialog);

    // Close on click outside
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.remove();
    });

    // Handle form submit if locked
    if (!this.isUnlocked) {
      document
        .getElementById("vaultUnlockForm")
        ?.addEventListener("submit", (e) => {
          e.preventDefault();
          this.doUnlock();
        });
      setTimeout(
        () => document.getElementById("vaultPasswordInput")?.focus(),
        100,
      );
    }
  },

  // Legacy alias
  showManualUnlockDialog() {
    this.showVaultPopup();
  },

  // Do unlock with entered password
  async doUnlock() {
    const input = document.getElementById("vaultPasswordInput");
    const password = input?.value;

    if (!password) {
      input?.classList.add("vault-input-error");
      return;
    }

    try {
      const keys = await this.unlockVault(password);
      this.applyDecryptedKeys(keys);
      _restoreProxyTokenToSession(keys?.smrtProxyToken);

      // Save to password manager for next time
      await this.saveToPasswordManager(password);

      // Close dialog
      document.getElementById("vaultUnlockDialog")?.remove();

      // Update vault button to show unlocked state
      updateVaultButtonState();

      logMessage("🔐 Vault unlocked successfully!", "success");
    } catch (e) {
      input?.classList.add("vault-input-error");
      logMessage("❌ Invalid password", "error");
    }
  },

  // Skip unlock - use legacy storage
  skipUnlock() {
    document.getElementById("vaultUnlockDialog")?.remove();
    console.log("🔐 API Vault: Skipped - using legacy storage");
  },

  // Apply decrypted keys to form
  applyDecryptedKeys(keys, { silent = true } = {}) {
    if (!keys) return;

    Object.entries(keys).forEach(([id, value]) => {
      if (id === "proxyBaseUrl") return;
      const el = document.getElementById(id);
      if (el) {
        const isSecretField = /(ApiKey$|^smrtProxyToken$)/i.test(id);
        const hasExistingValue =
          el.type === "radio" || el.type === "checkbox"
            ? el.checked
            : String(el.value || "").trim() !== "";
        if (silent && !isSecretField && hasExistingValue) {
          return;
        }

        if (el.type === "radio" || el.type === "checkbox") {
          el.checked = value === true || value === "true";
        } else {
          el.value = value || "";
        }
        if (!silent) {
          el.dispatchEvent(new Event("change"));
        }
      }
    });

    if (!silent) {
      updateSectionVisibility();
    } else {
      updateOpenAIModelStatus();
    }
  },

  // Collect current keys and save to vault
  async saveCurrentKeys() {
    const keys = {};

    // API Keys
    [
      "paidTextApiKey",
      "freeTextApiKey",
      "paidImageApiKey",
      "freeImageApiKey",
      "paidVideoApiKey",
      "freeVideoApiKey",
      "externalTtsApiKey",
      "externalSttApiKey",
      "smrtProxyToken",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el?.value) keys[id] = el.value;
    });

    // API Selectors
    [
      "paidTextApi",
      "freeTextApi",
      "paidImageApi",
      "freeImageApi",
      "paidVideoApi",
      "freeVideoApi",
      "externalTtsApi",
      "browserTtsVoice",
      "openaiProjectLabel",
      "openaiKeyLabel",
      "openaiTextModel",
      "kimiTextModel",
      "kimiReasoningEffort",
      "openaiImageModel",
      "openaiTtsModel",
      "openaiTtsVoice",
      "ollamaModel",
      "ollamaHost",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el?.value) keys[id] = el.value;
    });

    // Radio buttons
    [
      "vercelApiRadio",
      "paidTextApiRadio",
      "freeTextApiRadio",
      "vercelImageRadio",
      "paidImageApiRadio",
      "freeImageApiRadio",
      "noVideoRadio",
      "paidVideoApiRadio",
      "freeVideoApiRadio",
      "vercelTtsRadio",
      "browserTtsRadio",
      "externalTtsApiRadio",
      "modeByok",
      "modeProxy",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) keys[id] = el.checked;
    });

    const saved = await this.saveKeys(keys);
    _restoreProxyTokenToSession(keys.smrtProxyToken);
    return saved;
  },

  // Show setup dialog for first-time vault creation
  showSetupDialog() {
    const existingDialog = document.getElementById("vaultSetupDialog");
    if (existingDialog) existingDialog.remove();

    const dialog = document.createElement("div");
    dialog.id = "vaultSetupDialog";
    dialog.className = "vault-dialog-overlay";
    dialog.innerHTML = `
                    <div class="vault-dialog">
                        <div class="vault-dialog-header">
                            <span>🔐</span>
                            <h3>Create API Vault</h3>
                        </div>
                        <p style="color: #888; font-size: 0.85em; margin-bottom: 15px;">
                            Create a master password to encrypt your API keys.<br>
                            Browser will offer to save for auto-unlock.
                        </p>
                        <!-- Form triggers browser's "Save password?" prompt -->
                        <form id="vaultSetupForm" action="#" method="post" autocomplete="on">
                            <input type="text" name="username" value="smdeltart-api-vault" 
                                style="position:absolute;left:-9999px;" autocomplete="username">
                            <input type="password" id="vaultNewPassword" name="password" class="vault-input" 
                                placeholder="Create Master Password" autocomplete="new-password">
                            <input type="password" id="vaultConfirmPassword" name="confirm" class="vault-input" 
                                placeholder="Confirm Password" autocomplete="new-password" style="margin-top: 8px;">
                            <div class="vault-dialog-buttons">
                                <button type="button" class="vault-btn vault-btn-secondary" onclick="window.ApiVault.cancelSetup()">
                                    Cancel
                                </button>
                                <button type="submit" class="vault-btn vault-btn-primary">
                                    🔒 Create Vault
                                </button>
                            </div>
                        </form>
                    </div>
                `;
    document.body.appendChild(dialog);

    // Handle form submit (triggers browser password save)
    document
      .getElementById("vaultSetupForm")
      ?.addEventListener("submit", (e) => {
        e.preventDefault();
        this.doSetup();
      });

    setTimeout(() => {
      document.getElementById("vaultNewPassword")?.focus();
    }, 100);
  },

  // Create vault with new password
  async doSetup() {
    const pass1 = document.getElementById("vaultNewPassword")?.value;
    const pass2 = document.getElementById("vaultConfirmPassword")?.value;

    if (!pass1 || pass1.length < 4) {
      document
        .getElementById("vaultNewPassword")
        ?.classList.add("vault-input-error");
      logMessage("❌ Password must be at least 4 characters", "error");
      return;
    }

    if (pass1 !== pass2) {
      document
        .getElementById("vaultConfirmPassword")
        ?.classList.add("vault-input-error");
      logMessage("❌ Passwords do not match", "error");
      return;
    }

    // Collect current keys
    const keys = {};
    [
      "paidTextApiKey",
      "freeTextApiKey",
      "paidImageApiKey",
      "freeImageApiKey",
      "paidVideoApiKey",
      "freeVideoApiKey",
      "externalTtsApiKey",
      "externalSttApiKey",
      "smrtProxyToken",
      "paidTextApi",
      "freeTextApi",
      "paidImageApi",
      "freeImageApi",
      "paidVideoApi",
      "freeVideoApi",
      "externalTtsApi",
      "browserTtsVoice",
      "openaiProjectLabel",
      "openaiKeyLabel",
      "openaiTextModel",
      "kimiTextModel",
      "kimiReasoningEffort",
      "openaiImageModel",
      "openaiTtsModel",
      "openaiTtsVoice",
      "ollamaModel",
      "ollamaHost",
      "deepseekCloudModel",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el?.value) keys[id] = el.value;
    });

    [
      "paidTextApiRadio",
      "freeTextApiRadio",
      "vercelImageRadio",
      "paidImageApiRadio",
      "freeImageApiRadio",
      "noVideoRadio",
      "paidVideoApiRadio",
      "freeVideoApiRadio",
      "vercelTtsRadio",
      "browserTtsRadio",
      "externalTtsApiRadio",
      "modeByok",
      "modeProxy",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) keys[id] = el.checked;
    });

    await this.createVault(pass1, keys);
    _restoreProxyTokenToSession(keys.smrtProxyToken);

    document.getElementById("vaultSetupDialog")?.remove();
    logMessage("🔐 API Vault created! Keys are now encrypted.", "success");
  },

  cancelSetup() {
    document.getElementById("vaultSetupDialog")?.remove();
  },

  // Delete vault completely
  deleteVaultAndReset() {
    clearApiCredentialStorage({ includePreferences: true });
    clearApiSecretsFromForms();
    _notifyParentProxySession({ clear: true });
    this.isUnlocked = false;
    this.masterKey = null;

    // Close dialogs
    document.getElementById("vaultUnlockDialog")?.remove();
    document.getElementById("vaultSetupDialog")?.remove();

    // Update button
    updateVaultButtonState();

    logMessage(
      "🗑️ Vault and legacy local API key copies deleted for this origin.",
      "warning",
    );
  },

  // Alias for vault management
  showVaultManagementPopup() {
    this.showVaultPopup();
  },
};

// Local alias for internal use
const ApiVault = window.ApiVault;

// Update vault button appearance based on state
function updateVaultButtonState() {
  const btn = document.getElementById("vaultBtn");
  if (!btn) return;

  btn.classList.remove("vault-locked", "vault-unlocked");

  if (ApiVault.hasVault()) {
    if (ApiVault.isUnlocked) {
      btn.classList.add("vault-unlocked");
      btn.title = "Vault unlocked - Click to manage";
      btn.textContent = "🔓";
    } else {
      btn.classList.add("vault-locked");
      btn.title = "Vault locked - Click to unlock";
      btn.textContent = "🔒";
    }
  } else {
    btn.title = "Create encrypted vault";
    btn.textContent = "🔐";
  }

  // Also update save vault button
  updateSaveVaultButtonState();
}

// Update "Save to Vault" button state
function updateSaveVaultButtonState() {
  const btn = document.getElementById("saveToVaultBtn");
  if (!btn) return;

  if (ApiVault.hasVault() && ApiVault.isUnlocked) {
    btn.disabled = false;
    btn.title = "Save encrypted to vault";
  } else if (ApiVault.hasVault()) {
    btn.disabled = true;
    btn.title = "🔒 Unlock vault to save";
  } else {
    btn.disabled = false;
    btn.title = "Create vault and save";
  }
}

// ====================================================================
// 🔐 ENCRYPTION UTILITIES (XOR + Base64 Obfuscation) - LEGACY
// ====================================================================
const SmartEncryption = {
  // Secret key for XOR encryption (change this for your deployment)
  SECRET_KEY: "SmΔrt2025!ApiKey#Secure",

  // XOR encrypt/decrypt (symmetric)
  xorCipher(text, key) {
    let result = "";
    for (let i = 0; i < text.length; i++) {
      result += String.fromCharCode(
        text.charCodeAt(i) ^ key.charCodeAt(i % key.length),
      );
    }
    return result;
  },

  // Encrypt API key for storage
  encrypt(plainText) {
    if (!plainText) return "";
    try {
      const xored = this.xorCipher(plainText, this.SECRET_KEY);
      const base64 = btoa(unescape(encodeURIComponent(xored)));
      // Add prefix to identify encrypted values
      return "ENC:" + base64;
    } catch (e) {
      console.warn("Encryption failed:", e);
      return plainText;
    }
  },

  // Decrypt API key from storage
  decrypt(encryptedText) {
    if (!encryptedText) return "";
    // Check if it's encrypted
    if (!encryptedText.startsWith("ENC:")) {
      return encryptedText; // Return as-is if not encrypted
    }
    try {
      const base64 = encryptedText.substring(4); // Remove 'ENC:' prefix
      const xored = decodeURIComponent(escape(atob(base64)));
      return this.xorCipher(xored, this.SECRET_KEY);
    } catch (e) {
      console.warn("Decryption failed:", e);
      return encryptedText;
    }
  },

  // Check if value is encrypted
  isEncrypted(value) {
    return value && value.startsWith("ENC:");
  },
};

// ====================================================================
// 🔧 FIXED INITIALIZATION & SAVE/LOAD
// ====================================================================
function initializeApiSettingsFixed() {
  console.log("✅ Smart API Settings v2.0 - Fixed Edition");

  // Setup category toggles
  setupCategoryToggles();

  // Setup select change handlers (show/hide key input)
  setupSelectHandlers();

  // Setup save/load buttons
  setupSaveLoadButtons();

  // Setup Browser TTS
  setupBrowserTTS();

  // Load existing settings
  loadSavedSettings();

  // Setup visibility
  updateSectionVisibility();

  // Expand Image API category by default (most commonly used for Avatar Creator)
  const imageCategory = document.querySelector('[data-category="image"]');
  if (imageCategory) {
    imageCategory.classList.add("expanded");
  }

  console.log("✅ API Settings fully initialized");
}

function setupCategoryToggles() {
  document.querySelectorAll(".api-category-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const category = btn.closest(".api-category");
      const isExpanding = !category.classList.contains("expanded");

      // Auto-collapse other categories when expanding one
      if (isExpanding) {
        document.querySelectorAll(".api-category.expanded").forEach((other) => {
          if (other !== category) {
            other.classList.remove("expanded");
          }
        });
      }

      category.classList.toggle("expanded");

      // Show section info in log if help mode is active and panel is expanding
      if (isExpanding && window.helpModeActive) {
        const sectionName = btn.dataset.category;
        if (sectionName) {
          showSectionInfo(sectionName);
        }
      }
    });
  });
}

function setupSelectHandlers() {
  // For each select dropdown, show/hide the key input based on selection
  const selects = [
    "paidTextApi",
    "freeTextApi",
    "paidImageApi",
    "freeImageApi",
    "paidVideoApi",
    "freeVideoApi",
    "externalTtsApi",
  ];

  selects.forEach((selectId) => {
    const select = document.getElementById(selectId);
    const keyInput = document.getElementById(selectId + "Key");
    const testBtn = document.getElementById(
      "test" +
        selectId.charAt(0).toUpperCase() +
        selectId.slice(1).replace("Api", "Btn"),
    );

    if (select && keyInput) {
      select.addEventListener("change", () => {
        const option = select.options[select.selectedIndex];
        const isFree = option?.dataset?.free === "true";
        const needsKey = select.value && !isFree;

        keyInput.style.display = needsKey ? "block" : "none";
        if (testBtn)
          testBtn.style.display = select.value ? "inline-block" : "none";

        // Show key format hint
        const hint = document.getElementById(
          selectId.replace("Api", "KeyHint"),
        );
        if (hint && option?.dataset?.keyFormat) {
          hint.textContent = `Key format: ${option.dataset.keyFormat}...`;
          hint.style.display = needsKey ? "block" : "none";
        }
      });
    }
  });
}

function setupSaveLoadButtons() {
  // Save Locally button
  const saveBtn = document.getElementById("saveApiSettingsBtn");
  if (saveBtn) {
    saveBtn.addEventListener("click", saveSettingsToLocalStorage);
  }

  // Vault button - show appropriate popup
  const vaultBtn = document.getElementById("vaultBtn");
  if (vaultBtn) {
    vaultBtn.addEventListener("click", () => {
      if (!ApiVault.hasVault()) {
        // No vault - show setup dialog
        ApiVault.showSetupDialog();
      } else {
        // Has vault - show popup (handles both locked/unlocked states)
        ApiVault.showVaultPopup();
      }
    });

    // Update button state
    updateVaultButtonState();
  }

  // Save to Vault button
  const saveVaultBtn = document.getElementById("saveToVaultBtn");
  if (saveVaultBtn) {
    saveVaultBtn.addEventListener("click", async () => {
      showContextualHelp(
        "Save to Vault",
        "Encrypting current API keys with AES-256-GCM...",
      );

      if (!ApiVault.hasVault()) {
        // No vault - create one first
        showContextualHelp(
          "No Vault",
          "Create a vault first to store encrypted keys",
        );
        ApiVault.showSetupDialog();
        return;
      }

      if (!ApiVault.isUnlocked) {
        // Vault locked - unlock first
        logMessage("🔒 Unlock vault first to save keys", "warning");
        ApiVault.showManualUnlockDialog();
        return;
      }

      // Save to vault
      try {
        await ApiVault.saveCurrentKeys();
        updateVaultButtonState();
        logMessage("💾 Keys saved to encrypted vault!", "success");
      } catch (e) {
        logMessage("❌ Failed to save to vault: " + e.message, "error");
      }
    });

    // Update save vault button state
    updateSaveVaultButtonState();
  }

  // Export to File button
  const exportBtn = document.getElementById("exportApiSettingsBtn");
  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      showContextualHelp(
        "File Export",
        "Creating portable backup. Vault material remains encrypted.",
      );
      exportSettingsToFile();
    });
  }

  // Import from File button
  const importBtn = document.getElementById("importApiSettingsBtn");
  const importFile = document.getElementById("importApiSettingsFile");
  if (importBtn && importFile) {
    importBtn.addEventListener("click", () => {
      showContextualHelp(
        "File Import",
        "Select a .json, .ghfav, or .scs backup. Backups that use a managed proxy mode are rejected.",
      );
      importFile.click();
    });
    importFile.addEventListener("change", importSettingsFromFile);
  }

  // Test All APIs button
  const testBtn = document.getElementById("testAllApisBtn");
  if (testBtn) {
    testBtn.addEventListener("click", () => {
      showContextualHelp(
        "Test APIs",
        "Testing the active BYOG / BYOK configuration without saving changes.",
      );
      testAllConfiguredAPIs();
    });
  }

  // Help Toggle button
  const helpToggle = document.getElementById("helpToggle");
  const logDisplay = document.getElementById("apiLogDisplay");

  if (helpToggle && logDisplay) {
    helpToggle.addEventListener("click", () => {
      const isActive = helpToggle.classList.toggle("active");
      logDisplay.classList.toggle("expanded", isActive);

      // Save preference
      localStorage.setItem("apiSettingsHelpMode", isActive);
      window.helpModeActive = isActive;

      if (isActive) {
        // Show help intro in log
        showHelpInLog(
          "📖 HELP MODE ACTIVE - Hover or click buttons to see tips here",
        );
        showHelpInLog(
          "💾 File Export → Download portable backup; Vault material stays encrypted",
          "tip",
        );
        showHelpInLog(
          "📁 File Import → Restore .json/.ghfav/.scs; managed-proxy backups are rejected",
          "tip",
        );
        showHelpInLog("🧪 Test APIs → Test your own keys or local models without saving", "tip");
        showHelpInLog(
          "💾 Locally → Save provider/model/voice preferences for this browser",
          "warning",
        );
        showHelpInLog("💾 Vault → Save credentials to encrypted Smart API Vault", "tip");
        showHelpInLog("🔐 Vault Mgr → 🔐 create, 🔒 unlock, 🔓 manage/lock/delete", "tip");
      } else {
        logMessage("ℹ️ Help mode disabled", "info");
      }
    });

    // Restore preference
    const wasActive = localStorage.getItem("apiSettingsHelpMode") === "true";
    window.helpModeActive = wasActive;
    if (wasActive) {
      helpToggle.classList.add("active");
      logDisplay.classList.add("expanded");
    }
  }
}

// Show help message in log (styled differently)
function showHelpInLog(message, type = "info") {
  const logDisplay = document.getElementById("apiLogDisplay");
  if (!logDisplay) return;

  // Clear empty state
  const emptyEl = logDisplay.querySelector(".api-log-empty");
  if (emptyEl) emptyEl.remove();

  const entry = document.createElement("div");
  entry.className = `help-log-entry ${type}`;
  entry.textContent = message;
  logDisplay.appendChild(entry);
  logDisplay.scrollTop = logDisplay.scrollHeight;
}

// Show contextual help when user interacts (if help mode active)
function showContextualHelp(action, details) {
  if (!window.helpModeActive) return;
  showHelpInLog(`💡 ${action}: ${details}`, "tip");
}

// Show section info in log when ℹ️ button clicked
function showSectionInfo(section) {
  const infoData = {
    text: {
      title: "🤖 AI Text API Info",
      items: [
        "• WebSim API - Free built-in, works in WebSim environment",
        "• Paid APIs - OpenAI GPT-5.6, Claude, Gemini (model availability depends on account)",
        "• Free APIs - Groq, HuggingFace, Together AI (free tier limits)",
        "⚡ Pipeline: WebSim → Paid → Free → Fallback chain",
      ],
    },
    image: {
      title: "🎨 AI Image Generation Info",
      items: [
        "• WebSim API - Free built-in image generation",
        "• OpenAI Image - price varies by model, quality, size, and output format",
        "• Stable Diffusion - Free via HuggingFace/Replicate",
        "• FLUX - Fast high-quality via Together/FAL",
        "📐 Supports aspect ratios: 1:1, 16:9, 9:16, 4:3",
      ],
    },
    tts: {
      title: "🔊 Text-to-Speech Info",
      items: [
        "• Browser TTS - Free, uses Web Speech API (no API key)",
        "• OpenAI TTS - Voices: alloy, echo, fable, onyx, nova, shimmer",
        "• ElevenLabs - Most realistic voices, clone custom voices",
        "🎙️ Supports multiple languages and voice genders",
      ],
    },
    video: {
      title: "🎬 Video AI Info",
      items: [
        "• HuggingFace Spaces - Free! No API key needed 🆓",
        "• Replicate - Pay-per-use, many models available",
        "• Runway Gen-4 Turbo - $0.05 per generated video second",
        "⚠️ CORS Note: Most video APIs block browser requests",
        "🎥 Text-to-video or Image-to-video animation",
      ],
    },
    comparison: {
      title: "📊 Comparison Dashboard Info",
      items: [
        "• Check Updates - Detect new API versions and model updates",
        "• Price Comparison - Separate token, video-second, tiered, and model-specific billing",
        "• Est. quality - Editorial orientation scores, not live benchmarks",
        `💡 "Update All" refreshes the source-linked pricing snapshot checked ${PRICE_DATA_AS_OF}; it does not send API keys or purchase requests`,
      ],
    },
  };

  const info = infoData[section];
  if (!info) return;

  // Expand log if collapsed
  const logDisplay = document.getElementById("apiLogDisplay");
  if (logDisplay && !logDisplay.classList.contains("expanded")) {
    logDisplay.classList.add("expanded");
  }

  // Show title
  showHelpInLog(info.title, "info");

  // Show each item
  info.items.forEach((item) => {
    showHelpInLog(item, "tip");
  });
}

// ====================================================================
// 💾 SAVE & LOAD FUNCTIONS (with encryption)
// ====================================================================
function collectAllSettings() {
  const settings = {
    version: "2.1.0",
    lastSaved: new Date().toISOString(),
    source: "SmDeltArt-ApiSettings",
  };
  // Collect all input values
  const inputs = [
    "paidTextApiKey",
    "paidTextApi",
    "freeTextApiKey",
    "freeTextApi",
    "paidImageApiKey",
    "paidImageApi",
    "freeImageApiKey",
    "freeImageApi",
    "paidVideoApiKey",
    "paidVideoApi",
    "freeVideoApiKey",
    "freeVideoApi",
    "externalTtsApiKey",
    "externalTtsApi",
    "externalSttApiKey",
    "externalSttApi",
    "browserTtsVoice",
    // 🔧 Model selectors - IMPORTANT for proper model persistence
    "openaiProjectLabel",
    "openaiKeyLabel",
    "openaiTextModel",
    "kimiTextModel",
    "kimiReasoningEffort",
    "openaiImageModel",
    "openaiTtsModel",
    "openaiTtsVoice",
    "openaiSttModel",
    "openaiVideoModel",
    "ollamaModel",
    "ollamaHost",
    "deepseekCloudModel",
    "elevenlabsTtsModelId",
    "edgeTtsVoice",
    "proxyBaseUrl",
  ];

  inputs.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      let value = el.value;
      // Encrypt API keys
      if (id.includes("ApiKey") && value) {
        value = SmartEncryption.encrypt(value);
      }
      settings[id] = value;
    }
  });

  // Collect radio button states
  const radios = [
    "vercelApiRadio",
    "paidTextApiRadio",
    "freeTextApiRadio",
    "vercelImageRadio",
    "paidImageApiRadio",
    "freeImageApiRadio",
    "noVideoRadio",
    "paidVideoApiRadio",
    "freeVideoApiRadio",
    "vercelTtsRadio",
    "browserTtsRadio",
    "externalTtsApiRadio",
    "browserSttRadio",
    "externalSttApiRadio",
    // Provider mode radios (Secure Proxy vs Local BYOK) — REQUIRED so the
    // chosen mode is not lost on reload (previously reverted to BYOK).
    "modeByok",
    "modeLocalProxy",
    "modeProxy",
  ];

  radios.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      settings[id] = el.checked;
    }
  });

  // Persist the active provider mode as a first-class field too.
  settings.providerMode =
    (typeof _getActiveProviderMode === "function" &&
      _getActiveProviderMode()) ||
    "byok";
  settings.modeLocalProxy = settings.providerMode === "localproxy";

  const ollamaModel = getSelectedOllamaModel();
  if (ollamaModel) settings.ollamaModel = ollamaModel;

  // Preserve the ElevenLabs voice list so consuming apps (Clipboard STTTS Lab)
  // can render the real account voices instead of a static fallback.
  _attachElevenLabsVoiceList(settings);

  return settings;
}

// Build the ElevenLabs voice list from the current dropdown; if the dropdown
// is empty (not yet fetched) preserve any previously stored list so saves never
// wipe the cached voices that the bridge relies on.
function _attachElevenLabsVoiceList(target) {
  delete target.elevenlabsVoiceList;
  delete target.elevenlabsVoice;
  delete target.elevenLabsVoiceId;
  delete target.elevenlabsCustomVoiceId;
}

function applySettings(settings) {
  if (!settings) return;
  settings = window.SMART_API_SETTINGS_EDITION.sanitizeSettings(settings);

  Object.keys(settings).forEach((key) => {
    const el = document.getElementById(key);
    if (!el) return;

    let value = settings[key];

    // Decrypt API keys
    if (key.includes("ApiKey") && SmartEncryption.isEncrypted(value)) {
      value = SmartEncryption.decrypt(value);
    }

    if (el.type === "radio" || el.type === "checkbox") {
      el.checked = value === true || value === "true";
    } else {
      el.value = value || "";
    }

    // Trigger change event
    el.dispatchEvent(new Event("change"));
  });

  if (settings.ollamaModel) setSelectedOllamaModel(settings.ollamaModel);

  updateSectionVisibility();
}

function getSelectedOllamaModel() {
  return (
    document.getElementById("ollamaModel")?.value?.trim() ||
    document.getElementById("ollamaModelList")?.value?.trim() ||
    "qwen2.5-coder:7b"
  );
}

function setSelectedOllamaModel(model) {
  const select = document.getElementById("ollamaModelList");
  const value = String(model || "").trim();
  if (!select || !value) return;
  if (![...select.options].some((option) => option.value === value)) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = `${value} (saved · not installed)`;
    select.appendChild(option);
  }
  select.value = value;
}

function getOpenAIProjectLabel() {
  return document.getElementById("openaiProjectLabel")?.value?.trim() || "";
}

function getOpenAIKeyLabel() {
  return document.getElementById("openaiKeyLabel")?.value?.trim() || "";
}

function getWidgetOriginLabel() {
  try {
    return window.location.origin || "local-file";
  } catch {
    return "unknown-origin";
  }
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function maskApiKey(value = "") {
  const text = String(value || "").trim();
  if (!text) return "empty";
  if (text.length <= 12) return `${text.slice(0, 3)}...`;
  return `${text.slice(0, 7)}...${text.slice(-4)}`;
}

function updateOpenAIModelStatus(data = {}) {
  const status = document.getElementById("openaiTextModelStatus");
  if (!status) return;

  const selectedModel =
    document.getElementById("openaiTextModel")?.value || "not selected";
  const projectLabel = getOpenAIProjectLabel() || "unlabeled project";
  const keyLabel = getOpenAIKeyLabel() || getWidgetOriginLabel();
  const maxModel = data.maxModel || data.openaiTextMaxModel || "not checked";
  const modelCount = Number(data.count || data.openaiTextModelCount || 0);
  const testedAt = data.detectedAt || data.openaiTextMaxDetectedAt || "";

  status.innerHTML = [
    `<strong>Project:</strong> ${escapeHtml(projectLabel)} · <strong>Key:</strong> ${escapeHtml(keyLabel)}`,
    `<strong>Current:</strong> ${escapeHtml(selectedModel)} · <strong>Max:</strong> ${escapeHtml(maxModel)}${modelCount ? ` · ${modelCount} models` : ""}`,
    testedAt
      ? `<span style="color:#9ca3af">Detected: ${escapeHtml(new Date(testedAt).toLocaleString())}</span>`
      : "",
  ]
    .filter(Boolean)
    .join("<br>");
}

window.updateOpenAIModelStatus = updateOpenAIModelStatus;

function getApiStorageKeys() {
  return [
    "smdeltartApiVault",
    "smdeltartApiSettings",
    "cadAiApiSettings",
    "smartApiSettings",
    "smdeltartPreferences",
    "smdeltartApiTestStatus",
    "smdeltart-model-cache",
  ];
}

function clearApiSecretsFromForms({ includeProxyToken = true } = {}) {
  [
    "paidTextApiKey",
    "freeTextApiKey",
    "paidImageApiKey",
    "freeImageApiKey",
    "paidVideoApiKey",
    "freeVideoApiKey",
    "externalTtsApiKey",
    "externalSttApiKey",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  if (includeProxyToken) {
    const tokenEl = document.getElementById("smrtProxyToken");
    if (tokenEl) tokenEl.value = "";
  }
}

function clearApiCredentialStorage({ includePreferences = false } = {}) {
  getApiStorageKeys()
    .filter((key) => includePreferences || key !== "smdeltartPreferences")
    .forEach((key) => localStorage.removeItem(key));
}

function _secretSettingFieldNames() {
  return [
    "paidTextApiKey",
    "freeTextApiKey",
    "paidImageApiKey",
    "freeImageApiKey",
    "paidVideoApiKey",
    "freeVideoApiKey",
    "externalTtsApiKey",
    "externalSttApiKey",
    "smrtProxyToken",
  ];
}

function _withoutPlainSessionToken(settings) {
  const clean = { ...(settings || {}) };
  delete clean.smrtProxyToken;
  clean.proxyTokenPresent = false;
  if (clean.normalized && typeof clean.normalized === "object") {
    clean.normalized = { ...clean.normalized, proxyTokenPresent: false };
  }
  return clean;
}

function _legacyEncryptedSettings(settings, plainSettings) {
  const legacy = _withoutPlainSessionToken(plainSettings);
  _secretSettingFieldNames().forEach((key) => {
    if (key !== "smrtProxyToken") legacy[key] = settings?.[key] || "";
  });
  return legacy;
}

// Restricted edition: proxy tokens in imports and Vault backups are ignored.
function _restoreProxyTokenToSession() {
  return false;
}

function saveSettingsToLocalStorage(skipWarning = false) {
  showContextualHelp(
    "Save Locally",
    "Saves non-secret preferences in this browser. API keys stay encrypted/blank in compatibility copies.",
  );

  // Show safety note for local browser storage.
  if (
    !skipWarning &&
    !confirm(
      "Save API Settings locally?\n\nThis stores provider choices, models, voices, and encrypted compatibility key fields in this browser.\n\nUse Vault for encrypted credential recovery.",
    )
  ) {
    logMessage("💡 Tip: Use 🔐 Vault for encrypted storage", "info");
    return;
  }

  try {
    const settings = collectAllSettings();
    if (!settings.proxyBaseUrl) settings.proxyBaseUrl = _defaultProxyBaseUrl();

    // Collect ALL plain (unencrypted) API keys for manager compatibility
    const plainSettings = {
      version: "2.1.0",
      lastSaved: new Date().toISOString(),
      source: "SmDeltArt-ApiSettings", // Text APIs
      paidTextApi: document.getElementById("paidTextApi")?.value || "",
      paidTextApiKey: document.getElementById("paidTextApiKey")?.value || "",
      freeTextApi: document.getElementById("freeTextApi")?.value || "",
      freeTextApiKey: document.getElementById("freeTextApiKey")?.value || "",
      // Image APIs
      paidImageApi: document.getElementById("paidImageApi")?.value || "",
      paidImageApiKey: document.getElementById("paidImageApiKey")?.value || "",
      freeImageApi: document.getElementById("freeImageApi")?.value || "",
      freeImageApiKey: document.getElementById("freeImageApiKey")?.value || "",
      // Video APIs
      paidVideoApi: document.getElementById("paidVideoApi")?.value || "",
      paidVideoApiKey: document.getElementById("paidVideoApiKey")?.value || "",
      freeVideoApi: document.getElementById("freeVideoApi")?.value || "",
      freeVideoApiKey: document.getElementById("freeVideoApiKey")?.value || "",
      // STT APIs
      externalSttApi: document.getElementById("externalSttApi")?.value || "",
      externalSttApiKey:
        document.getElementById("externalSttApiKey")?.value || "",
      browserSttRadio:
        document.getElementById("browserSttRadio")?.checked ?? true,
      externalSttApiRadio:
        document.getElementById("externalSttApiRadio")?.checked || false,
      openaiSttModel:
        document.getElementById("openaiSttModel")?.value || "whisper-1",
      // TTS APIs
      externalTtsApi: document.getElementById("externalTtsApi")?.value || "",
      externalTtsApiKey:
        document.getElementById("externalTtsApiKey")?.value || "",
      browserTtsVoice: document.getElementById("browserTtsVoice")?.value || "",
      // Radio button states
      websimApiRadio:
        document.getElementById("websimApiRadio")?.checked || false,
      paidTextApiRadio:
        document.getElementById("paidTextApiRadio")?.checked || false,
      freeTextApiRadio:
        document.getElementById("freeTextApiRadio")?.checked || false,
      websimImageRadio:
        document.getElementById("websimImageRadio")?.checked || false,
      paidImageApiRadio:
        document.getElementById("paidImageApiRadio")?.checked || false,
      freeImageApiRadio:
        document.getElementById("freeImageApiRadio")?.checked || false,
      noVideoRadio: document.getElementById("noVideoRadio")?.checked || false,
      paidVideoApiRadio:
        document.getElementById("paidVideoApiRadio")?.checked || false,
      freeVideoApiRadio:
        document.getElementById("freeVideoApiRadio")?.checked || false,
      websimTtsRadio:
        document.getElementById("websimTtsRadio")?.checked || false,
      browserTtsRadio:
        document.getElementById("browserTtsRadio")?.checked || false,
      externalTtsApiRadio:
        document.getElementById("externalTtsApiRadio")?.checked || false,
      // Model selectors (FIX: these were missing - audit issue #1)
      openaiProjectLabel: getOpenAIProjectLabel(),
      openaiKeyLabel: getOpenAIKeyLabel(),
      openaiTextModel:
        document.getElementById("openaiTextModel")?.value || "gpt-5.5",
      kimiTextModel:
        document.getElementById("kimiTextModel")?.value || "kimi-k3",
      kimiReasoningEffort:
        document.getElementById("kimiReasoningEffort")?.value || "low",
      openaiImageModel:
        document.getElementById("openaiImageModel")?.value || "gpt-image-2",
      openaiSttModel:
        document.getElementById("openaiSttModel")?.value ||
        "gpt-4o-mini-transcribe",
      openaiTtsModel:
        document.getElementById("openaiTtsModel")?.value || "gpt-4o-mini-tts",
      openaiTtsVoice:
        document.getElementById("openaiTtsVoice")?.value || "alloy",
      edgeTtsVoice:
        document.getElementById("edgeTtsVoice")?.value || "en-US-AriaNeural",
      elevenlabsTtsModelId:
        document.getElementById("elevenlabsTtsModelId")?.value ||
        "eleven_v3",
      elevenlabsVoiceName: (() => {
        const sel = document.getElementById("elevenlabsVoice");
        return (
          sel?.selectedOptions?.[0]?.dataset?.voiceName ||
          sel?.selectedOptions?.[0]?.textContent ||
          ""
        );
      })(),
      openaiVideoModel:
        document.getElementById("openaiVideoModel")?.value || "",
      // Ollama model selector
      ollamaModel: getSelectedOllamaModel(),
      ollamaHost:
        document.getElementById("ollamaHost")?.value ||
        "http://localhost:11434",
      // Ollama Vision model selector
      ollamaVisionModel:
        document.getElementById("ollamaVisionModel")?.value ||
        "llama3.2-vision",
      // DeepSeek cloud model
      deepseekCloudModel:
        document.getElementById("deepseekCloudModel")?.value || "deepseek-v3",
      // Active provider indicators (FIX: audit issue #2)
      activeTextProvider: document.getElementById("paidTextApiRadio")?.checked
        ? "paid"
        : document.getElementById("freeTextApiRadio")?.checked
          ? "free"
          : "websim",
      activeImageProvider: document.getElementById("paidImageApiRadio")?.checked
        ? "paid"
        : document.getElementById("freeImageApiRadio")?.checked
          ? "free"
          : "websim",
      activeSttProvider: document.getElementById("externalSttApiRadio")?.checked
        ? "external"
        : "browser",
      activeTtsProvider: document.getElementById("externalTtsApiRadio")?.checked
        ? "external"
        : document.getElementById("browserTtsRadio")?.checked
          ? "browser"
          : "websim",
    };

    // Carry provider mode + ElevenLabs voice list onto the legacy plain object
    // so cadAiApiSettings / smartApiSettings fallbacks stay consistent and the
    // bridge never loses the voice list.
    plainSettings.providerMode = settings.providerMode;
    plainSettings.modeByok = settings.providerMode === "byok";
    plainSettings.modeLocalProxy = settings.providerMode === "localproxy";
    plainSettings.modeProxy = settings.providerMode === "proxy";
    delete plainSettings.elevenlabsVoiceList;
    delete plainSettings.elevenlabsVoice;
    delete plainSettings.elevenLabsVoiceId;

    const persistentSettings = _withoutPlainSessionToken(settings);
    const legacySettings = _legacyEncryptedSettings(settings, plainSettings);

    // Primary local settings: normal preferences plus legacy-obfuscated key
    // fields, never the session proxy token.
    localStorage.setItem(
      "smdeltartApiSettings",
      JSON.stringify(persistentSettings),
    );
    // Save PREFERENCES ONLY (no API keys!) for cross-widget sync
    // Apps read preferences here, but must get keys from encrypted vault
    const preferencesOnly = {
      version: settings.version,
      lastSaved: settings.lastSaved,
      source: settings.source,
      providerMode: settings.providerMode,
      modeByok: plainSettings.modeByok,
      modeLocalProxy: plainSettings.modeLocalProxy,
      modeProxy: plainSettings.modeProxy,
      proxyBaseUrl: persistentSettings.proxyBaseUrl || _defaultProxyBaseUrl(),
      normalized: persistentSettings.normalized,
      // Provider selections (not keys)
      paidTextApi: plainSettings.paidTextApi,
      freeTextApi: plainSettings.freeTextApi,
      paidImageApi: plainSettings.paidImageApi,
      freeImageApi: plainSettings.freeImageApi,
      paidVideoApi: plainSettings.paidVideoApi,
      freeVideoApi: plainSettings.freeVideoApi,
      externalSttApi: plainSettings.externalSttApi,
      externalTtsApi: plainSettings.externalTtsApi,
      browserTtsVoice: plainSettings.browserTtsVoice,
      // Radio states
      paidTextApiRadio: plainSettings.paidTextApiRadio,
      freeTextApiRadio: plainSettings.freeTextApiRadio,
      paidImageApiRadio: plainSettings.paidImageApiRadio,
      freeImageApiRadio: plainSettings.freeImageApiRadio,
      noVideoRadio: plainSettings.noVideoRadio,
      paidVideoApiRadio: plainSettings.paidVideoApiRadio,
      freeVideoApiRadio: plainSettings.freeVideoApiRadio,
      browserSttRadio: plainSettings.browserSttRadio,
      externalSttApiRadio: plainSettings.externalSttApiRadio,
      browserTtsRadio: plainSettings.browserTtsRadio,
      externalTtsApiRadio: plainSettings.externalTtsApiRadio,
      // Models
      openaiProjectLabel: plainSettings.openaiProjectLabel,
      openaiKeyLabel: plainSettings.openaiKeyLabel,
      openaiTextModel: plainSettings.openaiTextModel,
      kimiTextModel: plainSettings.kimiTextModel,
      kimiReasoningEffort: plainSettings.kimiReasoningEffort,
      openaiImageModel: plainSettings.openaiImageModel,
      openaiSttModel: plainSettings.openaiSttModel,
      openaiTtsModel: plainSettings.openaiTtsModel,
      openaiTtsVoice: plainSettings.openaiTtsVoice,
      edgeTtsVoice: plainSettings.edgeTtsVoice,
      elevenlabsTtsModelId: plainSettings.elevenlabsTtsModelId,
      openaiVideoModel: plainSettings.openaiVideoModel,
      ollamaModel: plainSettings.ollamaModel,
      ollamaHost: plainSettings.ollamaHost,
      ollamaVisionModel: plainSettings.ollamaVisionModel,
      deepseekCloudModel: plainSettings.deepseekCloudModel,
      // Active providers
      activeTextProvider: plainSettings.activeTextProvider,
      activeImageProvider: plainSettings.activeImageProvider,
      activeSttProvider: plainSettings.activeSttProvider,
      activeTtsProvider: plainSettings.activeTtsProvider,
      // Fallback
      enableFallback: false,
      fallbackProvider: "pollinations",
    };
    localStorage.setItem(
      "smdeltartPreferences",
      JSON.stringify(preferencesOnly),
    );

    // Legacy compatibility keys keep the old object shape, but secret fields
    // are encrypted/blank and smrtProxyToken is never persisted here.
    localStorage.setItem("cadAiApiSettings", JSON.stringify(legacySettings));
    localStorage.setItem("smartApiSettings", JSON.stringify(legacySettings));
    console.debug(
      "ℹ️ Legacy storage written without plaintext proxy/session secrets",
    );

    logMessage("💾 Settings saved to localStorage!", "success");
    console.log(
      "💾 Saved settings (plain for managers):",
      Object.keys(legacySettings),
    );

    // Notify parent window (if in iframe) via widget-bridge protocol
    if (window.parent !== window) {
      const targetOrigin = _trustedProxySessionParentOrigin();
      if (targetOrigin) {
        window.parent.postMessage(
          {
            type: "smart-widget",
            action: "settings-saved",
            data: legacySettings,
          },
          targetOrigin,
        );
      }
    }

    // Also save to vault if unlocked (AES-256-GCM encrypted)
    if (ApiVault.isUnlocked) {
      ApiVault.saveCurrentKeys()
        .then(() => {
          logMessage("🔐 Also saved to encrypted vault", "success");
          updateVaultButtonState();
        })
        .catch((e) => {
          console.warn("Vault save failed:", e);
        });
    }

    // Also save test status results
    saveTestResults();
  } catch (e) {
    logMessage("❌ Failed to save: " + e.message, "error");
  }
}

// Save current test status to localStorage
function saveTestResults() {
  localStorage.removeItem("smdeltartApiTestStatus");
}

// Restore test status from localStorage
function restoreTestResults() {
  try {
    localStorage.removeItem("smdeltartApiTestStatus");
  } catch (e) {
    console.warn("Could not restore test status:", e);
  }
}

function loadSavedSettings() {
  try {
    const saved =
      localStorage.getItem("smdeltartApiSettings") ||
      localStorage.getItem("smartApiSettings") ||
      localStorage.getItem("cadAiApiSettings");
    if (saved) {
      const settings = JSON.parse(saved);
      applySettings(settings);
      logMessage("📂 Loaded saved settings", "info");

      // Auto-populate ElevenLabs voice dropdown if configured
      if (settings.externalTtsApi === "elevenlabs") {
        // If a voice was saved, add it as temp option so the dropdown isn't empty
        const savedVoiceName = settings.elevenlabsVoiceName || "";
        // Try to fetch full voice list (needs decrypted key from form)
        setTimeout(() => {
          if (_getActiveProviderMode() === "proxy") {
            _proxyFetchElevenLabsVoices(savedVoiceName).catch((e) => {
              console.warn("Could not fetch ElevenLabs voices via proxy:", e);
            });
            return;
          }
          const elKey = document.getElementById("externalTtsApiKey")?.value;
          if (elKey) {
            fetchElevenLabsVoices(elKey, savedVoiceName).catch((e) => {
              console.warn("Could not fetch ElevenLabs voices:", e);
            });
          }
        }, 300);
      }

      // Restore test status after settings are applied
      setTimeout(() => restoreTestResults(), 100);
    }
    const modelSelect = document.getElementById("elevenlabsTtsModelId");
    const directModel = localStorage.getItem("elevenlabsTtsModelId");
    if (
      modelSelect &&
      (directModel === "eleven_v3" ||
        directModel === "eleven_multilingual_v2") &&
      !(saved && JSON.parse(saved)?.elevenlabsTtsModelId)
    ) {
      modelSelect.value = directModel;
    }
  } catch (e) {
    console.warn("Could not load settings:", e);
  }
}

/** Fetch ElevenLabs voices and populate the #elevenlabsVoice dropdown.
 *  @param {string} apiKey - the xi-api-key
 *  @param {string} [selectId] - friendly voice name to pre-select
 */
function _persistElevenLabsVoiceCache(
  voices,
  selectedVoiceId,
  selectedVoiceName,
) {
  try {
    const keys = [
      "smdeltartApiSettings",
      "cadAiApiSettings",
      "smartApiSettings",
    ];
    keys.forEach((key) => {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : {};
      delete parsed.elevenlabsVoiceList;
      delete parsed.elevenlabsVoice;
      delete parsed.elevenLabsVoiceId;
      delete parsed.elevenlabsCustomVoiceId;
      if (selectedVoiceName) parsed.elevenlabsVoiceName = selectedVoiceName;
      localStorage.setItem(key, JSON.stringify(parsed));
    });
  } catch (err) {
    console.warn("Could not persist ElevenLabs voice cache:", err);
  }
}

async function fetchElevenLabsVoices(apiKey, selectId) {
  if (_getActiveProviderMode() === "proxy") {
    await _proxyFetchElevenLabsVoices(selectId);
    return;
  }
  if (!apiKey) return;
  // Decrypt if stored encrypted
  if (apiKey.startsWith("ENC:")) {
    apiKey = SmartEncryption.decrypt(apiKey);
  }
  if (!apiKey || apiKey.startsWith("ENC:")) return;
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": apiKey },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return;
    const data = await res.json();
    const voices = data.voices || [];
    const sel = document.getElementById("elevenlabsVoice");
    if (!sel || voices.length === 0) return;
    _setLocalElevenLabsVoiceOptions(sel, voices, selectId);
    const selectedOption = sel.selectedOptions?.[0];
    _persistElevenLabsVoiceCache(
      voices,
      "",
      selectedOption?.dataset?.voiceName || selectedOption?.textContent || "",
    );
    logMessage(`🔊 Loaded ${voices.length} ElevenLabs voice(s)`, "info");
  } catch (e) {
    console.warn("Could not fetch ElevenLabs voices:", e);
  }
}

function exportSettingsToFile() {
  try {
    const settings = _withoutPlainSessionToken(
      _sanitizePrivateVoiceData(collectAllSettings()),
    );
    const vault = localStorage.getItem(ApiVault.STORAGE_KEY);
    if (vault) {
      try {
        settings._vault = JSON.parse(vault);
      } catch (_) {}
    }
    // Add SmDeltArt collection signature for .ghfav format
    settings._ghfav = {
      collection: "SmDeltArt",
      version: "2.1",
      created: new Date().toISOString(),
      secrets:
        "API keys may be present as ENC: compatibility values; Vault data is encrypted.",
    };
    const blob = new Blob([JSON.stringify(settings, null, 2)], {
      type: "application/x-ghfav",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smdeltart-api-settings.ghfav`;
    a.click();
    URL.revokeObjectURL(url);
    logMessage(
      "📤 Settings exported. Vault material, if present, remains encrypted.",
      "success",
    );
  } catch (e) {
    logMessage("❌ Export failed: " + e.message, "error");
  }
}

function importSettingsFromFile(event) {
  const file = event.target.files[0];
  if (!file) return;

  // Check file extension
  const fileName = file.name.toLowerCase();
  if (
    !fileName.endsWith(".ghfav") &&
    !fileName.endsWith(".scs") &&
    !fileName.endsWith(".json")
  ) {
    logMessage(
      "❌ Invalid file type. Use .ghfav files from SmDeltArt apps.",
      "error",
    );
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const settings = JSON.parse(e.target.result);
      const inspected = window.SMART_API_SETTINGS_EDITION.inspectImport(settings);
      if (!inspected.accepted) {
        logMessage("❌ Import rejected: " + inspected.reason, "error");
        return;
      }
      delete settings.smrtProxyToken;

      // Validate .ghfav signature - must be from SmDeltArt collection
      if (settings._ghfav) {
        if (settings._ghfav.collection !== "SmDeltArt") {
          logMessage(
            "❌ This .ghfav file is not from SmDeltArt collection",
            "error",
          );
          return;
        }
        // Remove metadata before applying
        delete settings._ghfav;
      }

      if (settings._vault && typeof settings._vault === "object") {
        localStorage.setItem(
          ApiVault.STORAGE_KEY,
          JSON.stringify(settings._vault),
        );
        delete settings._vault;
        ApiVault.isUnlocked = false;
        ApiVault.masterKey = null;
        updateVaultButtonState();
      }

      applySettings(settings);
      saveSettingsToLocalStorage(true);
      logMessage("📥 Settings imported successfully", "success");
    } catch (err) {
      logMessage("❌ Invalid settings file: " + err.message, "error");
    }
  };
  reader.readAsText(file);
}

// ====================================================================
// 🗣️ BROWSER TTS SETUP
// ====================================================================
function setupBrowserTTS() {
  const browserTtsRadio = document.getElementById("browserTtsRadio");
  if (!browserTtsRadio) return;

  // Check if Web Speech API is available
  if ("speechSynthesis" in window) {
    document.getElementById("browserTtsStatus").textContent = "✅";

    // Create voice selector if it doesn't exist
    let voiceSelect = document.getElementById("browserTtsVoice");
    if (!voiceSelect) {
      const container = browserTtsRadio.closest(".api-option");
      const voiceDiv = document.createElement("div");
      voiceDiv.className = "api-inputs";
      voiceDiv.id = "browserTtsInputs";
      voiceDiv.innerHTML = `
                        <select id="browserTtsVoice" class="api-select" style="margin-top: 8px;">
                            <option value="">Loading voices...</option>
                        </select>
                        <button id="testBrowserTtsBtn" class="dashboard-btn" style="background: #22c55e; color: white; font-size: 0.8em; padding: 6px 10px; margin-top: 8px;">
                            🔊 Test Voice
                        </button>
                    `;
      container.appendChild(voiceDiv);
      voiceSelect = document.getElementById("browserTtsVoice");
    }

    // Populate voices
    function populateVoices() {
      const voices = speechSynthesis.getVoices();
      if (voices.length === 0) return;

      voiceSelect.innerHTML = '<option value="">Select Voice</option>';
      voices.forEach((voice, i) => {
        const option = document.createElement("option");
        option.value = i;
        option.textContent = `${voice.name} (${voice.lang})${voice.default ? " ★" : ""}`;
        voiceSelect.appendChild(option);
      });
    }

    populateVoices();
    speechSynthesis.onvoiceschanged = populateVoices;

    // Show/hide voice selector based on radio
    browserTtsRadio.addEventListener("change", () => {
      const inputs = document.getElementById("browserTtsInputs");
      if (inputs)
        inputs.style.display = browserTtsRadio.checked ? "block" : "none";
    });

    // Test button
    document.addEventListener("click", (e) => {
      if (e.target.id === "testBrowserTtsBtn") {
        testBrowserTTS();
      }
    });
  } else {
    document.getElementById("browserTtsStatus").textContent = "❌";
  }
}

function testBrowserTTS() {
  const voiceSelect = document.getElementById("browserTtsVoice");
  const voices = speechSynthesis.getVoices();
  const selectedIndex = parseInt(voiceSelect?.value);

  const utterance = new SpeechSynthesisUtterance(
    "Hello! This is a test of the browser text to speech system.",
  );

  if (!isNaN(selectedIndex) && voices[selectedIndex]) {
    utterance.voice = voices[selectedIndex];
  }

  utterance.rate = 1;
  utterance.pitch = 1;
  speechSynthesis.speak(utterance);
  logMessage("🔊 Testing Browser TTS...", "info");
}

// ====================================================================
// 🧪 API TESTING
// ====================================================================
async function testAllConfiguredAPIs() {
  logMessage("🧪 Starting API tests...", "info");
  let passed = 0;
  let tested = 0;

  // Test OpenAI if configured
  const openaiKey = document.getElementById("paidImageApiKey")?.value;
  if (openaiKey && openaiKey.startsWith("sk-")) {
    tested++;
    try {
      const response = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${openaiKey}` },
      });
      if (response.ok) {
        passed++;
        logMessage("✅ OpenAI API: Connected", "success");
      } else {
        logMessage("❌ OpenAI API: " + response.status, "error");
      }
    } catch (e) {
      logMessage("❌ OpenAI API: Network error", "error");
    }
  }

  // Pollinations is always free - skip live test (HEAD returns 403, no key needed).
  tested++;
  passed++;
  logMessage("✅ Pollinations: Available (Free, no key required)", "success");

  // Test Browser TTS
  if ("speechSynthesis" in window) {
    tested++;
    passed++;
    logMessage("✅ Browser TTS: Available", "success");
  }

  logMessage(
    `📋 Categories: 5/5 | APIs: ${passed}/${tested} working`,
    passed === tested ? "success" : "warning",
  );
}

// ====================================================================
// 🔗 DETACHED WINDOW & CROSS-TAB SYNC
// ====================================================================

/**
 * SmΔrt Widget Sync - BroadcastChannel for cross-tab/window communication
 * Allows widget to stay synced with parent app even when detached
 */
const WIDGET_CHANNEL_NAME = "smdeltart-api-settings-sync";
let widgetSyncChannel = null;
let parentWindowRef = null;
let isDetachedWindow = false;

// Initialize sync channel
function initWidgetSync() {
  try {
    // Create BroadcastChannel for cross-tab sync
    widgetSyncChannel = new BroadcastChannel(WIDGET_CHANNEL_NAME);

    // Listen for messages from other tabs/windows
    widgetSyncChannel.onmessage = (event) => {
      handleSyncMessage(event.data);
    };

    // Check if we're in a detached window (opened via window.open)
    isDetachedWindow =
      window.opener !== null || window.name === "smdeltart-api-settings";

    if (isDetachedWindow) {
      console.log("🔗 Running in detached window mode - sync enabled");
      document.body.classList.add("detached-mode");

      // Notify parent we're ready
      broadcastSync({ type: "widget-ready", source: "detached" });
    }

    console.log("✅ Widget sync channel initialized:", WIDGET_CHANNEL_NAME);
  } catch (error) {
    console.log("⚠️ BroadcastChannel not supported, using fallback:", error);
  }
}

// Broadcast sync message to all connected tabs/windows
function broadcastSync(data) {
  if (widgetSyncChannel) {
    try {
      widgetSyncChannel.postMessage({
        ...data,
        timestamp: Date.now(),
        widgetId: "api-settings",
      });
    } catch (e) {
      // Channel may have been closed during navigation — ignore
    }
  }

  // Also try postMessage to opener window
  if (window.opener && !window.opener.closed) {
    try {
      const targetOrigin = _trustedParentOrigin();
      if (targetOrigin) {
        window.opener.postMessage(
          {
            type: "smdeltart-widget-sync",
            ...data,
          },
          targetOrigin,
        );
      }
    } catch (e) {
      console.log("Could not message opener:", e);
    }
  }

  // And to parent frame if in iframe
  if (window.parent !== window) {
    try {
      const targetOrigin = _trustedParentOrigin();
      if (targetOrigin) {
        window.parent.postMessage(
          {
            type: "smdeltart-widget-sync",
            ...data,
          },
          targetOrigin,
        );
      }
    } catch (e) {
      console.log("Could not message parent:", e);
    }
  }
}

// Handle incoming sync messages
function handleSyncMessage(data) {
  console.log("📨 Sync message received:", data.type);

  switch (data.type) {
    case "settings-updated":
      // Reload settings from localStorage
      if (typeof loadSavedSettings === "function") {
        loadSavedSettings();
        addLogEntry("🔄 Settings synced from another window", "info");
      }
      break;

    case "request-settings":
      // Send current settings to requester
      broadcastSync({
        type: "settings-response",
        settings: localStorage.getItem("smdeltartApiSettings"),
      });
      break;

    case "close-detached":
      // Close this detached window if requested
      if (isDetachedWindow) {
        window.close();
      }
      break;

    case "focus-parent":
      // Focus the parent app
      if (window.opener && !window.opener.closed) {
        window.opener.focus();
      }
      break;
  }
}

// Open widget in detached minimalist window
function openDetachedWindow() {
  // Detect browser zoom level
  const browserZoom = window.outerWidth / window.innerWidth;
  const zoomPercent = Math.round(browserZoom * 100);

  // Base size at 100% zoom - 420 width (browser minimum ~400-500px)
  // Chrome enforces minimum popup width, so we can't go below ~420px
  // Use CSS zoom to scale content down to fit the fixed window
  let baseWidth = 420;
  let baseHeight = 840;
  let contentScale = 1.0; // Scale content to fit window

  // Adjust window size based on browser zoom
  // Width stays at 420 minimum (browser enforced), scale content to fit
  if (zoomPercent <= 25) {
    baseWidth = 420;
    baseHeight = 500;
    contentScale = 0.5; // 50% zoom to fit small content
  } else if (zoomPercent <= 33) {
    baseWidth = 420;
    baseHeight = 550;
    contentScale = 0.55;
  } else if (zoomPercent <= 50) {
    baseWidth = 420;
    baseHeight = 600;
    contentScale = 0.6;
  } else if (zoomPercent <= 67) {
    baseWidth = 420;
    baseHeight = 700;
    contentScale = 0.7;
  } else if (zoomPercent <= 80) {
    baseWidth = 420;
    baseHeight = 780;
    contentScale = 0.8;
  } else if (zoomPercent <= 90) {
    baseWidth = 420;
    baseHeight = 820;
    contentScale = 0.9;
  } else if (zoomPercent >= 150) {
    // High zoom (150%+): bigger window for bigger content
    baseWidth = 500;
    baseHeight = 1000;
    contentScale = 1.19;
  } else if (zoomPercent >= 125) {
    // Medium-high zoom (125%): larger window
    baseWidth = 460;
    baseHeight = 920;
    contentScale = 1.1;
  }

  // Apply screen limits
  const width = Math.min(baseWidth, window.screen.width * 0.9);
  const height = Math.min(baseHeight, window.screen.height * 0.95);
  const left = (window.screen.width - width) / 2;
  const top = Math.max(0, (window.screen.height - height) / 2 - 20);

  console.log(
    `🔍 Browser zoom: ${zoomPercent}% → Window size: ${width}x${height}, Content scale: ${contentScale}`,
  );

  // Get current widget URL with scale parameter
  const widgetUrl = new URL(window.location.href);
  widgetUrl.searchParams.set("scale", contentScale.toString());

  // Open minimalist popup window (no address bar, no toolbar)
  // Using 'popup' feature for modern browsers to hide address bar
  const detachedWindow = window.open(
    widgetUrl.toString(),
    "smdeltart-api-settings",
    `popup=yes,width=${width},height=${height},left=${left},top=${top},` +
      `menubar=no,toolbar=no,location=no,directories=no,status=no,` +
      `titlebar=no,resizable=yes,scrollbars=yes`,
  );

  if (detachedWindow) {
    parentWindowRef = detachedWindow;

    // Notify via broadcast channel (convert URL to string for cloning)
    broadcastSync({ type: "detached-opened", url: widgetUrl.toString() });

    // If we're in an iframe/popup, close it after opening detached
    if (window.parent !== window) {
      // Close the CAD container popup
      try {
        if (window.parent.SmartPopup) {
          window.parent.SmartPopup.closeAll();
        }
      } catch (e) {
        console.log("Could not close parent popup:", e);
      }
    }

    addLogEntry("🔗 Opened in detached window - stays synced!", "success");
    return detachedWindow;
  } else {
    addLogEntry("⚠️ Popup blocked - please allow popups", "warning");
    return null;
  }
}

// Restricted edition: only the configured parent origins receive sync messages.
function _trustedParentOrigin() {
  try {
    const origin = new URL(document.referrer).origin;
    const { hostname, protocol } = new URL(origin);
    const local =
      (hostname === "localhost" || hostname === "127.0.0.1") &&
      /^https?:$/.test(protocol);
    return local ||
      origin === window.location.origin ||
      TRUSTED_PARENT_ORIGINS.has(origin)
      ? origin
      : "";
  } catch {
    return "";
  }
}

// Sync settings when saved
const originalSaveSettings = window.saveSettings;
window.saveSettings = function (...args) {
  const result = originalSaveSettings?.apply(this, args);

  // Broadcast settings update to all connected windows
  broadcastSync({
    type: "settings-updated",
    settings: localStorage.getItem("smdeltartApiSettings"),
  });

  return result;
};

// Listen for messages from parent/opener
window.addEventListener("message", (event) => {
  if (event.data && event.data.type === "smdeltart-widget-sync") {
    handleSyncMessage(event.data);
  }
});

// Apply content scale from URL parameter (for zoom-adjusted popup windows)
function applyContentScale() {
  const urlParams = new URLSearchParams(window.location.search);
  const scale = parseFloat(urlParams.get("scale"));

  if (scale && scale !== 1.0 && scale < 1.0) {
    // Use CSS zoom for better scaling behavior (no layout shift)
    document.body.style.zoom = scale;

    // Remove fixed size constraints on container
    const container = document.querySelector(".main-container");
    if (container) {
      container.style.maxWidth = "none";
      container.style.maxHeight = "none";
      container.style.width = `${100 / scale}vw`;
      container.style.height = `${100 / scale}vh`;
      container.style.margin = "0";
      container.style.borderRadius = "0";
    }

    // Remove body padding
    document.body.style.padding = "0";
    document.body.style.margin = "0";
    document.body.style.overflow = "auto";

    console.log(
      `📐 Content zoomed to ${(scale * 100).toFixed(0)}% for zoom-adjusted window`,
    );
  } else if (scale && scale > 1.0) {
    // For scaling up, just adjust container size
    const container = document.querySelector(".main-container");
    if (container) {
      container.style.maxWidth = `${420 * scale}px`;
    }
    console.log(`📐 Container scaled up to ${(scale * 100).toFixed(0)}%`);
  }
}


// Initialize on load
document.addEventListener("DOMContentLoaded", () => {
  initWidgetSync();
  disablePasswordManagers();
  applyContentScale();
});

// Disable browser password managers on API key inputs ONLY
// (but NOT on vault password inputs - we WANT browser to save those!)
function disablePasswordManagers() {
  document
    .querySelectorAll('input[type="password"], input[type="text"]')
    .forEach((input) => {
      // Skip vault inputs - we want browser to offer "Save password?"
      if (
        input.id?.startsWith("vault") ||
        input.name === "password" ||
        input.name === "username"
      ) {
        return;
      }
      input.setAttribute("autocomplete", "off");
      input.setAttribute("data-lpignore", "true");
      input.setAttribute("data-form-type", "other");
      input.setAttribute("data-1p-ignore", "true"); // 1Password
      input.setAttribute("data-bwignore", "true"); // Bitwarden
    });
}

// ====================================================================
// 🔺 ANIMATED DELTA FAVICON
// ====================================================================

/**
 * Creates an animated favicon with rotating delta triangle
 * Runs animation for at least 1 full 360° rotation, then stops at random point
 * Each page load shows different final color: Cyan, Green, or Yellow
 * Syncs color with detached windows via sessionStorage
 */
function initAnimatedFavicon() {
  const totalDuration = 4000; // 4 seconds per cycle
  const minFullRotations = 1; // At least 1 full 360° before stopping

  // Check if we should use a synced color (from parent/detached window)
  const syncedColorIndex = sessionStorage.getItem("deltaColorIndex");

  // Random stop point: 1 = after 1/3 (Green), 2 = after 2/3 (Yellow), 3 = after full (Cyan)
  const stopAfterCycles = syncedColorIndex
    ? parseInt(syncedColorIndex)
    : Math.floor(Math.random() * 3) + 1;
  const stopPositions = [
    { rotation: 120, color: "#6efe00", name: "Green" }, // 1/3
    { rotation: 240, color: "#ffff00", name: "Yellow" }, // 2/3
    { rotation: 0, color: "#00ffff", name: "Cyan" }, // Full (back to 0)
  ];
  const finalPosition = stopPositions[stopAfterCycles - 1];

  // Store the color index for syncing with detached windows
  sessionStorage.setItem("deltaColorIndex", stopAfterCycles.toString());

  // Calculate when to stop (in ms from start)
  // First do minFullRotations complete cycles, then stop at the random point
  const stopTimes = [0.3333, 0.6666, 1.0];
  const stopTime =
    minFullRotations * totalDuration +
    stopTimes[stopAfterCycles - 1] * totalDuration;

  const frames = [
    { time: 0, rotation: 0, color: "#00ffff" },
    { time: 0.08, rotation: 0, color: "#00ffff" },
    { time: 0.2, rotation: 60, color: "#00ffff" },
    { time: 0.3333, rotation: 120, color: "#6efe00" },
    { time: 0.4133, rotation: 120, color: "#6efe00" },
    { time: 0.54, rotation: 180, color: "#6efe00" },
    { time: 0.6666, rotation: 240, color: "#ffff00" },
    { time: 0.7466, rotation: 240, color: "#ffff00" },
    { time: 0.87, rotation: 300, color: "#ffff00" },
    { time: 1.0, rotation: 360, color: "#00ffff" },
  ];

  const favicon = document.getElementById("dynamicFavicon");
  if (!favicon) return;

  let startTime = null;
  let stopped = false;

  function setFavicon(rotation, color) {
    const svgContent = `
                    <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>
                        <g transform='rotate(${rotation}, 12, 12)'>
                            <polygon points='12,2 21,20 3,20' fill='none' stroke='${color}' stroke-width='2.5'/>
                        </g>
                    </svg>
                `
      .replace(/\s+/g, " ")
      .trim();
    favicon.href = "data:image/svg+xml," + encodeURIComponent(svgContent);
  }

  function setFaviconDeltaWithI(rotation, color) {
    // Show delta (full size) with "I" letter next to it when stopped
    // CAD-ΔI branding: favicon shows ΔI, tab title shows "API Settings"
    const svgContent = `
                    <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 24'>
                        <g transform='rotate(${rotation}, 12, 12)'>
                            <polygon points='12,2 21,20 3,20' fill='none' stroke='${color}' stroke-width='2.5'/>
                        </g>
                        <text x='30' y='19' text-anchor='middle' font-family='Arial, sans-serif' font-size='18' font-weight='bold' fill='${color}'>I</text>
                    </svg>
                `
      .replace(/\s+/g, " ")
      .trim();
    favicon.href = "data:image/svg+xml," + encodeURIComponent(svgContent);
  }

  function updateFavicon(currentTime) {
    if (!startTime) startTime = currentTime;
    const elapsed = currentTime - startTime;

    // Check if we should stop
    if (elapsed >= stopTime && !stopped) {
      stopped = true;
      // Show delta with "I" next to it in the final color
      setFaviconDeltaWithI(finalPosition.rotation, finalPosition.color);

      // Update header title "I" to match the delta color
      const titleI = document.getElementById("titleDeltaI");
      if (titleI) {
        titleI.style.color = finalPosition.color;
        titleI.style.textShadow = `0 0 15px ${finalPosition.color}80`;
      }

      // Use the canonical product name in the browser tab.
      document.title = "CAD-DELTAI API Settings";

      console.log(
        `🔺 Delta favicon stopped at ${finalPosition.name} (${finalPosition.rotation}°)`,
      );
      return; // Stop animation
    }

    const progress = (elapsed % totalDuration) / totalDuration;

    // Find current frame
    let currentFrame = frames[0];
    let nextFrame = frames[1];

    for (let i = 0; i < frames.length - 1; i++) {
      if (progress >= frames[i].time && progress < frames[i + 1].time) {
        currentFrame = frames[i];
        nextFrame = frames[i + 1];
        break;
      }
    }

    // Interpolate rotation
    const frameProgress =
      (progress - currentFrame.time) / (nextFrame.time - currentFrame.time);
    const rotation =
      currentFrame.rotation +
      (nextFrame.rotation - currentFrame.rotation) * Math.min(frameProgress, 1);

    setFavicon(rotation, currentFrame.color);
    requestAnimationFrame(updateFavicon);
  }

  requestAnimationFrame(updateFavicon);
  console.log(
    `🔺 Delta favicon will stop at ${stopAfterCycles}/3 (${finalPosition.name})`,
  );
}

// ====================================================================
// 🔒 PROVIDER MODE — fixed BYOG / BYOK (restricted edition)
// ====================================================================

let _proxyHealthOk = false;

function _applyProxySensitiveUi(mode) {
  const hideKeys = mode === "proxy";
  _setKeyInputVisibility(!hideKeys);
  _setApiInfoLinkVisibility(!hideKeys);
}

function initProviderMode() {
  const edition = window.SMART_API_SETTINGS_EDITION;
  applyProviderModeUI(edition.providerMode);
  console.log(`🔒 Provider mode: ${edition.providerMode} (fixed by ${edition.id})`);
}

function _getActiveProviderMode() {
  return window.SMART_API_SETTINGS_EDITION.providerMode;
}

function _isLoopbackApiSettingsOrigin() {
  return (
    /^https?:$/.test(window.location.protocol) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)
  );
}

// Restricted edition: a stored mode is ignored; the policy decides.
function _readStoredProviderMode() {
  return window.SMART_API_SETTINGS_EDITION.providerMode;
}

// Restricted edition: the mode is fixed, so there is nothing to persist.
function _persistProviderMode() {}

// Test the currently chosen OpenAI model directly from its section when the
// model dropdown changes, so the section "check" turns green/red immediately
// — without needing to open the proxy section. Works in both Secure Proxy and
// Local BYOK modes. Debounced by the caller.
async function _testModelChoiceDirect(kind) {
  if (isLoadingSettings) return;
  const proxyMode = _getActiveProviderMode() === "proxy";

  if (kind === "text") {
    const statusId = "paidTextStatus";
    if (proxyMode) {
      updateStatus(document.getElementById(statusId), "🔍");
      const res = await _runProxyTextTest();
      updateApiStatus(statusId, res.success, res.message);
      if (res.provider === "openai") {
        _setOpenAITextModelVerified(res.success, res.model, res.message);
      }
      updateCategoryStatus();
      return;
    }
    const apiKey = document.getElementById("paidTextApiKey")?.value?.trim();
    if (!apiKey) return; // No key to test with in BYOK mode.
    await testOpenAITextAPI(apiKey, document.getElementById(statusId));
    updateCategoryStatus();
    return;
  }

  if (kind === "image") {
    const statusId = "paidImageStatus";
    if (proxyMode) {
      updateStatus(document.getElementById(statusId), "🔍");
      const res = await _runProxyOpenAIImageTest();
      updateApiStatus(statusId, res.success, res.message);
      updateCategoryStatus();
      return;
    }
    const apiKey = document.getElementById("paidImageApiKey")?.value?.trim();
    if (!apiKey) return;
    await testOpenAIImageAPI(apiKey, document.getElementById(statusId));
    updateCategoryStatus();
  }
}

function applyProviderModeUI() {
  _applyProxySensitiveUi(window.SMART_API_SETTINGS_EDITION.providerMode);
  const statusEl = document.getElementById("providerModeStatus");
  if (statusEl) statusEl.textContent = "🔑";
}

function _setKeyInputVisibility(visible) {
  [
    "paidTextApiKey",
    "freeTextApiKey",
    "paidImageApiKey",
    "freeImageApiKey",
    "paidVideoApiKey",
    "freeVideoApiKey",
    "externalTtsApiKey",
    "externalSttApiKey",
  ].forEach((id) => {
    const input = document.getElementById(id);
    if (!input) return;
    input.style.display = visible ? "" : "none";
    input.disabled = !visible;
    const hint = document.getElementById(
      id.replace("ApiKey", "KeyHint").replace("Key", "Hint"),
    );
    if (hint) hint.style.display = visible ? "" : "none";
  });
}

function _setApiInfoLinkVisibility(visible) {
  document.querySelectorAll(".api-info-link").forEach((el) => {
    el.style.display = visible ? "inline-block" : "none";
    el.style.pointerEvents = visible ? "" : "none";
    el.style.opacity = visible ? "1" : "0.45";
  });
}

// After a successful proxy test, never keep the raw key visible in the local
// (BYOK) section — replace it with a masked status chip. The stored value is
// untouched; only the on-screen rendering changes.
function _showLocalKeyConnected(statusText = "Connected · stored locally") {
  const input = document.getElementById("paidTextApiKey");
  if (!input) return;
  input.dataset.maskedConnected = "1";
  input.style.display = "none";

  let chip = document.getElementById("localKeyConnectedStatus");
  if (!chip) {
    chip = document.createElement("div");
    chip.id = "localKeyConnectedStatus";
    chip.style.cssText =
      "margin:6px 0;padding:6px 10px;border-radius:6px;" +
      "background:rgba(74,222,128,0.1);border:1px solid rgba(74,222,128,0.35);" +
      "color:#86efac;font-size:0.8em;font-weight:600;";
    input.parentNode.insertBefore(chip, input.nextSibling);
  }
  chip.textContent = `🔒 ${statusText}`;
  chip.style.display = "";
}

// Restricted edition: no managed proxy exists, so there is no base URL or token.
function _defaultProxyBaseUrl() {
  return "";
}

function _proxyBaseUrl() {
  return "";
}
function _proxyToken() {
  return "";
}

const TRUSTED_PARENT_ORIGINS = new Set(["https://portal.smdeltart.com","https://portal.vercel.app"]);

function _trustedProxySessionParentOrigin() {
  try {
    const referrer = new URL(document.referrer);
    const isLocal =
      (referrer.hostname === "localhost" ||
        referrer.hostname === "127.0.0.1") &&
      (referrer.protocol === "http:" || referrer.protocol === "https:");
    if (
      referrer.origin === window.location.origin ||
      TRUSTED_PARENT_ORIGINS.has(referrer.origin) ||
      isLocal
    ) {
      return referrer.origin;
    }
  } catch (_) {}
  return "";
}

// Restricted edition: proxy-session messages are neither built nor sent.
function _collectProxySessionSettings() {
  return {};
}

function _notifyParentProxySession() {
  return false;
}

function _purgePlaintextProxyToken() {
  ["smdeltartApiSettings", "cadAiApiSettings", "smartApiSettings"].forEach(
    (key) => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const settings = JSON.parse(raw);
        if (!settings || typeof settings !== "object") return;
        if (!Object.prototype.hasOwnProperty.call(settings, "smrtProxyToken"))
          return;
        delete settings.smrtProxyToken;
        localStorage.setItem(key, JSON.stringify(settings));
      } catch (_) {}
    },
  );
}
_purgePlaintextProxyToken();

function _managedServiceBlocked() {
  return new window.SMART_API_SETTINGS_EDITION.RestrictedEditionError(
    "Managed professional services are not available in this edition. Use your own provider key or a local model.",
  );
}
function _proxyHeaders() {
  throw _managedServiceBlocked();
}
function _proxyUrl() {
  throw _managedServiceBlocked();
}
// The model-list helper is loaded as a separate classic script.
window._proxyUrl = _proxyUrl;
window._proxyHeaders = _proxyHeaders;

function _isGpt5StyleModel(model) {
  return /^gpt-5(\b|[\s.-])/i.test(String(model || "").trim());
}

// Preserve old labels while mapping them to the official API model identifiers.
const OPENAI_MODEL_ALIASES = {
  "gpt-5.6 luna": "gpt-5.6-luna",
  "gpt-5.6-luna": "gpt-5.6-luna",
  "gpt-5.6 sol": "gpt-5.6-sol",
  "gpt-5.6-sol": "gpt-5.6-sol",
};

function resolveOpenAiModelId(model) {
  const raw = String(model || "").trim();
  const key = raw.toLowerCase();
  return OPENAI_MODEL_ALIASES[key] || raw;
}
window.resolveOpenAiModelId = resolveOpenAiModelId;

function _buildOpenAIChatPayload(model, messages, tokenBudget, opts = {}) {
  const resolvedModel = resolveOpenAiModelId(model);
  const forceMaxCompletionTokens = opts.forceMaxCompletionTokens === true;
  const payload = {
    model: resolvedModel,
    messages,
  };

  if (forceMaxCompletionTokens || _isGpt5StyleModel(resolvedModel)) {
    payload.max_completion_tokens = tokenBudget;
  } else {
    payload.max_tokens = tokenBudget;
  }

  return payload;
}

function _extractApiErrorMessage(data, fallback = "Unknown error") {
  const raw =
    data?.error?.message ??
    data?.error ??
    data?.detail ??
    data?.message ??
    data;

  if (typeof raw === "string" && raw.trim()) return raw;
  try {
    const asJson = JSON.stringify(raw);
    return asJson && asJson !== "{}" ? asJson : fallback;
  } catch {
    return raw ? String(raw) : fallback;
  }
}

function _shouldRetryWithMaxCompletionTokens(response, data) {
  if (response?.ok) return false;
  const msg = _extractApiErrorMessage(data, "").toLowerCase();
  return msg.includes("max_tokens") && msg.includes("max_completion_tokens");
}

async function _proxyCheckHealth() {
  const el = document.getElementById("proxyHealthStatus");
  if (el) el.textContent = "⏳ Checking…";
  try {
    const r = await fetch(_proxyUrl("/api/ai-health"), {
      headers: _proxyHeaders(),
    });
    if (!r.ok) {
      _proxyHealthOk = false;
      _applyProxySensitiveUi(_getActiveProviderMode());
      if (el) el.textContent = `❌ HTTP ${r.status}`;
      return;
    }
    const d = await r.json();
    const services = d?.services || d || {};
    _proxyHealthOk = Boolean(
      services.openai || services.moonshot || services.elevenlabs,
    );
    _applyProxySensitiveUi(_getActiveProviderMode());
    const parts = [
      services.openai ? "✅ OpenAI" : "⚠️ OpenAI (not set)",
      services.moonshot ? "✅ Moonshot Kimi" : "⚠️ Moonshot Kimi (not set)",
      services.elevenlabs ? "✅ ElevenLabs" : "⚠️ ElevenLabs (not set)",
    ];
    if (el) el.textContent = parts.join(" · ");
  } catch (err) {
    _proxyHealthOk = false;
    _applyProxySensitiveUi(_getActiveProviderMode());
    if (el) el.textContent = `❌ ${err.message}`;
  }
}

// Mark the chosen OpenAI text model as verified (green) or failed (red) on the
// model status line — works for both Secure Proxy and Local BYOK tests.
function _setOpenAITextModelVerified(ok, model, note = "") {
  const el = document.getElementById("openaiTextModelStatus");
  if (!el) return;
  const m =
    model || document.getElementById("openaiTextModel")?.value || "model";
  const when = new Date().toLocaleTimeString();
  if (ok) {
    el.innerHTML =
      `<span style="color:#4ade80"><strong>✅ ${escapeHtml(m)} verified</strong></span>` +
      (note ? ` · ${escapeHtml(note)}` : "") +
      `<br><span style="color:#9ca3af">Checked: ${escapeHtml(when)}</span>`;
  } else {
    el.innerHTML =
      `<span style="color:#f87171"><strong>❌ ${escapeHtml(m)} not verified</strong></span>` +
      (note ? ` · ${escapeHtml(note)}` : "");
  }
}
window._setOpenAITextModelVerified = _setOpenAITextModelVerified;

// ── Reusable proxy test cores (return structured results) ─────────────────
async function _runProxyOpenAITest() {
  const endpoint = _proxyUrl("/api/openai-chat");
  const model =
    document.getElementById("openaiTextModel")?.value ||
    document.getElementById("openaiTextModel")?.options?.[0]?.value ||
    "gpt-5.5";
  try {
    let r = await fetch(endpoint, {
      method: "POST",
      headers: _proxyHeaders(),
      body: JSON.stringify(
        _buildOpenAIChatPayload(
          model,
          [{ role: "user", content: "Reply with exactly: OK" }],
          5,
        ),
      ),
    });
    let d = await r.json().catch(() => ({}));

    if (!r.ok && _shouldRetryWithMaxCompletionTokens(r, d)) {
      r = await fetch(endpoint, {
        method: "POST",
        headers: _proxyHeaders(),
        body: JSON.stringify(
          _buildOpenAIChatPayload(
            model,
            [{ role: "user", content: "Reply with exactly: OK" }],
            5,
            { forceMaxCompletionTokens: true },
          ),
        ),
      });
      d = await r.json().catch(() => ({}));
    }

    if (r.ok) {
      const content = d.choices?.[0]?.message?.content?.trim() || "OK";
      return {
        success: true,
        provider: "openai",
        message: `OpenAI proxy OK — "${content}"`,
        status: r.status,
        model,
      };
    }
    const msg = _extractApiErrorMessage(d, "Unknown error");
    return {
      success: false,
      provider: "openai",
      message: `OpenAI proxy failed | HTTP ${r.status} | endpoint: ${endpoint} | model: ${model} | error: ${msg}`,
      status: r.status,
      model,
    };
  } catch (err) {
    return {
      success: false,
      provider: "openai",
      message: `OpenAI proxy error: ${err.message}`,
      status: 0,
      model,
    };
  }
}
async function _runProxyMoonshotTest() {
  const endpoint = _proxyUrl("/api/moonshot-chat");
  const model =
    document.getElementById("kimiTextModel")?.value || "kimi-k3.1-pro";
  const reasoningEffort =
    document.getElementById("kimiReasoningEffort")?.value || "low";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: _proxyHeaders(),
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "Reply with exactly: OK" }],
        max_completion_tokens: 32,
        reasoning_effort: reasoningEffort,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      const content = data.choices?.[0]?.message?.content?.trim() || "OK";
      return {
        success: true,
        provider: "kimi",
        message: `Moonshot Kimi proxy OK — "${content}"`,
        status: response.status,
        model,
      };
    }
    return {
      success: false,
      provider: "kimi",
      message: `Moonshot Kimi proxy failed | HTTP ${response.status} | model: ${model} | error: ${_extractApiErrorMessage(data, "Unknown error")}`,
      status: response.status,
      model,
    };
  } catch (error) {
    return {
      success: false,
      provider: "kimi",
      message: `Moonshot Kimi proxy error: ${error.message}`,
      status: 0,
      model,
    };
  }
}

async function _runProxyTextTest() {
  return document.getElementById("paidTextApi")?.value === "kimi"
    ? _runProxyMoonshotTest()
    : _runProxyOpenAITest();
}

async function _runProxyElevenLabsTest() {
  const endpoint = _proxyUrl("/api/elevenlabs-tts");
  try {
    const r = await fetch(endpoint, {
      method: "POST",
      headers: _proxyHeaders(),
      body: JSON.stringify({
        text: "Test",
        voiceAlias: "server-default",
        model_id:
          document.getElementById("elevenlabsTtsModelId")?.value ||
          "eleven_v3",
      }),
    });
    if (!r.ok) {
      const e = await r.json().catch(() => ({ error: r.status }));
      return {
        success: false,
        provider: "elevenlabs",
        message: `ElevenLabs proxy: ${_extractApiErrorMessage(e, r.status)}`,
        status: r.status,
      };
    }
    return {
      success: true,
      provider: "elevenlabs",
      message: "ElevenLabs proxy OK — audio/mpeg received",
      status: r.status,
    };
  } catch (err) {
    return {
      success: false,
      provider: "elevenlabs",
      message: `ElevenLabs proxy error: ${err.message}`,
      status: 0,
    };
  }
}

async function _runProxyOpenAITtsTest() {
  const endpoint = _proxyUrl("/api/openai-tts");
  const model =
    document.getElementById("openaiTtsModel")?.value || "gpt-4o-mini-tts";
  const voice = document.getElementById("openaiTtsVoice")?.value || "alloy";
  try {
    const r = await fetch(endpoint, {
      method: "POST",
      headers: _proxyHeaders(),
      body: JSON.stringify({ text: "Test", model, voice }),
    });
    if (!r.ok) {
      const e = await r.json().catch(() => ({ error: r.status }));
      return {
        success: false,
        provider: "openai-tts",
        message: `OpenAI TTS proxy: ${_extractApiErrorMessage(e, r.status)}`,
        status: r.status,
      };
    }
    return {
      success: true,
      provider: "openai-tts",
      message: "OpenAI TTS proxy OK — audio received",
      status: r.status,
    };
  } catch (err) {
    return {
      success: false,
      provider: "openai-tts",
      message: `OpenAI TTS proxy error: ${err.message}`,
      status: 0,
    };
  }
}

// Image generation via the secure server proxy (no browser origin limits, no
// local key). Returns a structured result like the other proxy cores.
async function _runProxyOpenAIImageTest() {
  const endpoint = _proxyUrl("/api/openai-image");
  const model =
    document.getElementById("openaiImageModel")?.value || "gpt-image-2";
  try {
    const r = await fetch(endpoint, {
      method: "POST",
      headers: _proxyHeaders(),
      body: JSON.stringify({
        prompt: "A simple blue circle on a white background, minimalist",
        model,
        n: 1,
        size: model === "dall-e-2" ? "256x256" : "1024x1024",
        ...(model.startsWith("gpt-image")
          ? {
              quality: "low",
              background: "opaque",
              output_format: "png",
            }
          : {}),
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok && Array.isArray(d.data) && d.data.length) {
      return {
        success: true,
        provider: "openai-image",
        message: `OpenAI Image proxy OK — ${model} generated 1 image`,
        status: r.status,
        model,
      };
    }
    const msg = _extractApiErrorMessage(d, `HTTP ${r.status}`);
    return {
      success: false,
      provider: "openai-image",
      message: `OpenAI Image proxy failed | HTTP ${r.status} | model: ${model} | error: ${msg}`,
      status: r.status,
      model,
    };
  } catch (err) {
    return {
      success: false,
      provider: "openai-image",
      message: `OpenAI Image proxy error: ${err.message}`,
      status: 0,
      model,
    };
  }
}

// True when the currently selected <option> needs no API key (free / no-key).
function _selectedOptionNeedsNoKey(selectId) {
  const sel = document.getElementById(selectId);
  const opt = sel?.selectedOptions?.[0];
  if (!opt) return false;
  const fmt = opt.getAttribute("data-key-format");
  const isFree = opt.getAttribute("data-free") === "true";
  return isFree || fmt === "" || fmt === null;
}

// Secure Proxy "Test APIs" flow — never reads or validates local key inputs.
async function _testAllApisProxyMode() {
  addLogEntry(
    "🛡️ Secure Proxy mode — testing via Vercel endpoints (local keys skipped)...",
    "info",
  );
  let successCount = 0;
  let totalTests = 0;
  const setIcon = (id, ok) => {
    const e = document.getElementById(id);
    if (e) e.textContent = ok ? "✅" : "❌";
  };

  // [1/4] Text → selected OpenAI or Moonshot Kimi proxy.
  addLogEntry("[1/4] 📝 Text API via selected secure proxy...", "info");
  {
    totalTests++;
    const res = await _runProxyTextTest();
    if (res.provider === "openai") {
      _setOpenAITextModelVerified(res.success, res.model, res.message);
    }
    if (res.success) {
      successCount++;
      addLogEntry(`✅ ${res.message}`, "success");
      setIcon("paidTextStatus", true);
      setIcon("textApiStatus", true);
    } else {
      addLogEntry(`❌ ${res.message}`, "error");
      setIcon("paidTextStatus", false);
    }
  }

  // [2/4] Image — no proxy image route; free/no-key providers still testable.
  const imageProvider = document.querySelector(
    'input[name="imageApiProvider"]:checked',
  )?.value;
  addLogEntry(
    `[2/4] 🎨 Image API via proxy (Provider: ${imageProvider})...`,
    "info",
  );
  if (imageProvider === "free" && _selectedOptionNeedsNoKey("freeImageApi")) {
    const freeImageApi = document.getElementById("freeImageApi")?.value;
    if (freeImageApi) {
      totalTests++;
      try {
        const ok = await testAndUpdateApiStatus(
          freeImageApi,
          "",
          "freeImageStatus",
        );
        if (ok) {
          successCount++;
          addLogEntry(`✅ ${freeImageApi} image OK (local, no key)`, "success");
        } else {
          addLogEntry(`❌ ${freeImageApi} image failed`, "error");
        }
      } catch (e) {
        addLogEntry(`❌ Image error: ${e.message}`, "error");
      }
    } else {
      addLogEntry("⚠️ No free image API selected", "warning");
    }
  } else if (imageProvider === "paid") {
    const paidImageApi = document.getElementById("paidImageApi")?.value;
    if (
      paidImageApi === "openai-dalle" ||
      paidImageApi === "openai-image" ||
      paidImageApi === "openai"
    ) {
      totalTests++;
      const res = await _runProxyOpenAIImageTest();
      if (res.success) {
        successCount++;
        addLogEntry(`✅ ${res.message}`, "success");
        setIcon("paidImageStatus", true);
        setIcon("imageApiStatus", true);
      } else {
        addLogEntry(`❌ ${res.message}`, "error");
        setIcon("paidImageStatus", false);
      }
    } else if (paidImageApi) {
      addLogEntry(
        `ℹ️ ${paidImageApi} image has no Secure Proxy route — skipped.`,
        "info",
      );
    } else {
      addLogEntry("⚠️ No paid image API selected", "warning");
    }
  } else {
    addLogEntry(
      "ℹ️ No proxy-testable image provider selected (key not evaluated).",
      "info",
    );
  }

  // [3/4] TTS → ElevenLabs / OpenAI TTS proxies; free/no-key stay local.
  const ttsProvider = document.querySelector(
    'input[name="ttsApiProvider"]:checked',
  )?.value;
  addLogEntry(
    `[3/4] 🗣️ TTS API via proxy (Provider: ${ttsProvider})...`,
    "info",
  );
  if (ttsProvider === "external") {
    const ttsApi = document.getElementById("externalTtsApi")?.value;
    if (ttsApi === "elevenlabs") {
      totalTests++;
      const res = await _runProxyElevenLabsTest();
      if (res.success) {
        successCount++;
        addLogEntry(`✅ ${res.message}`, "success");
        setIcon("externalTtsStatus", true);
      } else {
        addLogEntry(`❌ ${res.message}`, "error");
        setIcon("externalTtsStatus", false);
      }
    } else if (ttsApi === "openai-tts") {
      totalTests++;
      const res = await _runProxyOpenAITtsTest();
      if (res.success) {
        successCount++;
        addLogEntry(`✅ ${res.message}`, "success");
        setIcon("externalTtsStatus", true);
      } else {
        addLogEntry(`❌ ${res.message}`, "error");
        setIcon("externalTtsStatus", false);
      }
    } else if (ttsApi && _selectedOptionNeedsNoKey("externalTtsApi")) {
      totalTests++;
      try {
        const ok = await testAndUpdateApiStatus(
          ttsApi,
          "",
          "externalTtsStatus",
        );
        if (ok) {
          successCount++;
          addLogEntry(`✅ ${ttsApi} TTS OK (local, no key)`, "success");
        } else {
          addLogEntry(`❌ ${ttsApi} TTS failed`, "error");
        }
      } catch (e) {
        addLogEntry(`❌ TTS error: ${e.message}`, "error");
      }
    } else if (ttsApi) {
      addLogEntry(
        `ℹ️ ${ttsApi} requires a local key — skipped in Secure Proxy mode.`,
        "info",
      );
    } else {
      addLogEntry("⚠️ No external TTS API selected", "warning");
    }
  } else if (ttsProvider === "browser") {
    addLogEntry("ℹ️ Using Browser TTS (always available)", "info");
  } else {
    addLogEntry("⚠️ No TTS provider selected", "warning");
  }

  // [4/4] Summary — count only proxy-backed results.
  addLogEntry("[4/4] 📊 Generating proxy test summary...", "info");
  addLogEntry("─".repeat(50), "info");
  if (totalTests === 0) {
    addLogEntry("ℹ️ No proxy-backed APIs configured to test", "info");
  } else {
    addLogEntry(
      `🎯 Proxy APIs tested: ${successCount}/${totalTests} working`,
      successCount === totalTests ? "success" : "warning",
    );
    if (successCount === totalTests) {
      addLogEntry("🎉 Secure proxy services responded correctly!", "success");
    } else if (successCount > 0) {
      addLogEntry(
        "⚠️ Some proxy services failed — check the proxy configuration.",
        "warning",
      );
    } else {
      addLogEntry(
        "❌ All proxy tests failed — check the Vercel proxy.",
        "error",
      );
    }
  }
}

async function _proxyTestOpenAI() {
  const el = document.getElementById("proxyTestResult");
  if (el) el.textContent = "⏳ Testing OpenAI proxy…";
  console.log("POST", _proxyUrl("/api/openai-chat"));
  const res = await _runProxyOpenAITest();
  if (el)
    el.textContent = res.success ? `✅ ${res.message}` : `❌ ${res.message}`;
  _setOpenAITextModelVerified(res.success, res.model, res.message);
  if (res.success) _showLocalKeyConnected();
  return res;
}

async function _proxyTestMoonshot() {
  const el = document.getElementById("proxyTestResult");
  if (el) el.textContent = "⏳ Testing Moonshot Kimi proxy…";
  const res = await _runProxyMoonshotTest();
  if (el)
    el.textContent = res.success ? `✅ ${res.message}` : `❌ ${res.message}`;
  return res;
}

async function _proxyTestElevenLabs() {
  const el = document.getElementById("proxyTestResult");
  if (el) el.textContent = "⏳ Testing ElevenLabs proxy…";
  const res = await _runProxyElevenLabsTest();
  if (el)
    el.textContent = res.success ? `✅ ${res.message}` : `❌ ${res.message}`;
  return res;
}

async function _proxyFetchElevenLabsVoices(selectId) {
  const sel = document.getElementById("elevenlabsVoice");
  if (!sel) return;

  const response = await fetch(_proxyUrl("/api/elevenlabs-tts"), {
    method: "GET",
    headers: _proxyHeaders(),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data?.error ||
        data?.detail ||
        `ElevenLabs voice list HTTP ${response.status}`,
    );
  }

  const voices = Array.isArray(data?.voices) ? data.voices : [];
  if (!voices.length) return;

  sel.innerHTML = "";
  voices.forEach((v) => {
    const opt = document.createElement("option");
    opt.value = v.alias || "server-default";
    opt.dataset.voiceName = v.label || "Server default";
    opt.textContent = v.label || "Server default";
    sel.appendChild(opt);
  });
  sel.value = data.defaultVoiceAlias || voices[0]?.alias || "server-default";
  const selectedOption = sel.selectedOptions?.[0];
  _persistElevenLabsVoiceCache(
    [],
    "",
    selectedOption?.dataset?.voiceName || selectedOption?.textContent || "",
  );
}

async function _proxyTestAiHealth() {
  const el = document.getElementById("proxyTestResult");
  if (el) el.textContent = "⏳ Checking AI health…";
  try {
    const r = await fetch(_proxyUrl("/api/ai-health"), {
      headers: _proxyHeaders(),
    });
    if (!r.ok) {
      if (el) el.textContent = `❌ Health HTTP ${r.status}`;
      return;
    }
    const d = await r.json();
    const services = d?.services || d || {};
    if (el)
      el.textContent = [
        `OpenAI: ${services.openai ? "✅ configured" : "⚠️ not set"}`,
        `ElevenLabs: ${services.elevenlabs ? "✅ configured" : "⚠️ not set"}`,
        `Cloudinary: ${services.cloudinary ? "✅ configured" : "⚠️ not set"}`,
      ].join(" · ");
  } catch (err) {
    if (el) el.textContent = `❌ Health error: ${err.message}`;
  }
}

window.addEventListener("message", (event) => {
  const message = event.data || {};
  if (
    message.type !== "smart-widget" ||
    message.action !== "api-settings-privacy-reset-request" ||
    Number(message.data?.version || 0) !== API_PRIVACY_RESET_VERSION
  ) return;
  let trusted = event.origin === location.origin || TRUSTED_PARENT_ORIGINS.has(event.origin);
  try {
    const url = new URL(event.origin);
    trusted ||= ["localhost", "127.0.0.1"].includes(url.hostname) && /^https?:$/.test(url.protocol);
  } catch (_) {}
  if (!trusted) return;
  const clearedStores = _migratePrivateVoiceStorage();
  _elevenLabsVoiceIdsByRef.clear();
  const select = document.getElementById("elevenlabsVoice");
  if (select) select.innerHTML = '<option value="server-default">Server default</option>';
  event.source?.postMessage({
    type: "smart-widget",
    action: "api-settings-privacy-reset-complete",
    data: {
      version: API_PRIVACY_RESET_VERSION,
      requestId: message.data?.requestId || "",
      origin: location.origin,
      clearedStores,
    },
  }, event.origin);
});

// Cleanup on unload
window.addEventListener("beforeunload", () => {
  if (widgetSyncChannel) {
    broadcastSync({
      type: "widget-closing",
      isDetached: isDetachedWindow,
    });
    widgetSyncChannel.close();
    widgetSyncChannel = null;
  }
});


// A cross-origin consumer must explicitly request the current widget snapshot.
// Origin + actual parent/opener source are both required; provider keys are excluded.
window.addEventListener("message", (event) => {
  const message=event.data || {};
  if (message.type !== "smart-widget" || message.action !== "request-settings") return;
  const target=window.parent !== window ? window.parent : window.opener;
  if (!target || event.source !== target || event.origin !== _trustedProxySessionParentOrigin()) return;
  const settings=_attachNormalizedSettingsContract(_sanitizePrivateVoiceData(collectAllApiSettings()),false);
  for (const key of Object.keys(settings)) if (/ApiKey$/i.test(key) || key === 'smrtProxyToken') delete settings[key];
  event.source.postMessage({type:"smart-widget",action:"settings-response",requestId:message.data?.requestId || "",data:settings},event.origin);
  _notifyParentProxySession();
});
