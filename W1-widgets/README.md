# W1 widgets

Place this folder at the Portal root alongside `00-api-settings/`, `W2-player-widget/` and `W3-tetrais/`. Use the integrated release for the first migration. The folder-only archive is for updating an already migrated Portal.

Run `python -m http.server 5510 --bind 127.0.0.1` from the Portal root. Open http://127.0.0.1:5510/W1-widgets/ and check each tool.

| Tool | Entry relative to W1-widgets/ |
| --- | --- |
| Clipboard Manager | `clipboard/index.html` |
| SVG Editor | `clipboard/smart-svg-editor.html` |
| Color Picker | `clipboard/color/smart-color-picker.html` |
| Cloudinary Manager | `cloudinary-manager/index.html` |

Clipboard, SVG Editor and Color Picker share code and assets. Keep them together. The generated bundle is listed in `clipboard/public-files.json`. To rebuild it from the upstream Widgets checkout, see `tools/build-clipboard.mjs` in the Portal.

The Portal supplies shared styles in `assets/style/`, navigation in `src/clipboard-portal.js`, settings integration in `lib/` and the settings app in `00-api-settings/`. The integrated release also updates the Portal registry and legacy redirects in `vercel.json`. A plain local HTTP server only serves physical paths.
