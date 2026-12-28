// SVG positive rotation is clockwise. An entrance ends at the neutral pose;
// an exit begins there. Full turns keep the existing pose at both boundaries.
export function rotationTransitionValues(inType, outType, box) {
  const direction = type => type === 'rotate-cw' ? 1 : type === 'rotate-ccw' ? -1 : 0;
  const incoming = direction(inType), outgoing = direction(outType);
  if (!incoming && !outgoing) return null;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  return [-360 * incoming, 0, 0, 360 * outgoing].map(angle => [angle, cx, cy].join(' ')).join(';');
}
