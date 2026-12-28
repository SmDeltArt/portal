const scopes = node => { const result=[]; for(let n=node;n;n=n.parentElement) if(n.localName==='svg'||n.localName==='symbol') result.push(n); return result; };
// Repair duplicate resources in the closest authoring viewport/symbol, rather
// than binding every paint to the first same-named gradient in the document.
export function repairSmartIds(svg) {
  const nodes=[svg,...svg.querySelectorAll('*')], groups=new Map(), replacements=new Map();
  const used=new Set(nodes.map(n=>n.id).filter(Boolean));
  for(const node of nodes) if(node.id) { const items=groups.get(node.id)||[];items.push(node);groups.set(node.id,items); }
  let repaired=0;
  for(const [id,items] of groups) if(items.length>1) items.forEach((node,i)=>{
    if(!i)return;let next=id+'-si-'+i;while(used.has(next))next+='x';used.add(next);replacements.set(node,next);repaired++;
  });
  function resolve(node,id) {
    const candidates=groups.get(id);if(!candidates)return id;
    for(const scope of scopes(node)) {
      const found=candidates.find(candidate=>scopes(candidate)[0]===scope);
      if(found)return replacements.get(found)||id;
    }
    return replacements.get(candidates[0])||id;
  }
  const urls=(node,value)=>value.replace(/url\(\s*(['"]?)#([^)'"\s]+)\1\s*\)/g,(_,q,id)=>'url(#'+resolve(node,id)+')');
  for(const node of nodes) {
    for(const a of [...node.attributes]) {
      let value=urls(node,a.value);
      if(a.localName==='href'&&value.startsWith('#'))value='#'+resolve(node,value.slice(1));
      if(['aria-labelledby','aria-describedby'].includes(a.name))value=value.split(/\s+/).map(id=>resolve(node,id)).join(' ');
      if(['begin','end','data-mf-speed-end','data-mf-original-begin','data-mf-transition-source-begin','data-mf-paint-source-begin'].includes(a.name)) value=value.split(';').map(part=>{
        for(const id of groups.keys())if(part.trim().startsWith(id+'.'))return part.replace(id+'.',resolve(node,id)+'.');return part;
      }).join(';');
      if(a.name==='id')value=replacements.get(node)||value;
      if(value!==a.value){if(a.namespaceURI)node.setAttributeNS(a.namespaceURI,a.name,value);else node.setAttribute(a.name,value);}
    }
    if(node.localName==='style')node.textContent=urls(node,node.textContent).replace(/([^{}]+)\{/g,(all,selector)=>selector.replace(/#([a-zA-Z_][\w-]*)/g,(text,id)=>groups.has(id)?'#'+resolve(node,id):text)+'{');
  }
  if([...groups.values()].some(items=>items.length>1&&new Set(items.map(node=>scopes(node)[0])).size<items.length))svg.setAttribute('data-mf-import-warning','Duplicate IDs in the same viewport are ambiguous; references retain the first authored match. Inspect the affected resources.');
  return repaired;
}
export function sourceRoot(svg) { return [...svg.children].find(node=>node.id==='root-wrapper'||node.hasAttribute('data-mf-source-root')) || svg; }
const ignored=new Set(['defs','style','title','desc','metadata','animate','animateColor','animateTransform','animateMotion','set','symbol','linearGradient','radialGradient','pattern','clipPath','mask','filter','marker','view']);
export const artworkChildren=node=>[...node.children].filter(child=>!ignored.has(child.localName));

// Split only canvas-sized nested viewports. Keep their attributes, defs, CSS
// and authored ancestry around every extracted item. Small icons/symbols and
// anything ambiguous stay embedded, in their original painter order.
export function extractSmartArtwork(svg, { deeper = false } = {}) {
  const result=[], root=sourceRoot(svg);
  if(root!==svg&&(['opacity','filter','mask'].some(attr=>root.hasAttribute(attr))||/opacity|filter|mix-blend-mode|isolation/.test(root.getAttribute('style')||''))) throw new Error('Shared root compositing kept embedded');
  function visit(node,ancestors,depth) {
    const vb=svg.getAttribute('viewBox');
    const fullCanvas=node.localName==='svg' && (node.getAttribute('viewBox')||'').trim()===vb &&
      (parseFloat(node.getAttribute('x')||0)===0) && (parseFloat(node.getAttribute('y')||0)===0) &&
      (!node.hasAttribute('width')||parseFloat(node.getAttribute('width'))===parseFloat(svg.getAttribute('width'))) &&
      (!node.hasAttribute('height')||parseFloat(node.getAttribute('height'))===parseFloat(svg.getAttribute('height')));
    const composited=node.hasAttribute('filter')||node.hasAttribute('mask')||node.hasAttribute('opacity')||/opacity|filter|mix-blend-mode|isolation/.test(node.getAttribute('style')||'')||[...node.children].some(child=>['animate','animateTransform','animateMotion','set'].includes(child.localName));
    const group=node.localName==='g', children=artworkChildren(node);
    const neutral=group&&!node.id&&!node.hasAttribute('aria-label')&&!node.hasAttribute('data-name')&&!node.querySelector(':scope > title');
    if((fullCanvas&&children.some(child=>['g','svg'].includes(child.localName))||(neutral||deeper&&group&&depth===0)&&children.every(child=>['g','svg'].includes(child.localName)))&&!composited&&depth<8&&children.length) {
      if(node.id&&[...svg.querySelectorAll('style')].some(style=>style.textContent.includes('#'+node.id)))throw new Error('Ancestor ID styling requires the shared composition: '+node.id);
      for(const child of artworkChildren(node))visit(child,[...ancestors,node],depth+1);
      return;
    }
    if(!node.children.length&&!node.textContent.trim()&&node.localName==='g'&&!node.id)return;
    let copy=node.cloneNode(true);
    for(const ancestor of [...ancestors].reverse()) {
      const shell=ancestor.cloneNode(false);shell.removeAttribute('id');
      if(ancestor.id&&!shell.hasAttribute('data-name'))shell.setAttribute('data-name',ancestor.id);
      // Resources/accessibility IDs are mounted once by smartResourceMarkup,
      // not duplicated into every layer shell.
      shell.append(copy);copy=shell;
    }
    if (!copy.hasAttribute('data-mf-smart-layer')) { const shell=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');shell.setAttribute('data-mf-smart-layer','true');shell.append(copy);copy=shell; }
    result.push({el:copy,source:node,ancestors,embedded:!['g','rect','path','circle','ellipse','line','polyline','polygon','text','image'].includes(node.localName)||!!node.querySelector('svg,use,foreignObject,switch')||node.hasAttribute('data-mf-css-fallback')||!!node.querySelector('[data-mf-css-fallback]')});
  }
  for(const child of artworkChildren(root))visit(child,[],0);
  return result;
}
