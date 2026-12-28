import { serializeArtwork, stripMediaPreviews } from './media-stacking.js';
export function captureLayerArtwork(layer) {
  const clone = stripMediaPreviews(layer.el.cloneNode(true));
  clone.style.removeProperty('display');
  if (!clone.getAttribute('style')) clone.removeAttribute('style');
  return serializeArtwork(clone);
}
export function restoreLayerArtwork(layer, source, overlay) {
  if (!source) return;
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (parsed.querySelector('parsererror')) return;
  const element = document.importNode(parsed.documentElement, true);
  if (overlay) overlay.host = null;
  layer.el.replaceWith(element);
  layer.el = element;
  if (layer.type === 'image') layer.mediaElement = element.querySelector('image');
  if (layer.type === 'video') layer.mediaElement = element.querySelector('rect');
}
export function observeArtwork(svg, changed) {
  let queued = false;
  const observer = new MutationObserver(records => {
    if (!records.some(record => {
      const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      if (node?.closest('[data-mf-media-preview]')) return false;
      return record.type !== 'attributes' || record.oldValue !== node?.getAttribute(record.attributeName);
    }) || queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; changed(); });
  });
  observer.observe(svg, {subtree:true, childList:true, characterData:true, attributes:true, attributeOldValue:true});
  return observer;
}
