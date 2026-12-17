/**
 * media-forge/src/apiUtils.js
 * Unified AI API bridge — reads from api-settings localStorage (cadAiApiSettings).
 * Replaces all websim.* calls per WEBSIM_TO_API_AUDIT.md pattern.
 *
 * Exports:
 *   fetchImageAI(prompt, options)  → { url }
 *   fetchTextAI(system, user, options) → string
 *   readApiSettings() → object | null
 */

// ─── Settings reader ───────────────────────────────────────────────────────────

export function readApiSettings() {
  try {
    const raw =
      localStorage.getItem("mediaForgeApiSettings") ||
      localStorage.getItem("smdeltartApiSettings") ||
      localStorage.getItem("cadAiApiSettings") ||
      localStorage.getItem("ai-api-settings");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// ─── Image generation ──────────────────────────────────────────────────────────

/**
 * Generate an image using the configured provider.
 * Falls back to Pollinations (free, no CORS, supports transparency).
 * @param {string} prompt
 * @param {{ width?: number, height?: number, transparent?: boolean, model?: string }} options
 * @returns {Promise<{ url: string }>}
 */
export async function fetchImageAI(
  prompt,
  { width = 512, height = 512, transparent = true } = {},
) {
  const s = readApiSettings();

  // Determine active image provider
  const provider = _resolveImageProvider(s);
  const apiKey = _resolveImageKey(s, provider);

  if (provider === "openai" || provider === "openai-dalle") {
    return _imageOpenAI(prompt, apiKey, width, height, s);
  }
  if (provider === "stability") {
    return _imageStability(prompt, apiKey, width, height);
  }
  // Default: Pollinations (free, no key needed, supports transparency)
  return _imagePollinations(prompt, width, height);
}

function _resolveImageProvider(s) {
  if (!s) return "pollinations";
  // Respect active selection: paid > free
  if (s.activeImageProvider === "paid" && s.paidImageApi) return s.paidImageApi;
  if (s.activeImageProvider === "free" && s.freeImageApi) return s.freeImageApi;
  // Legacy: if paid key exists, try paid
  if (s.paidImageApi && (s.paidImageApiKey || "").length > 8)
    return s.paidImageApi;
  if (s.freeImageApi) return s.freeImageApi;
  return "pollinations";
}

function _resolveImageKey(s, provider) {
  if (!s) return null;
  if (s.paidImageApi === provider) return s.paidImageApiKey || null;
  if (s.freeImageApi === provider) return s.freeImageApiKey || null;
  return null;
}

async function _imagePollinations(prompt, width, height) {
  const clean = prompt
    .replace(/exactly \d+ colors?/gi, "")
    .replace(/strict color limit/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(clean)}?width=${width}&height=${height}&nologo=true&enhance=true`;
  console.log("[apiUtils] Pollinations →", url.substring(0, 100) + "…");
  return { url };
}

async function _imageOpenAI(prompt, apiKey, width, height, s) {
  if (!apiKey) {
    console.warn("[apiUtils] No OpenAI key — falling back to Pollinations");
    return _imagePollinations(prompt, width, height);
  }
  const model = (s && s.openaiImageModel) || "dall-e-3";
  // gpt-image-1 supports wider size options; dall-e-3 is limited to specific values
  const isGptImage1 = model.startsWith("gpt-image-");
  const size = isGptImage1 ? "1024x1024" : "1024x1024";
  const body = { model, prompt, n: 1, size };
  // gpt-image-1 returns b64_json by default — request URL explicitly
  if (isGptImage1) body.output_format = "png";
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.text();
    console.error("[apiUtils] OpenAI image error:", err);
    return _imagePollinations(prompt, width, height);
  }
  const data = await res.json();
  // gpt-image-1 returns b64_json; dall-e-3 returns url
  if (data.data[0].b64_json) {
    return { url: `data:image/png;base64,${data.data[0].b64_json}` };
  }
  return { url: data.data[0].url };
}

async function _imageStability(prompt, apiKey, width, height) {
  if (!apiKey) return _imagePollinations(prompt, width, height);
  const formData = new FormData();
  formData.append("prompt", prompt);
  formData.append("output_format", "png");
  const res = await fetch(
    "https://api.stability.ai/v2beta/stable-image/generate/core",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "image/*" },
      body: formData,
    },
  );
  if (!res.ok) return _imagePollinations(prompt, width, height);
  const blob = await res.blob();
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve({ url: reader.result });
    reader.readAsDataURL(blob);
  });
}

// ─── Text generation ───────────────────────────────────────────────────────────

/**
 * Generate text using the configured provider.
 * Falls back to Pollinations text API.
 * @param {string} systemPrompt
 * @param {string} userPrompt
 * @param {{ model?: string, maxTokens?: number }} options
 * @returns {Promise<string>}
 */
export async function fetchTextAI(
  systemPrompt,
  userPrompt,
  { model, maxTokens = 1024 } = {},
) {
  const s = readApiSettings();
  const provider = _resolveTextProvider(s);
  const apiKey = _resolveTextKey(s, provider);
  const resolvedModel = model || s?.openaiTextModel || "gpt-4o-mini";

  if (provider === "openai" && apiKey) {
    return _textOpenAI(
      systemPrompt,
      userPrompt,
      apiKey,
      resolvedModel,
      maxTokens,
    );
  }
  if ((provider === "groq" || provider === "deepseek") && apiKey) {
    return _textOpenAICompat(
      systemPrompt,
      userPrompt,
      apiKey,
      provider,
      resolvedModel,
      maxTokens,
    );
  }
  // Free fallback via Pollinations text
  return _textPollinations(systemPrompt, userPrompt);
}

function _resolveTextProvider(s) {
  if (!s) return "pollinations";
  if (s.activeTextProvider === "paid" && s.paidTextApi) return s.paidTextApi;
  if (s.activeTextProvider === "free" && s.freeTextApi) return s.freeTextApi;
  if (s.paidTextApi && (s.paidTextApiKey || "").length > 8)
    return s.paidTextApi;
  if (s.freeTextApi) return s.freeTextApi;
  return "pollinations";
}

function _resolveTextKey(s, provider) {
  if (!s) return null;
  if (s.paidTextApi === provider) return s.paidTextApiKey || null;
  if (s.freeTextApi === provider) return s.freeTextApiKey || null;
  return null;
}

async function _textOpenAI(system, user, apiKey, model, maxTokens) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI text error: ${res.status}`);
  const data = await res.json();
  return data.choices[0].message.content;
}

const _COMPAT_ENDPOINTS = {
  groq: "https://api.groq.com/openai/v1/chat/completions",
  deepseek: "https://api.deepseek.com/v1/chat/completions",
};

async function _textOpenAICompat(
  system,
  user,
  apiKey,
  provider,
  model,
  maxTokens,
) {
  const url = _COMPAT_ENDPOINTS[provider];
  if (!url) return _textPollinations(system, user);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) return _textPollinations(system, user);
  const data = await res.json();
  return data.choices[0].message.content;
}

async function _textPollinations(system, user) {
  const combined = system ? `${system}\n\n${user}` : user;
  const url = `https://text.pollinations.ai/${encodeURIComponent(combined)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Pollinations text error: ${res.status}`);
  return res.text();
}
