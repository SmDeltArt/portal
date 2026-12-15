// TetrAIs 3D Game Constants and Configuration

export const GRID_CONFIG = {
  DEFAULT_WIDTH: 10,
  DEFAULT_HEIGHT: 22,
  DEFAULT_DEPTH: 10,
  MIN_DEPTH: 1,
  MAX_DEPTH: 10,
  BLOCK_SIZE: 1,
  DEFAULT_FIX_PIECE_MAX: 25,
  BASE_GAME_SPEED: 600,
  MIN_GAME_SPEED: 100,
  BONUS_PER_CLEARED_LINE: 5,
};

export const TETROMINO_SHAPES = [
  {
    name: 'I-Shape',
    color: 0x00ffff,
    active: true,
    blocks: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: -1, z: 0 },
      { x: 0, y: -2, z: 0 },
    ],
  },
  {
    name: 'O-Shape',
    color: 0x2ff82,
    active: true,
    blocks: [
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
      { x: 0, y: -1, z: 0 },
      { x: 1, y: -1, z: 0 },
    ],
  },
  {
    name: 'T-Shape',
    color: 0x800080,
    active: true,
    blocks: [
      { x: 0, y: 0, z: 0 },
      { x: -1, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
      { x: 0, y: -1, z: 0 },
    ],
  },
  {
    name: 'L-Shape',
    color: 0xffa500,
    active: true,
    blocks: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: -1, z: 0 },
      { x: 0, y: -2, z: 0 },
      { x: 1, y: -2, z: 0 },
    ],
  },
  {
    name: 'S-Shape',
    color: 0x00ff00,
    active: true,
    blocks: [
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
      { x: 0, y: -1, z: 0 },
      { x: -1, y: -1, z: 0 },
    ],
  },
  {
    name: 'H-Shape',
    color: 0x82ff82,
    active: false,
    unlockScore: 16000,
    speedBonus: 130,
    blocks: [
      { x: -1, y: 1, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: -1, y: -1, z: 0 },
      { x: 0, y: -1, z: 0 },
      { x: 1, y: -1, z: 0 },
    ],
  },
  {
    name: 'E-Shape',
    color: 0x8aff8a,
    active: false,
    unlockScore: 6000,
    speedBonus: 100,
    blocks: [
      { x: -1, y: 1, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: -1, y: 0, z: 0 },
      { x: -1, y: -1, z: 0 },
      { x: 0, y: -1, z: 0 },
    ],
  },
  {
    name: 'Z-Shape',
    color: 0xffd07a,
    active: false,
    unlockScore: 26000,
    speedBonus: 160,
    blocks: [
      { x: -1, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 0, y: -1, z: 0 },
      { x: 1, y: -1, z: 0 },
      { x: 1, y: -2, z: 0 },
      { x: 2, y: -2, z: 0 },
    ],
  },
  {
    name: 'X-Shape',
    color: 0xff9494,
    active: false,
    unlockScore: 36000,
    speedBonus: 200,
    blocks: [
      { x: -1, y: 1, z: 0 },
      { x: 1, y: 1, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: -1, y: -1, z: 0 },
      { x: 1, y: -1, z: 0 },
    ],
  },
];

// Existing multiplayer rules stay pinned until a protocol negotiates a new schedule.
export const LEGACY_CAMPAIGN_STAGES = [
  { depth: 2, unlockRequired: 1 },
  { depth: 4, unlockRequired: 2 },
  { depth: 4, unlockRequired: 2 },
  { depth: 6, unlockRequired: 3 },
  { depth: 8, unlockRequired: 3 },
  { depth: 10, unlockRequired: 3 },
];

export const CAMPAIGN_STAGES = Array.from({ length: 10 }, (_, index) => ({
  depth: index + 1,
  targetScore: (index + 1) * 3000,
}));
export const CAMPAIGN_PROGRESSION = 'depth-1-10-score-v2';

export function campaignStageTarget(stage) {
  if (stage.targetScore !== undefined) return stage.targetScore;
  const thresholds = TETROMINO_SHAPES.filter(shape => shape.unlockScore).map(shape => shape.unlockScore).sort((a,b)=>a-b);
  return thresholds[stage.unlockRequired - 1];
}

export const CAMPAIGN_DIFFICULTY_MAP = {
  easy: { multiplier: 1, label: 'EASY', next: 'medium' },
  medium: { multiplier: 1.5, label: 'MEDIUM', next: 'hard' },
  hard: { multiplier: 2, label: 'HARD', next: 'easy' },
};

export const SCORE_MAP = {
  1: 100,
  2: 200,
  3: 300,
  4: 400,
  5: 500,
  6: 600,
  7: 700,
  8: 800,
  9: 900,
  10: 1000,
  11: 1100,
  12: 1200,
};

export function calculateScore({ difficultyMultiplier = 1, totalCleared, bonusMultiplier = 1 }) {
  const cleared = Math.min(Math.max(0, Math.trunc(totalCleared)), 12);
  const basePoints = SCORE_MAP[cleared] || 0;
  return Math.round(basePoints * difficultyMultiplier * bonusMultiplier);
}

export const BONUS_CHALLENGE_OPTIONS = [
  'Clear 1 horizontal line',
  'Clear 1 vertical line',
  'Clear 2 horizontal lines',
  'Clear 2 vertical lines',
  'Clear 2 parallel lines',
  'Clear 2 perpendicular lines',
  'Clear 3 horizontal lines',
];

export const BONUS_REWARD_OPTIONS = [5, 10, 15];
export const BONUS_TIME_OPTIONS = [30, 35, 20, 25];

// Full rows are reported as Y layers at depth one. Each is one horizontal line.
export function bonusHorizontalLines(cleared, depth) {
  return cleared.linesClearedX + (depth === 1 ? cleared.layersClearedY : 0);
}
export function bonusChallengeOptions(depth) {
  return BONUS_CHALLENGE_OPTIONS.filter(description => depth === 1
    ? /horizontal/.test(description)
    : depth <= 6 ? !/vertical|perpendicular/.test(description) : true);
}
