import { layerLabel } from './layers.js';

export function createLayerTreeItem(layer, { onSelect, onRename } = {}) {
  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'layer-tree-item';
  item.dataset.layerId = layer.id;
  item.textContent = layerLabel(layer);
  item.addEventListener('click', () => onSelect?.(layer.id));
  item.addEventListener('dblclick', () => onRename?.(layer.id, item));
  return item;
}

export function renderLayerTreeItems(container, layers, options = {}) {
  if (!container) return;
  const fragment = document.createDocumentFragment();
  layers.forEach(layer => fragment.appendChild(createLayerTreeItem(layer, options)));
  container.replaceChildren(fragment);
}

