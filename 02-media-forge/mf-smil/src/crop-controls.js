const NS = 'http://www.w3.org/2000/svg';
// Crops are local coordinates: transforms/animations and original pixels stay intact.
export function cropBounds(layer) {
  if (layer.data.crop) return { ...layer.data.crop };
  const b = layer.el.getBBox();
  return {x:b.x,y:b.y,width:Math.max(1,b.width),height:Math.max(1,b.height)};
}
export function cropFrame(frame, pos, dx, dy, min = 1) {
  let {x,y,width,height}=frame;
  if(pos.includes('l')) { const d=Math.min(dx,width-min);x+=d;width-=d; }
  if(pos.includes('r')) width=Math.max(min,width+dx);
  if(pos.includes('t')) { const d=Math.min(dy,height-min);y+=d;height-=d; }
  if(pos.includes('b')) height=Math.max(min,height+dy);
  return {x,y,width,height};
}
export function applyCrop(el, data) {
  let shell=[...el.children].find(n=>n.hasAttribute('data-mf-crop-shell'));
  let defs=[...el.children].find(n=>n.hasAttribute('data-mf-crop-defs'));
  // A standalone SVG carries its crop with the artwork, even without a project manifest.
  if (data.crop === undefined && shell) {
    try { const c=JSON.parse(shell.getAttribute('data-mf-crop-shell'));
      if(c && ['x','y','width','height'].every(k=>Number.isFinite(c[k]))) data.crop={...c};
    } catch {}
  }
  if (!data.crop) {
    if(shell) shell.replaceWith(...shell.childNodes);
    defs?.remove();return;
  }
  if(!shell) {
    shell=el.ownerDocument.createElementNS(NS,'g');shell.setAttribute('data-mf-crop-shell','');
    // Keep direct SMIL targeting the editable layer on that layer.
    for(const node of [...el.childNodes]) {
      if(node.nodeType===1 && ['animate','animateTransform','animateMotion','animateColor','set'].includes(node.localName)) continue;
      shell.append(node);
    }
    el.append(shell);
  }
  if(!defs) {
    defs=el.ownerDocument.createElementNS(NS,'defs');defs.setAttribute('data-mf-crop-defs','');
    const clip=el.ownerDocument.createElementNS(NS,'clipPath');clip.id='mf-crop-'+crypto.randomUUID();clip.setAttribute('clipPathUnits','userSpaceOnUse');
    clip.append(el.ownerDocument.createElementNS(NS,'path'));defs.append(clip);el.prepend(defs);
  }
  shell.setAttribute('data-mf-crop-shell',JSON.stringify(data.crop));
  const clip=defs.firstElementChild, {x,y,width:w,height:h}=data.crop;
  clip.firstElementChild.setAttribute('d','M '+x+' '+y+' h '+w+' v '+h+' h '+(-w)+' Z');
  shell.setAttribute('clip-path','url(#'+clip.id+')');
}
export function applyVideoCrop(video, canvas, data, frame) {
  const c=data.crop;
  const clip=c && frame ? 'inset('+[(c.y-frame.y)/frame.height*100,(frame.x+frame.width-c.x-c.width)/frame.width*100,(frame.y+frame.height-c.y-c.height)/frame.height*100,(c.x-frame.x)/frame.width*100].map(v=>v+'%').join(' ')+')' : '';
  if(video)video.style.clipPath=clip;
  if(canvas)canvas.style.clipPath=clip;
}
export function cropCanvas(context,layer) {
  const c=layer.data?.crop;
  if(c){context.beginPath();context.rect(c.x,c.y,c.width,c.height);context.clip();}
}
