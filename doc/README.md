# Portal user guide

## Navigation

Use the 3D wheel grid to explore SmΔrt Collection applications. Orbit, pan, zoom and touch navigation are available through the Portal's existing controls. The direct app list is available at `/W1-widgets/`.

| Control | Behaviour |
|---|---|
| Thumbnail | Focus the selected wheel; upgrade its preview on zoom when a source is configured |
| Camera | Open the configured extended demonstration |
| Question mark | Open the configured information/documentation link |
| WebSim/Vercel icon | Launch the configured available platform |
| TetrAIs rectangle | Open the Arena panel |
| Ctrl+Shift+D | Development controls, Wheel Media and button actions |
| Ctrl+Shift+A | Restricted API Settings |

Unavailable button actions are hidden. W1/W2 thumbnails retain their existing embedded static artwork until new assets are supplied.

## Media

An application can use a fixed 512 × 512 image, lightweight looping 512 × 512 WebM and a higher-resolution 1024 × 1024 WebM. Longer narrated tutorials are distinct from the short preview. The single configuration file is `config/smart-collection-linked-data.json`.

The current media controller switches resolution according to zoom and the configured release policy. A guided sequential storyboard with one-shot preview completion and interruption is planned, not yet implemented by this cleanup.

## Local services

The public/restricted settings edition supports personal API credentials and configured local AI services. Never include your key files or Vault exports in a tutorial ZIP. TetrAIs in this snapshot is the public practice/replay edition; do not represent it as the private live provider Arena.
