import { rotationTransitionValues } from './transition-rotation.js';

// Four equal 90-degree movements, with three short holds. The movements use
// 75% of the chosen transition duration; the three holds share the other 25%.
export function rotationTransitionTrack(inType, outType, box, times) {
  const smartIn = inType === 'smart-rotate-cw', smartOut = outType === 'smart-rotate-cw';
  if (!smartIn && !smartOut) {
    const values = rotationTransitionValues(inType, outType, box);
    return values ? {values, keyTimes:times.join(';')} : null;
  }
  const direction = type => ['rotate-cw','smart-rotate-cw'].includes(type) ? 1 : type === 'rotate-ccw' ? -1 : 0;
  const incoming = direction(inType), outgoing = direction(outType);
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const keys = [0], angles = [-360 * incoming];
  const add = (time, angle) => { keys.push(time); angles.push(angle); };
  const offsets = [9/48, 13/48, 22/48, 26/48, 35/48, 39/48, 1];
  const steps = [90, 90, 180, 180, 270, 270, 360];
  if (smartIn) offsets.forEach((offset, index) => add(times[1] * offset, -360 + steps[index]));
  else add(times[1], 0);
  add(times[2], 0);
  if (smartOut) offsets.forEach((offset, index) => add(times[2] + (1 - times[2]) * offset, steps[index]));
  else add(1, 360 * outgoing);
  return {values:angles.map(angle => [angle,cx,cy].join(' ')).join(';'), keyTimes:keys.join(';')};
}
