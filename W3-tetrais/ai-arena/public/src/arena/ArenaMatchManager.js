import { newMatchId, validMatchId, MatchTelemetry, executionError, validateExecution } from './MatchTelemetry.js';
import { TetraisEngine } from '../game/TetraisEngine.js';
import { TETROMINO_SHAPES } from '../game/constants.js';
import { AI_RULES_VERSION, LEGACY_AI_RULES_VERSION, TetraisAIEnvironment, applyAgentPlan } from '../ai/environment.js';
import { LocalHeuristicAgentAdapter } from './LocalHeuristicAgentAdapter.js';
import { ArenaEventLog, immutable, replayHash, canonical } from './ArenaEventLog.js';

export const ARENA_SEEDS = Object.freeze(['A0-261026-01', 'A0-261026-02', 'A0-261026-03']);
const BASE_SHAPES = TETROMINO_SHAPES.filter(shape => shape.active).map(shape => shape.name);
const SHAPE_POLICY = 'fixed-pool-no-unlocks/v1';
const SCHEMA = 'tetrais-arena-challenge/v1';
const CLOCK = 'action-gravity/v1';
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const seedOK = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(value);

function sequence(seed, shapes, count) {
  let state = 2166136261;
  for (const character of seed) state = Math.imul(state ^ character.charCodeAt(0), 16777619);
  state = state >>> 0 || 1;
  return Array.from({ length: count }, () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return shapes[Math.floor((state >>> 0) / 4294967296 * shapes.length)];
  });
}

export function createArenaChallenge(overrides = {}) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) throw new TypeError('Invalid challenge');
  const challenge = {
    schema: SCHEMA, rulesVersion: AI_RULES_VERSION, mode: 'tactical', depth: 4, difficulty: 'easy',
    seed: ARENA_SEEDS[0], startingBoard: [], availableShapes: [...BASE_SHAPES], shapePolicy: SHAPE_POLICY,
    piecesPerAgent: 12, fixedStepMs: 50, clockPolicy: CLOCK, maxActionsPerPlan: 20,
    maxDecisionAttempts: 12, perDecisionDeadlineMs: 2000, totalRunTimeoutMs: 30000, maxSearchStates: 384,
    ...overrides,
  };
  if (!seedOK(challenge.seed) || !Array.isArray(challenge.availableShapes) || !integer(challenge.piecesPerAgent, 1, challenge.mode === 'race-1000' ? 500 : 12)) throw new TypeError('Invalid seed, shape pool or placement cap');
  if (!Object.hasOwn(overrides, 'pieceStream')) challenge.pieceStream = sequence(challenge.seed, challenge.availableShapes, challenge.piecesPerAgent + 2);
  return validateArenaChallenge(challenge);
}

export function validateArenaChallenge(input) {
  const keys = ['schema','rulesVersion','mode','depth','difficulty','seed','startingBoard','availableShapes','shapePolicy','piecesPerAgent','fixedStepMs','clockPolicy','maxActionsPerPlan','maxDecisionAttempts','perDecisionDeadlineMs','totalRunTimeoutMs','maxSearchStates','pieceStream'];
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== keys.length || keys.some(key => !Object.hasOwn(input, key))) throw new TypeError('Unknown or missing ArenaChallenge fields');
  if (input.schema !== SCHEMA || ![AI_RULES_VERSION, LEGACY_AI_RULES_VERSION].includes(input.rulesVersion) || !['tactical', 'race-1000', 'fixed-placement'].includes(input.mode) || input.shapePolicy !== SHAPE_POLICY || input.clockPolicy !== CLOCK || input.fixedStepMs !== 50) throw new TypeError('Unsupported Arena rules or clock policy');
  for (const [key, min, max] of [['depth',1,10],['piecesPerAgent',1,12],['maxActionsPerPlan',1,20],['maxDecisionAttempts',1,12],['perDecisionDeadlineMs',1,5000],['totalRunTimeoutMs',1,60000],['maxSearchStates',1,512]]) {
    const visual = ['race-1000','fixed-placement'].includes(input.mode);
    const maximum = key === 'piecesPerAgent' && input.mode === 'race-1000' ? 500 : key === 'perDecisionDeadlineMs' && visual ? 120000 : key === 'totalRunTimeoutMs' && visual ? 300000 : max;
    if (!integer(input[key], min, maximum)) throw new RangeError('Invalid Arena ' + key);
  }
  if (!['easy','medium','hard'].includes(input.difficulty) || !seedOK(input.seed)) throw new TypeError('Invalid difficulty or seed');
  if (!Array.isArray(input.availableShapes) || !input.availableShapes.length || input.availableShapes.length > BASE_SHAPES.length || new Set(input.availableShapes).size !== input.availableShapes.length || input.availableShapes.some(name => !BASE_SHAPES.includes(name))) throw new TypeError('Invalid fixed shape pool');
  if (!Array.isArray(input.startingBoard) || input.startingBoard.length > 220 * input.depth) throw new TypeError('Invalid starting board');
  const occupied = new Set();
  for (const cell of input.startingBoard) {
    if (!Array.isArray(cell) || cell.length !== 3 || !integer(cell[0],-5,4) || !integer(cell[1],-11,10) || !integer(cell[2],-Math.floor(input.depth/2),Math.ceil(input.depth/2)-1) || occupied.has(cell.join(','))) throw new TypeError('Invalid or duplicate fixture cell');
    occupied.add(cell.join(','));
  }
  if (!Array.isArray(input.pieceStream) || input.pieceStream.length !== input.piecesPerAgent + 2 || canonical(input.pieceStream) !== canonical(sequence(input.seed, input.availableShapes, input.piecesPerAgent + 2))) throw new TypeError('Piece stream does not match the seed and fixed pool');
  const copy = structuredClone(input);
  if (Object.isFrozen(input.pieceStream)) copy.pieceStream = input.pieceStream;
  copy.startingBoard.sort((a, b) => a.join(',') < b.join(',') ? -1 : 1);
  return immutable(copy);
}

// Optional explicit projection from v4 settings. Never reads storage, A/B labels or a Vault.
export function challengeFromV4(envelope) {
  if (envelope?.schema !== 'tetrais-ai-arena-settings/v4' || !envelope.settings || typeof envelope.settings !== 'object') throw new TypeError('Invalid v4 settings envelope');
  const { depth, pieces, seed, challenge } = envelope.settings;
  return createArenaChallenge({ depth, piecesPerAgent: pieces, seed, mode: challenge });
}

// Only Arena engines use the immutable stream and disable score-dependent unlocks.
// Temporarily replacing the piece-selection RNG reuses the engine's spawn rules
// without consuming its independent, seeded bonus RNG.
class ArenaEngine extends TetraisEngine {
  constructor(challenge) {
    super({ depth: challenge.depth, difficulty: challenge.difficulty, seed: challenge.seed, deterministic: true, fixedStepMs: 50, legacyBonusRules: challenge.rulesVersion === LEGACY_AI_RULES_VERSION });
    this.challenge = challenge;
  }
  resetState() {
    super.resetState();
    this.streamCursor = 0;
    if (!this.challenge) return;
    this.shapes = this.shapes.filter(shape => this.challenge.availableShapes.includes(shape.name));
    this.grid = Object.fromEntries(this.challenge.startingBoard.map((cell, index) => [cell.join(','), { blockColor: 0x888888, pieceId: -(index + 1), pieceBlockId: -(index + 1) }]));
  }
  checkScoreUnlocks() { /* A0 fixed-pool policy, equal for both agents. */ }
  createPiece() {
    if (this.isTopLayerFull()) { this.gameOver(); return; }
    const current = this.challenge.pieceStream[this.streamCursor];
    const next = this.challenge.pieceStream[this.streamCursor + 1];
    if (!current || !next) throw new RangeError('Arena piece stream exhausted');
    this.nextPieceShape = this.shapes.find(shape => shape.name === current);
    const random = this.random;
    this.random = () => (this.shapes.findIndex(shape => shape.name === next) + 0.5) / this.shapes.length;
    try { super.createPiece(); this.streamCursor++; }
    finally { this.random = random; }
  }
}

export function createArenaEnvironment(input) {
  const challenge = validateArenaChallenge(input);
  const environment = new TetraisAIEnvironment({ depth: challenge.depth, seed: challenge.seed });
  environment.engine.destroy();
  environment.engine = new ArenaEngine(challenge);
  // Start only after listeners are installed by the manager/replayer.
  return environment;
}

function playerState(side, challenge) {
  const environment = createArenaEnvironment(challenge);
  const engine = environment.engine;
  const log = new ArenaEventLog();
  const state = { side, environment, engine, log, pieces: 0, spawned: 0, lines: 0, combos: 0, streak: 0,
    clearsX: 0, clearsY: 0, clearsZ: 0, perpendicularEvents: 0, bonusMultipliers: [], attempts: 0,
    invalidActions: 0, timeouts: 0, truncatedPlans: 0, latencies: [], simulatedMs: 0, cpuTimeMs: 0, planningWallMs: 0, reason: null };
  engine.on('pieceSpawn', ({ currentPiece }) => { state.spawned++; log.append('spawn', { shape: currentPiece.shapeName }); });
  engine.on('lineClear', ({ bonusMultiplier }) => state.bonusMultipliers.push(bonusMultiplier));
  engine.on('pieceLock', ({ cleared }) => {
    state.pieces++;
    const count = cleared.linesClearedX + cleared.linesClearedZ + cleared.layersClearedY;
    state.lines += count;
    state.clearsX += cleared.linesClearedX; state.clearsY += cleared.layersClearedY; state.clearsZ += cleared.linesClearedZ;
    state.perpendicularEvents += cleared.perpendicularCleared;
    state.streak = count ? state.streak + 1 : 0;
    if (state.streak >= 2) state.combos++;
    log.append('lock', { placement: state.pieces, cleared });
    // Pause before step() can advance gravity on the newly spawned preview piece.
    if (state.pieces >= challenge.piecesPerAgent) engine.pause();
  });
  engine.start();
  return state;
}

export async function arenaDecision(adapter, context, deadlineMs, {immediate=false}={}) {
  const signal = context.signal;
  signal.throwIfAborted();
  const controller = new AbortController();
  let timer, abort;
  try {
    return await Promise.race([
      immediate?adapter.plan({ ...context, deadlineMs, signal: controller.signal }):Promise.resolve().then(() => {controller.signal.throwIfAborted();return adapter.plan({ ...context, deadlineMs, signal: controller.signal });}),
      new Promise((_, reject) => { timer = setTimeout(() => { reject(new Error('decision-timeout')); controller.abort(); }, deadlineMs); }),
      new Promise((_, reject) => {
        abort = () => { reject(new Error('cancelled')); controller.abort(); };
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted) abort();
      }),
    ]);
  } finally { clearTimeout(timer); signal.removeEventListener('abort', abort); controller.abort(); }
}

export class ArenaMatchManager {
  constructor() { this.running = false; this.controller = null; }
  cancel() { this.controller?.abort(); }
  async run(input = createArenaChallenge(), { adapters, signal, matchId = newMatchId(), onProgress = () => {} } = {}) {
    if (this.running) throw new Error('An A0 benchmark is already running');
    const challenge = validateArenaChallenge(input);
    if (challenge.mode !== 'tactical') throw new TypeError('Use VisualArenaMatch for Race to 1,000');
    const agents = adapters || ['A','B'].map(side => new LocalHeuristicAgentAdapter(side));
    if (!Array.isArray(agents) || agents.length !== 2 || agents.some((agent, index) => agent?.id !== 'local-heuristic-' + ['a','b'][index] || typeof agent.plan !== 'function')) throw new TypeError('Only explicit local A/B adapters are accepted');
    if(!validMatchId(matchId))throw Error('Invalid match identifier');
    const telemetry=new MatchTelemetry(matchId,agents.map((agent,index)=>({id:['A','B'][index],provider:'local-heuristic',model:agent.id})));telemetry.start();
    this.running = true;
    this.controller = new AbortController();
    const abort = () => this.cancel();
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) this.cancel();
    const started = performance.now();
    const players = [];
    let totalTimeout = false;
    const runTimer = setTimeout(() => { totalTimeout = true; this.cancel(); }, challenge.totalRunTimeoutMs);
    try {
      players.push(playerState('A', challenge), playerState('B', challenge));
      const stop = (state, reason) => { state.reason = reason; state.log.append('end', { reason }); };
      while (players.some(state => !state.reason)) {
        for (const [index, state] of players.entries()) {
          if (state.reason) continue;
          if (performance.now() - started >= challenge.totalRunTimeoutMs) totalTimeout = true;
          if (totalTimeout || this.controller.signal.aborted) { stop(state, totalTimeout ? 'run-timeout' : 'cancelled'); continue; }
          if (state.pieces >= challenge.piecesPerAgent) { stop(state, 'piece-cap'); continue; }
          if (state.engine.isGameOver) { stop(state, 'game-over'); continue; }
          if (state.attempts >= challenge.maxDecisionAttempts) { stop(state, 'planning-cap'); continue; }
          state.attempts++;
          const piece = state.engine.currentPiece.pieceId;
          const plannedAt = performance.now();
          const entry=telemetry.begin(index,state.attempts,challenge.perDecisionDeadlineMs);
          let actions;
          try {
            actions = await arenaDecision(agents[index], { engine: state.engine, challenge, signal: this.controller.signal }, challenge.perDecisionDeadlineMs);
            telemetry.received(entry);
          } catch (error) {
            const latency = performance.now() - plannedAt;
            state.latencies.push(latency); state.cpuTimeMs += Number.isFinite(agents[index].lastCpuMs) ? agents[index].lastCpuMs : 0; state.planningWallMs += latency;
            if (performance.now() - started >= challenge.totalRunTimeoutMs) totalTimeout = true;
            const reason = totalTimeout ? 'run-timeout' : this.controller.signal.aborted ? 'cancelled' : error?.message === 'decision-timeout' ? 'decision-timeout' : 'adapter-error';
            if (reason === 'decision-timeout') state.timeouts++;
            telemetry.end(entry,reason==='run-timeout'?'time-cap':executionError(error),error);stop(state, reason); continue;
          }
          const latency = performance.now() - plannedAt;
          state.latencies.push(latency); state.cpuTimeMs += Number.isFinite(agents[index].lastCpuMs) ? agents[index].lastCpuMs : 0; state.planningWallMs += latency;
          // The timer cannot interrupt synchronous JS; reject late synchronous plans too.
          if (performance.now() - started >= challenge.totalRunTimeoutMs) totalTimeout = true;
          if (totalTimeout || this.controller.signal.aborted) { telemetry.end(entry,totalTimeout?'time-cap':'cancelled');stop(state, totalTimeout ? 'run-timeout' : 'cancelled'); continue; }
          if (latency > challenge.perDecisionDeadlineMs) { telemetry.end(entry,'decision-timeout');state.timeouts++; stop(state, 'decision-timeout'); continue; }
          if (!Array.isArray(actions) || !actions.length) { telemetry.end(entry,'invalid-plan');state.invalidActions++; stop(state, 'invalid-plan'); continue; }
          if (actions.length > challenge.maxActionsPerPlan) { telemetry.end(entry,'invalid-plan');state.truncatedPlans++; stop(state, 'truncated-plan'); continue; }
          let rejected = false;
          for (const action of actions) {
            // applyAgentPlan revalidates the action against the current live state.
            const result = applyAgentPlan(state.engine, [action], 1);
            if (result.rejected || !result.steps.length || !result.steps[0].actionSucceeded) {
              entry.invalidActions++;state.invalidActions++; state.log.append('rejected'); rejected = true; break;
            }
            entry.acceptedActions++;state.log.append('action', { action: result.steps[0].action });
            state.simulatedMs += challenge.fixedStepMs;
            if (state.engine.isGameOver || state.pieces >= challenge.piecesPerAgent || state.engine.currentPiece?.pieceId !== piece) break;
          }
          if (rejected) stop(state, 'invalid-plan');
          else if (state.pieces >= challenge.piecesPerAgent) stop(state, 'piece-cap');
          else if (state.engine.isGameOver) stop(state, 'game-over');
          else if (state.engine.currentPiece?.pieceId === piece) stop(state, 'incomplete-plan');
          telemetry.end(entry,rejected||state.reason==='incomplete-plan'?'invalid-plan':'accepted');
          onProgress(immutable({ schema: 'tetrais-arena-progress/v1', players: players.map(p => ({ id: p.side, pieces: p.pieces, score: p.engine.score, reason: p.reason })), cap: challenge.piecesPerAgent }));
          // Also yields in Node/standalone use; the browser runs this module in a Worker.
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      const wallMs = performance.now() - started;
      const execution=telemetry.finish(players.map(state=>({actions:state.log.snapshot().filter(e=>e.type==='action'),environment:state.environment})),totalTimeout?'time-cap':'cancelled');
      const replay = immutable({ schema: 'tetrais-arena-replay/v1', matchId, execution, challenge,
        players: players.map(state => ({ id: state.side, events: state.log.snapshot(), finalState: JSON.parse(state.engine.serialize()).state })) });
      const hash = replayHash(replay);
      const report = {
        schema: 'tetrais-ai-arena-report/v1', matchId, mode: challenge.mode,
        durationMs: Math.max(...players.map(p => p.simulatedMs)),
        players: players.map((state, index) => {
          const sorted = [...state.latencies].sort((a,b) => a-b);
          return { id: state.side, provider: 'local-heuristic', model: agents[index].id, score: state.engine.score,
            pieces: state.pieces, lines: state.lines, combos: state.combos,
            averageLatencyMs: state.latencies.length ? state.latencies.reduce((a,b)=>a+b,0)/state.latencies.length : 0,
            p95LatencyMs: sorted[Math.max(0,Math.ceil(sorted.length*0.95)-1)] || 0,
            invalidActions: state.invalidActions, timeouts: state.timeouts, inputTokens: 0, outputTokens: 0, costUSD: 0, costStatus: 'no-external-api' };
        }),
        localBenchmark: { schema: 'tetrais-ai-arena-local/v1', verification: 'UNVERIFIED / DEV BENCHMARK',
          rulesVersion: challenge.rulesVersion, seed: challenge.seed, depth: challenge.depth, difficulty: challenge.difficulty,
          pieceCap: challenge.piecesPerAgent, fixedStepMs: 50, shapePolicy: challenge.shapePolicy, replayHash: hash,
          wallMs, costNote: 'No external API cost; operating costs are not measured.',
          players: players.map(state => ({ id: state.side, reason: state.reason, spawned: state.spawned, attempts: state.attempts,
            truncatedPlans: state.truncatedPlans, clearsX: state.clearsX, clearsZ: state.clearsZ, clearsY: state.clearsY,
            perpendicularEvents: state.perpendicularEvents, bonusMultipliers: state.bonusMultipliers,
            scorePerPiece: state.pieces ? state.engine.score/state.pieces : 0, simulatedMs: state.simulatedMs,
            cpuTimeMs: state.cpuTimeMs, planningWallMs: state.planningWallMs })) },
      };
      return immutable({ report, replay });
    } finally {
      clearTimeout(runTimer);
      signal?.removeEventListener('abort', abort);
      players.forEach(state => state.environment.destroy());
      this.running = false;
      this.controller = null;
    }
  }
}

export function replayArena(input, {collectStatistics=false}={}) {
  if (input?.schema !== 'tetrais-arena-replay/v1' || !Array.isArray(input.players) || input.players.length !== 2) throw new TypeError('Invalid Arena replay');
  if(Object.keys(input).some(key=>!['schema','challenge','players','matchId','execution'].includes(key)))throw Error('Unknown tactical recording field');
  const challenge = validateArenaChallenge(input.challenge);
  if(input.matchId!==undefined&&!validMatchId(input.matchId))throw Error('Invalid match identifier');
  if(input.execution!==undefined)validateExecution(input.execution,input.matchId,input.players.map((p,index)=>({id:p.id,provider:'local-heuristic',model:'local-heuristic-'+['a','b'][index]})));
  return input.players.map((player, index) => {
    if (player.id !== ['A','B'][index] || !Array.isArray(player.events) || player.events.length > 1000) throw new TypeError('Invalid replay player');
    if(Object.keys(player).some(key=>!['id','events','finalState'].includes(key)))throw Error('Unknown tactical player field');
    const eventFields={spawn:['index','type','shape'],lock:['index','type','placement','cleared'],action:['index','type','action'],rejected:['index','type'],end:['index','type','reason']};
    player.events.forEach((event,index)=>{if(!eventFields[event?.type]||event.index!==index||Object.keys(event).some(key=>!eventFields[event.type].includes(key)))throw Error('Invalid tactical event');});
    const state = playerState(player.id, challenge);
    const gameplayEvents=[];let actions=0;
    state.engine.on('lineClear',detail=>gameplayEvents.push({type:'clear',placement:state.pieces+1,simulationMs:(actions+1)*challenge.fixedStepMs,detail:structuredClone(detail)}));
    state.engine.on('pieceLock',({cleared})=>gameplayEvents.push({type:'lock',placement:state.pieces,cleared:structuredClone(cleared)}));
    try {
      for (const event of player.events) {
        if (event.type !== 'action') continue;
        if (state.pieces >= challenge.piecesPerAgent || state.engine.isGameOver) throw new TypeError('Replay exceeds its terminal limit');
        const result = applyAgentPlan(state.engine, [event.action], 1);actions++;
        if (result.rejected || !result.steps[0]?.actionSucceeded) throw new TypeError('Illegal replay action');
        state.log.append('action',{action:result.steps[0].action});
      }
      if(canonical(state.log.snapshot())!==canonical(player.events.filter(event=>!['end','rejected'].includes(event.type))))throw Error('Tactical replay event mismatch');
      const finalState=JSON.parse(state.engine.serialize()).state;
      if(canonical(finalState)!==canonical(player.finalState))throw Error('Tactical replay final-state mismatch');
      return collectStatistics?{id:player.id,state:finalState,events:gameplayEvents,pieces:state.pieces,simulationDurationMs:actions*challenge.fixedStepMs}:finalState;
    } finally { state.environment.destroy(); }
  });
}
