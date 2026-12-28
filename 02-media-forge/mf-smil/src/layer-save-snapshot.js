import { appendLayerResources } from './library-svg-resources.js';
import {cleanSvgResources,normalizeSvgDimensions} from './svg-export-cleanup.js';
import {deriveSvgExportTiming} from './svg-export-timing.js';
const NS = 'http://www.w3.org/2000/svg';

// One portable snapshot for layer downloads, ZIP entries and the local library.
// Keep ancestor styling/transforms, but not the editor's project-frame clip.
export function snapshotLayerSvg(source, layer, { bounds, width, height, presentation=false } = {}) {
  const svg = source.cloneNode(false);
  svg.removeAttribute('xmlns');
  svg.setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns', NS);
  const vb = source.viewBox?.baseVal;
  svg.setAttribute('width', width || source.width?.baseVal?.value || vb?.width || 1);
  svg.setAttribute('height', height || source.height?.baseVal?.value || vb?.height || 1);
  if (bounds) {
    svg.setAttribute('viewBox', [bounds.x, bounds.y, bounds.width, bounds.height].join(' '));
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  }
  svg.style.removeProperty('background');
  svg.setAttribute('data-mf-layer-timing', JSON.stringify(layer.timing || {}));
  svg.setAttribute('data-mf-layer-name', layer.name || '');
  svg.setAttribute('data-mf-layer-visible', String(layer.visible !== false));
  svg.setAttribute('data-mf-animation-mode', layer.animMode || 'preserve');
  svg.setAttribute('data-mf-timing-version','3');
  for (const node of source.children) if (node.matches('metadata[data-mf-original-source]')) svg.append(node.cloneNode(true));
  const ancestors = [];
  for (let node = layer.el.parentElement; node && node !== source; node = node.parentElement) ancestors.unshift(node);
  let parent = svg;
  for (const node of ancestors) {
    const clone = node.cloneNode(false);
    if (node.id === 'root-wrapper' && /#clip-canvas[)'"\s]/.test(node.getAttribute('clip-path') || '')) clone.removeAttribute('clip-path');
    parent.append(clone); parent = clone;
  }
  const artwork = layer.el.cloneNode(true);
  artwork.style.removeProperty('display');
  artwork.setAttribute('data-mf-layer-visible', String(layer.visible !== false));
  if (layer.paintSettings) {
    artwork.setAttribute('data-mf-target-paint', JSON.stringify(layer.paintSettings));
    const selector = 'path,rect,circle,ellipse,line,polyline,polygon,text';
    const targets = [...(artwork.matches(selector) ? [artwork] : []), ...artwork.querySelectorAll(selector)];
    for (const [index, paint] of Object.entries(layer.paintSettings.targetPaints || {})) {
      const target = targets[Number(index)];
      if (target && !target.hasAttribute('data-mf-target-paint')) target.setAttribute('data-mf-target-paint', JSON.stringify(paint));
    }
  }
  parent.append(artwork);
  appendLayerResources(svg, source, svg);
  normalizeSvgDimensions(svg,{width:width||vb?.width,height:height||vb?.height,bounds,kind:'layer',projectWidth:vb?.width,projectHeight:vb?.height});
  if(presentation)deriveSvgExportTiming(source,svg);
  return cleanSvgResources(svg);
}
