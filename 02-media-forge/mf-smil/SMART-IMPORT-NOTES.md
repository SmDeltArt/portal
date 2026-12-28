# Smart Import: temporary additive queue

## Fixed behavior

- The SVG list is temporary. It is no longer serialized into project JSON, bundled as unadded SVGs in project ZIPs, or restored from an old project's Smart Import package.
- Starting a blank project clears the list, its selection, diagnostics and pending entries. Opening a project clears the temporary list too. An epoch guard prevents a file read already in progress from refilling it after a blank project starts.
- Newly uploaded files are checked for multiselect. Check/uncheck SVGs independently; Preview changes only the displayed whole-SVG preview.
- Each row has **Add** and **Remove**. Remove removes only that queued file, never artwork already added to the tree or Library.
- **Add selected to tree** appends through the existing SVG layer importer. It does not initialize/replace the canvas, rename the project, change its size/duration/repeat, reset undo, or restart from time zero. The current paused/playing state and playhead are restored.
- **Add selected to Library** saves complete independent SVGs through the existing libCreate/store adapter without inserting them into or replacing the current tree. It respects the existing Library destination policy.
- Logo and favicon uploads are normal queued additions. Uploading another does not remove a previously queued logo/favicon or restart the banner.
- Upload, per-row Add and footer Add controls remain present. Busy/empty states disable rather than hide them. Reopening, processing invalid files and changing selection no longer hide the upload area or valid Add action.
- Whole-banner Smart Import preview, import modes, authored naming, the Essentials Export drawer, existing project/layer handlers and the IndexedDB schema remain in place. No v100 UI or API configuration was copied.

## Implementation

The new resource-document helper prepares each extracted entry as a complete isolated SVG before invoking the existing importer/Library handler. Definitions, CSS, text, ancestry and source viewports remain with the artwork; the current project's root attributes and shared definitions are not overwritten. The existing importer generates independent IDs and scopes imported styles.

The list can still be explicitly downloaded with its existing All SVGs ZIP button. This is an intentional download, not automatic project persistence.

## Changed files

- index.html — selected count, additive tree/Library actions and accurate temporary-list copy.
- src/app.js — queue selection/reset, stable controls, additive actions and omission of temporary queue data from project save/load routes.
- src/smart-import-queue.js — new list renderer and independent SVG preparation helper.
- src/smart-import-queue.css — new scoped wrapping/list controls.
- checks/smart-import-queue.mjs — focused DOM/IndexedDB integration checks.
- checks/smart-import-queue-results.json — measured final results.
- SMART-IMPORT-NOTES.md — this note.

No Library store/schema, renderer, timing engine, deployment or AI configuration was changed. Project serialization changed only to exclude the temporary queue; added project layers still save normally.

## Verified

**10 focused DOM/IndexedDB groups passed.** Actual app queue handlers, the existing SVG importer, new resource helper, blank-project handler and a disposable instance of the unchanged IndexedDB store ran. Timing, layout and history hooks were stubbed; these checks are not browser/rendering or full undo tests.

1. Two uploaded SVGs stay checked; upload and Add controls stay present.
2. Adding both changes one existing layer to three layers; keeper SVG, canvas identity/viewBox, project name and paused 3-second playhead remain unchanged. History is recorded, not reset.
3. Repeating Add produces five layers with unique IDs rather than replacing the tree.
4. Logo/favicon stay alongside the other queued SVGs; four selected entries persist to IndexedDB. The saved logo retains its gradient, CSS, text and animation, with no missing-resource diagnostic. Tree content remains identical during Library-only additions.
5. Selecting only the favicon adds one layer without changing the canvas.
6. An invalid SVG leaves the existing four queue entries and their valid Add action available.
7. Reopening keeps actions available; Remove reduces only the queued list.
8. Project JSON omits smartSvgPackage; the project ZIP route no longer bundles queue-only files. Added layers remain in the project data. ZIP omission was inspected, not verified through an actual browser download.
9. Actual blank-project handler clears queue, multiselection and tree.
10. An in-flight file read cannot repopulate a queue cleared by a blank project.

Regression results:
- v96 Library: **12 groups passed**.
- v92 timing/module linking: **7 groups passed**.
- Page sanity check: no application exception; existing missing smart-ai-models.js fallback/favicon requests and a platform warning remain.

## Not verified this turn

Browser click/drag interactions, real playback/rendering, complete undo/redo restoration, signed-in WebSim, Library drag-back, real project ZIP downloads, filesystem permissions and storage quota behavior. The old v961 browser runner expects replacement-style Smart Import and was not run against this intentionally additive behavior.

Reproduce DOM checks (dependencies outside the project):

    npm install --prefix /tmp/v96-check-tools jsdom@26 fake-indexeddb@6 jszip@3
    node checks/smart-import-queue.mjs
    node checks/v96-library.mjs
    node --experimental-vm-modules checks/v92-timing.mjs
