const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const number = (value, fallback) => value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : fallback;
// Delay and the range's in-point are the same project-clock position.
// Old saves used an additional delay: fold it into the in-point once.
export function timingStart(timing = {}) {
  const start = Math.max(0, number(timing.startTime, 0));
  return start + (timing.placementVersion === 2 ? 0 : Math.max(0, number(timing.delay, 0)));
}
export function normalizeTiming(layer, duration) {
  const t = layer.timing || (layer.timing = {});
  t.startTime = clamp(timingStart(t), 0, duration);
  t.endTime = clamp(number(t.endTime, duration), t.startTime, duration);
  t.delay = t.startTime;
  t.placementVersion = 2;
  return t;
}
