# Streaming Studio v.beta

Local snapshot from `260209_streaming-studio.zip`. The app entry point is
`public/app/index.html`; Next.js serves it at `/app/index.html`.

## Run locally

    npm ci
    npm run dev -- --hostname 127.0.0.1 --port 3501
    npm test

Screen Recording and Record Content share the Recording Size and Recording
Format settings. A fixed size produces an exact-size canvas with the input
fitted inside it. Auto uses the captured stream. If the browser falls back to
another container, downloads and recovery backups use the actual MIME and
extension.

API Settings opens the restricted Portal release copy. Its source is
`C:\Git\__actual_github\release\portal\api-settings`. The separate local
preview serves that folder at `http://127.0.0.1:3502/api-settings/`:

    python -m http.server 3502 --bind 127.0.0.1 --directory C:\dev\__actual_codex\portal-release-api-settings

The Studio bridge accepts preferences from that settings frame. The archived
local TTS integrations are still present.

