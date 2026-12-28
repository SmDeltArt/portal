import { cropCanvas } from './crop-controls.js';
// Match SVG's animated local-to-project transform when drawing HTML video to a canvas.
export function applySvgLayerToCanvas(context,layer,svg) {
  const opacity=parseFloat(getComputedStyle(layer.el).opacity);
  context.globalAlpha=Math.max(0,Math.min(1,Number.isFinite(opacity)?opacity:1));
  try {
    const root=svg.getCTM(),local=layer.el.getCTM();
    if(root&&local){const m=root.inverse().multiply(local);context.transform(m.a,m.b,m.c,m.d,m.e,m.f);cropCanvas(context,layer);return;}
  } catch {}
  const data=layer.data||{};
  context.translate(Number(data.x)||0,Number(data.y)||0);context.rotate((Number(data.rotation)||0)*Math.PI/180);context.scale(Number(data.scaleX??1),Number(data.scaleY??1));
  cropCanvas(context,layer);
}
