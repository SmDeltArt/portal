const PROTECTED = 'table,pre,code,script,style,iframe,img,video,audio,[contenteditable="false"],[data-sheet-cell],.sframe,.stxt-frame';

export function captureWritingSelection(editor, range) {
  if (!range || range.collapsed || !editor.contains(range.commonAncestorContainer)) {
    throw new Error('Select document prose before using a writing tool.');
  }
  const fragment = range.cloneContents();
  const commonParent = range.commonAncestorContainer.nodeType === 1
    ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
  if (commonParent.closest(PROTECTED) || fragment.querySelector(PROTECTED)) {
    throw new Error('Writing DNA does not rewrite tables, formulas, code or embedded content.');
  }
  const block = commonParent.closest('p,h1,h2,h3,h4,h5,h6,li,blockquote,div');
  const parent = block && editor.contains(block) ? block : commonParent;
  // Include complete boundary nodes so native editing does not split links or
  // convert unselected boundary spaces into non-breaking spaces.
  const editRange = range.cloneRange();
  const boundaryChild = (container, offset, end) => {
    if (container === parent) return container.childNodes[offset - (end ? 1 : 0)];
    let node = container;
    while (node.parentNode !== parent) node = node.parentNode;
    return node;
  };
  editRange.setStartBefore(boundaryChild(range.startContainer, range.startOffset, false));
  editRange.setEndAfter(boundaryChild(range.endContainer, range.endOffset, true));
  if (parent !== editor && !parent.querySelector(PROTECTED)) editRange.selectNodeContents(parent);
  const editFragment = editRange.cloneContents();
  const originals = editor.ownerDocument.createTreeWalker(parent, 4);
  const walker = editor.ownerDocument.createTreeWalker(editFragment, 4);
  const nodes = [];
  while (originals.nextNode()) {
    const original = originals.currentNode;
    if (!editRange.intersectsNode(original)) continue;
    const clone = walker.nextNode();
    if (!range.intersectsNode(original)) continue;
    const start = range.startContainer === original ? range.startOffset : 0;
    const end = range.endContainer === original ? range.endOffset : original.length;
    if (end > start) nodes.push({ node: clone, start, end, original: clone.data });
  }
  const texts = nodes.map(({ node, start, end }) => node.data.slice(start, end));
  if (!texts.some((text) => text.trim()) || texts.some((text) => /(^|\n)\s*=|\t/.test(text))) {
    throw new Error('Select prose, not formulas or structured table data.');
  }
  return { range: editRange, html: editor.innerHTML, fragment: editFragment, nodes, texts };
}

export function parseWritingReplacements(response, count) {
  const text = String(response).trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i, '$1');
  const replacements = JSON.parse(text);
  if (!Array.isArray(replacements) || replacements.length !== count
    || replacements.some((value) => typeof value !== 'string')) {
    throw new Error('The writing response changed the selection structure. Nothing was applied.');
  }
  return replacements;
}

export function applyWritingSelection(editor, snapshot, replacements) {
  if (editor.innerHTML !== snapshot.html || !editor.contains(snapshot.range.commonAncestorContainer)) {
    throw new Error('The document changed. Select the text again; nothing was applied.');
  }
  if (replacements.length !== snapshot.nodes.length || replacements.some((text) => typeof text !== 'string')) {
    throw new Error('Invalid writing replacement.');
  }
  snapshot.nodes.forEach(({ node, start, end, original }, index) => {
    node.data = original.slice(0, start) + replacements[index] + original.slice(end);
  });
  const holder = editor.ownerDocument.createElement('div');
  holder.append(snapshot.fragment.cloneNode(true));
  const selection = editor.ownerDocument.defaultView.getSelection();
  editor.focus();
  selection.removeAllRanges();
  selection.addRange(snapshot.range);
  // One native editing command retains the editor's existing Undo/Redo stack.
  if (!editor.ownerDocument.execCommand('insertHTML', false, holder.innerHTML)) {
    throw new Error('The editor could not apply the selection. Nothing was applied.');
  }
  editor.dispatchEvent(new editor.ownerDocument.defaultView.Event('input', { bubbles: true }));
}
