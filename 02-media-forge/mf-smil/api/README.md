# AI proxy routes

The standalone app expects these server routes (same-origin by default, or a
canonical API base supplied through the optional Media Forge settings bridge):

Required server routes:

- POST /api/openai-chat — accepts { model, messages, temperature } and forwards chat requests using the server-side OPENAI_API_KEY.
- GET /api/ai-health — reports proxy readiness without exposing provider keys.

Optional server routes:

- POST /api/openai-image — accepts { prompt, model, size } and forwards image-generation requests using the server-side OPENAI_API_KEY.
- POST /api/openai-tts
- POST /api/elevenlabs-tts

Client bridge files:

- src/api-settings-bridge.js
- src/ai-bridge-client.js
- src/ai-bridge-contract.js
- src/ai-reference.js
- src/ai-presets.js
- src/smart-ai-models.local.js

Expected shared files:

- media/src/api-settings.js
- media/src/smart-ai-models.js
- or local fallbacks in mf-smil-studio/src/

The local app fallbacks are src/api-settings-bridge.js and
src/smart-ai-models.local.js. The optional shared model import is guarded so
the app continues to load when the shared media repository is unavailable.

All proxy routes use x-smrt-token authentication through api/_security.js.
Provider keys must remain server-side; browser code sends only the optional proxy token.

When embedded by Media Forge, the parent should answer
mf-smil-studio:request-api-settings with media-forge:api-settings. The child
still calls /api/openai-chat directly and does not require the parent bridge for AI.

api/openai-image.js is already present at the expected route. If a deployment starts from the older widget layout, copy it from widgets/api/openai-image.js before publishing.
