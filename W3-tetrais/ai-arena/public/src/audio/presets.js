// Gameplay FX presets are independent of the music playlist.
const SYNTHESIS = {
  move: [{ type: 'sine', freq: 180, duration: 0.05 }],
  rotation: {
    x: { start: 120, end: 80, duration: 0.3, volume: 0.4, wave: 'sawtooth' },
    y: { start: 110, end: 70, duration: 0.3, volume: 0.3, wave: 'sawtooth' },
    z: { start: 100, end: 60, duration: 0.3, volume: 0.2, wave: 'sawtooth' },
  },
  lineClear: { start: 100, end: 40, duration: 0.6, volume: 0.3, wave: 'triangle' },
};

export const CRYSTAL_SAMPLES = Object.freeze({
  lineClear: [1, 2, 3, '4plus'].map(count =>
    new URL('../../audio/fx/tetrais-fx-line-clear-' + count + '.wav', import.meta.url).href),
  bonus: new URL('../../audio/fx/tetrais-fx-bonus-achieved.wav', import.meta.url).href,
});

export const FX_PRESETS = Object.freeze([
  { id: 'crystal', name: 'Crystal Line Clear', synthesis: SYNTHESIS, samples: CRYSTAL_SAMPLES },
  { id: 'synth', name: 'Original Synth', synthesis: SYNTHESIS },
]);
