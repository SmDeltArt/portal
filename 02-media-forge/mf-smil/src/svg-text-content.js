// Read visible SVG text, not formatting whitespace or animation metadata.
export function svgTextElements(root) {
  return root?.matches?.('text') ? [root] : Array.from(root?.querySelectorAll('text') || []);
}
export function readSvgText(element) {
  let preserve = element.style.whiteSpace === 'pre';
  for (let node = element; node; node = node.parentElement) {
    const space = node.getAttribute('xml:space');
    if (space) { preserve = space === 'preserve'; break; }
  }
  function run(node) {
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType !== 1 || !['text', 'tspan', 'textPath', 'a'].includes(node.localName)) return '';
    return Array.from(node.childNodes).map(run).join('');
  }
  const spans = Array.from(element.children).filter(n => n.localName === 'tspan');
  const multiline = spans.length && spans.some(n => n.hasAttribute('data-mf-edit-line') || n.hasAttribute('dy') || n.hasAttribute('y'));
  const clean = value => preserve ? value : value.replace(/\s+/g, ' ').trim();
  return multiline ? spans.map(n => clean(run(n))).join('\n') : clean(run(element));
}
export function writeSvgText(element, content) {
  if (readSvgText(element) === content) return;
  const lines = String(content).split('\n');
  const spans = Array.from(element.children).filter(n => n.localName === 'tspan');
  // Keep authored line positioning and individual styles where possible.
  if (spans.length === lines.length && spans.length > 0) {
    spans.forEach((span, i) => replaceRuns(span, lines[i]));
    Array.from(element.childNodes).filter(n => n.nodeType === 3).forEach(n => n.remove());
    return;
  }
  const animations = Array.from(element.querySelectorAll('animate,animateTransform,animateMotion,set'));
  animations.forEach(n => element.appendChild(n));
  Array.from(element.childNodes).filter(n => n.nodeType === 3 || ['tspan','textPath','a'].includes(n.localName)).forEach(n => n.remove());
  lines.forEach((line, i) => {
    if (lines.length === 1) element.insertBefore(element.ownerDocument.createTextNode(line), element.firstChild);
    else {
      const span = element.ownerDocument.createElementNS(element.namespaceURI, 'tspan');
      span.setAttribute('data-mf-edit-line', 'true');
      span.setAttribute('x', element.getAttribute('x') || '0');
      span.setAttribute('dy', i ? '1.2em' : '0');
      span.textContent = line;
      element.insertBefore(span, animations[0] || null);
    }
  });
}
function replaceRuns(element, value) {
  const animations = Array.from(element.querySelectorAll('animate,animateTransform,animateMotion,set'));
  animations.forEach(n => element.appendChild(n));
  Array.from(element.childNodes).filter(n => !animations.includes(n)).forEach(n => n.remove());
  element.insertBefore(element.ownerDocument.createTextNode(value), element.firstChild);
}
export function textElementLabel(root, element, index) {
  const parts = [];
  for (let node = element; node && node !== root; node = node.parentElement) {
    if (node === element || node.localName === 'g') parts.unshift(node.id || node.localName);
  }
  return parts.join(' / ') || element.id || 'Text ' + (index + 1);
}
