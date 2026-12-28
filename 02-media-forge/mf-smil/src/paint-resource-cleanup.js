// Remove only our generated resources, retaining all externally/shared referenced definitions.
export function cleanGeneratedPaint(svg) {
  if (!svg) return;
  const generated = [...svg.querySelectorAll('[id]')].filter(n => n.hasAttribute('data-mf-timed-resource') || /^(caption-gradient-|mf-effect-gradient-|layer-paint-grad-)/.test(n.id));
  const candidates = new Set(generated), byId = new Map(generated.flatMap(root=>[root,...root.querySelectorAll('[id]')].map(node=>[node.id,root]))), live = new Set();
  function scan(node) {
    const values=[...node.attributes||[]].map(attr=>attr.value);if(node.localName==='style')values.push(node.textContent);
    for (const value of values) {
      for (const [id, resource] of byId) if ((value.includes('#' + id)||value.includes(id+'.')) && !live.has(resource)) { live.add(resource); scan(resource); resource.querySelectorAll('*').forEach(scan); }
    }
  }
  svg.querySelectorAll('*').forEach(node => { if (!generated.some(g => g === node || g.contains(node))) scan(node); });
  for (const node of candidates) if (!live.has(node)) node.remove();
}
