import { validMatchId, validateExecution } from './MatchTelemetry.js';
import { SharedBonusManager } from '../game/SharedBonusManager.js';
import { validatePlayerProfile } from '../ui/PlayerProfileManager.js';
import { createArenaEnvironment, validateArenaChallenge } from './ArenaMatchManager.js';
import { canonical } from './ArenaEventLog.js';
import { AI_RULES_VERSION, LEGACY_AI_RULES_VERSION } from '../ai/environment.js';

export const RACE_RULES_VERSION = 'race-to-1000/v2';
export const LEGACY_RACE_RULES_VERSION = 'race-to-1000/v1';
export const PLACEMENT_RULES_VERSION = 'fixed-placement/v1';
export const RACE_REPLAY_VERSION = 'tetrais-race-replay/v1';
export const RACE_TARGET = 1000;
export const TARGET_RULES_VERSION = 'race-to-target/v1';
export const validRaceTarget = target => Number.isInteger(target) && target>=100 && target<=100000 && target%100===0;

// Resolve only after BOTH players have had the same placement opportunity.
export function resolveRace(states, round, cap, rulesVersion = RACE_RULES_VERSION, target = RACE_TARGET) {
  if (![RACE_RULES_VERSION, LEGACY_RACE_RULES_VERSION, PLACEMENT_RULES_VERSION, TARGET_RULES_VERSION].includes(rulesVersion)) throw new Error('Unsupported race rules');
  if(!validRaceTarget(target)||(rulesVersion!==TARGET_RULES_VERSION&&target!==RACE_TARGET))throw Error('Invalid race target');
  if (rulesVersion === PLACEMENT_RULES_VERSION) {
    if (round < cap && states.some(s => !s.environment.engine.isGameOver)) return null;
    const scores = states.map(s => s.environment.engine.score);
    return { reason: 'placements', winner: states.length === 1 ? null : scores[0] === scores[1] ? 'draw' : states[scores[0] > scores[1] ? 0 : 1].id, round };
  }
  const crossed = states.filter(s => s.environment.engine.score >= target);
  if (crossed.length) {
    const scores = states.map(s => s.environment.engine.score);
    const both = crossed.length !== 2 || rulesVersion === LEGACY_RACE_RULES_VERSION || scores[0] === scores[1] ? 'draw' : states[scores[0] > scores[1] ? 0 : 1].id;
    return { reason: 'threshold', winner: states.length === 1 ? null : crossed.length === 2 ? both : crossed[0].id, round };
  }
  const alive = states.filter(s => !s.environment.engine.isGameOver);
  if (alive.length < states.length || !alive.length) return { reason: 'top-out', winner: states.length === 1 ? null : alive.length === 1 ? alive[0].id : 'draw', round };
  if (round >= cap) return { reason: 'piece-cap', winner: null, round };
  return null;
}

export function raceSnapshot(state) {
  const engine = state.environment.engine;
  return { score: engine.score, lines: engine.linesCleared, pieces: state.pieces, gameOver: engine.isGameOver,
    streamCursor: engine.streamCursor, board: engine.serialize() };
}

// One-second editorial slots per round. This clock is metadata, never engine time.
export class RaceTimeline {
  constructor(states, target = RACE_TARGET) {
    this.target=target;
    this.round = 0; this.events = []; this.leader = 'draw';
    states.forEach(state => {
      const engine = state.environment.engine;
      for (const [engineEvent, type] of [['lineClear','clear'], ['bonusChallengeStart','bonus-start'], ['bonusChallengeEnd','bonus-end']]) {
        engine.on(engineEvent, detail => {
          this.add(type, { player: state.id, placement: state.pieces + 1, detail: structuredClone(detail) });
          if (engineEvent === 'lineClear' && detail.bonusRewardApplied) this.add('bonus', { player: state.id, placement: state.pieces + 1, points: detail.points, multiplier: detail.bonusMultiplier });
        });
      }
    });
  }
  add(type, detail) { this.events.push({ index: this.events.length, atMs: this.round * 1000, round: this.round, type, ...detail }); }
  completeRound(states, outcome) {
    const scores = states.map(s => s.environment.engine.score);
    const leader = states.length < 2 || scores[0] === scores[1] ? 'draw' : scores[0] > scores[1] ? 'A' : 'B';
    if (leader !== this.leader) this.add('lead-change', { from: this.leader, to: leader, scores, margin: Math.abs(scores[0] - scores[1]) });
    this.leader = leader;
    if (outcome) this.add('finish', { ...outcome, scores, target: this.target, topOuts: states.filter(s => s.environment.engine.isGameOver).map(s => s.id) });
  }
}

// Rebuild everything from the validated seeded challenge and accepted actions.
// No adapters, credentials, fetches, or stored board deserialization are used.
export function replayRace(record, { collectFrames = false, collectStatistics = false } = {}) {
  if (record?.schema !== RACE_REPLAY_VERSION || ![RACE_RULES_VERSION, LEGACY_RACE_RULES_VERSION, PLACEMENT_RULES_VERSION, TARGET_RULES_VERSION].includes(record.rulesVersion) || ![AI_RULES_VERSION, LEGACY_AI_RULES_VERSION].includes(record.engineRulesVersion)) throw new Error('Unsupported replay or rules version');
  const fields = ['schema','rulesVersion','engineRulesVersion','verification','target','challenge','seed','depth','pieceStream','status','reason','winner','outcome','rounds','committedRounds','events','players','matchId','execution'];
  if (Object.keys(record).some(key => !fields.includes(key))) throw new Error('Unknown replay field');
  const challenge = validateArenaChallenge(record.challenge);
  if (record.engineRulesVersion !== challenge.rulesVersion) throw Error('Replay engine/challenge rules mismatch');
  if (challenge.mode !== (record.rulesVersion === PLACEMENT_RULES_VERSION ? 'fixed-placement' : 'race-1000') || record.seed !== challenge.seed || record.depth !== challenge.depth || canonical(record.pieceStream) !== canonical(challenge.pieceStream) || (!validRaceTarget(record.target)||(record.rulesVersion!==TARGET_RULES_VERSION&&record.target!==RACE_TARGET)) || !['completed','failed','stopped'].includes(record.status)) throw new Error('Invalid race metadata');
  if (!Array.isArray(record.players) || record.players.length < 1 || record.players.length > 2 || !Array.isArray(record.rounds) || record.rounds.length > challenge.piecesPerAgent) throw new Error('Invalid replay bounds');
  const committed=record.committedRounds??Math.max(0,record.rounds.length-(record.status==='completed'?0:1));
  if(!Number.isInteger(committed)||committed<0||committed>record.rounds.length||record.rounds.length-committed>(record.status==='completed'?0:1))throw Error('Invalid committed round count');
  if(record.matchId!==undefined&&!validMatchId(record.matchId))throw Error('Invalid recording identifier');
  if(record.execution!==undefined)validateExecution(record.execution,record.matchId,record.players);
  const states = [];
  let bonuses;
  try {
    for (const [index, player] of record.players.entries()) {
      if (Object.keys(player).some(key => !['id','provider','model','score','lines','pieces','finalState','requests','tokens','actions','displayName','avatar','profile'].includes(key))) throw new Error('Unknown replay player field');
      if(player.profile!==undefined)validatePlayerProfile(player.profile);
      if(player.displayName!==undefined&&(typeof player.displayName!=='string'||player.displayName.length>40))throw Error('Invalid display name');if(player.avatar!==undefined&&!['tetrais','pilot','star','moon'].includes(player.avatar))throw Error('Invalid avatar');
      if (player.id !== ['A','B'][index] || !Array.isArray(player.actions) || player.actions.length > challenge.piecesPerAgent * 1000) throw new Error('Invalid player actions');
      if(record.execution){const execution=record.execution.players[index];if(execution.simulationDurationMs!==null&&execution.simulationDurationMs!==player.actions.length*challenge.fixedStepMs)throw Error('Execution simulation duration mismatch');if(execution.decisions.reduce((n,d)=>n+d.acceptedActions,0)!==player.actions.length)throw Error('Execution accepted action count mismatch');}
      const state = { id: player.id, environment: createArenaEnvironment(challenge), pieces: 0, actions: [], status: 'Replay',gameplayEvents:[] };
      state.environment.engine.on('pieceLock', () => state.pieces++);
      if(collectStatistics){
        state.environment.engine.on('lineClear',detail=>state.gameplayEvents.push({type:'clear',round:timeline.round,placement:state.pieces+1,simulationMs:(state.actions.length+1)*challenge.fixedStepMs,detail:structuredClone(detail)}));
        state.environment.engine.on('pieceLock',({cleared})=>state.gameplayEvents.push({type:'lock',round:timeline.round,placement:state.pieces,cleared:structuredClone(cleared)}));
      }
      states.push(state);
    }
    const timeline = new RaceTimeline(states, record.target);
    states.forEach(s => s.environment.engine.start());
    if(challenge.rulesVersion===AI_RULES_VERSION)bonuses=new SharedBonusManager(states.map(s=>s.environment.engine),{seed:challenge.seed});
    const cursors = states.map(() => 0), frames = [];
    const capture = () => { if (collectFrames) frames.push(states.map(s => ({ ...raceSnapshot(s), id: s.id, actions: structuredClone(s.actions) }))); };
    capture();
    let outcome = resolveRace(states, 0, challenge.piecesPerAgent, record.rulesVersion, record.target);
    if (outcome) timeline.completeRound(states, outcome);
    for (const [index, counts] of record.rounds.entries()) {
      if (outcome) throw new Error('Moves after finish');
      if (!Array.isArray(counts) || counts.length !== states.length) throw new Error('Invalid round');
      timeline.round = index + 1;
      for (const [side, state] of states.entries()) {
        const count = counts[side], player = record.players[side], engine = state.environment.engine;
        if (!Number.isInteger(count) || count < 0 || count > (player.provider === 'human' ? 1000 : 20) || cursors[side] + count > player.actions.length) throw new Error('Invalid round actions');
        const before = state.pieces, pieceId = engine.currentPiece?.pieceId;
        for (let n = 0; n < count; n++) {
          if (engine.isGameOver || state.pieces !== before || engine.currentPiece?.pieceId !== pieceId) throw new Error('Illegal move after piece boundary');
          const action = player.actions[cursors[side]++];
          const step = state.environment.step(action);
          if (!step.actionSucceeded || canonical(step.action) !== canonical(action)) throw new Error('Illegal replay action');
          state.actions.push({ ...step.action });
        }
        const partial = index>=committed;
        if (!partial && !engine.isGameOver && state.pieces !== before + 1) throw new Error('Incomplete placement');
      }
      const partialRound = index>=committed;
      outcome = partialRound ? null : resolveRace(states, index + 1, challenge.piecesPerAgent, record.rulesVersion, record.target);
      if (!partialRound) {bonuses?.advanceRound();timeline.completeRound(states, outcome);}
      capture();
    }
    if (record.status === 'completed' && !outcome) throw new Error('Premature race finish');
    const winner = record.status === 'completed' ? outcome?.winner ?? null : null;
    if (winner !== record.winner || canonical(record.outcome) !== canonical(record.status === 'completed' ? outcome : null)) throw new Error('Winner/outcome mismatch');
    states.forEach((s, index) => {
      const player = record.players[index];
      if (cursors[index] !== player.actions.length || canonical(raceSnapshot(s)) !== canonical(player.finalState) || player.score !== s.environment.engine.score || player.lines !== s.environment.engine.linesCleared || player.pieces !== s.pieces) throw new Error('Replay score/board mismatch');
    });
    // Provider arrival order can differ; editorial order is round, side, engine event.
    const events = orderRaceEvents(timeline.events);
    if (canonical(events) !== canonical(record.events)) throw new Error('Replay event mismatch');
    return { verification: 'local-consistent', winner, outcome, players: states.map(raceSnapshot), events, frames, committedRounds:committed,...(collectStatistics?{statistics:states.map(s=>({id:s.id,events:s.gameplayEvents,pieces:s.pieces,simulationDurationMs:s.actions.length*challenge.fixedStepMs}))}:{}) };
  } finally { bonuses?.destroy();states.forEach(s => s.environment.destroy()); }
}

export function orderRaceEvents(events) {
  return [...events].sort((a,b) => a.round - b.round || (a.player || 'Z').localeCompare(b.player || 'Z') || a.index - b.index).map((event,index) => ({ ...event, index }));
}
