import {svgCssRules,cssWords} from './svg-css.js';
const animations='animate,animateTransform,animateMotion,animateColor,set';
const resources='linearGradient,radialGradient,pattern,filter,mask,clipPath,marker,symbol';
export function referencedSvgIds(value){
  const ids=[...String(value||'').matchAll(/url\(\s*['"]?[^#)]*#([^)'"\s]+)/g)].map(m=>m[1]);
  for(const part of String(value||'').split(';')){const m=part.trim().match(/^([^\s;]+)\.(?:begin|end|repeat\(\d+\))(?:\s*[+-].*)?$/);if(m)ids.push(m[1]);}
  return ids;
}
function matchesLive(root,selector,live){
  try{const query=selector.replace(/:(hover|active|focus-visible|focus-within|focus|visited|link)\b/g,'');return (root.matches(query)&&live.has(root))||[...root.querySelectorAll(query)].some(node=>live.has(node));}catch{return true;}
}
// Mutate an EXPORT/ANALYSIS CLONE only. Source metadata is not active artwork.
export function cleanSvgResources(root){
  const all=[root,...root.querySelectorAll('*')],byId=new Map(all.filter(n=>n.id).map(n=>[n.id,n]));
  const candidates=new Set([...root.querySelectorAll(resources),...root.querySelectorAll('defs > *')].filter(n=>!['style','metadata','title','desc','defs'].includes(n.localName)));
  const styles=[...root.querySelectorAll('style')].map(node=>({node,...svgCssRules(node.textContent)}));
  const winners=new Map();
  function keyframeWinners(rules,context=''){for(const rule of rules){if(rule.type===7)winners.set(context+'|'+rule.name,rule);else if(rule.cssRules)keyframeWinners([...rule.cssRules],context+rule.cssText.slice(0,rule.cssText.indexOf('{')));}}
  styles.forEach(item=>keyframeWinners(item.rules));
  const live=new Set(),keptRules=new Set(),names=new Set(),words=new Set(),customValues=new Map(),pending=[];
  function mark(node){if(!node||live.has(node))return;live.add(node);pending.push(node);for(const child of node.children)if(!candidates.has(child)&&!['style','metadata'].includes(child.localName))mark(child);}
  function dependency(id){const node=byId.get(id);if(!node)return;const parents=[];for(let p=node;p&&p!==root;p=p.parentElement)if(candidates.has(p))parents.unshift(p);for(const parent of parents)mark(parent);mark(node);}
  function text(value){for(const id of referencedSvgIds(value))dependency(id);for(const word of cssWords(value))words.add(word);}
  function declarations(style){if(!style)return;text(style.cssText);const animation=style.getPropertyValue('animation-name')||style.getPropertyValue('animation');cssWords(animation).forEach(name=>names.add(name));for(const name of [...style])if(name.startsWith('--')){if(!customValues.has(name))customValues.set(name,new Set());customValues.get(name).add(style.getPropertyValue(name));}}
  function nodeRefs(node){
    declarations(node.style);
    if(/^(?:xlink:)?href$/.test(node.getAttribute('attributeName')||''))for(const name of ['values','from','to','by'])for(const value of (node.getAttribute(name)||'').split(';'))if(value.trim().startsWith('#'))dependency(value.trim().slice(1));
    for(const attr of node.attributes){text(attr.value);if(attr.localName==='href'&&attr.value.startsWith('#'))dependency(attr.value.slice(1));if(['aria-labelledby','aria-describedby'].includes(attr.name))attr.value.split(/\s+/).forEach(dependency);}
  }
  mark(root);
  let changed=true;
  function useRules(rules,context=''){
    for(const rule of rules){
      if(rule.type===7){if(winners.get(context+'|'+rule.name)===rule&&names.has(rule.name)&&!keptRules.has(rule)){keptRules.add(rule);text(rule.cssText);changed=true;}continue;}
      if(rule.selectorText){if(matchesLive(root,rule.selectorText,live)&&!keptRules.has(rule)){keptRules.add(rule);declarations(rule.style);changed=true;}}
      else if(rule.cssRules)useRules([...rule.cssRules],context+rule.cssText.slice(0,rule.cssText.indexOf('{')));
      else if(rule.type===5){const family=cssWords(rule.style.getPropertyValue('font-family'));if(family.some(word=>words.has(word))&&!keptRules.has(rule)){keptRules.add(rule);text(rule.cssText);changed=true;}}
      else if(rule.type===3||rule.cssText.startsWith('@namespace')){keptRules.add(rule);root.setAttribute('data-mf-export-warning','External or opaque CSS retained conservatively');}
      else if(rule.cssText.startsWith('@property')&&words.has(rule.name))keptRules.add(rule);
    }
  }
  // Reach a dependency fixed point, including definitions referenced by CSS,
  // keyframes, syncbase clocks, href chains, masks, patterns and custom paints.
  let passes=0;
  while(changed&&passes++<all.length+styles.length+32){
    changed=false;while(pending.length){nodeRefs(pending.shift());changed=true;}
    for(const item of styles)if(!item.opaque)useRules(item.rules);
    for(const [variable,values] of customValues)if(names.has(variable))for(const value of values)for(const name of cssWords(value))if(!names.has(name)){names.add(name);changed=true;}
    // Animation elements in defs with an explicit live target are not orphans.
    for(const animation of root.querySelectorAll(animations))if(!live.has(animation)){
      const href=animation.getAttribute('href')||animation.getAttributeNS('http://www.w3.org/1999/xlink','href');
      if(href?.startsWith('#')&&live.has(byId.get(href.slice(1)))){dependency(animation.id);mark(animation);for(let p=animation.parentElement;p&&p!==root;p=p.parentElement)if(candidates.has(p))mark(p);changed=true;}
    }
  }
  const opaque=styles.some(item=>item.opaque||item.rules.some(rule=>rule.type===3));
  if(opaque){root.setAttribute('data-mf-export-warning','Opaque/external CSS retained with its resources; exact pruning is unsafe');return root;}
  for(const node of candidates)if(!live.has(node))node.remove();
  const seenRules=new Set();
  function output(rules,context=''){
    const result=[];
    for(let i=rules.length-1;i>=0;i--){const rule=rules[i];let value='';
      // Modern Chromium exposes cssRules on ordinary CSSStyleRule too (CSS
      // nesting). An empty child list does not make its declarations empty.
      if(rule.cssRules&&rule.type!==7&&!rule.selectorText){const children=output([...rule.cssRules],context+rule.cssText.slice(0,rule.cssText.indexOf('{')));if(children)value=rule.cssText.slice(0,rule.cssText.indexOf('{')+1)+children+'}';}
      else if(keptRules.has(rule))value=rule.cssText;
      if(!value)continue;const key=context+'|'+value;if(seenRules.has(key))continue;seenRules.add(key);result.unshift(value);
    }return result.join('\n');
  }
  for(let i=styles.length-1;i>=0;i--){const item=styles[i];if(item.opaque)continue;const css=output(item.rules);if(css.trim())item.node.textContent=css;else item.node.remove();}
  // Conservative static-resource dedup: same parent, no animated/ID-bearing
  // descendants, no ID selector or clock references that distinguish identity.
  const signature=new Map(),aliases=new Map(),css=[...root.querySelectorAll('style')].map(n=>n.textContent).join('\n');
  for(const node of [...candidates].filter(n=>n.isConnected||root.contains(n))){
    if(!node.id||node.querySelector('[id],'+animations)||css.includes('#'+node.id))continue;
    if(all.some(other=>other!==node&&[...other.attributes].some(a=>a.value.includes(node.id+'.'))))continue;
    const copy=node.cloneNode(true);copy.removeAttribute('id');const key=new XMLSerializer().serializeToString(copy);
    const previous=signature.get(key);if(previous&&previous.parentElement===node.parentElement){aliases.set(node.id,previous.id);node.remove();}else signature.set(key,node);
  }
  if(aliases.size)for(const node of [root,...root.querySelectorAll('*')]){
    for(const attr of [...node.attributes]){let value=attr.value.replace(/url\(\s*(['"]?)([^)]*?)\1\s*\)/g,(all,q,ref)=>{const id=ref.slice(ref.lastIndexOf('#')+1);return aliases.has(id)?'url(#'+aliases.get(id)+')':all;});if(attr.localName==='href'&&value.startsWith('#'))value='#'+(aliases.get(value.slice(1))||value.slice(1));if(value!==attr.value)node.setAttributeNS(attr.namespaceURI,attr.name,value);}
    if(node.localName==='style')for(const [from,to] of aliases)node.textContent=node.textContent.split('#'+from+')').join('#'+to+')');
  }
  for(const defs of root.querySelectorAll('defs'))if(!defs.children.length)defs.remove();
  return root;
}
export function normalizeSvgDimensions(root,{width,height,bounds,projectWidth,projectHeight,kind='canvas'}={}){
  const vb=(root.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
  width=Number(width)||Number.parseFloat(root.getAttribute('width'))||vb[2]||1;height=Number(height)||Number.parseFloat(root.getAttribute('height'))||vb[3]||1;
  for(const node of [root,...root.querySelectorAll('*')])for(const attr of [...node.attributes])if(/^data-mf-(resolution|export-kind|asset-width|asset-height|project-width|project-height)/.test(attr.name))node.removeAttribute(attr.name);
  root.setAttribute('width',width);root.setAttribute('height',height);
  root.setAttribute('viewBox',bounds?[bounds.x,bounds.y,bounds.width,bounds.height].join(' '):kind==='canvas'?[0,0,Number(projectWidth)||vb[2]||width,Number(projectHeight)||vb[3]||height].join(' '):vb.length===4?vb.join(' '):[0,0,width,height].join(' '));
  root.setAttribute('preserveAspectRatio','xMidYMid meet');
  for(const property of ['width','height','max-width','max-height'])root.style.removeProperty(property);
  root.setAttribute('data-mf-export-kind',kind);root.setAttribute('data-mf-asset-width',width);root.setAttribute('data-mf-asset-height',height);
  root.setAttribute('data-mf-project-width',Number(projectWidth)||vb[2]||width);root.setAttribute('data-mf-project-height',Number(projectHeight)||vb[3]||height);
  return root;
}
export function prepareSvgExport(source,settings={}){const clone=source.cloneNode(true);normalizeSvgDimensions(clone,settings);return cleanSvgResources(clone);}
