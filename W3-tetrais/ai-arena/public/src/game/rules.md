# TetrAIs scoring reference

This document describes the public TetrAIs build bundled in the Portal snapshot.

- Each cleared unit earns 100 base points, independent of grid depth.
- Count cleared Y layers, X lines, Z lines, and two additional units for a perpendicular-clear event.
- Cap simultaneous clear units at 12.
- Final points = round(base points × difficulty multiplier × earned bonus multiplier).
- Difficulty multipliers displayed by the game are Easy 1×, Medium 1.5× and Hard 2×.
- Earned challenge rewards may apply 5×, 10× or 15×. Without a reward, the bonus multiplier is 1.
- Additional shapes unlock at 6,000, 16,000, 26,000 and 36,000 points.

For implementation details, see `constants.js` and `TetraisEngine.js` in this directory. The in-game controls and scoring screen remain the authoritative user interface. This is a local practice/replay edition; live provider features are not enabled by the bundled public edition.
