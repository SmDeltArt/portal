import { newMatchId, validMatchId, MatchTelemetry, executionError } from './MatchTelemetry.js';
import { SharedBonusManager } from '../game/SharedBonusManager.js';
import { createArenaChallenge, createArenaEnvironment, arenaDecision } from './ArenaMatchManager.js';
import { RACE_RULES_VERSION, PLACEMENT_RULES_VERSION, RACE_REPLAY_VERSION, RACE_TARGET, TARGET_RULES_VERSION, validRaceTarget, resolveRace, raceSnapshot, RaceTimeline, orderRaceEvents } from './RaceReplay.js';
import { COMPETITION_CLOCK,commonTurnDeadline,competitorKind,MAX_VISUAL_MATCH_SECONDS } from './competition-contract.js';
import { validatePlayerProfile } from '../ui/PlayerProfileManager.js';
import { AI_RULES_VERSION, validateAgentAction } from '../ai/environment.js';
import { isRecoverableTurnError } from './request-status.js';
import { legalPlacementChoices } from './engine-placement-evaluator.js';

const wait = (ms, signal) => new Promise((resolve, reject) => {
  signal.throwIfAborted();
  const abort = () => { clearTimeout(timer); reject(signal.reason); };
  const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
  signal.addEventListener('abort', abort, { once: true });
});

export class VisualArenaMatch {
  constructor({ matchId = newMatchId(), seed, depth, pieces = 200, mode = 'race-1000', targetScore = RACE_TARGET, difficulty = 'easy', players, adapters, onUpdate = () => {}, onCheckpoint, autoReconnect = false, actionDelayMs = 100, timeLimitMs = 300000, decisionDeadlineMs = 60000, placementChoices = false }) {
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
    if (!Number.isInteger(timeLimitMs) || timeLimitMs < 1 || timeLimitMs > MAX_VISUAL_MATCH_SECONDS*1000) throw new Error('Invalid match time cap');
    this.timeLimitMs = timeLimitMs;
    this.adapters = adapters; this.onUpdate = onUpdate; this.actionDelayMs = actionDelayMs;
    this.placementChoices=placementChoices;
    this.onCheckpoint=onCheckpoint;this.autoReconnect=autoReconnect;
    this.rounds=[];this.committedRounds=0;
    this.states = this.players.map(player => ({ ...player, environment: createArenaEnvironment(this.challenge), pieces: 0, requests: 0, tokens: 0, usageKnown: ['human','local-practice'].includes(player.provider), usageUnknown: false, latencyMs: 0, status: 'Ready', actions: [] }));
    this.timeline = new RaceTimeline(this.states,this.target);
    for (const state of this.states) {
      state.environment.engine.on('pieceLock', () => { state.pieces++; });
      state.environment.engine.start();
    }
    this.bonuses = new SharedBonusManager(this.states.map(s=>s.environment.engine),{seed:this.challenge.seed});
    this.telemetry=new MatchTelemetry(matchId,this.players);
    this.controller = new AbortController(); this.running = false; this.started = false;
    this.recovery = new Map();
  }
  pause() {if(this.running){this.manualPause=true;this.paused=true;}}
  get suspended(){return this.recovery.size>0;}
  get canContinue(){return this.suspended&&[...this.recovery.values()].every(item=>item.status==='ready');}
  get needsAuthorization(){return [...this.recovery.values()].some(item=>item.status==='authorization-required');}
  resume() {
    if(this.suspended&&!this.canContinue)return false;
    for(const [index,item] of this.recovery){this.telemetry.connection(index,item.round,'continued');this.states[index].status='Thinking…';}
    this.recovery.clear();this.manualPause=false;this.releasePause();this.onUpdate(this.states);return true;
  }
  releasePause(){this.paused=false;for(const release of this.pauseWaiters||[])release();this.pauseWaiters?.clear();}
  async checkConnection(item, authorize=false){
    if(item.checking)return;
    item.checking=true;
    try{
      const status=await item.adapter.recover({turn:item.turn,authorize,signal:this.controller.signal});
      this.controller.signal.throwIfAborted();
      if(status==='ready'&&item.status!=='ready')this.telemetry.connection(item.index,item.round,'reconnected');
      item.status=status;
      this.states[item.index].status=status==='ready'?'Connected · waiting to continue':status==='authorization-required'?'Authorization required':'Waiting for connection';
      this.onUpdate(this.states);
      if(this.autoReconnect&&this.canContinue&&!this.manualPause)this.resume();
    } catch(error){
      this.controller.signal.throwIfAborted();
      if(!isRecoverableTurnError(error))throw error;
      item.status='pending';
    } finally {item.checking=false;}
  }
  async authorizeContinuation(){
    const item=[...this.recovery.values()].find(item=>item.status==='authorization-required');
    if(item)await this.checkConnection(item,true);
  }
  async suspendTurn(index,round,adapter,turn){
    const item={index,round,adapter,turn,status:'pending',checking:false};
    this.recovery.set(index,item);this.paused=true;this.telemetry.connection(index,round,'suspended');
    this.states[index].status='Waiting for connection';this.onUpdate(this.states);
    this.saveCheckpoint();
    const signal=this.controller.signal;
    while(this.recovery.get(index)===item){
      if(item.status==='authorization-required'||item.status==='ready'||item.checking){await wait(1000,signal);continue;}
      if(item.status==='unrecoverable')throw Object.assign(Error('DECISION_UNRECOVERABLE'),{code:'DECISION_UNRECOVERABLE'});
      if(item.status==='time-cap')throw Object.assign(Error('Match time limit reached.'),{code:'MATCH_TIME_CAP'});
      await this.checkConnection(item);
      if(item.status==='unrecoverable'||item.status==='time-cap')continue;
      if(item.status==='ready'){await this.checkpoint();break;}
      await wait(1000,signal);
    }
  }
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
  saveCheckpoint(){
    if(!this.onCheckpoint)return;
    try{this.onCheckpoint(this.recording('stopped','interrupted',null,this.telemetry.snapshot(this.states)));}catch{/* Storage failure cannot stop a live match. */}
  }
  async run() {
    if (this.started) throw new Error('Create a new match to run again.');
    this.started = true; this.running = true;
    const signal = this.controller.signal;
    const runStarted = performance.now();this.telemetry.start();
    const deadline = setTimeout(() => this.controller.abort(new Error('Match time limit reached.')), this.timeLimitMs);
    let status = 'completed', reason = '', roundFailed=false;
    let outcome = resolveRace(this.states, 0, this.challenge.piecesPerAgent, this.rulesVersion,this.target);
    if (outcome) this.timeline.completeRound(this.states, outcome);
    try {
      for (let round = 0; round < this.challenge.piecesPerAgent && !outcome; round++) {
        signal.throwIfAborted();
        if(this.paused)await this.checkpoint();signal.throwIfAborted();
        this.timeline.round = round + 1;
        const before = this.states.map(s => s.actions.length);
        this.roundStart=before;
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
          const adapter=this.adapters[index],turn=env.getTurnContext();
          const choices=this.placementChoices?legalPlacementChoices(engine,this.challenge):null;
          if(choices){
            if(!choices.length)throw Error('No legal placement plan available');
            turn.placements=choices.map(choice=>choice.placement);
          }
          let result;
          while(!result){
            const attemptStarted=performance.now();
            try {
              result=await arenaDecision(adapter,{turn,engine,challenge:this.challenge,signal},state.timeoutMs);
              state.latencyMs=Math.round(performance.now()-attemptStarted);
            } catch(error){
              if(!adapter.recover||!isRecoverableTurnError(error))throw error;
              if(error.telemetry)this.telemetry.observe(entry,error.telemetry);
              await this.suspendTurn(index,round+1,adapter,turn);
            }
          }
          entry.latencyMs=state.latencyMs;
          this.telemetry.received(entry);this.telemetry.observe(entry,result.telemetry||{provider:state.provider,model:state.model,totalTokens:result.tokens,execution:entry.telemetry.execution,requestAttempts:entry.telemetry.requestAttempts});
          if(this.paused)await this.checkpoint();signal.throwIfAborted();
          if (performance.now() - runStarted >= this.timeLimitMs) { this.controller.abort(new Error('Match time limit reached.')); signal.throwIfAborted(); }
          if (state.latencyMs > state.timeoutMs) throw new Error('decision-timeout');
          state.usageUnknown ||= result.tokens === null || result.tokens === undefined;
          state.usageKnown = !state.usageUnknown;
          state.tokens += result.tokens || 0;
          const actions=choices?choices.find(choice=>choice.placement.id===result.placementId)?.actions:result.actions;
          if (!Array.isArray(actions) || actions.length < 1 || actions.length > 20 || actions.at(-1)?.type !== 'hardDrop') {
            entry.invalidActions++;throw new Error(state.id + ': invalid placement plan.');
          }
          const pieceId = engine.currentPiece?.pieceId;
          state.status = 'Playing'; this.onUpdate(this.states);
          for (const action of actions) {
            if(this.paused)await this.checkpoint();signal.throwIfAborted();
            if (engine.currentPiece?.pieceId !== pieceId) throw new Error(state.id + ': plan crossed a piece boundary.');
            let accepted;try{accepted=validateAgentAction(action, engine.getLegalActions());}catch(error){entry.invalidActions++;throw error;}
            const step = env.step(accepted,{advanceOnFailure:false});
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
        catch(error){
          if(!signal.aborted){roundFailed=true;this.controller.abort(error);}
          throw error;
        }
        finally {
          signal.removeEventListener('abort', abort);
          this.rounds.push(this.states.map((s, i) => s.actions.length - before[i]));
          this.roundStart=null;
        }
        this.bonuses.advanceRound();
        this.committedRounds++;
        outcome = resolveRace(this.states, round + 1, this.challenge.piecesPerAgent, this.rulesVersion,this.target);
        this.timeline.completeRound(this.states, outcome);
        this.onUpdate(this.states);
        if(!outcome)this.saveCheckpoint();
      }
    } catch (error) {
      const timeCap=error?.code==='MATCH_TIME_CAP'||/time limit/.test(error?.message||'');
      status = timeCap||signal.aborted&&!roundFailed ? 'stopped' : 'failed';
      // Persist stable reasons only, never adapter messages or provider responses.
      const message = error instanceof Error ? error.message : '';
      reason = status==='stopped' ? (timeCap?'time-cap':'cancelled')
        : /decision-timeout|DECISION_TIMEOUT|UPSTREAM_TIMEOUT/.test(message) ? 'decision-timeout'
        : /request or token allowance|BUDGET_STOP/.test(message) ? 'budget-stop'
        : /plan|action|piece boundary/.test(message) ? 'invalid-plan'
        : ['RELAY_UNAVAILABLE','DECISION_UNRECOVERABLE','AUTH_REJECTED','MODEL_NOT_ALLOWED','INVALID_RESPONSE','REQUEST_REJECTED','UPSTREAM_REJECTED'].includes(error?.code) ? error.code.toLowerCase().replaceAll('_','-') : 'adapter-error';
      this.controller.abort(error);
    } finally {
      clearTimeout(deadline); this.running = false;this.recovery.clear();this.releasePause();
      // No callbacks or queued moves may update a finished/cancelled match.
      this.controller.abort(new Error('Match finished.'));
      for (const adapter of this.adapters) adapter?.clearCredentials?.();
      for (const state of this.states) state.status = status === 'completed' ? 'Finished' : reason === 'decision-timeout' || reason === 'time-cap' ? 'TIMEOUT' : status === 'stopped' ? 'Cancelled' : reason === 'relay-unavailable' ? 'OFFLINE' : 'ERROR';
      this.onUpdate(this.states);
    }
    const execution=this.telemetry.finish(this.states,reason||'cancelled');
    return this.recording(status,reason,outcome,execution);
  }

  recording(status,reason,outcome,execution){
    const rounds=this.rounds.map(counts=>[...counts]);
    if(this.roundStart)rounds.push(this.states.map((state,index)=>state.actions.length-this.roundStart[index]));
    const players = this.states.map((state,index) => ({ id: state.id, provider: state.provider, model: state.model,...(state.profile?{profile:state.profile}:{}),...(state.displayName?{displayName:state.displayName}:{}),...(state.avatar?{avatar:state.avatar}:{}),
      score: state.environment.engine.score, lines: state.environment.engine.linesCleared, pieces: state.pieces,
      finalState: raceSnapshot(state), requests: execution.players[index].requestAttempts, tokens: state.usageKnown ? state.tokens : null, actions: state.actions.map(action => ({ ...action })) }));
    const winner = status === 'completed' ? outcome?.winner ?? null : null;
    return { schema: RACE_REPLAY_VERSION, matchId:this.matchId, execution, rulesVersion: this.rulesVersion, engineRulesVersion: AI_RULES_VERSION,
      verification: 'local-unverified', target: this.target, challenge: this.challenge, seed: this.challenge.seed,
      depth: this.challenge.depth, pieceStream: [...this.challenge.pieceStream], status, reason, winner,
      outcome: status === 'completed' ? outcome : null, rounds, committedRounds:this.committedRounds, events: orderRaceEvents(this.timeline.events), players };
  }
  destroy() { this.bonuses?.destroy(); this.cancel(); for (const adapter of this.adapters) adapter?.clearCredentials?.(); for (const state of this.states) state.environment.destroy(); }
}

