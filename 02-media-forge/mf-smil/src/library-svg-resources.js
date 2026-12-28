import {referencedSvgIds} from './svg-export-cleanup.js';
// Keep referenced gradients/filters (including effect base paints) with reusable layers.
export function appendLayerResources(assetSvg,sourceSvg,artwork) {
  const NS='http://www.w3.org/2000/svg';
  const defs=document.createElementNS(NS,'defs');
  const seen=new Set([artwork.id,...Array.from(artwork.querySelectorAll('[id]')).map(n=>n.id)].filter(Boolean));
  const queue=[];
  function references(root){
    for(const node of [root,...root.querySelectorAll('*')])for(const attr of Array.from(node.attributes||[])){
      const text=attr.value;
      referencedSvgIds(text).forEach(id=>queue.push(id));
      for(const match of text.matchAll(/url\(\s*['"]?[^#)]*#([^)'"\s]+)/g))queue.push(match[1]);
      if((attr.localName==='href'||attr.name==='xlink:href')&&text.startsWith('#'))queue.push(text.slice(1));
    }
    if(root.localName==='style')for(const match of root.textContent.matchAll(/url\(\s*['"]?[^#)]*#([^)'"\s]+)/g))queue.push(match[1]);
  }
  references(artwork);
  sourceSvg.querySelectorAll('style').forEach(style=>{if(artwork.contains(style))return;const clone=style.cloneNode(true);assetSvg.prepend(clone);references(clone);});
  while(queue.length){
    const id=queue.shift();if(!id||seen.has(id))continue;
    const source=sourceSvg.getElementById(id);if(!source){seen.add(id);continue;}
    let resource=source;
    while(resource.parentElement&&resource.parentElement.localName!=='defs'&&resource.parentElement!==sourceSvg&&resource.closest('defs'))resource=resource.parentElement;
    if(resource.id&&seen.has(resource.id)){seen.add(id);continue;}
    const clone=resource.cloneNode(true);defs.append(clone);
    for(const node of [clone,...clone.querySelectorAll('[id]')])if(node.id)seen.add(node.id);
    seen.add(id);references(clone);
  }
  if(defs.childElementCount)assetSvg.prepend(defs);
}
