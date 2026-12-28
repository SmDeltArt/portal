import { timingStart } from './timing-model.js';
import { speedRatio, mediaTimeFor,sourceDurationFor,sourceBounds } from './animation-speed.js';
export function audioTrack(layer, overlay, duration, name) {
  const t = layer.timing || {}, start = timingStart(t), sourceDuration = sourceDurationFor(layer,overlay.el);
  return { name, volume: overlay.el.volume, muted: overlay.el.muted, start, end: Math.min(duration, Number(t.endTime ?? duration)), speed: speedRatio(t), sourceDuration: Number.isFinite(sourceDuration)?sourceDuration:null, trimStart: Number.isFinite(sourceDuration)&&sourceDuration>0?mediaTimeFor(t,start,sourceDuration):Math.max(0, Number(t.trimStart) || 0), trimEnd: Number.isFinite(sourceBounds(t,sourceDuration).end) ? sourceBounds(t,sourceDuration).end : null, loop: !!t.loop };
}
export function audioFilter(track, duration) {
  let speed = track.speed; const tempo = [];
  while (speed > 2) { tempo.push('atempo=2'); speed /= 2; }
  while (speed < .5) { tempo.push('atempo=0.5'); speed *= 2; }
  tempo.push('atempo=' + speed);
  return 'atrim=start=' + track.trimStart + (track.trimEnd !== null ? ':end=' + track.trimEnd : '') + ',asetpts=PTS-STARTPTS,' + (track.loop ? 'aloop=loop=-1:size=2147483647,' : '') + tempo.join(',') + ',atrim=duration=' + Math.max(0, Math.min(duration, track.end) - track.start) + ',asetpts=PTS-STARTPTS,volume=' + track.volume + ',adelay=' + Math.round(track.start * 1000) + ':all=1';
}
