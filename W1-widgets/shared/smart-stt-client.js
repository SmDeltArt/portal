import { readSharedApiSettings } from "./smart-tts-client.js";

function currentSettings() {
  return globalThis.SmartApiSettingsBridge?.getSettings?.() || readSharedApiSettings();
}

function defaultOrigin() {
  return String(globalThis.location?.origin || "").replace(/\/$/, "");
}

export function getSharedSttConfig(settings = currentSettings()) {
  const normalized = settings.normalized || {};
  const normalizedStt = normalized.stt || {};
  const providerMode =
    normalized.providerMode ||
    settings.providerMode ||
    (settings.proxyMode ? "proxy" : "browser");
  const provider = normalizedStt.provider || settings.proxySttProvider || "openai";
  const bridgeProxy = globalThis.SmartApiSettingsBridge?.getProxyConfig?.(settings);
  const proxyBaseUrl = String(
    bridgeProxy?.baseUrl || normalized.proxyBaseUrl || settings.proxyBaseUrl || defaultOrigin(),
  ).replace(/\/$/, "");

  return {
    providerMode,
    provider,
    model:
      normalizedStt.model ||
      settings.openaiSttModel ||
      settings.sttModel ||
      "gpt-4o-mini-transcribe",
    language:
      normalizedStt.language || settings.sttLanguage || settings.language || "",
    proxyBaseUrl,
    proxyToken: String(bridgeProxy?.token || settings.smrtProxyToken || ""),
  };
}

export async function transcribeSharedAudio(blob, overrides = {}) {
  if (!(blob instanceof Blob) || !blob.size) throw new Error("Recorded audio is empty");
  const config = { ...getSharedSttConfig(), ...overrides };
  if (config.providerMode !== "proxy") {
    throw new Error("Secure proxy STT is not active in API Settings");
  }

  const form = new FormData();
  const extension = blob.type.includes("ogg") ? "ogg" : "webm";
  form.append("file", blob, `smart-editor-dictation.${extension}`);
  form.append("model", config.model || "gpt-4o-mini-transcribe");
  if (config.language) form.append("language", config.language);

  const headers = {};
  if (config.proxyToken) headers["x-smrt-token"] = config.proxyToken;
  const fetchImpl = overrides.fetchImpl || globalThis.fetch;
  const response = await fetchImpl(`${config.proxyBaseUrl}/api/openai-stt`, {
    method: "POST",
    headers,
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `STT failed (${response.status})`);
  }
  const text = String(data.text || "").trim();
  if (!text) throw new Error("STT returned no text");
  return { text, source: "proxy-openai-stt", model: config.model };
}

