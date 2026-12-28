import {svgTextElements} from './svg-text-content.js';
function ensureCaptionContainer(layer) {
  if(layer.el.localName!=='text')return;
  const text=layer.el,group=document.createElementNS(text.namespaceURI,'g');
  group.id=text.id; text.id=group.id+'-text';
  for(const attr of ['transform','opacity','display']) {if(text.hasAttribute(attr)){group.setAttribute(attr,text.getAttribute(attr));text.removeAttribute(attr);}}
  for(const key of ['transform','opacity','display']) {if(text.style.getPropertyValue(key)){group.style.setProperty(key,text.style.getPropertyValue(key));text.style.removeProperty(key);}}
  text.replaceWith(group);group.append(text);layer.el=group;
}
export function appendCaption(layer,{width,height}) {
  ensureCaptionContainer(layer);
  const NS='http://www.w3.org/2000/svg';
  const text=document.createElementNS(NS,'text');
  const count=svgTextElements(layer.el).length;
  text.id='caption-'+Date.now().toString(36)+'-'+count;
  Object.entries({x:width/2,y:height*.82,'text-anchor':'middle','font-family':'Arial, sans-serif','font-size':Math.max(20,Math.round(height*.045)),'font-weight':700,fill:'#ffffff'}).forEach(([k,v])=>text.setAttribute(k,v));
  text.textContent='Caption';layer.el.append(text);
  return svgTextElements(layer.el).indexOf(text);
}
export function removeCaption(layer,index){
  ensureCaptionContainer(layer);
  const target=svgTextElements(layer.el)[index];if(!target)return false;
  const shapes=[...layer.el.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon,text')];
  const removed=shapes.indexOf(target),paints=layer.paintSettings?.targetPaints;
  if(paints){const next={};Object.entries(paints).forEach(([key,value])=>{const n=Number(key);if(n!==removed)next[n>removed?n-1:n]=value;});layer.paintSettings.targetPaints=next;}
  target.remove();layer.textProps=undefined;return true;
}
