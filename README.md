# SmΔrt Collection Portal

**BenDes | SmΔrt Coding** · Self-made Δ in real time

Interactive 3D application launcher and tutorial hub for the SmΔrt Collection. The Portal uses browser-native JavaScript, Three.js, a Blender-authored GLB and modular web applications.

**Snapshot:** v2g, V003 scene, 27 December 2026. This is a cleaned local tutorial candidate, not a published production release.

- Website: [smdeltart.com](https://smdeltart.com/)
- Repository: [SmDeltArt/portal](https://github.com/SmDeltArt/portal)

## Run locally

From the extracted Portal folder (the folder containing `index.html`):

```powershell
python -m http.server 5510 --bind 127.0.0.1
```

Open [http://127.0.0.1:5510/](http://127.0.0.1:5510/). Serve the Portal at the web root; do not open it with `file://` or nest it beneath an extra URL path when testing.

Use the numbered paths locally. Only Vercel applies the legacy redirects in `vercel.json`. This light package omits the full 01 and 02 apps. Keep your local copies and Git history.


The 3D core vendors Three.js r160 and GSAP 3.12.2. No npm dependency installation is required for the base Portal. Some embedded widgets use external CDN scripts; internet access may be needed for those widgets. External services and AI APIs remain optional and require the user's own credentials.

For development checks with Node.js 24:

```powershell
npm test
npm run lint
```

## What is included

| Entry | Purpose |
|---|---|
| `/` | 3D Portal and application-list fallback |
| `/W1-widgets/` | Direct navigation to available tools |
| `/00-api-settings/` | Restricted personal-key (BYOK) and local-model settings |
| `/W1-widgets/clipboard/` | Reviewed public Clipboard Manager bundle |
| `/W1-widgets/clipboard/smart-svg-editor.html` | Smart SVG Editor |
| `/W1-widgets/cloudinary-manager/` | Cloudinary Manager |
| `/W2-player-widget/player_widget.html` | Smart Player, with a local tutorial sample playlist |
| `/W2-player-widget/tutorials.html` | Video tutorial library |
| `/W3-tetrais/ai-arena/public/arena/battle/index.html` | Public TetrAIs practice/replay Arena |

**Streaming Studio and Media Forge application directories are deliberately absent in this lightweight snapshot.** Studio's existing professional link is external; its local tutorial is included. Media Forge has a local presentation, not a bundled application. No professional or non-profit project is merged into this collection.

## Start the tutorial

- Use the primary thumbnail to focus the camera; available thumbnail videos run at 512 and swap to 1024 on zoom with the existing Wheel Media policy.
- Camera icons open configured extended presentations; question-mark icons open the configured information target.
- Platform icons are shown only when their destinations are configured and activated.
- The single TetrAIs rectangle opens its configured Arena panel.
- **Ctrl+Shift+D** opens the Portal debug/control panel; **Ctrl+Shift+A** opens API Settings.
- If 3D cannot start, the Portal offers a direct app-list fallback.

See [the user guide](doc/README.md) for controls and content conventions.

## Project structure

```text
portal/
├── index.html                 # Portal entry
├── style.css
├── src/                       # Portal scene, controls, media and navigation
├── lib/                       # Shared adapters and version-pinned vendor modules
├── config/
│   └── smart-collection-linked-data.json  # Single application/media registry
├── assets/
│   ├── smrt-panels-support-v003.glb       # Single active 3D scene
│   ├── wheel/                 # Static 512, looping 512 and zoom 1024 assets
│   └── style/                 # Shared brand tokens
├── 00-api-settings/           # Restricted local API Settings app
├── W1-widgets/                # Tools hub
│   ├── clipboard/             # Clipboard Manager, SVG Editor and Color Picker
│   └── cloudinary-manager/    # Cloudinary Manager
├── W2-player-widget/          # Player and tutorial library
├── W3-tetrais/                # Public practice/replay edition
├── doc/                       # User documentation
├── .doc/                      # Development audit, local review
├── tests/                     # Node checks
└── tools/                     # Reviewed W1 bundle-generation tool
```

The canonical registry controls exact GLB object names, button visibility, media URLs and app routes. Modify the registry instead of adding duplicate configuration files. The generated W1 bundle and its integrity manifest should be updated through the official Widgets source/build workflow, not by copying another full Widgets tree into the Portal.

## Licensing and contributions

See [NOTICE.md](NOTICE.md) for ownership, third-party notices and distribution considerations. No new license for BenDes's own source code or media has been selected by this cleanup. Review rights to all media before public distribution.

Local validation results and the cleanup inventory are in [.doc/RELEASE-AUDIT.md](.doc/RELEASE-AUDIT.md). Keep production unchanged until tested and approved.
