import { newMatchId, validMatchId, MatchTelemetry, executionError } from './MatchTelemetry.js';
import { SharedBonusManager } from '../game/SharedBonusManager.js';
import { createArenaChallenge, createArenaEnvironment, arenaDecision } from './ArenaMatchManager.js';
import { RACE_RULES_VERSION, PLACEMENT_RULES_VERSION, RACE_REPLAY_VERSION, RACE_TARGET, TARGET_RULES_VERSION, validRaceTarget, resolveRace, raceSnapshot, RaceTimeline, orderRaceEvents } from './RaceReplay.js';
import { COMPETITION_CLOCK,commonTurnDeadline,competitorKind } from './competition-contract.js';
import { validatePlayerProfile } from '../ui/PlayerProfileManager.js';
import { AI_RULES_VERSION, validateAgentAction } from '../ai/environment.js';

const wait = (ms, signal) => new Promise((resolve, reject) => {
  signal.throwIfAborted();
  const abort = () => { clearTimeout(timer); reject(signal.reason); };
  const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
  signal.addEventListener('abort', abort, { once: true });
});

export class VisualArenaMatch {
  constructor({ matchId = newMatchId(), seed, depth, pieces = 200, mode = 'race-1000', targetScore = RACE_TARGET, difficulty = 'easy', players, adapters, onUpdate = () => {}, actionDelayMs = 100, timeLimitMs = 300000, decisionDeadlineMs = 60000 }) {
    if (!Array.isArray(players) || players.length < 1 || players.length > 2 || players.some(p => !['openai','moonshot','ollama-cloud','ollama','human','local-practice'].includes(p?.provider)) || adapters?.length !== players.length) throw new Error('Choose one or two supported players.');
    players.forEach(player=>competitorKind(player.provider));
    decisionDeadlineMs=commonTurnDeadline(players,decisionDeadlineMs);
    if(!validMatchId(matchId))throw Error('Invalid match identifier');
    this.matchId=matchId;
    this.clockPolicy=COMPETITION_CLOCK;
    if (!['race-1000', 'fixed-placement'].includes(mode)) throw new Error('Unsupported visual mode');
    if(!validRaceTarget(targetScore))throw Error('Invalid race target');
    this.target = mode==='fixed-placement'?RACE_TARGET:targetScore;
    this.rulesVersion = mode === 'fixed-placement' ? PLACEMENT_RULES_VERSION : this.target===RACE_TARGET?RACE_RULES_VERSION:TARGET_RULES_VERSION;
    this.challenge = createArenaChallenge({ seed, depth, piecesPerAgent: pieces, mode, difficulty, perDecisionDeadlineMs:decisionDeadlineMs, totalRunTimeoutMs:timeLimitMs });
    this.players = players.map(({ provider, model, timeoutMs,displayName,avatar,profile }, index) => ({ id: ['A', 'B'][index], provider, model, timeoutMs:decisionDeadlineMs,...(provider==='human'&&profile?{profile:validatePlayerProfile(profile)}:{}),...(provider==='human'&&typeof displayName==='string'?{displayName:displayName.slice(0,40)}:{}),...(provider==='human'&&['tetrais','pilot','star','moon'].includes(avatar)?{avatar}:{}) }));
    if (!Number.isInteger(timeLimitMs) || timeLimitMs < 1 || timeLimitMs > 300000) throw new Error('Invalid match time cap');
    this.timeLimitMs = timeLimitMs;
    this.adapters = adapters; this.onUpdate = onUpdate; this.actionDelayMs = actionDelayMs;
    this.states = this.players.map(player => ({ ...player, environment: createArenaEnvironment(this.challenge), pieces: 0, requests: 0, tokens: 0, usageKnown: ['human','local-practice'].includes(player.provider), usageUnknown: false, latencyMs: 0, status: 'Ready', actions: [] }));
    this.timeline = new RaceTimeline(this.states,this.target);
    for (const state of this.states) {
      state.environment.engine.on('pieceLock', () => { state.pieces++; });
      state.environment.engine.start();
    }
    this.bonuses = new SharedBonusManager(this.states.map(s=>s.environment.engine),{seed:this.challenge.seed});
    this.telemetry=new MatchTelemetry(matchId,this.players);
    this.controller = new AbortController(); this.running = false; this.started = false;
  }
  pause() {if(this.running)this.paused=true;}
  resume() {this.paused=false;for(const release of this.pauseWaiters||[])release();this.pauseWaiters?.clear();}
  async checkpoint() {
    const signal=this.controller.signal;signal.throwIfAborted();
    while(this.paused)await new Promise((resolve,reject)=>{
      this.pauseWaiters??=new Set();
      const done=()=>{signal.removeEventListener('abort',abort);this.pauseWaiters.delete(done);signal.aborted?reject(signal.reason):resolve();};
      const abort=()=>done();this.pauseWaiters.add(done);signal.addEventListener('abort',abort,{once:true});
      if(signal.aborted)done();
    });
    signal.throwIfAborted();
  }
  cancel() { this.controller.abort(new Error('Stopped. In-flight provider requests may still be billed.')); }
  async run() {
    if (this.started) throw new Error('Create a new match to run again.');
    this.started = true; this.running = true;
    const signal = this.controller.signal;
    const runStarted = performance.now();this.telemetry.start();
    const deadline = setTimeout(() => this.controller.abort(new Error('Match time limit reached.')), this.timeLimitMs);
    let status = 'completed', reason = '';
    let outcome = resolveRace(this.states, 0, this.challenge.piecesPerAgent, this.rulesVersion,this.target);
    const rounds = [];
    if (outcome) this.timeline.completeRound(this.states, outcome);
    try {
      for (let round = 0; round < this.challenge.piecesPerAgent && !outcome; round++) {
        signal.throwIfAborted();
        if(this.paused)await this.checkpoint();signal.throwIfAborted();
        this.timeline.round = round + 1;
        const before = this.states.map(s => s.actions.length);
        const tasks = this.states.map(async (state, index) => {
          const env = state.environment, engine = env.engine;
          if (engine.isGameOver) { state.status = 'Game over'; this.onUpdate(this.states); return; }
          state.status = state.provider === 'human' ? 'Your turn · use the controls' : 'Thinking…';
          if (!['human', 'local-practice'].includes(state.provider)) state.requests++;
          this.onUpdate(this.states);
          if(this.paused)await this.checkpoint();signal.throwIfAborted();
          const began = performance.now();
          const entry=this.telemetry.begin(index,round+1,state.provider==='human'?null:state.timeoutMs);
          try {
          if (state.provider === 'human') {
            await this.adapters[index].play({ environment: env, signal,canAct:()=>!this.paused,maxActions:COMPETITION_CLOCK.maxActionsPerPlacement,onRejected:()=>entry.invalidActions++,onAction: action => {
              entry.acceptedActions++;state.actions.push({...action}); this.onUpdate(this.states);
            }});
            signal.throwIfAborted();
            state.latencyMs = Math.round(performance.now() - began);
            state.status = 'Placement ' + state.pieces + '/' + this.challenge.piecesPerAgent;
            this.telemetry.end(entry);this.onUpdate(this.states); return;
          }
          const result = await arenaDecision(this.adapters[index], { turn: env.getTurnContext(), engine, challenge: this.challenge, signal }, state.timeoutMs);
          this.telemetry.received(entry);this.telemetry.observe(entry,result.telemetry||{provider:state.provider,model:state.model,totalTokens:result.tokens,execution:entry.telemetry.execution,requestAttempts:entry.telemetry.requestAttempts});
          state.latencyMs = Math.round(performance.now() - began);
          if(this.paused)await this.checkpoint();signal.throwIfAborted();
          if (performance.now() - runStarted >= this.timeLimitMs) { this.controller.abort(new Error('Match time limit reached.')); signal.throwIfAborted(); }
          if (state.latencyMs > state.timeoutMs) throw new Error('decision-timeout');
          state.usageUnknown ||= result.tokens === null || result.tokens === undefined;
          state.usageKnown = !state.usageUnknown;
          state.tokens += result.tokens || 0;
          if (!Array.isArray(result.actions) || result.actions.length < 1 || result.actions.length > 20 || result.actions.at(-1)?.type !== 'hardDrop') throw new Error(state.id + ': incomplete model plan.');
          const pieceId = engine.currentPiece?.pieceId;
          state.status = 'Playing'; this.onUpdate(this.states);
          for (const action of result.actions) {
            if(this.paused)await this.checkpoint();signal.throwIfAborted();
            if (engine.currentPiece?.pieceId !== pieceId) throw new Error(state.id + ': plan crossed a piece boundary.');
            let accepted;try{accepted=validateAgentAction(action, engine.getLegalActions());}catch(error){entry.invalidActions++;throw error;}
            const step = env.step(accepted);
            if (!step.actionSucceeded){entry.invalidActions++;throw new Error(state.id + ': model action failed.');}
            entry.acceptedActions++;
            state.actions.push({ ...accepted });
            this.onUpdate(this.states);
            if (this.actionDelayMs) await wait(this.actionDelayMs, signal);
          }
          state.status = (state.provider === 'local-practice' ? '' : 'MODEL READY · ') + (engine.isGameOver ? 'Game over' : 'Placement ' + state.pieces + '/' + this.challenge.piecesPerAgent);
          this.telemetry.end(entry);this.onUpdate(this.states);
          }catch(error){if(!error.telemetry&&this.adapters[index].lastTelemetry)error.telemetry=this.adapters[index].lastTelemetry;this.telemetry.end(entry,executionError(error),error);throw error;}
        });
        // Stop even when a provider ignores AbortSignal. Every mutation path
        // checks that signal again before accepting a late response.
        let abort;
        const aborted = new Promise((_, reject) => {
          abort = () => reject(signal.reason);
          signal.addEventListener('abort', abort, { once: true });
          if (signal.aborted) abort();
        });
        try { await Promise.race([Promise.all(tasks), aborted]); }
        finally {
          signal.removeEventListener('abort', abort);
          rounds.push(this.states.map((s, i) => s.actions.length - before[i]));
        }
        this.bonuses.advanceRound();
        outcome = resolveRace(this.states, round + 1, this.challenge.piecesPerAgent, this.rulesVersion,this.target);
        this.timeline.completeRound(this.states, outcome);
        this.onUpdate(this.states);
      }
    } catch (error) {
      status = signal.aborted ? 'stopped' : 'failed';
      // Persist stable reasons only, never adapter messages or provider responses.
      const message = error instanceof Error ? error.message : '';
      reason = signal.aborted ? (/time limit/.test(message) ? 'time-cap' : 'cancelled')
        : /decision-timeout|DECISION_TIMEOUT|UPSTREAM_TIMEOUT/.test(message) ? 'decision-timeout'
        : /request or token allowance|BUDGET_STOP/.test(message) ? 'budget-stop'
        : /plan|action|piece boundary/.test(message) ? 'invalid-plan'
        : ['RELAY_UNAVAILABLE','AUTH_REJECTED','MODEL_NOT_ALLOWED','INVALID_RESPONSE','REQUEST_REJECTED','UPSTREAM_REJECTED'].includes(error?.code) ? error.code.toLowerCase().replaceAll('_','-') : 'adapter-error';
      this.controller.abort(error);
    } finally {
      clearTimeout(deadline); this.running = false;this.resume();
      // No callbacks or queued moves may update a finished/cancelled match.
      this.controller.abort(new Error('Match finished.'));
      for (const adapter of this.adapters) adapter?.clearCredentials?.();
      for (const state of this.states) state.status = status === 'completed' ? 'Finished' : reason === 'decision-timeout' || reason === 'time-cap' ? 'TIMEOUT' : status === 'stopped' ? 'Cancelled' : reason === 'relay-unavailable' ? 'OFFLINE' : 'ERROR';
      this.onUpdate(this.states);
    }
    const execution=this.telemetry.finish(this.states,reason||'cancelled');
    const players = this.states.map((state,index) => ({ id: state.id, provider: state.provider, model: state.model,...(state.profile?{profile:state.profile}:{}),...(state.displayName?{displayName:state.displayName}:{}),...(state.avatar?{avatar:state.avatar}:{}),
      score: state.environment.engine.score, lines: state.environment.engine.linesCleared, pieces: state.pieces,
      finalState: raceSnapshot(state), requests: execution.players[index].requestAttempts, tokens: state.usageKnown ? state.tokens : null, actions: state.actions.map(action => ({ ...action })) }));
    const winner = status === 'completed' ? outcome?.winner ?? null : null;
    return { schema: RACE_REPLAY_VERSION, matchId:this.matchId, execution, rulesVersion: this.rulesVersion, engineRulesVersion: AI_RULES_VERSION,
      verification: 'local-unverified', target: this.target, challenge: this.challenge, seed: this.challenge.seed,
      depth: this.challenge.depth, pieceStream: [...this.challenge.pieceStream], status, reason, winner,
      outcome: status === 'completed' ? outcome : null, rounds, events: orderRaceEvents(this.timeline.events), players };

  }
  destroy() { this.bonuses?.destroy(); this.cancel(); for (const adapter of this.adapters) adapter?.clearCredentials?.(); for (const state of this.states) state.environment.destroy(); }
}

