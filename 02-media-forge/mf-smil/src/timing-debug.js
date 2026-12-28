import {sourceDurationFor,adjustedDuration,compositionTimeFor,speedRatio,mediaTimeFor} from './animation-speed.js';
import {projectFPS} from './state.js';
import {currentCapturedFrame} from './export-activity.js';
export function timingDebug(layer,{timeline,video,getDuration,svg}) {
  const details=document.createElement('details');details.className='ctrl-section timing-debug';
  const summary=document.createElement('summary');summary.className='ctrl-label';summary.textContent='Timing Debug';
  const output=document.createElement('pre');output.className='info-line';output.style.cssText='white-space:pre-wrap;font-size:9px;line-height:1.6;margin:6px 0';
  details.append(summary,output);
  const value=n=>Number.isFinite(n)?n.toFixed(4):'Unknown';
  function refresh(){
    if(!details.isConnected){document.removeEventListener('studio:timeline',refresh);document.removeEventListener('studio:export-frame',refresh);video?.removeEventListener('seeked',refresh);return;}
    if(!details.open)return;
    const duration=sourceDurationFor(layer,video),t=layer.timing||{},time=timeline.currentTime,fps=projectFPS(svg());
    output.textContent=[
      'Source duration: '+value(duration)+' s', 'Source periods: '+(t.sourceAnimationPeriods?.join(', ')||'—')+' s', 'Finite sequence: '+value(t.finiteSequenceDuration)+' s', 'Composition loop: '+value(Number(t.compositionLoopDuration)||null)+' source s', 'Project duration: '+value(getDuration())+' s',
      'Adjusted layer duration: '+value(adjustedDuration(t,duration))+' s', 'Speed ratio: '+speedRatio(t)+'×',
      'Project playhead: '+value(time)+' s','Calculated source time: '+value(layer.type==='svg'?compositionTimeFor(t,time):mediaTimeFor(t,time,duration))+' s',
      'Video currentTime: '+value(video?.currentTime)+' s','Video playbackRate: '+value(video?.playbackRate),
      'Export FPS: '+fps,'Captured frame: '+(currentCapturedFrame()??'—'),
      'Timing mode: '+(t.mode||(layer.animMode==='fit'?'fitted':'original'))
    ].join('\n');
  }
  details.addEventListener('toggle',refresh);document.addEventListener('studio:timeline',refresh);document.addEventListener('studio:export-frame',refresh);video?.addEventListener('seeked',refresh);
  return details;
}
