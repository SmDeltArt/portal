# V91 targeted corrections

## Export and timing changes

- One cooperative export session controls capture, encoding, ZIP packing and recovery saves. The red Stop Batch button is active only during an export. Cancelling stops subsequent work and terminates a loaded FFmpeg worker. The capture's finally path restores the selected timeline time, playing/paused state, video playback rate, pitch-preservation flag, loop flag and controls. Layer speed values are never changed by capture.
- Captures are deterministic: sample i at project time i/FPS, then seek source video using mediaTimeFor(). Browser rendering time never determines animation duration. The old wall-clock WebM entry point now delegates to the existing transparent capture pipeline, rather than using a second recorder/timing path.
- speedRatio() remains the authoritative per-layer rate. No source-duration/layer-duration rate fitting is used for audio. Pitch-preserving FFmpeg atempo factors apply source speed once; preview requests preservesPitch where available. Explicit source trim, layer placement, mute, volume and explicitly enabled looping share one audio contract across browser and external scripts.
- Project duration now changes the capture horizon without scaling source clocks, caption cue metadata, SMIL durations or speed. Shortening still clips layer out-points to the project's existing timing model. Source video duration remains in the media metadata; it is not overwritten. Import's Match Project Duration action no longer retimes other layers. Extending the project does not automatically extend deliberately shorter layers.
- Saved-layer imports retain canonical SMIL source offsets and clear stale nested clock scopes. Speed changes refresh linked caption visibility, transitions and paint effects immediately. Source/own caption rates are each applied once.
- Static PNG/JPG capture the selected playhead independently, before an animated batch. GIF capture no longer silently drops to 15 FPS. FPS is a shared project value, saved with SVG context, used by frame stepping, sampling, FFmpeg and package metadata.
- Each format has its own Pending/Capturing/Encoding/Completed/Failed/Cancelled status. Encoders run sequentially with a fresh worker. A failed WebM is not silently deselected or substituted. Successful outputs survive other-format failures. Cancelled ZIPs are not auto-downloaded; completed files can be explicitly saved.
- Clean Frame Blobs releases export-only references and download URLs; worker termination releases FFmpeg files/heap. It never removes source media, library assets or settings. Cleaning is disabled during active work. The indicator reports captured PNG count/bytes, stage and estimated raw workload; it is not a browser-wide heap measurement.
- External frame packages retain the existing exporter and include numbered transparent PNGs, manifest.json, README.txt and all requested make-*.cmd files. Helper make-env.cmd/read-manifest.ps1 read actual FPS/duration/resolution. The preferred FFmpeg path is C:\ffmpeg\bin\ffmpeg.exe, then PATH. Scripts use their own directory, support spaces, preserve VP9 WebM alpha, and explicitly flatten MP4 onto black. User-provided audio.mp3 is accepted. Original unmuted audio candidates are included for make-audio.cmd to trim, tempo-correct, delay, mix and pad to project duration. Looping is explicit only.
- Standalone frame export prefers the directory API, writing each PNG immediately rather than retaining a whole ZIP. An incomplete folder manifest prevents conversion after interrupted capture. Frame packages selected inside multi-format batches still use an in-memory ZIP.
- Shared encoder quality/canvas defaults live in state.js. Unsupported canvas sizes are reported instead of silently downscaled. The FFmpeg worker URL is module-relative. Existing API Settings/provider selection is unchanged; no model override, secret or new dependency was introduced.

## UI, captions and picker

- Play/Stop, Pause/Resume, previous/next frame and time/frame display reuse Timeline. Frame stepping pauses first and uses project FPS. Paused video seeks use a frame-accurate tolerance instead of the playing drift allowance.
- Edge auto-scroll handles both HTML drag events (including library assets) and the actual pointer-capture reorder handles. RAF scrolling accelerates near each 40px edge, updates drop highlighting and stops on exit/drop/cancel/Escape/lost capture. Existing drop/reorder handlers retain ownership; locked sources cannot start a pointer reorder.
- Native SRT/WebVTT parsing preserves source text, line breaks, IDs, cue settings and NOTE/STYLE/REGION/header metadata separately from the rendered SVG. Export back to either format is available. Incompatible/malformed blocks require confirmation before partial import. Duration extensions also require confirmation.
- Caption layout uses canvas-measured widths, configurable safe margins, maximum lines and upper/lower safe-area positioning. It shrinks visual text to fit or reports an error, never truncating the stored words. Current-cue editing uses the project playhead. Absolute/project and media-relative cue clocks, original restoration and existing undo are supported.
- Local preset styling uses no AI. Visual enhancement, readability edits, translation and timing suggestions are explicit, separate actions, routed through the existing provider. Cue batches use one request where practical. Exact IDs, protected text/timing, colors and supported motions/effects are validated; no positional ID fallback remains. A color/text/timing preview requires Apply before mutation. Supplied-script generation remains available locally without transcription claims.
- Captions use the same paint/effect attributes as SVG objects. The picker effect preview now runs the shared SVG paint/effect renderer at the target's effective speed, not an approximate CSS animation. Positive custom repeat counts are supported. Generated-gradient cleanup removes only unreachable app-owned definitions, preserving shared references and source resources.

## Checks actually executed

Ran node --experimental-default-type=module checks/v91-critical.mjs. Nine groups passed:

1. Attached five-cue SRT through SRT and VTT round-trips; VTT cue IDs, markup, line breaks, whitespace, settings and NOTE/REGION metadata.
2. Strict AI rejection of wrong/duplicate IDs, protected word/time changes, invalid colors and unsupported effects.
3. Selected still-time selection and audio/video trim/speed/delay/explicit-loop calculations.
4. Manifest and required CMD content checks (not Windows execution).
5. Session exclusivity, cancellation callback, refusal to clean while active, temporary cleanup.
6. Mock canvas/ZIP integration: selected PNG precedes sequence, batch includes PNG and frame package.
7. Mock capture cancellation stops the sequence and produces no incomplete ZIP download.
8. 0.2x–5x source-time calculations across project horizons, reversible repeated SMIL retiming and linked-caption rates.
9. Pointer edge scrolling in both directions and RAF cancellation using event/RAF stubs.

Also compiled and statically linked the app's local module graph plus the picker script (75 JavaScript modules), checking syntax and named imports without executing the page.

## Remaining limitations / acceptance work

- No browser, actual encoder, visual playback, audio listening or Windows CMD execution was performed. The 8-second cyborg video was not available among current uploads. The requested 512/1024/1080 video acceptance matrix, alpha decoding, audio synchronization, real worker cancellation and browser memory reclamation still need user verification.
- The WebM failure was not reproduced with the user's video. The existing WASM VP8 alpha configuration is retained; memory can still fail for a single HD encode. Sequential worker disposal prevents carry-over retention but cannot remove WASM heap limits. External VP9 frame export remains the offered fallback without quality reduction.
- Browser frame packages currently include original audio-bearing media candidates and external synchronization commands, not a guaranteed pre-encoded audio.mp3. make-audio.cmd requires a compatible desktop FFmpeg build. Source files without audio are skipped; errors are printed by FFmpeg.
- Folder streaming requires showDirectoryPicker support/permission. Other browsers use an in-memory ZIP. Partial folder captures are intentionally retained on disk, marked incomplete; cleaning browser resources does not delete user files.
- Avatar-face avoidance is manual upper/lower safe-area positioning, not face detection. WebVTT layout/style metadata is preserved for round-trip export but is not a complete WebVTT rendering engine. Original restore is available for newly imported or migrated tracks; historical lost source text cannot be reconstructed.
- AI timing suggestions have no audio-alignment engine and may be inaccurate; review them before Apply. Real provider responses, picker gestures, repeated-definition cleanup and project reimport were not browser-tested.
- GIF timing has centisecond precision/binary alpha; MP4/H.264 cannot retain alpha and odd dimensions require even-pixel padding. The package README explains these format constraints.

## Changed files

Existing: index.html; smart-color-picker.html; src/app.js; src/state.js; src/animation-speed.js; src/svg-css-clock.js; src/export-activity.js; src/export-controls.js; src/batch-export-control.js; src/transparent-export.js; src/captured-formats.js; src/frame-package.js; src/video-export-utils.js; src/alpha-webm.js; src/webm-export.js; src/srt-captions.js; src/caption-tools.js; src/caption-tools.css; src/text-timeline.js; src/transitions.js; src/paint-effects.js; src/paint-effect-sync.js; src/picker-effects.js; src/svg-paint.js; src/import-resource-ids.js.

New: src/export-audio.js; src/layer-drag-scroll.js; src/playback-toolbar.js; src/caption-layout.js; src/caption-review.js; src/paint-resource-cleanup.js; checks/v91-critical.mjs; V91-NOTES.md.
