# Essentials Export checkpoint

## Scope

The working v96.1 editor had no Essentials/All tools switch. Added a presentation-only Essentials view; All tools restores the original output and playback nodes. No v100 source was used.

- One non-modal, labelled Export drawer; playback stays outside and above it.
- Starts on Project. Selected layer is enabled only for one supported SVG/custom/image/video selection. Multiple selections fall back to Project; video/image layers keep the existing format compatibility filtering.
- Target name, output dimensions and project export range appear before download. Filename input and all export callbacks remain owned by the original controls.
- Format settings remain hidden until a format is chosen. Batch lives behind a native details/summary disclosure.
- Original stop, memory/progress, errors and download-recovery nodes stay together in a separately scrolling activity area. The drawer can close during export and reopen from Export; its target and Tools view cannot change during an active export.
- Close and Escape restore focus. This is deliberately non-modal, so keyboard users can still reach playback outside it.
- Essentials hides the duplicate File output entries and tree SVG-export button. File → Save Project remains the existing editable ZIP route.
- All tools restores the original UI nodes, controls and preferences. Repeated adaptations remove their own listeners when reverting. Existing batch choices are not rewritten; pre-existing editable-package choices remain visible when checked.

## Changed files

Application:
- index.html — stylesheet, Tools view selector, playback slot and accessible drawer markup.
- src/app.js — one import and deferred UI attachment with read-only state getters.
- src/essentials-export.js — new presentation adapter; moves original export controls/activity/playback nodes.
- src/essentials-export.css — new scoped drawer/Essentials styles.

Evidence:
- checks/essentials-export.mjs — isolated Chromium acceptance runner.
- checks/essentials-evidence/results.json — measured final results.
- checks/essentials-evidence/before-1440.png
- checks/essentials-evidence/before-390.png
- checks/essentials-evidence/after-1440.png
- checks/essentials-evidence/after-390.png
- checks/essentials-evidence/comparison.png — labelled contact sheet of those four images.
- ESSENTIALS-EXPORT-NOTES.md — this checkpoint.

Unchanged: export-controls.js, batch-export-control.js, export-activity.js, transparent-export.js, captured-formats.js, rendering/timing modules, storage/schema/Library modules, project serialization, undo, Smart Import, deployment and AI configuration. No credentials were copied.

## Browser results

Final isolated localhost Chromium run: **11 groups passed; zero uncaught page exceptions**. Owner origin, Library and cloud were not opened by this runner. Temporary canvas fault injection was confined to the disposable test browser.

| Requested case | Observed result |
| --- | --- |
| No selection | Project selected; Selected layer disabled; download and format settings remain gated until choosing a format. |
| One SVG | Original selected-layer handler downloaded Layer kept name.svg, 3,616 bytes. Displayed target: first, 1024 × 512, 6 s. Serialized artwork, layer data, timing and project export preferences were identical before/after. |
| Multiple layers | Selected layer disabled; target returned to Project. |
| One video | Selected layer available; SVG absent from its compatible formats. Actual PNG download: Blank.png, 12,385 bytes; target one-video, 1024 × 512, 6 s. |
| Failed export | Injected null canvas context produced the existing memory error. Error remained visible; retry and close were enabled; session ended. |
| Cancelled batch | Stopped during capture after SVG/PNG completed. Existing recovery offered Save 2 completed output(s), remained enabled, and survived drawer close/reopen. No encoder change was needed. |

Additional checks: close-button/Escape focus return; All tools playback/output-node restoration; preserved format preference; three repeated mode-switch/batch cycles without stale listeners; native Batch disclosure; format-specific visibility.

### Layout measurements

| Viewport | Drawer x/y | Drawer width/height | Playback bottom | Horizontal document overflow |
| --- | --- | --- | --- | --- |
| 1440 × 900 | 1040 / 85 | 400 / 815 | 85 | No |
| 390 × 850 | 0 / 163 | 390 / 687 | 163 | No |

Before images were captured from the current editor in the preview browser before edits. After images were captured in the isolated runner with the drawer open and PNG chosen. These are **layout comparisons**, not identical-playhead artwork comparisons. A mobile canvas action rail initially overlaid the drawer; its stacking clearance was corrected in the new stylesheet.

## Not tested at this checkpoint

- Full successful MP4/WebM/GIF/WebP/frame-package encoding or batch ZIP completion.
- Actually downloading the cancelled batch recovery ZIP; availability, enabled state and close/reopen retention were verified.
- Signed-in services, AI, real folder permissions, quota exhaustion or cloud delivery.
- Other browsers, touch devices, screen-reader announcements or browser zoom.
- Full All tools export acceptance suite; node/preference restoration was tested instead.
- Existing standalone SVG composition-loop limitations remain unchanged.

Page sanity check showed only existing missing smart-ai-models.js/local-fallback and favicon.ico requests plus a platform warning; no application exception was reported.

## Reproduce

Install Playwright Core outside the project and use the environment's Chromium headless shell:

    npm install --prefix /tmp/essentials-tools playwright-core@1.58.2
    node checks/essentials-export.mjs

The runner uses a random localhost origin and closes its browser/server in finally. Its fixture projects are disposable. It does not require a second editor, store or backend.

Stopped at this change. No artwork-preview/v100 port was attempted.
