const SVG='http://www.w3.org/2000/svg';
const colors=['#64dce8','#d0a1ef'];
export function scoreGraphPoints(samples,side,metric,width=320,height=140) {
 const max=Math.max(1,...samples.flatMap(sample=>sample.players.map(p=>Number(p[metric])||0)));
 return samples.map((sample,index)=>[20+(samples.length<2?0:index/(samples.length-1)*width),160-(Number(sample.players[side]?.[metric])||0)/max*height]);
}
export function initializeScoreLogPanel(getContext) {
 const panel=document.getElementById('scoreGraphPanel');
 const $=id=>panel.querySelector('#'+id),chart=$('scoreLogChart'),metric=$('scoreLogMetric'),scrub=$('scoreLogScrub');let samples=[],key=null,arena=null,last=0,animated=true,replaySignature='',replayNames='',pendingRound=null;
 const scrubLabel=scrub.parentElement.firstChild,inspectLabel=scrubLabel.textContent;
 const svg=(tag,attrs,text)=>{const node=document.createElementNS(SVG,tag);for(const [name,value]of Object.entries(attrs))node.setAttribute(name,String(value));if(text!==undefined)node.textContent=text;return node;};
 function draw(){
  chart.replaceChildren();$('scoreLogTotals').replaceChildren();const field=metric.value,latest=samples.at(-1);if(!latest){chart.setAttribute('aria-label','Waiting for session observations');$('scoreLogOrigin').textContent=(getContext().arenaActive?'Arena':'3D')+' · Awaiting session observations';chart.append(svg('text',{x:20,y:90,fill:'#9dbbd2'},'Waiting for a session'));return;}
  const index=Math.min(samples.length-1,Number(scrub.value)),selected=samples[index]||latest;
  const replay=getContext().replay;
  const totals=replay?selected:latest;
  chart.append(svg('path',{d:'M20 20V160H340',fill:'none',stroke:'#326078'}));
  totals.players.forEach((player,side)=>{const points=scoreGraphPoints(samples,side,field);chart.append(svg('polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none',stroke:colors[side], 'stroke-width':2.5}));const point=points[index];if(point)chart.append(svg('circle',{cx:point[0],cy:point[1],r:4,fill:colors[side]}));});
  chart.setAttribute('aria-label','Observed '+field+' history: '+totals.players.map(p=>p.name+' '+p[field]).join(', '));
  totals.players.forEach((player,side)=>{const tile=document.createElement('div'),label=document.createElement('span'),value=document.createElement('strong');tile.style.setProperty('--score-color',colors[side]);label.textContent=player.name;value.textContent=String(player[field]);tile.append(label,value);$('scoreLogTotals').append(tile);});
  const readout=selected.players.map(p=>p.name+': '+p[field]).join(' · ');
  $('scoreLogReadout').textContent=replay?'Round '+index+' · '+readout:readout;
  $('scoreLogOrigin').textContent=replay?'Arena · '+(samples.length-1)+' recorded rounds · local':(getContext().arenaActive?'Arena':'3D')+' · '+samples.length+' session observations · local';
  chart.classList.toggle('is-animated',animated);
 }
 function sample(){const context=getContext();let players,identity;
  if(context.replay?.frames.length){
   const {frames,round,players}=context.replay;
   const names=players.map(p=>p.name),nameSignature=JSON.stringify(names);
   const signature=JSON.stringify([round,names]);
   if(key===frames&&replaySignature===signature)return;
   if(key!==frames)pendingRound=null;
   if(key!==frames||replayNames!==nameSignature){
    samples=frames.map(frame=>({players:frame.map(({score,lines,pieces},side)=>({name:names[side]||['A','B'][side],score,lines,pieces}))}));
    replayNames=nameSignature;
   }
   key=frames;
   replaySignature=signature;
   scrub.setAttribute('aria-label','Score chart round');
   scrubLabel.textContent='Round';
   scrub.max=String(samples.length-1);
   scrub.value=String(pendingRound??round);
   draw();return;
  }
  pendingRound=null;
  scrub.removeAttribute('aria-label');
  scrubLabel.textContent=inspectLabel;
  if(context.arenaActive){const session=context.arena||arena;if(!session?.players?.length){if(key!=='arena-wait'){key='arena-wait';samples=[];scrub.max='0';scrub.value='0';$('scoreLogReadout').textContent='Waiting for competitors';draw();}return;}players=session.players.map(p=>({name:p.name||p.model||p.provider,score:Number(p.score)||0,lines:Number(p.lines)||0,pieces:Number(p.pieces)||0}));identity='arena:'+session.matchId+':'+session.mode;}
  else {if(!context.game?.engine)return;const games=[context.game,context.opponent].filter(Boolean);players=games.map((game,side)=>({name:side?'AI':localStorage.getItem('playerName')||'Player',score:game.engine.score||0,lines:game.engine.linesCleared||0,pieces:Math.max(0,(game.engine.pieceIdCounter||0)-(game.engine.currentPiece?1:0))}));identity=context.game.engine;}
  if(identity!==key){key=identity;samples=[];last=0;}
  const time=performance.now();if(time-last<450||samples.length&&JSON.stringify(players)===JSON.stringify(samples.at(-1).players))return;last=time;
  const atEnd=Number(scrub.value)>=Math.max(0,samples.length-1);samples.push({time,players});if(samples.length>180)samples.shift();scrub.max=String(samples.length-1);if(atEnd)scrub.value=scrub.max;draw();
 }
 const state=event=>{arena=event.detail;sample();};window.addEventListener('tetrais-arena-state',state);window.addEventListener('tetrais-arena-replay',sample);const timer=setInterval(sample,500);
 metric.addEventListener('change',draw);
 scrub.addEventListener('input',()=>{if(getContext().replay?.seek)pendingRound=Number(scrub.value);draw();});
 scrub.addEventListener('change',()=>{
  const replay=getContext().replay;
  if(!replay?.seek)return;
  const round=pendingRound??Number(scrub.value);
  pendingRound=null;
  replay.seek(round);
 });
 scrub.addEventListener('pointercancel',()=>{
  const replay=getContext().replay;
  pendingRound=null;
  if(replay){scrub.value=String(replay.round);draw();}
 });
 $('scoreLogMotion').addEventListener('click',()=>{animated=!animated;$('scoreLogMotion').setAttribute('aria-pressed',String(animated));draw();});
 chart.addEventListener('pointermove',event=>{if(!samples.length||getContext().replay)return;const rect=chart.getBoundingClientRect();scrub.value=String(Math.round(Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width))*(samples.length-1)));draw();});
 window.addEventListener('pagehide',()=>{clearInterval(timer);window.removeEventListener('tetrais-arena-state',state);window.removeEventListener('tetrais-arena-replay',sample);},{once:true});sample();
}
