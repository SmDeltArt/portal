import { canonical } from './ArenaEventLog.js';
// Execution observations are client/provider claims, never hosted score verification.
export const EXECUTION_SCHEMA='tetrais-match-execution/v1';
export const finiteMetric=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
export const tokenMetric=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const identity=value=>typeof value==='string'&&/^[a-zA-Z0-9_.:/@+\-]{1,130}$/.test(value)?value:null;
export const validMatchId=value=>typeof value==='string'&&/^(?:[a-f0-9]{32}|A0-[a-f0-9]{8}|legacy-[a-f0-9]{32})$/.test(value);
export function newMatchId(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');}
export function executionKind(provider){return ['human','local-practice','local-heuristic'].includes(provider)?'local':['openai','moonshot','ollama-cloud'].includes(provider)?'cloud':'unknown';}
export function estimateCost(usage,pricing){
  const input=tokenMetric(usage.inputTokens),output=tokenMetric(usage.outputTokens);
  if(input===null||output===null||!pricing||finiteMetric(pricing.inputPerMillionUSD)===null||finiteMetric(pricing.outputPerMillionUSD)===null||!identity(pricing.source)||!/^\d{4}-\d{2}-\d{2}$/.test(pricing.asOf||''))return {status:'unavailable',usd:null,source:null,asOf:null};
  const cached=tokenMetric(usage.cachedInputTokens);
  const cacheDiscount=cached!==null&&cached<=input&&finiteMetric(pricing.cachedInputPerMillionUSD)!==null?cached*(pricing.inputPerMillionUSD-pricing.cachedInputPerMillionUSD):0;
  return {status:'estimated',usd:(input*pricing.inputPerMillionUSD-cacheDiscount+output*pricing.outputPerMillionUSD)/1e6,source:pricing.source,asOf:pricing.asOf};
}
// The only adapter metadata allowed across the frame/export boundary. No prompts or raw responses.
export function publicDecisionTelemetry(value={}){
  const timings=value.timings||{},cost=value.cost||{},cachedInputTokens=tokenMetric(value.cachedInputTokens);
  return {provider:identity(value.provider),model:identity(value.model),responseModel:identity(value.responseModel),
    execution:['local','cloud','unknown'].includes(value.execution)?value.execution:'unknown',
    requestAttempts:tokenMetric(value.requestAttempts),inputTokens:tokenMetric(value.inputTokens),outputTokens:tokenMetric(value.outputTokens),totalTokens:tokenMetric(value.totalTokens),
    ...(cachedInputTokens!==null&&cachedInputTokens<=tokenMetric(value.inputTokens)&&tokenMetric(value.inputTokens)!==null?{cachedInputTokens}:{}),
    timings:{totalMs:finiteMetric(timings.totalMs),loadMs:finiteMetric(timings.loadMs),promptEvaluationMs:finiteMetric(timings.promptEvaluationMs),generationMs:finiteMetric(timings.generationMs)},
    cost:cost.status==='estimated'&&finiteMetric(cost.usd)!==null&&identity(cost.source)&&/^\d{4}-\d{2}-\d{2}$/.test(cost.asOf||'')?{status:'estimated',usd:cost.usd,source:cost.source,asOf:cost.asOf}:{status:'unavailable',usd:null,source:null,asOf:null}};
}
export function executionError(error){
  const code=error?.code||error?.message||'';
  if(/DECISION_TIMEOUT|decision-timeout/.test(code))return 'decision-timeout';
  if(/UPSTREAM_TIMEOUT/.test(code))return 'upstream-timeout';
  if(/AUTH_REJECTED/.test(code))return 'auth-rejected';
  if(/MODEL_NOT_ALLOWED/.test(code))return 'model-not-allowed';
  if(/INVALID_RESPONSE/.test(code))return 'invalid-response';
  if(/REQUEST_REJECTED/.test(code))return 'request-rejected';
  if(/UPSTREAM_REJECTED/.test(code))return 'upstream-rejected';
  if(/RELAY_UNAVAILABLE/.test(code))return 'relay-unavailable';
  if(code==='MATCH_TIME_CAP')return 'time-cap';
  if(code==='DECISION_UNRECOVERABLE')return 'decision-unrecoverable';
  if(/BUDGET_STOP|request or token allowance/.test(code))return 'budget-stop';
  if(/cancel|CANCEL|Stopped/.test(code))return 'cancelled';
  if(/plan|action|piece boundary|Unknown action|Illegal/.test(code))return 'invalid-plan';
  return 'adapter-error';
}
const sum=values=>values.length&&values.every(v=>v!==null)?values.reduce((a,b)=>a+b,0):null;
export class MatchTelemetry {
  constructor(matchId,players){if(!validMatchId(matchId))throw Error('Invalid match identifier');this.matchId=matchId;this.players=players;this.decisions=players.map(()=>[]);this.connections=players.map(()=>[]);}
  connection(side,round,event){
    const log=this.connections[side];
    if(log.length<1500)log.push({round,event,atUtc:new Date().toISOString()});
  }
  start(){this.startedAtUtc=new Date().toISOString();this.startedAt=performance.now();}
  begin(side,round,deadlineMs){
    const player=this.players[side],entry={index:this.decisions[side].length+1,round,startedAtUtc:new Date().toISOString(),endedAtUtc:null,latencyMs:null,deadlineMs:finiteMetric(deadlineMs),status:'pending',acceptedActions:0,invalidActions:0,telemetry:publicDecisionTelemetry({provider:player.provider,model:player.model,execution:executionKind(player.provider),requestAttempts:['human','local-practice','local-heuristic'].includes(player.provider)?0:null})};
    Object.defineProperty(entry,'began',{value:performance.now()});this.decisions[side].push(entry);return entry;
  }
  observe(entry,value){if(this.closed||entry.status!=='pending')return;const clean=publicDecisionTelemetry(value);entry.telemetry={...entry.telemetry,...clean,provider:entry.telemetry.provider,model:entry.telemetry.model,execution:clean.execution==='unknown'?entry.telemetry.execution:clean.execution};}
  received(entry){if(!this.closed&&entry.status==='pending'&&entry.latencyMs===null)entry.latencyMs=Math.max(0,performance.now()-entry.began);}
  end(entry,status='accepted',error){if(this.closed||entry.status!=='pending')return;if(error?.telemetry)this.observe(entry,error.telemetry);entry.endedAtUtc=new Date().toISOString();if(entry.latencyMs===null)entry.latencyMs=Math.max(0,performance.now()-entry.began);entry.status=status;}
  cost(side){
    if(['human','local-practice','local-heuristic'].includes(this.players[side].provider))return {status:'not-applicable',usd:null};
    const billable=this.decisions[side].filter(decision=>decision.telemetry.requestAttempts!==0);
    const estimates=billable.filter(decision=>decision.telemetry.cost.status==='estimated');
    if(!estimates.length)return {status:'unavailable',usd:null};
    return {status:billable.length===estimates.length?'estimated':'partial',usd:estimates.reduce((total,decision)=>total+decision.telemetry.cost.usd,0)};
  }
  finish(states,reason='cancelled'){
    for(const entries of this.decisions)for(const entry of entries)if(entry.status==='pending')this.end(entry,reason);
    this.closed=true;
    return this.snapshot(states);
  }
  snapshot(states){
    const endedAtUtc=new Date().toISOString(),now=performance.now();
    return {schema:EXECUTION_SCHEMA,matchId:this.matchId,startedAtUtc:this.startedAtUtc,endedAtUtc,wallDurationMs:Math.max(0,now-this.startedAt),
      clock:'accepted-action-steps',players:this.players.map((player,index)=>{
        const entries=this.decisions[index].map(entry=>entry.status==='pending'?{...entry,status:'cancelled',endedAtUtc,latencyMs:entry.latencyMs??Math.max(0,now-entry.began)}:entry);
        const metadata=entries.map(d=>d.telemetry),input=metadata.map(t=>t.inputTokens),output=metadata.map(t=>t.outputTokens),nonModel=['human','local-practice','local-heuristic'].includes(player.provider);
        return {id:player.id||['A','B'][index],provider:player.provider,model:player.model,execution:metadata.some(t=>t.execution==='cloud')?'cloud':metadata.some(t=>t.execution==='local')?'local':executionKind(player.provider),
          simulationDurationMs:states?.[index]?.actions?states[index].actions.length*(states[index].environment?.engine.fixedStepMs||50):null,
          decisionAttempts:entries.length,requestAttempts:nonModel?0:sum(metadata.map(t=>t.requestAttempts)),acceptedDecisions:entries.filter(d=>d.status==='accepted').length,
          invalidActions:entries.reduce((n,d)=>n+d.invalidActions,0),timeouts:entries.filter(d=>['decision-timeout','upstream-timeout'].includes(d.status)).length,
          inputTokens:nonModel?null:sum(input),outputTokens:nonModel?null:sum(output),totalTokens:nonModel?null:sum(metadata.map(t=>t.totalTokens)),
          usageStatus:nonModel?'not-applicable':metadata.length&&input.every(v=>v!==null)&&output.every(v=>v!==null)?'complete':metadata.some(t=>t.inputTokens!==null||t.outputTokens!==null||t.totalTokens!==null)?'partial':'unavailable',
          cost:this.cost(index),decisions:structuredClone(entries),...(this.connections[index].length?{connections:structuredClone(this.connections[index])}:{})};
      })};
  }
}
// Imported telemetry remains unattested. Reject extra/private fields rather than forwarding them.
export function validateExecution(value,matchId,players){
  if(!value||value.schema!==EXECUTION_SCHEMA||value.matchId!==matchId||!Array.isArray(value.players)||value.players.length!==players.length)throw Error('Invalid execution metadata');
  const utc=v=>v===null||(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T.*Z$/.test(v)&&Number.isFinite(Date.parse(v)));
  if(!utc(value.startedAtUtc)||!utc(value.endedAtUtc)||finiteMetric(value.wallDurationMs)===null||value.clock!=='accepted-action-steps')throw Error('Invalid execution clock');
  if(Date.parse(value.endedAtUtc)<Date.parse(value.startedAtUtc))throw Error('Invalid execution interval');
  const allowed=new Set(['id','provider','model','execution','simulationDurationMs','decisionAttempts','requestAttempts','acceptedDecisions','invalidActions','timeouts','inputTokens','outputTokens','totalTokens','usageStatus','cost','decisions','connections']);
  value.players.forEach((p,i)=>{
    if(p.id!==players[i].id||p.provider!==players[i].provider||p.model!==players[i].model||(p.provider==='ollama'?!['local','cloud','unknown'].includes(p.execution):p.execution!==executionKind(p.provider))||Object.keys(p).some(k=>!allowed.has(k))||!Array.isArray(p.decisions)||p.decisions.length>500)throw Error('Invalid execution player');
    for(const key of ['simulationDurationMs','requestAttempts','inputTokens','outputTokens','totalTokens'])if(p[key]!==null&&finiteMetric(p[key])===null)throw Error('Invalid execution metric');
    for(const key of ['decisionAttempts','acceptedDecisions','invalidActions','timeouts'])if(tokenMetric(p[key])===null)throw Error('Invalid execution counter');
    if(p.decisionAttempts!==p.decisions.length||p.acceptedDecisions>p.decisionAttempts||p.timeouts>p.decisionAttempts)throw Error('Invalid execution counts');
    if(!['complete','partial','unavailable','not-applicable'].includes(p.usageStatus)||!['estimated','partial','unavailable','not-applicable'].includes(p.cost?.status)||(['estimated','partial'].includes(p.cost.status)?finiteMetric(p.cost.usd)===null:p.cost.usd!==null))throw Error('Invalid execution availability');
    if(p.connections!==undefined&&(!Array.isArray(p.connections)||p.connections.length>1500||p.connections.some(event=>!event||Object.keys(event).sort().join(',')!=='atUtc,event,round'||!Number.isInteger(event.round)||event.round<1||event.round>500||!event.atUtc||!utc(event.atUtc)||!['suspended','reconnected','continued'].includes(event.event))))throw Error('Invalid connection diagnostics');
    p.decisions.forEach((d,index)=>{
      if(d.index!==index+1||!Number.isInteger(d.round)||d.round<1||d.round>500||!utc(d.startedAtUtc)||!utc(d.endedAtUtc)||finiteMetric(d.latencyMs)===null||!(d.deadlineMs===null||finiteMetric(d.deadlineMs)!==null)||tokenMetric(d.acceptedActions)===null||tokenMetric(d.invalidActions)===null||!['accepted','cancelled','time-cap','decision-timeout','upstream-timeout','auth-rejected','model-not-allowed','invalid-response','request-rejected','upstream-rejected','relay-unavailable','decision-unrecoverable','budget-stop','invalid-plan','adapter-error'].includes(d.status)||Object.keys(d).sort().join(',')!=='acceptedActions,deadlineMs,endedAtUtc,index,invalidActions,latencyMs,round,startedAtUtc,status,telemetry')throw Error('Invalid decision metadata');
      if(canonical(publicDecisionTelemetry(d.telemetry))!==canonical(d.telemetry)||d.telemetry.provider!==p.provider||d.telemetry.model!==p.model)throw Error('Invalid public decision telemetry');
    });
    if(p.cost.usd!==null){
      const estimates=p.decisions.filter(decision=>decision.telemetry.cost.status==='estimated');
      if(!estimates.length||estimates.reduce((total,decision)=>total+decision.telemetry.cost.usd,0)!==p.cost.usd)throw Error('Inconsistent execution cost');
    }
  });
  if(Object.keys(value).sort().join(',')!=='clock,endedAtUtc,matchId,players,schema,startedAtUtc,wallDurationMs')throw Error('Unknown execution field');
  return value;
}
