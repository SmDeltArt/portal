import { canonical, replayHash } from './ArenaEventLog.js';
import { replayArena } from './ArenaMatchManager.js';
import { replayRace, RACE_REPLAY_VERSION } from './RaceReplay.js';
import { validMatchId } from './MatchTelemetry.js';

export const MATCH_EXPORT_SCHEMA='tetrais-match-export/v1';
export const MATCH_REPORT_SCHEMA='tetrais-match-report/v1';
const CHECKPOINT_KEY='tetrais:arena:last-interruption:v1';

export function hasMatchCheckpoint(storage=localStorage){
  try{return storage.getItem(CHECKPOINT_KEY)!==null;}catch{return false;}
}

export function saveMatchCheckpoint(record,storage=localStorage){
  try{
    let saved;
    try{saved=JSON.parse(storage.getItem(CHECKPOINT_KEY)||'null');}catch{/* Replace an unreadable checkpoint with the current one. */}
    if(Date.parse(saved?.execution?.startedAtUtc)>Date.parse(record.execution?.startedAtUtc))return false;
    storage.setItem(CHECKPOINT_KEY,JSON.stringify(record));return true;
  }catch{return false;}
}

export function readMatchCheckpoint(storage=localStorage){
  const record=JSON.parse(storage.getItem(CHECKPOINT_KEY)||'null');
  if(!record)throw Error('No saved Arena snapshot');
  replayRace(record);
  return record;
}

export function clearMatchCheckpoint(matchId,storage=localStorage){
  try{if(JSON.parse(storage.getItem(CHECKPOINT_KEY)||'null')?.matchId===matchId)storage.removeItem(CHECKPOINT_KEY);}catch{/* An unavailable save cannot alter the match. */}
}
export function recordingMatchId(record){
  if(record?.matchId!==undefined){if(!validMatchId(record.matchId))throw Error('Invalid match identifier');return record.matchId;}
  if(record?.schema==='tetrais-arena-replay/v1')return 'A0-'+replayHash(record);
  // Stable legacy content identity. Diagnostic fingerprint, not a signature.
  const text=canonical(record);let id='';
  for(const seed of [2166136261,3339675911,2246822507,3266489909]){let hash=seed;for(const c of text)hash=Math.imul(hash^c.charCodeAt(0),16777619);id+=(hash>>>0).toString(16).padStart(8,'0');}
  return 'legacy-'+id;
}
function statistics(player,events,pieces,simulationDurationMs,score){
  const clears=events.filter(e=>e.type==='clear');let streak=0,consecutiveClearCombos=0;
  for(const event of events.filter(e=>e.type==='lock')){const c=event.cleared;const units=c.layersClearedY+c.linesClearedX+c.linesClearedZ;streak=units?streak+1:0;if(streak>=2)consecutiveClearCombos++;}
  return {id:player.id,provider:player.provider??'local-heuristic',model:player.model??'local-heuristic-'+player.id.toLowerCase(),score,pieces,simulationDurationMs,
    clearUnits:clears.reduce((n,e)=>n+e.detail.totalCleared,0),
    physicalClears:clears.reduce((n,e)=>n+e.detail.cleared.layersClearedY+e.detail.cleared.linesClearedX+e.detail.cleared.linesClearedZ,0),
    consecutiveClearCombos,
    scoreProgression:[{score:0,points:0,placement:0,round:0,simulationMs:0},...clears.map(e=>({score:e.detail.score,points:e.detail.points,placement:e.placement,round:e.round??null,simulationMs:e.simulationMs}))],
    combinations:clears.filter(e=>e.detail.totalCleared>1).map(e=>({placement:e.placement,round:e.round??null,clearUnits:e.detail.totalCleared,...e.detail.cleared})),
    bonusAchievements:clears.filter(e=>e.detail.bonusRewardApplied).map(e=>({placement:e.placement,round:e.round??null,multiplier:e.detail.bonusMultiplier,points:e.detail.points}))};
}
export function deriveMatchReport(record){
  let players,leadChanges,outcome;
  if(record?.schema===RACE_REPLAY_VERSION){
    const replay=replayRace(record,{collectStatistics:true});
    players=replay.statistics.map((s,i)=>statistics(record.players[i],s.events,s.pieces,s.simulationDurationMs,replay.players[i].score));
    leadChanges=replay.events.filter(e=>e.type==='lead-change').map(({round,from,to,scores,margin})=>({round,from,to,scores,margin}));
    outcome={status:record.status,reason:record.outcome?.reason||record.reason,winner:replay.winner,round:record.outcome?.round??null};
  }else if(record?.schema==='tetrais-arena-replay/v1'){
    const replay=replayArena(record,{collectStatistics:true});
    players=replay.map((s,i)=>statistics(record.players[i],s.events,s.pieces,s.simulationDurationMs,s.state.score));leadChanges=null;
    outcome={status:'tactical-benchmark',reason:'final-score-comparison',winner:players[0].score===players[1].score?'draw':players[players[0].score>players[1].score?0:1].id,round:null};
  }else throw Error('Recorded race or tactical actions required; a standalone statistical report cannot prove gameplay.');
  return {schema:MATCH_REPORT_SCHEMA,matchId:recordingMatchId(record),recordingSchema:record.schema,rulesVersion:record.engineRulesVersion||record.challenge.rulesVersion,
    verification:{replay:'local-consistent',hostedScore:'unavailable',execution:record.execution?'client-observed-unattested':'unavailable'},
    execution:record.execution?structuredClone(record.execution):null,telemetryStatus:record.execution?'recorded':'unavailable-legacy',outcome,statistics:{players,leadChanges}};
}
export function createMatchExport(record){
  const report=deriveMatchReport(record);
  return {schema:MATCH_EXPORT_SCHEMA,matchId:report.matchId,exportedAtUtc:new Date().toISOString(),recording:structuredClone(record),report};
}
export function importMatchExport(input){
  if(input?.schema!==MATCH_EXPORT_SCHEMA)return {recording:input,report:deriveMatchReport(input)};
  if(Object.keys(input).sort().join(',')!=='exportedAtUtc,matchId,recording,report,schema'||!validMatchId(input.matchId)||typeof input.exportedAtUtc!=='string'||!Number.isFinite(Date.parse(input.exportedAtUtc)))throw Error('Invalid unified match export');
  const report=deriveMatchReport(input.recording);
  if(input.matchId!==report.matchId||canonical(input.report)!==canonical(report))throw Error('Match/report identifier or statistics mismatch');
  return {recording:input.recording,report};
}
export function matchExportFilename(record,kind='match-report',now=new Date()){
  if(!['match-report','replay','tactical-report'].includes(kind))throw Error('Invalid export kind');
  const date=record?.execution?.startedAtUtc?new Date(record.execution.startedAtUtc):now;
  if(!Number.isFinite(date.getTime()))throw Error('Invalid export date');
  const day=date.toISOString().slice(2,10).replaceAll('-','');return `${day}_TETRAIS_${recordingMatchId(record)}_${kind}.json`;
}
export function downloadMatchExport(record,{legacy=false}={}){
  // Always validate before exporting. Blob URLs are local and revoked after the click.
  const bundle=createMatchExport(record),payload=legacy?record:bundle;
  const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=matchExportFilename(record,legacy?'replay':'match-report');link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
