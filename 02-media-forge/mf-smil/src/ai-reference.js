import { compactSvg } from './thumbnails.js';

let currentReference = null;

function extractDominantSvgColors(layer) {
  const colors = new Set();
  try {
    const source = new XMLSerializer().serializeToString(layer.el);
    (source.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsl\([^)]+\)/g) || [])
      .slice(0, 12)
      .forEach(color => colors.add(color));
  } catch {}
  return [...colors].slice(0, 8);
}

function extractStrokeStyle(layer) {
  const hints = [];
  try {
    layer.el.querySelectorAll('[stroke]').forEach(element => {
      const stroke = element.getAttribute('stroke');
      if (stroke && stroke !== 'none') hints.push(`${stroke} w${element.getAttribute('stroke-width') || 1}`);
    });
  } catch {}
  return [...new Set(hints)].slice(0, 4).join(', ') || 'none';
}

function extractFillStyle(layer) {
  const hints = [];
  try {
    layer.el.querySelectorAll('[fill]').forEach(element => {
      const fill = element.getAttribute('fill');
      if (fill && fill !== 'none' && !fill.startsWith('url(')) hints.push(fill);
    });
  } catch {}
  return [...new Set(hints)].slice(0, 4).join(', ') || 'none';
}

function extractEffects(layer) {
  const effects = [];
  try {
    const root = layer.el;
    if (root.querySelector('[filter]')) effects.push('filter/glow');
    if (root.querySelector('feGaussianBlur')) effects.push('blur');
    if (root.querySelector('linearGradient')) effects.push('linear-gradient');
    if (root.querySelector('radialGradient')) effects.push('radial-gradient');
    if (root.querySelector('animate')) effects.push('SMIL-animate');
    if (root.querySelector('animateTransform')) effects.push('SMIL-transform');
    if (root.querySelector('clipPath')) effects.push('clip-path');
    if (root.querySelector('mask')) effects.push('mask');
  } catch {}
  return effects.join(', ') || 'none';
}

function extractAnimationHints(layer) {
  let count = 0;
  let maxDuration = 0;
  try {
    layer.el.querySelectorAll('animate,animateTransform,animateMotion').forEach(element => {
      count += 1;
      const raw = element.getAttribute('dur') || '0s';
      const seconds = raw.endsWith('ms') ? parseFloat(raw) / 1000 : parseFloat(raw);
      if (seconds > maxDuration) maxDuration = seconds;
    });
  } catch {}
  return count ? `${count} animations, max dur ${maxDuration.toFixed(1)}s` : 'static';
}

function extractLayerStyleReference(layer) {
  let rawSvgSample = '';
  try { rawSvgSample = compactSvg(new XMLSerializer().serializeToString(layer.el), 4000); } catch {}
  const shapes = new Set();
  try {
    ['rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline', 'line', 'text']
      .forEach(tag => { if (layer.el.querySelector(tag)) shapes.add(tag); });
  } catch {}
  return {
    id: layer?.id,
    name: layer?.name || 'Untitled layer',
    role: layer?.role || 'Custom',
    family: layer?.role || layer?.type || 'Custom',
    type: layer?.type || 'svg',
    colors: extractDominantSvgColors(layer),
    dominantColors: extractDominantSvgColors(layer),
    strokeStyle: extractStrokeStyle(layer),
    fillStyle: extractFillStyle(layer),
    effects: extractEffects(layer),
    filterHints: extractEffects(layer),
    shapeHints: [...shapes].join(', ') || 'unknown',
    animationHints: extractAnimationHints(layer),
    rawSvgSample,
  };
}

function setAIReferenceLayer(layer) {
  currentReference = extractLayerStyleReference(layer);
  return currentReference;
}

function clearAIReferenceLayer() {
  currentReference = null;
}

function buildAIReferencePromptBlock() {
  if (!currentReference) return '';
  const ref = currentReference;
  return `\n\nStyle reference (layer "${ref.name}", role/family: ${ref.role}/${ref.family}):
- Dominant colors: ${ref.dominantColors.join(', ') || 'none'}
- Fill: ${ref.fillStyle}
- Stroke: ${ref.strokeStyle}
- Effects/filter hints: ${ref.filterHints}
- SVG sample (compact):\n${ref.rawSvgSample}`;
}

export {
  setAIReferenceLayer,
  clearAIReferenceLayer,
  extractLayerStyleReference,
  buildAIReferencePromptBlock,
};

export const AI_STYLE_PRESETS = Object.freeze({
  'clean-vector': 'Clean vector logo: centered, transparent background, simple geometry, readable at 64px, no tiny details, no text unless requested, SVG-friendly.',
  'neon-cyber': 'Neon cyber logo: centered, transparent background, clean cyan/orange glow, simple geometry, readable at 64px, SVG-friendly.',
  'metallic-emblem': 'Metallic emblem: centered, transparent background, strong silhouette, restrained bevel/gradient hints, readable at 64px, SVG-friendly.',
  metallic: 'Premium metallic emblem with beveled edges and a strong SVG-friendly silhouette.',
  glassmorphism: 'Glassmorphism badge with translucent panels, soft glow, and simple SVG-friendly geometry.',
  'glassmorphism-badge': 'Glassmorphism badge: centered, transparent background, simple geometry, readable at 64px, no tiny details.',
  'blueprint-technical': 'Blueprint technical mark: centered, transparent background, thin construction strokes, simple geometry, readable at 64px.',
  blueprint: 'Technical blueprint style with thin construction lines, grid hints, and cyan on dark blue.',
  'media-forge': 'Media Forge orange/cyan: dark-tech visual language, clean vector strokes, orange primary, cyan highlights, SMIL-ready.',
  'smart-dark': 'SmΔrt Collection dark glass: professional dark glass panels with purple/cyan accents and restrained glow.',
  'favicon-safe': 'Favicon-safe logo: centered, transparent background, extremely simple geometry, readable at 16px/32px/64px, no text unless requested.',
  'stroke-only-svg': 'Stroke-only SVG logo: centered, transparent background, simple geometry, no fills, readable at 64px.',
  'animated-smil-ready': 'Animated SMIL-ready logo: centered, transparent background, simple geometry, subtle declarative SMIL animation only.',
  'flat-minimal': 'Minimal flat icon with solid fills, no outlines, geometric shapes, and two or three colors maximum.',
  'futuristic-hud': 'Futuristic HUD mark with clean reticle geometry, cyan/green accents, and readable silhouette.',
  sticker: 'Bold sticker/mascot style with thick outline, vivid fill, and strong small-size readability.',
  'app-icon': 'App icon style with centered symbol and a clean scalable SVG composition.',
  custom: '',
});

