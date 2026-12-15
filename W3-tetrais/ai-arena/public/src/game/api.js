import { TetraisEngine } from './TetraisEngine.js';

export function createGame(config = {}, seed = config.seed) {
  const engine = new TetraisEngine({
    ...config,
    seed,
    deterministic: true,
    fixedStepMs: config.fixedStepMs ?? 50,
  });
  engine.start();
  return engine;
}

export function deserializeGame(serialized) {
  const payload = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
  if (payload?.version !== 1 || !payload.state) throw new TypeError('Unsupported game save');
  const state = payload.state;
  const engine = new TetraisEngine({
    width: state.width,
    height: state.height,
    depth: state.depth,
    difficulty: state.difficulty,
    difficultyMultiplier: state.difficultyMultiplier,
    campaignMode: state.campaignMode,
    campaignStage: state.campaignStage,
    seed: state.initialSeed,
    deterministic: state.deterministic,
    fixedStepMs: state.fixedStepMs,
  });
  engine.deserialize(payload);
  return engine;
}

export function replayGame(replay) {
  if (replay?.version !== 1 || !Array.isArray(replay.actions)) {
    throw new TypeError('Unsupported game replay');
  }
  const engine = createGame(replay.config, replay.seed);
  engine._isReplaying = true;
  try {
    for (const action of replay.actions) engine.step(action);
  } finally {
    engine._isReplaying = false;
  }
  return engine;
}
