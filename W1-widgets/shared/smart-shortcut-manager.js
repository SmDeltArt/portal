/**
 * SmΔrt Shortcut Manager — 3D Viewer Edition
 * Centralized, configurable keyboard shortcuts for the 3D model viewer
 *
 * Design Principles (inherited from Streaming Studio):
 * - Single keys = Blender-style quick actions (G/R/S/X/Delete)
 * - Ctrl + Key = Standard actions (Ctrl+Z, Ctrl+A, Ctrl+S)
 * - Shift + Key = Secondary/alternative actions
 * - Ctrl + Shift + Key = Advanced actions
 *
 * Usage:
 *   import { SmartShortcutManager } from './shared/smart-shortcut-manager.js';
 *   const shortcuts = new SmartShortcutManager(viewerElement, { tools, gizmoUI });
 *
 * @author SmΔrt Collection
 * @version 1.0.0
 */

// ─── Default Shortcut Configuration ─────────────────────────────

const DEFAULT_SHORTCUTS = {
  // Gizmo modes (Blender-style single keys)
  gizmoTranslate: {
    key: "g",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Translate (Move)",
  },
  gizmoRotate: {
    key: "r",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Rotate",
  },
  gizmoScale: {
    key: "s",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Scale",
  },
  gizmoOff: {
    key: "Escape",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Deselect / Gizmo Off",
  },

  // Selection
  selectAll: {
    key: "a",
    alt: false,
    shift: false,
    ctrl: true,
    description: "Select All",
  },
  deleteSelected: {
    key: "Delete",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Delete Selected",
  },
  deleteSelectedAlt: {
    key: "x",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Delete Selected (X)",
  },
  focusSelected: {
    key: "f",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Focus / Frame Selected",
  },

  // Selection modes
  modeObject: {
    key: "1",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Object Mode",
  },
  modeFace: {
    key: "2",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Face Mode",
  },
  modeEdge: {
    key: "3",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Edge Mode",
  },
  modeVertex: {
    key: "4",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Vertex Mode",
  },

  // History
  undo: { key: "z", alt: false, shift: false, ctrl: true, description: "Undo" },
  redo: { key: "y", alt: false, shift: false, ctrl: true, description: "Redo" },
  redoAlt: {
    key: "z",
    alt: false,
    shift: true,
    ctrl: true,
    description: "Redo (Ctrl+Shift+Z)",
  },

  // View
  viewFront: {
    key: "1",
    alt: false,
    shift: false,
    ctrl: false,
    numpad: true,
    description: "Front View (Numpad 1)",
  },
  viewRight: {
    key: "3",
    alt: false,
    shift: false,
    ctrl: false,
    numpad: true,
    description: "Right View (Numpad 3)",
  },
  viewTop: {
    key: "7",
    alt: false,
    shift: false,
    ctrl: false,
    numpad: true,
    description: "Top View (Numpad 7)",
  },

  // Tools
  toggleWireframe: {
    key: "z",
    alt: false,
    shift: true,
    ctrl: false,
    description: "Toggle Wireframe",
  },
  toggleSnap: {
    key: "Tab",
    alt: false,
    shift: true,
    ctrl: false,
    description: "Cycle Snap Mode",
  },
  screenshot: {
    key: "F12",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Screenshot",
  },

  // Panels
  toggleGridPanel: {
    key: "g",
    alt: false,
    shift: true,
    ctrl: false,
    description: "Toggle Grid Panel",
  },
  toggleTreePanel: {
    key: "t",
    alt: false,
    shift: false,
    ctrl: false,
    description: "Toggle Scene Tree",
  },
  showHelp: {
    key: "/",
    alt: false,
    shift: true,
    ctrl: false,
    description: "Show Shortcuts Help (?)",
  },

  // Primitives (Shift+Number)
  addCube: {
    key: "1",
    alt: false,
    shift: true,
    ctrl: false,
    description: "Add Cube",
  },
  addSphere: {
    key: "2",
    alt: false,
    shift: true,
    ctrl: false,
    description: "Add Sphere",
  },
  addCylinder: {
    key: "3",
    alt: false,
    shift: true,
    ctrl: false,
    description: "Add Cylinder",
  },
};

// Shortcut categories for help overlay
const SHORTCUT_CATEGORIES = {
  "Gizmo / Transform": [
    "gizmoTranslate",
    "gizmoRotate",
    "gizmoScale",
    "gizmoOff",
  ],
  Selection: [
    "selectAll",
    "deleteSelected",
    "deleteSelectedAlt",
    "focusSelected",
  ],
  "Selection Modes": ["modeObject", "modeFace", "modeEdge", "modeVertex"],
  History: ["undo", "redo", "redoAlt"],
  Tools: ["toggleWireframe", "toggleSnap", "screenshot"],
  Panels: ["toggleGridPanel", "toggleTreePanel", "showHelp"],
  Primitives: ["addCube", "addSphere", "addCylinder"],
};

// ─── Main Class ──────────────────────────────────────────────────

class SmartShortcutManager {
  /**
   * @param {HTMLElement} viewerElement - <smart-model-viewer> element
   * @param {object} [options]
   * @param {SmartModelTools} [options.tools] - Tools instance
   * @param {SmartGizmoUI} [options.gizmoUI] - GizmoUI instance
   */
  constructor(viewerElement, options = {}) {
    this._viewer = viewerElement;
    this._tools = options.tools || null;
    this._gizmoUI = options.gizmoUI || null;
    this.shortcuts = {};
    this.enabled = true;
    this.isRecordingShortcut = false;
    this._recordingCallback = null;
    this._recordingId = null;

    this._loadShortcuts();
    this._bindGlobalHandler();
  }

  /** Connect tools instance after construction */
  setTools(tools) {
    this._tools = tools;
  }

  /** Connect gizmoUI instance after construction */
  setGizmoUI(gizmoUI) {
    this._gizmoUI = gizmoUI;
  }

  // ─── Shortcut Storage ──────────────────────────────────────

  _loadShortcuts() {
    const saved = localStorage.getItem("smart3d_shortcuts");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        this.shortcuts = { ...DEFAULT_SHORTCUTS, ...parsed };
      } catch {
        this.shortcuts = { ...DEFAULT_SHORTCUTS };
      }
    } else {
      this.shortcuts = { ...DEFAULT_SHORTCUTS };
    }
  }

  saveShortcuts() {
    localStorage.setItem("smart3d_shortcuts", JSON.stringify(this.shortcuts));
  }

  resetToDefaults() {
    this.shortcuts = { ...DEFAULT_SHORTCUTS };
    this.saveShortcuts();
  }

  // ─── Format & Match ────────────────────────────────────────

  formatShortcut(id) {
    const sc = this.shortcuts[id];
    if (!sc) return "";
    const parts = [];
    if (sc.ctrl) parts.push("Ctrl");
    if (sc.alt) parts.push("Alt");
    if (sc.shift) parts.push("Shift");

    let keyDisplay = sc.key;
    if (sc.key === " ") keyDisplay = "Space";
    else if (sc.key === "Escape") keyDisplay = "Esc";
    else if (sc.key === "Delete") keyDisplay = "Del";
    else if (sc.key === "/") keyDisplay = "?";
    else keyDisplay = sc.key.toUpperCase();

    parts.push(keyDisplay);
    return parts.join("+");
  }

  _matchesShortcut(event, id) {
    const sc = this.shortcuts[id];
    if (!sc) return false;

    const keyMatch =
      event.key.toLowerCase() === sc.key.toLowerCase() ||
      event.key === sc.key ||
      (sc.key === "/" && event.key === "?");

    return (
      keyMatch &&
      event.altKey === sc.alt &&
      event.shiftKey === sc.shift &&
      event.ctrlKey === (sc.ctrl || false)
    );
  }

  // ─── Global Handler ────────────────────────────────────────

  _bindGlobalHandler() {
    // Bind to viewer's shadow root for focus-aware handling
    const target = this._viewer.shadowRoot || document;

    document.addEventListener("keydown", (e) => {
      if (!this.enabled) return;

      // Skip if in input fields (unless modifier combo)
      const inInput =
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.tagName === "SELECT" ||
        e.target.isContentEditable;

      if (inInput && !e.altKey && !e.ctrlKey) return;

      // Recording mode
      if (this.isRecordingShortcut) {
        e.preventDefault();
        this._captureShortcut(e);
        return;
      }

      this._handleShortcut(e);
    });
  }

  _handleShortcut(e) {
    // ── Gizmo modes (Blender-style) ──
    if (this._matchesShortcut(e, "gizmoTranslate")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("gizmo-mode", { detail: { mode: "translate" } }),
      );
      return;
    }
    if (this._matchesShortcut(e, "gizmoRotate")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("gizmo-mode", { detail: { mode: "rotate" } }),
      );
      return;
    }
    if (this._matchesShortcut(e, "gizmoScale")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("gizmo-mode", { detail: { mode: "scale" } }),
      );
      return;
    }
    if (this._matchesShortcut(e, "gizmoOff")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("gizmo-mode", { detail: { mode: null } }),
      );
      // Also clear selection if no gizmo active
      if (!this._tools?.gizmoMode) {
        this._viewer.clearSelection();
      }
      return;
    }

    // ── Selection ──
    if (this._matchesShortcut(e, "selectAll")) {
      e.preventDefault();
      this._selectAll();
      return;
    }
    if (
      this._matchesShortcut(e, "deleteSelected") ||
      this._matchesShortcut(e, "deleteSelectedAlt")
    ) {
      e.preventDefault();
      this._tools?.removeSelected();
      return;
    }
    if (this._matchesShortcut(e, "focusSelected")) {
      e.preventDefault();
      this._focusSelected();
      return;
    }

    // ── Selection modes ──
    if (this._matchesShortcut(e, "modeObject")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("selection-mode", { detail: { mode: "object" } }),
      );
      return;
    }
    if (this._matchesShortcut(e, "modeFace")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("selection-mode", { detail: { mode: "face" } }),
      );
      return;
    }
    if (this._matchesShortcut(e, "modeEdge")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("selection-mode", { detail: { mode: "edge" } }),
      );
      return;
    }
    if (this._matchesShortcut(e, "modeVertex")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("selection-mode", { detail: { mode: "vertex" } }),
      );
      return;
    }

    // ── History ──
    if (this._matchesShortcut(e, "undo")) {
      e.preventDefault();
      this._viewer.dispatchEvent(new CustomEvent("history-undo"));
      return;
    }
    if (
      this._matchesShortcut(e, "redo") ||
      this._matchesShortcut(e, "redoAlt")
    ) {
      e.preventDefault();
      this._viewer.dispatchEvent(new CustomEvent("history-redo"));
      return;
    }

    // ── Tools ──
    if (this._matchesShortcut(e, "toggleWireframe")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("tool-toggle", {
          detail: { tool: "wireframe", active: true },
        }),
      );
      return;
    }
    if (this._matchesShortcut(e, "toggleSnap")) {
      e.preventDefault();
      this._viewer.dispatchEvent(
        new CustomEvent("tool-toggle", {
          detail: { tool: "snap-cycle" },
        }),
      );
      return;
    }
    if (this._matchesShortcut(e, "screenshot")) {
      e.preventDefault();
      this._tools?.takeScreenshot();
      return;
    }

    // ── Panels ──
    if (this._matchesShortcut(e, "toggleTreePanel")) {
      e.preventDefault();
      if (this._gizmoUI) {
        if (this._gizmoUI._activeTab === "tree") {
          this._gizmoUI._switchTab(null);
        } else {
          this._gizmoUI._buildTreeTab();
          this._gizmoUI._switchTab("tree");
        }
      }
      return;
    }
    if (this._matchesShortcut(e, "showHelp")) {
      e.preventDefault();
      this.showShortcutsHelp();
      return;
    }

    // ── Primitives ──
    if (this._matchesShortcut(e, "addCube")) {
      e.preventDefault();
      this._tools?.addPrimitive("cube");
      return;
    }
    if (this._matchesShortcut(e, "addSphere")) {
      e.preventDefault();
      this._tools?.addPrimitive("sphere");
      return;
    }
    if (this._matchesShortcut(e, "addCylinder")) {
      e.preventDefault();
      this._tools?.addPrimitive("cylinder");
      return;
    }
  }

  // ─── Actions ───────────────────────────────────────────────

  _selectAll() {
    const scene = this._viewer.scene;
    const model = this._viewer.model;
    if (!scene || !model) return;

    const meshes = [];
    model.traverse((obj) => {
      if (obj.isMesh) meshes.push(obj);
    });
    // Also scene-level primitives
    scene.children.forEach((obj) => {
      if (
        obj.isMesh &&
        !obj.name?.startsWith("__smv_") &&
        !obj.name?.startsWith("__smg_")
      ) {
        if (!meshes.includes(obj)) meshes.push(obj);
      }
    });

    // Select first, then shift-add rest
    if (meshes.length > 0) {
      this._viewer.selectByUuid(meshes[0].uuid);
      for (let i = 1; i < meshes.length; i++) {
        this._viewer.toggleSelectionByUuid(meshes[i].uuid);
      }
    }
  }

  _focusSelected() {
    const selected = this._viewer.selectedObject;
    if (!selected) return;

    const camera = this._viewer.camera;
    const controls = this._viewer.controls;
    if (!camera || !controls) return;

    // Frame the selected object
    controls.target.copy(selected.position);
    controls.update();
  }

  // ─── Shortcut Recording ────────────────────────────────────

  startRecordingShortcut(id, callback) {
    this.isRecordingShortcut = true;
    this._recordingId = id;
    this._recordingCallback = callback;
  }

  _captureShortcut(e) {
    if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;

    const newShortcut = {
      key: e.key,
      alt: e.altKey,
      shift: e.shiftKey,
      ctrl: e.ctrlKey,
      description: this.shortcuts[this._recordingId]?.description || "",
    };

    const conflict = this._checkConflict(newShortcut, this._recordingId);
    if (conflict) {
      this._recordingCallback?.(null, conflict);
    } else {
      this.shortcuts[this._recordingId] = newShortcut;
      this.saveShortcuts();
      this._recordingCallback?.(newShortcut, null);
    }

    this.isRecordingShortcut = false;
    this._recordingId = null;
    this._recordingCallback = null;
  }

  _checkConflict(newShortcut, excludeId) {
    for (const [id, sc] of Object.entries(this.shortcuts)) {
      if (id === excludeId) continue;
      if (
        sc.key.toLowerCase() === newShortcut.key.toLowerCase() &&
        sc.alt === newShortcut.alt &&
        sc.shift === newShortcut.shift &&
        (sc.ctrl || false) === newShortcut.ctrl
      ) {
        return id;
      }
    }
    return null;
  }

  cancelRecording() {
    this.isRecordingShortcut = false;
    this._recordingId = null;
    this._recordingCallback = null;
  }

  // ─── Help Overlay ──────────────────────────────────────────

  showShortcutsHelp() {
    const shadowRoot = this._viewer.shadowRoot;
    const existing = shadowRoot.querySelector("#smg-shortcuts-help");
    if (existing) {
      existing.remove();
      return;
    }

    const overlay = document.createElement("div");
    overlay.id = "smg-shortcuts-help";
    overlay.style.cssText = `
      position: absolute; inset: 0; z-index: 100;
      background: rgba(0,0,0,0.85); backdrop-filter: blur(10px);
      display: flex; align-items: center; justify-content: center;
      font-family: 'Segoe UI', system-ui, sans-serif;
    `;

    let html = `
      <div style="
        background: linear-gradient(135deg, #1a1a2e, #16213e);
        border: 1px solid rgba(255,255,255,0.2); border-radius: 12px;
        padding: 20px; max-width: 500px; max-height: 80vh; overflow-y: auto; color: #fff;
      ">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h2 style="margin:0;font-size:16px;">⌨️ Keyboard Shortcuts</h2>
          <button class="smg-help-close" style="
            background:rgba(255,255,255,0.1);border:none;color:#fff;
            font-size:16px;width:28px;height:28px;border-radius:6px;cursor:pointer;
          ">×</button>
        </div>
    `;

    for (const [category, ids] of Object.entries(SHORTCUT_CATEGORIES)) {
      html += `<h3 style="margin:14px 0 6px;font-size:11px;color:#6d9eeb;
        border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:3px;
        text-transform:uppercase;letter-spacing:0.5px;">${category}</h3>`;
      html += `<div style="display:grid;grid-template-columns:1fr auto;gap:4px 12px;align-items:center;">`;

      for (const id of ids) {
        const sc = this.shortcuts[id];
        if (!sc) continue;
        html += `
          <div style="font-size:11px;color:#ccc;">${sc.description}</div>
          <span style="
            background:rgba(109,158,235,0.15);border:1px solid rgba(109,158,235,0.3);
            color:#6d9eeb;font-family:'Fira Code',monospace;font-size:10px;
            padding:2px 8px;border-radius:3px;text-align:center;
          ">${this.formatShortcut(id)}</span>
        `;
      }
      html += `</div>`;
    }

    html += `
        <div style="margin-top:16px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.1);
          display:flex;gap:8px;">
          <button class="smg-help-reset" style="
            flex:1;background:rgba(244,67,54,0.2);border:1px solid rgba(244,67,54,0.4);
            color:#f44336;padding:8px;border-radius:6px;cursor:pointer;font-size:11px;
          ">Reset Defaults</button>
          <button class="smg-help-close" style="
            flex:1;background:rgba(74,222,128,0.2);border:1px solid rgba(74,222,128,0.4);
            color:#4ade80;padding:8px;border-radius:6px;cursor:pointer;font-size:11px;
          ">Done</button>
        </div>
        <p style="margin-top:8px;font-size:9px;color:#666;text-align:center;">
          Blender-style: G=Move R=Rotate S=Scale · 1-4=Selection Modes
        </p>
      </div>
    `;

    overlay.innerHTML = html;
    shadowRoot.appendChild(overlay);

    // Close handlers
    const close = () => overlay.remove();
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    overlay.querySelectorAll(".smg-help-close").forEach((btn) => {
      btn.addEventListener("click", close);
    });
    overlay.querySelector(".smg-help-reset")?.addEventListener("click", () => {
      this.resetToDefaults();
      overlay.remove();
      this.showShortcutsHelp(); // re-render
    });
  }

  // ─── Public API ────────────────────────────────────────────

  getAllShortcuts() {
    return { shortcuts: this.shortcuts, categories: SHORTCUT_CATEGORIES };
  }

  exportConfig() {
    return JSON.stringify(this.shortcuts, null, 2);
  }

  importConfig(jsonString) {
    try {
      const config = JSON.parse(jsonString);
      this.shortcuts = { ...DEFAULT_SHORTCUTS, ...config };
      this.saveShortcuts();
      return true;
    } catch {
      return false;
    }
  }

  dispose() {
    this.enabled = false;
  }
}

export { SmartShortcutManager, DEFAULT_SHORTCUTS, SHORTCUT_CATEGORIES };
