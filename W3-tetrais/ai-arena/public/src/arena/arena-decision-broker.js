import { publicDecisionTelemetry } from './MatchTelemetry.js';
import {commonTurnDeadline} from './competition-contract.js';
import { AI_RULES_VERSION } from '../ai/environment.js';
import { frameError } from './arena-frame-channel.js';
import { isRecoverableTurnError } from './request-status.js';

export function publicArenaAction(action) {
  if(action?.type==='move' && [action.dx,action.dy,action.dz].every(Number.isInteger) && Math.abs(action.dx)+Math.abs(action.dy)+Math.abs(action.dz)===1)
    return {type:'move',dx:action.dx,dy:action.dy,dz:action.dz};
  if(action?.type==='moveDiagonal' && [-1,1].includes(action.dx) && [-1,1].includes(action.dz))return {type:'moveDiagonal',dx:action.dx,dy:0,dz:action.dz};
  if(action?.type==='rotate' && ['x','-x','y','-y','z','-z'].includes(action.axis))return {type:'rotate',axis:action.axis};
  if(['hardDrop','wait'].includes(action?.type))return {type:action.type};
  throw frameError({code:'INVALID_RESPONSE'});
}

// Parent-only provider boundary: one existing ledger and adapter set per match.
export class ArenaDecisionBroker {
  constructor() {this.active=null;this.lastUsage=null;}
  open(id,session) {
    this.stop();
    this.active={id,...session,controller:new AbortController(),decisions:new Map(),lastPiece:new Map(),inFlight:new Set()};
    const active=this.active;
    active.timer=setTimeout(()=>{if(this.active===active)this.stop('MATCH_TIME_CAP');},session.snapshot.timeLimitMs);
  }
  async decide(input,{signal}={}) {
    const a=this.active;
    if(!a || input?.matchId!==a.id)throw frameError({code:this.lastUsage?.id===input?.matchId&&this.lastUsage?.reason==='MATCH_TIME_CAP'?'MATCH_TIME_CAP':'STALE_MATCH'});
    if(Object.keys(input).sort().join(',')!=='matchId,side,turn' || !['A','B'].includes(input.side))throw frameError({code:'BAD_PAYLOAD'});
    const side=['A','B'].indexOf(input.side),player=a.snapshot.players[side],adapter=a.adapters[side];
    const piece=input.turn?.observation?.currentPiece?.pieceId;
    if(!player || player.provider==='human' || !adapter || input.turn?.protocol!==AI_RULES_VERSION || !Number.isInteger(piece) || piece<1 || piece>a.snapshot.pieces+2 || JSON.stringify(input.turn).length>110000)throw frameError({code:'BAD_PAYLOAD'});
    const key=input.side+':'+piece, fingerprint=JSON.stringify(input.turn);
    let decision=a.decisions.get(key);
    if(decision){
      if(decision.fingerprint!==fingerprint)throw frameError({code:'BAD_PAYLOAD'});
      if(!decision.retry)return decision.promise;
      decision.retry=false;
    }else{
      const previous=a.lastPiece.get(input.side)||0;
      if(piece!==previous+1 || a.inFlight.has(input.side))throw frameError({code:'BAD_PAYLOAD'});
      if(a.decisions.size>=a.snapshot.settings.execution.maxRequests)throw frameError({code:'BUDGET_STOP'});
      a.lastPiece.set(input.side,piece);
      decision={fingerprint};a.decisions.set(key,decision);
    }
    const requestSignal=signal?AbortSignal.any([signal,a.controller.signal]):a.controller.signal;
    a.inFlight.add(input.side);
    const promise=Promise.resolve().then(()=>{requestSignal.throwIfAborted();return adapter.plan({turn:input.turn,signal:requestSignal,deadlineMs:commonTurnDeadline(a.snapshot.players,a.snapshot.decisionDeadlineMs)});}).then(result=>{
      if(this.active!==a || requestSignal.aborted)throw frameError(a.controller.signal.reason||{code:'CANCELLED'});
      const usage={tokens:typeof result.tokens==='number'&&Number.isFinite(result.tokens)&&result.tokens>=0?result.tokens:null,...(result.telemetry?{telemetry:publicDecisionTelemetry(result.telemetry)}:{})};
      if(Array.isArray(input.turn.placements)){
        if(!Number.isInteger(result.placementId)||!input.turn.placements.some(placement=>placement.id===result.placementId))throw frameError({code:'INVALID_RESPONSE',telemetry:result.telemetry});
        return {placementId:result.placementId,...usage};
      }
      // Parsed plans and usage only: never relay provider response objects.
      if(!Array.isArray(result.actions) || result.actions.length<1 || result.actions.length>20 || result.actions.at(-1)?.type!=='hardDrop')throw frameError({code:'INVALID_RESPONSE'});
      return {actions:result.actions.map(publicArenaAction),...usage};
    }).catch(error=>{if(/request or token allowance/.test(error?.message||''))throw frameError({code:'BUDGET_STOP'});decision.recoverable=isRecoverableTurnError(error)||requestSignal.aborted;throw frameError(error);})
      .finally(()=>a.inFlight.delete(input.side));
    decision.promise=promise;
    return promise;
  }
  async recover({matchId,side,authorize},{signal}={}){
    const active=this.active;
    if(!active||active.id!==matchId||!['A','B'].includes(side)||typeof authorize!=='boolean')return this.lastUsage?.id===matchId&&this.lastUsage?.reason==='MATCH_TIME_CAP'?'time-cap':'unrecoverable';
    const decision=active.decisions.get(side+':'+active.lastPiece.get(side));
    const adapter=active.adapters[['A','B'].indexOf(side)];
    if(!decision||!adapter?.recover)return 'unrecoverable';
    if(active.inFlight.has(side))return 'pending';
    const status=await adapter.recover({turn:JSON.parse(decision.fingerprint),authorize,signal:signal?AbortSignal.any([signal,active.controller.signal]):active.controller.signal});
    if(status==='ready'&&decision.recoverable)decision.retry=true;
    return status;
  }
  stop(reason='CANCELLED') {
    if(!this.active)return;
    this.lastUsage={id:this.active.id,calls:this.active.ledger?.snapshot?.().calls||0,reason};
    clearTimeout(this.active.timer);this.active.controller.abort(frameError({code:reason}));this.active.adapters.forEach(a=>a?.clearCredentials?.());this.active=null;
  }
}
