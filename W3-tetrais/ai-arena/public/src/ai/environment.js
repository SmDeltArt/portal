import { createGame } from '../game/api.js';
import { SCORE_MAP, CAMPAIGN_DIFFICULTY_MAP, BONUS_REWARD_OPTIONS } from '../game/constants.js';

export const AI_RULES_VERSION = 'tetrais-3d-rules-v8';
export const LEGACY_AI_RULES_VERSION = 'tetrais-3d-rules-v7';

const BONUS_CONDITIONS = {
  'Clear 1 horizontal line': 'At least one X-axis line (or full Y layer at depth 1) and no Z-axis lines.',
  'Clear 1 vertical line': 'At least one Z-axis line and no X-axis lines.',
  'Clear 2 horizontal lines': 'At least two X-axis lines (or full Y layers at depth 1).',
  'Clear 3 horizontal lines': 'At least three X-axis lines (or full Y layers at depth 1) on the same lock.',
  'Clear 2 vertical lines': 'At least two Z-axis lines.',
  'Clear 2 parallel lines': 'At least two X-axis lines or at least two Z-axis lines.',
  'Clear 2 perpendicular lines': 'At least one X-axis line and at least one Z-axis line.',
};

// Shared, detached snapshot for the local Pilot adviser and agent-turn protocol.
export function getBonusContext(engine) {
  const challenge = engine.bonusChallengeActive && engine.currentBonusChallenge;
  const active = !!challenge && challenge.remaining > 0;
  return {
    active,
    challenge: active ? { ...challenge } : null,
    condition: active ? BONUS_CONDITIONS[challenge.description] || 'Unknown condition; no bonus predicted.' : null,
    clock: engine.sharedBonusClock || (engine.deterministic ? 'simulation' : 'unpaused real time'),
  };
}

export function buildAgentTurn(engine) {
  const observation = engine.getObservation();
  observation.grid = Object.keys(observation.grid).sort();
  if (observation.currentPiece) {
    observation.currentPiece.blocks = observation.currentPiece.blocks.map(({ x, y, z }) => ({ x, y, z }));
  }
  observation.projectedPiece = observation.projectedPiece.map(({ x, y, z }) => ({ x, y, z }));
  if (observation.nextPiece) {
    observation.nextPiece.blocks = observation.nextPiece.blocks.map(({ x, y, z }) => ({ x, y, z }));
  }
  return {
    protocol: AI_RULES_VERSION,
    instructions: [
      'Return a JSON object with an actions array containing a short plan (up to 20 actions) ending in hardDrop when possible.',
      'The piece falls toward decreasing Y. X and Z are the horizontal axes; a rotation is 90 degrees around the first block.',
      'Compare complete Y layers, multiple X-axis lines and, above depth 6, Z-axis lines and perpendicular X/Z clears on the same layer. A full Y layer is removed before ordinary lines; do not count the same cells again as X/Z lines. Use actual clear units, difficulty and a valid earned bonus to compare points.',
      'Deliberately evaluate both dz=-1 and dz=+1 moves and z/-z rotations whenever legal. Z movement changes lanes; Z rotation changes the piece orientation in the X-Y plane. Never hardDrop before comparing reachable line-filling placements.',
      'Use projectedPiece to compare reachable landing positions, future line completion, holes, surface roughness and stack height. Do not invent a clear, bonus or score; the engine resolves the accepted plan.',
      'If a bonus challenge is active, compare reachable placements against its exact condition, remaining seconds and reward. Prefer a feasible bonus-scoring clear over a lower-value ordinary clear; the reward multiplies this lock only, never grid depth. Do not claim an inactive or expired bonus. Recheck the timer after every action; a proposed completion is not an earned reward.',
      'The first action must be in legalActions. Later actions are checked against updated state after each prior action; the plan stops at the first invalid action or when a new piece spawns.',
    ].join(' '),
    rules: {
      ...(engine.challenge?{competition:{clock:engine.challenge.clockPolicy,fixedStepMs:engine.fixedStepMs,maxActions:engine.challenge.maxActionsPerPlan,turnDeadlineMs:engine.challenge.perDecisionDeadlineMs,waitingAdvancesSimulation:false,nextRound:'Only after both placements finish'}}:{}),
      coordinates: {
        x: `integer cells from ${-engine.width / 2} to ${engine.width / 2 - 1}`,
        y: `integer cells from ${-engine.height / 2} to ${engine.height / 2 - 1}; gravity decreases y`,
        z: `integer cells from ${-Math.floor(engine.depth / 2)} to ${Math.ceil(engine.depth / 2) - 1}`,
      },
      pieceAndPhysics: {
        blockGrid: 'grid is a sorted list of occupied cell keys formatted x,y,z; color and piece ids do not affect collision or scoring. currentPiece.blocks gives the falling blocks; projectedPiece is their hard-drop landing.',
        movement: 'One cell per move action. moveDiagonal changes X and Z together. Gravity advances by one fixed simulation interval per action.',
        rotation: '90-degree rotations use the first block as pivot. Wall kicks try offsets up to two cells.',
        lock: 'hardDrop locks immediately; a lock can clear lines/layers, trigger gravity for unsupported groups, spawn a next piece, or end the game.',
      },
      clearUnits: {
        formula: 'min(12, yLayers + xLines + zLines + 2 * perpendicularClearFlag)',
        yLayer: 'A complete width-by-depth horizontal layer.',
        xLine: 'A complete row across the width at one y,z.',
        zLine: `A complete row across the depth at one y,x; enabled only above depth 6. Current depth is ${engine.depth}.`,
        perpendicular: 'When complete X and Z lines intersect on the same layer, the event flag is 1 even if multiple lines are removed; it counts as two score units.',
      },
      scoring: {
        basePointsByClearUnits: SCORE_MAP,
        pointsPerClearUnit: 100,
        difficulty: engine.difficulty,
        difficultyMultiplier: engine.difficultyMultiplier,
        availableDifficultyMultipliers: Object.fromEntries(
          Object.entries(CAMPAIGN_DIFFICULTY_MAP).map(([name, value]) => [name, value.multiplier])
        ),
        bonusMultiplier: '1 unless the active challenge is completed on this lock; then use its 5x, 10x, or 15x reward for this lock only.',
        formula: '100 * simultaneous clear units * difficulty multiplier * earned bonus multiplier; grid depth does not change points per clear unit',
      },
      bonusChallenges: {
        possibleRewards: BONUS_REWARD_OPTIONS,
        activeChallenge: getBonusContext(engine).challenge,
        clock: getBonusContext(engine).clock,
        conditions: BONUS_CONDITIONS,
        trigger: 'A challenge can be selected after a scoring event when the previously accumulated clear-unit count is a non-zero multiple of three and that milestone has not already triggered.',
        expiry: 'remaining is seconds. Deterministic environments advance it by fixedStepMs per step; interactive games count unpaused real-time seconds. The reward is available only before expiry.',
      },
      terminal: 'A piece lock adds 1 to the counter; each cleared Y layer, X line, Z line, and perpendicular-clear flag removes 5 (the perpendicular flag counts once here). The counter is clamped to 0..25. Game ends at 25 or when a cell occupies the top layer before a new piece spawns.',
    },
    observation,
    legalActions: engine.getLegalActions(),
    responseSchema: {
      type: 'object',
      required: ['actions'],
      actions: 'Array of up to 20 action objects; each must match a legal action when applied.',
    },
  };
}

export function findBestPlacement(engine, maxStates = 1800, strategy = 'balanced', evaluateCandidate = null) {
  if (!engine.currentPiece || engine.isGameOver) return null;

  if (!['balanced','stack-safe'].includes(strategy)) throw new Error('Unknown local strategy');
  const safety = strategy === 'stack-safe';
  const originalPiece = engine.currentPiece;
  const startBlocks = originalPiece.blocks.map((block) => ({ ...block }));
  const queue = [{ blocks: startBlocks, actions: [] }];
  const visited = new Set();
  const poseKey = (blocks) =>
    blocks.map(({ x, y, z }) => x + ',' + y + ',' + z).join('|');
  visited.add(poseKey(startBlocks));
  const enqueue = (blocks, actions) => {
    const key = poseKey(blocks);
    if (visited.has(key) || queue.length >= maxStates) return;
    visited.add(key);
    queue.push({ blocks, actions });
  };
  const movementActions = [
    { type: 'move', dx: 0, dy: 0, dz: -1 },
    { type: 'move', dx: 0, dy: 0, dz: 1 },
    { type: 'move', dx: -1, dy: 0, dz: 0 },
    { type: 'move', dx: 1, dy: 0, dz: 0 },
    { type: 'moveDiagonal', dx: -1, dz: -1 },
    { type: 'moveDiagonal', dx: -1, dz: 1 },
    { type: 'moveDiagonal', dx: 1, dz: -1 },
    { type: 'moveDiagonal', dx: 1, dz: 1 },
  ];
  const rotations = ['z', '-z', 'x', '-x', 'y', '-y'];
  const rowCounts = new Map();
  const zLineCounts = new Map();
  const columnCounts = new Map();
  const groundY = -engine.height / 2;
  let currentMaxY = groundY - 1;

  for (const key of Object.keys(engine.grid)) {
    const [x, y, z] = key.split(',').map(Number);
    const rowKey = y + ',' + z;
    rowCounts.set(rowKey, (rowCounts.get(rowKey) || 0) + 1);
    const zLineKey = y + ',' + x;
    zLineCounts.set(zLineKey, (zLineCounts.get(zLineKey) || 0) + 1);
    const columnKey = x + ',' + z;
    const column = columnCounts.get(columnKey) || { count: 0, maxY: groundY - 1 };
    column.count++;
    column.maxY = Math.max(column.maxY, y);
    columnCounts.set(columnKey, column);
    currentMaxY = Math.max(currentMaxY, y);
  }

  const currentHoles = [...columnCounts.values()].reduce(
    (total, column) => total + Math.max(0, column.maxY - groundY + 1 - column.count),
    0
  );
  let best = null;
  const activeBonus = getBonusContext(engine).challenge;

  try {
    for (let cursor = 0; cursor < queue.length && cursor < maxStates; cursor++) {
      const state = queue[cursor];

      engine.currentPiece = { ...originalPiece, blocks: state.blocks };
      if(evaluateCandidate) {
        const candidate=evaluateCandidate(state.actions);
        if(candidate&&Number.isFinite(candidate.score)&&(!best||candidate.score>best.score))best={actions:state.actions,...candidate};
      } else {
      const landing = state.blocks.map((block) => ({ ...block }));
      while (landing.every((block) =>
        block.y - 1 >= groundY &&
        !engine.grid[block.x + ',' + (block.y - 1) + ',' + block.z]
      )) {
        landing.forEach((block) => block.y--);
      }
      const addedRows = new Map();
      const addedZLines = new Map();
      const addedColumns = new Map();
      for (const block of landing) {
        const cellKey = block.x + ',' + block.y + ',' + block.z;
        if (engine.grid[cellKey]) continue;
        const rowKey = block.y + ',' + block.z;
        if (!addedRows.has(rowKey)) addedRows.set(rowKey, new Set());
        addedRows.get(rowKey).add(block.x);
        const zLineKey = block.y + ',' + block.x;
        if (!addedZLines.has(zLineKey)) addedZLines.set(zLineKey, new Set());
        addedZLines.get(zLineKey).add(block.z);
        const columnKey = block.x + ',' + block.z;
        const column = addedColumns.get(columnKey) || { count: 0, maxY: groundY - 1 };
        column.count++;
        column.maxY = Math.max(column.maxY, block.y);
        addedColumns.set(columnKey, column);
      }

      let completedXLines = 0;
      let completedZLines = 0;
      let lineProgress = 0;
      const completedXByY = new Set();
      const completedZByY = new Set();
      for (const [rowKey, xs] of addedRows) {
        const before = rowCounts.get(rowKey) || 0;
        const after = Math.min(engine.width, before + xs.size);
        if (before < engine.width && after === engine.width) {
          completedXLines++;
          completedXByY.add(Number(rowKey.split(',')[0]));
        }
        lineProgress += (after ** 3 - before ** 3) / (engine.width ** 2);
      }
      if (engine.depth > 6) {
        for (const [lineKey, zs] of addedZLines) {
          const before = zLineCounts.get(lineKey) || 0;
          const after = Math.min(engine.depth, before + zs.size);
          if (before < engine.depth && after === engine.depth) {
            completedZLines++;
            completedZByY.add(Number(lineKey.split(',')[0]));
          }
          lineProgress += (after ** 3 - before ** 3) / (engine.depth ** 2);
        }
      }
      const perpendicularClear = [...completedXByY].some((y) => completedZByY.has(y));

      const afterColumns = new Map(columnCounts);
      for (const [columnKey, added] of addedColumns) {
        const current = afterColumns.get(columnKey) || { count: 0, maxY: groundY - 1 };
        afterColumns.set(columnKey, {
          count: current.count + added.count,
          maxY: Math.max(current.maxY, added.maxY),
        });
      }
      const afterHoles = [...afterColumns.values()].reduce(
        (total, column) => total + Math.max(0, column.maxY - groundY + 1 - column.count),
        0
      );
      const afterMaxY = Math.max(currentMaxY, ...landing.map((block) => block.y));
      const averageLandingY = landing.reduce((sum, block) => sum + block.y, 0) / landing.length;
      const clearUnits =
        completedXLines + completedZLines + (perpendicularClear ? 2 : 0);
      let bonusCompleted = false;
      switch (activeBonus?.description) {
        case 'Clear 1 horizontal line':
          bonusCompleted = completedXLines >= 1 && completedZLines === 0;
          break;
        case 'Clear 1 vertical line':
          bonusCompleted = completedZLines >= 1 && completedXLines === 0;
          break;
        case 'Clear 2 horizontal lines':
          bonusCompleted = completedXLines >= 2;
          break;
        case 'Clear 3 horizontal lines':
          bonusCompleted = completedXLines >= 3;
          break;
        case 'Clear 2 vertical lines':
          bonusCompleted = completedZLines >= 2;
          break;
        case 'Clear 2 parallel lines':
          bonusCompleted = completedXLines >= 2 || completedZLines >= 2;
          break;
        case 'Clear 2 perpendicular lines':
          bonusCompleted = completedXLines >= 1 && completedZLines >= 1;
          break;
      }
      // Same depth-independent multiplier as engine scoring; these are line-only estimates.
      const estimatedBasePoints = (SCORE_MAP[Math.min(clearUnits, 12)] || 0) * engine.difficultyMultiplier;
      const estimatedBonusPoints = bonusCompleted
        ? estimatedBasePoints * Math.max(0, (activeBonus.reward || 1) - 1)
        : 0;
      const score =
        (estimatedBasePoints + estimatedBonusPoints) * 100 +
        completedXLines * 10 +
        completedZLines * 10 +
        lineProgress * (safety ? 30 : 100) -
        (afterHoles - currentHoles) * (safety ? 240 : 40) -
        Math.max(0, afterMaxY - currentMaxY) * (safety ? 80 : 8) -
        averageLandingY * (safety ? 1 : 0.1) -
        state.actions.length * 0.02;

      if (!best || score > best.score) {
        best = {
          actions: state.actions,
          score,
          completedXLines,
          completedZLines,
          perpendicularClear,
          bonusCompleted,
          estimatedBasePoints,
          estimatedBonusPoints,
          lineProgress,
        };
      }

      }
      if (state.actions.length >= 18 || queue.length >= maxStates) continue;
      for (const action of movementActions) {
        if (!engine.canMove(action.dx, 0, action.dz, state.blocks)) continue;
        enqueue(
          state.blocks.map((block) => ({
            ...block,
            x: block.x + action.dx,
            z: block.z + action.dz,
          })),
          [...state.actions, action]
        );
      }

      for (const axis of rotations) {
        const rotated = engine.getRotatedBlocks(axis);
        if (!rotated) continue;
        let nextBlocks = rotated;
        if (!engine.canMove(0, 0, 0, nextBlocks)) {
          const kick = engine.findWallKick(nextBlocks);
          if (!kick) continue;
          nextBlocks = nextBlocks.map((block) => ({
            ...block,
            x: block.x + kick.x,
            y: block.y + kick.y,
            z: block.z + kick.z,
          }));
        }
        enqueue(nextBlocks, [...state.actions, { type: 'rotate', axis }]);
      }
    }
  } finally {
    engine.currentPiece = originalPiece;
  }

  return best;
}

export function applyAgentAction(engine, action) {
  const legal = validateAgentAction(action, engine.getLegalActions());
  switch (legal.type) {
    case 'move':
      return engine.movePiece(legal.dx, legal.dy, legal.dz);
    case 'moveDiagonal':
      return engine.movePieceDiagonal(legal.dx, legal.dz);
    case 'rotate':
      return engine.rotatePiece(legal.axis);
    case 'hardDrop':
      engine.hardDrop();
      return true;
    case 'wait':
      return true;
    default:
      return false;
  }
}

export function validateAgentAction(action, legalActions) {
  if (typeof action === 'string') {
    try {
      action = JSON.parse(action.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    } catch {
      throw new TypeError('AI response must be a JSON action object');
    }
  }
  if (!action || typeof action !== 'object' || Array.isArray(action)) {
    throw new TypeError('AI response must be a JSON action object');
  }

  const legalAction = legalActions.find((legal) => {
    if (legal.type !== action.type) return false;
    const keys = legal.type === 'move'
      ? ['dx', 'dy', 'dz']
      : legal.type === 'moveDiagonal'
        ? ['dx', 'dz']
        : legal.type === 'rotate'
          ? ['axis']
          : [];
    return keys.every((key) => legal[key] === action[key]);
  });
  if (!legalAction) throw new RangeError('AI returned an action that is not currently legal');
  return legalAction;
}

export function applyAgentPlan(engine, actions, maxActions = 20) {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new TypeError('AI plan must contain at least one action');
  }
  const steps = [];
  let rejected = null;
  for (const [index, action] of actions.slice(0, maxActions).entries()) {
    const pieceId = engine.currentPiece?.pieceId;
    let acceptedAction;
    try {
      acceptedAction = validateAgentAction(action, engine.getLegalActions());
    } catch (error) {
      rejected = { index, message: error.message };
      break;
    }
    const result = engine.step(acceptedAction);
    steps.push({ action: acceptedAction, actionSucceeded: result.result });
    if (acceptedAction.type === 'hardDrop' || engine.isGameOver || engine.currentPiece?.pieceId !== pieceId) break;
  }
  return {
    steps,
    rejected,
    truncated: actions.length > maxActions,
    done: engine.isGameOver,
    observation: engine.getObservation(),
  };
}

export class TetraisAIEnvironment {
  constructor(config = {}, seed = config.seed) {
    this.config = { ...config, fixedStepMs: config.fixedStepMs ?? 50 };
    this.seed = seed;
    this.engine = createGame(this.config, seed);
  }

  reset(seed = this.seed) {
    this.seed = seed;
    return this.engine.reset(seed);
  }

  observe() {
    return this.engine.getObservation();
  }

  getTurnContext() {
    return buildAgentTurn(this.engine);
  }

  step(action) {
    const acceptedAction = validateAgentAction(action, this.engine.getLegalActions());
    const previousScore = this.engine.score;
    const result = this.engine.step(acceptedAction);
    return {
      action: acceptedAction,
      actionSucceeded: result.result,
      reward: this.engine.score - previousScore,
      done: this.engine.isGameOver,
      observation: result.observation,
    };
  }

  stepPlan(actions, maxActions = 20) {
    const previousScore = this.engine.score;
    return {
      ...applyAgentPlan(this.engine, actions, maxActions),
      reward: this.engine.score - previousScore,
    };
  }

  serialize() {
    return this.engine.serialize();
  }

  getReplay() {
    return this.engine.getReplay();
  }

  destroy() {
    this.engine.destroy();
  }
}

export function createAIEnvironment(config = {}, seed = config.seed) {
  return new TetraisAIEnvironment(config, seed);
}
