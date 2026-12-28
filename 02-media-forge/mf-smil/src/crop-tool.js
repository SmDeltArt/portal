import { cropBounds, cropFrame } from './crop-controls.js';
export function createCropTool(api) {
  function targets(layer) {
    const group=api.group();
    const list=group || api.selected(layer.id);
    return group?.some(l=>l.locked) ? [] : list.filter(l=>!l.locked);
  }
  function save(layer) {api.commit(layer);api.save(layer);}
  function refresh(layer) {api.overlay();updateInputs(layer);}
  function values(layer) {
    const c=cropBounds(layer), d=layer.data;
    return {x:(d.x||0)+c.x*(d.scaleX||1),y:(d.y||0)+c.y*(d.scaleY||1),width:c.width*(d.scaleX||1),height:c.height*(d.scaleY||1)};
  }
  function updateInputs(layer) {
    const v=values(layer);
    for(const [key,value] of Object.entries(v)) {
      const input=document.getElementById('crop-'+key);
      if(input && document.activeElement!==input) input.value=Math.round(value*100)/100;
    }
  }
  function inspector(body, layer) {
    const v=values(layer);
    for(const [key,label] of [['x','X'],['y','Y'],['width','W'],['height','H']]) {
      const row=document.createElement('label');row.className='tx-row';
      const name=document.createElement('span');name.className='ilbl';name.textContent=label;
      const input=document.createElement('input');input.type='number';input.className='tx-num';input.style.cssText='flex:1;width:100%;min-width:0';input.id='crop-'+key;input.step='1';input.value=Math.round(v[key]*100)/100;
      input.title='Crop '+label+' (px; does not scale artwork)';
      if(key==='width'||key==='height')input.min='1';
      input.oninput=()=>{
        if(input.value.trim()==='' || !Number.isFinite(input.valueAsNumber))return;
        const delta=input.valueAsNumber-values(layer)[key];
        for(const target of targets(layer)) {
          const c=cropBounds(target), scale=(key==='x'||key==='width')?(target.data.scaleX||1):(target.data.scaleY||1);
          c[key]+=delta/scale;
          if(c.width* (target.data.scaleX||1)<1 || c.height*(target.data.scaleY||1)<1)continue;
          target.data.crop=c;save(target);
        }
        refresh(layer);
      };
      input.onblur=()=>updateInputs(layer);
      row.append(name,input);body.append(row);
    }
    const reset=document.createElement('button');reset.className='insp-apply-btn';reset.style.cssText='width:100%;margin-top:6px';reset.textContent='↺ Reset crop';
    reset.onclick=()=>{for(const target of targets(layer)){target.data.crop=null;save(target);}refresh(layer);};
    body.append(reset);
  }
  function drag(e, layer, pos, frame) {
    if(layer.locked)return;
    const list=targets(layer);if(!list.length)return;
    e.preventDefault();e.stopPropagation();
    const mx=e.clientX,my=e.clientY,s=api.scale();
    const starts=list.map(target=>{
      let inverse;
      try {inverse=target.el.getScreenCTM().inverse();}catch{}
      return {target,c:cropBounds(target),inverse};
    });
    let active=false;
    function move(event) {
      if(!active && Math.hypot(event.clientX-mx,event.clientY-my)<3)return;
      if(!active){active=true;api.invalidate(list);}
      const dx=event.clientX-mx,dy=event.clientY-my;
      if(frame) {
        const next=cropFrame(frame,pos,dx/s,dy/s);
        // Apply the shared crop rectangle to every selected layer without moving it.
        for(const {target,c} of starts) {
          const d=target.data,sx=d.scaleX||1,sy=d.scaleY||1;
          const left=Math.max((d.x||0)+c.x*sx,next.x),top=Math.max((d.y||0)+c.y*sy,next.y);
          const right=Math.min((d.x||0)+(c.x+c.width)*sx,next.x+next.width),bottom=Math.min((d.y||0)+(c.y+c.height)*sy,next.y+next.height);
          target.data.crop={x:(left-(d.x||0))/sx,y:(top-(d.y||0))/sy,width:Math.max(0,(right-left)/sx),height:Math.max(0,(bottom-top)/sy)};
          save(target);
        }
      } else {
        for(const {target,c,inverse:m} of starts) {
          const lx=m?m.a*dx+m.c*dy:dx/s/(target.data.scaleX||1);
          const ly=m?m.b*dx+m.d*dy:dy/s/(target.data.scaleY||1);
          target.data.crop=cropFrame(c,pos,lx,ly);save(target);
        }
      }
      refresh(layer);
    }
    function up() {
      document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',up);
      if(active)api.finished();
    }
    document.addEventListener('pointermove',move);document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up);
  }
  return {inspector,drag,updateInputs};
}
