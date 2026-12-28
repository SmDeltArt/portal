import {readPaintEffect} from './paint-effects.js';
import {readPaintState} from './svg-paint.js';
import {paintableNodes,effectOwner} from './paint-scopes.js';
export function attachPaintTimeline(root,{getTarget,getRange,getBoundary}) {
  const clip=root.querySelector('.timing-clip');if(!clip)return;
  const band=document.createElement('span');band.className='timing-paint-band';band.setAttribute('aria-hidden','true');
  const badge=document.createElement('button');badge.type='button';badge.className='timing-effect-badge';badge.textContent='✧';
  badge.title='Color effect · Smart Color Picker';badge.setAttribute('aria-label','Timeline color effect');
  clip.append(band);root.querySelector('.timing-track').append(badge);
  badge.onpointerdown=e=>e.stopPropagation();
  let currentTarget=null,currentAttr='fill';
  badge.onclick=e=>{e.preventDefault();e.stopPropagation();window.dispatchEvent(new CustomEvent('paint:open',{detail:{target:currentTarget||getTarget(),attr:currentAttr}}));};
  root.refreshPaintEffects=()=>{
    const target=getTarget();if(!target)return;
    let svg=target.ownerSVGElement||target.closest('svg');
    while(svg?.ownerSVGElement)svg=svg.ownerSVGElement;
    const effects=[];
    const representative=paintableNodes(target)[0]||target;
    const paint=readPaintState(svg,representative,'fill');
    badge.style.background=paint.gradientActive?'linear-gradient(90deg,'+paint.gradientData.stops.map(stop=>stop.hex+' '+stop.pos+'%').join(',')+')':paint.hex;
    badge.style.setProperty('--paint-alpha',String(paint.gradientActive?paint.paintOpacity:paint.alpha));
    for(const node of [target,...paintableNodes(target)])for(const attr of ['fill','stroke']) {
      const owner=effectOwner(node,attr,getBoundary?.());
      const value=getComputedStyle(node).getPropertyValue(attr)||node.getAttribute(attr)||'';
      const id=value.match(/url\([^#]*#([^) '";]+)/)?.[1];
      const state=readPaintEffect(svg,node,attr,id&&svg?.getElementById(id));
      if(state.type==='none')continue;
      const entry=effects.find(item=>item.owner===(owner||node)&&item.attr===attr);
      if(!entry)effects.push({owner:owner||node,attr,state});
      else {
        if(Number.isFinite(state.startTime))entry.state.startTime=Number.isFinite(entry.state.startTime)?Math.min(entry.state.startTime,state.startTime):state.startTime;
        if(Number.isFinite(state.endTime))entry.state.endTime=Number.isFinite(entry.state.endTime)?Math.max(entry.state.endTime,state.endTime):state.endTime;
      }
    }
    const effect=effects[0];currentTarget=effect?.owner||target;currentAttr=effect?.attr||'fill';
    band.hidden=!effect;badge.classList.toggle('has-effect',!!effect);
    const label=effects.map(item=>(item.owner.id||item.owner.localName)+' · '+item.attr+' · '+(item.state.detected||item.state.type)+' · '+Number(item.state.duration||0).toFixed(2)+'s · '+(item.state.repeat==='indefinite'?'Loop':item.state.repeat+'×')).join(' / ');
    badge.title=label||'Color · Smart Color Picker';badge.setAttribute('aria-label',label||'Timeline color');
    if(effect){
      const span=Math.max(.001,getRange().endTime-getRange().startTime);
      const range=getRange();
      const start=Math.max(range.startTime,Number.isFinite(effect.state.startTime)?effect.state.startTime:range.startTime);
      const maxEnd=Math.min(range.endTime,Number.isFinite(effect.state.endTime)?effect.state.endTime:range.endTime);
      const length=effect.state.repeat==='indefinite'?maxEnd-start:Math.min(maxEnd-start,(Number(effect.state.duration)||1)*Math.max(1,Number(effect.state.repeat)||1));
      band.style.left=Math.max(0,(start-range.startTime)/span*100)+'%';band.style.width=Math.max(0,length)/span*100+'%';band.title=label;
      const color=effect.state.color;band.style.setProperty('--effect-color',/^#[0-9a-f]{6}$/i.test(color||'')?color:'#c999ff');
    }
  };
  queueMicrotask(root.refreshPaintEffects);
}
let queued=false;
window.addEventListener('artwork:changed',()=>{
  if(queued)return;queued=true;queueMicrotask(()=>{queued=false;document.querySelectorAll('.layer-timing-ui').forEach(root=>{root.refreshTransitions?.();root.refreshPaintEffects?.();});});
});
