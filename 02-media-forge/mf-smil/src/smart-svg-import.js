import { serializeArtwork } from './media-stacking.js';
import { repairSmartIds, artworkChildren, sourceRoot } from './smart-svg-normalize.js';
import {restoreSourceClocks} from './animation-speed.js';
const NS = 'http://www.w3.org/2000/svg';
export function isolateOriginalSvgHost(host){
  for(const name of ['color','font','fill','stroke','stroke-width','letter-spacing','word-spacing','text-anchor','text-shadow'])host.style.setProperty(name,'initial');
  const inherited=getComputedStyle(document.documentElement);
  for(const name of [...inherited])if(name.startsWith('--'))host.style.setProperty(name,'initial');
}
export function preserveSvgSource(svg,text) {
  svg.querySelectorAll('[data-mf-export-layer-visibility]').forEach(node=>node.remove());
  if(!svg.querySelector('metadata[data-mf-original-source]')&&!svg.hasAttribute('data-mf-layer-timing')&&!svg.querySelector('[data-mf-layer-timing]')){
    const metadata=svg.ownerDocument.createElementNS(NS,'metadata');metadata.setAttribute('data-mf-original-source','1');metadata.textContent=JSON.stringify({version:1,svg:text});svg.prepend(metadata);
    svg.setAttribute('data-mf-source-clock','original');svg.setAttribute('data-mf-source-key',crypto.randomUUID());
  }
  // Retain pristine source as inert metadata, never executable imported nodes.
  svg.querySelectorAll('script,iframe,object,embed,base').forEach(node=>node.remove());
  [svg,...svg.querySelectorAll('*')].forEach(node=>[...node.attributes].forEach(attr=>{if(/^on/i.test(attr.name)||/javascript:/i.test(attr.value))node.removeAttribute(attr.name);}));
  // A derived standalone export stores presentation timing; editor playback
  // always restores the canonical source before applying the configured rate.
  for(const source of [svg,...svg.querySelectorAll('svg[data-mf-source-clock]')])if(source.hasAttribute('data-mf-source-clock'))restoreSourceClocks(source);
}
export function parseSmartSvg(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  if (doc.querySelector('parsererror') || svg.localName !== 'svg') throw new Error('Invalid SVG');
  preserveSvgSource(svg,text);
  // Keep safe foreignObject/unknown artwork embedded; remove executable content.
  svg.querySelectorAll('script,iframe,object,embed,base').forEach(el => el.remove());
  [svg, ...svg.querySelectorAll('*')].forEach(el => [...el.attributes].forEach(a => {
    if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) el.removeAttribute(a.name);
  }));
  let vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const dimension = value => { const m=String(value||'').trim().match(/^([+]?\d*\.?\d+)(px|pt|pc|mm|cm|in)?$/i); return m ? Number(m[1])*({pt:96/72,pc:16,mm:96/25.4,cm:96/2.54,in:96}[m[2]?.toLowerCase()]||1) : 0; };
  if (vb.length !== 4 || !vb.every(Number.isFinite) || vb[2] <= 0 || vb[3] <= 0) {
    const w = dimension(svg.getAttribute('width')), h = dimension(svg.getAttribute('height'));
    const nested=[...svg.children].find(node=>node.localName==='svg')?.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
    vb = w>0&&h>0 ? [0,0,w,h] : nested?.length===4&&nested.every(Number.isFinite)&&nested[2]>0&&nested[3]>0 ? nested : [0,0,300,150];
    svg.setAttribute('data-mf-inferred-viewbox','true');
  }
  svg.setAttribute('viewBox', vb.join(' '));
  svg.setAttribute('width', vb[2]); svg.setAttribute('height', vb[3]);
  const repairedIds=repairSmartIds(svg);
  return { svg, width: vb[2], height: vb[3], repairedIds };
}
// Editor SVGs already declare their layer boundaries and source clocks. Keep
// shared root compositing once rather than wrapping the whole file as one clock.
export function editorCompositionEntries(svg) {
  if(!svg.hasAttribute('data-mf-project-duration')||svg.hasAttribute('data-mf-layer-timing'))return null;
  const root=sourceRoot(svg),children=artworkChildren(root);
  if(!children.length||!children.every(node=>node.hasAttribute('data-mf-layer-timing')))return null;
  return children.map(node=>({el:node.cloneNode(true),source:node,ancestors:[],embedded:false,wholeDocument:false}));
}
export function smartChildren(root) {
  return artworkChildren(root);
}
// SVG paints from back to front. Largest groups must be first in the DOM;
// the editor's front-to-back layer list then reads smallest to largest.
export function sortSmartGroups(svg) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none';
  const measured = document.importNode(svg, true);
  host.appendChild(measured); document.body.appendChild(host);
  try {
    measured.pauseAnimations?.(); measured.setCurrentTime?.(0);
    const sourceRoot = svg.querySelector('#root-wrapper') || svg;
    const measureRoot = measured.querySelector('#root-wrapper') || measured;
    const originals = smartChildren(sourceRoot), probes = smartChildren(measureRoot);
    const entries = originals.map((el, i) => {
      let area = 0;
      try {
        const box = probes[i].getBBox(), matrix = probes[i].getCTM();
        area = box.width * box.height * (matrix ? Math.abs(matrix.a * matrix.d - matrix.b * matrix.c) : 1);
      } catch (_) {}
      const label = (el.id + ' ' + (el.getAttribute('class') || '')).toLowerCase();
      return { el, i, area, background: /(^|[\s_-])(bg|background|backdrop)([\s_-]|$)/.test(label) };
    });
    entries.sort((a,b) => Number(b.background) - Number(a.background) || b.area - a.area || a.i - b.i);
    entries.forEach(({el}) => sourceRoot.appendChild(el));
    return entries;
  } finally { host.remove(); }
}
export function serializeSmartSvg(svg) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + serializeArtwork(svg);
}
