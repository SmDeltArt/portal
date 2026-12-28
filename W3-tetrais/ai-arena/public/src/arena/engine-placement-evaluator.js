import { findBestPlacement, validateAgentAction } from '../ai/environment.js';

const MAX_PLACEMENT_CHOICES = 24;

function withPlacementSimulation(engine, challenge, visit) {
  const simulator=new engine.constructor(challenge);
  const snapshot=JSON.parse(engine.serialize());
  snapshot.state._replayActions=[];
  const cursor=engine.streamCursor;
  simulator.sharedBonusControl=engine.sharedBonusControl;
  const simulate=actions=>{
    simulator.deserialize(snapshot);
    simulator.streamCursor=cursor;
    simulator._isReplaying=true;
    const piece=simulator.currentPiece?.pieceId,score=simulator.score,lines=simulator.linesCleared;
    let landing;
    try{
      for(const action of actions){
        if(simulator.isGameOver||simulator.currentPiece?.pieceId!==piece)return null;
        const legal=validateAgentAction(action,simulator.getLegalActions());
        if(legal.type==='hardDrop'){
          simulator.updateProjectedPiece();
          landing=simulator.projectedPiece.map(({x,y,z})=>[Math.round(x),Math.round(y),Math.round(z)]);
        }
        if(!simulator.step(legal).result)return null;
      }
    }catch{return null;}
    if(!landing?.length||(!simulator.isGameOver&&simulator.currentPiece?.pieceId===piece))return null;
    return {landing,points:simulator.score-score,clears:simulator.linesCleared-lines,topOut:simulator.isGameOver,metrics:placementMetrics(simulator)};
  };
  try{return visit(simulate);}finally{simulator.destroy();}
}

export function legalPlacementChoices(engine, challenge) {
  return withPlacementSimulation(engine,challenge,simulate=>{
    const candidates=new Map();
    findBestPlacement(engine,challenge.maxSearchStates,'balanced',moves=>{
      const actions=[...moves,{type:'hardDrop'}];
      const result=simulate(actions);
      if(!result)return null;
      const {landing,points,clears,topOut,metrics}=result;
      const key=landing.map(block=>block.join(',')).sort().join('|');
      const score=points*1000+metrics.futureProgress*40-metrics.holes*125-metrics.height*50-metrics.roughness*5-(topOut?1e9:0);
      if(!candidates.has(key))candidates.set(key,{actions,landing,points,clears,topOut,score});
      return null;
    });
    return [...candidates.values()].sort((a,b)=>b.score-a.score).slice(0,MAX_PLACEMENT_CHOICES)
      .map(({actions,score,...placement},index)=>({actions,placement:{id:index+1,...placement}}));
  });
}

export function placementMetrics(engine) {
  const floor=-engine.height/2,columns=new Map(),rows=new Map(),lanes=new Map();let maximum=floor-1;
  for(const key of Object.keys(engine.grid)) {
    const [x,y,z]=key.split(',').map(Number),id=x+','+z,c=columns.get(id)||{count:0,top:floor-1};c.count++;c.top=Math.max(c.top,y);columns.set(id,c);maximum=Math.max(maximum,y);
    rows.set(y+','+z,(rows.get(y+','+z)||0)+1);lanes.set(y+','+x,(lanes.get(y+','+x)||0)+1);
  }
  const holes=[...columns.values()].reduce((sum,c)=>sum+Math.max(0,c.top-floor+1-c.count),0);
  let roughness=0;
  for(let x=-engine.width/2;x<engine.width/2;x++)for(let z=engine.getDepthMin();z<engine.getDepthMax();z++) {
    const top=columns.get(x+','+z)?.top??floor-1;
    if(x+1<engine.width/2)roughness+=Math.abs(top-(columns.get((x+1)+','+z)?.top??floor-1));
    if(z+1<engine.getDepthMax())roughness+=Math.abs(top-(columns.get(x+','+(z+1))?.top??floor-1));
  }
  const futureProgress=[...rows.values()].reduce((sum,n)=>sum+n**3/engine.width**2,0)+(engine.depth>6?[...lanes.values()].reduce((sum,n)=>sum+n**3/engine.depth**2,0):0);
  return {holes,roughness,height:maximum-floor+1,futureProgress};
}

// Evaluate candidate plans through a detached copy of the actual Arena engine.
// Its line/layer/bonus resolution and fixed action clock are the sole scoring authority.
export function findEnginePlacement(engine,challenge,maxStates=384,strategy='balanced',signal) {
  if(!engine.currentPiece||engine.isGameOver)return null;
  if(!engine.challenge)throw Error('Engine evaluation requires an Arena engine');
  const initial=JSON.parse(engine.serialize());initial.state._replayActions=[];
  const cursor=engine.streamCursor,simulator=new engine.constructor(challenge),safety=strategy==='stack-safe';let events=[];
  simulator.sharedBonusControl=engine.sharedBonusControl;
  simulator.on('lineClear',detail=>events.push(structuredClone(detail)));
  try {
    return findBestPlacement(engine,maxStates,strategy,actions=>{
      if(signal?.aborted)return null;
      simulator.deserialize(initial);simulator.streamCursor=cursor;simulator._isReplaying=true;events=[];
      const piece=simulator.currentPiece?.pieceId,scoreBefore=simulator.score;
      try {
        for(const action of [...actions,{type:'hardDrop'}]) {
          if(simulator.isGameOver||simulator.currentPiece?.pieceId!==piece)return null;
          if(!simulator.step(action).result)return null;
        }
      }catch{return null;}
      const points=simulator.score-scoreBefore,metrics=placementMetrics(simulator);
      const cleared=events.reduce((sum,event)=>sum+event.totalCleared,0),bonusCompleted=events.some(event=>event.bonusRewardApplied);
      return {score:points*1000+cleared*25+metrics.futureProgress*(safety?20:60)-metrics.holes*(safety?250:80)-metrics.height*(safety?90:20)-metrics.roughness*(safety?10:3)-actions.length*.05-(simulator.isGameOver?1e9:0),
        points,clearUnits:cleared,bonusCompleted,clearEvents:structuredClone(events),metrics,evaluation:'engine/v1'};
    });
  }finally{simulator.destroy();}
}
