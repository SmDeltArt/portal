# V92 timing and appearance corrections

## Implemented

- Shared source/project conversion lives in animation-speed.js: sourceTimeFor(), its inverse projectTimeFor(), mediaTimeFor(), sourceBounds(), adjustedDuration() and sourceDurationFor(). Source duration is not inferred from project duration. Media source trim, layer placement, active user speed, capture horizon and sampling FPS remain separate values.
- A source sampled at project time 8 seconds is at source time 1.6 seconds at 0.2x, not 8 seconds. Capture still samples frameIndex / FPS. FFmpeg receives baked PNG video frames without a second video speed filter. Audio uses the shared source trim/placement/rate and pitch-preserving atempo factors separately, once.
- Fit no longer rewrites source SMIL durations or begins. It calculates an explicit active speed from trimmed source span / available project span. Ratios outside the existing 0.2–5 range are reported, not silently clamped into a different fit. Preserve/Match/Fit are separate import choices. Matching the project horizon does not change other layer rates. The inspector mode selector now also works for video.
- Speed commits beyond the project horizon offer Extend project or Truncate layer. A portable layer saved with a later out-point offers to extend and restore its saved range, or keep an explicitly truncated range.
- Video imports begin at active 1x: their existing rendered timing is baked. Restored editable project media retain their saved active speed instead. Missing/Infinity WebM duration is probed with a separate video element, never by seeking the visible source to a huge time. Duration recovery failures are reported and Fit/Match remain unavailable; project duration is not used as a substitute. Decoded-endpoint estimates are labeled in mediaSize.durationMethod.
- Source SMIL begin, duration, end and repeat baselines are initialized only when absent, including during detection. Saved timing is restored before fitting/normalizing. Source duration detection reads original attributes. The old in-place scaleSMILDurations/scaleSpeedSources code was removed; the unreferenced nested-timing-scale.js module was deleted after checking callers.
- Editor SVGs save project duration and per-layer timing metadata. Smart Import recognizes existing layer boundaries, preserving shared root compositing and independent clocks. Add Layer routes recognized full editor compositions to Smart Import rather than flattening their clocks into one layer. A saved single-layer SVG remains one timed object, with stale nested runtime clock markers removed. Project and library serialization retain the existing format and timing attributes.
- Every SVG viewport is paused/searched with the same existing project Timeline, including nested SVG time containers. Caption range editing and relative cues use the shared forward/inverse source conversions. No second playback controller was added.
- Referenced authored animated definitions outside a layer receive isolated per-layer resources instead of changing a shared gradient/filter at another layer's speed. Canonical source attributes survive isolation. Native CSS declarations on these resources are retained. Unreachable app-generated definitions are cleaned without removing referenced/shared ones.
- Video capture pauses source playback and awaits seeked, the requested currentTime and HAVE_CURRENT_DATA. Unknown container duration no longer causes a silent skip. Chroma-key failure stops export rather than saving an unkeyed frame.
- Export now substitutes decoded/keyed video PNGs into their existing SVG layer positions before using the existing frame renderer. SVG artwork and video therefore use one SVG compositor for stacking, masks, clipping, crop, opacity, filters and supported blend modes instead of flattened separate runs. Frame capture/encoding/batching controllers remain unchanged.
- Rasterized SVG snapshots include resolved presentation/text styles, native CSS animation values, local paint/filter references, embedded image resources and accessible @font-face sources. SMIL freezing handles numeric animVal, animated gradient offsets/transforms, filter pairs such as stdDeviation, points, viewBox and combined motion-path transforms. Unsupported animated enums/attributes report an error rather than silently reverting after animation removal.
- Font/resource and unsupported-appearance warnings are shown before continuing and recorded in export-warnings.txt. Non-media foreignObject, backdrop filters and 3D transforms are explicitly identified as browser-dependent.
- Optional collapsed Timing Debug uses existing styling and reports source/project/adjusted durations, speed, playhead/source time, actual video time/rate, FPS, the actual captured frame index and original/fitted/baked timing mode. No default console logging or continuous diagnostic timer.

## Checks actually executed

Ran:

    node --experimental-default-type=module --experimental-vm-modules checks/v92-timing.mjs

Seven lightweight groups passed:

1. 0.2x source mapping, source trim/inverse mapping, adjusted spans, unknown/Infinity duration and recovered source metadata.
2. Six serialized animation-attribute baseline round-trips at 0.2x, followed by restoring 1x. These are attribute mocks, not full application save/reimport tests.
3. Nested SVG clock calls and an event-driven mocked video seek with Infinity container duration and a known original source duration. No real browser decoding was executed.
4. 0.2x audio tempo factor product and linked-caption project range conversion.
5. Mock PNG/frame-package batch with asynchronous render delays: selected still remains separate, sequence times remain i/FPS, metadata marks timing baked and reimport speed 1x.
6. SMIL numeric values, gradient offsets, paired filter values, points/viewBoxes and explicit rejection of unsupported enumerations.
7. Syntax and named-import linking of 78 browser JavaScript modules, without executing the application.

## Remaining limitations / manual acceptance

- No browser rendering, video generation, MP4/WebM encoding, audio listening, real cyborg composition, Windows CMD execution or full UI/project/library save/reimport test was run. Preview/export pixel parity and real decoder timing remain for manual validation.
- A WebM decoded-endpoint fallback can be an estimate of the final timestamp, rather than an exact container duration. Its provenance is retained. Files that cannot be probed retain unknown duration and display a warning.
- Historical source attributes already overwritten by an older Fit implementation cannot be reconstructed. New operations preserve whatever original baselines are available; reimport the pristine source if its baseline was lost.
- SVG event-driven, indefinite and complex syncbase animations do not always have a finite discoverable source duration. Detected SVG duration is an authored envelope/cycle estimate, not a guarantee for every interactive animation. Advanced cases require visual review.
- Cross-origin/inaccessible font sources, programmatically loaded FontFace objects, non-media foreignObject, backdrop filters and some 3D/CSS features remain browser-dependent. Warnings require acknowledgment instead of guaranteeing unsupported parity. Unsupported SMIL values stop capture explicitly.
- Source video PNG substitution increases per-frame rasterization work, but not playback speed. Existing encoder/browser memory limits still apply; resolution, FPS and quality are not silently lowered.
- Standalone editable SVG does not package a playable video source. Use Project ZIP for portable editable media and timing. Rendered MP4/WebM is imported at 1x.
- Existing GIF centisecond timing limits, MP4 opaque/even-pixel constraints and frame-package original-media audio conversion remain as documented in V91-NOTES.md.

## Changed files

Existing: src/animation-speed.js; src/app.js; src/detect-layer-timing.js; src/svg-css-clock.js; src/text-timeline.js; src/smart-svg-duration.js; src/smart-svg-normalize.js; src/smart-svg-import.js; src/layer-save-snapshot.js; src/project-media.js; src/import-resource-ids.js; src/paint-resource-cleanup.js; src/svg-frame-render.js; src/transparent-export.js; src/captured-formats.js; src/frame-package.js; src/export-audio.js; src/export-activity.js.

New: src/media-duration.js; src/timing-debug.js; src/layer-resource-timing.js; src/svg-resolved-frame.js; src/svg-animated-value.js; checks/v92-timing.mjs; V92-NOTES.md.

Removed: src/nested-timing-scale.js (no callers).

Inspected and retained without format changes: timing-model.js, project-file.js, library-store.js/library-ui.js, canvas-layer.js, media-stacking.js, picker/effect modules and the existing capture/encoding architecture. Smart Color Picker's actual SVG paint/effect definitions remain the visual source of truth.
