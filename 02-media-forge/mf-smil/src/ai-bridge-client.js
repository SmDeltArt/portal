import {
  getProxyToken,
  apiUrl,
  getBridgedModels,
} from './api-settings-bridge.js';
import { SMART_AI_MODELS as LOCAL_MODELS } from './smart-ai-models.local.js';

let SMART_AI_MODELS = { ...LOCAL_MODELS };

try {
  const mod = await import('../../../src/smart-ai-models.js');
  SMART_AI_MODELS = { ...SMART_AI_MODELS, ...(mod.SMART_AI_MODELS || {}) };
} catch {
  console.warn('[AI] Shared media/src/smart-ai-models.js not found, using local fallback');
}

if (typeof window !== 'undefined') {
  window.addEventListener('media-forge:api-settings-applied', () => {
    SMART_AI_MODELS = { ...SMART_AI_MODELS, ...getBridgedModels() };
  });
}

function authHeaders() {
  const token = getProxyToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'x-smrt-token': token } : {}),
  };
}

function activeModel(role, fallback) {
  return SMART_AI_MODELS[role]?.[0] || getBridgedModels()[role]?.[0] || fallback;
}

async function callSmartAIChat({ messages, model, temperature, json }) {
  // Websim's native chat surface handles multimodal messages and streamed
  // responses directly. Prefer it in the hosted project runtime, especially
  // for image_url vision requests.
  const websimCreate = globalThis?.websim?.chat?.completions?.create;
  if (typeof websimCreate === 'function') {
    return websimCreate({
      messages,
      ...(json ? { json: true } : {}),
    });
  }

  const response = await fetch(apiUrl('/api/openai-chat'), {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      model: model || activeModel('chat', 'gpt-4.1-mini'),
      messages,
      temperature: temperature ?? 0.4,
    }),
  });
  const bodyText = await response.text();
  let data = {};
  try {
    data = bodyText ? JSON.parse(bodyText) : {};
  } catch {
    data = { error: bodyText.slice(0, 240) || 'AI proxy returned invalid JSON' };
  }
  if (!response.ok) {
    throw new Error(data?.error || `AI proxy returned HTTP ${response.status}`);
  }
  return data;
}

function publishStatus(message) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('media-forge:ai-status', { detail: { message } }));
}

async function checkAIHealth() {
  try {
    const response = await fetch(apiUrl('/api/ai-health'), {
      method: 'GET',
      headers: { ...(getProxyToken() ? { 'x-smrt-token': getProxyToken() } : {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      publishStatus('AI proxy unavailable');
      return { ok: false, data };
    }

    const services = data?.services || {};
    const messages = [services.openai === false ? 'OpenAI proxy unavailable' : 'OpenAI proxy ready'];
    if (services.image === true || services.openaiImage === true) messages.push('Image proxy ready');
    publishStatus(messages.join(' · '));
    return { ok: services.openai !== false, data };
  } catch {
    publishStatus('AI proxy unavailable');
    return { ok: false, data: null };
  }
}

async function callSmartAIImage({ prompt, model = 'gpt-image-1', size = '1024x1024' } = {}) {
  try {
    const response = await fetch(apiUrl('/api/openai-image'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        prompt,
        model: model || activeModel('image', 'gpt-image-1'),
        size,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if ([404, 501, 502, 503].includes(response.status)) {
      publishStatus('Image proxy not available yet');
      return null;
    }
    return data;
  } catch {
    publishStatus('Image proxy not available yet');
    return null;
  }
}

export {
  getProxyToken,
  callSmartAIChat,
  callSmartAIImage,
  checkAIHealth,
  SMART_AI_MODELS,
};
