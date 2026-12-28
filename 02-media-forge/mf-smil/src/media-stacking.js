// Live HTML media lives inside its SVG layer, so the SVG painter's order is
// authoritative for media, text, groups, transforms, clipping and opacity.
const marker = 'data-mf-media-preview';
export function stripMediaPreviews(root) {
  root.querySelectorAll?.('[' + marker + ']').forEach(node => node.remove());
  return root;
}
export function serializeArtwork(root) {
  const namespaces = [root,...(root.querySelectorAll?.('[xmlns]') || [])].filter(node=>node.getAttributeNode?.('xmlns')?.namespaceURI === null);
  const clean = root.querySelector?.('[' + marker + ']') || namespaces.length ? stripMediaPreviews(root.cloneNode(true)) : root;
  if (namespaces.length) for (const node of [clean,...clean.querySelectorAll('[xmlns]')]) {
    const attr=node.getAttributeNode('xmlns');
    if (attr?.namespaceURI === null) { const value=attr.value;node.removeAttribute('xmlns');node.setAttributeNS('http://www.w3.org/2000/xmlns/','xmlns',value); }
  }
  return new XMLSerializer().serializeToString(clean);
}
export function mountVideoInLayer(layer, overlay) {
  let host = overlay.host;
  if (!host || !layer.el.contains(host)) {
    layer.el.querySelectorAll('[' + marker + ']').forEach(node => node.remove());
    host = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
    host.setAttribute(marker, '');
    host.style.pointerEvents = 'none';
    host.append(overlay.el, overlay.canvas);
    overlay.host = host;
  }
  // Cropping can precede mounting (restore/duplicate) or follow it. Always
  // keep the live host inside the same local-space clip as SVG artwork.
  const parent = [...layer.el.children].find(node => node.hasAttribute('data-mf-crop-shell')) || layer.el;
  if (host.parentElement !== parent) parent.insertBefore(host, parent.firstChild);
  layoutVideoInLayer(overlay.el, layer.mediaFrame, overlay.canvas);
}
export function layoutVideoInLayer(video, frame, canvas) {
  const host = video.parentElement;
  if (host?.localName !== 'foreignObject' || !host.hasAttribute(marker)) return false;
  for (const [key, value] of Object.entries(frame || {})) {
    if (['x', 'y', 'width', 'height'].includes(key)) host.setAttribute(key, value);
  }
  for (const node of [video, canvas].filter(Boolean)) {
    Object.assign(node.style, {
      position: 'absolute', left: '0', top: '0', width: '100%', height: '100%',
      transform: 'none', transformOrigin: '0 0', opacity: '1', zIndex: 'auto',
      pointerEvents: 'none', objectFit: 'fill'
    });
  }
  return true;
}
