import {retimeAnimation,sourceClockTiming,speedRatio} from './animation-speed.js';
// Only an export clone receives derived presentation timing. Editable canonical
// source clocks and the pristine source metadata stay unchanged in the project.
export function deriveSvgExportTiming(source,clone){
  clone.setAttribute('data-mf-composition-repeat',source.getAttribute('data-mf-composition-repeat')||document.getElementById('repeat-select')?.value||'indefinite');
  const compositionRepeat=clone.getAttribute('data-mf-composition-repeat');
  if(compositionRepeat!=='1' && clone.querySelector('svg[data-mf-source-clock]') &&
    (clone.querySelector('animate,animateTransform,animateMotion,animateColor,set') || [...clone.querySelectorAll('style')].some(style=>/@(?:-webkit-)?keyframes\b/i.test(style.textContent)))){
    clone.setAttribute('data-mf-export-warning','Standalone SVG runs authored animation repeats continuously and cannot guarantee the editor’s restart at the project boundary. Reimport retains editable timing metadata. Use captured video/frames for exact composition loops.');
  }
  for(const root of clone.querySelectorAll('svg[data-mf-source-clock]')){
    const timing=sourceClockTiming(root),rate=speedRatio(timing);
    root.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set').forEach(animation=>retimeAnimation(animation,timing));
    const host=root.closest('[data-mf-speed]');
    const sourceHost=host?.id?source.getElementById(host.id):source;
    const key=root.getAttribute('data-mf-source-key');
    const liveRoots=[...(sourceHost?.querySelectorAll('svg[data-mf-source-clock]')||[])];
    const live=liveRoots.find(node=>key&&node.getAttribute('data-mf-source-key')===key)||liveRoots[0];
    if(live){const originals=[live,...live.querySelectorAll('*')],copies=[root,...root.querySelectorAll('*')];
      originals.forEach((element,i)=>{
        const copy=copies[i];if(!copy?.style)return;const style=getComputedStyle(element);
        if(!style.animationName||style.animationName==='none')return;
        const fields={};for(const name of ['animation-duration','animation-delay'])fields[name]={value:copy.style.getPropertyValue(name),priority:copy.style.getPropertyPriority(name)};
        copy.setAttribute('data-mf-css-source-animation',JSON.stringify(fields));
        const scale=value=>value.split(',').map(part=>{const n=parseFloat(part),seconds=part.trim().endsWith('ms')?n/1000:n;return seconds/rate;});
        copy.style.setProperty('animation-duration',scale(style.animationDuration).map(n=>n+'s').join(','),'important');
        const offset=(Number(timing.startTime)||0)-(Number(timing.trimStart??timing.sourceStart)||0)/rate;
        copy.style.setProperty('animation-delay',scale(style.animationDelay).map(n=>(n+offset)+'s').join(','),'important');
      });
    }
    root.setAttribute('data-mf-export-clock','derived');
    if(timing.loop&&Number(timing.compositionLoopDuration)>0)clone.setAttribute('data-mf-export-warning','Composition loop boundary is editable metadata; standalone native SVG preserves authored repeats. Use captured video/frames for exact repeated playback.');
  }
  for(const node of clone.querySelectorAll('[data-mf-layer-timing][data-mf-layer-visible]')){
    node.querySelectorAll(':scope > [data-mf-export-layer-visibility]').forEach(animation=>animation.remove());
    if(node.getAttribute('data-mf-layer-visible')==='false'){node.style.display='none';continue;}
    node.style.removeProperty('display');
    try{const timing=JSON.parse(node.getAttribute('data-mf-layer-timing')),total=Number(clone.getAttribute('data-mf-project-duration'));
      if(!(total>0))continue;const start=Math.max(0,Math.min(1,Number(timing.startTime)/total||0)),end=Math.max(start,Math.min(1,Number(timing.endTime)/total||0));
      const repeat=clone.getAttribute('data-mf-composition-repeat') || 'indefinite';
      // A full-range layer must not disappear after the first cycle while its
      // authored infinite animations keep running. Composition gates repeat;
      // authored animation repeatCount values remain untouched.
      if(start===0 && end===1 && repeat==='indefinite')continue;
      const animation=clone.ownerDocument.createElementNS(clone.namespaceURI,'animate');
      for(const [name,value] of Object.entries({'data-mf-export-layer-visibility':'true',attributeName:'display',values:'none;inline;none;none',keyTimes:[0,start,end,1].join(';'),calcMode:'discrete',begin:'0s',dur:total+'s',repeatCount:repeat,fill:'freeze'}))animation.setAttribute(name,value);
      node.append(animation);
    }catch{}
  }
  return clone;
}
