# SmΔrt Collection Portal

## Start with the board

All nine tiles play muted 512 × 512 previews with staggered starts. Each has a fixed image for fallback. Selecting one of the six narrated tiles moves the camera to face it and plays the 1024 × 1024 clip once, from the beginning. Zooming the whole scene leaves the board in preview mode.

| Control | What happens |
|---|---|
| Studio tile, including the lettering | Plays the short introduction |
| Studio camera | Plays the 63.77-second demonstration directly on the left curved panel |
| Studio question mark | Opens the local HTML guide |
| Studio triangle | Opens the external Studio site |
| Media Forge camera | Plays its keyed presentation on the left panel |
| W1 · SmΔrt Widgets | Opens Clipboard. Access the SVG Editor and other tools from its panel |
| W2 · Player Widget | Opens the playlist paused. Choose **Portal intro** to replay the guide |
| W3 · TetrAIs | Opens the Arena in a wide panel |
| Speaker | Switches sound on or off. Muting pauses the active Portal presentation |
| SmΔrt Chat | Opens the remote chat in a fitted panel. Use ↗ to open it separately |
| Sliders | Zoom, rotate or pan the board. The adjacent buttons toggle each control |
| **Ctrl+Shift+D** | Edit wheel media and button actions. Export the registry to keep changes |
| **Ctrl+Shift+A** | Open the public API Settings panel |

## Listen to the guide

On a first visit the Portal attempts to play two narrated clips over the board. If your browser requires interaction, choose **Play with sound**. Moving straight to the controls during startup cancels that automatic attempt. Completing or dismissing the guide saves a local flag for this browser and origin. Choose **Intro** any time to watch again. Reduced motion keeps the still images, skips automatic playback and removes camera transitions.

**Previous** and **Next** move through the current set of chapters, short previews or demonstrations. Use the center play/pause control or Space to pause. Drag the progress bar to seek. Select **Board**, Stop, X, press Escape or tap the background to return early. A completed wheel clip returns to the board automatically.

## Change the sequence

Edit `config/smart-collection-linked-data.json`. The top-level registry entry contains `_presentation.intro.clips`. Each cue is an array containing a start time, end time in seconds, exact scene object name and label. Cues follow the media clock through pauses and seeks. Increment the intro version if visitors should see a replacement guide once.

Each `thumb-512` refers to an idle loop. The optional `thumb-loop-range` selects a readable portion in seconds. Remove that range when replacing the artwork. Use `thumb-1024` for a local WebM or MP4 with sound. Use the camera action to select a longer demonstration. Keep the 3D object IDs and button names in sync with the GLB.

## Local services

Use personal keys or configured local models in API Settings. Keep key files and Vault exports outside the tutorial folder. Embedded services can depend on network access and browser permissions.
