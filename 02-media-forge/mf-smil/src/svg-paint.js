import { readPaintEffect } from './paint-effects.js';
import { layerSpeedRatio } from './animation-speed.js';
const ns = 'http://www.w3.org/2000/svg';
const clamp = (n, min=0, max=1) => Math.max(min, Math.min(max, Number(n)));
function color(value) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.fillStyle = value === 'none' ? 'transparent' : value || '#000000'; ctx.fillRect(0,0,1,1);
  const [r,g,b,a] = ctx.getImageData(0,0,1,1).data;
  return {hex:'#'+[r,g,b].map(n => n.toString(16).padStart(2,'0')).join(''), alpha:a/255};
}
function fraction(value, fallback) {
  if (value == null || value === '') return fallback;
  return parseFloat(value) / (String(value).includes('%') ? 100 : 1);
}
export function readPaintState(svg, target, attr, paint = {}) {
  const computed = target ? getComputedStyle(target) : null;
  const managed = target?.hasAttribute('data-mf-'+attr+'-effect') || target?.hasAttribute('data-mf-effect-base-'+attr);
  const value = (managed && (target.style.getPropertyValue(attr) || target.getAttribute(attr))) || computed?.getPropertyValue(attr) || target?.getAttribute(attr) || paint[attr] || '#ffffff';
  const id = String(value).match(/url\([^#]*#([^)'" ]+)/)?.[1];
  let node = id && svg.getElementById(id);
  const stored = attr === 'fill' ? paint.gradient : paint.strokeGradient;
  let gradient = null;
  if (!gradient && node) {
    const original = node;
    const seen = new Set();
    while (!node.querySelector('stop') && !seen.has(node)) {
      seen.add(node);
      const href = node.getAttribute('href') || node.getAttributeNS('http://www.w3.org/1999/xlink','href');
      const next = href && svg.getElementById(href.slice(1)); if (!next) break; node = next;
    }
    const stops = Array.from(node.querySelectorAll('stop')).map(stop => {
      const computedStop = getComputedStyle(stop);
      const c = color(computedStop.stopColor || stop.style.stopColor || stop.getAttribute('stop-color') || '#000000');
      return {pos:clamp(fraction(stop.getAttribute('offset'),0)),hex:c.hex,a:c.alpha * fraction(computedStop.stopOpacity || stop.style.stopOpacity || stop.getAttribute('stop-opacity'),1)};
    });
    const x1=fraction(original.getAttribute('x1'),0), y1=fraction(original.getAttribute('y1'),0), x2=fraction(original.getAttribute('x2'),1), y2=fraction(original.getAttribute('y2'),0);
    const motion = original.querySelector('animateTransform');
    const rotation = parseFloat(original.getAttribute('gradientTransform')?.match(/rotate\(\s*([-+.0-9]+)/)?.[1] ?? motion?.getAttribute('from')) || 0;
    const angle = (Math.atan2(x2-x1, y1-y2)*180/Math.PI + rotation + 360)%360;
    const radius = fraction(original.getAttribute('r'),.5)*100;
    gradient = {svgAnimations:Array.from(original.children).filter(n=>['animate','animateTransform','set'].includes(n.localName)&&!n.hasAttribute('data-mf-paint-effect')).map(n=>({tag:n.localName,attributes:Object.fromEntries(Array.from(n.attributes).map(a=>[a.name,a.value]))})),type:original.localName === 'radialGradient' ? 'radial':'linear',sourceType:original.localName === 'radialGradient' ? 'radial':'linear',angle,radius,stops,svgAttributes:Object.fromEntries(Array.from(original.attributes).filter(a => !['id','href','xlink:href'].includes(a.name)).map(a=>[a.name,a.value])),sourceAngle:angle,sourceRadius:radius};
  }
  if (gradient && stored) {
    gradient.animate = stored.animate; gradient.intensity = stored.intensity; gradient.loop = stored.loop;
  }
  const c = color(value);
  const opacity = fraction(computed?.getPropertyValue(attr+'-opacity') || target?.getAttribute(attr+'-opacity'),paint[attr+'Opacity'] ?? 1);
  return {playbackSpeed:layerSpeedRatio({el:target}),effect:readPaintEffect(svg,target,attr,node),hex:gradient?.stops?.[0]?.hex || c.hex,alpha:gradient ? 1 : c.alpha*opacity,paintOpacity:gradient ? opacity : 1,gradientActive:!!gradient?.stops?.length,gradientData:gradient ? {...gradient,stops:gradient.stops.map(s=>({...s,pos:s.pos*100}))}:null};
}
export function applyPaint(svg, layer, targets) {
  const paint = layer.paintSettings;
  if (!paint || !targets.length) return;
  const defs = svg.querySelector('defs') || svg.insertBefore(document.createElementNS(ns,'defs'),svg.firstChild);
  for (const attr of ['fill','stroke']) {
    const gradient = attr === 'fill' ? paint.gradient : paint.strokeGradient;
    const id = 'layer-paint-grad-' + String(layer.id).replace(/[^a-zA-Z0-9_-]/g,'-') + (attr === 'stroke' ? '-stroke':'');
    if (gradient?.stops?.length) {
      const tag = gradient.type === 'radial' ? 'radialGradient':'linearGradient';
      let node = svg.getElementById(id);
      if (node?.localName !== tag) { node?.remove(); node = null; }
      if (!node) { node=document.createElementNS(ns,tag); node.id=id; defs.appendChild(node); }
      Array.from(node.attributes).filter(a=>a.name!=='id').forEach(a=>node.removeAttribute(a.name));
      const angle=Number(gradient.angle)||0, radius=Number(gradient.radius ?? 50);
      const preserve = gradient.svgAttributes && gradient.type===gradient.sourceType && angle===gradient.sourceAngle && radius===gradient.sourceRadius;
      if (preserve) Object.entries(gradient.svgAttributes).forEach(([key,value])=>node.setAttribute(key,value));
      else {
        node.setAttribute('gradientUnits','objectBoundingBox');
        if (tag==='radialGradient') { node.setAttribute('cx','50%'); node.setAttribute('cy','50%'); node.setAttribute('r',Math.max(.1,radius)+'%'); }
        else { node.setAttribute('x1','50%'); node.setAttribute('y1','100%'); node.setAttribute('x2','50%'); node.setAttribute('y2','0%'); node.setAttribute('gradientTransform','rotate('+angle+' .5 .5)'); }
      }
      const percentStops = gradient.stops.some(stop => Number(stop.pos) > 1);
      node.replaceChildren(...gradient.stops.map(stop=>{
        const n=document.createElementNS(ns,'stop'); n.setAttribute('offset',clamp(Number(stop.pos) / (percentStops ? 100 : 1))*100+'%'); n.setAttribute('stop-color',stop.hex); n.setAttribute('stop-opacity',clamp(stop.a ?? 1)); return n;
      }));
      if (!gradient.animate) (gradient.svgAnimations || []).forEach(source=>{
        if(!['animate','animateTransform','set'].includes(source.tag))return;
        const animation=document.createElementNS(ns,source.tag);
        Object.entries(source.attributes || {}).forEach(([key,value])=>{if(!/^on/i.test(key))animation.setAttribute(key,value);});node.append(animation);
      });
      if (gradient.animate) {
        const n=document.createElementNS(ns,'animateTransform');
        Object.entries({attributeName:'gradientTransform',type:'rotate',from:angle+' .5 .5',to:(angle+360*Number(gradient.intensity ?? 50)/100)+' .5 .5',dur:'6s',repeatCount:gradient.loop || 'indefinite'}).forEach(([k,v])=>n.setAttribute(k,v)); node.appendChild(n);
      }
      targets.forEach(t=>{t.setAttribute(attr,'url(#'+id+')');t.style.setProperty(attr,'url(#'+id+')');});
    } else if (paint[attr]) targets.forEach(t=>{t.setAttribute(attr,paint[attr]);t.style.setProperty(attr,paint[attr]);});
    if (paint[attr+'Opacity'] != null) targets.forEach(t=>{t.setAttribute(attr+'-opacity',paint[attr+'Opacity']);t.style.setProperty(attr+'-opacity',paint[attr+'Opacity']);});
    // Effect ownership and per-node clocks are synchronized once by the host.
  }
  if (paint.strokeWidth != null) targets.forEach(t=>{t.setAttribute('stroke-width',paint.strokeWidth);t.style.setProperty('stroke-width',paint.strokeWidth);});
}
