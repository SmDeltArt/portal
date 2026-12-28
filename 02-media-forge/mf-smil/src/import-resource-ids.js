import {namespaceSvgCss} from './svg-css.js';
// Re-imported library/download snapshots must not bind to the original layer's
// same-named gradients, filters, paths or animation clocks.
export function namespaceImportedIds(root, prefix) {
  const nodes = [root, ...root.querySelectorAll('*')];
  for (const node of nodes) if (node.id === 'root-wrapper') node.setAttribute('data-mf-source-root','true');
  const ids = new Map();
  for (const node of nodes) {
    const old = node.getAttribute('id');
    if (old && !node.hasAttribute('data-mf-original-id')) node.setAttribute('data-mf-original-id',old);
    if (node.hasAttribute('class') && !node.hasAttribute('data-mf-original-class')) node.setAttribute('data-mf-original-class',node.getAttribute('class'));
    if (old && !ids.has(old)) ids.set(old, (old.startsWith('mf-effect-gradient-') ? 'mf-effect-gradient-' : '') + prefix + '-ref-' + ids.size);
  }
  const urls = value => value.replace(/url\(\s*(['"]?)([^)]*?)\1\s*\)/g, (all, quote, ref) => {
    const hash = ref.lastIndexOf('#');
    const id = hash >= 0 && ids.get(ref.slice(hash + 1));
    return id ? 'url(#' + id + ')' : all;
  });
  const clocks = value => value.split(';').map(part => {
    const trimmed = part.trim();
    for (const [old, id] of ids) if (trimmed.startsWith(old + '.')) return part.replace(old + '.', id + '.');
    return part;
  }).join(';');
  for (const node of nodes) {
    for (const attr of Array.from(node.attributes)) {
      let value = urls(attr.value);
      if (attr.name === 'id') value = ids.get(attr.value) || value;
      if (['data-mf-caption-data','data-mf-caption-original'].includes(attr.name)) {
        try { const data=JSON.parse(value);if(Array.isArray(data.cues))data.cues.forEach(c=>{if(ids.has(c.elementId))c.elementId=ids.get(c.elementId);});if(ids.has(data.sourceLayerId))data.sourceLayerId=ids.get(data.sourceLayerId);value=JSON.stringify(data); }catch{}
      }
      if(attr.name==='data-mf-caption-source')value=ids.get(value)||value;
      if(['aria-labelledby','aria-describedby'].includes(attr.name))value=value.split(/\s+/).map(id=>ids.get(id)||id).join(' ');
      if (attr.localName === 'href' && value.startsWith('#')) value = '#' + (ids.get(value.slice(1)) || value.slice(1));
      if (['begin', 'end', 'data-mf-original-begin', 'data-mf-speed-end', 'data-mf-paint-source-begin', 'data-mf-transition-source-begin'].includes(attr.name)) value = clocks(value);
      if (value !== attr.value) {
        if (attr.namespaceURI) node.setAttributeNS(attr.namespaceURI, attr.name, value);
        else node.setAttribute(attr.name, value);
      }
    }
    if (node.localName === 'style') {
      node.textContent = urls(node.textContent).replace(/([^{}]+)\{/g, (all, selector) => {
        return selector.replace(/#([a-zA-Z_][\w-]*)/g, (all, id) => ids.has(id) ? '#' + ids.get(id) : all) + '{';
      });
    }
  }
  namespaceSvgCss(root,prefix);
}
