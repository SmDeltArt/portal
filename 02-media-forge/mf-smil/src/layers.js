export function layerLabel(layer) {
  return layer?.name || layer?.id || 'Untitled layer';
}

export function getLayerFamily(layer) {
  const value = `${layer?.role || ''} ${layer?.type || ''} ${layer?.name || ''}`.toLowerCase();
  if (/background|backdrop|bg/.test(value)) return 'background';
  if (/logo|icon|badge/.test(value)) return 'logo';
  if (/text|title|subtitle|caption|footer|watermark/.test(value) || layer?.type === 'text') return 'text';
  if (/effect|glow|particle|overlay/.test(value)) return 'effect';
  return 'custom';
}

export function isLogoLike(layer) {
  return getLayerFamily(layer) === 'logo';
}

export function isTextLike(layer) {
  return getLayerFamily(layer) === 'text';
}

export function isBackgroundLike(layer) {
  return getLayerFamily(layer) === 'background';
}

