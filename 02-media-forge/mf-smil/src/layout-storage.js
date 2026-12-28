// Workspace preferences stay local and independent of artwork/project history.
const KEY = 'smil-studio-layout-current';
export function createLayoutStorage({ main, leftPanel, centerCol, rightPanel }) {
  let current = {};
  try { current = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  const tree = document.getElementById('layer-panel');
  const library = document.getElementById('library-panel');
  const valid = n => Number.isFinite(n) && n > 0;
  const mode = () => document.body.classList.contains('mobile-layout') ? 'rows' : 'columns';
  function save() {
    const rows = mode() === 'rows';
    current[mode()] = {
      left: rows ? leftPanel.offsetHeight : leftPanel.offsetWidth,
      right: rows ? rightPanel.offsetHeight : rightPanel.offsetWidth,
      center: rows ? centerCol.offsetHeight : undefined,
      tree: tree?.getBoundingClientRect().height
    };
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch {}
  }
  function restore() {
    const rows = mode() === 'rows';
    const saved = current[mode()];
    // Do not carry the internal row size between responsive layouts.
    if (tree) { tree.style.flex = ''; tree.style.height = ''; }
    if (library) library.style.height = '';
    if (!saved || typeof saved !== 'object') return;
    if (rows) {
      for (const [name, panel] of [['left', leftPanel], ['center', centerCol], ['right', rightPanel]]) {
        if (!valid(saved[name])) continue;
        const height = Math.max(name === 'center' ? 120 : 100, Math.min(saved[name], Math.max(120, main.clientHeight - 200)));
        panel.style.height = height + 'px';
        document.body.style.setProperty('--panel-' + name + '-h', height + 'px');
      }
    } else {
      for (const [name, panel] of [['left', leftPanel], ['right', rightPanel]]) {
        if (valid(saved[name])) panel.style.width = Math.max(160, Math.min(saved[name], main.clientWidth * .38)) + 'px';
      }
    }
    if (tree && library && valid(saved.tree)) {
      const height = Math.max(80, Math.min(saved.tree, leftPanel.clientHeight - 85));
      tree.style.flex = 'none';
      tree.style.height = height + 'px';
      library.style.height = Math.max(80, leftPanel.clientHeight - height - 5) + 'px';
    }
  }
  return { save, restore };
}
