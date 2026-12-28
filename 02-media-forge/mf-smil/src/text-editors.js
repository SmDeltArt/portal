// Keep tree and inspector editors bound to a layer, not their DOM position.
export function bindTextEditor(editor, layerId, textIndex = 0) {
  editor.dataset.textLayerId = layerId;
  editor.dataset.textIndex = String(textIndex);
  editor.setAttribute('aria-label', 'Layer text content');
  editor.addEventListener('keydown', event => event.stopPropagation());
}
export function syncTextEditors(layerId, content, textIndex = 0) {
  const value = String(content ?? '');
  document.querySelectorAll('textarea[data-text-layer-id]').forEach(editor => {
    if (editor.dataset.textLayerId === layerId && (editor.dataset.textIndex || '0') === String(textIndex) && editor.value !== value) editor.value = value;
  });
}
