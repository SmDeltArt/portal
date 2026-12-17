const API_STORAGE_KEYS = [
  "smartApiSettings",
  "cadAiApiSettings",
  "smdeltartApiSettings",
  "smart-api-settings",
  "smdeltartPreferences",
];

// Edit-proposals return the complete file in `content`, so the output budget
// must be large enough for full-file rewrites. Too small a limit truncates the
// JSON mid-string, which then fails to parse and is dumped to the terminal.
const MAX_OUTPUT_TOKENS = 8192;

const OPENAI_LIKE = {
  openai: "https://api.openai.com/v1/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  deepseek: "https://api.deepseek.com/v1/chat/completions",
  sambanova: "https://api.sambanova.ai/v1/chat/completions",
  xai: "https://api.x.ai/v1/chat/completions",
  mistral: "https://api.mistral.ai/v1/chat/completions",
  moonshot: "https://api.moonshot.ai/v1/chat/completions",
  kimi: "https://api.moonshot.ai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  together: "https://api.together.xyz/v1/chat/completions",
  cerebras: "https://api.cerebras.ai/v1/chat/completions",
};

function parseJSON(value) {
  if (!value || typeof value !== "string") return null;
  if (value.startsWith("ENC:") || value.startsWith("VAULT:")) return null;
  try {
    return JSON.parse(value);
  } catch (_) {
    return null;
  }
}

function readStoredSettings() {
  for (const key of API_STORAGE_KEYS) {
    const parsed = parseJSON(localStorage.getItem(key));
    if (parsed) return parsed;
  }
  return {};
}

function normProvider(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function resolveTextProvider(settings) {
  const active = settings.activeTextProvider || "paid";
  if (active === "free" && settings.freeTextApi) return normProvider(settings.freeTextApi);
  if (active === "websim") return "websim";
  return normProvider(settings.paidTextApi || settings.provider || "openai");
}

function resolveTextKey(settings, provider) {
  if (provider === "openai") {
    return settings.paidTextApiKey || settings.openaiApiKey || settings.openai?.apiKey || "";
  }
  if (provider === "groq") return settings.groqApiKey || settings.groq?.apiKey || settings.paidTextApiKey || "";
  if (provider === "deepseek") return settings.deepseekApiKey || settings.deepseek?.apiKey || settings.paidTextApiKey || "";
  if (provider === "anthropic") return settings.anthropicApiKey || settings.anthropic?.apiKey || settings.paidTextApiKey || "";
  if (provider === "sambanova") return settings.sambanovaApiKey || settings.sambanova?.apiKey || settings.paidTextApiKey || "";
  return settings.paidTextApiKey || settings.freeTextApiKey || "";
}

function resolveTextModel(settings, provider) {
  if (provider === "openai") return settings.openaiTextModel || settings.openai?.model || "gpt-4o-mini";
  if (provider === "anthropic") return settings.anthropicModel || settings.anthropic?.model || "claude-sonnet-4-20250514";
  if (provider === "groq") return settings.groqModel || settings.groq?.model || "llama-3.1-70b-versatile";
  if (provider === "deepseek") return settings.deepseekCloudModel || settings.deepseek?.model || "deepseek-v3";
  if (provider === "sambanova") return settings.sambanovaModel || settings.sambanova?.model || "Meta-Llama-3.1-8B-Instruct";
  if (provider === "ollama") return settings.ollamaModel || settings.ollama?.model || "llama3.1:8b";
  return settings.openaiTextModel || "gpt-4o-mini";
}

function resolveProxyUrl() {
  return localStorage.getItem("smart-ai-proxy-url") || "/api/ai-proxy";
}

function shouldUseProxy(hasKey) {
  if (localStorage.getItem("smart-ai-use-proxy") === "true") return true;
  if (localStorage.getItem("smart-ai-use-proxy") === "false") return false;
  return !hasKey && location.protocol !== "file:";
}

const API_KEY_SECRET = "Sm\u0394rt2025!ApiKey#Secure";

function xorCipher(text, key) {
  let result = "";
  for (let i = 0; i < text.length; i += 1) {
    result += String.fromCharCode(
      text.charCodeAt(i) ^ key.charCodeAt(i % key.length),
    );
  }
  return result;
}

// API keys are stored XOR-encrypted (ENC: prefix) by api-settings.html. The
// editor must decrypt them before a direct BYOG request, exactly like the
// clipboard manager and the other widgets apps do.
function decryptApiKey(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (!/^ENC:/i.test(raw)) return raw;
  try {
    const base64 = raw.slice(4);
    const xored = decodeURIComponent(escape(atob(base64)));
    const plain = xorCipher(xored, API_KEY_SECRET);
    return /^ENC:/i.test(plain) ? "" : plain;
  } catch (_) {
    return "";
  }
}

function bridgeRef() {
  return (
    (typeof window !== "undefined" && window.SmartApiSettingsBridge) ||
    (typeof globalThis !== "undefined" && globalThis.SmartApiSettingsBridge) ||
    null
  );
}
function bridgedTextConfig() {
  const bridge = bridgeRef();
  if (!bridge || typeof bridge.getTextConfig !== "function") return null;
  let textConfig;
  try {
    textConfig = bridge.getTextConfig();
  } catch (_) {
    return null;
  }
  if (!textConfig) return null;
  const provider = normProvider(textConfig.provider);
  const mode = textConfig.mode || (textConfig.apiKey ? "byog" : "");
  if (!provider && mode !== "proxy") return null;
  let settings = {};
  try {
    settings = bridge.getSettings?.() || {};
  } catch (_) {
    settings = {};
  }
  return {
    source: "bridge",
    provider,
    model: textConfig.model || resolveTextModel(settings, provider),
    key: decryptApiKey(textConfig.apiKey || ""),
    local: provider === "ollama",
    mode,
    useProxy: mode === "proxy",
    configured: Boolean(textConfig.configured),
    proxyTokenPresent: Boolean(textConfig.proxyTokenPresent),
    proxyUrl: resolveProxyUrl(),
    ollamaHost: settings.ollamaHost || settings.ollama?.host || "http://localhost:11434",
  };
}

export function getSmartTextAIConfig() {
  const bridged = bridgedTextConfig();
  if (bridged) return bridged;
  const settings = readStoredSettings();
  const provider = resolveTextProvider(settings);
  const model = resolveTextModel(settings, provider);
  const key = decryptApiKey(resolveTextKey(settings, provider));
  const local = provider === "ollama";
  return {
    source: "legacy",
    provider,
    model,
    key,
    local,
    mode: "",
    proxyUrl: resolveProxyUrl(),
    useProxy: shouldUseProxy(Boolean(key) || local),
    ollamaHost: settings.ollamaHost || settings.ollama?.host || "http://localhost:11434",
  };
}

function buildMessages(action, code, prompt, maxCodeChars) {
  const snippet = code && code.length > maxCodeChars ? code.slice(0, maxCodeChars) : code || "";
  return {
    system: `You are a coding assistant in SmΔrt Editor. Action: ${action}. Be concise.`,
    user: prompt ? `${prompt}\n\nCode:\n\`\`\`\n${snippet}\n\`\`\`` : `${action} this code:\n\`\`\`\n${snippet}\n\`\`\``,
  };
}

async function requestProxy(config, payload) {
  const response = await fetch(config.proxyUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: config.provider,
      model: config.model,
      system: payload.system,
      messages: [{ role: "user", content: payload.user }],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Proxy failed (${response.status})`);
  return data.text || "⚠ No AI response";
}

async function requestOpenAILike(config, payload) {
  const response = await fetch(OPENAI_LIKE[config.provider], {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.key}`,
    },
    body: JSON.stringify({
      model: config.model,
      [config.provider === "openai" ? "max_completion_tokens" : "max_tokens"]: MAX_OUTPUT_TOKENS,
      messages: [
        { role: "system", content: payload.system },
        { role: "user", content: payload.user },
      ],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (data.error) throw new Error(data.error.message || data.error);
  return data.choices?.[0]?.message?.content || "⚠ No AI response";
}

async function requestAnthropic(config, payload) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.key,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: MAX_OUTPUT_TOKENS,
      system: payload.system,
      messages: [{ role: "user", content: payload.user }],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (data.error) throw new Error(data.error.message || data.error);
  return data.content?.[0]?.text || "⚠ No AI response";
}

async function requestOllama(config, payload) {
  const response = await fetch(`${config.ollamaHost.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.model,
      stream: false,
      messages: [
        { role: "system", content: payload.system },
        { role: "user", content: payload.user },
      ],
    }),
  });
  const data = await response.json().catch(() => ({}));
  return data.message?.content || "⚠ No Ollama response";
}

async function requestBridgeProxy(config, payload) {
  const bridge = bridgeRef();
  const isMoonshot = config.provider === "moonshot" || config.provider === "kimi";
  const supported = isMoonshot || config.provider === "openai";
  if (!bridge || typeof bridge.proxyUrl !== "function" || !supported) {
    // The secure proxy session only brokers OpenAI/Kimi for the editor.
    // Fall back to a BYOG key when one is available for this provider.
    if (config.key) {
      if (config.provider === "anthropic") return requestAnthropic(config, payload);
      if (OPENAI_LIKE[config.provider]) return requestOpenAILike(config, payload);
    }
    return (
      "⚠ Secure proxy brokers OpenAI/Kimi for the editor. Add a BYOG key for " +
      (config.provider || "this provider") +
      " in API Settings."
    );
  }
  const endpoint = bridge.proxyUrl(
    isMoonshot ? "/api/moonshot-chat" : "/api/openai-chat",
  );
  const headers = bridge.proxyHeaders({ "Content-Type": "application/json" });
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: "system", content: payload.system },
        { role: "user", content: payload.user },
      ],
      ...(isMoonshot ? { max_tokens: MAX_OUTPUT_TOKENS } : { max_completion_tokens: MAX_OUTPUT_TOKENS }),
    }),
  });
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `${isMoonshot ? "moonshot" : "openai"} proxy failed (${response.status}) ${errorText}`.trim(),
    );
  }
  const data = await response.json().catch(() => ({}));
  return data.choices?.[0]?.message?.content || "⚠ No AI response";
}

export async function runSmartTextAI({ action, code, prompt, maxCodeChars = 4000 }) {
  const config = getSmartTextAIConfig();
  if (config.provider === "websim") return "⚠ WebSim provider is not available from standalone SmΔrt Editor.";
  const payload = buildMessages(action, code, prompt, maxCodeChars);
  try {
    if (config.useProxy) {
      if (config.source === "bridge") return await requestBridgeProxy(config, payload);
      return await requestProxy(config, payload);
    }
    if (config.local) return await requestOllama(config, payload);
    if (!config.key) return "⚠ No AI key. Open API Settings or enable the Secure Proxy.";
    if (config.provider === "anthropic") return await requestAnthropic(config, payload);
    if (OPENAI_LIKE[config.provider]) return await requestOpenAILike(config, payload);
    return "⚠ Unsupported text provider: " + config.provider;
  } catch (error) {
    return "⚠ AI failed: " + error.message;
  }
}
