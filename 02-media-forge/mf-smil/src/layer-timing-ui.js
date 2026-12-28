const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
import { normalizeTiming } from './timing-model.js';
import { attachTransitionControls } from './transition-ui.js';
export { normalizeTiming } from './timing-model.js';
export function syncTimingUI(layers, duration) {
  const byId = new Map(layers.map(l => [l.id, l]));
  document.querySelectorAll('[data-timing-layer]').forEach(root => {
    const layer = byId.get(root.dataset.timingLayer);
    if (!layer) return;
    const t = normalizeTiming(layer, duration);
    root.querySelectorAll('[data-time-field]').forEach(input => {
      const key = input.dataset.timeField;
      input.max = String(key === 'delay' || key === 'startTime' ? t.endTime : duration);
      input.min = String(key === 'endTime' ? t.startTime : 0);
      if (document.activeElement !== input || input.valueAsNumber !== t[key]) input.value = t[key].toFixed(2);
    });
    const clip = root.querySelector('.timing-clip');
    if (clip) {
      clip.style.left = (t.startTime / duration * 100) + '%';
      clip.style.width = ((t.endTime - t.startTime) / duration * 100) + '%';
      clip.title = t.startTime.toFixed(2) + '–' + t.endTime.toFixed(2) + ' s';
      const playhead = root.querySelector('.timing-project-end');
      playhead.textContent = duration.toFixed(2) + ' s';
      ['startTime','endTime'].forEach(key => {
        const handle = root.querySelector('[data-edge="' + key + '"]');
        handle.setAttribute('aria-valuemin', key === 'endTime' ? t.startTime : 0);
        handle.setAttribute('aria-valuemax', key === 'startTime' ? t.endTime : duration);
        handle.setAttribute('aria-valuenow', t[key]);
        handle.setAttribute('aria-valuetext', t[key].toFixed(2) + ' seconds');
      });
      root.refreshTransitions?.();
    }
  });
}
export function createTimingUI(layer, { getDuration, onChange, slider = false, numbers = true, transitions = null }) {
  const root = document.createElement('div');
  root.className = 'layer-timing-ui';
  root.dataset.timingLayer = layer.id;
  ['click', 'dblclick', 'keydown', 'pointerdown', 'dragstart'].forEach(type => root.addEventListener(type, e => { e.stopPropagation(); if (type === 'dragstart') e.preventDefault(); }));
  function commit() {
    normalizeTiming(layer, getDuration());
    onChange();
  }
  const fields = document.createElement('div');
  fields.className = 'timing-fields';
  for (const [key, title] of [['startTime','In · s'], ['endTime','Out · s']]) {
    const label = document.createElement('label');
    label.textContent = title;
    const input = document.createElement('input');
    input.type = 'number'; input.step = '0.01'; input.className = 'iinp-half timing-number';
    input.dataset.timeField = key;
    input.setAttribute('aria-label', layer.name + ' ' + title);
    input.value = normalizeTiming(layer, getDuration())[key].toFixed(2);
    input.min = '0'; input.max = String(getDuration());
    if (slider && numbers) input.id = key === 'startTime' ? 'ins-t-start' : 'ins-t-end';
    input.oninput = () => {
      if (input.value === '' || !Number.isFinite(input.valueAsNumber)) return;
      const t = normalizeTiming(layer, getDuration());
      t[key] = key === 'startTime' ? clamp(input.valueAsNumber, 0, t.endTime) : clamp(input.valueAsNumber, t.startTime, getDuration());
      commit();
    };
    input.onchange = () => { commit(); input.value = layer.timing[key].toFixed(2); };
    label.appendChild(input); fields.appendChild(label);
  }
  if (slider) {
    const scale = document.createElement('div'); scale.className = 'timing-scale';
    scale.innerHTML = '<span>0 s</span><span class="timing-project-end"></span>';
    scale.lastChild.textContent = getDuration().toFixed(2) + ' s';
    const track = document.createElement('div'); track.className = 'timing-track';
    const clip = document.createElement('div'); clip.className = 'timing-clip';
    clip.tabIndex = 0; clip.setAttribute('aria-label', 'Move layer time range');
    const grip = document.createElement('span'); grip.className = 'timing-grip'; grip.textContent = '⋮⋮';
    clip.appendChild(grip);
    for (const [key, label] of [['startTime','Layer in point'], ['endTime','Layer out point']]) {
      const handle = document.createElement('span'); handle.dataset.edge = key;
      handle.className = 'timing-edge ' + (key === 'startTime' ? 'timing-left' : 'timing-right');
      handle.tabIndex = 0; handle.setAttribute('role','slider'); handle.setAttribute('aria-label',label);
      clip.appendChild(handle);
    }
    track.appendChild(clip); root.append(scale, track);
    clip.onpointerdown = event => {
      if (event.button !== 0) return;
      event.preventDefault();
      const key = event.target.dataset.edge;
      const t = normalizeTiming(layer, getDuration());
      const initial = { start: t.startTime, end: t.endTime, x: event.clientX, width: track.getBoundingClientRect().width, duration: getDuration() };
      clip.setPointerCapture(event.pointerId);
      clip.onpointermove = e => {
        const delta = (e.clientX - initial.x) / Math.max(1, initial.width) * initial.duration;
        if (key === 'startTime') t.startTime = clamp(initial.start + delta, 0, initial.end);
        else if (key === 'endTime') t.endTime = clamp(initial.end + delta, initial.start, initial.duration);
        else {
          const start = clamp(initial.start + delta, 0, initial.duration - (initial.end - initial.start));
          t.startTime = start; t.endTime = start + initial.end - initial.start;
        }
        t.startTime = Math.round(t.startTime * 100) / 100;
        t.endTime = Math.round(t.endTime * 100) / 100;
        commit();
      };
      const finish = () => { clip.onpointermove = null; clip.onpointerup = null; clip.onpointercancel = null; commit(); };
      clip.onpointerup = finish; clip.onpointercancel = finish;
    };
    clip.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const t = normalizeTiming(layer, getDuration()), duration = getDuration();
      const key = event.target.dataset.edge;
      const delta = (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 0.1 : 0.01);
      if (key) t[key] = clamp(event.key === 'Home' ? 0 : event.key === 'End' ? duration : t[key] + delta, key === 'endTime' ? t.startTime : 0, key === 'startTime' ? t.endTime : duration);
      else {
        const span = t.endTime - t.startTime;
        t.startTime = clamp(event.key === 'Home' ? 0 : event.key === 'End' ? duration - span : t.startTime + delta, 0, duration - span);
        t.endTime = t.startTime + span;
      }
      commit();
    };
  }
  if (numbers) root.appendChild(fields);
  if (slider && (transitions || layer.el)) attachTransitionControls(root, transitions || {getTarget: () => layer.el, getRange: () => normalizeTiming(layer,getDuration()), onChange});
  return root;
}
