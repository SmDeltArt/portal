/**
 * SmΔrt Text Snippets — shared library wrapping clipboard-manager's
 * localStorage text snippet store so any widget can read, save, and
 * sync text entries with the canonical Clipboard Library.
 *
 * Storage keys (owned by clipboard-manager, shared by all widgets):
 *   localStorage['custom-text-snippets']   = [{ id, content, folder }]
 *   localStorage['custom-snippet-folders'] = [{ id, name, icon }]
 *
 * Usage:
 *   <script src="shared/smart-text-snippets.js"></script>
 *   const snippets = SmartTextSnippets.getSnippets();
 *   SmartTextSnippets.addSnippet("hello", "iceoff");
 *   SmartTextSnippets.onChange(() => refreshMyUI());
 */
(function () {
  "use strict";

  const KEY_SNIPPETS = "custom-text-snippets";
  const KEY_FOLDERS = "custom-snippet-folders";
  const CHANGE_EVENT = "smart-text-snippets:change";

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      const v = JSON.parse(raw);
      return Array.isArray(v) ? v : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function getSnippets() {
    return safeParse(localStorage.getItem(KEY_SNIPPETS), []);
  }

  function getFolders() {
    return safeParse(localStorage.getItem(KEY_FOLDERS), []);
  }

  function saveSnippets(list) {
    localStorage.setItem(KEY_SNIPPETS, JSON.stringify(list));
    window.dispatchEvent(
      new CustomEvent(CHANGE_EVENT, { detail: { kind: "snippets" } }),
    );
  }

  function saveFolders(list) {
    localStorage.setItem(KEY_FOLDERS, JSON.stringify(list));
    window.dispatchEvent(
      new CustomEvent(CHANGE_EVENT, { detail: { kind: "folders" } }),
    );
  }

  function newId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return "snip-" + crypto.randomUUID();
    }
    return "snip-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
  }

  /**
   * Add a snippet. Returns the stored entry.
   * @param {string} content - Text content (required, trimmed). For an
   *                           HTML-rich snippet, pass the plain-text
   *                           version here (used for search/preview) and
   *                           the HTML via `options.html`.
   * @param {string} [folder='custom'] - Folder id. Folders are free-form strings;
   *                   clipboard-manager auto-lists any unknown folder as a tab.
   * @param {object} [options] - Extra fields.
   * @param {string} [options.html] - HTML body to preserve formatting.
   *                                  When present, receivers render this
   *                                  instead of the plain `content`.
   * @param {string} [options.mime] - Optional MIME (defaults to
   *                                  'text/html' when options.html is set,
   *                                  else 'text/plain').
   */
  function addSnippet(content, folder, options) {
    const text = String(content == null ? "" : content).trim();
    if (!text) return null;
    const folderId = folder || "custom";
    const entry = {
      id: newId(),
      content: text,
      folder: folderId,
    };
    if (options && typeof options.html === "string" && options.html.trim()) {
      entry.html = options.html;
      entry.mime = options.mime || "text/html";
    } else if (options && options.mime) {
      entry.mime = options.mime;
    }
    const list = getSnippets();
    list.push(entry);
    saveSnippets(list);
    ensureFolder(folderId);
    return entry;
  }

  // Built-in folders owned by clipboard-manager (don't duplicate them).
  const BUILTIN_FOLDER_IDS = ["all", "general", "code", "templates"];

  /**
   * Make sure a custom folder tab exists for this id. Called implicitly
   * by addSnippet so widgets like iceoff surface automatically.
   */
  function ensureFolder(folderId, meta) {
    if (!folderId) return;
    if (BUILTIN_FOLDER_IDS.includes(folderId)) return;
    const folders = getFolders();
    if (folders.some((f) => f.id === folderId)) return;
    const display =
      (meta && meta.name) ||
      folderId.charAt(0).toUpperCase() + folderId.slice(1);
    const icon = (meta && meta.icon) || defaultIconFor(folderId);
    folders.push({ id: folderId, name: display, icon });
    saveFolders(folders);
  }

  function defaultIconFor(id) {
    const map = {
      iceoff: "❄",
      custom: "📂",
      avatars: "🧑",
      styliser: "🎨",
      codex: "💻",
    };
    return map[id] || "📂";
  }

  function updateSnippet(id, patch) {
    const list = getSnippets();
    const i = list.findIndex((s) => s.id === id);
    if (i < 0) return null;
    list[i] = Object.assign({}, list[i], patch || {}, { id });
    saveSnippets(list);
    return list[i];
  }

  function deleteSnippet(id) {
    const list = getSnippets();
    const next = list.filter((s) => s.id !== id);
    if (next.length === list.length) return false;
    saveSnippets(next);
    return true;
  }

  /**
   * Subscribe to changes. Fires on:
   *   - same-window mutations via add/update/delete/saveFolders (CustomEvent)
   *   - other-tab mutations via native `storage` event
   * Returns an unsubscribe function.
   */
  function onChange(cb) {
    if (typeof cb !== "function") return function () {};
    const localHandler = () => cb();
    const storageHandler = (e) => {
      if (e.key === KEY_SNIPPETS || e.key === KEY_FOLDERS) cb();
    };
    window.addEventListener(CHANGE_EVENT, localHandler);
    window.addEventListener("storage", storageHandler);
    return function unsubscribe() {
      window.removeEventListener(CHANGE_EVENT, localHandler);
      window.removeEventListener("storage", storageHandler);
    };
  }

  window.SmartTextSnippets = {
    KEY_SNIPPETS,
    KEY_FOLDERS,
    getSnippets,
    getFolders,
    addSnippet,
    updateSnippet,
    deleteSnippet,
    saveFolders,
    ensureFolder,
    onChange,
  };
})();
