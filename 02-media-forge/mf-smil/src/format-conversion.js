export const FORMATS = Object.freeze({
  '1:1':  [1080, 1080],
  '9:16': [1080, 1920],
  '16:9': [1920, 1080],
  '22:9': [1500, 500],
});

export function getSemanticFormatKey(w, h) {
  if (Number(w) === 1080 && Number(h) === 1080) return '1:1';
  if (Number(w) === 1080 && Number(h) === 1920) return '9:16';
  if (Number(w) === 1920 && Number(h) === 1080) return '16:9';
  if (Number(w) === 1500 && Number(h) === 500) return '22:9';
  return `custom:${w}x${h}`;
}

export function preserveRelativePosition(x, y, oldW, oldH, newW, newH) {
  return { x: oldW ? x / oldW * newW : 0, y: oldH ? y / oldH * newH : 0 };
}
