import {
  allowedValue,
  contentLengthWithin,
  envList,
  preparePaidRequest,
  sendJson,
} from "./_security.js";

const MODELS = [
  "gpt-4o-mini-transcribe",
  "gpt-4o-transcribe",
  "gpt-4o-transcribe-diarize",
  "whisper-1",
];
const MIME_TYPES = [
  "audio/webm",
  "audio/mpeg",
  "audio/mp4",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
];

export default async function handler(req, res) {
  if (!preparePaidRequest(req, res, ["POST"])) return;
  if (!contentLengthWithin(req, 36_000_000)) {
    return sendJson(res, 413, { error: "Audio request too large" });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return sendJson(res, 503, { error: "OpenAI is not configured" });

  const body = req.body || {};
  const audioBase64 =
    typeof body.audioBase64 === "string" ? body.audioBase64 : "";
  if (!audioBase64 || audioBase64.length > 34_000_000) {
    return sendJson(res, 400, { error: "Audio payload is missing or too large" });
  }

  const model = allowedValue(
    body.model,
    "gpt-4o-mini-transcribe",
    envList("OPENAI_STT_MODELS", MODELS),
  );
  const mimeType = allowedValue(body.mimeType, "audio/webm", MIME_TYPES);
  if (!model || !mimeType) {
    return sendJson(res, 400, { error: "Audio configuration not allowed" });
  }

  let buffer;
  try {
    buffer = Buffer.from(audioBase64, "base64");
  } catch {
    return sendJson(res, 400, { error: "Invalid audio payload" });
  }
  if (!buffer.length || buffer.length > 25_000_000) {
    return sendJson(res, 413, { error: "Decoded audio exceeds 25 MB" });
  }

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), "audio-upload");
  form.append("model", model);

  let upstream;
  try {
    upstream = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
  } catch {
    return sendJson(res, 502, { error: "OpenAI is temporarily unavailable" });
  }

  const data = await upstream.json().catch(() => null);
  if (!upstream.ok) {
    return sendJson(res, upstream.status, {
      error: data?.error?.message || `OpenAI HTTP ${upstream.status}`,
    });
  }
  return sendJson(res, 200, { text: data?.text || "" });
}
