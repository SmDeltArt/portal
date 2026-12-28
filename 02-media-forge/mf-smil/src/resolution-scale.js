const NS = 'http://www.w3.org/2000/svg';
const motion = node => node.localName === 'animateMotion' || node.localName === 'animateTransform' || (['animate','set'].includes(node.localName) && node.getAttribute('attributeName') === 'transform');
// Put authored transforms and transform animation below the editable transform.
// This makes the new scale enclose SMIL replace/additive motion alike, without
// rewriting path coordinates, gradients, keyframes or animation clocks.
export function encloseResolutionArtwork(layer) {
  const el = layer.el;
  if (layer.type === 'video' || el.localName !== 'g' || el.hasAttribute('data-mf-resolution-shell')) return false;
  const authoredMotion = [...el.children].some(node => motion(node) && !node.hasAttribute('data-mf-transition'));
  let canonical = false;
  try {
    const actual = el.transform.baseVal.consolidate()?.matrix || new DOMMatrix();
    const d = layer.data;
    const expected = new DOMMatrix().translate(Number(d.x)||0,Number(d.y)||0).rotate(Number(d.rotation)||0).scale(Number(d.scaleX??1),Number(d.scaleY??1));
    canonical = ['a','b','c','d','e','f'].every(key=>Math.abs(actual[key]-expected[key])<1e-7);
  } catch {}
  if (canonical && !authoredMotion) return false;
  const content = document.createElementNS(NS, 'g');
  content.setAttribute('data-mf-resolution-content', 'true');
  if (el.hasAttribute('transform')) { content.setAttribute('transform', el.getAttribute('transform')); el.removeAttribute('transform'); }
  for (const node of [...el.childNodes]) {
    if (node.nodeType !== 1) { content.append(node); continue; }
    if (node.hasAttribute('data-mf-transition') && motion(node)) { node.remove(); continue; }
    if (motion(node) || !['animate','animateColor','set'].includes(node.localName)) content.append(node);
  }
  el.prepend(content);
  el.setAttribute('data-mf-resolution-shell', 'true');
  Object.assign(layer.data, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 });
  return true;
}
export function resolutionTransform(data, factor) {
  return { ...data, x: (Number(data.x) || 0) * factor, y: (Number(data.y) || 0) * factor, scaleX: Number(data.scaleX ?? 1) * factor, scaleY: Number(data.scaleY ?? 1) * factor };
}
