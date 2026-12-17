export const ELEVENLABS_TTS_MODELS = Object.freeze([
  Object.freeze({
    id: "eleven_v3",
    label: "Eleven v3",
    supportsAudioTags: true,
    default: true,
    note: "Best for expressive tags and emotional delivery.",
  }),
  Object.freeze({
    id: "eleven_multilingual_v2",
    label: "Multilingual v2",
    supportsAudioTags: false,
    note: "Stable multilingual fallback; v3 audio tags are not targeted here.",
  }),
]);

export const ELEVENLABS_TTS_TAG_GROUPS = Object.freeze([
  Object.freeze({
    id: "voice-emotion",
    label: "Voice / emotion",
    tags: Object.freeze([
      "[laughs]",
      "[laughs harder]",
      "[starts laughing]",
      "[wheezing]",
      "[whispers]",
      "[sighs]",
      "[exhales]",
      "[sarcastic]",
      "[curious]",
      "[excited]",
      "[crying]",
      "[snorts]",
      "[mischievously]",
    ]),
  }),
  Object.freeze({
    id: "sound-effect",
    label: "Sound / effect",
    tags: Object.freeze(["[applause]", "[clapping]", "[swallows]", "[gulps]"]),
  }),
  Object.freeze({
    id: "special",
    label: "Special",
    tags: Object.freeze([
      "[strong French accent]",
      "[strong Belgian French accent]",
      "[strong English accent]",
      "[sings]",
      "[woo]",
    ]),
  }),
  Object.freeze({
    id: "punctuation",
    label: "Punctuation / emphasis",
    tags: Object.freeze(["…", "—", "VERY", '"..."']),
  }),
]);

export const ELEVENLABS_EXPRESSIVE_PRESETS = Object.freeze([
  Object.freeze({ id: "whisper", label: "Whisper reveal", prefix: "[whispers] " }),
  Object.freeze({ id: "sad", label: "Sad", prefix: "[sighs] " }),
  Object.freeze({ id: "excited", label: "Excited", prefix: "[excited] ", suffix: "!" }),
  Object.freeze({ id: "sarcastic", label: "Sarcastic", prefix: "[sarcastic] " }),
  Object.freeze({
    id: "french-accent",
    label: "French accent",
    prefix: "[strong French accent] ",
  }),
]);

export const DEFAULT_ELEVENLABS_TTS_MODEL_ID = "eleven_v3";

export const ELEVENLABS_RECOGNIZED_AUDIO_TAGS = Object.freeze(
  ELEVENLABS_TTS_TAG_GROUPS.filter((group) => group.id !== "punctuation")
    .flatMap((group) => group.tags)
    .filter((tag) => /^\[[^\]]+\]$/.test(tag)),
);

export function isElevenLabsTtsModelId(value) {
  return ELEVENLABS_TTS_MODELS.some((model) => model.id === value);
}

export function normalizeElevenLabsTtsModelId(value) {
  return isElevenLabsTtsModelId(value)
    ? value
    : DEFAULT_ELEVENLABS_TTS_MODEL_ID;
}

export function stripRecognizedElevenLabsAudioTags(value) {
  let result = String(value ?? "");
  for (const tag of ELEVENLABS_RECOGNIZED_AUDIO_TAGS) {
    result = result.split(tag).join("");
  }
  return result.replace(/[ \t]{2,}/g, " ").replace(/ *\n */g, "\n").trim();
}

export function getElevenLabsStabilityLabel(value) {
  const numeric = Math.max(0, Math.min(1, Number(value) || 0));
  if (numeric < 0.34) return "Creative";
  if (numeric < 0.67) return "Natural";
  return "Robust";
}

export function insertTextAtSelection(
  text,
  insertion,
  selectionStart,
  selectionEnd = selectionStart,
) {
  const source = String(text ?? "");
  const value = String(insertion ?? "");
  const start = Math.max(
    0,
    Math.min(source.length, Number(selectionStart) || 0),
  );
  const end = Math.max(
    start,
    Math.min(source.length, Number(selectionEnd) || start),
  );
  return Object.freeze({
    value: `${source.slice(0, start)}${value}${source.slice(end)}`,
    selectionStart: start + value.length,
    selectionEnd: start + value.length,
  });
}

/**
 * Pure UI capability resolver. Pass either normalized TTS settings or the
 * corresponding API Settings fields. A saved ElevenLabs model by itself never
 * activates ElevenLabs controls.
 */
export function resolveElevenLabsCapabilities(settings = {}) {
  const tts = settings.tts && typeof settings.tts === "object"
    ? { ...settings, ...settings.tts }
    : settings;
  const provider = String(tts.provider || "browser").toLowerCase();
  const proxyProvider = String(
    tts.proxyTtsProvider ||
      tts.proxyProvider ||
      settings.proxyTtsProvider ||
      "",
  ).toLowerCase();
  const isProxy = provider === "proxy";
  const isElevenLabsTts =
    provider === "elevenlabs" ||
    (isProxy && proxyProvider === "elevenlabs");
  const selectedModelId = normalizeElevenLabsTtsModelId(
    tts.model ||
      tts.modelId ||
      settings.elevenlabsTtsModelId ||
      settings.elevenlabsModel,
  );
  const isElevenV3 =
    isElevenLabsTts && selectedModelId === DEFAULT_ELEVENLABS_TTS_MODEL_ID;
  const providerMode = String(
    settings.providerMode || (isProxy ? "proxy" : provider),
  ).toLowerCase();
  const proxyToken = String(
    settings.proxyToken || settings.smrtProxyToken || "",
  ).trim();
  const proxyBaseUrl = String(
    settings.proxyBaseUrl || settings.baseUrl || "",
  ).trim();
  const proxyConfigured =
    settings.soundEffectsProxyAvailable === true ||
    (providerMode === "proxy" && Boolean(proxyToken) && Boolean(proxyBaseUrl));
  const canUseSoundEffects =
    settings.soundEffectsProxyAvailable === false ? false : proxyConfigured;

  let providerLabel = "Browser TTS";
  if (isElevenLabsTts) {
    providerLabel = isProxy
      ? selectedModelId === "eleven_v3"
        ? "ElevenLabs v3 TTS · Secure Proxy"
        : "ElevenLabs Multilingual v2 · Secure Proxy"
      : selectedModelId === "eleven_v3"
        ? "ElevenLabs v3 TTS"
        : "ElevenLabs Multilingual v2";
  } else if (isProxy) {
    providerLabel = proxyProvider === "openai-tts"
      ? "OpenAI TTS · Secure Proxy"
      : "Secure Proxy TTS";
  } else if (provider === "openai" || provider === "openai-tts") {
    providerLabel = "OpenAI TTS";
  }

  let disabledReason = "";
  if (!isElevenLabsTts) {
    disabledReason = "The active TTS provider is not ElevenLabs.";
  } else if (!isElevenV3) {
    disabledReason = "Audio tags are available only with Eleven v3.";
  } else if (isProxy && !proxyToken) {
    disabledReason = "Unlock API Settings to use the secure TTS proxy.";
  }

  return Object.freeze({
    isElevenLabsTts,
    selectedModelId,
    isElevenV3,
    supportsAudioTags: isElevenV3,
    canUseSoundEffects,
    providerLabel,
    disabledReason,
  });
}
