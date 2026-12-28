import { attachExportActivity } from './export-activity.js';
import { attachBatchControl } from './batch-export-control.js';
import { layerExportBounds } from './layer-export-bounds.js';
const exportPreferences = { global: 'svg', layer: 'svg', globalBatch: false, layerBatch: false, globalChosen: ['png', 'webm'], layerChosen: ['png', 'webm'] };
export function getExportPreferences() { return { ...exportPreferences, globalChosen: [...exportPreferences.globalChosen], layerChosen: [...exportPreferences.layerChosen] }; }
export function setExportPreferences(values = {}) {
  for (const scope of ['global','layer']) if (formats.some(([key]) => key === values[scope])) exportPreferences[scope] = values[scope];
  for (const scope of ['global', 'layer']) {
    if (typeof values[scope + 'Batch'] === 'boolean') exportPreferences[scope + 'Batch'] = values[scope + 'Batch'];
    if (Array.isArray(values[scope + 'Chosen'])) exportPreferences[scope + 'Chosen'] = [...new Set(values[scope + 'Chosen'])].filter(f => formats.some(([key]) => key === f) && (scope !== 'layer' || !['project', 'json', 'frames'].includes(f)));
  }
  document.querySelectorAll('select[data-export-scope]').forEach(select => { const value = exportPreferences[select.dataset.exportScope]; select.value = [...select.options].some(option => option.value === value) ? value : 'png'; });
  document.querySelectorAll('.export-control').forEach(row => row.syncBatch?.());
}
const formats = [
  ['svg', 'SVG'], ['png', 'PNG · transparent'], ['jpg', 'JPG'], ['mp4', 'MP4'],
  ['webm', 'WebM · transparent'], ['webp', 'WebP · transparent'], ['gif', 'GIF'],
  ['frames', 'PNG frames + FFmpeg'], ['project', 'Project ZIP'], ['json', 'Project JSON']
];
export function createExportControl({ layer = false, onSave, id, getName = () => 'Untitled Project', target, svg } = {}) {
  const row = document.createElement('div');
  row.className = 'export-control';
  const name = document.createElement('input');
  name.className = 'export-name'; name.type = 'text'; name.value = getName();
  name.setAttribute('aria-label', layer ? 'Layer export name' : 'Project export name');
  name.title = 'Export filename';
  let nameEdited = false, sourceName = getName();
  name.oninput = () => { nameEdited = true; };
  const syncName = () => { const current = getName(); if (current !== sourceName) { sourceName = current; nameEdited = false; } if (!nameEdited) name.value = current; };
  name.addEventListener('focus', syncName);
  row.syncName = syncName;
  row.append(name);
  const allowed = formats.filter(([key]) => !layer || (!['project', 'json', 'frames'].includes(key) && (key !== 'svg' || !['image', 'video'].includes(target?.type))));
  const settings = () => {const size=row.exportSize?.();return size===null?null:{name:name.value.trim()||getName(),...size};};
  const saveWithSettings = format => {syncName();const values=settings();if(values)return onSave(format,values);};
  const select = document.createElement('select');
  select.setAttribute('aria-label', layer ? 'Layer export format' : 'Global save format');
  if (id) select.id = id;
  allowed.forEach(([value, label]) => {
    select.add(new Option(label, value));
  });
  const scope = layer ? 'layer' : 'global';
  select.dataset.exportScope = scope;
  select.value = allowed.some(([key]) => key === exportPreferences[scope]) ? exportPreferences[scope] : 'png';
  select.onchange = () => { exportPreferences[scope] = select.value; };
  const button = document.createElement('button');
  button.className = 'btn export-save';
  button.type = 'button';
  button.textContent = '⤓';
  button.title = layer ? 'Export layer' : 'Save / export project';
  button.setAttribute('aria-label', button.title);
  button.onclick = () => onSave(select.value);
  row.append(select);
  attachBatchControl({ row, select, save: button, formats: allowed, scope, preferences: exportPreferences, onSave: saveWithSettings, bounds: layer && target ? () => layerExportBounds(target, svg) : null });
  if (!layer) queueMicrotask(() => attachExportActivity(row.parentElement || row));
  return row;
}
