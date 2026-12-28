let session = null;
const resources = new Set();
const state = { count: 0, bytes: 0, raw: 0, frame: null, stage: 'Idle', formats: {} };
export function currentCapturedFrame(){return session?state.frame:null;}
let panel;
function render() {
  if (!panel) return;
  panel.querySelector('[data-stop]').hidden = !session;
  panel.querySelector('[data-stop]').disabled = !!session?.signal.aborted;
  panel.querySelector('[data-clean]').disabled = !!session;
  panel.querySelectorAll('[data-offers] button').forEach(button=>{button.disabled=!!session||button.dataset.busy==='true';});
  panel.querySelector('output').textContent = state.count + ' frames · ' + (state.bytes / 1048576).toFixed(1) + ' MiB blobs · ' + state.stage + ' · raw ≈ ' + (state.raw / 1048576).toFixed(1) + ' MiB';
  panel.querySelector('[data-formats]').textContent = Object.entries(state.formats).map(([f, s]) => f.toUpperCase() + ': ' + s).join(' · ');
}
export function attachExportActivity(parent) {
  if (panel) return;
  panel = document.createElement('div'); panel.className = 'export-resources';
  panel.innerHTML = '<button class="btn" type="button" data-stop hidden style="color:#f87171;border-color:#ef4444">Stop Batch</button> <button class="btn" type="button" data-clean title="Cancel an active export before cleaning; source assets are never removed">Clean Frame Blobs</button><output style="display:block;font-size:9px;overflow-wrap:anywhere"></output><div data-formats style="font-size:9px;overflow-wrap:anywhere" aria-live="polite"></div><div data-offers></div>';
  parent.append(panel);
  panel.querySelector('[data-stop]').onclick = cancelExport;
  panel.querySelector('[data-clean]').onclick = cleanExportResources;
  render();
}
export function isExporting() { return !!session; }
export function exportSignal() { return session?.signal; }
export function checkExport() { if (session?.signal.aborted) throw new DOMException('Export cancelled', 'AbortError'); }
export function cancelExport() { if (session) { session.abort(); state.stage = 'Cancelling…'; render(); } }
export function onExportCancel(callback) {
  const signal = exportSignal();
  if (signal?.aborted) callback(); else signal?.addEventListener('abort', callback, { once: true });
  return () => signal?.removeEventListener('abort', callback);
}
export function trackExportResource(cleanup) { resources.add(cleanup); return () => resources.delete(cleanup); }
export function exportMemory(patch) { Object.assign(state, patch); render(); if(Object.hasOwn(patch,'frame'))globalThis.document?.dispatchEvent?.(new Event('studio:export-frame')); }
export function formatStatus(format, status) { state.formats[format] = status; render(); }
export function cleanExportResources() {
  if (session) return false;
  for (const cleanup of resources) { try { cleanup(); } catch {} }
  resources.clear(); panel?.querySelector('[data-offers]').replaceChildren();
  Object.assign(state, { count: 0, bytes: 0, raw: 0, stage: 'Cleaned' }); render(); return true;
}
export function offerExport(label, save, recovery = false) {
  if (!panel) return;
  const button = document.createElement('button'); button.className = 'btn'; button.type = 'button'; button.textContent = label;
  button.disabled=!!session;
  button.onclick = async () => { button.dataset.busy='true';button.disabled = true; try { await save(); button.remove(); } catch (e) { button.disabled = false; button.title = e.message; } finally {delete button.dataset.busy;render();} };
  if(recovery)button.setAttribute('data-recovery','true');
  panel.querySelector('[data-offers]').append(button);
  return button;
}
export function beginExport({ keepResources = false } = {}) {
  if (session) return null;
  if(!keepResources&&panel?.querySelector('[data-recovery]')&&!confirm('Starting another export discards completed outputs held for recovery. Continue without saving them?'))return null;
  if(!keepResources)cleanExportResources();
  const controller = new AbortController(); session = controller;
  Object.assign(state, { count: 0, bytes: 0, raw: 0, frame: null, stage: 'Preparing', formats: {} });
  const controls = [...document.querySelectorAll('.export-control button, .export-control select, .export-control input, #webm-btn, #mp4-btn, #gif-btn, #webp-btn, #frames-btn, #btn-play, #btn-pause, #btn-prev-frame, #btn-next-frame, #btn-play ~ label input, #tl-scrubber, .timing-speed input, .layer-timing-ui input, #project-dur, #repeat-select, .caption-tools button, .caption-tools input, .caption-tools select')];
  const disabled = controls.map(control => control.disabled); controls.forEach(control => { control.disabled = true; }); render();
  return () => {
    if (session !== controller) return;
    for (const format of Object.keys(state.formats)) if (['Pending', 'Capturing', 'Encoding'].includes(state.formats[format])) state.formats[format] = controller.signal.aborted ? 'Cancelled' : 'Failed';
    session = null; state.stage = controller.signal.aborted ? 'Cancelled' : 'Idle';
    controls.forEach((control, index) => { control.disabled = disabled[index]; }); render();
  };
}
