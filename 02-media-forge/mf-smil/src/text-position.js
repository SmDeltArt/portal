import {svgTextElements} from './svg-text-content.js';
let selection=null,handle=null;
const getElement=()=>selection&&svgTextElements(selection.layer.el)[selection.index];
export function selectedTextIndex(layer){return selection?.layer===layer?selection.index:-1;}
export function clearTextSelection(){selection=null;handle?.remove();handle=null;document.querySelectorAll('.text-caption-item.is-text-selected').forEach(n=>{n.classList.remove('is-text-selected');n.querySelector('.text-select-button')?.setAttribute('aria-pressed','false');});}
// Empty SVGLengthLists throw from getItem, so inspect their lengths first.
function position(el){return {x:el.x?.baseVal?.numberOfItems?el.x.baseVal.getItem(0).value:0,y:el.y?.baseVal?.numberOfItems?el.y.baseVal.getItem(0).value:0};}
function updatePosition(el,x,y){
  const old=position(el),dx=x-old.x,dy=y-old.y;
  el.setAttribute('x',x);el.setAttribute('y',y);
  el.querySelectorAll('tspan').forEach(span=>{for(const [key,delta] of [['x',dx],['y',dy]]){if(span.hasAttribute(key))span.setAttribute(key,String((parseFloat(span.getAttribute(key))||0)+delta));}});
}
export function refreshTextSelection(){
  if(!selection)return;
  document.querySelectorAll('[data-caption-layer]').forEach(item=>{
    const active=selection&&item.dataset.captionLayer===selection.layer.id&&Number(item.dataset.captionIndex)===selection.index;
    item.classList.toggle('is-text-selected',!!active);
    item.querySelector('.text-select-button')?.setAttribute('aria-pressed',String(!!active));
    const target=active&&getElement();if(!target)return;
    const p=position(target);item.querySelectorAll('[data-caption-position]').forEach(input=>{if(document.activeElement!==input)input.value=p[input.dataset.captionPosition].toFixed(1);});
    item.querySelector('.text-select-button')?.setAttribute('aria-pressed',String(!!active));
  });
  const el=getElement();
  if(!handle||!el?.isConnected){handle?.remove();handle=null;return;}
  const r=el.getBoundingClientRect();
  handle.hidden=!(r.width&&r.height)||getComputedStyle(el).visibility==='hidden'||getComputedStyle(selection.layer.el).display==='none';
  handle.style.left=(r.left+r.width/2-12)+'px';handle.style.top=(r.top-25)+'px';
}
export function selectCaption(layer,index,onChange){
  if(selection?.layer!==layer||selection.index!==index){handle?.remove();handle=null;}
  selection={layer,index,onChange};
  if(!handle){
    handle=document.createElement('button');handle.type='button';handle.className='caption-move-handle';handle.textContent='✥';handle.title='Drag selected text';handle.setAttribute('aria-label','Move selected text');document.body.append(handle);
    handle.onpointerdown=e=>{
      if(e.button!==0||selection.layer.locked)return;
      e.stopPropagation();e.preventDefault();
      const el=getElement(),matrix=el.getScreenCTM();if(!matrix)return;
      const inv=matrix.inverse(),start=new DOMPoint(e.clientX,e.clientY).matrixTransform(inv),p=position(el);
      handle.setPointerCapture(e.pointerId);
      handle.onpointermove=ev=>{const next=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(inv);updatePosition(el,p.x+next.x-start.x,p.y+next.y-start.y);selection.onChange();refreshTextSelection();};
      handle.onpointerup=handle.onpointercancel=()=>{handle.onpointermove=null;};
    };
  }
  refreshTextSelection();
}
export function addPositionControls(item,layer,index,onChange){
  item.dataset.captionLayer=layer.id;item.dataset.captionIndex=index;
  const row=document.createElement('div');row.className='caption-position-row';
  for(const key of ['x','y']){
    const label=document.createElement('label');label.textContent=key.toUpperCase();
    const input=document.createElement('input');input.type='number';input.step='.5';input.dataset.captionPosition=key;input.setAttribute('aria-label','Text '+key+' position');
    input.oninput=()=>{if(!Number.isFinite(input.valueAsNumber)||layer.locked)return;const el=svgTextElements(layer.el)[index];const p=position(el);p[key]=input.valueAsNumber;updatePosition(el,p.x,p.y);onChange();refreshTextSelection();};
    label.append(input);row.append(label);
  }
  item.append(row);queueMicrotask(refreshTextSelection);
}
window.addEventListener('artwork:changed',refreshTextSelection);
window.addEventListener('resize',refreshTextSelection);
window.addEventListener('scroll',refreshTextSelection,true);
