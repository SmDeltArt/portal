// Measure in project coordinates, not CSS pixels or the project canvas size.
export function layerExportBounds(layer, svg) {
  let b = layer.data?.crop;
  try { b ||= layer.el.getBBox({ stroke: true }); } catch {}
  if (!b || !(b.width > 0 && b.height > 0)) b = layer.mediaFrame;
  if (!b || !(b.width > 0 && b.height > 0)) b = { x: 0, y: 0, width: 1, height: 1 };
  let m;
  try { m = svg.getCTM().inverse().multiply(layer.el.getCTM()); } catch {}
  const points = [[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y]) => m ? { x:m.a*x+m.c*y+m.e, y:m.b*x+m.d*y+m.f } : {x,y});
  const x = Math.min(...points.map(p=>p.x)), y = Math.min(...points.map(p=>p.y));
  return { x, y, width: Math.max(1, Math.max(...points.map(p=>p.x))-x), height: Math.max(1, Math.max(...points.map(p=>p.y))-y) };
}
export function safeExportName(value) {
  return String(value || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').trim() || 'Untitled Project';
}
