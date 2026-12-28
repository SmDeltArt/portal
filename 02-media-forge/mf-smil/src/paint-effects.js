const NS='http://www.w3.org/2000/svg';
const marker='data-mf-paint-effect';
const clock=value=>{const m=String(value||'').match(/^([.\d]+)(ms|s)?$/);return m?Number(m[1])*(m[2]==='ms'?.001:1):1;};
export function readPaintEffect(svg,target,attr,gradientNode) {
  let color=null;
  const rendered=gradientNode?.querySelector('['+marker+'="'+attr+'"]')||Array.from(target?.children||[]).find(n=>n.getAttribute(marker)===attr);
  const placement=rendered?{startTime:clock(rendered.getAttribute('begin')),...(rendered.hasAttribute('end')?{endTime:clock(rendered.getAttribute('end'))}:{})}:{};
  for(let node=target;node;node=node.parentElement){
    let stored;try{stored=JSON.parse(node.getAttribute('data-mf-'+attr+'-effect'));}catch{}
    if(stored)return {...stored,...placement,inherited:node!==target,sourceLabel:node.id||node.localName};
    color ||= Array.from(node.children||[]).find(n=>['animate','animateColor','set'].includes(n.localName)&&n.getAttribute('attributeName')===attr&&!n.hasAttribute(marker));
    if(node.localName==='svg'&&!node.parentElement?.ownerSVGElement)break;
  }
  const motion=gradientNode?.querySelector('animateTransform[attributeName="gradientTransform"]');
  const animation=motion||color;
  if(!animation)return {type:'none',duration:1,repeat:'indefinite',angle:90,amount:50,color:'#ffffff',alpha:1};
  const vals=(color?.getAttribute('values')||'').split(';');
  return {type:'existing',detected:motion?'Gradient motion':'Color animation',duration:clock(animation.getAttribute('dur')),repeat:animation.getAttribute('repeatCount')||'1',angle:90,amount:50,color:color?.getAttribute('to')||vals[1]||'#ffffff',alpha:1,inherited:!!color&&color.parentElement!==target,sourceLabel:animation.parentElement?.id||animation.parentElement?.localName};
}
export function applyPaintEffect(svg,target,attr,effect,range={startTime:0},{persist=true,namespace=''}={}) {
  range ||= {startTime:0};
  if(!target)return;
  const explicit=!!effect;
  if(effect&&persist)target.setAttribute('data-mf-'+attr+'-effect',JSON.stringify(effect));
  else if(!effect){try{effect=JSON.parse(target.getAttribute('data-mf-'+attr+'-effect'));}catch{}}
  if(!effect)return;
  Array.from(target.children).filter(n=>n.getAttribute(marker)===attr).forEach(n=>n.remove());
  let value=target.style.getPropertyValue(attr)||target.getAttribute(attr)||target.getAttribute('data-mf-effect-base-'+attr)||getComputedStyle(target).getPropertyValue(attr)||'#ffffff';
  let id=value.match(/url\([^#]*#([^) '";]+)/)?.[1];
  if(effect.type==='existing'&&id?.startsWith('mf-effect-gradient-')){const base=target.getAttribute('data-mf-effect-base-'+attr);if(base){value=base;id=value.match(/url\([^#]*#([^) '";]+)/)?.[1];target.setAttribute(attr,value);target.style.setProperty(attr,value);}}
  let gradient=id&&svg.getElementById(id);
  if(gradient&&(['rotate','drift'].includes(effect.type)||(effect.type==='none'&&gradient.querySelector('animateTransform[attributeName="gradientTransform"]')))){
    let key=target.getAttribute('data-mf-effect-key');
    if(!key){key=crypto.randomUUID();target.setAttribute('data-mf-effect-key',key);}
    const localId='mf-effect-gradient-'+namespace.replace(/[^a-zA-Z0-9_-]/g,'-')+'-'+key+'-'+attr;
    if(id!==localId){
      target.setAttribute('data-mf-effect-base-'+attr,value);
      const clone=gradient.cloneNode(true);clone.id=localId;clone.setAttribute('data-mf-effect-owner',namespace);clone.querySelectorAll('['+marker+']').forEach(n=>n.remove());
      const sourceRoot=target.closest('svg[data-mf-source-clock]');
      const previous=svg.getElementById(localId);
      if(sourceRoot){previous?.remove();let defs=[...sourceRoot.children].find(node=>node.localName==='defs');if(!defs){defs=document.createElementNS(NS,'defs');sourceRoot.prepend(defs);}defs.append(clone);}
      else if(previous)previous.replaceWith(clone);else (svg.querySelector('defs')||svg).append(clone);
      value='url(#'+localId+')';target.setAttribute(attr,value);target.style.setProperty(attr,value);gradient=clone;id=localId;
    }
  }
  if(!target.hasAttribute('data-mf-effect-base-'+attr))target.setAttribute('data-mf-effect-base-'+attr,value);
  if(gradient?.getAttribute('data-mf-effect-owner')===namespace)gradient.querySelectorAll('['+marker+']').forEach(n=>n.remove());
  if(effect.type==='existing'){
    Array.from(target.children).filter(a=>a.getAttribute('data-mf-paint-muted')===attr).forEach(a=>{a.setAttribute('begin',a.getAttribute('data-mf-paint-source-begin')||'0s');a.removeAttribute('data-mf-paint-muted');});return;
  }
  if(explicit) {
    Array.from(target.children).filter(a=>['animate','animateColor','set'].includes(a.localName)&&a.getAttribute('attributeName')===attr&&!a.hasAttribute(marker)).forEach(a=>{if(!a.hasAttribute('data-mf-paint-source-begin'))a.setAttribute('data-mf-paint-source-begin',a.getAttribute('begin')||'0s');a.setAttribute('data-mf-paint-muted',attr);a.setAttribute('begin','indefinite');});
    if(['rotate','drift','none'].includes(effect.type))gradient?.querySelectorAll('animateTransform[attributeName="gradientTransform"]').forEach(a=>a.remove());
  }
  if(effect.type==='none')return;
  // Do not turn a solid-color effect into gradient motion, or vice versa.
  if((gradient&&['flash','swap'].includes(effect.type))||(!gradient&&['rotate','drift'].includes(effect.type)))return;
  const props={...(Number.isFinite(range.endTime)?{end:range.endTime+'s'}:{}),begin:(Number(range.startTime)||0)+'s',dur:Math.max(.05,Number(effect.duration)||1)+'s',repeatCount:effect.repeat==='indefinite'||(Number.isFinite(Number(effect.repeat))&&Number(effect.repeat)>0)?effect.repeat:'1',fill:'remove'};
  const n=document.createElementNS(NS,gradient&&['rotate','drift'].includes(effect.type)?'animateTransform':'animate');
  n.setAttribute(marker,attr);
  const angle=Number(effect.angle)||0,amount=Math.max(0,Math.min(100,Number.isFinite(Number(effect.amount))?Number(effect.amount):50))/100;
  if(gradient&&['rotate','drift'].includes(effect.type)) {
    // Explicitly replacing an existing gradient motion must not stack it twice.
    gradient.querySelectorAll('animateTransform[attributeName="gradientTransform"]').forEach(a=>a.remove());
    Object.assign(props,{attributeName:'gradientTransform',additive:'sum'});
    let box={x:0,y:0,width:100,height:100};try{box=target.getBBox();}catch{}
    const userSpace=gradient.getAttribute('gradientUnits')==='userSpaceOnUse';
    const cx=userSpace?box.x+box.width/2:.5,cy=userSpace?box.y+box.height/2:.5;
    const travel=userSpace?Math.max(1,Math.max(box.width,box.height))*.5:1;
    if(effect.type==='rotate')Object.assign(props,{type:'rotate',values:'0 '+cx+' '+cy+';'+(angle||360)+' '+cx+' '+cy+';0 '+cx+' '+cy});
    else{const rad=angle*Math.PI/180,dx=Math.sin(rad)*amount*travel,dy=-Math.cos(rad)*amount*travel;Object.assign(props,{type:'translate',values:[[-dx,-dy],[dx,dy],[-dx,-dy]].map(v=>v.join(' ')).join(';')});}
    gradient.append(n);
  }else if(['flash','swap'].includes(effect.type)) {
    Array.from(target.children).filter(a=>['animate','animateColor','set'].includes(a.localName)&&a.getAttribute('attributeName')===attr&&!a.hasAttribute(marker)).forEach(a=>{if(!a.hasAttribute('data-mf-paint-source-begin'))a.setAttribute('data-mf-paint-source-begin',a.getAttribute('begin')||'0s');a.setAttribute('data-mf-paint-muted',attr);a.setAttribute('begin','indefinite');});
    const rgb=String(effect.color||'#ffffff').match(/^#([0-9a-f]{6})$/i)?.[1]||'ffffff';
    const accent='rgba('+[0,2,4].map(i=>parseInt(rgb.slice(i,i+2),16)).join(',')+','+Math.max(0,Math.min(1,Number(effect.alpha??1)))+')';
    Object.assign(props,{attributeName:attr,values:effect.type==='flash'?[value,accent,value,value].join(';'):[value,accent,value].join(';')});
    if(effect.type==='flash')Object.assign(props,{keyTimes:'0;0.1;0.25;1',calcMode:'discrete'});
    else if(gradient)props.calcMode='discrete';
    target.append(n);
  } else return;
  Object.entries(props).forEach(([k,v])=>n.setAttribute(k,v));
}
