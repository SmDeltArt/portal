// Inspect authored clocks/keyframes without rewriting the artwork.
const tags='animate,animateTransform,animateMotion,animateColor,set';
const excluded='defs,clipPath,mask,filter,marker,pattern,symbol,[data-mf-media-preview]';
const managed=a=>a.hasAttribute('data-mf-transition')||a.hasAttribute('data-mf-text-timing')||a.hasAttribute('data-mf-paint-effect');
export function svgSeconds(value) {
  const s=String(value??'').trim();
  if(/^[-+]?\d+(?::\d+){1,2}(?:\.\d+)?$/.test(s))return s.split(':').reduce((v,n)=>v*60+Number(n),0);
  const m=s.match(/^([-+]?(?:\d*\.)?\d+)\s*(ms|s|min|h)?$/);
  return m?Number(m[1])*({ms:.001,s:1,min:60,h:3600}[m[2]||'s']):null;
}
function startOf(a,seen=new Set()) {
  if(seen.has(a))return null;seen.add(a);
  const raw=a.getAttribute('data-mf-transition-source-begin')||a.getAttribute('begin')||'0s';
  const values=raw.split(';').map(part=>{
    const direct=svgSeconds(part);if(direct!==null)return direct;
    const m=part.trim().match(/^(.+)\.(begin|end)\s*([+-]\s*[.\d]+(?:ms|s|min|h)?)?$/);if(!m)return null;
    const source=a.ownerDocument?.getElementById(m[1]);if(!source)return null;
    const begin=startOf(source,new Set(seen)),duration=svgSeconds(source.getAttribute('dur'));
    if(begin===null||(m[2]==='end'&&duration===null))return null;
    return begin+(m[2]==='end'?duration*Math.max(1,Number(source.getAttribute('repeatCount'))||1):0)+(svgSeconds((m[3]||'0').replace(/\s/g,''))||0);
  }).filter(Number.isFinite);
  return values.length?Math.min(...values):null;
}
export function transitionAnimations(element,boundary=element?.closest?.('svg')) {
  if(!element)return [];
  const found=new Set();
  const reportable=a=>!managed(a)||(a.hasAttribute('data-mf-transition')&&a.parentElement!==element&&a.parentElement?.hasAttribute('data-mf-transitions'));
  const add=node=>{for(const a of Array.from(node.children||[]))if(a.matches?.(tags)&&reportable(a))found.add(a);};
  add(element);
  element.querySelectorAll?.(tags).forEach(a=>{if(reportable(a)&&!a.closest(excluded))found.add(a);});
  if(element!==boundary)for(let n=element.parentElement;n;n=n.parentElement){add(n);if(n===boundary||(!boundary&&n.localName==='svg'))break;}
  return [...found];
}
function ownerName(a){const n=a.parentElement;return n?.id||n?.localName||'SVG';}
function sampleFrames(a) {
  const attr=a.getAttribute('attributeName')|| (a.localName==='animateMotion'?'transform':'');
  const raw=a.getAttribute('values');
  let values=raw?raw.split(';'):[a.getAttribute('from'),a.getAttribute('to')];
  if(a.localName==='set')values=[a.parentElement?.getAttribute(attr)||(['display','visibility'].includes(attr)?'visible':'0'),a.getAttribute('to')];
  if(values.some(v=>v==null))return null;
  const keyTimes=a.getAttribute('keyTimes');
  const offsets=keyTimes?keyTimes.split(';').map(Number):values.map((_,i)=>i/Math.max(1,values.length-1));
  if(offsets.length!==values.length||!offsets.every(Number.isFinite))return null;
  return {attr,values,offsets};
}
function segments(frame,a) {
  const {attr,values,offsets}=frame,result=[];
  const segment=(side,i,j,detected,detectedType)=>result.push({side,from:offsets[i],to:offsets[j],detected,detectedType});
  if(['opacity','fill-opacity','stroke-opacity','visibility','display'].includes(attr)) {
    const vals=values.map(v=>['visibility','display'].includes(attr)?(/^(hidden|collapse|none)$/.test(v.trim())?0:1):Number(v));
    if(!vals.every(Number.isFinite))return result;
    const first=vals.findIndex(v=>v>0.0001),last=vals.findLastIndex(v=>v>0.0001);
    if(first>0){let end=first;while(end<vals.length-1&&vals[end+1]>vals[end])end++;segment('in',first-1,end,'Fade','fade');}
    if(last>=0&&last<vals.length-1){let start=last;while(start>0&&vals[start-1]>vals[start])start--;segment('out',start,last+1,'Fade','fade');}
    return result;
  }
  if(!['transform','x','y','dx','dy'].includes(attr))return result;
  const kind=a.getAttribute('type')||(['x','y','dx','dy'].includes(attr)?'translate':'');
  if(!['translate','scale','matrix'].includes(kind))return result; // A looping spinner is not an entrance/exit.
  const vectors=values.map(v=>(String(v).match(/[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi)||[]).map(Number));
  if(vectors.some(v=>!v.length))return result;
  const neutral=v=>kind==='scale'?Math.abs(v[0]-1)<.0001&&(v.length===1||Math.abs(v[1]-1)<.0001):kind==='matrix'?v.length===6&&v.every((x,i)=>Math.abs(x-[1,0,0,1,0,0][i])<.0001):v.every(x=>Math.abs(x)<.0001);
  const direction=(from,to)=>{
    if(kind==='scale')return ['Zoom','zoom'];
    const x=(to[0]||0)-(from[0]||0),y=(to[1]||0)-(from[1]||0);
    if(attr==='y'||attr==='dy')return x<0?['Slide up','up']:['Slide down','down'];
    return Math.abs(x)>=Math.abs(y)?(x<0?['Slide left','left']:['Slide right','right']):(y<0?['Slide up','up']:['Slide down','down']);
  };
  const first=vectors.findIndex(neutral),last=vectors.findLastIndex(neutral);
  const same=(a,b)=>a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<.0001);
  if(first>0){let start=first-1;while(start>0&&!same(vectors[start-1],vectors[start]))start--;segment('in',start,first,...direction(vectors[start],vectors[first]));}
  if(last>=0&&last<vectors.length-1){let end=last+1;while(end<vectors.length-1&&!same(vectors[end],vectors[end+1]))end++;segment('out',last,end,...direction(vectors[last],vectors[end]));}
  return result;
}
export function detectTransitions(element,range,{boundary}={}) {
  const candidates={in:[],out:[]};
  for(const a of transitionAnimations(element,boundary)) {
    const begin=startOf(a),dur=svgSeconds(a.getAttribute('dur'));
    if(begin===null||!(dur>0))continue;
    const frames=sampleFrames(a);if(!frames)continue;
    const repeat=a.getAttribute('repeatCount'),loop=repeat==='indefinite'||a.getAttribute('repeatDur')==='indefinite';
    const count=loop?Infinity:Math.max(1,Number(repeat)||1);
    const repeatDur=svgSeconds(a.getAttribute('repeatDur'));
    const explicitEnd=svgSeconds(a.getAttribute('end'));
    const end=Math.min(begin+dur*count,repeatDur===null?Infinity:begin+repeatDur,explicitEnd===null?Infinity:explicitEnd);
    const entries=segments(frames,a);
    const firstCycle=Math.max(0,Math.floor((range.startTime-begin)/dur));
    const finalCycle=Math.min(count-1,Math.ceil((Math.min(range.endTime,end)-begin)/dur)-1);
    for(const entry of entries) {
      let ownerState;try{ownerState=JSON.parse(a.parentElement?.getAttribute('data-mf-transitions'));}catch{}
      if(!a.hasAttribute('data-mf-transition')&&ownerState?.[entry.side]&&ownerState[entry.side].type!=='existing')continue;
      if(a.hasAttribute('data-mf-transition-muted'))continue;
      // Entrance of the first visible cycle and exit of the last visible cycle.
      const cycle=entry.side==='in'?firstCycle:Math.max(firstCycle,finalCycle);
      const rawStart=begin+dur*(cycle+entry.from),rawEnd=begin+dur*(cycle+entry.to);
      if(rawEnd<range.startTime-.001||rawStart>range.endTime+.001||rawStart>=end)continue;
      const startTime=Math.max(range.startTime,rawStart),endTime=Math.min(range.endTime,end,rawEnd);
      if(endTime<=startTime)continue;
      candidates[entry.side].push({type:'existing',duration:endTime-startTime,startTime,endTime,detected:entry.detected,detectedType:entry.detectedType,owner:ownerName(a),inherited:a.parentElement!==element&&!element.contains(a),repeating:loop||count>1,source:a});
    }
  }
  const result={};
  for(const side of ['in','out']) {
    candidates[side].sort((a,b)=>side==='in'?a.startTime-b.startTime||b.duration-a.duration:b.endTime-a.endTime||b.duration-a.duration);
    if(candidates[side].length){const {source,...config}=candidates[side][0];result[side]={...config,sources:candidates[side].length};}
  }
  return result;
}
