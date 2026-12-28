import { layerSpeedRatio, sourceTimeFor, projectTimeFor } from './animation-speed.js';
import { svgTextElements } from './svg-text-content.js';
import { createTimingUI, syncTimingUI, normalizeTiming } from './layer-timing-ui.js';
import { detectLayerTiming } from './detect-layer-timing.js';
const attr = 'data-mf-text-range';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function captionClock(layer) {
  const mode = layer.el.getAttribute('data-mf-caption-time-mode');
  if (!mode) return null;
  const media = mode === 'relative' && layer.el.ownerSVGElement?.getElementById(layer.el.getAttribute('data-mf-caption-source'));
  return { offset: media ? Number(media.getAttribute('data-mf-speed-start')) || 0 : 0, rate: layerSpeedRatio(layer), trim: media ? Number(media.getAttribute('data-mf-media-trim-start')) || 0 : 0 };
}
export function storeCaptionProjectRange(layer, element, start, end) {
  const clock = captionClock(layer);
  const times = clock ? [start,end].map(t=>sourceTimeFor({placementVersion:2,startTime:clock.offset,trimStart:clock.trim},t,clock.rate)) : [start,end].map(t=>sourceTimeFor(layer.timing,t)-(Number(layer.timing.sourceStart)||0));
  element.setAttribute(attr,JSON.stringify(times));
}

export function rangeFor(layer, element, duration) {
  const parent = normalizeTiming(layer, duration);
  const span = parent.endTime - parent.startTime;
  let stored;
  try { stored = JSON.parse(element.getAttribute(attr)); } catch {}
  if (!Array.isArray(stored) || stored.length !== 2 || !stored.every(Number.isFinite)) {
    // Inspect the complete ancestor path, but not sibling text/shapes.
    let probe = element.cloneNode(true);
    for (let node = element.parentElement; node && layer.el.contains(node); node = node.parentElement) {
      const wrapper = node.cloneNode(false);
      Array.from(node.children).filter(n => ['animate','animateTransform','animateMotion','set'].includes(n.localName)).forEach(n => wrapper.append(n.cloneNode(true)));
      wrapper.append(probe); probe = wrapper;
      if (node === layer.el) break;
    }
    probe.querySelectorAll('[data-mf-original-begin]').forEach(a=>a.setAttribute('begin',a.getAttribute('data-mf-original-begin')));
    probe.querySelectorAll('[data-mf-speed-dur]').forEach(a=>a.setAttribute('dur',a.getAttribute('data-mf-speed-dur')));
    const detected = detectLayerTiming(probe, duration);
    const shift = parent.startTime - (Number(parent.sourceStart) || 0);
    stored = [detected.startTime + shift - parent.startTime, detected.endTime + shift - parent.startTime];
  }
  const clock=captionClock(layer);
  if(clock)return stored.map(t=>clamp(projectTimeFor({placementVersion:2,startTime:clock.offset,trimStart:clock.trim},t,clock.rate)-parent.startTime,0,span));
  const times=stored.map(t=>projectTimeFor(parent,t+(Number(parent.sourceStart)||0))-parent.startTime);
  const start = clamp(times[0], 0, span);
  return [start, clamp(times[1], start, span)];
}
export function textTimelineRanges(layer,duration) {
  const parent=normalizeTiming(layer,duration);
  return svgTextElements(layer.el).map(element=>{ const [start,end]=rangeFor(layer,element,duration); return {element,range:{startTime:parent.startTime+start,endTime:parent.startTime+end}}; });
}
export function applyTextTimelines(layer, duration) {
  const parent = normalizeTiming(layer, duration);
  svgTextElements(layer.el).forEach(element => {
    if (!element.hasAttribute(attr)) return;
    const [start, end] = rangeFor(layer, element, duration);
    let animation = Array.from(element.children).find(n => n.hasAttribute('data-mf-text-timing'));
    if (!animation) { animation = document.createElementNS(element.namespaceURI, 'animate'); element.append(animation); }
    const local=!!element.closest('svg[data-mf-source-clock]');
    const total = Math.max(.001, local?sourceTimeFor(parent,duration):duration);
    const visibleStart=local?sourceTimeFor(parent,parent.startTime+start):parent.startTime+start,visibleEnd=local?sourceTimeFor(parent,parent.startTime+end):parent.startTime+end;
    Object.entries({'data-mf-text-timing':'true', attributeName:'visibility', values:'hidden;visible;hidden;hidden', keyTimes:[0,visibleStart/total,visibleEnd/total,1].join(';'), calcMode:'discrete', begin:'0s', dur:total+'s', fill:'freeze'}).forEach(([key,value]) => animation.setAttribute(key,value));
  });
}
export function syncTextTimelines(layer, duration) {
  document.querySelectorAll('[data-text-timeline-layer]').forEach(root => {
    if (root.dataset.textTimelineLayer === layer.id) root.refreshTextTimeline?.();
  });
}
export function createTextTimeline(layer, elementIndex, {getDuration, onChange}) {
  const proxy = {id:layer.id+'-text-time-'+elementIndex, name:'Text', timing:{placementVersion:2}};
  const element = () => svgTextElements(layer.el)[elementIndex];
  function refresh() {
    const el = element(); if (!el) return;
    const duration = getDuration();
    const parent = normalizeTiming(layer,duration);
    const [start,end] = rangeFor(layer,el,duration);
    Object.assign(proxy.timing, {startTime:start,endTime:end,placementVersion:2});
    syncTimingUI([proxy], Math.max(.001,parent.endTime-parent.startTime));
  }
  const span = () => Math.max(.001, normalizeTiming(layer,getDuration()).endTime-layer.timing.startTime);
  const [start,end] = rangeFor(layer,element(),getDuration());
  proxy.timing = {startTime:start,endTime:end,placementVersion:2};
  const root = createTimingUI(proxy,{getDuration:span, slider:true,numbers:false,transitions:{getTarget:element,getBoundary:()=>layer.el,getRange:()=>{ const parent=normalizeTiming(layer,getDuration()); const [a,b]=rangeFor(layer,element(),getDuration()); return {startTime:parent.startTime+a,endTime:parent.startTime+b}; },onChange:()=>{onChange();}},onChange:()=>{
    storeCaptionProjectRange(layer,element(),layer.timing.startTime+proxy.timing.startTime,layer.timing.startTime+proxy.timing.endTime);
    applyTextTimelines(layer,getDuration());
    syncTextTimelines(layer,getDuration());
    onChange();
  }});
  root.classList.add('text-own-timeline');
  root.dataset.textTimelineLayer = layer.id;
  root.refreshTextTimeline = refresh;
  // Initial sync before the control is attached to the document.
  const clip = root.querySelector('.timing-clip');
  clip.style.left = start/span()*100+'%'; clip.style.width = (end-start)/span()*100+'%';
  clip.title = 'Text range within layer';
  queueMicrotask(refresh);
  return root;
}
