import { rememberAnimationTiming } from './animation-speed.js';
// Derive a conservative visible envelope from SVG opacity/keyTimes and clocks.
// Repeating or frozen-visible artwork remains available through project end.
const animationTags = new Set(['animate','animateTransform','animateMotion','animateColor','set']);
const generated = a => a.hasAttribute('data-mf-transition') || a.hasAttribute('data-mf-text-timing') || a.hasAttribute('data-mf-paint-effect');
function seconds(value) {
  const match = String(value ?? '').trim().match(/^([-+]?[0-9]*\.?[0-9]+)(ms|s|min|h)?$/);
  return match ? Number(match[1]) * ({ms:.001,s:1,min:60,h:3600}[match[2] || 's']) : null;
}
function clock(animation, duration) {
  const source=attr=>attr==='repeatCount'?animation.getAttribute(attr):animation.getAttribute(attr==='begin'?'data-mf-original-begin':'data-mf-speed-'+attr)??animation.getAttribute(attr);
  const starts = (source('begin') || '0s').split(';').map(seconds).filter(n => n !== null);
  const start = starts.length ? Math.max(0, Math.min(...starts)) : 0;
  const dur = seconds(source('dur'));
  const repeat = source('repeatCount');
  const repeatDur = seconds(source('repeatDur'));
  const repeating = repeat === 'indefinite' || source('repeatDur') === 'indefinite';
  let end = dur === null || repeating ? duration : start + dur * Math.max(1, Number(repeat) || 1);
  if (repeatDur !== null) end = Math.min(end, start + repeatDur);
  const explicitEnd = seconds(source('end'));
  if (explicitEnd !== null) end = Math.min(end, explicitEnd);
  return { start, dur, end: Math.min(duration, end), repeating };
}
export function detectLayerTiming(root, duration) {
  // This import's actual authored begins are the baseline, including any
  // timing already baked into a library asset. Never add its in-point twice.
  root.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set').forEach(a => {
    if (!generated(a)) rememberAnimationTiming(a);
  });
  function envelope(node, inherited) {
    if (['defs','style','title','desc','metadata'].includes(node.localName) || animationTags.has(node.localName)) return null;
    let range = [...inherited];
    const ownOpacity = node.style?.opacity || node.getAttribute('opacity');
    const initial = ownOpacity === null || ownOpacity === '' ? 1 : Number(ownOpacity);
    const fades = Array.from(node.children).filter(a => animationTags.has(a.localName) && !generated(a) && a.getAttribute('attributeName') === 'opacity');
    if (fades.length) {
      const windows = fades.map(a => {
        const c = clock(a, duration);
        const values = a.hasAttribute('values') ? a.getAttribute('values').split(';').map(Number) : [Number(a.getAttribute('from') ?? initial), Number(a.getAttribute('to') ?? initial)];
        const first = values.findIndex(n => n > 0);
        if (first < 0) return initial > 0 && c.start > 0 ? [0,c.start] : null;
        const times = a.hasAttribute('keyTimes') ? a.getAttribute('keyTimes').split(';').map(Number) : values.map((_,i) => i / Math.max(1,values.length - 1));
        const last = values.reduce((p,n,i) => n > 0 ? i : p, first);
        const discrete = a.localName === 'set' || a.getAttribute('calcMode') === 'discrete';
        const firstTime = times[discrete ? first : Math.max(0,first - 1)] || 0;
        const lastTime = times[Math.min(values.length - 1,last + 1)] ?? 1;
        const start = initial > 0 && c.start > 0 ? 0 : c.start + (c.dur || 0) * firstTime;
        const freeze = a.getAttribute('fill') === 'freeze' && values.at(-1) > 0;
        const end = freeze ? duration : c.repeating ? c.end : c.end - (c.dur || 0) * (1 - lastTime);
        return [start, Math.min(duration, end)];
      }).filter(Boolean);
      if (!windows.length) return null;
      range = [Math.max(range[0], Math.min(...windows.map(w => w[0]))), Math.min(range[1], Math.max(...windows.map(w => w[1])))];
    } else if (initial === 0 || node.style?.display === 'none' || node.getAttribute('display') === 'none') return null;
    const children = Array.from(node.children).filter(n => !animationTags.has(n.localName) && !['defs','style','title','desc','metadata'].includes(n.localName));
    if (!children.length || ['text','image','use','foreignObject'].includes(node.localName)) return range;
    const visible = children.map(child => envelope(child, range)).filter(r => r && r[1] > r[0]);
    return visible.length ? [Math.min(...visible.map(r => r[0])), Math.max(...visible.map(r => r[1]))] : null;
  }
  const animations = Array.from(root.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set')).filter(a=>!generated(a));
  const holds = animations.some(a => a.getAttribute('fill') === 'freeze');
  const naturalEnd = !animations.length || holds ? duration : Math.max(...animations.map(a => clock(a, duration).end));
  const range = envelope(root, [0,naturalEnd]) || [0,duration];
  const authoredStart = animations.length ? Math.min(...animations.map(a => clock(a, duration).start)) : 0;
  const startTime = Math.max(0, Math.min(duration, Math.max(range[0], authoredStart)));
  const endTime = Math.max(startTime, Math.min(duration, range[1]));
  return { startTime, endTime, delay: startTime, placementVersion: 2, loop: false, sourceStart: startTime };
}
