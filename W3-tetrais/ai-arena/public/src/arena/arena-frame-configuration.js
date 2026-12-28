import { frameError, publicFramePayload } from './arena-frame-channel.js';
import { MAX_VISUAL_MATCH_SECONDS } from './competition-contract.js';

const bad=()=>{throw frameError({code:'BAD_PAYLOAD'});};
const exact=(value,keys)=>value && typeof value==='object' && Object.keys(value).sort().join(',')===keys.split(',').sort().join(',');
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export function arenaOverrides(value) {
  if(!(exact(value,'challenge,depth,pieces,seed') || exact(value,'challenge,depth,pieces,seed,targetScore,difficulty')) || !['race-1000','fixed-placement'].includes(value.challenge) ||
    !integer(value.depth,1,10) || !integer(value.pieces,1,value.challenge==='fixed-placement'?25:500) || !/^[A-Za-z0-9_-]{1,60}$/.test(value.seed))bad();
  if(value.targetScore!==undefined && (!integer(value.targetScore,100,100000) || value.targetScore%100 || !['easy','medium','hard'].includes(value.difficulty)))bad();
  return {...value};
}
export function publicMatchSnapshot(snapshot) {
  return {targetScore:snapshot.targetScore??1000,difficulty:snapshot.difficulty??'easy',seed:snapshot.seed,depth:snapshot.depth,pieces:snapshot.pieces,mode:snapshot.mode,
    timeLimitMs:snapshot.timeLimitMs,decisionDeadlineMs:snapshot.decisionDeadlineMs,
    players:snapshot.players.map(({provider,model,timeoutMs})=>({provider,model,timeoutMs:timeoutMs||snapshot.decisionDeadlineMs}))};
}
export function validateFrameConfiguration(input) {
  const value=publicFramePayload(input,8000);
  if(!exact(value,'mode,strategy,liveKind,snapshot,matchId') || !['practice','live','replay'].includes(value.mode) ||
    !['competition','mirror','human'].includes(value.strategy) || !['battle','human','pilot'].includes(value.liveKind) || !/^[a-f0-9]{32}$/.test(value.matchId))bad();
  const s=value.snapshot;
  if(!(exact(s,'seed,depth,pieces,mode,timeLimitMs,decisionDeadlineMs,players')||exact(s,'seed,depth,pieces,mode,timeLimitMs,decisionDeadlineMs,players,targetScore,difficulty')))bad();
  if(s.targetScore!==undefined && (!integer(s.targetScore,100,100000)||s.targetScore%100||!['easy','medium','hard'].includes(s.difficulty)))bad();
  arenaOverrides({challenge:s.mode,depth:s.depth,pieces:s.pieces,seed:s.seed});
  if(!integer(s.timeLimitMs,1000,MAX_VISUAL_MATCH_SECONDS*1000) || !integer(s.decisionDeadlineMs,1000,120000) || !Array.isArray(s.players) || s.players.length<1 || s.players.length>2)bad();
  for(const p of s.players) if(!exact(p,'provider,model,timeoutMs') || !/^[a-z0-9-]{1,40}$/.test(p.provider) || (value.mode==='live'&&!['openai','moonshot','ollama-cloud','ollama','human'].includes(p.provider)) ||
    !/^[a-zA-Z0-9_.:/@+\-]{1,130}$/.test(p.model) || !integer(p.timeoutMs,1000,120000))bad();
  if(value.mode==='practice') {
    const expected=value.strategy==='human'?['human','local-practice']:['local-practice','local-practice'];
    if(s.players.length!==2||s.players.some((player,index)=>player.provider!==expected[index]))bad();
  }
  return value;
}
