import { projectFPS } from './state.js';
export function attachPlaybackToolbar(timeline, getSvg, onFPSChange = () => {}) {
  const play = document.getElementById('btn-play'), pause = document.getElementById('btn-pause');
  const row = play.parentElement;
  row.style.flexWrap = 'wrap';
  const previous = document.createElement('button'), next = document.createElement('button'), display = document.createElement('output');
  previous.id = 'btn-prev-frame'; next.id = 'btn-next-frame'; previous.textContent = '◀|'; next.textContent = '|▶';
  for (const button of [previous,next]) { button.className = 'btn'; button.type = 'button'; button.style.padding = '5px'; }
  previous.title = 'Previous frame'; next.title = 'Next frame'; previous.setAttribute('aria-label', previous.title); next.setAttribute('aria-label', next.title);
  display.id = 'tl-frame-display'; display.style.cssText = 'display:block;width:100%;font-size:10px;font-variant-numeric:tabular-nums';
  row.insertBefore(previous, pause.nextSibling); row.insertBefore(next, previous.nextSibling); row.append(display);
  const fpsLabel=document.createElement('label');fpsLabel.style.cssText='font-size:9px;display:flex;align-items:center;gap:3px';fpsLabel.textContent='FPS';const fpsInput=document.createElement('input');fpsInput.type='number';fpsInput.min='1';fpsInput.step='.001';fpsInput.value=projectFPS(getSvg());fpsInput.style.cssText='width:48px;background:transparent;color:inherit;border:1px solid #ffffff33';fpsInput.setAttribute('aria-label','Project export and frame navigation FPS');fpsInput.onchange=()=>{const svg=getSvg(),value=fpsInput.valueAsNumber;if(!svg||!Number.isFinite(value)||value<=0){fpsInput.value=projectFPS(svg);return;}svg.setAttribute('data-mf-fps',value);onFPSChange();sync();};fpsLabel.append(fpsInput);row.append(fpsLabel);
  let stopped = !timeline.playing;
  play.removeAttribute('onclick'); pause.removeAttribute('onclick');
  function sync() {
    if(timeline.playing)stopped=false;
    if(document.activeElement!==fpsInput)fpsInput.value=projectFPS(getSvg());
    const fps = projectFPS(getSvg()), total = Math.max(1, Math.ceil(timeline.duration * fps));
    display.textContent = timeline.currentTime.toFixed(3) + 's · ' + (Math.min(total - 1, Math.floor(timeline.currentTime * fps + 1e-7)) + 1) + ' / ' + total;
    play.textContent = timeline.playing || !stopped ? '■ Stop' : '▶ Play'; pause.textContent = timeline.playing ? '⏸ Pause' : '▶ Resume';
    play.classList.toggle('active', timeline.playing); pause.classList.toggle('active', !timeline.playing);
  }
  play.onclick = () => { if (timeline.playing || !stopped) { timeline.stop(); stopped = true; } else { timeline.play(); stopped = false; } sync(); };
  pause.onclick = () => { if (timeline.playing) timeline.pause(); else { timeline.play(); stopped = false; } sync(); };
  function step(direction) { const fps = projectFPS(getSvg()); timeline.pause(); stopped = false; const current = Math.round(timeline.currentTime * fps); timeline.seek(Math.max(0,Math.min(Math.ceil(timeline.duration * fps)-1,current+direction))/fps); sync(); }
  previous.onclick = () => step(-1); next.onclick = () => step(1);
  document.addEventListener('studio:timeline', sync); sync();
}
