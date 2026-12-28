// Tiny Speech-to-Text adapter with Websim → fallback chain.
// Fallback 1: Browser Web Speech API (free, live-only, Chrome/Edge/WebKit).
// You can plug another HTTP-based free API later in the `fallbackHttpProvider` hook.

const STT_TIMEOUT_MS = 6000; // if Websim doesn't respond in time, we fallback
const ENCRYPTION_KEY = 'SmΔrt2025!ApiKey#Secure'; // Must match api-settings widget

/* Decrypt API key if encrypted (ENC: prefix) */
function decryptApiKey(value) {
  if (!value) return '';
  if (!value.startsWith('ENC:')) return value;
  try {
    const base64 = value.substring(4);
    const xored = decodeURIComponent(escape(atob(base64)));
    let result = '';
    for (let i = 0; i < xored.length; i++) {
      result += String.fromCharCode(xored.charCodeAt(i) ^ ENCRYPTION_KEY.charCodeAt(i % ENCRYPTION_KEY.length));
    }
    return result;
  } catch (e) {
    console.warn('⚠️ STT adapter: Failed to decrypt API key:', e);
    return value;
  }
}

function withTimeout(promise, ms = STT_TIMEOUT_MS, tag = 'op') {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`[timeout] ${tag}`)), ms);
    promise.then(v => { clearTimeout(t); resolve(v); },
                 e => { clearTimeout(t); reject(e); });
  });
}

function isWebsimHost() {
  const h = (location && location.hostname) ? location.hostname.toLowerCase() : '';
  return h.endsWith('.websim.ai') || h === 'websim.ai';
}

function hasWebsimAPI() {
  // Prefer an injected API (e.g., window.websim.speechToText)
  const w = (typeof window !== 'undefined') ? window : {};
  return !!(w.websim && typeof w.websim.speechToText === 'function')
      || !!(w.Websim && typeof w.Websim.speechToText === 'function');
}

async function tryWebsimSTT(blob, { lang = 'en' } = {}) {
  const w = (typeof window !== 'undefined') ? window : {};
  const api = (w.websim && w.websim.speechToText) || (w.Websim && w.Websim.speechToText);
  if (!api) throw new Error('no-websim-stt');

  // Many environments expect (blob|File, options) and resolve to { text }
  // Adjust if your local wrapper differs.
  const res = await withTimeout(api(blob, { lang }), STT_TIMEOUT_MS, 'websim-stt');
  if (!res) throw new Error('websim-empty');
  return typeof res === 'string' ? res : (res.text || '');
}

/* ------- Fallback A: Browser Web Speech API (live, mic-only) ------- */
// This cannot transcribe a finished Blob; it’s for *live* captions while recording.
function canUseWebSpeech() {
  const w = (typeof window !== 'undefined') ? window : {};
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

function startLiveRecognition({ lang = 'en-US', interim = true, onPartial, onFinal, onError } = {}) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) throw new Error('no-webspeech');

  const rec = new SR();
  rec.lang = lang;
  rec.interimResults = interim;
  rec.continuous = true;

  rec.onresult = (evt) => {
    for (let i = evt.resultIndex; i < evt.results.length; i++) {
      const r = evt.results[i];
      const text = r[0]?.transcript || '';
      if (r.isFinal) onFinal && onFinal(text);
      else onPartial && onPartial(text);
    }
  };
  rec.onerror = (e) => onError && onError(e);
  rec.start();

  return {
    stop: () => { try { rec.stop(); } catch {} },
    abort: () => { try { rec.abort(); } catch {} },
    recognition: rec
  };
}

/* ------- Fallback B: Widget-selected STT API ------- */
// Updated to use widget-selected speech-to-text APIs
async function tryWidgetSelectedSTT(blob, { lang = 'en' } = {}) {
  try {
    const widgetSettings = JSON.parse(localStorage.getItem('cadAiApiSettings') || '{}');
    console.log('📋 Widget STT settings:', widgetSettings);
    
    let providerConfig = null;
    
    // Decrypt API keys if encrypted (ENC: prefix)
    const paidTextApiKey = decryptApiKey(widgetSettings.paidTextApiKey || '');
    const freeTextApiKey = decryptApiKey(widgetSettings.freeTextApiKey || '');
    
    // Check for paid text APIs that support STT (like OpenAI)
    if (widgetSettings.paidTextApi && paidTextApiKey) {
      console.log('🎯 Using paid text API for STT from widget settings');
      providerConfig = createSTTProviderConfig(
        widgetSettings.paidTextApi, 
        paidTextApiKey
      );
    } else if (widgetSettings.freeTextApi && freeTextApiKey) {
      console.log('🎯 Using free text API for STT from widget settings');
      providerConfig = createSTTProviderConfig(
        widgetSettings.freeTextApi, 
        freeTextApiKey
      );
    } else {
      // Check if there are any configured voice APIs in the newer structure
      if (widgetSettings.ttsApis && widgetSettings.ttsApis.paid && widgetSettings.ttsApis.paid.key) {
        console.log('🎯 Using paid TTS API for STT from widget settings');
        const paidTtsKey = decryptApiKey(widgetSettings.ttsApis.paid.key || '');
        providerConfig = createSTTProviderConfig(
          widgetSettings.ttsApis.paid.provider, 
          paidTtsKey
        );
      } else if (widgetSettings.ttsApis && widgetSettings.ttsApis.free && widgetSettings.ttsApis.free.provider) {
        console.log('🎯 Using free TTS API for STT from widget settings');
        const freeTtsKey = decryptApiKey(widgetSettings.ttsApis.free.key || '');
        providerConfig = createSTTProviderConfig(
          widgetSettings.ttsApis.free.provider, 
          freeTtsKey
        );
      }
    }
    
    if (providerConfig) {
      // If the provider is native (like Ollama), fall back to browser speech API
      if (providerConfig.native) {
        console.log(`🔄 ${providerConfig.name} doesn't support STT, falling back to browser speech API`);
        throw new Error('native-provider-fallback');
      }
      
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), STT_TIMEOUT_MS * 2);
      
      const res = await fetch(providerConfig.endpoint, {
        method: 'POST',
        headers: providerConfig.headers(),
        body: providerConfig.req(blob, lang),
        signal: controller.signal
      });
      
      clearTimeout(timeout);
      
      if (!res.ok) {
        const errorText = await res.text().catch(() => '');
        throw new Error(`${providerConfig.name} HTTP ${res.status}: ${errorText.slice(0,200)}`);
      }
      
      const data = await res.json();
      const transcript = providerConfig.ext(data);
      
      if (transcript && transcript.trim()) {
        console.log(`✅ ${providerConfig.name} STT responded successfully`);
        return transcript;
      }
      
      throw new Error(`${providerConfig.name} returned empty transcript`);
    }
    
    throw new Error('no-widget-stt-configured');
  } catch (error) {
    console.warn('❌ Widget-selected STT failed:', error.message);
    throw error;
  }
}

/* Helper to create STT provider configurations */
function createSTTProviderConfig(apiType, apiKey) {
  const apiConfigs = {
    'openai': {
      name: 'OpenAI Whisper',
      endpoint: 'https://api.openai.com/v1/audio/transcriptions',
      headers: () => ({
        'Authorization': `Bearer ${apiKey}`,
      }),
      req: (blob, lang) => {
        const formData = new FormData();
        formData.append('file', blob, 'audio.webm');
        formData.append('model', 'whisper-1');
        if (lang) formData.append('language', lang);
        return formData;
      },
      ext: (d) => d?.text || ''
    },
    'groq': {
      name: 'Groq Whisper',
      endpoint: 'https://api.groq.com/openai/v1/audio/transcriptions',
      headers: () => ({
        'Authorization': `Bearer ${apiKey}`,
      }),
      req: (blob, lang) => {
        const formData = new FormData();
        formData.append('file', blob, 'audio.webm');
        formData.append('model', 'whisper-large-v3');
        if (lang) formData.append('language', lang);
        return formData;
      },
      ext: (d) => d?.text || ''
    },
    'ollama': {
      name: 'Ollama (Local)',
      native: true // Ollama doesn't have direct STT, fall back to browser
    }
  };
  
  return apiConfigs[apiType] || null;
}

/* ------- Fallback C: HTTP API hook (optional; keep disabled by default) ------- */
// If you later adopt a free HTTP STT service, implement it here.
async function fallbackHttpProvider(/* blob, { lang } */) {
  // Example shape (pseudo):
  // const fd = new FormData(); fd.append('file', blob, 'audio.webm'); fd.append('lang', lang);
  // const r = await fetch('https://your-free-stt.example.com/transcribe', { method: 'POST', body: fd });
  // const j = await r.json(); return j.text;
  throw new Error('no-external-http-stt-configured');
}

/* ------- Public API ------- */

export async function transcribeOnce(blob, { lang = 'en' } = {}) {
  // 1) Prefer WebSim when hosted there AND API exists
  if (isWebsimHost() && hasWebsimAPI()) {
    try {
      const text = await tryWebsimSTT(blob, { lang });
      if (text && text.trim()) return { source: 'websim', text };
    } catch (e) {
      console.warn('⚠️ WebSim STT failed:', e.message);
    }
  } else {
    console.warn('⚠️ WebSim STT not available, trying widget-selected API');
  }

  // 2) Widget-selected STT API
  try {
    const text = await tryWidgetSelectedSTT(blob, { lang });
    if (text && text.trim()) return { source: 'widget-selected', text };
  } catch (e) {
    console.warn('❌ Widget-selected STT failed:', e.message);
  }

  // 3) Optional external HTTP provider (disabled by default)
  try {
    const text = await fallbackHttpProvider(blob, { lang });
    if (text && text.trim()) return { source: 'http', text };
  } catch (e) {
    // ignore; proceed to final fallback report
  }

  // 4) Final advice if nothing else worked
  return {
    source: 'none',
    text: '',
    error: 'NO_STT_AVAILABLE',
    hint: canUseWebSpeech()
      ? 'Enable Live STT (Web Speech) during recording.'
      : 'No STT provider available; configure widget API keys or use WebSim hosting.'
  };
}

export const LiveSTT = {
  available: canUseWebSpeech,
  start: startLiveRecognition
};
