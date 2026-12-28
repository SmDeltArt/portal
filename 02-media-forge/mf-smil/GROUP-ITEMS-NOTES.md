# Save and reusable groups

## Changes
- `index.html`: File → Save invokes the existing editable Project ZIP save; removed redundant Save Project As menu item. Public Save As API remains for compatibility.
- `src/app.js`: group inspector, name editing, merged thumbnail, export and Library actions. Essentials uses a selected group as an export target. Group Library items retain individual portable member SVGs; drag-back uses the existing SVG importer and grouping handler. Live children are not flattened.
- `src/group-artwork.js` (new): detached composite artwork snapshots and union bounds, resource/CSS namespacing, inherited presentation and export warnings.
- `src/transparent-export.js`: existing exporter can select group members and use a combined SVG snapshot. Shared frame capture, timeline, stop/progress/recovery and codec paths are retained.
- `style.css`: small group thumbnail and action row using existing cyan group styling.
- `checks/group-items.mjs` (new): isolated DOM/IndexedDB checks.

No new editor/store, IndexedDB migration, AI configuration or credentials. Existing group undo/project persistence paths are reused. Existing individual-layer and global export paths remain unchanged.

## Measured / checked
- DOM fixture on a 1024 square: union bounds x=20, y=10, width=70, height=20 (stubbed geometry, not painted-pixel measurement).
- Composite contains two members; gradients, CSS, text and transforms retained, with no duplicate IDs or unresolved resources. Authored 2s begin, 3s duration and indefinite repeat unchanged. Source SVG remains byte-identical through snapshot/group/rename/ungroup checks.
- Actual group save through isolated IndexedDB; reopened store retains merged SVG and two portable member records.
- File menu Save binding checked.
- 10 existing Smart Import DOM/IndexedDB regression groups pass.
- Anonymous page load: no uncaught application exception. Missing shared AI module falls back to existing local module; missing favicon also reported.

Run: `node --experimental-default-type=module checks/group-items.mjs` and `node --experimental-default-type=module checks/smart-import-queue.mjs` with jsdom and fake-indexeddb installed under `/tmp/v96-check-tools`.

## Not tested / boundaries
- Browser interaction, rendered/pixel comparisons, actual group download, codec completion, full undo/redo, Library drag-back in a browser, signed-in cloud and other browsers.
- Live groups and group Library records remain ungroupable. Standalone exported SVG is combined artwork, not an editable project package with editor group history; use Project ZIP for full project round trips.
- Video groups use PNG/video export or Project ZIP; SVG Library group transfer refuses video members rather than discarding their source media.
- No further v100 artwork preview port or Smart Import work was performed.
