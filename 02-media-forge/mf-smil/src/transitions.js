import { layerSpeedRatio,sourceClockTiming,sourceTimeFor } from './animation-speed.js';
import { detectTransitions, transitionAnimations } from './svg-transition-detection.js';
import { rotationTransitionTrack } from './smart-rotation-transition.js';
const NS = 'http://www.w3.org/2000/svg';
export const TRANSITION_ATTR = 'data-mf-transitions';
export const transitionTypes = [['none','None'],['existing','Existing SVG'],['fade','Fade'],['left','Slide left'],['right','Slide right'],['up','Slide up'],['down','Slide down'],['zoom','Zoom'],['rotate-cw','Rotate clockwise'],['rotate-ccw','Rotate anticlockwise'],['smart-rotate-cw','Smart rotate clockwise']];
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const seconds = v => { const m=String(v || '').match(/^([+.\d-]+)(ms|s)?$/); return m ? Number(m[1])*(m[2]==='ms'?.001:1) : null; };
function ownedAnimations(element) { return transitionAnimations(element,element); }
export function readTransitions(element, range, options = {}) {
  const span=Math.max(0,range.endTime-range.startTime);
  let stored;try{stored=JSON.parse(element?.getAttribute(TRANSITION_ATTR));}catch{}
  const detected=detectTransitions(element,range,options);
  const result={_suppressedFadeSides:Array.isArray(stored?._suppressedFadeSides)?stored._suppressedFadeSides:[]};
  for(const side of ['in','out']) {
    const saved=stored?.[side];
    if(!saved || saved.type==='existing') {
      result[side]=detected[side] || (saved?.type==='existing'?{...saved,duration:clamp(Number(saved.duration)||0,0,span)}:{type:'none',duration:Math.min(.4,span/4)});
    } else result[side]={...saved,type:transitionTypes.some(([v])=>v===saved.type)?saved.type:'none',duration:clamp(Number(saved.duration)||0,0,span/2)};
  }
  return result;
}
export function writeTransition(element, range, side, value, options = {}) {
  const state=readTransitions(element,range,options);
  if(value.type!==undefined) {
    if(value.type==='existing')state._suppressedFadeSides=state._suppressedFadeSides.filter(s=>s!==side);
    else if(state[side].detected==='Fade'&&!state._suppressedFadeSides.includes(side))state._suppressedFadeSides.push(side);
    for(const animation of ownedAnimations(element)) {
      if(animation.getAttribute('attributeName')!=='transform')continue;
      if(value.type==='existing'&&animation.getAttribute('data-mf-transition-muted')===side) {animation.setAttribute('begin',animation.getAttribute('data-mf-transition-source-begin')||'0s');animation.removeAttribute('data-mf-transition-muted');}
      else if(value.type!=='existing'&&state[side].detectedType&&state[side].detectedType!=='fade') {
        const begin=seconds(animation.getAttribute('begin'))||0,dur=seconds(animation.getAttribute('dur'))||0;
        if((side==='in'&&begin<=range.startTime+.05)||(side==='out'&&begin+dur>=range.endTime-.05)) {
          if(!animation.hasAttribute('data-mf-transition-source-begin'))animation.setAttribute('data-mf-transition-source-begin',animation.getAttribute('begin')||'0s');
          animation.setAttribute('data-mf-transition-muted',side);animation.setAttribute('begin','indefinite');
        }
      }
    }
  }
  state[side]={...state[side],...value};
  element.setAttribute(TRANSITION_ATTR,JSON.stringify(state));
  applyTransitions(element,range);
}
export function applyTransitions(element, range, rate = 1) {
  if (!element?.hasAttribute(TRANSITION_ATTR)) return;
  if(element.closest('svg[data-mf-source-clock]')){const timing=sourceClockTiming(element);range={...range,startTime:sourceTimeFor(timing,range.startTime),endTime:sourceTimeFor(timing,range.endTime)};rate=1;}
  // Only editor-owned nodes are ever replaced; authored SVG is kept intact.
  Array.from(element.children).filter(n=>n.hasAttribute('data-mf-transition')).forEach(n=>n.remove());
  const state=readTransitions(element,{...range,endTime:range.startTime+(range.endTime-range.startTime)*rate});
  for(const side of ['in','out'])state[side].duration=Math.min((range.endTime-range.startTime)/2,state[side].duration/rate);
  const active = side => !['none','existing'].includes(state[side].type) && state[side].duration>0;
  if (!active('in') && !active('out') && !state._suppressedFadeSides.length) return;
  const span=range.endTime-range.startTime;
  if (!(span>0)) return;
  const fades=side=>active(side)||(state[side].type==='existing'&&state[side].detected==='Fade');
  const a=fades('in')?state.in.duration:0, b=fades('out')?state.out.duration:0;
  const times=[0,a/span,1-b/span,1].map(v=>clamp(v,0,1));
  function animate(tag, props) {
    const n=document.createElementNS(NS,tag);
    Object.entries({'data-mf-transition':'true',begin:range.startTime+'s',dur:span+'s',fill:'freeze',keyTimes:times.join(';'),...props}).forEach(([k,v])=>n.setAttribute(k,v));
    element.append(n);
  }
  const base = Number(element.style.opacity || element.getAttribute('opacity')) || 1;
  animate('animate',{attributeName:'opacity',values:[fades('in')?0:base,base,base,fades('out')?0:base].join(';')});
  let box={x:0,y:0,width:100,height:100};
  try { box=element.getBBox(); } catch {}
  const distance=Math.max(24,Math.min(160,Math.max(box.width,box.height)*.2));
  const vec = type => ({left:[distance,0],right:[-distance,0],up:[0,distance],down:[0,-distance]})[type] || [0,0];
  const s1=active('in') && state.in.type==='zoom'?.8:1, s2=active('out') && state.out.type==='zoom'?.8:1;
  const cx=box.x+box.width/2,cy=box.y+box.height/2;
  const v1=active('in')?vec(state.in.type):[0,0],v2=active('out')?vec(state.out.type):[0,0];
  if (s1!==1 || s2!==1 || v1.some(Boolean) || v2.some(Boolean)) {
    animate('animateTransform',{attributeName:'transform',type:'translate',additive:'sum',values:[[v1[0]+cx*(1-s1),v1[1]+cy*(1-s1)],[0,0],[0,0],[v2[0]+cx*(1-s2),v2[1]+cy*(1-s2)]].map(v=>v.join(' ')).join(';')});
    if (s1!==1 || s2!==1) animate('animateTransform',{attributeName:'transform',type:'scale',additive:'sum',values:[s1,1,1,s2].join(';')});
  }
  const rotation = rotationTransitionTrack(active('in') ? state.in.type : 'none', active('out') ? state.out.type : 'none', box, times);
  if (rotation) animate('animateTransform',{attributeName:'transform',type:'rotate',additive:'sum',...rotation});
}
export function applyLayerTransitions(layer,duration,textRanges) {
  const t=layer.timing || {startTime:0,endTime:duration};
  const rate=layerSpeedRatio(layer);
  applyTransitions(layer.el,t,rate);
  textRanges?.forEach(({element,range})=>{ if(element!==layer.el) applyTransitions(element,range,rate); });
  layer.el.querySelectorAll('[data-mf-transitions]').forEach(element=>{
    if(textRanges?.some(item=>item.element===element)||element.closest('defs,clipPath,mask,filter'))return;
    const parentText=element.closest('text');
    const range=textRanges?.find(item=>item.element===parentText)?.range||t;
    applyTransitions(element,range,rate);
  });
}
