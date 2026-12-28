# SmΔrt Collection Portal

**BenDes | SmΔrt Coding** · Self-made Δ in real time

Interactive 3D application launcher and tutorial hub for the SmΔrt Collection. The Portal uses browser-native JavaScript, Three.js, a Blender-authored GLB and modular web applications.

Tutorial snapshot updated 28 December 2026 · V003 scene · [SmDeltArt/portal](https://github.com/SmDeltArt/portal)

## Run locally

In the extracted folder containing `index.html`, start a local web server.

```powershell
python -m http.server 5510 --bind 127.0.0.1
```

Open [the Portal](http://127.0.0.1:5510/). Use the server root so absolute paths resolve correctly. The base Portal and the W2 player include their browser libraries. Internet access is needed for remote apps and some embedded tools.

Run `npm test` and `npm run lint` with Node 24 for development checks.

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

The snapshot retains the existing 01 and 02 source folders. The Studio triangle opens the configured external site. The demonstrations play locally.

## Start the tutorial

- Play **Intro** or select **Portal intro** in Player Widget.
- Choose one of the six narrated tiles to watch its short preview once. The camera returns when playback finishes.
- The Studio camera opens the complete demonstration. The question mark opens the local guide.
- Use **Board**, Escape, Stop, X or click outside to return early.
- Open the scene controls with **Ctrl+Shift+D** and API Settings with **Ctrl+Shift+A**.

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
│   ├── intro/                 # Two narrated avatar chapters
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

See the [presentation review](.doc/PRESENTATION-REVIEW.md) for the current snapshot and the [historical cleanup notes](.doc/RELEASE-AUDIT.md) for the earlier archive.
