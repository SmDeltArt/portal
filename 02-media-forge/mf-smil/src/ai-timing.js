import {svgTextElements,readSvgText} from './svg-text-content.js';
import {textTimelineRanges} from './text-timeline.js';
import {readTransitions,TRANSITION_ATTR} from './transitions.js';
import {normalizeTiming} from './timing-model.js';
export function buildAITimingPrompt(layers,duration,selectedId) {
  const context=layers.filter(layer=>!selectedId||layer.id===selectedId).slice(0,20).map(layer=>{
    const timing=normalizeTiming(layer,duration);
    return {id:layer.id,name:layer.name,timing,transitions:readTransitions(layer.el,timing),texts:textTimelineRanges(layer,duration).map(({element,range},index)=>({id:element.id,index,text:readSvgText(element),x:element.getAttribute('x'),y:element.getAttribute('y'),projectRange:range,layerRange:[range.startTime-timing.startTime,range.endTime-timing.startTime],transitions:readTransitions(element,range),fillEffect:element.getAttribute('data-mf-fill-effect')}))};
  });
  return [
    '\nAPP TIMING CONTRACT (seconds): project duration '+duration+'. All SMIL begin values use the PROJECT clock, not an extra layer delay. Delay equals layer in-point and must never be added twice.',
    "Every layer has startTime/endTime. Every nested <text> may carry data-mf-text-range='[localIn,localOut]' relative to its parent LAYER in-point, bounded by layer duration. Use separate <text> nodes for separate caption cues; do not bake caption copy into paths.",
    "Editable transitions use data-mf-transitions='{\"in\":{\"type\":\"fade\",\"duration\":0.3},\"out\":{\"type\":\"fade\",\"duration\":0.3}}' on a text/group. Types: none, fade, left, right, up, down, zoom. Each side duration <= half its own range. Use these metadata attributes instead of duplicating their SMIL; the app renders them.",
    "Color effects use data-mf-fill-effect='{\"type\":\"flash\",\"color\":\"#ffffff\",\"alpha\":1,\"duration\":1,\"repeat\":\"2\",\"angle\":90,\"amount\":50}'. Solid types flash/swap; gradient types rotate/drift; repeat 1,2,3,indefinite. Paint/gradient definitions and opacity must remain editable.",
    'When returning layer inner content, keep all existing nested texts, IDs, authored positioning, text ranges, transition metadata and color-effect attributes unless the requested change explicitly targets them. Do not copy app-generated nodes marked data-mf-transition, data-mf-text-timing or data-mf-paint-effect: they are regenerated. Do not replace unrelated sublayers.',
    'For layer-plan JSON include transitions:{in:{type,duration},out:{type,duration}} and texts:[{id,text,startTime,endTime,transitions}], with text times LOCAL to the layer. Generate text IDs to match this plan. All motion must fit each subrange and respect caption order.',
    'Current editable timing context: '+JSON.stringify(context),
  ].join('\n');
}
export function applyAITimingPlan(layer,plan,duration) {
  layer.timing={...layer.timing,startTime:Number(plan.startTime)||0,endTime:Number.isFinite(Number(plan.endTime))?Number(plan.endTime):duration,loop:!!plan.loop,placementVersion:2};
  normalizeTiming(layer,duration);layer.timing.sourceStart=layer.timing.startTime;
  if(plan.transitions)layer.el.setAttribute(TRANSITION_ATTR,JSON.stringify(plan.transitions));
  const texts=svgTextElements(layer.el);
  plan.texts?.forEach((cue,index)=>{
    const el=texts.find(t=>t.id===cue.id)||texts[index];if(!el)return;
    const span=layer.timing.endTime-layer.timing.startTime;
    el.setAttribute('data-mf-text-range',JSON.stringify([Math.max(0,Math.min(span,Number(cue.startTime)||0)),Math.max(0,Math.min(span,Number(cue.endTime)||span))]));
    if(cue.transitions)el.setAttribute(TRANSITION_ATTR,JSON.stringify(cue.transitions));
  });
}
export function mergeAITextArtwork(layer,raw,{requireAnimation=false}={}) {
  const scratch=document.createElementNS(layer.el.namespaceURI,'g');
  try{scratch.innerHTML=raw;}catch{return false;}
  scratch.querySelectorAll('script,foreignObject').forEach(n=>n.remove());
  const animations='animate,animateTransform,animateMotion,animateColor,set';
  const editorNode=n=>n.hasAttribute('data-mf-transition')||n.hasAttribute('data-mf-text-timing')||n.hasAttribute('data-mf-paint-effect');
  const generated=Array.from(scratch.querySelectorAll(animations)).filter(n=>!editorNode(n));
  if(requireAnimation&&!generated.length&&!scratch.querySelector('[data-mf-transitions],[data-mf-fill-effect]'))return false;
  const current=svgTextElements(layer.el),texts=svgTextElements(scratch);
  if(!texts.length&&!generated.length)return false;
  // Keep every existing caption and nested group; only merge its visual attributes/animations.
  current.forEach((target,index)=>{
    const source=texts.find(n=>n.id&&n.id===target.id)||texts[index];if(!source)return;
    Array.from(source.attributes).forEach(a=>{if(a.name!=='id'&&!/^on/i.test(a.name)&&!a.name.startsWith('data-mf-'))target.setAttribute(a.name,a.value);});
    Array.from(source.attributes).filter(a=>a.name.startsWith('data-mf-')&&!target.hasAttribute(a.name)).forEach(a=>target.setAttribute(a.name,a.value));
    const old=Array.from(target.children).filter(n=>n.matches(animations)&&!editorNode(n));
    const next=Array.from(source.children).filter(n=>n.matches(animations)&&!editorNode(n));
    if(next.length){old.forEach(n=>n.remove());next.forEach(n=>target.append(n.cloneNode(true)));}
  });
  // Group animations are matched by ID; unrelated group structures stay untouched.
  Array.from(scratch.querySelectorAll('g[id]')).forEach(source=>{
    const target=Array.from(layer.el.querySelectorAll('g[id]')).find(n=>n.id===source.id);if(!target)return;
    Array.from(source.children).filter(n=>n.matches(animations)&&!editorNode(n)).forEach(n=>target.append(n.cloneNode(true)));
  });
  const direct=Array.from(scratch.children).filter(n=>n.matches(animations)&&!editorNode(n));
  direct.forEach(n=>(current.length===1?current[0]:layer.el).append(n.cloneNode(true)));
  scratch.querySelectorAll('defs').forEach(defs=>{
    let host=layer.el.querySelector('defs');if(!host){host=document.createElementNS(layer.el.namespaceURI,'defs');layer.el.prepend(host);}
    Array.from(defs.children).forEach(node=>{const existing=node.id&&Array.from(host.children).find(n=>n.id===node.id);if(existing)existing.replaceWith(node.cloneNode(true));else host.append(node.cloneNode(true));});
  });
  return true;
}
