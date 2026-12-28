import { studioConfig } from './state.js';
export function attachBatchControl({ row, select, save, formats, scope, preferences, onSave, bounds }) {
  const batchKey = scope + 'Batch';
  const chosenKey = scope + 'Chosen';
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'btn export-batch'; toggle.textContent = 'Batch';
  toggle.title = 'Export checked formats from one frame capture';
  toggle.setAttribute('aria-label', 'Batch export');
  const picker = document.createElement('button');
  picker.type = 'button'; picker.className = 'export-batch-picker';
  picker.setAttribute('aria-label', 'Choose export format and size');
  picker.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'export-batch-menu'; menu.hidden = true;
  menu.setAttribute('aria-label', 'Batch formats');
  const chosen = () => (preferences[chosenKey] || []).filter(f => formats.some(([key]) => key === f));
  if (bounds) {
    const size = document.createElement('div'); size.className = 'export-size';
    const initial = bounds();
    const inputs = ['width', 'height'].map(key => {
      const label = document.createElement('label'); label.textContent = key === 'width' ? 'W' : 'H';
      const input = document.createElement('input'); input.type = 'number'; input.min = '1'; input.max = String(studioConfig.maxExportDimension); input.step = '1';
      input.value = Math.ceil(initial[key]); input.setAttribute('aria-label', 'Layer export ' + key);
      label.append(input); size.append(label); return input;
    });
    row.exportSize = () => { for(const input of inputs)if(!input.checkValidity()){menu.hidden=false;picker.setAttribute('aria-expanded','true');input.reportValidity();return null;}return {width:Math.round(Number(inputs[0].value)||initial.width),height:Math.round(Number(inputs[1].value)||initial.height)}; };
    menu.append(size);
  }
  for (const [value, label] of formats) {
    const item = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox'; check.value = value; check.dataset.format = value; check.name = 'format-' + scope;
    check.onchange = () => {
      if (!preferences[batchKey]) { select.value = value; preferences[scope] = value; close(); }
      else preferences[chosenKey] = check.checked ? [...new Set([...chosen(), value])] : chosen().filter(f => f !== value);
      sync();
    };
    item.append(check, document.createTextNode(label)); menu.append(item);
  }
  function close() { menu.hidden = true; picker.setAttribute('aria-expanded', 'false'); }
  function sync() {
    const active = !!preferences[batchKey];
    toggle.setAttribute('aria-pressed', String(active));
    select.hidden = true; picker.hidden = false;
    picker.textContent = active ? chosen().length + ' formats ▾' : (formats.find(([key]) => key === select.value)?.[1] || 'Choose format') + ' ▾';
    save.disabled = active && !chosen().length;
    save.title = active ? 'Export checked formats as ZIP' : 'Save / export';
    menu.querySelectorAll('input[data-format]').forEach(input => { input.type = active ? 'checkbox' : 'radio'; input.checked = active ? chosen().includes(input.value) : input.value === select.value; });
  }
  toggle.onclick = () => { preferences[batchKey] = !preferences[batchKey]; sync(); if (preferences[batchKey]) { menu.hidden = false; picker.setAttribute('aria-expanded', 'true'); } };
  picker.onclick = () => { row.syncName?.(); sync(); menu.hidden = !menu.hidden; picker.setAttribute('aria-expanded', String(!menu.hidden)); };
  save.onclick = () => { close(); onSave(preferences[batchKey] ? [...chosen()] : select.value); };
  row.addEventListener('focusout', () => { setTimeout(() => { if (!row.contains(document.activeElement)) close(); }, 0); });
  row.addEventListener('keydown', event => { if (event.key === 'Escape') { close(); picker.focus(); } });
  row.append(picker, toggle, save, menu);
  row.syncBatch = sync;
  sync();
}
