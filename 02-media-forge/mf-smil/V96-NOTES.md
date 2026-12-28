# MF SMIL Studio v96

**v96.1 follow-up:** [V96.1-NOTES.md](./V96.1-NOTES.md) records the supplied-kit browser checks, targeted fixes and current limitations. Its executed cases supersede the corresponding “not yet verified” entries below; this original v96 record is retained.

## CONFIRMED BUGS

- `libAddFromLayerId()` created a snapshot but never serialized it, so every route using it could save an empty `svgContent`.
- The app contained a second Library store. Its localStorage object schema disagreed with the array schema in `library-store.js`.
- Local save exceptions were swallowed while callers displayed success. Asset create/update could finish without waiting for a local write.
- Cloud subscriptions replaced the complete local array. Starting with working cloud access also skipped loading the local Library.
- Local snapshots, JSON and ZIP metadata picked a short field list and omitted properties such as snapshot time, format layouts and additional animation metadata.
- Library-to-canvas transfer silently substituted `thumbSvg` when the original was missing.
- AI-created Library assets were pushed into the array without persistence.
- Smart Import bypassed `extractSmartArtwork()` for ordinary SVGs.
- Repeated category rendering attached duplicate scroll/pointer listeners.
- A DOM namespace issue could produce duplicate `xmlns` attributes when serializing a created layer snapshot. Validation exposed this; snapshots now use a real XMLNS attribute and the shared serializer normalizes legacy DOM namespace declarations on a clone.

## FIXED

### Library transfer and persistence

- Existing `LibraryStore` app bindings now adapt the one local store in `src/library-store.js`; they no longer implement a second local schema.
- Selected-layer, tree context-menu and layer-drop routes converge on the existing `libAddFromLayerId()`. Its snapshot is serialized with `serializeArtwork()` and validated before saving.
- Update and Save as New Version wait for persistence. New versions retain relevant metadata and get a new ID without inheriting the parent cloud record ID.
- New/changed originals are validated as complete SVG XML before storage. Empty content cannot replace a valid original. No SVG character limit or thumbnail substitution is used.
- Original geometry, nested viewports, editable text, transforms, resource dependencies, SMIL timing and existing animation metadata flow through the existing snapshot pipeline. Visibility/name/animation-mode metadata is retained explicitly.
- Active image/font object URLs are embedded on new/changed asset saves so tab-scoped URLs are not mistaken for persistent media. Unreadable object URLs fail the save with an error.
- Complete assets use IndexedDB database `mf-smil-studio-library-v96`, with `assets`, `history` and `meta` stores.
- Writes are queued, transactional and checked by reading back the complete saved records. Synchronous write errors abort the transaction too.
- Full property objects are retained instead of a reduced property list. Version history archives the previous disk revision and avoids recursively embedding history in history.
- Unsaved valid candidates remain in memory after a failed write. Invalid replacements leave the original alone.
- A revision guard rejects stale writes from another Studio tab. Reload keeps pending edits; conflicts with a newer disk revision require explicit recovery in Check & Repair.
- Both legacy localStorage shapes migrate: an array, or an object with `assets`. Duplicate/missing legacy IDs get distinct IDs. Damaged legacy records are retained for diagnosis. The original localStorage record is **never deleted** by migration.
- Preferences, storage choice and migration information remain lightweight localStorage data.

### Storage destinations and backups

- The existing Library IO menu offers Local only, WebSim and Local + WebSim. The choice applies to new assets; “Save selected assets to chosen storage” explicitly changes selected existing assets.
- Local only is the default. Local-only asset saves never invoke cloud writes.
- WebSim uses the existing `library_asset_v2` collection and existing room integration. Cloud-bound assets also retain a verified local cache/fallback.
- Cloud updates merge by stable ID, version and modification date; absence does not delete a local asset. Local-only, dirty and newer local records are protected. Ambiguous equal-version conflicts retain the local original.
- Success/failure results are returned and awaited. Notices distinguish saved locally, saved to WebSim, cloud unavailable with local fallback, unsaved changes, and failure.
- JSON/ZIP preserve complete asset properties and version history. Restoring backups defaults to local-only and skips older/equal conflicting revisions. Check & Repair can explicitly restore an older valid original into a damaged item.
- JSON verifies serialization before requesting download. ZIP reopens the generated archive and compares original SVG strings before requesting download. “Download requested” does not claim the browser wrote a disk file.
- Existing JSZip **3.10.1** is vendored for offline ZIP operations, with its license and existing CDN fallbacks. This is the same runtime dependency already used by the app.
- Linked Folder now writes and reads back `library.json` when Save locally is used. Browsers without the directory picker retain JSON/ZIP alternatives.
- Reload local Library / retry storage is available in the same IO menu.

### Smart Import

- AUTO is the default. Native editor compositions retain their declared layer boundaries.
- EDITABLE LAYERS uses the existing artwork extractor, recognizes matching nested viewports and unwraps compatible neutral containers. Optional deeper extraction is available without making every path a separate layer.
- KEEP ORIGINAL AS ONE LAYER retains the whole source composition.
- Extracted layers retain authored ancestry, inherited transforms/presentation, nested SVG clocks and paint order. Global definitions are mounted once; existing timed-resource isolation remains responsible for resources that need distinct layer clocks.
- Authored IDs are retained as label metadata when active IDs are namespaced. Native layer names, Inkscape labels, titles and saved animation modes remain usable after extraction.
- Restored single-layer hosts retain inner timing metadata as reference data rather than leaving a stale inner active clock that overrides later speed edits.
- Cross-layer SMIL/resource dependencies, shared ancestor animation/compositing, structural CSS and opaque CSS produce an explained whole-composition fallback. The implementation deliberately keeps all of such a composition together.
- CSS classes/keyframes and IDs use the existing namespacing pipeline. Resource URLs, syncbase references and accessibility IDs are repaired together. Ambiguous duplicate IDs in the same viewport generate a warning.
- Native CSS is not automatically converted to SMIL. Source timing is not rescaled during extraction; the existing source/project-time mapping applies speed once.
- Import summary and preview support retrying modes before applying: filename, dimensions, viewBox, groups, extracted/embedded layers, SMIL/CSS animation counts, keyframes, shared resources, repaired IDs, detected duration, loop kind, fallbacks and warnings.
- Imported source viewBoxes stay in their nested viewports; the editor canvas uses its own normalized coordinate extent.

### Check & Repair

The action first performs a read-only diagnostic. It reports invalid/missing originals, missing viewBox/resources/clocks/thumbnails, duplicate IDs/content, malformed timing values, inconsistent versions, temporary URLs, preview-only/metadata-only records, conflicts and unsaved changes. Browser storage estimates are shown when available.

Recovery controls use the matching open project layer, a previous valid version, a verified JSON/ZIP backup or a matching cloud record. Cloud recovery requires a separate approval button. A newer local revision can be selected explicitly after a tab conflict. Valid originals can regenerate thumbnails. No damaged asset is automatically deleted, and no thumbnail is presented as recovered animation.

## TESTED

Commands:

```sh
websim check src index.html checks
node checks/v91-critical.mjs
node --experimental-vm-modules checks/v92-timing.mjs
node checks/v96-library.mjs
```

- v91: 9 existing logic/integration groups passed.
- v92: 7 existing groups passed, including module parsing/linking. It requires `--experimental-vm-modules`; the initial invocation without that flag stopped at the VM constructor.
- v96: 8 focused DOM/IndexedDB integration groups passed, using jsdom and fake-indexeddb installed **outside the project** in `/tmp/v96-check-tools`. It does not launch a browser.
- Coverage includes both legacy schemas, complete metadata, stable IDs, versions/history, read-back, fresh store instances, empty/invalid rejection, injected transactional quota failure, dirty retry, tab conflicts, object-URL embedding, cloud merge protection and unavailable storage.
- Seven SVG fixtures exercise extraction, a placement edit, portable snapshot, IndexedDB save/fresh-instance load, resource/SMIL/CSS-keyframe counts, JSON/ZIP serialization and three XML reimport cycles.
- Fixtures: supplied `uploads/smai-studio-source-source-animated-1080x1080-en-v001.svg`; generated ordinary SVG; shared gradients/mask; an embedded image payload over 1 MB; CSS animation; cross-referenced SMIL clocks; neutral/nested viewport wrappers.
- Tests also execute the **actual app function bodies** for layer transfer, update/new-version choices, storage facade and JSON/ZIP export/import in a minimal DOM harness. WebSim calls are mocked. Node Blob/CSSOM adapters are documented in the test file.

These are data/DOM/module checks, **not rendered playback or full editor browser tests**. No AI calls, videos or encoder jobs were run.

## NOT YET VERIFIED

- Actual browser refresh, project switching, full editor edit/play/export/reimport acceptance.
- Animation appearance, live CSS/SMIL syncbase behavior, avatar/video crop parity or encoded outputs.
- Real browser quota exhaustion, offline network behavior, storage eviction or blocked-storage modes.
- Signed-in WebSim saves, permissions, subscription behavior and service payload limits.
- Actual filesystem permissions, linked-folder read-back and browser download completion.
- Player Widget 1024, W1 Smart Widgets, W2 Player Widget and W3 TetrAIs: these reference files were not present.

## REMAINING LIMITATIONS

- Cross-dependent compositions stay together rather than being partitioned into multiple dependency clusters. Fallback reasons are visible and do not claim editable independent layers.
- Same-viewport duplicate IDs are inherently ambiguous. IDs can be made unique, but author intent cannot always be inferred; the original source is retained and a warning is shown.
- Original animation lost in older thumbnail-only saves cannot be reconstructed without another source/version/backup. Such records remain in the Library.
- External HTTP resources, external CSS/fonts and browser-specific SVG behavior remain dependent on the original resource and browser. Object URLs available in the current tab are embedded on new/changed saves; already-expired legacy object URLs require recovery.
- IndexedDB is browser/origin storage, not a durable disk backup. Eviction/private sessions/site-data clearing can remove it. Use the explicit backups.
- ZIP verification temporarily holds compressed/decompressed data in memory. There is no hardcoded content cutoff; extremely large libraries can still exceed available browser memory/quota.
- Directory handles currently last for the session; re-link after reopening. Cloud subscriptions retain the existing service’s collection/access limits.
- Existing standalone SVG composition-loop restrictions documented in `SVG-PIPELINE-NOTES.md` remain. The capture/export engines were not rewritten.
- No exhaustive audit/refactor of unrelated AI, picker, caption, timing or encoder code was undertaken. The existing AI prompt-context size limit is separate from persisted SVG content.

## Changed files

- `index.html`
- `src/app.js`
- `src/library-store.js`
- `src/library-integrity.js` (new)
- `src/library-repair.js` (new)
- `src/smart-import-plan.js` (new)
- `src/smart-svg-normalize.js`
- `src/smart-svg-import.js`
- `src/smart-svg-duration.js`
- `src/smart-svg-resources.js`
- `src/import-resource-ids.js`
- `src/layer-save-snapshot.js`
- `src/media-stacking.js`
- `checks/v96-library.mjs` (new)
- `vendor/jszip.min.js`, `vendor/JSZIP-LICENSE.md` (existing JSZip dependency vendored)
- `V96-NOTES.md` (new)
