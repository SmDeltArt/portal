import { sourceRoot } from './smart-svg-normalize.js';
export function smartResourceMarkup(svg,entries=[]) {
  const parents=new Set([svg,sourceRoot(svg),...entries.flatMap(entry=>entry.ancestors||[])]);
  const serialize=node=>new XMLSerializer().serializeToString(node);
  return [...parents].flatMap(parent=>[...parent.children].filter(node=>['defs','style','symbol','linearGradient','radialGradient','pattern','clipPath','mask','filter','marker',...(parent!==svg?['title','desc','metadata']:[])].includes(node.localName)).map(node=>node.localName==='defs'?node.innerHTML:serialize(node))).join('');
}
export function smartLayerLabel(node,index) {
  return node.getAttribute('data-mf-layer-name')||node.getAttribute('data-name')||node.getAttributeNS('http://www.inkscape.org/namespaces/inkscape','label')||node.getAttribute('aria-label')||node.querySelector(':scope > title')?.textContent?.trim()||node.getAttribute('data-mf-original-id')||node.id||
    (node.localName==='text'?(node.textContent.trim().slice(0,36)||'Text'):(node.getAttribute('data-workflow-background')==='true'?'Background':node.getAttribute('data-mf-original-class')||node.getAttribute('class')||node.localName+' '+(index+1)));
}
