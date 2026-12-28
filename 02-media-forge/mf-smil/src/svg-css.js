// Native CSSOM parsing, in an inert document (no external dependencies).
export function svgCssRules(text) {
  const doc=document.implementation.createHTMLDocument('');const style=doc.createElement('style');style.textContent=text;doc.head.append(style);
  try{return {rules:[...style.sheet.cssRules],opaque:!!text.trim()&&!style.sheet.cssRules.length};}catch{return {rules:[],opaque:true};}
}
export const cssWords=value=>String(value||'').match(/[-_a-zA-Z][-_a-zA-Z0-9]*/g)||[];
export function walkCss(rules,visit){for(const rule of rules){visit(rule);if(rule.cssRules)walkCss([...rule.cssRules],visit);}}
function selectorParts(text){
  const parts=[];let start=0,depth=0,quote='';
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='\\'){i++;continue;}if(quote){if(c===quote)quote='';continue;}if(c==='"'||c==="'"){quote=c;continue;}if(c==='('||c==='[')depth++;else if(c===')'||c===']')depth--;else if(c===','&&!depth){parts.push(text.slice(start,i).trim());start=i+1;}}
  parts.push(text.slice(start).trim());return parts.filter(Boolean);
}
export function namespaceSvgCss(root,prefix) {
  const styles=[...root.querySelectorAll('style')];if(!styles.length)return;
  const token='mfcss-'+prefix.replace(/[^a-zA-Z0-9_-]/g,'').slice(-48),parsed=styles.map(node=>({node,...svgCssRules(node.textContent)}));
  const classes=new Map(),names=new Map(),scopes=new Map();
  const opaque=parsed.some(item=>item.opaque);
  let unsafeClasses=opaque;for(const item of parsed)walkCss(item.rules,rule=>{if(rule.selectorText&&/\[\s*class\s*[\^$*|]=/.test(rule.selectorText))unsafeClasses=true;});
  if(opaque){root.setAttribute('data-mf-css-warning','Opaque CSS retained without renaming; collision-sensitive CSS requires inspection');return;}
  if(unsafeClasses)root.setAttribute('data-mf-css-warning','Class-substring selectors retained inside an asset-scoped stylesheet');
  const addClass=name=>{if(unsafeClasses)return;if(!/^-?[_a-zA-Z][\w-]*$/.test(name)){root.setAttribute('data-mf-css-warning','Non-ASCII or escaped classes retained inside an asset-scoped stylesheet');return;}if(!classes.has(name))classes.set(name,token+'-c'+classes.size);};
  for(const node of [root,...root.querySelectorAll('[class]')])for(const name of node.classList||[])addClass(name);
  for(const item of parsed)walkCss(item.rules,rule=>{if(rule.type===7&&!names.has(rule.name))names.set(rule.name,token+'-k'+names.size);});
  for(const node of [root,...root.querySelectorAll('[data-mf-css-root]')])if(node.hasAttribute('data-mf-css-root')){const old=node.getAttribute('data-mf-css-root');if(!scopes.has(old))scopes.set(old,token+'-r'+scopes.size);node.setAttribute('data-mf-css-root',scopes.get(old));}
  if(!root.hasAttribute('data-mf-css-root'))root.setAttribute('data-mf-css-root',token+'-root');
  const scope='[data-mf-css-root="'+root.getAttribute('data-mf-css-root')+'"]';
  const animationVariables=new Set(),customValues=new Map();
  function collect(style){for(const name of [...style])if(name.startsWith('--')){if(!customValues.has(name))customValues.set(name,[]);customValues.get(name).push(style.getPropertyValue(name));}for(const name of ['animation','animation-name'])for(const match of style.getPropertyValue(name).matchAll(/var\(\s*(--[\w-]+)/g))animationVariables.add(match[1]);}
  for(const node of [root,...root.querySelectorAll('*')])if(node.style)collect(node.style);
  for(const item of parsed)walkCss(item.rules,rule=>{if(rule.style)collect(rule.style);});
  for(let previous=-1;previous!==animationVariables.size;){previous=animationVariables.size;for(const name of animationVariables)for(const value of customValues.get(name)||[])for(const match of value.matchAll(/var\(\s*(--[\w-]+)/g))animationVariables.add(match[1]);}
  function declarations(style){
    const animation=style.getPropertyValue('animation-name');
    if(animation)style.setProperty('animation-name',animation.replace(/[-_a-zA-Z][-_a-zA-Z0-9]*/g,word=>names.get(word)||word),style.getPropertyPriority('animation-name'));
    for(const name of [...style])if(animationVariables.has(name))style.setProperty(name,style.getPropertyValue(name).replace(/[-_a-zA-Z][-_a-zA-Z0-9]*/g,word=>names.get(word)||word),style.getPropertyPriority(name));
  }
  for(const node of [root,...root.querySelectorAll('*')]){
    if(node.hasAttribute('class'))node.setAttribute('class',[...node.classList].map(name=>classes.get(name)||name).join(' '));
    if(node.style)declarations(node.style);
  }
  for(const item of parsed){
    if(item.opaque){root.setAttribute('data-mf-css-warning','Opaque CSS retained; inspect collision-sensitive selectors');continue;}
    walkCss(item.rules,rule=>{
      if(rule.type===7)rule.name=names.get(rule.name)||rule.name;
      if(rule.selectorText){
        const alreadyScoped=rule.selectorText.includes('[data-mf-css-root');
        let selector=rule.selectorText.replace(/\.(-?[_a-zA-Z][\w-]*)/g,(all,name)=>classes.has(name)?'.'+classes.get(name):all);
        selector=selector.replace(/\[\s*class\s*(~=|=)\s*(['"])(.*?)\2\s*\]/g,(all,operator,quote,value)=>'[class'+operator+quote+value.split(/\s+/).map(name=>classes.get(name)||name).join(' ')+quote+']');
        for(const [old,value] of scopes)selector=selector.split('"'+old+'"').join('"'+value+'"').split("'"+old+"'").join("'"+value+"'");
        selector=selector.replace(/:root\b/g,scope);
        if(!alreadyScoped)selector=selectorParts(selector).map(part=>':where('+scope+'):is('+part+'), :where('+scope+') :is('+part+')').join(', ');
        try{rule.selectorText=selector;}catch{root.setAttribute('data-mf-css-warning','Selector retained without scoping');}
      }
      if(rule.style)declarations(rule.style);
    });
    item.node.textContent=item.rules.map(rule=>rule.cssText).join('\n');
  }
}
