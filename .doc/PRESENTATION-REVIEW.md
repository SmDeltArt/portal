# Presentation review · 28 December 2026

Based on SmDeltArt/portal at d730403 on snapshot/clean-v100. The previous release audit describes an earlier, smaller archive.

| Finding | Change |
|---|---|
| A camera-distance threshold selected 1024 loops on the shared preview clock. Returning on a fixed timer could cut off a sentence. | A single foreground session waits for camera arrival, starts from zero and returns on the media ended event. The Studio title and its camera have separate actions. |
| Five preview sources include long nearly blank passages. | Per-wheel start and end times keep the idle loops readable without editing their files. Background loops pause while isolated media plays. |
| A transparent clear color exposed the white background in Chromium. | A fixed, opaque navy texture, grid and soft lighting replace the particle scene. |
| Fixed rotations and dimensions pulled HTML away from the support. The renderer also reset flex layout and left an iframe at 150 pixels high. | Camera, page and backing share the measured GLB face. The page fills its frame. Video uses a curved surface fitted to the decoded aspect ratio. |
| The W2 upload name differed from the scene ID. | W1 uses Wheel_3-7 and W2 uses Wheel_3-8. Both 512 posters are also embedded in the GLB. The W3 WebM was remuxed without re-encoding so the browser can read its duration. |
| The checkout lacked local rendering modules and the Media Forge tutorial. | Restored the required runtime files and the existing Media Forge MP4 from the same repository. |
| The W1 manifest rejected 14 files after a line-ending conversion. | Restored the reviewed bytes. All 14 match the original manifest and have identical text after newline normalization. The old Cloudinary path forwards to the included page. |

## Validation

Run `npm run lint` and `npm test` with Node 24. Two builder tests require a distinct original Widgets checkout via `PORTAL_WIDGETS_SOURCE`. The integrity checks run without that checkout.

Browser checks used headless Chromium with software WebGL, at 1280 × 800 and a 390 × 844 viewport. Checks covered the six short sources, a natural end, early exit, mute and resume, Studio video, the Media Forge key, W1/W2 alignment, W2 replay, transport hit targets and first-visit state. An injected playback rejection exercised the autoplay prompt. Confirm sound quality on speakers and touch behavior on physical devices before recording.

External requests were blocked during the local browser checks. The chat frame and external link were checked without a live signed-in session. W1 uses a CDN for SortableJS. W3 uses external Three.js and Font Awesome. Its panel placement was checked separately from gameplay. No production deployment is part of this review.
