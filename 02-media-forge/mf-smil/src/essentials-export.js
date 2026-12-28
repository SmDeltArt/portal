import { isExporting } from './export-activity.js';
import { getExportPreferences } from './export-controls.js';
import { layerExportBounds } from './layer-export-bounds.js';
import { projectFPS } from './state.js';

// Presentation adapter: all export buttons, callbacks and preferences remain owned
// by the existing controls. No renderer, timeline, project or store is created.
export function attachEssentialsExport({ getSelection, getSvg, getSize, getDuration, getName }) {
  const root = document.getElementById('smil-studio-root');
  const mode = document.getElementById('tools-view');
  const toolbar = document.getElementById('essentials-toolbar');
  const open = document.getElementById('essentials-export-open');
  const drawer = document.getElementById('essentials-export-drawer');
  const scope = document.getElementById('essentials-export-target');
  const info = document.getElementById('essentials-export-info');
  const slot = document.getElementById('essentials-export-controls');
  const activity = document.getElementById('essentials-export-activity');
  const hint = document.getElementById('essentials-selection-hint');
  const close = document.getElementById('essentials-export-close');
  const playback = document.getElementById('btn-play').parentElement;
  const playbackHome = document.createComment('Essentials playback home');
  playback.before(playbackHome);
  const homes = new Map(), adapted = new Map();
  let current = null, returnFocus = open, essentials = false;
  const own = node => { if (node && !homes.has(node)) { const marker = document.createComment('Essentials export home'); node.before(marker); homes.set(node, marker); } };
  const restore = node => { const marker = homes.get(node); if (marker?.parentNode) marker.after(node); };
  const single = () => { const selected = getSelection(); return selected.length === 1 && ['svg', 'custom', 'image', 'video'].includes(selected[0].type) && selected[0].el ? selected[0] : null; };
  const globalRow = document.querySelector('#global-export-control .export-control');
  own(globalRow);
  function adapt(row) {
    if (adapted.has(row)) return;
    const select = row.querySelector('select');
    const picker = row.querySelector('.export-batch-picker');
    const toggle = row.querySelector('.export-batch');
    const menu = row.querySelector('.export-batch-menu');
    const save = row.querySelector('.export-save');
    const details = document.createElement('details'); details.className = 'essentials-batch';
    const summary = document.createElement('summary'); summary.textContent = 'Batch'; details.append(summary);
    const options = document.createElement('section'); options.className = 'essentials-format-options'; options.setAttribute('aria-label', 'Format settings');
    const formatInfo = document.createElement('p'); options.append(formatInfo);
    const size = menu.querySelector('.export-size');
    const sizeHome = size ? document.createComment('Layer size home') : null;
    if (size) { size.before(sizeHome); options.append(size); }
    toggle.before(details); details.append(toggle, menu); row.append(options);
    const placeholder = new Option('Choose a format…', ''); placeholder.disabled = true; select.prepend(placeholder);
    const previous = select.value; select.value = '';
    const originalSync = row.syncBatch;
    let selectedFormat = false;
    const sync = () => {
      originalSync();
      if (!essentials) return;
      if (!selectedFormat) select.value = '';
      select.hidden = false; picker.hidden = true;
      const batch = toggle.getAttribute('aria-pressed') === 'true';
      menu.hidden = !batch; menu.style.position = 'static';
      // Editable project packages keep their original File menu route. Hide only
      // their presentation; never rewrite saved global/batch preferences.
      [...select.options].forEach(o => { if (['project', 'json'].includes(o.value)) o.hidden = true; });
      menu.querySelectorAll('input[data-format]').forEach(input => { input.parentElement.hidden = ['project', 'json'].includes(input.value) && !input.checked; });
      options.hidden = !selectedFormat && !batch;
      const f = select.value;
      const animated = ['mp4', 'webm', 'webp', 'gif', 'frames'].includes(f);
      const formatText = batch ? 'Uses each chosen format’s existing settings.' : f === 'svg' ? 'Animated SVG · authored animation retained' : animated ? 'Full project range · ' + projectFPS(getSvg()) + ' FPS' : 'Current playhead · ' + (f === 'jpg' ? 'JPG · opaque background' : 'PNG · transparent');
      if (formatInfo.textContent !== formatText) formatInfo.textContent = formatText;
      save.textContent = batch ? 'Download batch ZIP' : 'Download';
      save.setAttribute('aria-label', save.textContent);
      save.disabled = isExporting() || (!batch && !selectedFormat) || (batch && !menu.querySelector('input[data-format]:checked:not([value="project"]):not([value="json"])'));
      toggle.disabled = isExporting();
    };
    row.syncBatch = sync;
    const change = select.onchange;
    select.onchange = event => { change?.call(select, event); selectedFormat = !!select.value; sync(); updateInfo(); };
    const onToggle = () => { sync(); updateInfo(); };
    const onMenu = () => { sync(); updateInfo(); };
    const onClick = event => { if (event.target === save) sync(); };
    toggle.addEventListener('click', onToggle);
    menu.addEventListener('change', onMenu);
    row.addEventListener('input', updateInfo);
    row.addEventListener('click', onClick);
    adapted.set(row, { select, picker, toggle, menu, save, details, options, placeholder, previous, size, sizeHome, originalSync, change, onToggle, onMenu, onClick, sync, selected: () => selectedFormat });
    sync();
  }
  function undoAdapt(row) {
    const a = adapted.get(row); if (!a) return;
    a.toggle.removeEventListener('click', a.onToggle);
    a.menu.removeEventListener('change', a.onMenu);
    row.removeEventListener('input', updateInfo);
    row.removeEventListener('click', a.onClick);
    if (a.sizeHome) a.sizeHome.after(a.size);
    a.details.before(a.toggle, a.menu); a.details.remove(); a.options.remove();
    a.menu.style.position = '';
    a.placeholder.remove(); if (!a.selected()) a.select.value = getExportPreferences()[a.select.dataset.exportScope];
    [...a.select.options].forEach(o => o.hidden = false);
    a.menu.querySelectorAll('input[data-format]').forEach(input => input.parentElement.hidden = false);
    a.save.textContent = '⤓'; a.save.setAttribute('aria-label', a.select.dataset.exportScope === 'layer' ? 'Export layer' : 'Save / export project');
    a.select.onchange = a.change;
    row.syncBatch = a.originalSync; row.syncBatch(); adapted.delete(row);
  }
  function updateInfo() {
    if (!essentials || !current || isExporting()) return;
    const layer = scope.value === 'layer' ? single() : null;
    const b = layer ? layerExportBounds(layer, getSvg()) : getSize();
    const inputs = current.querySelectorAll('.export-size input');
    const size = layer && inputs.length === 2 ? { width: Number(inputs[0].value) || b.width, height: Number(inputs[1].value) || b.height } : b;
    const label = layer ? layer.name : getName();
    const text = label + ' · ' + Math.ceil(size.width) + ' × ' + Math.ceil(size.height) + ' px · ' + Number(getDuration()).toFixed(3).replace(/0+$/, '').replace(/\.$/, '') + ' s';
    if (info.textContent !== text) info.textContent = text;
    const input = current.querySelector('.export-name');
    input?.setAttribute('aria-describedby', info.id);
  }
  function refresh() {
    if (!essentials) return;
    const layer = single();
    scope.options[1].disabled = !layer;
    hint.textContent = layer ? '' : getSelection().length > 1 ? 'Select one compatible layer to export it independently.' : 'Select an SVG, image or video layer to export it independently.';
    scope.disabled = isExporting(); mode.disabled = isExporting();
    if (isExporting()) return;
    if (scope.value === 'layer' && !layer) scope.value = 'project';
    const row = scope.value === 'project' ? globalRow : document.querySelector('#inspector-panel .export-control') || (current?.querySelector('select')?.dataset.exportScope === 'layer' ? current : null);
    if (row && row !== current) {
      if (current) { undoAdapt(current); restore(current); }
      own(row); current = row; adapt(row); slot.replaceChildren(row);
    }
    if (current) { current.syncName?.(); adapted.get(current)?.sync(); updateInfo(); }
    const panel = document.querySelector('.export-resources');
    if (panel && panel.parentElement !== activity) { own(panel); activity.append(panel); }
    for (const id of ['webm-status', 'webm-progress-wrap']) { const node = document.getElementById(id); if (node && node.parentElement !== activity) { own(node); activity.append(node); } }
    const status = document.getElementById('webm-status'); status?.setAttribute('role', 'status');
  }
  function position() { drawer.style.top = Math.max(0, toolbar.getBoundingClientRect().bottom) + 'px'; }
  function show() { returnFocus = document.activeElement; refresh(); position(); drawer.hidden = false; open.setAttribute('aria-expanded', 'true'); close.focus(); }
  function hide() { drawer.hidden = true; open.setAttribute('aria-expanded', 'false'); (returnFocus?.isConnected ? returnFocus : open).focus(); }
  open.onclick = show; close.onclick = hide;
  drawer.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); hide(); } });
  scope.onchange = refresh;
  function setMode() {
    if (isExporting()) return;
    essentials = mode.value === 'essentials'; root.dataset.toolsView = mode.value; toolbar.hidden = !essentials;
    if (essentials) { toolbar.querySelector('[data-playback]').append(playback); scope.value = 'project'; refresh(); }
    else {
      drawer.hidden = true; open.setAttribute('aria-expanded', 'false');
      if (current) { undoAdapt(current); restore(current); current = null; }
      for (const node of homes.keys()) restore(node);
      playbackHome.after(playback);
    }
    position();
  }
  mode.onchange = setMode;
  const observer = new MutationObserver(() => { if (!essentials) return; const row = document.querySelector('#inspector-panel .export-control'); if (row && scope.value === 'layer' && row !== current && !isExporting()) refresh(); else { scope.options[1].disabled = !single(); } });
  observer.observe(document.getElementById('inspector-panel'), {childList:true, subtree:true});
  document.addEventListener('studio:timeline', refresh);
  window.addEventListener('resize', position);
  // Observe exporter-owned feedback, not the drawer DOM, to keep stop/recovery
  // available when the exporter restores disabled controls in its finally block.
  const status = document.getElementById('webm-status');
  new MutationObserver(() => {
    if (!essentials) return;
    if (isExporting()) { scope.disabled = true; mode.disabled = true; }
    else refresh();
  }).observe(document.querySelector(".export-resources") || status, {childList:true, characterData:true, subtree:true});
  mode.value = 'essentials'; setMode();
}
