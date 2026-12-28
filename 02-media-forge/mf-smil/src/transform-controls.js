export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function applyTransform(data, patch = {}) {
  return Object.assign(data, patch);
}

export function resetTransform(data) {
  return Object.assign(data, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1 });
}

