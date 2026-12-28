const leaves='path,rect,circle,ellipse,line,polyline,polygon,text,tspan,textPath,use';
const scopes=leaves+',g,svg,a,image';
const excluded='defs,clipPath,mask,filter,marker,pattern,symbol,[data-mf-media-preview]';
export function paintableNodes(root) {return [root,...(root?.querySelectorAll(leaves)||[])].filter(n=>n?.matches?.(leaves)&&!n.closest(excluded));}
export function paintScopes(layer) {
  const root=layer.el;
  return [root,...root.querySelectorAll(scopes)].filter(n=>n.matches(scopes)&&!n.closest(excluded));
}
export function scopedPaintTargets(root) {
  return [...new Set([root,...paintableNodes(root)])].filter(n=>!n.closest(excluded));
}
export function scopePaintSettings(layer,target,legacy=[]) {
  try {const saved=JSON.parse(target.getAttribute('data-mf-target-paint'));if(saved)return saved;}catch{}
  return structuredClone(layer.paintSettings?.targetPaints?.[legacy.indexOf(target)]||{});
}
export function paintScopeKey(layer,target) {
  let key=target.getAttribute('data-mf-paint-key');
  if(!key){key=crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);target.setAttribute('data-mf-paint-key',key);}
  return layer.id+'-scope-'+key;
}
export function setScopeEffect(target,attr,effect) {
  target.setAttribute('data-mf-'+attr+'-effect',JSON.stringify(effect));
  Array.from(target.children||[]).filter(n=>['animate','animateColor','set'].includes(n.localName)&&n.getAttribute('attributeName')===attr&&!n.hasAttribute('data-mf-paint-effect')).forEach(animation=>{
    if(effect.type==='existing'){
      if(animation.hasAttribute('data-mf-paint-muted'))animation.setAttribute('begin',animation.getAttribute('data-mf-paint-source-begin')||'0s');
      animation.removeAttribute('data-mf-paint-muted');
    }else{
      if(!animation.hasAttribute('data-mf-paint-source-begin'))animation.setAttribute('data-mf-paint-source-begin',animation.getAttribute('begin')||'0s');
      animation.setAttribute('data-mf-paint-muted',attr);animation.setAttribute('begin','indefinite');
    }
  });
}
export function effectOwner(target,attr,boundary) {
  for(let n=target;n;n=n.parentElement){
    if(n.hasAttribute('data-mf-'+attr+'-effect'))return n;
    if(boundary?n===boundary:n.localName==='svg')break;
  }
  return null;
}
