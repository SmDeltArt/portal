import { snapshotMatch,immutableConfiguration } from '../../arena/settings/match-configuration.js';
export function practiceMatch(input={},strategy='competition') {
  if(!['competition','mirror','human'].includes(strategy))throw Error('Unknown practice matchup');
  const base=snapshotMatch(input);
  const players=strategy==='human'?[{provider:'human',model:'human-controls'},{provider:'local-practice',model:'local-balanced-engine'}]:
    ['A','B'].map((side,index)=>({provider:'local-practice',model:strategy==='mirror'?'local-heuristic-'+side.toLowerCase():index?'local-stack-safe-engine':'local-balanced-engine'}));
  return immutableConfiguration({...base,players:players.map(player=>({...player,timeoutMs:base.decisionDeadlineMs}))});
}
