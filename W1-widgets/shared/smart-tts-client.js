import {
  resolveElevenLabsCapabilities,
} from "./elevenlabs-tts-tags.js";

const STORAGE_KEYS = [
  "smartApiSettings",
  "smdeltartApiSettings",
  "cadAiApiSettings",
  "smart-api-settings",
];

let activeAudio = null;
let activeAudioUrl = "";

function parseSettings(value) {
  if (!value || typeof value !== "string") return null;
  try {
    return JSON.parse(value);
  } catch (_) {
    return null;
  }
}

export function readSharedApiSettings() {
  const bridged = globalThis.SmartApiSettingsBridge?.getSettings?.();
  if (bridged && typeof bridged === "object") return bridged;
  const merged = {};
  for (const key of STORAGE_KEYS) {
    const settings = parseSettings(globalThis.localStorage?.getItem(key));
    if (settings) Object.assign(merged, settings);
  }
  const sessionSettings = parseSettings(
    globalThis.sessionStorage?.getItem("cadAiApiSettings"),
  );
  if (sessionSettings) Object.assign(merged, sessionSettings);
  return merged;
}

export function getSharedTtsConfig() {
  const settings = readSharedApiSettings();
  const normalized = settings.normalized || {};
  const normalizedTts = normalized.tts || {};
  const providerMode =
    normalized.providerMode ||
    settings.providerMode ||
    (settings.proxyMode ? "proxy" : "browser");
  const provider =
    providerMode === "proxy"
      ? "proxy"
      : normalizedTts.provider ||
        settings.externalTtsApi ||
        settings.tts?.provider ||
        "browser";
  const proxyTtsProvider =
    normalizedTts.provider === "elevenlabs" ||
    settings.proxyTtsProvider === "elevenlabs"
      ? "elevenlabs"
      : "openai-tts";
  const model =
    proxyTtsProvider === "elevenlabs"
      ? localStorage.getItem("elevenlabsTtsModelId") ||
        settings.elevenlabsTtsModelId ||
        settings.elevenlabsModel ||
        normalizedTts.model ||
        "eleven_v3"
      : settings.openaiTtsModel ||
        normalizedTts.model ||
        "gpt-4o-mini-tts";
  const proxyBaseUrl = String(
    normalized.proxyBaseUrl ||
      settings.proxyBaseUrl ||
      (location.hostname === "widgets.smdeltart.com"
        ? "https://api-caddeltai.vercel.app"
        : location.origin),
  ).replace(/\/$/, "");
  const config = {
    provider,
    providerMode,
    proxyTtsProvider,
    model,
    voice:
      proxyTtsProvider === "elevenlabs"
        ? "server-default"
        : settings.openaiTtsVoice || normalizedTts.voice || "nova",
    proxyBaseUrl,
    proxyToken: String(settings.smrtProxyToken || ""),
    outputFormat: settings.elevenLabsOutputFormat || "mp3_44100_128",
    stability: settings.elevenLabsStability ?? 0.5,
    similarityBoost: settings.elevenLabsSimilarityBoost ?? 0.75,
    style: settings.elevenLabsStyle ?? 0,
    speakerBoost: settings.elevenLabsSpeakerBoost !== false,
  };
  return {
    ...config,
    capabilities: resolveElevenLabsCapabilities(config),
  };
}

function proxyHeaders(config) {
  const headers = { "Content-Type": "application/json" };
  if (config.proxyToken) {
    headers["x-smrt-token"] = config.proxyToken;
  }
  return headers;
}

function browserSpeak(text) {
  return new Promise((resolve, reject) => {
    if (!("speechSynthesis" in window)) {
      reject(new Error("Browser speech synthesis is unavailable"));
      return;
    }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.onend = () => resolve({ blob: null, source: "browser" });
    utterance.onerror = (event) =>
      reject(new Error(event.error || "Browser speech failed"));
    speechSynthesis.speak(utterance);
  });
}

async function playBlob(blob) {
  stopSharedTts();
  activeAudioUrl = URL.createObjectURL(blob);
  activeAudio = new Audio(activeAudioUrl);
  activeAudio.addEventListener(
    "ended",
    () => {
      URL.revokeObjectURL(activeAudioUrl);
      activeAudioUrl = "";
      activeAudio = null;
    },
    { once: true },
  );
  await activeAudio.play();
}

export async function speakSharedText(text, overrides = {}) {
  const value = String(text || "").trim();
  if (!value) return { blob: null, source: "none" };
  const config = { ...getSharedTtsConfig(), ...overrides };
  if (config.provider !== "proxy") return browserSpeak(value);

  const elevenLabs = config.proxyTtsProvider === "elevenlabs";
  const endpoint = elevenLabs ? "/api/elevenlabs-tts" : "/api/openai-tts";
  const body = elevenLabs
    ? {
        text: value,
        voiceAlias: "server-default",
        modelId: config.model,
        outputFormat: config.outputFormat,
        voiceSettings: {
          stability: config.stability,
          similarity_boost: config.similarityBoost,
          style: config.style,
          use_speaker_boost: config.speakerBoost,
        },
      }
    : {
        text: value,
        voice: config.voice || "nova",
        model: config.model || "gpt-4o-mini-tts",
      };
  const response = await fetch(`${config.proxyBaseUrl}${endpoint}`, {
    method: "POST",
    headers: proxyHeaders(config),
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `TTS failed (${response.status})`);
  }
  const blob = await response.blob();
  if (overrides.play !== false) await playBlob(blob);
  return { blob, source: elevenLabs ? "proxy-elevenlabs" : "proxy-openai" };
}

export function stopSharedTts() {
  try {
    speechSynthesis?.cancel?.();
  } catch (_) {}
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = "";
  }
}

export function downloadTtsBlob(blob, filename = "smart-editor-speech.mp3") {
  if (!(blob instanceof Blob)) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
  return true;
}
