import {speedRatio,layerSpeedRatio,sourceTimeFor,compositionTimeFor,sourceClockTiming} from './animation-speed.js';
// Nested SVG elements have their own time containers in some engines. All
// source-clock fragments use immutable source seconds; editor-owned fragments
// use project seconds. Never seek a source fragment a second time at project time.
export function seekSvgClock(svg,time) {
  for(const root of [svg,...(svg?.querySelectorAll('svg')||[])]) {
    const sourceRoot=root.closest?.('svg[data-mf-source-clock]');
    const sample=sourceRoot?compositionTimeFor(sourceClockTiming(sourceRoot),time):time;
    try {root.pauseAnimations();root.setCurrentTime(sample);} catch {}
  }
}
// Native CSS is the lossless fallback for animation we cannot turn into SMIL.
// Drive it with the editor clock so pause, scrubbing and captures agree.
export function localSvgUrls(value,root) {
  return value.replace(/url\(\s*(['"]?)([^)]*?)\1\s*\)/g,(all,q,ref)=>{
    try {
      const url=new URL(ref,document.baseURI),base=new URL(document.baseURI);
      const id=decodeURIComponent(url.hash.slice(1));
      return id&&root.getElementById(id)&&url.origin===base.origin&&url.pathname===base.pathname&&url.search===base.search?'url(#'+id+')':all;
    }catch{return all;}
  });
}
export function syncCssClock(svg,time) {
  if(!svg?.getAnimations)return [];
  const animations=svg.getAnimations({subtree:true});
  for(const animation of animations)try{
    const layer=animation.effect?.target?.closest?.('[data-mf-speed]');
    const rate=layer?layerSpeedRatio({el:layer}):speedRatio();
    const caption=layer?.closest('[data-mf-caption-time-mode="relative"]'),media=caption?.ownerSVGElement?.getElementById(caption.getAttribute('data-mf-caption-source'));
    const clock=media||layer;
    const start=Number(clock?.getAttribute('data-mf-speed-start'))||0,source=Number(clock?.getAttribute(media?'data-mf-media-trim-start':'data-mf-speed-source'))||0;
    const timing={placementVersion:2,startTime:start,speed:1,trimStart:source};
    // Relative captions can combine two user rates (up to 25x). Do not clamp
    // that product through the single-layer slider's 0.2–5 bounds.
    const sourceRoot=animation.effect?.target?.closest?.('svg[data-mf-source-clock]');
    animation.pause();animation.currentTime=(sourceRoot?compositionTimeFor(sourceClockTiming(sourceRoot),time):layer?sourceTimeFor(timing,time,rate):time)*1000;
  }catch{}
  return animations;
}
export function freezeCssFrame(source,clone,time) {
  const animations=syncCssClock(source,time);
  const sources=[source,...source.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
  const indexes=new Map(sources.map((node,i)=>[node,i]));
  for(const animation of animations) {
    const target=animation.effect?.target,copy=copies[indexes.get(target)];if(!copy)continue;
    const computed=getComputedStyle(target);
    const keys=new Set((animation.effect?.getKeyframes?.()||[]).flatMap(frame=>Object.keys(frame)).filter(key=>!['offset','computedOffset','easing','composite'].includes(key)));
    for(const key of keys){const prop=key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());copy.style.setProperty(prop,localSvgUrls(computed.getPropertyValue(prop),source),'important');}
  }
  // Stylesheets retain their non-animation rules; no captured frame restarts a
  // native CSS animation on decoding its serialized SVG image.
  if(animations.length)for(const node of copies)if(node.style)node.style.setProperty('animation','none','important');
}
