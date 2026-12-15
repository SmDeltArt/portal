import { publicDecisionTelemetry } from './MatchTelemetry.js';
import {commonTurnDeadline} from './competition-contract.js';
import { AI_RULES_VERSION } from '../ai/environment.js';
import { frameError } from './arena-frame-channel.js';

function publicAction(action) {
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
    active.timer=setTimeout(()=>{if(this.active===active)this.stop('UPSTREAM_TIMEOUT');},session.snapshot.timeLimitMs);
  }
  async decide(input,{signal}={}) {
    const a=this.active;
    if(!a || input?.matchId!==a.id)throw frameError({code:'STALE_MATCH'});
    if(Object.keys(input).sort().join(',')!=='matchId,side,turn' || !['A','B'].includes(input.side))throw frameError({code:'BAD_PAYLOAD'});
    const side=['A','B'].indexOf(input.side),player=a.snapshot.players[side],adapter=a.adapters[side];
    const piece=input.turn?.observation?.currentPiece?.pieceId;
    if(!player || player.provider==='human' || !adapter || input.turn?.protocol!==AI_RULES_VERSION || !Number.isInteger(piece) || piece<1 || piece>a.snapshot.pieces+2 || JSON.stringify(input.turn).length>110000)throw frameError({code:'BAD_PAYLOAD'});
    const key=input.side+':'+piece, fingerprint=JSON.stringify(input.turn);
    if(a.decisions.has(key)){
      const previous=a.decisions.get(key);
      if(previous.fingerprint!==fingerprint)throw frameError({code:'BAD_PAYLOAD'});
      return previous.promise;
    }
    const previous=a.lastPiece.get(input.side)||0;
    if(piece!==previous+1 || a.inFlight.has(input.side))throw frameError({code:'BAD_PAYLOAD'});
    if(a.decisions.size>=a.snapshot.settings.execution.maxRequests)throw frameError({code:'BUDGET_STOP'});
    a.lastPiece.set(input.side,piece);
    const requestSignal=signal?AbortSignal.any([signal,a.controller.signal]):a.controller.signal;
    a.inFlight.add(input.side);
    const promise=Promise.resolve().then(()=>{requestSignal.throwIfAborted();return adapter.plan({turn:input.turn,signal:requestSignal,deadlineMs:commonTurnDeadline(a.snapshot.players,a.snapshot.decisionDeadlineMs)});}).then(result=>{
      if(this.active!==a || requestSignal.aborted)throw frameError(a.controller.signal.reason||{code:'CANCELLED'});
      // Parsed plans and usage only: never relay provider response objects.
      if(!Array.isArray(result.actions) || result.actions.length<1 || result.actions.length>20 || result.actions.at(-1)?.type!=='hardDrop')throw frameError({code:'INVALID_RESPONSE'});
      return {actions:result.actions.map(publicAction),tokens:typeof result.tokens==='number'&&Number.isFinite(result.tokens)&&result.tokens>=0?result.tokens:null,...(result.telemetry?{telemetry:publicDecisionTelemetry(result.telemetry)}:{})};
    }).catch(error=>{if(/request or token allowance/.test(error?.message||''))throw frameError({code:'BUDGET_STOP'});throw frameError(error);})
      .finally(()=>a.inFlight.delete(input.side));
    a.decisions.set(key,{fingerprint,promise});
    return promise;
  }
  stop(reason='CANCELLED') {
    if(!this.active)return;
    this.lastUsage={id:this.active.id,calls:this.active.ledger?.snapshot?.().calls||0};
    clearTimeout(this.active.timer);this.active.controller.abort(frameError({code:reason}));this.active.adapters.forEach(a=>a?.clearCredentials?.());this.active=null;
  }
}
