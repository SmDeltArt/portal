# SVG pipeline correction — validation boundary

## Changes
- Global Repeat restarts the entire project clock; finite selections count complete passes. It no longer rewrites authored repeatCount, so finite syncbase chains and fill=freeze remain authored.
- SVG layer Repeat composition uses an explicit, persisted source-time Loop duration. Original source SMIL/CSS is sampled at a shared source-local clock. A 0.2× setting maps five project seconds to one source second. Speed survives non-Fit mode changes; Fit is an explicit recalculation.
- Raw SVGs import as a single embedded source composition, retaining their own defs, root inheritance and nested viewports. Native CSS is no longer converted automatically. Editor-authored compositions retain their declared editable layer boundaries.
- Original raw source is stored as inert metadata once; derived SMIL attributes and CSS animation duration/delay overrides are reversible on import. Executable imported nodes and handlers are removed from active artwork, not reactivated from metadata.
- Native CSS classes/keyframe names are namespaced and selectors scoped. Normal class-substring selectors keep their original class tokens with asset scoping; opaque CSS is retained with a warning rather than rewritten blindly.
- Dependency-based clone cleanup is connected to global/layer SVG downloads, project ZIP SVG entries and Media Factory source SVGs. It traces URL/href, syncbase, animated href, CSS, keyframe, ARIA and definition dependencies; removes unreachable resources, unmatched rules and unused keyframes; and conservatively deduplicates static resources and redundant rules.
- Finite sequence length, individual animation periods, unknown/indefinite duration and an explicit composition loop boundary are separate timing values. Unused definitions/keyframes are excluded where analysis is safe. Infinite compositions are not assigned the longest individual period as a duration.
- Export clones derive native SMIL/CSS presentation speed without overwriting canonical source clocks. Generated layer-visibility animation is removed on import; a layer being outside its In/Out range at save time does not become permanently hidden.
- Canvas logical viewBox and requested pixel dimensions remain distinct when exporting at a different pixel size, so resizing does not crop or stretch the artwork. Layer viewBox uses bounds; preserveAspectRatio is xMidYMid meet. Asset and project dimensions are recorded separately; stale internal resolution fields are removed.
- The editor sizing rule now targets only #svg-container > svg, not every nested SVG. Original import hosts reset editor-inherited colors, fonts, paints and custom properties, preserving standalone defaults such as currentColor black.
- Source-clock text ranges, transitions and picker effects use source seconds once. Frame freezing retains computed custom properties, text-shadow, CSS geometry and existing SMIL animated values/resources.

## Files changed in this correction
### New modules
- src/svg-css.js
- src/svg-export-cleanup.js
- src/svg-export-timing.js
### Existing JavaScript
- src/import-resource-ids.js
- src/animation-speed.js
- src/detect-layer-timing.js
- src/svg-css-clock.js
- src/svg-resolved-frame.js
- src/smart-svg-import.js
- src/app.js
- src/smart-svg-duration.js
- src/layer-resource-timing.js
- src/layer-save-snapshot.js
- src/library-svg-resources.js
- src/paint-effect-sync.js
- src/paint-effects.js
- src/transitions.js
- src/text-timeline.js
- src/timing-debug.js
- src/svg-frame-render.js
- src/transparent-export.js
### Markup/styles/docs
- index.html — Repeat composition accessibility/title only; no layout redesign.
- style.css — Restrict canvas sizing to its direct SVG child.
- SVG-PIPELINE-NOTES.md — This report.

## Validation actually performed
- Parse-only syntax check of 21 changed JavaScript modules: PASS, zero syntax failures.
- index.html contains no inline executable scripts to parse.
- The parser did not import, link, instantiate or execute project code.
- No logic suites, browser/page checks, screenshots, visual validation, video generation or encoders were run for this correction. Earlier V92 checks do not validate this correction.

## Available reference
Only uploads/smai-studio-source-source-animated-1080x1080-en-v001.svg was available. Source inspection confirms independent indefinite 15s/18s/28s clocks plus shorter gradient/filter/rotation clocks; the 28s animation is not a complete finite composition duration. The two specifically named 1024 originals/exports are not available here.

## Remaining limitations / manual validation required
1. **Standalone native SVG does not implement editor-controlled composition replay.** Authored individual repeats are preserved, and composition repeat/loop settings round-trip as metadata. SVG downloads warn when an explicit layer loop boundary cannot be represented by authored native repeats. Use captured frames/video for exact replay of editor composition loops; encoding/capture parity has not been tested in this turn.
2. Per-fragment SMIL seeking and CSS clock sampling need the user's browser validation, especially across independent source clocks, loop boundaries and nested SVG engines. No runtime or visual correctness claim is made by the syntax check.
3. Event-driven, cyclic, externally styled and otherwise unresolved animations do not have an inferred finite source duration. Choose an explicit source-time composition loop boundary where needed. Duration analysis is not a complete CSS cascade/event simulator.
4. Opaque/external CSS and uncertain dependencies are retained conservatively with warnings. Cleanup is not a proof of globally minimal CSS. Unusual escaped selectors, shared animation-name/color custom properties and unsupported SVG/CSS features may still need manual inspection.
5. External images/fonts still require readable/CORS-compatible resources. Unsupported browser-specific effects remain browser-dependent despite computed-style and animated-value freezing.
6. Timings already overwritten by an older export cannot be reconstructed unless pristine original source or canonical timing metadata survived.
7. Manually validate Repeat, MF Branding SVG appearance, source speed ratios, visual export parity, requested output dimensions and repeated reimports. No new dependency, build step or unrelated UI redesign was introduced.
