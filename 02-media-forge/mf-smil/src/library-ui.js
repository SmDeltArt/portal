import { buildSharedThumbElement } from './thumbnails.js';

export function renderLibraryGrid(container, assets, { onSelect, onAdd } = {}) {
  if (!container) return;
  const fragment = document.createDocumentFragment();
  assets.forEach(asset => {
    const card = document.createElement('article');
    card.className = 'lib-asset-card';
    card.dataset.assetId = asset.id;
    const thumb = buildSharedThumbElement({ svgContent: asset.thumbSvg || asset.svgContent, size: 72 });
    card.append(thumb);
    const name = document.createElement('div');
    name.className = 'lib-asset-name';
    name.textContent = asset.name || 'Untitled';
    card.append(name);
    card.addEventListener('click', () => onSelect?.(asset));
    card.addEventListener('dblclick', () => onAdd?.(asset));
    fragment.append(card);
  });
  container.replaceChildren(fragment);
}

