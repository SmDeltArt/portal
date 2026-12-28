export const RECORDING_MIME_CANDIDATES = Object.freeze({
  webm: Object.freeze([
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ]),
  mp4: Object.freeze([
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=h264,aac",
    "video/mp4;codecs=avc1.42E01E",
    "video/mp4",
  ]),
});

export const AUDIO_MIME_CANDIDATES = Object.freeze({
  webm: Object.freeze(["audio/webm;codecs=opus", "audio/webm"]),
  mp4: Object.freeze(["audio/mp4;codecs=mp4a.40.2", "audio/mp4"]),
  wav: Object.freeze(["audio/wav", "audio/x-wav"]),
});

const MIME_OUTPUT = Object.freeze({
  "video/webm": Object.freeze({ extension: "webm", codecLabel: "WebM" }),
  "video/mp4": Object.freeze({ extension: "mp4", codecLabel: "MP4" }),
  "audio/webm": Object.freeze({ extension: "webm", codecLabel: "WebM audio" }),
  "audio/mp4": Object.freeze({ extension: "m4a", codecLabel: "MPEG-4 audio" }),
  "audio/mpeg": Object.freeze({ extension: "mp3", codecLabel: "MP3" }),
  "audio/ogg": Object.freeze({ extension: "ogg", codecLabel: "Ogg audio" }),
  "audio/wav": Object.freeze({ extension: "wav", codecLabel: "WAV" }),
  "audio/x-wav": Object.freeze({ extension: "wav", codecLabel: "WAV" }),
  "application/octet-stream": Object.freeze({ extension: "bin", codecLabel: "Browser default" }),
});

export function normalizeRequestedRecordingFormat(value) {
  return String(value || "").toLowerCase() === "mp4" ? "mp4" : "webm";
}

export function inspectRecordingCapabilities(MediaRecorderClass = globalThis.MediaRecorder) {
  const supports = typeof MediaRecorderClass?.isTypeSupported === "function";
  return Object.freeze(Object.fromEntries(Object.entries(RECORDING_MIME_CANDIDATES).map(([format, candidates]) => {
    const results = candidates.map((mimeType) => Object.freeze({
      mimeType,
      supported: supports ? Boolean(MediaRecorderClass.isTypeSupported(mimeType)) : false,
    }));
    return [format, Object.freeze(results)];
  })));
}

export function isDirectRecordingFormatAvailable(format, MediaRecorderClass = globalThis.MediaRecorder) {
  return inspectRecordingCapabilities(MediaRecorderClass)[normalizeRequestedRecordingFormat(format)]
    .some((candidate) => candidate.supported);
}

export function createMediaRecorderWithFormat(stream, options = {}) {
  const MediaRecorderClass = options.MediaRecorderClass || globalThis.MediaRecorder;
  if (!MediaRecorderClass) throw new Error("MediaRecorder is unavailable");
  const requestedFormat = normalizeRequestedRecordingFormat(options.requestedFormat);
  const capabilities = inspectRecordingCapabilities(MediaRecorderClass);
  const order = requestedFormat === "mp4" ? ["mp4", "webm"] : ["webm", "mp4"];
  const bitrates = {};
  if (options.videoBitsPerSecond) bitrates.videoBitsPerSecond = options.videoBitsPerSecond;
  if (options.audioBitsPerSecond) bitrates.audioBitsPerSecond = options.audioBitsPerSecond;

  for (const format of order) {
    for (const candidate of capabilities[format].filter((item) => item.supported)) {
      try {
        return Object.freeze({
          mediaRecorder: new MediaRecorderClass(stream, { ...bitrates, mimeType: candidate.mimeType }),
          requestedFormat,
          chosenMimeType: candidate.mimeType,
          fellBack: format !== requestedFormat,
          capabilities,
        });
      } catch (_) {
        // A browser can reject a MIME it reported as supported; try the next candidate.
      }
    }
  }

  return Object.freeze({
    mediaRecorder: new MediaRecorderClass(stream, bitrates),
    requestedFormat,
    chosenMimeType: "",
    fellBack: false,
    capabilities,
  });
}

export function createAudioMediaRecorderWithFormat(stream, options = {}) {
  const MediaRecorderClass = options.MediaRecorderClass || globalThis.MediaRecorder;
  if (!MediaRecorderClass) throw new Error("MediaRecorder is unavailable");
  const requestedFormat = ["webm", "mp4", "wav"].includes(options.requestedFormat)
    ? options.requestedFormat
    : "webm";
  const supports = typeof MediaRecorderClass.isTypeSupported === "function";
  const candidates = [...AUDIO_MIME_CANDIDATES[requestedFormat], ...AUDIO_MIME_CANDIDATES.webm];
  const audioBitsPerSecond = options.audioBitsPerSecond;
  for (const mimeType of [...new Set(candidates)]) {
    if (supports && !MediaRecorderClass.isTypeSupported(mimeType)) continue;
    try {
      return Object.freeze({
        mediaRecorder: new MediaRecorderClass(stream, { ...(audioBitsPerSecond ? { audioBitsPerSecond } : {}), mimeType }),
        requestedFormat,
        chosenMimeType: mimeType,
        fellBack: !mimeType.startsWith(`audio/${requestedFormat}`),
      });
    } catch (_) {}
  }
  return Object.freeze({
    mediaRecorder: new MediaRecorderClass(stream, audioBitsPerSecond ? { audioBitsPerSecond } : {}),
    requestedFormat,
    chosenMimeType: "",
    fellBack: false,
  });
}

export function normalizeMimeType(value) {
  const raw = String(value || "").trim().toLowerCase();
  const base = raw.split(";", 1)[0].trim();
  return MIME_OUTPUT[base] ? base : "application/octet-stream";
}

export function resolveAuthoritativeMimeType({ mediaRecorder, chunks = [], chosenMimeType = "" } = {}) {
  return normalizeMimeType(
    mediaRecorder?.mimeType || chunks.find((chunk) => chunk?.type)?.type || chosenMimeType,
  );
}

export function getOutputForMimeType(mimeType) {
  const normalized = normalizeMimeType(mimeType);
  return Object.freeze({ mimeType: normalized, ...MIME_OUTPUT[normalized] });
}

export function createRecordingResult({
  chunks = [], mediaRecorder, chosenMimeType = "", width = 0, height = 0,
  frameRate = 0, durationMs = 0, sourceMode = "unknown", createdAt = new Date().toISOString(),
} = {}) {
  const output = getOutputForMimeType(resolveAuthoritativeMimeType({ mediaRecorder, chunks, chosenMimeType }));
  const blob = new Blob(chunks, { type: output.mimeType });
  return Object.freeze({
    blob,
    mimeType: output.mimeType,
    extension: output.extension,
    codecLabel: output.codecLabel,
    width: Math.max(0, Math.round(Number(width) || 0)),
    height: Math.max(0, Math.round(Number(height) || 0)),
    frameRate: Math.max(0, Number(frameRate) || 0),
    durationMs: Math.max(0, Math.round(Number(durationMs) || 0)),
    sourceMode,
    createdAt,
  });
}

export function migrateLegacyRecordingFormat(storage = globalThis.localStorage) {
  if (!storage || String(storage.getItem("recording_format") || "").toLowerCase() !== "avi") return false;
  storage.setItem("recording_format", "webm");
  storage.setItem("recording_format_avi_migrated", "1");
  return true;
}

export function configureRecordingFormatSelect(select, { storage = globalThis.localStorage, MediaRecorderClass = globalThis.MediaRecorder } = {}) {
  const migrated = migrateLegacyRecordingFormat(storage);
  if (!select) return Object.freeze({ migrated, mp4Available: false });
  const mp4Available = isDirectRecordingFormatAvailable("mp4", MediaRecorderClass);
  const mp4Option = [...select.options].find((option) => option.value === "mp4");
  if (mp4Option) {
    mp4Option.disabled = !mp4Available;
    mp4Option.hidden = !mp4Available;
    mp4Option.textContent = mp4Available ? "MP4" : "MP4 unavailable in this browser";
  }
  const stored = normalizeRequestedRecordingFormat(storage?.getItem("recording_format") || select.value);
  select.value = stored === "mp4" && !mp4Available ? "webm" : stored;
  storage?.setItem("recording_format", select.value);
  return Object.freeze({ migrated, mp4Available });
}
