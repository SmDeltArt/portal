import { parseSmartSvg, serializeSmartSvg } from './smart-svg-import.js';
import { sourceRoot } from './smart-svg-normalize.js';
const NS = 'http://www.w3.org/2000/svg';

// The queue remains owned by app.js and is never a project or Library store.
export function renderSmartImportList(container, { assets, selected, focused, busy, toggle, preview, remove, add }) {
  const fragment = document.createDocumentFragment();
  for (const asset of assets) {
    const row = document.createElement('div'); row.className = 'si-asset-row'; row.dataset.assetId = asset.id;
    if (asset.id === focused) row.classList.add('si-focused');
    const label = document.createElement('label'); label.className = 'si-select-label';
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = selected.has(asset.id); check.disabled = busy;
    check.setAttribute('aria-label', 'Select ' + asset.name); check.onchange = () => toggle(asset.id, check.checked);
    const name = document.createElement('span'); name.textContent = (asset.kind === 'format' ? asset.width + '×' + asset.height : asset.kind === 'logo' ? 'Logo' : 'Favicon') + ' · ' + asset.name; name.title = asset.name;
    label.append(check, name); row.append(label);
    const buttons = document.createElement('div'); buttons.className = 'si-row-actions';
    for (const [text, title, handler] of [
      ['Preview', 'Preview ' + asset.name, () => preview(asset.id)],
      ['Add', 'Add ' + asset.name + ' to current project', () => add(asset.id)],
      ['Remove', 'Remove ' + asset.name + ' from import list', () => remove(asset.id)],
    ]) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'modal-btn'; button.textContent = text; button.setAttribute('aria-label', title);
      button.disabled = busy || (text === 'Add' && !!asset.error); button.onclick = handler; buttons.append(button);
    }
    row.append(buttons); fragment.append(row);
  }
  if (!assets.length) { const empty = document.createElement('p'); empty.className = 'si-empty'; empty.textContent = 'No SVGs queued'; fragment.append(empty); }
  container.replaceChildren(fragment);
}

// A complete, independent document for the existing importSvgAsLayer/libCreate
// handlers. Source styles/resources stay local; no attributes are written to
// the current project's SVG, viewBox, clocks or shared definitions.
export function smartAdditionDocument(asset, entry, entries) {
  const { svg: source } = parseSmartSvg(asset.preparedSvg || asset.svg);
  if (entry.wholeDocument) return serializeSmartSvg(source);
  const resources = entries.map(item => item.defsContent || '').join('');
  const resourcesDoc = new DOMParser().parseFromString('<svg xmlns="' + NS + '" xmlns:xlink="http://www.w3.org/1999/xlink"><defs>' + resources + '</defs></svg>', 'image/svg+xml');
  if (resourcesDoc.querySelector('parsererror')) throw new Error('Shared SVG resources could not be parsed');
  const artwork = document.importNode(entry.el, true);
  let documentSvg, resourceParent;
  if (entry.sourceTimed) {
    documentSvg = document.createElementNS(NS, 'svg');
    documentSvg.setAttribute('xmlns', NS); documentSvg.setAttribute('viewBox', '0 0 ' + asset.width + ' ' + asset.height);
    documentSvg.setAttribute('width', asset.width); documentSvg.setAttribute('height', asset.height);
    documentSvg.append(artwork);
    resourceParent = artwork.querySelector('svg') || documentSvg;
  } else {
    documentSvg = document.importNode(source.cloneNode(false), true);
    const root = sourceRoot(source);
    const context = root === source ? documentSvg : document.importNode(root.cloneNode(false), true);
    if (context !== documentSvg) documentSvg.append(context);
    for (const parent of [...new Set([source, root])]) {
      for (const node of parent.children) if (['animate', 'animateTransform', 'animateMotion', 'animateColor', 'set'].includes(node.localName)) context.append(document.importNode(node, true));
    }
    context.append(artwork); resourceParent = documentSvg;
  }
  const defs = document.importNode(resourcesDoc.documentElement.firstElementChild, true);
  resourceParent.prepend(defs);
  for (const node of source.children) if (['metadata', 'title', 'desc'].includes(node.localName)) resourceParent.prepend(document.importNode(node, true));
  const timing = entry.el.getAttribute('data-mf-layer-timing');
  if (timing) documentSvg.setAttribute('data-mf-layer-timing', timing);
  documentSvg.setAttribute('data-mf-layer-name', entry.name);
  if (entry.animMode) documentSvg.setAttribute('data-mf-animation-mode', entry.animMode);
  return serializeSmartSvg(documentSvg);
}
