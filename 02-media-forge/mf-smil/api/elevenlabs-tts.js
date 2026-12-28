import {
  allowedValue,
  contentLengthWithin,
  envList,
  preparePaidRequest,
  sendJson,
} from "./_security.js";

const MODELS = [
  "eleven_multilingual_v2",
  "eleven_turbo_v2_5",
  "eleven_flash_v2_5",
];

export default async function handler(req, res) {
  if (!preparePaidRequest(req, res, ["GET", "POST"])) return;
  if (!contentLengthWithin(req, 100_000)) {
    return sendJson(res, 413, { error: "Request body too large" });
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return sendJson(res, 503, { error: "ElevenLabs is not configured" });
  }

  const defaultVoiceId = String(process.env.ELEVENLABS_VOICE_ID || "").trim();
  if (!defaultVoiceId) {
    return sendJson(res, 503, { error: "ElevenLabs voice is not configured" });
  }
  const allowedVoices = envList("ELEVENLABS_ALLOWED_VOICE_IDS", [
    defaultVoiceId,
  ]);

  if (req.method === "GET") {
    let upstream;
    try {
      upstream = await fetch("https://api.elevenlabs.io/v1/voices", {
        headers: { "xi-api-key": apiKey, Accept: "application/json" },
      });
    } catch {
      return sendJson(res, 502, { error: "ElevenLabs is temporarily unavailable" });
    }

    const data = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      return sendJson(res, upstream.status, {
        error: `ElevenLabs HTTP ${upstream.status}`,
      });
    }
    const voices = Array.isArray(data?.voices)
      ? data.voices
          .filter((voice) => allowedVoices.includes(voice.voice_id))
          .map((voice) => ({
            voice_id: voice.voice_id,
            name: voice.name,
            category: voice.category || "",
          }))
      : [];
    return sendJson(res, 200, { voices, defaultVoiceId, source: "server-env" });
  }

  const body = req.body || {};
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 5_000) {
    return sendJson(res, 400, { error: "TTS text is missing or too long" });
  }

  // Browser-stored voice IDs can be stale or belong to another deployment.
  // Keep the server allowlist authoritative and safely use its configured
  // default instead of failing the request and triggering browser TTS.
  const requestedVoiceId =
    typeof body.voiceId === "string" ? body.voiceId.trim() : "";
  const requestedVoiceAllowed =
    requestedVoiceId && allowedVoices.includes(requestedVoiceId);
  const voiceId = requestedVoiceAllowed ? requestedVoiceId : defaultVoiceId;
  const modelId = allowedValue(
    body.model_id,
    "eleven_multilingual_v2",
    envList("ELEVENLABS_MODELS", MODELS),
  );
  if (!modelId) {
    return sendJson(res, 400, { error: "ElevenLabs model not allowed" });
  }

  const settings = body.voice_settings || {};
  const clamp = (value, fallback) =>
    Math.min(1, Math.max(0, Number.isFinite(Number(value)) ? Number(value) : fallback));

  let upstream;
  try {
    upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          Accept: "audio/mpeg",
          "Content-Type": "application/json",
          "xi-api-key": apiKey,
        },
        body: JSON.stringify({
          text,
          model_id: modelId,
          voice_settings: {
            stability: clamp(settings.stability, 0.5),
            similarity_boost: clamp(settings.similarity_boost, 0.75),
            style: clamp(settings.style, 0),
            use_speaker_boost: settings.use_speaker_boost !== false,
          },
        }),
      },
    );
  } catch {
    return sendJson(res, 502, { error: "ElevenLabs is temporarily unavailable" });
  }

  if (!upstream.ok) {
    return sendJson(res, upstream.status, {
      error: `ElevenLabs HTTP ${upstream.status}`,
    });
  }

  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "X-Smrt-Voice-Selection",
    requestedVoiceAllowed ? "requested-or-default" : "server-default-fallback",
  );
  return res.status(200).end(Buffer.from(await upstream.arrayBuffer()));
}
