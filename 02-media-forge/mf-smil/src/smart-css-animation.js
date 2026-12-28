const NS='http://www.w3.org/2000/svg';
const supported=new Set(['opacity','fill','stroke','color','fill-opacity','stroke-opacity','stroke-dashoffset','stroke-width','stop-color','stop-opacity','flood-color','flood-opacity']);
const seconds=value=>{const m=String(value||'').match(/^([-+]?\d*\.?\d+)(ms|s)$/);return m?Number(m[1])*(m[2]==='ms'?.001:1):0;};
const tokens=value=>value.match(/(?:[^\s(]+\([^)]*\)|[^\s]+)/g)||[];
const declarations=style=>!style?{}:Object.fromEntries(Array.from({length:style.length},(_,i)=>style[i]).filter(Boolean).map(key=>[key,style.getPropertyValue(key).trim()]));
function inspectRules(svg) {
  const frames=new Map(),rules=[];
  for(const style of svg.querySelectorAll('style')) {
    const probe=document.createElement('style');probe.media='not all';probe.textContent=style.textContent;document.head.append(probe);
    try { for(const rule of probe.sheet?.cssRules||[]) {
      if(rule.name&&rule.cssRules)frames.set(rule.name,[...rule.cssRules].flatMap(stop=>String(stop.keyText||'').split(',').map(key=>({offset:key.trim()==='from'?0:key.trim()==='to'?1:parseFloat(key)/100,props:declarations(stop.style)}))).filter(stop=>Number.isFinite(stop.offset)).sort((a,b)=>a.offset-b.offset));
      else if(rule.selectorText&&rule.style)rules.push({selector:rule.selectorText,props:declarations(rule.style)});
    }} finally {probe.remove();}
  }
  return {frames,rules};
}
function properties(node,rules) {
  const props={};for(const rule of rules)try{if(node.matches(rule.selector))Object.assign(props,rule.props);}catch{}
  return Object.assign(props,declarations(node.style));
}
function variables(node,rules) {
  const chain=[];for(let n=node;n;n=n.parentElement)chain.unshift(n);
  const values={};for(const n of chain)for(const [key,value] of Object.entries(properties(n,rules)))if(key.startsWith('--'))values[key]=value;
  return value=>{for(let i=0;i<8&&value.includes('var(');i++)value=value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g,(all,key,fallback)=>values[key]??fallback??all);return value;};
}
// Conservative conversion: never delete CSS keyframes/rules. Only disable the
// native animation on a node after its entire animation converted safely.
export function convertSmartCss(svg) {
  const {frames,rules}=inspectRules(svg);let converted=0,fallback=0;
  for(const node of [svg,...svg.querySelectorAll('*')]) {
    if(node.closest('style,metadata')||node.hasAttribute('data-mf-css-converted'))continue;
    const props=properties(node,rules), shorthand=props.animation||'';
    const words=tokens(shorthand);
    const name=props['animation-name']||words.find(word=>frames.has(word));
    if(!name||name==='none')continue;
    const kf=frames.get(name),times=words.filter(word=>/^[-+]?\d*\.?\d+m?s$/.test(word));
    const duration=seconds(props['animation-duration']||times[0]),delay=seconds(props['animation-delay']||times[1]);
    const repeat=props['animation-iteration-count']||words.find(word=>word==='infinite'||/^\d+(?:\.\d+)?$/.test(word))||'1';
    const easing=props['animation-timing-function']||words.find(word=>/^(?:linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end|steps\(|cubic-bezier\()/.test(word))||'ease';
    const direction=props['animation-direction']||words.find(word=>['reverse','alternate','alternate-reverse'].includes(word))||'normal';
    const resolve=variables(node,rules);
    const allProps=new Set(kf?.flatMap(stop=>Object.keys(stop.props))||[]);
    const finite=Number(repeat)>0||repeat==='infinite';
    const safe=duration>0&&kf?.length>=2&&direction==='normal'&&finite&&props['animation-play-state']!=='paused'&&!words.includes('paused')&&!(delay>0&&/backwards|both/.test(props['animation-fill-mode']||shorthand))&&easing!=='step-start'&&!/^steps\([^)]*(?:start|jump-start)/.test(easing)&&kf[0].offset===0&&kf.at(-1).offset===1&&
      allProps.size&&[...allProps].every(prop=>supported.has(prop)&&kf.every(stop=>stop.props[prop]!==undefined&&!resolve(stop.props[prop]).includes('var(')))&&
      !/,(?![^()]*\))/.test(shorthand)&&!/^steps\((?!1\s*[,)]|1\s+|1$)/.test(easing)&&
      ![...node.children].some(n=>['animate','animateColor','set'].includes(n.localName)&&allProps.has(n.getAttribute('attributeName')));
    if(!safe){node.setAttribute('data-mf-css-fallback','native');fallback++;continue;}
    const splines={ease:'0.25 0.1 0.25 1','ease-in':'0.42 0 1 1','ease-out':'0 0 0.58 1','ease-in-out':'0.42 0 0.58 1'};
    const discrete=/^step/.test(easing),spline=splines[easing]||(easing.startsWith('cubic-bezier(')?easing.slice(13,-1).split(',').join(' '):null);
    for(const prop of allProps) {
      const animation=svg.ownerDocument.createElementNS(NS,'animate');
      const values=kf.map(stop=>resolve(stop.props[prop]));
      // SVG has no steps(1,end) easing across an interval: keeping discrete
      // changes at the supplied boundary keyframes matches caption switches.
      const attrs={attributeName:prop,values:values.join(';'),keyTimes:kf.map(stop=>stop.offset).join(';'),dur:duration+'s',begin:delay+'s',repeatCount:repeat==='infinite'?'indefinite':repeat,calcMode:discrete?'discrete':spline?'spline':'linear','data-mf-css-animation':name};
      if(spline&&!discrete)attrs.keySplines=Array(kf.length-1).fill(spline).join(';');
      if(/forwards|both/.test(props['animation-fill-mode']||shorthand))attrs.fill='freeze';
      Object.entries(attrs).forEach(([key,value])=>animation.setAttribute(key,value));node.append(animation);
    }
    node.style.setProperty('animation','none','important');node.setAttribute('data-mf-css-converted',name);node.removeAttribute('data-mf-css-fallback');converted++;
  }
  return {converted,fallback};
}
