import {cleanSvgResources} from './svg-export-cleanup.js';
import {svgCssRules,walkCss} from './svg-css.js';
export function svgSeconds(value) {
  const text=String(value||'').trim();
  if(/^\d+:\d+(?::\d+(?:\.\d+)?)?$/.test(text))return text.split(':').reduce((n,v)=>n*60+Number(v),0);
  const m=text.match(/^([-+]?\d*\.?\d+)(ms|s|min|h)?$/);return m?Number(m[1])*({ms:.001,s:1,min:60,h:3600}[m[2]]||1):null;
}
export function analyzeSvgTiming(source) {
  const root=source.cloneNode(true);
  root.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set').forEach(node=>{
    if(['data-mf-transition','data-mf-text-timing','data-mf-paint-effect'].some(attr=>node.hasAttribute(attr))){node.remove();return;}
    for(const attr of ['dur','repeatDur','min','max','end'])if(node.hasAttribute('data-mf-speed-'+attr))node.setAttribute(attr,node.getAttribute('data-mf-speed-'+attr));
    if(node.hasAttribute('data-mf-original-begin'))node.setAttribute('begin',node.getAttribute('data-mf-original-begin'));
    // Actual authored repeatCount, not stale data-mf-speed-repeat, is authoritative.
  });
  cleanSvgResources(root);
  const animations=[...root.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set')],byId=new Map(animations.filter(n=>n.id).map(n=>[n.id,n])),memo=new Map(),periods=new Set();
  let finite=0,hasInfinite=false,hasUnresolved=/opaque|external/i.test(root.getAttribute('data-mf-export-warning')||''),animated=animations.length>0;
  function eventTime(value,visiting){
    const direct=svgSeconds(value);if(direct!==null)return direct;
    const match=String(value).trim().match(/^(.+)\.(begin|end|repeat\((\d+)\))\s*([+-].+)?$/);
    if(!match||!byId.has(match[1]))return null;
    const clock=resolve(byId.get(match[1]),visiting);if(!clock)return null;
    const base=match[2]==='begin'?clock.start:match[2]==='end'?clock.end:clock.start+Number(match[3])*clock.period;
    return Number.isFinite(base)?base+(svgSeconds(match[4])||0):null;
  }
  function resolve(node,visiting=new Set()){
    if(memo.has(node))return memo.get(node);
    if(visiting.has(node)){hasUnresolved=true;return null;}
    const path=new Set(visiting);path.add(node);
    const starts=(node.getAttribute('begin')||'0s').split(';').map(value=>eventTime(value,path)).filter(Number.isFinite);
    const period=svgSeconds(node.getAttribute('dur'));
    if(!starts.length||period===null){hasUnresolved=true;return null;}
    if(period>0)periods.add(period);
    const repeat=node.getAttribute('repeatCount'),repeatDur=node.getAttribute('repeatDur');
    let active=repeat==='indefinite'?Infinity:Math.max(0,period)*Math.max(0,Number(repeat)||1);
    if(repeatDur&&repeatDur!=='indefinite'&&svgSeconds(repeatDur)!==null)active=Math.min(active,svgSeconds(repeatDur));
    const start=Math.min(...starts);let end=Math.max(...starts)+active;
    if(node.hasAttribute('end')){const ends=node.getAttribute('end').split(';').map(value=>eventTime(value,path)).filter(Number.isFinite);if(ends.length)end=Math.min(end,...ends.filter(value=>value>=start));}
    const result={start,end,period:period||0};memo.set(node,result);return result;
  }
  for(const node of animations){const clock=resolve(node);if(!clock)continue;if(Number.isFinite(clock.end))finite=Math.max(finite,clock.end);else hasInfinite=true;}
  // Only matched declarations whose keyframe name exists are animated. An
  // unused @keyframes block or an unused selector is not a source duration.
  const css=new Map(),keyframes=new Set();
  let cssAnimationCount=0;
  function put(node,style){let state=css.get(node);if(!state){state=new Map();css.set(node,state);}for(const name of [...style])state.set(name,style.getPropertyValue(name));for(const name of ['animation-name','animation-duration','animation-delay','animation-iteration-count']){const value=style.getPropertyValue(name);if(value)state.set(name,value);}}
  for(const style of root.querySelectorAll('style')){
    const parsed=svgCssRules(style.textContent);
    walkCss(parsed.rules,rule=>{
      if(rule.type===7)keyframes.add(rule.name);
      if(rule.selectorText)try{if(root.matches(rule.selectorText))put(root,rule.style);root.querySelectorAll(rule.selectorText).forEach(node=>put(node,rule.style));}catch{hasUnresolved=true;}
    });
  }
  for(const node of [root,...root.querySelectorAll('[style]')])if(node.style)put(node,node.style);
  function variable(node,value,depth=0){if(depth>8)return value;return String(value||'').replace(/var\(\s*(--[\w-]+)(?:\s*,\s*([^()]+))?\)/g,(all,name,fallback)=>{for(let parent=node;parent;parent=parent.parentElement){const own=css.get(parent)?.get(name);if(own)return variable(parent,own,depth+1);}return fallback?variable(node,fallback,depth+1):all;});}
  for(const [node,state] of css){
    const names=variable(node,state.get('animation-name')).split(',').map(n=>n.trim().replace(/^['"]|['"]$/g,''));
    const durations=variable(node,state.get('animation-duration')).split(','),delays=variable(node,state.get('animation-delay')||'0s').split(','),counts=variable(node,state.get('animation-iteration-count')||'1').split(',');
    names.forEach((name,i)=>{if(!keyframes.has(name))return;animated=true;cssAnimationCount++;const period=svgSeconds(durations[i%durations.length]),delay=svgSeconds(delays[i%delays.length]),count=counts[i%counts.length].trim();if(period===null||delay===null){hasUnresolved=true;return;}periods.add(period);if(count==='infinite'){hasInfinite=true;return;}const n=Number(count);if(!Number.isFinite(n)){hasUnresolved=true;return;}finite=Math.max(finite,Math.max(0,delay+period*n));});
  }
  return {animated,cssAnimationCount,finiteSequenceDuration:finite||null,sourceDuration:!hasInfinite&&!hasUnresolved&&finite>0?finite:null,periods:[...periods].sort((a,b)=>a-b),hasInfinite,hasUnresolved};
}
export function smartSvgDuration(root){return analyzeSvgTiming(root).sourceDuration||0;}
