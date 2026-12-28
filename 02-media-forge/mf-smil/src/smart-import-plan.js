import { editorCompositionEntries } from './smart-svg-import.js';
import { extractSmartArtwork, sourceRoot, artworkChildren } from './smart-svg-normalize.js';
import { referencedSvgIds } from './svg-export-cleanup.js';
import {svgCssRules,walkCss} from './svg-css.js';
const NS = 'http://www.w3.org/2000/svg';
const animationTags = 'animate,animateTransform,animateMotion,animateColor,set';

function dependencyReason(svg, entries) {
  const owner = new Map();
  entries.forEach((entry,i) => [entry.source,...entry.source.querySelectorAll('[id]')].forEach(node => { if (node.id) owner.set(node.id,i); }));
  for (const [i,entry] of entries.entries()) for (const node of [entry.source,...entry.source.querySelectorAll('*')]) {
    for (const attr of node.attributes) {
      const refs = referencedSvgIds(attr.value);
      if (attr.localName === 'href' && attr.value.startsWith('#')) refs.push(attr.value.slice(1));
      for (const ref of refs) {
        if (owner.has(ref) && owner.get(ref) !== i) return 'Cross-layer resource or SMIL clock dependency: ' + ref;
        if (!owner.has(ref) && svg.getElementById(ref)?.matches(animationTags)) return 'Artwork depends on a shared resource SMIL clock: ' + ref;
      }
    }
  }
  const root = sourceRoot(svg);
  const sharedParents = [...new Set([svg,root,...entries.flatMap(e=>e.ancestors || [])])];
  if (sharedParents.some(node=>['opacity','filter','mask'].some(key=>node.hasAttribute(key)) || /opacity|filter|mix-blend-mode|isolation|animation/.test(node.getAttribute('style') || ''))) return 'Shared ancestor compositing or animation requires one source clock';
  if ([svg,root].some(node => [...node.children].some(child => child.matches(animationTags)))) return 'The source animates a shared canvas container';
  const css = [...svg.querySelectorAll('style')].map(n => n.textContent).join('\n');
  if (/:(?:nth-|first-child|last-child|only-child|has\(|empty)|[+~]\s*[.#\w]/.test(css)) return 'CSS depends on sibling order or shared structural selectors';
  let cssCompositing = false;
  for (const style of svg.querySelectorAll('style')) {
    const parsed=svgCssRules(style.textContent);
    if(parsed.opaque)return 'Opaque CSS requires the complete source composition';
    walkCss(parsed.rules,rule=>{
      if(!rule.selectorText || !rule.style)return;
      try {
        if(sharedParents.some(parent=>parent.matches(rule.selectorText)) && ['opacity','filter','mask','mix-blend-mode','isolation','animation','animation-name'].some(key=>rule.style.getPropertyValue(key)))cssCompositing=true;
      } catch { cssCompositing=true; }
    });
  }
  if(cssCompositing)return 'CSS animates or composites a shared ancestor';
  for (const parent of [svg,root,...entries.flatMap(e=>e.ancestors || [])]) {
    if (parent.id && css.includes('#'+parent.id)) return 'CSS depends on an ancestor ID: ' + parent.id;
    if (parent.id && [...svg.querySelectorAll('*')].some(node=>[...node.attributes].some(attr=>referencedSvgIds(attr.value).includes(parent.id)||attr.localName==='href'&&attr.value==='#'+parent.id))) return 'Artwork references a shared ancestor: ' + parent.id;
  }
  // An animated shared resource with syncbase links to content needs one clock.
  for (const node of svg.querySelectorAll('defs '+animationTags.split(',').join(', defs '))) {
    for (const key of ['begin','end']) if (referencedSvgIds(node.getAttribute(key)).some(id=>owner.has(id))) return 'A shared animated resource depends on an artwork clock';
  }
  return '';
}
export function planSmartImport(svg, { mode = 'auto', deeper = false } = {}) {
  let entries, reason = '', native = editorCompositionEntries(svg);
  if (mode !== 'original' && native?.length) entries = native;
  else if (mode !== 'original') {
    try {
      entries = extractSmartArtwork(svg,{deeper});
      reason = dependencyReason(svg,entries);
      if (reason) entries = null;
    } catch (error) { reason = error.message; entries = null; }
  }
  if (!entries?.length || mode === 'original') {
    if (!artworkChildren(sourceRoot(svg)).length) throw new Error('SVG contains no displayable artwork.');
    const host = svg.ownerDocument.createElementNS(NS,'g');
    host.setAttribute('data-mf-smart-layer','true');
    host.append(svg.cloneNode(true));
    entries = [{el:host,source:svg,ancestors:[],embedded:true,wholeDocument:true}];
    if (mode !== 'original' && !reason) reason = 'No compatible independent groups; complete source retained';
  } else if (!native) {
    // Each independent layer keeps the authored nested SVG clock and viewport.
    // Definitions remain once at composition level; the existing timed resource
    // module isolates an animated definition only when different clocks need it.
    const root = sourceRoot(svg);
    entries = entries.map(entry => {
      const viewport = svg.cloneNode(false); viewport.removeAttribute('id');
      viewport.setAttribute('data-mf-source-clock','original');
      viewport.setAttribute('data-mf-source-key',crypto.randomUUID());
      let content = entry.el;
      // Remove only the extractor's synthetic wrapper; retaining it would
      // change authored selectors such as svg > g and nested viewport sizing.
      if(content.getAttribute('data-mf-smart-layer')==='true' && !entry.source.hasAttribute('data-mf-smart-layer') && content.children.length===1)content=content.firstElementChild;
      if (root !== svg) { const shell = root.cloneNode(false); shell.removeAttribute('id'); shell.append(content); content=shell; }
      viewport.append(content);
      const host = svg.ownerDocument.createElementNS(NS,'g');
      host.setAttribute('data-mf-smart-layer','true'); host.append(viewport);
      return { ...entry, el:host, sourceTimed:true };
    });
  }
  return { entries, reason, mode, native:!!native?.length };
}
