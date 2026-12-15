// Playback paths and choices from fx-tempo-manifest.json (OGG-only supplied pack).
export const BPM_CHOICES = [90,100,110,120,130,140,150,160,180,200];
export const PULSE_STYLES = [
  {
    "id": "classic",
    "label": "Classic Crystal Pulse (original v1 / Pulse 3)",
    "sourceFilename": "tetrais-pulse-3-xxbpm.mp3",
    "sourceBpmEstimate": 120,
    "bpmInferredNotVerified": true,
    "durationAtSourceSeconds": 8,
    "formats": [
      "ogg"
    ],
    "pathTemplate": "audio/tempo/classic/{format}/tetrais-pulse-classic-{bpm3}bpm.{format}",
    "bpmValues": [
      90,
      100,
      110,
      120,
      130,
      140,
      150,
      160,
      180,
      200
    ]
  },
  {
    "id": "pulse-2",
    "label": "Pulse 2 — Digital Ticks",
    "sourceFilename": "tetrais-pulse-2-90bpm.mp4",
    "sourceBpmEstimate": 160,
    "bpmInferredNotVerified": true,
    "durationAtSourceSeconds": 6,
    "formats": [
      "ogg"
    ],
    "pathTemplate": "audio/tempo/pulse-2/{format}/tetrais-pulse-pulse-2-{bpm3}bpm.{format}",
    "bpmValues": [
      90,
      100,
      110,
      120,
      130,
      140,
      150,
      160,
      180,
      200
    ]
  },
  {
    "id": "pulse-4a",
    "label": "Pulse 4A — Electronic Groove",
    "sourceFilename": "tetrais-pulse-4-xxbpm.wav",
    "sourceBpmEstimate": 120,
    "bpmInferredNotVerified": true,
    "durationAtSourceSeconds": 8,
    "formats": [
      "ogg"
    ],
    "pathTemplate": "audio/tempo/pulse-4a/{format}/tetrais-pulse-pulse-4a-{bpm3}bpm.{format}",
    "bpmValues": [
      90,
      100,
      110,
      120,
      130,
      140,
      150,
      160,
      180,
      200
    ]
  },
  {
    "id": "pulse-4b",
    "label": "Pulse 4B — Electronic Groove Variation",
    "sourceFilename": "tetrais-pulse-4-xxbpm(1).wav",
    "sourceBpmEstimate": 120,
    "bpmInferredNotVerified": true,
    "durationAtSourceSeconds": 8,
    "formats": [
      "ogg"
    ],
    "pathTemplate": "audio/tempo/pulse-4b/{format}/tetrais-pulse-pulse-4b-{bpm3}bpm.{format}",
    "bpmValues": [
      90,
      100,
      110,
      120,
      130,
      140,
      150,
      160,
      180,
      200
    ]
  },
  {
    "id": "pulse-5",
    "label": "Pulse 5 — Percussive Groove",
    "sourceFilename": "tetrais-pulse-5-xxbpm.wav",
    "sourceBpmEstimate": 120,
    "bpmInferredNotVerified": true,
    "durationAtSourceSeconds": 8,
    "formats": [
      "ogg"
    ],
    "pathTemplate": "audio/tempo/pulse-5/{format}/tetrais-pulse-pulse-5-{bpm3}bpm.{format}",
    "bpmValues": [
      90,
      100,
      110,
      120,
      130,
      140,
      150,
      160,
      180,
      200
    ]
  }
];
// Measured 5%-peak attacks minus 10ms; quiet pre-impact material is intentionally
// skipped for responsive gameplay, not claimed to be silence. Masters stay intact.
export const FX_START_OFFSETS = Object.freeze({
  'line-clear-1':1.333, 'line-clear-2':1.219, 'line-clear-3':1.128,
  'line-clear-4plus':1.173, 'rotate-z':.247, 'e-shape-unlocked':.625,
});
export const FX_EVENTS = [
  {
    "id": "line-clear-1",
    "label": "Line clear · 1",
    "event": "lineClear1",
    "file": "audio/fx/tetrais-fx-line-clear-1.wav",
    "durationSeconds": 2,
    "enabledByDefault": true
  },
  {
    "id": "line-clear-2",
    "label": "Line clear · 2",
    "event": "lineClear2",
    "file": "audio/fx/tetrais-fx-line-clear-2.wav",
    "durationSeconds": 2,
    "enabledByDefault": true
  },
  {
    "id": "line-clear-3",
    "label": "Line clear · 3",
    "event": "lineClear3",
    "file": "audio/fx/tetrais-fx-line-clear-3.wav",
    "durationSeconds": 2,
    "enabledByDefault": true
  },
  {
    "id": "line-clear-4plus",
    "label": "Line clear · 4+",
    "event": "lineClear4plus",
    "file": "audio/fx/tetrais-fx-line-clear-4plus.wav",
    "durationSeconds": 2,
    "enabledByDefault": true
  },
  {
    "id": "bonus-achieved",
    "label": "Bonus achieved",
    "event": "bonusAchieved",
    "file": "audio/fx/tetrais-fx-bonus-achieved.wav",
    "durationSeconds": 1,
    "enabledByDefault": true
  },
  {
    "id": "rotate-x",
    "label": "Rotation X",
    "event": "rotateX",
    "file": "audio/fx/tetrais-fx-rotate-x.wav",
    "durationSeconds": 0.4865,
    "enabledByDefault": true
  },
  {
    "id": "rotate-y",
    "label": "Rotation Y",
    "event": "rotateY",
    "file": "audio/fx/tetrais-fx-rotate-y.wav",
    "durationSeconds": 0.4865,
    "enabledByDefault": true
  },
  {
    "id": "rotate-z",
    "label": "Rotation Z",
    "event": "rotateZ",
    "file": "audio/fx/tetrais-fx-rotate-z.wav",
    "durationSeconds": 0.4865,
    "enabledByDefault": true
  },
  {
    "id": "game-over",
    "label": "Game Over",
    "event": "gameOver",
    "file": "audio/fx/tetrais-fx-game-over.wav",
    "durationSeconds": 1.28,
    "enabledByDefault": true
  },
  {
    "id": "high-score",
    "label": "New High Score",
    "event": "highScore",
    "file": "audio/fx/tetrais-fx-high-score.wav",
    "durationSeconds": 1.2,
    "enabledByDefault": true
  },
  {
    "id": "e-shape-unlocked",
    "label": "E-shape Unlocked",
    "event": "eShapeUnlocked",
    "file": "audio/fx/tetrais-fx-e-shape-unlocked.wav",
    "durationSeconds": 1.08,
    "enabledByDefault": true
  }
].map(event => ({ ...event, startOffsetSeconds: FX_START_OFFSETS[event.id] || 0, src: new URL('../../' + event.file, import.meta.url).href }));

// gameSpeed is already difficulty-adjusted. Snap one beat/drop to a supplied loop.
export function bpmForGameSpeed(ms) {
  const target = 60000 / Math.max(1, Number(ms) || 600);
  return BPM_CHOICES.reduce((best, bpm) => Math.abs(bpm - target) < Math.abs(best - target) ? bpm : best);
}
