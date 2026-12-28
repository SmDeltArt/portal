import { layerExportBounds } from './layer-export-bounds.js';
import { snapshotLayerSvg } from './layer-save-snapshot.js';
import { namespaceImportedIds } from './import-resource-ids.js';

export function groupBounds(members, source) {
  const boxes = members.map(layer => layerExportBounds(layer, source));
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
  return { x, y, width: Math.max(1, ...boxes.map(b => b.x + b.width - x)), height: Math.max(1, ...boxes.map(b => b.y + b.height - y)) };
}
// Portable composite assembled exclusively from resource-preserving snapshots.
// Members remain live, independent layers; this wrapper is never mounted there.
export function groupArtwork(source, members, name, {bounds = groupBounds(members, source), presentation = false} = {}) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('viewBox', [bounds.x,bounds.y,bounds.width,bounds.height].join(' '));
  svg.setAttribute('width', Math.ceil(bounds.width)); svg.setAttribute('height', Math.ceil(bounds.height));
  svg.style.removeProperty('background');
  svg.setAttribute('data-mf-layer-name', name);
  members.forEach((layer, index) => {
    const snapshot = snapshotLayerSvg(source, layer, {presentation});
    namespaceImportedIds(snapshot, 'group-member-' + index);
    if (snapshot.hasAttribute('data-mf-export-warning')) svg.setAttribute('data-mf-export-warning', [svg.getAttribute('data-mf-export-warning'), snapshot.getAttribute('data-mf-export-warning')].filter(Boolean).join('\n'));
    // Each member has its own namespace, including SMIL references and CSS.
    const nested = document.createElementNS(svg.namespaceURI, 'g');
    // Keep the snapshot root's inherited presentation and CSS scope.
    for (const attribute of snapshot.attributes) {
      if (/^xmlns(?::|$)/.test(attribute.name) || ['width','height','viewBox','preserveAspectRatio'].includes(attribute.name)) continue;
      if (attribute.namespaceURI) nested.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value);
      else nested.setAttribute(attribute.name, attribute.value);
    }
    nested.setAttribute('data-group-member', String(index));
    for (const node of snapshot.childNodes) nested.append(node.cloneNode(true));
    svg.append(nested);
  });
  return svg;
}
