import {localSvgUrls} from './svg-css-clock.js';
import {exportSignal,checkExport} from './export-activity.js';
import {inapplicableTransformWarning} from './svg-animated-value.js';
const properties=('d cx cy r rx ry x y width height color fill fill-opacity fill-rule stroke stroke-opacity stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset paint-order opacity visibility display overflow font-family font-size font-style font-weight font-stretch font-variant font-feature-settings font-variation-settings letter-spacing word-spacing text-anchor dominant-baseline alignment-baseline text-decoration text-shadow text-rendering white-space direction unicode-bidi writing-mode vector-effect shape-rendering image-rendering stop-color stop-opacity flood-color flood-opacity lighting-color filter clip-path clip-rule mask mask-type mix-blend-mode isolation transform transform-origin transform-box').split(' ');
export function freezeResolvedStyles(source,clone) {
  const originals=[source,...source.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
  originals.forEach((node,index)=>{
    const copy=copies[index];if(!copy?.style||['style','script','metadata'].includes(node.localName))return;
    const style=getComputedStyle(node);
    for(const name of [...style].filter(name=>name.startsWith('--')))copy.style.setProperty(name,style.getPropertyValue(name),'important');
    for(const name of properties){const value=style.getPropertyValue(name);if(value)copy.style.setProperty(name,localSvgUrls(value,source),'important');}
    copy.style.setProperty('animation','none','important');copy.style.setProperty('transition','none','important');
  });
}
const dataUrl=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
// Resolve once per export, not per frame. Keep the returned Map export-local.
export async function prepareSvgFrameResources(svg) {
  const images=new Map(),warnings=new Set(),fontRules=[];
  for(const animation of svg.querySelectorAll('animate,animateTransform,set')) {
    const href=animation.getAttribute('href')||animation.getAttributeNS('http://www.w3.org/1999/xlink','href');
    const target=href?.startsWith('#')?svg.getElementById(href.slice(1)):animation.parentElement;
    const warning=inapplicableTransformWarning(animation,target);
    if(warning)warnings.add(warning);
  }
  const embed=async(url,base=document.baseURI)=>{
    if(!url||url.startsWith('#')||url.startsWith('data:'))return url;
    const absolute=new URL(url,base).href;if(images.has(absolute))return images.get(absolute);
    checkExport();const response=await fetch(absolute,{signal:exportSignal()});if(!response.ok)throw new Error('Cannot embed frame resource: '+absolute);
    const value=await dataUrl(await response.blob());images.set(absolute,value);return value;
  };
  for(const image of svg.querySelectorAll('image,feImage')) {
    const href=image.getAttribute('href')||image.getAttributeNS('http://www.w3.org/1999/xlink','href');
    if(href&&!href.startsWith('#'))await embed(href);
  }
  const usedFamilies=new Set([...svg.querySelectorAll('text,tspan')].flatMap(node=>getComputedStyle(node).fontFamily.split(',').map(v=>v.trim().replaceAll('"','').replaceAll("'",'').toLowerCase())));
  const includedFamilies=new Set();
  async function rules(list,base){
    for(const rule of list){
      if(rule.type===5){
        const family=rule.style.getPropertyValue('font-family').replaceAll('"','').replaceAll("'",'').trim().toLowerCase();
        if(!usedFamilies.has(family))continue;
        let text=rule.cssText;
        for(const match of [...text.matchAll(/url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/g)]){
          try{text=text.replace(match[0],'url("'+await embed(match[2],base)+'")');}catch(error){warnings.add('Font '+family+': '+error.message);}
        }
        includedFamilies.add(family);fontRules.push(text);
      }else if(rule.cssRules)await rules(rule.cssRules,base);
    }
  }
  for(const sheet of document.styleSheets){try{await rules(sheet.cssRules,sheet.href||document.baseURI);}catch{warnings.add('A cross-origin stylesheet cannot be read; any font it supplies may need a local embeddable copy.');}}
  for(const font of document.fonts){const family=font.family.replaceAll('"','').replaceAll("'",'').toLowerCase();if(usedFamilies.has(family)&&!includedFamilies.has(family))warnings.add('Font '+font.family+' has no readable @font-face source; exported font substitution is possible.');}
  for(const node of svg.querySelectorAll('*')) {
    if(node.closest('[data-mf-media-preview]'))continue;
    if(node.localName==='foreignObject')warnings.add('Non-media foreignObject content depends on browser SVG-image support and may not rasterize.');
    const style=getComputedStyle(node);
    if(style.getPropertyValue('backdrop-filter')&&!['none',''].includes(style.getPropertyValue('backdrop-filter')))warnings.add('Backdrop filters cannot be guaranteed in standalone SVG frames.');
    if(style.transform.startsWith('matrix3d'))warnings.add('3D CSS transforms may render differently in SVG-image capture.');
  }
  return {images,fontCSS:fontRules.join('\n'),warnings:[...warnings]};
}
export function applyFrameResources(clone,resources) {
  if(!resources)return;
  for(const image of clone.querySelectorAll('image,feImage')) {
    const href=image.getAttribute('href')||image.getAttributeNS('http://www.w3.org/1999/xlink','href');
    if(!href||href.startsWith('#')||href.startsWith('data:'))continue;
    const value=resources.images.get(new URL(href,document.baseURI).href);
    if(value){image.setAttribute('href',value);image.removeAttributeNS('http://www.w3.org/1999/xlink','href');}
  }
  if(resources.fontCSS){const style=document.createElementNS('http://www.w3.org/2000/svg','style');style.textContent=resources.fontCSS;clone.prepend(style);}
}
