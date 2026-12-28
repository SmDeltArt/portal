const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Only the control frame is constrained. Artwork and drag deltas retain their
// real coordinates, including selections entirely outside the canvas.
export function reachableFrame(frame, bounds, scale = 1) {
  const pad = 10 / scale;
  const minX = bounds.x + pad;
  const maxX = Math.max(minX + 1, bounds.x + bounds.width - pad);
  const minY = bounds.y + 32 / scale;
  const maxY = Math.max(minY + 1, bounds.y + bounds.height - pad);
  const spanX = Math.min(28 / scale, maxX - minX);
  const spanY = Math.min(28 / scale, maxY - minY);
  const x = clamp(frame.x, minX, maxX - spanX);
  const y = clamp(frame.y, minY, maxY - spanY);
  return { x, y, width: clamp(frame.x + frame.width, x + spanX, maxX) - x, height: clamp(frame.y + frame.height, y + spanY, maxY) - y };
}
export function previewControlFrame(frame, scale) {
  const wrap = document.getElementById('canvas-wrap')?.getBoundingClientRect();
  const viewer = document.getElementById('viewer-area')?.getBoundingClientRect();
  if (!wrap?.width || !viewer?.width || !(scale > 0)) return frame;
  const rail = document.getElementById('canvas-action-rail')?.getBoundingClientRect();
  const bottom = rail?.height ? Math.min(viewer.bottom, rail.top - 4) : viewer.bottom;
  return reachableFrame(frame, { x: (viewer.left - wrap.left) / scale, y: (viewer.top - wrap.top) / scale, width: viewer.width / scale, height: Math.max(1, bottom - viewer.top) / scale }, scale);
}

// Bounds use the app's translate → rotate → scale model, so rotated layers
// also stay within the frame after fitting the complete selection.
export function fitSelectionPatches(items, width, height) {
  if (!items.length || !(width > 0) || !(height > 0)) return [];
  const points = items.flatMap(({ data: d, box: b }) => {
    const angle = (Number(d.rotation) || 0) * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    return [[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y]) => {
      x *= d.scaleX || 1; y *= d.scaleY || 1;
      return { x: (d.x || 0) + c*x - s*y, y: (d.y || 0) + s*x + c*y };
    });
  });
  const left = Math.min(...points.map(p => p.x)), top = Math.min(...points.map(p => p.y));
  const w = Math.max(0.000001, Math.max(...points.map(p => p.x)) - left);
  const h = Math.max(0.000001, Math.max(...points.map(p => p.y)) - top);
  const k = Math.min(width/w, height/h, ...items.flatMap(({ data: d }) => [5/(d.scaleX || 1), 5/(d.scaleY || 1)]));
  const dx = (width-w*k)/2-left*k, dy = (height-h*k)/2-top*k;
  return items.map(({ data: d }) => ({ x: (d.x || 0)*k+dx, y: (d.y || 0)*k+dy, scaleX: (d.scaleX || 1)*k, scaleY: (d.scaleY || 1)*k }));
}
