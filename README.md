# SmΔrt Portal - 3D Interactive Hub

**Version:** v1beta
**Updated:** February 13, 2026  
**Developer:** BenDes | SmΔrt Coding  

---

## Overview

**SmΔrt Portal** is the flagship project of the SmΔrt Coding channel - an interactive 3D hub built with Three.js.

### Key Features:

- 3D GLB Model - Interactive with orbit controls
- Mobile Tilt Controls - Device orientation API
- SmΔrt Brand Colors - Cyan/Yellow/Green
- Minimalist Control Bar - Responsive layout
- Spatial Audio - Immersive sound
- Widget System - CSS3D embedded SPAs
- Browser Compatibility - Firefox/Safari optimized

---

## v1beta public preview

- `/api-settings/` serves restricted Settings for personal BYOK and local Ollama. The Portal shares its Settings bridge from `/lib/`.
- `/widgets/clipboard/` and `/widgets/clipboard/smart-svg-editor.html` serve W1.
- `/smart-color-picker/` opens the same hosted picker used by SVG Editor.
- `/widgets/player_widget.html` serves W2.
- Wheel 3–9 opens the offline W3 Arena and Match Archive.
- Studio remains a linked entry. Media Forge and the four remaining numbered app slots do not have a public bundle in this snapshot.

## Quick Start

```powershell
# Run from this Portal folder
python -m http.server 5511 --bind 127.0.0.1
```

Open http://localhost:5511/ to test the Portal with these routes at the web root.

---

## Browser Compatibility

| Browser     | Status     | Notes                         |
| ----------- | ---------- | ----------------------------- |
| Chrome/Edge | ✅ Full    | Best experience               |
| Firefox     | ⚠️ Limited | 3D games auto-open in new tab |
| Safari      | ⚠️ Limited | Same as Firefox               |

### Firefox/Safari Optimizations:

- WebGL: Solid dark background (no alpha)
- CSS3D panels: No border-radius, solid backgrounds
- Header buttons: Rectangular (4px radius)
- TetrAIs: Auto-opens in popup window
- New Tab button 🔗: Pulsing highlight

---

## Brand Style Guideline

- Shared CSS tokens live in `assets/style/smart-brand.css`. Add `<link rel="stylesheet" href="/assets/style/smart-brand.css">` to inherit fonts, gradients, and button styles.
- Centralized metadata (logos, slogan, canonical URLs, formatting preferences) is stored in `assets/style/smart-brand-config.json` and can be overridden from the portal’s “Brand Controls” panel (meta sidebar).
- Full instructions plus snippets for agent prompts are documented in `docs/SMART_BRAND_STYLE_GUIDE.md`.

---

## Mobile Controls

| Control         | Action                   |
| --------------- | ------------------------ |
| Tilt left/right | Rotate model             |
| Tilt forward    | Zoom in                  |
| Tilt back       | Zoom out                 |
| Touch drag      | Rotate/Pan               |
| Pinch           | Zoom (toggle via icon)   |
| Zoom slider     | Inverted: 9=close, 1=far |

---

## Version History

| Version  | Date         | Changes                                        |
| -------- | ------------ | ---------------------------------------------- |
| v3.9vs   | Feb 13, 2026 | Firefox/Safari CSS3D fixes, TetrAIs auto-popup |
| v3.8.2vs | Feb 13, 2026 | Zoom inversion (9=close), max zoom 9.0         |
| v3.8.1vs | Dec 4, 2025  | Fix tilt zoom                                  |
| v3.8vs   | Dec 4, 2025  | Control bar + tilt                             |

---

## SmΔrt Coding Channel

Portal is the primary showcase for SmΔrt Coding YouTube channel.

- AI-assisted development tutorials
- Environmental technology tools
- Open-source collaboration

---

**BenDes | SmΔrt Coding**
