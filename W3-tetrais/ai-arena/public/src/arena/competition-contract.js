// Shared participant and clock vocabulary; engines and scoring remain their existing owners.
export const COMPETITION_CLOCK = Object.freeze({id:'action-gravity/v1',fixedStepMs:50,maxActionsPerPlacement:20,barrier:'equal-placement',waitingAdvancesSimulation:false});
export const MAX_VISUAL_MATCH_SECONDS=1800;
export const DEFAULT_VISUAL_MATCH_SECONDS=1200;
export const COMPETITOR_KINDS = Object.freeze({human:{ready:true},'local-ai':{ready:true},'external-ai':{ready:true},'remote-human':{ready:false,reason:'Requires an authenticated action transport; existing normal rooms remain separate.'}});
export function competitorKind(provider) {
  if(provider==='human')return 'human';
  if(['local-practice','ollama'].includes(provider))return 'local-ai';
  if(['openai','moonshot','ollama-cloud'].includes(provider))return 'external-ai';
  throw Error('Unsupported competition participant');
}
export function commonTurnDeadline(players,limit=60000) {
  const values=[limit,...players.map(player=>player.timeoutMs??limit)];
  if(values.some(value=>!Number.isInteger(value)||value<1||value>120000))throw Error('Invalid turn deadline');
  return Math.min(...values);
}
export function validateHumanCommand(value) {
  if(!value||Object.keys(value).sort().join(',')!=='action,matchId,round'||!/^[a-f0-9]{32}$/.test(value.matchId)||!Number.isInteger(value.round)||value.round<1||value.round>500)throw Error('BAD_PAYLOAD');
  const a=value.action,keys=a&&Object.keys(a).sort().join(',');
  const move=a?.type==='move'&&keys==='dx,dy,dz,type'&&[a.dx,a.dy,a.dz].every(Number.isInteger)&&Math.abs(a.dx)+Math.abs(a.dy)+Math.abs(a.dz)===1;
  const rotate=a?.type==='rotate'&&keys==='axis,type'&&['x','-x','y','-y','z','-z'].includes(a.axis);
  const drop=a?.type==='hardDrop'&&keys==='type';
  if(!move&&!rotate&&!drop)throw Error('BAD_PAYLOAD');
  return {...value,action:{...a}};
}
