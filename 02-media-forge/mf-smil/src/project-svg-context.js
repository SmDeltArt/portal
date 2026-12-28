const ns = 'http://www.w3.org/2000/svg';
const serialize = node => new XMLSerializer().serializeToString(node);
function attributes(element) {
  return element ? Object.fromEntries([...element.attributes].map(attr => [attr.name, attr.value])) : {};
}
export function captureSvgContext(svg) {
  if (!svg) return null;
  const wrapper = [...svg.children].find(node => node.id === 'root-wrapper');
  const resources = parent => [...(parent?.children || [])].filter(node => ['defs', 'style', 'title', 'desc', 'metadata'].includes(node.localName)).map(serialize);
  return {
    attributes: attributes(svg), wrapperAttributes: attributes(wrapper),
    resources: resources(svg), wrapperResources: resources(wrapper)
  };
}
export function svgContextFromSource(source) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') return null;
  return captureSvgContext(doc.documentElement);
}
// Recover editable manual-gradient metadata from packages saved before it was
// included in project.json. The authored SVG itself remains untouched.
export function recoverPaintSettings(svg, layer) {
  const id = 'layer-paint-grad-' + String(layer.id).replace(/[^a-zA-Z0-9_-]/g, '-');
  const gradient = svg.getElementById(id);
  if (!gradient || gradient.localName !== 'linearGradient') return undefined;
  const stops = [...gradient.children].filter(node => node.localName === 'stop').map(node => {
    const offset = node.getAttribute('offset') || '0';
    const opacity = node.getAttribute('stop-opacity') || node.style.stopOpacity;
    return { pos: parseFloat(offset) / (offset.includes('%') ? 100 : 1), hex: node.getAttribute('stop-color') || node.style.stopColor || '#ffffff', a: opacity === '' || opacity == null ? 1 : Number(opacity) };
  });
  if (!stops.length) return undefined;
  const motion = gradient.querySelector('animateTransform[attributeName="gradientTransform"]');
  const angle = motion ? parseFloat(motion.getAttribute('from')) || 0 : parseFloat((gradient.getAttribute('gradientTransform') || '').replace(/^rotate\(/, '')) || 0;
  const to = motion ? parseFloat(motion.getAttribute('to')) : angle;
  return { gradient: { stops, angle, animate: !!motion, intensity: motion ? Math.max(0, Math.min(100, Math.abs(to - angle) / 360 * 100)) : 50, loop: motion?.getAttribute('repeatCount') || 'indefinite' } };
}

export function restoreSvgContext(svg, context) {
  if (!svg || !context) return;
  const wrapper = [...svg.children].find(node => node.id === 'root-wrapper');
  function applyAttributes(node, values) {
    if (!node) return;
    Object.entries(values || {}).forEach(([key, value]) => {
      // Namespace declarations already exist on the initialized canvas.
      if (!key.startsWith('xmlns')) node.setAttribute(key, value);
    });
  }
  function restoreResources(parent, sources) {
    if (!parent || !sources?.length) return;
    const restored = sources.map(source => {
      const doc = new DOMParser().parseFromString('<svg xmlns="' + ns + '" xmlns:xlink="http://www.w3.org/1999/xlink">' + source + '</svg>', 'image/svg+xml');
      if (doc.querySelector('parsererror')) return null;
      return doc.documentElement.firstElementChild;
    }).filter(Boolean);
    if (!restored.length) return;
    [...parent.children].filter(node => ['defs', 'style', 'title', 'desc', 'metadata'].includes(node.localName)).forEach(node => node.remove());
    const fragment = document.createDocumentFragment();
    restored.forEach(node => fragment.appendChild(document.importNode(node, true)));
    parent.insertBefore(fragment, parent.firstChild);
  }
  applyAttributes(svg, context.attributes);
  applyAttributes(wrapper, context.wrapperAttributes);
  restoreResources(svg, context.resources);
  restoreResources(wrapper, context.wrapperResources);
}
