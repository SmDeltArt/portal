# Portal clean release audit • 2026-12-27

## Status and scope

Cleaned supplied `261227-portal-light-no-01-02.zip` into a new flat-root tutorial snapshot. The GitHub repository `SmDeltArt/portal` was inspected read-only; no GitHub write or Vercel deployment was made. Original snapshot remains the backup. V2g version identifier retained; V003 model activated.

## Removed from the release copy

- Entire captured `.git/` directory (about 204 MB of history, logs and metadata); the ZIP is intended for a fresh local folder, not to replace a repository's existing Git metadata.
- Historical `.docs/` patches and duplicate W1 integration review files; machine-specific `AGENTS.local.md`; ignored architecture report.
- Superseded GLB files (`Panels-support.glb`, V001, V002) and duplicate V003 registry. The active V003 GLB and single canonical registry are retained.
- Full legacy `W1-widgets/` and standalone `smart-color-picker/` copies. The active tools now live in W1. Legacy URLs use Vercel redirects without duplicate app directories. The reviewed deployment artifact under `W1-widgets/clipboard/`, its 243-entry file manifest, Cloudinary widget, W2 and public W3 remain.
- Duplicated `public/assets/style/` tree, unreferenced old logo fragments and unreferenced Portal voice-recorder/image modules.
- Duplicate Studio tutorial copy, older misspelled 512 WebM, unused raw Media Forge authoring takes, banners and standalone Portal soundtrack/audio assets not consumed by the current runtime. Final static/512/1024 assets plus both extended tutorial videos remain.
- Unrelated external sample playlist content. The default W2 playlist now contains the two supplied local tutorial videos. Existing user playlists in browser storage are unaffected by the file cleanup.

The original ZIP should remain available if any removed authoring take, private development file or old asset is needed later. The public TetrAIs assets, playback alternatives, replays and licensing notices were retained rather than guessed at or stripped.

## Corrected

- Activated V003 in `src/main.js`; integrated previous model/JSON corrections. All concrete model IDs and button actions resolve to the actual model.
- Repaired the duplicated Doc Forge static artwork on `Wheel_2-4` using the supplied SVG Studio JPEG; no new artwork was invented. W1/W2 remain unchanged.
- Standardized the 12 final WebM paths across the six application cards; all six poster images are retained.
- Updated registry-based button dispatch and visibility (including Studio strip, TetrAIs rectangle, video/info button numbers) and V003's individually exported animation clips.
- Missing imported Three.js build restored from upstream GitHub r160. Git blob SHA-1: `9807b610d02fd0a1833fa7ceae44239652c78f3c`. The supplied vendor MIT license is retained.
- Corrected broken settings historical-data URL, W2 favicon script, W3 scoring help link, and old popup/widget destinations. Fullscreen uses the original embedded GLB texture and a locally drawn exit icon rather than missing PNGs.
- Streaming Studio and Media Forge app folders were excluded by the source ZIP itself. Studio launches the already configured external professional URL; Media Forge links to its local tutorial, and broken local launch buttons are hidden. No additional application files from the private ecosystem were imported.
- Replaced stale title-to-missing-Earth-Fever route with the existing independent topic.earth site. No non-profit code/finances/content were merged.
- Updated root metadata, used a static PNG render of the existing logo, removed obsolete GitHub repository metadata, and aligned documentation with actual entry points.
- Added portable AGENTS.md, user docs, NOTICE and development audit. No project-wide source/media license was invented. Existing third-party notices remain.
- Tests now run the entire local suite instead of only wheel-thumbs tests; old V001-delta assertions updated to verify the V003 contract rather than removed historical files.

## Validation

- 36 Node tests: 34 passed, 0 failed, 2 skipped. The skipped tests require the separate upstream Widgets checkout and validate builder collision protection; the supplied public artifact's integrity manifest passes.
- Syntax checks of the Portal modules pass.
- All parsed local HTML/CSS links and relative ESM imports resolve after correction (static scan; dynamically constructed URLs still need runtime testing).
- Local static-server checks: HTTP 200 for 26 root, widget, model, config, vendor and media routes.
- V003 reopened in Blender 4.3.2, with 57 scene objects and five animation actions.
- Verified actual six 512/1024 pairs with ffprobe; previews are about 9–10 seconds long. No video/music was fetched or generated.
- No obvious standard-format API tokens/private-key markers found in scanned text. This is not a comprehensive secrets audit.

## Remaining review before production

1. Browser rendering and real pointer/iframe interaction were not fully tested: local Chromium executable was unavailable in this environment. Test 3D, fullscreen, button visibility, all panels and mobile on the user's actual browsers.
2. Check browser compatibility and CDN-dependent W2/W3 features; verify Studio external URL in the actual public environment, and add real Media Forge link when available.
3. W1/W2 static thumbs remain the owner's pending artwork changes; add 512/1024 media if desired.
4. The existing automatic resolution-swap controller remains intact; the future one-shot zoom preview with auto-return, outside click/Escape and sequential guided storyboard is **not** completed in this cleanup.
5. Ensure deployment excludes local development docs; .vercelignore provides CLI exclusions, but Git-integrated deployment output was not tested. Review copyright/media rights before public distribution.
6. Keep original Git metadata in the actual repository. Test in a new separate local folder first, then compare/merge into the existing checkout. Do not simply overlay the ZIP: that would leave removed files behind.
