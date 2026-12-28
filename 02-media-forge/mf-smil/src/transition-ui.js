import {readTransitions,writeTransition,transitionTypes} from './transitions.js';
import {attachPaintTimeline} from './paint-timeline.js';
export function attachTransitionControls(root,{getTarget,getRange,onChange,getBoundary}) {
  const options=()=>({boundary:getBoundary?.()||getTarget()});
  const clip=root.querySelector('.timing-clip');
  if (!clip || !getTarget()) return;
  const details=document.createElement('details'); details.className='transition-controls';
  const summary=document.createElement('summary'); summary.textContent='Transitions'; details.append(summary);
  const row=document.createElement('div'); row.className='transition-row';
  const sideSelect=document.createElement('select'); sideSelect.setAttribute('aria-label','Transition side');
  sideSelect.add(new Option('In','in'));sideSelect.add(new Option('Out','out'));
  const type=document.createElement('select');type.setAttribute('aria-label','Transition effect');
  transitionTypes.forEach(([v,label])=>type.add(new Option(label,v)));
  const slider=document.createElement('input');slider.type='range';slider.min=0;slider.step='.01';slider.setAttribute('aria-label','Transition duration');
  const value=document.createElement('output');
  row.append(sideSelect,type,slider,value);details.append(row);root.append(details);
  function refresh() {
    const target=getTarget(); if(!target) return;
    const range=getRange(), span=Math.max(.001,range.endTime-range.startTime);
    const state=readTransitions(target,range,options()),side=sideSelect.value, config=state[side];
    if(document.activeElement!==type) type.value=config.type;
    slider.max=config.type==='existing'?span:span/2;slider.value=config.duration;value.textContent=config.duration.toFixed(2)+'s';
    type.querySelector('option[value=existing]').textContent=config.detected?'Existing · '+config.detected:'Existing SVG';
    slider.disabled=config.type==='existing';
    for (const edge of ['in','out']) {
      const handle=clip.querySelector('[data-transition-side="'+edge+'"]');
      const entry=state[edge];
      const start=entry.type==='existing'&&Number.isFinite(entry.startTime)?entry.startTime:getRange().startTime+(edge==='out'?span-entry.duration:0);
      const end=entry.type==='existing'&&Number.isFinite(entry.endTime)?entry.endTime:start+entry.duration;
      const x=Math.max(0,Math.min(100,100*((edge==='in'?end:start)-range.startTime)/span));
      handle.style.left=x+'%';handle.style.right='auto';
      const zone=clip.querySelector('[data-transition-zone="'+edge+'"]');
      zone.hidden=entry.type==='none';zone.style.left=Math.max(0,100*(start-range.startTime)/span)+'%';zone.style.width=Math.min(100,100*(end-start)/span)+'%';
      zone.title=(entry.owner?entry.owner+' · ':'')+(entry.detected||entry.type)+' · '+start.toFixed(2)+'–'+end.toFixed(2)+'s'+(entry.repeating?' · repeating':'');
      handle.setAttribute('aria-valuetext',zone.title);
      handle.classList.toggle('has-transition',state[edge].type!=='none');
      handle.title=(edge==='in'?'In':'Out')+' · '+zone.title;
      handle.setAttribute('aria-valuenow',state[edge].duration);
      handle.setAttribute('aria-valuemax',entry.type==='existing'?span:span/2);
    }
  }
  function changed(patch) {
    writeTransition(getTarget(),getRange(),sideSelect.value,patch,options());
    onChange();
    document.querySelectorAll('.layer-timing-ui').forEach(node=>node.refreshTransitions?.());
  }
  sideSelect.onchange=refresh;
  type.onchange=()=>{ const config=readTransitions(getTarget(),getRange(),options())[sideSelect.value]; changed({type:type.value,duration:config.duration || Math.min(.4,(getRange().endTime-getRange().startTime)/4)}); };
  slider.oninput=()=>changed({duration:Number(slider.value)});
  function reveal(side) {sideSelect.value=side;details.open=true;refresh();}
  for(const side of ['in','out']) {
    const zone=document.createElement('span');zone.className='transition-zone';zone.dataset.transitionZone=side;clip.append(zone);
    const h=document.createElement('span');h.className='transition-handle transition-'+side;h.dataset.transitionSide=side;h.tabIndex=0;
    h.setAttribute('role','slider');h.setAttribute('aria-label', 'Transition '+side+' duration');h.setAttribute('aria-valuemin',0);h.textContent='◆';clip.append(h);
    h.onpointerdown=e=>{
      if(e.button!==0) return;
      e.preventDefault();e.stopPropagation();reveal(side);
      const rect=clip.getBoundingClientRect(),range=getRange(),span=range.endTime-range.startTime;
      h.setPointerCapture(e.pointerId);
      const move=ev=>{
        const fraction=side==='in'?(ev.clientX-rect.left)/Math.max(1,rect.width):(rect.right-ev.clientX)/Math.max(1,rect.width);
        const config=readTransitions(getTarget(),getRange(),options())[side];
        changed({type:['none','existing'].includes(config.type)?'fade':config.type,duration:Math.round(Math.max(0,Math.min(span/2,fraction*span))*100)/100});
      };
      h.onpointermove=move;h.onpointerup=h.onpointercancel=()=>{h.onpointermove=null;h.onpointerup=h.onpointercancel=null;};
    };
    h.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Enter',' '].includes(e.key))return;
      e.preventDefault();e.stopPropagation();reveal(side);
      if(e.key==='Enter'||e.key===' ')return;
      const config=readTransitions(getTarget(),getRange(),options())[side];
      const delta=(e.key==='ArrowRight'?1:-1)*(side==='in'?1:-1)*(e.shiftKey?.1:.01);
      changed({type:['none','existing'].includes(config.type)?'fade':config.type,duration:Math.max(0,config.duration+delta)});
    };
  }
  root.addEventListener('pointerdown',e=>{const edge=e.target.closest('[data-edge]');if(edge)reveal(edge.dataset.edge==='startTime'?'in':'out');},true);
  root.refreshTransitions=refresh;
  attachPaintTimeline(root,{getTarget,getRange,getBoundary:()=>getBoundary?.()||getTarget()});
  queueMicrotask(refresh);
}
