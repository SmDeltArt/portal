import {timingStart} from './timing-model.js';
import {isExporting} from './export-activity.js';
export const speedRatio = timing => { const n=Number(timing?.speed??1);return Number.isFinite(n)?Math.max(.2,Math.min(5,n)):1; };
export function layerSpeedRatio(layer) {
  const element=layer?.el||layer;
  const scope=element?.closest?.('[data-mf-speed]');
  const own=speedRatio(layer?.timing||{speed:scope?.getAttribute('data-mf-speed')});
  const caption=element?.closest?.('[data-mf-caption-time-mode="relative"]');
  const media=caption?.ownerSVGElement?.getElementById(caption.getAttribute('data-mf-caption-source'));
  return own*(media&&media!==scope?speedRatio({speed:media.getAttribute('data-mf-speed')}):1);
}
// Source metadata is never inferred from the project endpoint.
export function sourceDurationFor(layer, video) {
  const values=[layer?.timing?.sourceDuration,layer?.mediaSize?.duration,video?.duration,layer?.timing?.compositionLoopDuration,layer?.svgDuration];
  return values.map(Number).find(n=>Number.isFinite(n)&&n>0) ?? null;
}
export function sourceBounds(timing={},duration=timing.sourceDuration) {
  const original=Number(duration),known=Number.isFinite(original)&&original>0?original:Infinity;
  const start=Math.max(0,Number(timing.trimStart??timing.sourceStart)||0);
  const trim=Number(timing.trimEnd);
  const end=Math.max(start,Math.min(known,Number.isFinite(trim)&&trim>0?trim:known));
  return {start,end,span:end-start};
}
export function adjustedDuration(timing,duration) {
  const {span}=sourceBounds(timing,duration);
  return Number.isFinite(span)?span/speedRatio(timing):null;
}
export function sourceTimeFor(timing,time,rate=speedRatio(timing)) {
  return Math.max(0,Number(timing?.trimStart??timing?.sourceStart)||0)+(time-timingStart(timing))*rate;
}
export function projectTimeFor(timing,sourceTime,rate=speedRatio(timing)) {
  return timingStart(timing)+(sourceTime-Math.max(0,Number(timing?.trimStart??timing?.sourceStart)||0))/rate;
}
export function mediaTimeFor(timing,time,duration) {
  const {start,end,span}=sourceBounds(timing,duration);
  let offset=Math.max(0,sourceTimeFor(timing,time)-start);
  if(timing?.loop&&Number.isFinite(span)&&span>0)offset%=span;
  return Math.max(start,Math.min(end,start+offset));
}
export function compositionTimeFor(timing,time,rate=speedRatio(timing)) {
  const base=Math.max(0,Number(timing?.trimStart??timing?.sourceStart)||0);
  const source=Math.max(base,sourceTimeFor(timing,time,rate));
  const loop=Number(timing?.compositionLoopDuration);
  return timing?.loop&&loop>0?base+((source-base)%loop+loop)%loop:source;
}
export function sourceClockTiming(node) {
  const host=node?.closest?.('[data-mf-layer-timing]')||node?.closest?.('[data-mf-speed]');
  try{const timing=JSON.parse(host?.getAttribute('data-mf-layer-timing'));if(timing)return timing;}catch{}
  return {placementVersion:2,startTime:Number(host?.getAttribute('data-mf-speed-start'))||0,speed:Number(host?.getAttribute('data-mf-speed'))||1,sourceStart:Number(host?.getAttribute('data-mf-speed-source'))||0};
}
export function restoreSourceClocks(root) {
  root.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set').forEach(animation=>{
    if(['data-mf-transition','data-mf-text-timing','data-mf-paint-effect','data-mf-paint-muted','data-mf-transition-muted'].some(attr=>animation.hasAttribute(attr)))return;
    for(const attr of ['dur','repeatDur','min','max','end'])if(animation.hasAttribute('data-mf-speed-'+attr))animation.setAttribute(attr,animation.getAttribute('data-mf-speed-'+attr));
    if(animation.hasAttribute('data-mf-original-begin'))animation.setAttribute('begin',animation.getAttribute('data-mf-original-begin'));
    rememberAnimationTiming(animation);
  });
  for(const node of [root,...root.querySelectorAll('[data-mf-css-source-animation]')]){
    try{const fields=JSON.parse(node.getAttribute('data-mf-css-source-animation'));if(fields)for(const [name,entry] of Object.entries(fields)){if(entry.value)node.style.setProperty(name,entry.value,entry.priority);else node.style.removeProperty(name);}node.removeAttribute('data-mf-css-source-animation');}catch{}
  }
}
export function rememberAnimationTiming(animation) {
  for(const attr of ['dur','repeatDur','min','max','end']) {
    const key='data-mf-speed-'+attr;
    if(!animation.hasAttribute(key)&&animation.hasAttribute(attr))animation.setAttribute(key,animation.getAttribute(attr));
  }
  if(!animation.hasAttribute('data-mf-original-begin'))animation.setAttribute('data-mf-original-begin',animation.getAttribute('begin')||'0s');
  if(!animation.hasAttribute('data-mf-speed-repeat'))animation.setAttribute('data-mf-speed-repeat',animation.getAttribute('repeatCount')||'');
  if(!animation.hasAttribute('data-mf-source-repeat'))animation.setAttribute('data-mf-source-repeat',animation.getAttribute('repeatCount')||'');
}
const seconds=value=>{const v=String(value).trim();if(/^[-+]?\d*\.?\d+(ms|s|min|h)?$/.test(v)){const n=parseFloat(v);return n*(v.endsWith('ms')?.001:v.endsWith('min')?60:v.endsWith('h')?3600:1);}if(/^\d+:\d+(?::\d+(?:\.\d+)?)?$/.test(v))return v.split(':').reduce((s,n)=>s*60+Number(n),0);return null;};
export function retimeAnimation(animation,timing) {
  rememberAnimationTiming(animation);
  const rate=speedRatio(timing);
  for(const attr of ['dur','repeatDur','min','max','end']) {
    const key='data-mf-speed-'+attr;
    if(!animation.hasAttribute(key)&&animation.hasAttribute(attr))animation.setAttribute(key,animation.getAttribute(attr));
    if(!animation.hasAttribute(key))continue;
    const value=animation.getAttribute(key),n=seconds(value);
    if(n!==null)animation.setAttribute(attr,(attr==='end'?projectTimeFor(timing,n):n/rate)+'s');
  }
  if(!animation.hasAttribute('data-mf-original-begin'))animation.setAttribute('data-mf-original-begin',animation.getAttribute('begin')||'0s');
  const begin=animation.getAttribute('data-mf-original-begin');
  animation.setAttribute('begin',begin.split(';').map(value=>{
    const n=seconds(value);if(n!==null)return projectTimeFor(timing,n)+'s';
    // Preserve syncbase/event expressions, scaling only their clock offsets.
    return value.replace(/([+-])\s*(\d*\.?\d+)(ms|s)\s*$/,(_,sign,v,unit)=>sign+(Number(v)*(unit==='ms'?.001:1)/rate)+'s');
  }).join(';'));
  if(!animation.hasAttribute('data-mf-speed-repeat'))animation.setAttribute('data-mf-speed-repeat',animation.getAttribute('repeatCount')||'');
  // Composition repetition belongs to the source clock, never to individual
  // animations. In particular c1.end must remain a finite syncbase event.
  // data-mf-speed-repeat is legacy provenance only, not an active override.
}
export function speedControl(layer,onChange,onCommit=()=>{}) {
  const row=document.createElement('label');row.className='tx-row timing-speed';
  const label=document.createElement('span');label.className='ilbl';label.textContent='Speed';
  const slider=document.createElement('input');slider.type='range';slider.min='.2';slider.max='5';slider.step='any';slider.value=speedRatio(layer.timing);slider.setAttribute('aria-label','Animation speed ratio');
  const number=document.createElement('input');number.type='number';number.className='tx-num';number.min='.2';number.max='5';number.step='.01';number.value=slider.value;number.setAttribute('aria-label','Animation speed multiplier');
  const unit=document.createElement('span');unit.textContent='×';
  row.title='Source speed: 1× = original, 0.5× = half speed, 2× = double speed. Preview and exports use this ratio once; project In/Out points are independent.';
  const change=value=>{if(isExporting()){slider.value=number.value=speedRatio(layer.timing);return;}if(!Number.isFinite(value))return;const n=speedRatio({speed:value});slider.value=n;number.value=n;onChange(n);};
  slider.oninput=()=>change(slider.valueAsNumber);slider.onchange=()=>{if(!isExporting())onCommit();};number.onchange=()=>{if(number.value.trim()){change(number.valueAsNumber);if(!isExporting())onCommit();}else number.value=speedRatio(layer.timing);};
  slider.disabled=number.disabled=!!layer.locked;
  row.append(label,slider,number,unit);return row;
}
