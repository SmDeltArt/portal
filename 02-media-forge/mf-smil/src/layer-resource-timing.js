import {namespaceImportedIds} from './import-resource-ids.js';
import {smartSvgDuration} from './smart-svg-duration.js';
import {retimeAnimation,speedRatio,restoreSourceClocks} from './animation-speed.js';
const tags='animate,animateTransform,animateMotion,animateColor,set';
const refs=value=>[...String(value||'').matchAll(/url\(\s*['"]?[^#)]*#([^)'"\s]+)/g)].map(m=>m[1]);
// Authored animated defs can be shared by layers with DIFFERENT speeds. Isolate
// only referenced resources; never retime a shared original definition in place.
export function syncLayerResourceTiming(svg,layer) {
  const records=[],ids=new Set();
  function record(node,name,value,css=false){const found=refs(value);if((name==='href'||name==='xlink:href')&&value?.startsWith('#'))found.push(value.slice(1));if(found.length){records.push({node,name,value,css});found.forEach(id=>ids.add(id));}}
  for(const node of [layer.el,...layer.el.querySelectorAll('*')]){
    for(const attr of node.attributes)record(node,attr.name,attr.value);
    if(['path','rect','circle','ellipse','polygon','polyline','line','text','tspan','use','g','svg'].includes(node.localName)){
      const style=getComputedStyle(node);for(const name of ['fill','stroke','filter','clip-path','mask'])record(node,name,style.getPropertyValue(name),true);
    }
  }
  const resources=[],seen=new Set();
  function collect(id){
    if(seen.has(id))return;seen.add(id);const node=svg.getElementById(id);
    if(!node||layer.el.contains(node)||!node.closest('defs')||node.closest('[data-mf-effect-owner]'))return;
    if(node.closest('[data-mf-source-resource-scope]')?.getAttribute('data-mf-source-resource-scope')===layer.id)return;
    let root=node;while(root.parentElement&&root.parentElement.localName!=='defs'&&root.parentElement!==svg)root=root.parentElement;
    if(!resources.includes(root)){
      resources.push(root);
      for(const el of [root,...root.querySelectorAll('*')])for(const attr of el.attributes){refs(attr.value).forEach(collect);if(attr.localName==='href'&&attr.value.startsWith('#'))collect(attr.value.slice(1));}
    }
  }
  ids.forEach(collect);
  const animated=resources.some(root=>root.querySelector(tags)||[root,...root.querySelectorAll('*')].some(node=>!['','none'].includes(getComputedStyle(node).animationName||'none')));
  let scope=[...svg.querySelectorAll('defs[data-mf-source-resource-scope]')].find(node=>node.getAttribute('data-mf-source-resource-scope')===layer.id);
  if(animated){
    const bundle=document.createElementNS(svg.namespaceURI,'defs');resources.forEach(resource=>{
      const clone=resource.cloneNode(true),sources=[resource,...resource.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
      // ID-scoped CSS selectors must survive definition isolation too. Keep
      // native CSS animation declarations live; syncCssClock owns their phase.
      sources.forEach((node,i)=>{const style=getComputedStyle(node);for(const name of ['fill','stroke','stop-color','stop-opacity','opacity','color','filter','animation-name','animation-duration','animation-delay','animation-timing-function','animation-iteration-count','animation-direction','animation-fill-mode']){const value=style.getPropertyValue(name);if(value)copies[i].style.setProperty(name,value);}});
      clone.setAttribute('data-mf-timed-resource','true');bundle.append(clone);
    });
    const before=[...bundle.querySelectorAll('[id]')].map(node=>node.id);
    namespaceImportedIds(bundle,'mf-timed-resource-'+layer.id+'-'+crypto.randomUUID());
    const after=[...bundle.querySelectorAll('[id]')].map(node=>node.id),map=new Map(before.map((id,i)=>[id,after[i]]));
    const replace=value=>value.replace(/url\(\s*(['"]?)([^)]*?)\1\s*\)/g,(all,quote,ref)=>{const id=ref.slice(ref.lastIndexOf('#')+1);return map.has(id)?'url(#'+map.get(id)+')':all;});
    for(const item of records){let value=replace(item.value);if(['href','xlink:href'].includes(item.name)&&item.value.startsWith('#')&&map.has(item.value.slice(1)))value='#'+map.get(item.value.slice(1));if(value!==item.value){if(item.css)item.node.style.setProperty(item.name,value);else item.node.setAttribute(item.name,value);}}
    if(!scope){scope=document.createElementNS(svg.namespaceURI,'defs');scope.setAttribute('data-mf-source-resource-scope',layer.id);svg.prepend(scope);}
    scope.append(...bundle.children);
  }
  const sourceRoot=layer.el.querySelector('svg[data-mf-source-clock]');
  if(scope&&sourceRoot){if(!sourceRoot.contains(scope))sourceRoot.prepend(scope);restoreSourceClocks(scope);return;}
  if(scope){
    const timing=layer.timing||{};
    if(!(timing.sourceDuration>0))timing.sourceDuration=smartSvgDuration(scope)||null;
    scope.setAttribute('data-mf-speed',speedRatio(timing));scope.setAttribute('data-mf-speed-start',timing.startTime||0);scope.setAttribute('data-mf-speed-source',timing.trimStart??timing.sourceStart??0);
    scope.querySelectorAll(tags).forEach(animation=>{if(!['data-mf-paint-effect','data-mf-paint-muted','data-mf-transition-muted'].some(attr=>animation.hasAttribute(attr)))retimeAnimation(animation,timing);});
  }
}
