/**
 * SmΔrt Model Gizmo UI v1.0
 * Enhanced viewer controls: Axis Widget, Custom Grid, Custom Axes, Properties Panel
 *
 * Features:
 *   1. Corner Axis Widget — 6 clickable axis spheres for quick view selection
 *   2. Custom Snap Grid — dot-based grid with snapping at intersections
 *   3. Custom Axes — thick colored axis lines with labels
 *   4. Properties Panel — right-click object → editable transform values
 *   5. Drag Info Overlay — shows ±0.000 position while dragging with gizmo
 *
 * Usage:
 *   import { SmartGizmoUI } from './shared/smart-model-gizmo-ui.js';
 *   const gizmoUI = new SmartGizmoUI(viewerElement, { snap: true, gridUnit: 1 });
 *
 * @author SmΔrt Collection
 * @version 1.0.0
 */

import * as THREE from "three";

// ─── Constants ───────────────────────────────────────────────────

// UCS axis colors — standard convention
const AXIS_COLORS = {
  "+x": 0xe74c3c, // red
  "-x": 0x922b21, // dark red
  "+y": 0x2ecc71, // green
  "-y": 0x1a8c4e, // dark green
  "+z": 0x3498db, // blue
  "-z": 0x1f618d, // dark blue
};

const AXIS_LABELS = {
  "+x": "X",
  "-x": "−X",
  "+y": "Y",
  "-y": "−Y",
  "+z": "Z",
  "-z": "−Z",
};

// View positions mapped to each axis direction
const AXIS_VIEWS = {
  "+x": { pos: [1, 0, 0], name: "Right" },
  "-x": { pos: [-1, 0, 0], name: "Left" },
  "+y": { pos: [0, 1, 0.001], name: "Top" },
  "-y": { pos: [0, -1, 0.001], name: "Bottom" },
  "+z": { pos: [0, 0, 1], name: "Front" },
  "-z": { pos: [0, 0, -1], name: "Back" },
};

// ─── Unit Definitions (display only — internal always meters) ──────

const UNIT_DEFS = {
  mm: { label: "mm", factor: 1000, group: "Metric" },
  cm: { label: "cm", factor: 100, group: "Metric" },
  m: { label: "m", factor: 1, group: "Metric" },
  in: { label: "in", factor: 39.3701, group: "Imperial" },
  ft: { label: "ft", factor: 3.28084, group: "Imperial" },
  yd: { label: "yd", factor: 1.09361, group: "Imperial" },
};

// ─── DOM Styles ──────────────────────────────────────────────────

const GIZMO_UI_STYLES = `
/* ── Axis Widget (bottom-left corner) ── */
.smg-axis-widget {
    position: absolute;
    bottom: 12px;
    left: 12px;
    width: 100px;
    height: 100px;
    pointer-events: auto;
    z-index: 20;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(21,22,32,0.7) 0%, rgba(21,22,32,0.3) 70%, transparent 100%);
    cursor: pointer;
}
.smg-axis-widget canvas {
    width: 100% !important;
    height: 100% !important;
    border-radius: 50%;
}
.smg-axis-tooltip {
    position: absolute;
    bottom: 190px;
    left: 12px;
    padding: 3px 8px;
    font-size: 10px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    color: #c9d1d9;
    background: rgba(21,22,32,0.9);
    border: 1px solid #2d3a5a;
    border-radius: 4px;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.15s;
    z-index: 21;
    white-space: nowrap;
}
.smg-axis-tooltip.visible { opacity: 1; }

/* ── Properties Panel (right-side collapsible) ── */
.smg-props-stack {
    position: absolute;
    bottom: 12px;
    right: 12px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    z-index: 20;
    pointer-events: auto;
}
.smg-props-panel {
    display: none;
    flex-direction: column;
    background: rgba(21,22,32,0.92);
    border: 1px solid #2d3a5a;
    border-radius: 8px;
    width: 168px;
    max-height: 320px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    font-size: 11px;
    color: #c9d1d9;
    overflow-y: auto;
    overflow-x: hidden;
    margin-bottom: 2px;
}
.smg-props-panel.open { display: flex; }

/* ── Tree Panel (tab inside right stack) ── */
.smg-tree-panel {
    display: none;
    flex-direction: column;
    background: rgba(21,22,32,0.92);
    border: 1px solid #2d3a5a;
    border-radius: 8px;
    width: 168px;
    max-height: 280px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    font-size: 11px;
    color: #c9d1d9;
    overflow-y: auto;
    margin-bottom: 2px;
}
.smg-tree-panel.open { display: flex; }
.smg-tree-panel::-webkit-scrollbar { width: 4px; }
.smg-tree-panel::-webkit-scrollbar-track { background: #1a2332; }
.smg-tree-panel::-webkit-scrollbar-thumb { background: #4a5568; border-radius: 2px; }
.smg-tree-body { padding: 2px 0; }
.smg-tree-row {
    display: flex;
    align-items: center;
    gap: 2px;
    cursor: pointer;
    font-size: 10px;
    border-left: 2px solid transparent;
    min-height: 18px;
    padding: 0 4px;
    transition: background 0.1s;
}
.smg-tree-row:hover { background: rgba(109,158,235,0.08); }
.smg-tree-row.selected {
    background: rgba(109,158,235,0.18);
    border-left-color: #6d9eeb;
}
.smg-tree-arrow {
    width: 8px;
    font-size: 6px;
    color: #4a5568;
    flex-shrink: 0;
    text-align: center;
    cursor: pointer;
    line-height: 18px;
}
.smg-tree-icon {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 2px;
    font-size: 8px;
    font-weight: 700;
}
.smg-tree-icon.t-mesh   { background: rgba(230,126,34,0.25); color: #e67e22; }
.smg-tree-icon.t-group  { background: rgba(46,204,113,0.2);  color: #2ecc71; }
.smg-tree-icon.t-light  { background: rgba(241,196,15,0.25); color: #f1c40f; }
.smg-tree-icon.t-camera { background: rgba(142,68,173,0.25); color: #8e44ad; }
.smg-tree-icon.t-bone   { background: rgba(26,188,156,0.25); color: #1abc9c; }
.smg-tree-icon.t-scene  { background: rgba(109,158,235,0.2); color: #6d9eeb; }
.smg-tree-icon.t-object { background: rgba(149,165,166,0.2); color: #95a5a6; }
.smg-tree-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 9px;
    line-height: 18px;
}
.smg-tree-actions {
    display: flex;
    gap: 1px;
    flex-shrink: 0;
    opacity: 0;
    transition: opacity 0.15s;
}
.smg-tree-row:hover .smg-tree-actions { opacity: 0.7; }
.smg-tree-act {
    width: 14px;
    height: 14px;
    background: none;
    border: none;
    padding: 0;
    font-size: 8px;
    line-height: 14px;
    text-align: center;
    cursor: pointer;
    color: #5a6a7a;
    border-radius: 2px;
}
.smg-tree-act:hover { color: #c9d1d9; background: rgba(255,255,255,0.06); }
.smg-tree-act.off { color: #2d3a5a; }
.smg-tree-children.collapsed { display: none; }

/* ── Light Panel ── */
.smg-light-panel {
    display: none;
    flex-direction: column;
    background: rgba(21,22,32,0.92);
    border: 1px solid #2d3a5a;
    border-radius: 8px;
    width: 210px;
    box-sizing: border-box;
    overflow-x: hidden;
    max-height: 340px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    font-size: 11px;
    color: #c9d1d9;
    overflow-y: auto;
    margin-bottom: 2px;
}
.smg-light-panel.open { display: flex; }
.smg-light-panel::-webkit-scrollbar { width: 4px; }
.smg-light-panel::-webkit-scrollbar-track { background: #1a2332; }
.smg-light-panel::-webkit-scrollbar-thumb { background: #4a5568; border-radius: 2px; }
.smg-light-section { padding: 5px 8px; border-bottom: 1px solid rgba(45,58,90,0.5); box-sizing: border-box; overflow: hidden; }
.smg-light-row { display: flex; align-items: center; gap: 4px; margin-bottom: 3px; min-width: 0; box-sizing: border-box; }
.smg-light-row label { font-size: 8px; color: #8899aa; width: 44px; flex-shrink: 0; }
.smg-light-row select {
    flex: 1 1 0; min-width: 0; font-size: 10px; color: #c9d1d9; background: #0d1117;
    border: 1px solid #2d3a5a; border-radius: 3px; padding: 1px 2px; outline: none;
}
.smg-light-row input[type="range"] {
    flex: 1 1 0; min-width: 0; height: 4px; -webkit-appearance: none; appearance: none;
    background: linear-gradient(90deg, #1e2636, #2d3a5a); border-radius: 2px; cursor: pointer;
}
.smg-light-row input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none; appearance: none; width: 10px; height: 10px;
    border-radius: 50%; background: #f1c40f; border: 1px solid #d4ac0d; cursor: grab;
}
.smg-light-row .smg-light-val { font-size: 9px; font-family: 'Fira Code', monospace; color: #c9d1d9; width: 32px; flex-shrink: 0; text-align: right; }
.smg-light-color-swatch {
    width: 24px; height: 18px; border: 1px solid #2d3a5a; border-radius: 3px;
    cursor: pointer; flex-shrink: 0; transition: border-color 0.15s;
}
.smg-light-color-swatch:hover { border-color: #f1c40f; }
.smg-light-item {
    padding: 4px 8px; border-bottom: 1px solid rgba(45,58,90,0.3);
    cursor: pointer; transition: background 0.1s;
}
.smg-light-item:hover { background: rgba(241,196,15,0.06); }
.smg-light-item.selected { background: rgba(241,196,15,0.12); border-left: 2px solid #f1c40f; }
.smg-light-item-header { display: flex; align-items: center; gap: 4px; font-size: 10px; }
.smg-light-item-icon { color: #f1c40f; font-size: 11px; }
.smg-light-item-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.smg-light-toggle {
    width: 28px; height: 14px; border-radius: 7px; border: none; cursor: pointer;
    background: #2d3a5a; position: relative; transition: background 0.2s; padding: 0;
}
.smg-light-toggle.on { background: #f1c40f; }
.smg-light-toggle::after {
    content: ''; position: absolute; top: 2px; left: 2px; width: 10px; height: 10px;
    border-radius: 50%; background: #fff; transition: transform 0.2s;
}
.smg-light-toggle.on::after { transform: translateX(14px); }

/* ── Material Panel ── */
.smg-mat-panel {
    display: none;
    flex-direction: column;
    background: rgba(21,22,32,0.92);
    border: 1px solid #2d3a5a;
    border-radius: 8px;
    width: 168px;
    max-height: 360px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    font-size: 11px;
    color: #c9d1d9;
    overflow-y: auto;
    margin-bottom: 2px;
}
.smg-mat-panel.open { display: flex; }
.smg-mat-panel::-webkit-scrollbar { width: 4px; }
.smg-mat-panel::-webkit-scrollbar-track { background: #1a2332; }
.smg-mat-panel::-webkit-scrollbar-thumb { background: #4a5568; border-radius: 2px; }
.smg-mat-section { padding: 5px 8px; border-bottom: 1px solid rgba(45,58,90,0.5); overflow: hidden; }
.smg-mat-label { font-size: 8px; text-transform: uppercase; color: #4a5568; letter-spacing: 0.4px; margin-bottom: 3px; }
.smg-mat-row { display: flex; align-items: center; gap: 4px; margin-bottom: 3px; min-width: 0; overflow: hidden; }
.smg-mat-row label { font-size: 8px; color: #8899aa; width: 44px; flex-shrink: 0; }
.smg-mat-row input[type="color"] {
    width: 24px; height: 18px; border: 1px solid #2d3a5a; border-radius: 3px;
    background: #0d1117; padding: 0; cursor: pointer; flex-shrink: 0;
}
.smg-color-swatch {
    width: 24px; height: 18px; border: 1px solid #2d3a5a; border-radius: 3px;
    cursor: pointer; flex-shrink: 0; transition: border-color 0.15s;
}
.smg-color-swatch:hover { border-color: #6d9eeb; }
.smg-color-swatch.active { border-color: #6d9eeb; box-shadow: 0 0 4px rgba(109,158,235,0.4); }
.smg-color-picker-frame {
    position: fixed; z-index: 10000; width: 300px; height: 420px;
    border: none; border-radius: 8px; box-shadow: 0 8px 32px rgba(0,0,0,0.6);
    display: none; background: #1a1d2e; transition: height 0.15s ease;
}
.smg-color-picker-frame.open { display: block; }
.smg-mat-row input[type="range"] {
    flex: 1; min-width: 0; height: 4px; -webkit-appearance: none; appearance: none;
    background: linear-gradient(90deg, #1e2636, #2d3a5a); border-radius: 2px; cursor: pointer;
}
.smg-mat-row input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none; appearance: none; width: 10px; height: 10px;
    border-radius: 50%; background: #6d9eeb; border: 1px solid #4a7bd4; cursor: grab;
}
.smg-mat-row .smg-mat-val { font-size: 9px; font-family: 'Fira Code', monospace; color: #c9d1d9; width: 28px; text-align: right; }
.smg-mat-tex-slot {
    display: flex; align-items: center; gap: 6px; padding: 3px 0; cursor: pointer;
    border-radius: 4px; transition: background 0.1s;
}
.smg-mat-tex-slot:hover { background: rgba(109,158,235,0.08); }
.smg-mat-tex-thumb {
    width: 22px; height: 22px; border: 1px solid #2d3a5a; border-radius: 3px;
    background: #0d1117; display: flex; align-items: center; justify-content: center;
    font-size: 7px; color: #4a5568; overflow: hidden; flex-shrink: 0;
}
.smg-mat-tex-thumb img { width: 100%; height: 100%; object-fit: cover; }
.smg-mat-tex-info { flex: 1; min-width: 0; }
.smg-mat-tex-name { font-size: 9px; color: #c9d1d9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.smg-mat-tex-size { font-size: 8px; color: #4a5568; }
.smg-mat-tex-remove { background: none; border: none; color: #5a6a7a; cursor: pointer; font-size: 10px; padding: 2px; }
.smg-mat-tex-remove:hover { color: #e57373; }
.smg-mat-uv-btn {
    padding: 3px 8px; border: 1px solid #2d3a5a; border-radius: 4px;
    background: rgba(21,22,32,0.8); color: #8899aa; cursor: pointer;
    font-size: 9px; font-family: 'Segoe UI', system-ui, sans-serif; transition: all 0.15s;
}
.smg-mat-uv-btn:hover { border-color: #4a5568; color: #c9d1d9; background: rgba(45,58,90,0.3); }
.smg-mat-uv-btn.active { border-color: #6d9eeb; color: #6d9eeb; background: rgba(109,158,235,0.15); }
.smg-mat-empty { padding: 16px; text-align: center; color: #4a5568; font-size: 10px; }

/* ── Undo History Panel ── */
.smg-history-panel {
    display: none;
    flex-direction: column;
    background: rgba(21,22,32,0.92);
    border: 1px solid #2d3a5a;
    border-radius: 8px;
    width: 168px;
    max-height: 260px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    font-size: 11px;
    color: #c9d1d9;
    overflow-y: auto;
    margin-bottom: 2px;
}
.smg-history-panel.open { display: flex; }
.smg-history-panel::-webkit-scrollbar { width: 4px; }
.smg-history-panel::-webkit-scrollbar-track { background: #1a2332; }
.smg-history-panel::-webkit-scrollbar-thumb { background: #4a5568; border-radius: 2px; }
.smg-history-body { padding: 2px 0; }
.smg-history-row {
    display: flex; align-items: center; gap: 4px; padding: 3px 8px;
    cursor: pointer; font-size: 9px; color: #8899aa; transition: background 0.1s;
    border-left: 2px solid transparent;
}
.smg-history-row:hover { background: rgba(109,158,235,0.08); }
.smg-history-row.current { background: rgba(109,158,235,0.18); border-left-color: #6d9eeb; color: #c9d1d9; }
.smg-history-row.future { opacity: 0.4; }
.smg-history-row .smg-h-icon { width: 14px; text-align: center; font-size: 10px; flex-shrink: 0; }
.smg-history-row .smg-h-label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.smg-history-row .smg-h-index { font-size: 8px; color: #4a5568; font-family: 'Fira Code', monospace; }
.smg-history-empty { padding: 14px; text-align: center; color: #4a5568; font-size: 10px; }

.smg-props-panel::-webkit-scrollbar { width: 4px; }
.smg-props-panel::-webkit-scrollbar-track { background: #1a2332; }
.smg-props-panel::-webkit-scrollbar-thumb { background: #4a5568; border-radius: 2px; }

.smg-props-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 10px;
    border-bottom: 1px solid #2d3a5a;
    background: linear-gradient(135deg, #2d3a5a, #1a2332);
    border-radius: 8px 8px 0 0;
}
.smg-props-title {
    font-weight: 600;
    font-size: 11px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 130px;
}
.smg-props-close {
    background: none;
    border: none;
    color: #6b7280;
    cursor: pointer;
    font-size: 14px;
    padding: 0 2px;
    line-height: 1;
}
.smg-props-close:hover { color: #e57373; }

.smg-props-section {
    padding: 8px 10px;
    border-bottom: 1px solid rgba(45,58,90,0.5);
}
.smg-props-label {
    font-size: 9px;
    text-transform: uppercase;
    color: #4a5568;
    letter-spacing: 0.5px;
    margin-bottom: 4px;
}

.smg-props-row {
    display: flex;
    align-items: center;
    gap: 3px;
    margin-bottom: 3px;
}
.smg-props-axis {
    width: 14px;
    height: 14px;
    border-radius: 2px;
    text-align: center;
    line-height: 14px;
    font-size: 9px;
    font-weight: 700;
    flex-shrink: 0;
}
.smg-props-axis.x { background: rgba(231,76,60,0.3); color: #e74c3c; }
.smg-props-axis.y { background: rgba(46,204,113,0.3); color: #2ecc71; }
.smg-props-axis.z { background: rgba(52,152,219,0.3); color: #3498db; }

.smg-props-input {
    flex: 1;
    min-width: 0;
    background: #0d1117;
    border: 1px solid #2d3a5a;
    border-radius: 3px;
    padding: 2px 4px;
    font-size: 10px;
    font-family: 'Fira Code', 'Cascadia Code', monospace;
    color: #c9d1d9;
    text-align: right;
    outline: none;
    width: 0;
    cursor: ew-resize;
    touch-action: none;
}
.smg-props-input:focus { border-color: #6d9eeb; cursor: text; }
.smg-props-input.locked { opacity: 0.4; pointer-events: none; }

.smg-props-lock {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    background: none;
    border: none;
    padding: 0;
    font-size: 8px;
    line-height: 14px;
    text-align: center;
    cursor: pointer;
    color: #4a5568;
    border-radius: 2px;
    transition: color 0.15s;
}
.smg-props-lock:hover { color: #c9d1d9; }
.smg-props-lock.locked { color: #e67e22; }

.smg-props-count {
    display: inline-block;
    background: #6d9eeb33;
    color: #6d9eeb;
    font-size: 8px;
    padding: 1px 5px;
    border-radius: 3px;
    margin-left: 4px;
    font-weight: 600;
}

/* ── Drag Info Overlay (single-axis, near gizmo) ── */
.smg-drag-info {
    position: absolute;
    display: none;
    align-items: center;
    gap: 4px;
    padding: 3px 8px;
    background: rgba(21,22,32,0.95);
    border: 1px solid #2d3a5a;
    border-radius: 5px;
    font-family: 'Fira Code', 'Cascadia Code', monospace;
    font-size: 11px;
    color: #c9d1d9;
    pointer-events: auto;
    z-index: 25;
    white-space: nowrap;
}
.smg-drag-info.visible { display: flex; }
.smg-drag-info .smg-drag-label {
    font-weight: 700;
    font-size: 10px;
    width: 12px;
    text-align: center;
}
.smg-drag-info .smg-drag-label.x { color: #e74c3c; }
.smg-drag-info .smg-drag-label.y { color: #2ecc71; }
.smg-drag-info .smg-drag-label.z { color: #3498db; }
.smg-drag-info input {
    background: #0d1117;
    border: 1px solid #2d3a5a;
    border-radius: 3px;
    color: #c9d1d9;
    font: inherit;
    width: 70px;
    text-align: right;
    outline: none;
    padding: 2px 5px;
}
.smg-drag-info input:focus { border-color: #6d9eeb; }

/* ── Grid Controls (above UCS widget) ── */
.smg-panel-stack {
    position: absolute;
    bottom: 118px;
    left: 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    z-index: 20;
    pointer-events: auto;
}

/* Collapsed toggle button */
.smg-panel-toggle {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 1.5px solid #2d3a5a;
    background: rgba(21,22,32,0.9);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
    color: #6b7280;
    flex-shrink: 0;
}
.smg-panel-toggle:hover { border-color: #4a5568; color: #c9d1d9; }
.smg-panel-toggle.open { border-color: #6d9eeb; box-shadow: 0 0 5px rgba(109,158,235,0.3); color: #c9d1d9; }
.smg-panel-toggle svg { width: 14px; height: 14px; }

/* Expandable panel body */
.smg-panel-body {
    display: none;
    flex-direction: column;
    gap: 6px;
    background: rgba(21,22,32,0.92);
    border: 1px solid #2d3a5a;
    border-radius: 8px;
    padding: 8px;
    width: 110px;
    margin-top: 2px;
}
.smg-panel-body.open { display: flex; }

/* Plane/tool button row inside panel */
.smg-panel-btn-row {
    display: flex;
    gap: 4px;
    justify-content: center;
}

.smg-grid-slider-row {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.smg-grid-slider-label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 8px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    color: #6b7280;
    text-transform: uppercase;
    letter-spacing: 0.3px;
}
.smg-grid-slider-value {
    color: #c9d1d9;
    font-family: 'Fira Code', 'Cascadia Code', monospace;
    font-size: 9px;
}
.smg-grid-slider {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(90deg, #1e2636, #2d3a5a);
    outline: none;
    cursor: pointer;
}
.smg-grid-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #6d9eeb;
    border: 1px solid #4a7bd4;
    cursor: grab;
    box-shadow: 0 0 4px rgba(109,158,235,0.4);
}
.smg-grid-slider::-moz-range-thumb {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #6d9eeb;
    border: 1px solid #4a7bd4;
    cursor: grab;
    box-shadow: 0 0 4px rgba(109,158,235,0.4);
}
.smg-grid-slider::-webkit-slider-thumb:hover {
    background: #8bb4f0;
    box-shadow: 0 0 6px rgba(109,158,235,0.6);
}
.smg-grid-slider:active::-webkit-slider-thumb { cursor: grabbing; }

/* Round toggle buttons inside panels */
.smg-plane-btn {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 1.5px solid #2d3a5a;
    background: rgba(21,22,32,0.85);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    transition: border-color 0.15s, box-shadow 0.15s;
    position: relative;
}
.smg-plane-btn:hover { border-color: #4a5568; }
.smg-plane-btn.active { border-color: #6d9eeb; box-shadow: 0 0 5px rgba(109,158,235,0.4); }
.smg-plane-btn svg { width: 14px; height: 14px; }
.smg-plane-btn-label {
    position: absolute;
    bottom: -11px;
    left: 50%;
    transform: translateX(-50%);
    font-size: 7px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    color: #4a5568;
    white-space: nowrap;
    letter-spacing: 0.3px;
}
.smg-plane-btn.active .smg-plane-btn-label { color: #8899aa; }

/* Separator line inside panels */
.smg-panel-sep {
    height: 1px;
    background: #2d3a5a;
    margin: 2px 0;
    opacity: 0.5;
}

/* Grid origin (UCS offset) inputs */
.smg-origin-row {
    display: flex;
    align-items: center;
    gap: 3px;
    flex-wrap: wrap;
}
.smg-origin-label {
    font-size: 8px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    color: #6b7280;
    text-transform: uppercase;
    letter-spacing: 0.3px;
    width: 100%;
    margin-bottom: 1px;
}
.smg-origin-input-wrap {
    display: flex;
    align-items: center;
    gap: 2px;
    flex: 1;
    min-width: 0;
}
.smg-origin-axis {
    font-size: 8px;
    font-weight: 700;
    font-family: 'Fira Code', 'Cascadia Code', monospace;
    flex-shrink: 0;
    background: none;
    border: 1px solid transparent;
    border-radius: 3px;
    padding: 1px 3px;
    cursor: pointer;
    transition: all 0.15s;
    line-height: 1;
}
.smg-origin-axis:hover {
    border-color: currentColor;
    background: rgba(255,255,255,0.08);
}
.smg-origin-input {
    width: 100%;
    min-width: 0;
    height: 18px;
    background: rgba(30,35,50,0.9);
    border: 1px solid #2d3a5a;
    border-radius: 3px;
    color: #c9d1d9;
    font-size: 9px;
    font-family: 'Fira Code', 'Cascadia Code', monospace;
    padding: 0 3px;
    text-align: center;
    outline: none;
    -moz-appearance: textfield;
}
.smg-origin-input::-webkit-inner-spin-button,
.smg-origin-input::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
}
.smg-origin-input:focus {
    border-color: #6d9eeb;
    box-shadow: 0 0 4px rgba(109,158,235,0.3);
}

/* Unit selector dropdown */
.smg-unit-row {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 2px;
}
.smg-unit-label {
    font-size: 8px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    color: #6b7280;
    text-transform: uppercase;
    letter-spacing: 0.3px;
}
.smg-unit-select {
    flex: 1;
    min-width: 0;
    max-width: 52px;
    height: 18px;
    background: rgba(30,35,50,0.9);
    border: 1px solid #2d3a5a;
    border-radius: 3px;
    color: #c9d1d9;
    font-size: 9px;
    font-family: 'Fira Code', 'Cascadia Code', monospace;
    padding: 0 2px;
    outline: none;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
}
.smg-unit-select:focus {
    border-color: #6d9eeb;
}
.smg-unit-select optgroup {
    background: #151620;
    color: #6b7280;
    font-size: 8px;
}
.smg-unit-select option {
    background: #151620;
    color: #c9d1d9;
    font-size: 9px;
}
.smg-unit-badge {
    font-size: 8px;
    font-family: 'Fira Code', 'Cascadia Code', monospace;
    color: #6d9eeb;
    background: rgba(109,158,235,0.12);
    border-radius: 3px;
    padding: 1px 4px;
    letter-spacing: 0.3px;
}

/* ── Animation Transport Panel ── */
.smg-anim-panel {
    display: none;
    flex-direction: column;
    background: rgba(21,22,32,0.92);
    border: 1px solid #2d3a5a;
    border-radius: 8px;
    width: 168px;
    font-family: 'Segoe UI', system-ui, sans-serif;
    font-size: 11px;
    color: #c9d1d9;
    margin-bottom: 2px;
}
.smg-anim-panel.open { display: flex; }
.smg-anim-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 5px 8px; border-bottom: 1px solid rgba(45,58,90,0.5);
    font-size: 10px; font-weight: 600; color: #8b949e;
}
.smg-anim-body { padding: 6px 8px; display: flex; flex-direction: column; gap: 5px; }
.smg-anim-row { display: flex; align-items: center; gap: 4px; }
.smg-anim-row label { font-size: 8px; color: #8899aa; width: 34px; flex-shrink: 0; }
.smg-anim-row select {
    flex: 1; font-size: 10px; color: #c9d1d9; background: #0d1117;
    border: 1px solid #2d3a5a; border-radius: 3px; padding: 1px 2px; outline: none;
}
.smg-anim-row select:focus { border-color: #6d9eeb; }
.smg-anim-controls { display: flex; align-items: center; justify-content: center; gap: 2px; }
.smg-anim-btn {
    width: 22px; height: 22px; border-radius: 4px; border: 1px solid #2d3a5a;
    background: rgba(21,22,32,0.9); color: #6b7280; cursor: pointer;
    display: flex; align-items: center; justify-content: center; padding: 0;
    transition: border-color 0.15s, color 0.15s;
}
.smg-anim-btn:hover { border-color: #4a5568; color: #c9d1d9; }
.smg-anim-btn.active { border-color: #6d9eeb; color: #c9d1d9; box-shadow: 0 0 4px rgba(109,158,235,0.3); }
.smg-anim-btn svg { width: 11px; height: 11px; }
.smg-anim-scrub {
    flex: 1; height: 4px; -webkit-appearance: none; appearance: none;
    background: linear-gradient(90deg, #1e2636, #2d3a5a); border-radius: 2px;
    cursor: pointer; outline: none;
}
.smg-anim-scrub::-webkit-slider-thumb {
    -webkit-appearance: none; appearance: none; width: 10px; height: 10px;
    border-radius: 50%; background: #6d9eeb; border: 1px solid #4a7ad4; cursor: grab;
}
.smg-anim-time {
    font-size: 8px; font-family: 'Fira Code', monospace;
    color: #c9d1d9; min-width: 50px; text-align: right;
}

/* ─── Skeleton Panel ──────────────────── */
.smg-skel-panel {
    display: none; position: absolute; right: 0; bottom: 28px;
    width: 260px; max-height: 65vh; overflow-y: auto;
    background: rgba(21,22,32,0.92); border: 1px solid #2d3a5a;
    border-radius: 6px 0 0 6px; font-size: 10px; color: #c9d1d9;
    scrollbar-width: thin; scrollbar-color: #2d3a5a transparent;
}
.smg-skel-panel.open { display: block; }
.smg-skel-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 4px 8px; border-bottom: 1px solid #2d3a5a;
    font-size: 10px; color: #6d9eeb;
}
.smg-skel-body { padding: 4px; }
.smg-skel-toggle-row {
    display: flex; align-items: center; justify-content: space-between;
    padding: 3px 6px; border-bottom: 1px solid rgba(45,58,90,0.5);
}
.smg-skel-toggle-row label { font-size: 9px; color: #8b95a5; }
.smg-skel-toggle-row input[type="checkbox"] { accent-color: #6d9eeb; }
.smg-skel-bone-list { padding: 2px 0; }
.smg-skel-bone {
    display: flex; align-items: center; gap: 4px;
    padding: 2px 4px 2px 0; cursor: pointer; border-radius: 3px;
    transition: background 0.1s;
}
.smg-skel-bone:hover { background: rgba(109,158,235,0.08); }
.smg-skel-bone.selected { background: rgba(109,158,235,0.18); }
.smg-skel-bone-icon {
    display: inline-flex; width: 14px; height: 14px;
    align-items: center; justify-content: center;
    font-size: 8px; border-radius: 3px;
    background: rgba(0,180,180,0.12); color: #3ecfcf;
}
.smg-skel-bone-name {
    flex: 1; white-space: nowrap;
    font-size: 9px;
}
.smg-skel-bone-idx { font-size: 8px; color: #4a5568; min-width: 16px; text-align: right; }
.smg-skel-empty {
    padding: 12px; text-align: center; color: #4a5568; font-size: 10px;
}
`;

// ─── Main Class ──────────────────────────────────────────────────

class SmartGizmoUI {
  /**
   * @param {HTMLElement} viewerElement - <smart-model-viewer> element
   * @param {object} [options]
   * @param {boolean} [options.snap=true] - Enable grid snapping
   * @param {number}  [options.gridUnit=1] - Grid spacing unit
   * @param {number}  [options.gridSize=20] - Total grid size
   * @param {number}  [options.gridDivisions=20] - Number of divisions
   * @param {boolean} [options.showDots=true] - Show dots at intersections
   * @param {boolean} [options.axisWidget=true] - Show corner axis widget
   * @param {boolean} [options.propsPanel=true] - Enable right-click properties
   * @param {boolean} [options.dragInfo=true] - Show position while dragging
   */
  constructor(viewerElement, options = {}) {
    this._viewer = viewerElement;
    this._options = {
      snapMode:
        options.snapMode || (options.snap !== false ? "intersection" : "off"), // 'off' | 'intersection' | 'middle'
      gridUnit: options.gridUnit || 0.5,
      gridSize: options.gridSize || 20,
      showDots: options.showDots !== false,
      axisWidget: options.axisWidget !== false,
      propsPanel: options.propsPanel !== false,
      dragInfo: options.dragInfo !== false,
      axesScale: options.axesScale || 5,
    };

    // Auto-calculate grid divisions (capped for performance)
    this._options.gridDivisions =
      options.gridDivisions ||
      Math.min(
        Math.round(this._options.gridSize / this._options.gridUnit),
        200,
      );

    // Internal state
    this._axisScene = null;
    this._axisCamera = null;
    this._axisRenderer = null;
    this._axisRaycaster = new THREE.Raycaster();
    this._axisPointer = new THREE.Vector2();
    this._axisSpheres = []; // { mesh, hitbox, axis, view }
    this._hoveredAxis = null;

    this._customGrid = null;
    this._customAxes = null;
    this._gridDots = null; // intersection dots (full-grid)
    this._gridDotsMid = null; // middle dots (half-grid)

    // Grid origin offset (UCS intersection point)
    this._gridOrigin = new THREE.Vector3(0, 0, 0);
    this._originUCS = null; // mini UCS indicator at origin

    // Display unit system (internal always meters, display multiplied)
    this._displayUnit = "m"; // key into UNIT_DEFS
    this._unitSelectEl = null;

    this._propsPanelEl = null;
    this._propsPanelOpen = false;
    this._propsTarget = null;
    this._propsMulti = false; // true when showing multi-select aggregate
    this._lockedAxes = { position: {}, rotation: {}, scale: {} }; // { prop: { axis: true } }

    this._dragInfoEl = null;

    // Plane grids state: XZ is the default ground grid, XY and YZ are additional
    this._planeGrids = { xy: null, xz: null, yz: null };
    this._planeEnabled = {
      xy: false,
      xz: true, // default ground grid
      yz: false,
    };

    this._disposed = false;
    this._lastHistoryDetail = {};
    this._tools = null;

    // Build UI into viewer's shadow DOM
    this._injectStyles();

    // Wait for viewer init
    if (this._viewer.renderer) {
      this._init();
    } else {
      const onLoaded = () => {
        this._init();
        this._viewer.removeEventListener("model-loaded", onLoaded);
      };
      this._viewer.addEventListener("model-loaded", onLoaded);
      // Also try on next frame in case renderer exists but no model yet
      requestAnimationFrame(() => {
        if (this._viewer.renderer && !this._axisScene) this._init();
      });
    }
  }

  _init() {
    if (this._disposed) return;

    // Replace default grid/axes
    this._replaceGrid();
    this._replaceAxes();

    // Build axis widget
    if (this._options.axisWidget) this._buildAxisWidget();

    // Build right panel (properties + tree tabs + gizmo tools)
    if (this._options.propsPanel) this._buildRightPanel();

    // Build drag info overlay
    if (this._options.dragInfo) this._buildDragInfo();

    // Build collapsible grid panel above UCS widget (left side)
    this._buildPanelStack();

    // Hook into viewer render loop for axis widget sync
    this._hookRenderLoop();
  }

  // ─── Public API ──────────────────────────────────────────────

  /** Get nearest snap point for a world position */
  snapToGrid(position) {
    const u = this._options.gridUnit;
    const mode = this._options.snapMode;
    const o = this._gridOrigin;
    if (mode === "middle") {
      // Snap to midpoints (half-grid steps) offset by origin
      const half = u / 2;
      return new THREE.Vector3(
        Math.round((position.x - o.x) / half) * half + o.x,
        Math.round((position.y - o.y) / half) * half + o.y,
        Math.round((position.z - o.z) / half) * half + o.z,
      );
    }
    // Default: intersection (full-grid steps) offset by origin
    return new THREE.Vector3(
      Math.round((position.x - o.x) / u) * u + o.x,
      Math.round((position.y - o.y) / u) * u + o.y,
      Math.round((position.z - o.z) / u) * u + o.z,
    );
  }

  /** Snap enabled if mode is not 'off' */
  get snapEnabled() {
    return this._options.snapMode !== "off";
  }
  set snapEnabled(v) {
    this._options.snapMode = v ? "intersection" : "off";
  }

  /** Grid origin offset (UCS intersection point) */
  get gridOrigin() {
    return this._gridOrigin;
  }

  /** Active grid plane: yz > xy > xz priority */
  get activePlane() {
    const pe = this._planeEnabled;
    if (pe.yz) return "yz";
    if (pe.xy) return "xy";
    return "xz";
  }

  /** Current display unit key (e.g. "m", "cm", "ft") */
  get displayUnit() {
    return this._displayUnit;
  }

  /** Display multiplier: internal meters × factor = display value */
  get unitFactor() {
    return UNIT_DEFS[this._displayUnit]?.factor || 1;
  }

  /** Unit suffix label */
  get unitLabel() {
    return UNIT_DEFS[this._displayUnit]?.label || "m";
  }

  /** Convert internal meters to display value */
  toDisplay(meters) {
    return meters * this.unitFactor;
  }

  /** Convert display value back to internal meters */
  fromDisplay(displayVal) {
    return displayVal / this.unitFactor;
  }

  /** Link to SmartModelTools instance for undo/material tracking */
  set tools(t) {
    this._tools = t;
  }
  get tools() {
    return this._tools;
  }

  /** Get/set snap mode: 'off' | 'intersection' | 'middle' */
  get snapMode() {
    return this._options.snapMode;
  }
  set snapMode(mode) {
    this._options.snapMode = mode;
  }

  /** Cycle snap mode: off → intersection → middle → off */
  cycleSnapMode() {
    const modes = ["off", "intersection", "middle"];
    const idx = modes.indexOf(this._options.snapMode);
    this._options.snapMode = modes[(idx + 1) % modes.length];
    this._syncDotsVisibility();
    return this._options.snapMode;
  }

  /** Sync grid dots visibility to current snap mode */
  _syncDotsVisibility() {
    const mode = this._options.snapMode;
    const planeXZ = this._planeEnabled ? this._planeEnabled.xz : true;
    if (this._gridDots) {
      this._gridDots.visible = mode !== "off" && planeXZ;
    }
    if (this._gridDotsMid) {
      this._gridDotsMid.visible = mode === "middle" && planeXZ;
    }
    // Update plane grid dots too
    ["xy", "yz"].forEach((key) => {
      const group = this._planeGrids?.[key];
      if (!group) return;
      const planeOn = this._planeEnabled?.[key];
      group.children.forEach((child) => {
        if (child.isPoints && child.name === "__smg_plane_dots") {
          child.visible = mode !== "off" && planeOn;
        } else if (child.isPoints && child.name === "__smg_plane_dots_mid") {
          child.visible = mode === "middle" && planeOn;
        }
      });
    });
  }

  /** Change grid unit */
  set gridUnit(v) {
    this._options.gridUnit = v;
    this._options.gridDivisions = Math.min(
      Math.round(this._options.gridSize / v),
      200,
    );
    this._replaceGrid();
    // Sync ratio slider if it exists
    if (this._ratioSliderEl) {
      this._ratioSliderEl.value = String(v);
      if (this._ratioValEl) this._ratioValEl.textContent = v.toFixed(1);
    }
    // Sync origin input steps
    if (this._originInputs) {
      Object.values(this._originInputs).forEach(
        (inp) => (inp.step = String(v)),
      );
    }
    // Notify editor so snap label can sync
    this._viewer.dispatchEvent(
      new CustomEvent("grid-unit-changed", {
        detail: { gridUnit: v, snapMode: this._options.snapMode },
        bubbles: true,
        composed: true,
      }),
    );
  }
  get gridUnit() {
    return this._options.gridUnit;
  }

  /** Change grid extent */
  set gridSize(v) {
    this._options.gridSize = v;
    this._options.gridDivisions = Math.min(
      Math.round(v / this._options.gridUnit),
      200,
    );
    this._replaceGrid();
    this._replaceAxes();
  }
  get gridSize() {
    return this._options.gridSize;
  }

  /** Show/hide properties panel */
  showProperties(object) {
    if (!this._propsPanelEl) return;
    this._propsTarget = object;
    this._propsMulti = false;
    this._updatePropsPanel();
    this._switchTab("props");
  }

  /** Show properties for current multi-selection (computed center) */
  showMultiProperties() {
    if (!this._propsPanelEl) return;
    const objs = this._viewer.selectedObjects || [];
    if (objs.length === 0) {
      this.hideProperties();
      return;
    }
    if (objs.length === 1) {
      this.showProperties(objs[0]);
      return;
    }
    this._propsTarget = objs[0]; // primary for reference
    this._propsMulti = true;
    this._updatePropsPanel();
    this._switchTab("props");
  }

  hideProperties() {
    if (this._propsPanelEl) {
      this._switchTab(null);
      this._propsTarget = null;
    }
  }

  /** Get locked axes state { position: { x: bool }, rotation: { ... }, scale: { ... } } */
  get lockedAxes() {
    return this._lockedAxes;
  }

  /** Change axes helper length */
  set axesScale(v) {
    this._options.axesScale = v;
    this._replaceAxes();
  }
  get axesScale() {
    return this._options.axesScale;
  }

  /** Update grid to match model scale */
  scaleToModel() {
    const model = this._viewer.model;
    if (!model) return;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    this._options.gridSize = Math.max(maxDim * 3, 5);
    this._options.gridDivisions = Math.min(
      Math.round(this._options.gridSize / this._options.gridUnit),
      60,
    );
    this._replaceGrid();
    this._replaceAxes();
  }

  /** Dispose everything */
  dispose() {
    this._disposed = true;
    if (this._axisRenderer) {
      this._axisRenderer.dispose();
      this._axisRenderer.forceContextLoss();
    }
    if (this._axisWidgetEl) this._axisWidgetEl.remove();
    if (this._tooltipEl) this._tooltipEl.remove();
    if (this._propsStackEl) this._propsStackEl.remove();
    if (this._dragInfoEl) this._dragInfoEl.remove();
    if (this._panelStackEl) this._panelStackEl.remove();

    // Clean up scene objects
    const scene = this._viewer.scene;
    if (scene) {
      [
        this._customGrid,
        this._gridDots,
        this._customAxes,
        this._originUCS,
        this._planeGrids.xy,
        this._planeGrids.yz,
      ].forEach((obj) => {
        if (obj) {
          scene.remove(obj);
          obj.traverse((c) => {
            if (c.geometry) c.geometry.dispose();
            if (c.material) {
              const mats = Array.isArray(c.material)
                ? c.material
                : [c.material];
              mats.forEach((m) => m.dispose());
            }
          });
        }
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // 1. CUSTOM GRID — lines + snap dots
  // ═══════════════════════════════════════════════════════════════

  _replaceGrid() {
    const scene = this._viewer.scene;
    if (!scene) return;

    // Remove viewer's default grid
    const defaultGrid = scene.getObjectByName("__smv_grid");
    if (defaultGrid) {
      scene.remove(defaultGrid);
      defaultGrid.dispose();
    }

    // Remove our previous grid
    if (this._customGrid) {
      scene.remove(this._customGrid);
      this._customGrid.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) c.material.dispose();
      });
    }
    if (this._gridDots) {
      scene.remove(this._gridDots);
      this._gridDots.geometry.dispose();
      this._gridDots.material.dispose();
    }
    if (this._gridDotsMid) {
      scene.remove(this._gridDotsMid);
      this._gridDotsMid.geometry.dispose();
      this._gridDotsMid.material.dispose();
    }

    if (!this._viewer.hasAttribute("show-grid")) return;

    const { gridSize, gridDivisions, gridUnit, showDots } = this._options;

    // ── Grid lines (subtle) ──
    const gridGroup = new THREE.Group();
    gridGroup.name = "__smg_grid";

    // Line grid
    const grid = new THREE.GridHelper(
      gridSize,
      gridDivisions,
      0x2d3a5a,
      0x1e2636,
    );
    grid.material.transparent = true;
    grid.material.opacity = 0.6;
    gridGroup.add(grid);

    // ── Major lines (every 5 units) ──
    const majorDivisions = Math.max(Math.floor(gridDivisions / 5), 1);
    const majorGrid = new THREE.GridHelper(
      gridSize,
      majorDivisions,
      0x4a5568,
      0x4a5568,
    );
    majorGrid.material.transparent = true;
    majorGrid.material.opacity = 0.4;
    majorGrid.position.y = 0.001;
    gridGroup.add(majorGrid);

    // Apply grid origin offset
    gridGroup.position.copy(this._gridOrigin);

    scene.add(gridGroup);
    this._customGrid = gridGroup;

    // ── Snap dots: intersection (full-grid) + middle (half-grid) ──
    if (showDots) {
      const half = gridSize / 2;
      const step = gridSize / gridDivisions;
      const hStep = step / 2;

      // Intersection dots (full-grid points)
      const intPts = [];
      for (let x = -half; x <= half + 0.001; x += step) {
        for (let z = -half; z <= half + 0.001; z += step) {
          intPts.push(x, 0.005, z);
        }
      }
      const intGeo = new THREE.BufferGeometry();
      intGeo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(intPts, 3),
      );
      const intMat = new THREE.PointsMaterial({
        color: 0x9b59b6,
        size: 3,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.45,
      });
      this._gridDots = new THREE.Points(intGeo, intMat);
      this._gridDots.name = "__smg_dots";
      this._gridDots.position.copy(this._gridOrigin);
      scene.add(this._gridDots);

      // Middle dots (half-grid points, excluding full-grid)
      const midPts = [];
      for (let x = -half; x <= half + 0.001; x += hStep) {
        for (let z = -half; z <= half + 0.001; z += hStep) {
          const onGridX = Math.abs(Math.round(x / step) * step - x) < 0.0001;
          const onGridZ = Math.abs(Math.round(z / step) * step - z) < 0.0001;
          if (onGridX && onGridZ) continue; // skip full-grid points
          midPts.push(x, 0.005, z);
        }
      }
      const midGeo = new THREE.BufferGeometry();
      midGeo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(midPts, 3),
      );
      const midMat = new THREE.PointsMaterial({
        color: 0xe67e22,
        size: 2.5,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.35,
      });
      this._gridDotsMid = new THREE.Points(midGeo, midMat);
      this._gridDotsMid.name = "__smg_dots_mid";
      this._gridDotsMid.position.copy(this._gridOrigin);
      scene.add(this._gridDotsMid);

      // Set initial visibility from snap mode
      this._syncDotsVisibility();
    }

    // Sync plane grids with new grid settings
    if (this._planeTogglesEl) this._updatePlaneGrids();

    // Update mini UCS at origin
    this._updateOriginUCS();
  }

  // ═══════════════════════════════════════════════════════════════
  // 1b. ORIGIN UCS — small crosshair + intersection planes at grid origin
  // ═══════════════════════════════════════════════════════════════

  _updateOriginUCS() {
    const scene = this._viewer.scene;
    if (!scene) return;

    // Remove previous
    if (this._originUCS) {
      scene.remove(this._originUCS);
      this._originUCS.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach((m) => m.dispose());
        }
      });
      this._originUCS = null;
    }

    const o = this._gridOrigin;
    // Only show when origin is non-zero
    if (o.x === 0 && o.y === 0 && o.z === 0) return;

    const unit = this._options.gridUnit;
    const armLen = unit * 3; // arm length = 3 grid units
    const group = new THREE.Group();
    group.name = "__smg_origin_ucs";
    group.position.copy(o);

    // ── Axis arms (positive + negative, colored) ──
    const axesDef = [
      { dir: new THREE.Vector3(1, 0, 0), color: 0xe74c3c }, // X red
      { dir: new THREE.Vector3(0, 1, 0), color: 0x2ecc71 }, // Y green
      { dir: new THREE.Vector3(0, 0, 1), color: 0x3498db }, // Z blue
    ];

    axesDef.forEach(({ dir, color }) => {
      // Positive arm
      const pGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        dir.clone().multiplyScalar(armLen),
      ]);
      const pMat = new THREE.LineBasicMaterial({
        color,
        linewidth: 2,
        transparent: true,
        opacity: 0.9,
      });
      group.add(new THREE.Line(pGeo, pMat));

      // Negative arm (dimmer)
      const nGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        dir.clone().multiplyScalar(-armLen * 0.5),
      ]);
      const nMat = new THREE.LineBasicMaterial({
        color,
        linewidth: 1,
        transparent: true,
        opacity: 0.35,
      });
      group.add(new THREE.Line(nGeo, nMat));

      // Small cone tip on positive end
      const coneGeo = new THREE.ConeGeometry(unit * 0.12, unit * 0.35, 8);
      const coneMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.copy(dir.clone().multiplyScalar(armLen));
      // Orient cone along axis direction
      if (dir.x === 1) cone.rotation.z = -Math.PI / 2;
      else if (dir.z === 1) cone.rotation.x = Math.PI / 2;
      // Y is default cone orientation
      group.add(cone);
    });

    // ── Small intersection planes (semi-transparent quads) ──
    const planeSize = unit * 1.2;
    const planeAlpha = 0.12;

    // XY plane (blue-ish)
    if (this._planeEnabled.xy || this._planeEnabled.xz) {
      const xyGeo = new THREE.PlaneGeometry(planeSize, planeSize);
      const xyMat = new THREE.MeshBasicMaterial({
        color: 0x3498db,
        transparent: true,
        opacity: planeAlpha,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const xyPlane = new THREE.Mesh(xyGeo, xyMat);
      xyPlane.position.set(planeSize / 2, planeSize / 2, 0);
      group.add(xyPlane);
    }

    // XZ plane (green-ish)
    if (this._planeEnabled.xz) {
      const xzGeo = new THREE.PlaneGeometry(planeSize, planeSize);
      const xzMat = new THREE.MeshBasicMaterial({
        color: 0x2ecc71,
        transparent: true,
        opacity: planeAlpha,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const xzPlane = new THREE.Mesh(xzGeo, xzMat);
      xzPlane.rotation.x = -Math.PI / 2;
      xzPlane.position.set(planeSize / 2, 0, planeSize / 2);
      group.add(xzPlane);
    }

    // YZ plane (red-ish)
    if (this._planeEnabled.yz || this._planeEnabled.xz) {
      const yzGeo = new THREE.PlaneGeometry(planeSize, planeSize);
      const yzMat = new THREE.MeshBasicMaterial({
        color: 0xe74c3c,
        transparent: true,
        opacity: planeAlpha,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const yzPlane = new THREE.Mesh(yzGeo, yzMat);
      yzPlane.rotation.y = Math.PI / 2;
      yzPlane.position.set(0, planeSize / 2, planeSize / 2);
      group.add(yzPlane);
    }

    // ── Center sphere (origin point) ──
    const sphereGeo = new THREE.SphereGeometry(unit * 0.1, 12, 12);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
    });
    group.add(new THREE.Mesh(sphereGeo, sphereMat));

    // ── Pulsing ring — orient to active plane ──
    const ringGeo = new THREE.RingGeometry(unit * 0.2, unit * 0.28, 24);
    const ap = this.activePlane;
    const ringColor =
      ap === "yz" ? 0xe74c3c : ap === "xy" ? 0x3498db : 0xffd700;
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    // Ring lies flat on the active working plane
    if (ap === "xz")
      ring.rotation.x = -Math.PI / 2; // XZ ground (Y up)
    else if (ap === "xy") {
      /* default PlaneGeometry = XY */
    } // XY wall (Z up)
    else if (ap === "yz") ring.rotation.y = Math.PI / 2; // YZ wall (X up)
    group.add(ring);

    // ── "Up" arrow — thicker line along the plane-normal axis ──
    const upDir =
      ap === "yz"
        ? new THREE.Vector3(1, 0, 0)
        : ap === "xy"
          ? new THREE.Vector3(0, 0, 1)
          : new THREE.Vector3(0, 1, 0);
    const upColor = ap === "yz" ? 0xe74c3c : ap === "xy" ? 0x3498db : 0x2ecc71;
    const upLen = armLen * 1.25;
    const upGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      upDir.clone().multiplyScalar(upLen),
    ]);
    const upMat = new THREE.LineBasicMaterial({
      color: upColor,
      linewidth: 3,
      transparent: true,
      opacity: 1,
    });
    group.add(new THREE.Line(upGeo, upMat));
    // Extra cone tip for "up"
    const upConeGeo = new THREE.ConeGeometry(unit * 0.15, unit * 0.45, 8);
    const upConeMat = new THREE.MeshBasicMaterial({
      color: upColor,
      transparent: true,
      opacity: 0.95,
    });
    const upCone = new THREE.Mesh(upConeGeo, upConeMat);
    upCone.position.copy(upDir.clone().multiplyScalar(upLen));
    if (upDir.x === 1) upCone.rotation.z = -Math.PI / 2;
    else if (upDir.z === 1) upCone.rotation.x = Math.PI / 2;
    group.add(upCone);

    group.renderOrder = 999;
    scene.add(group);
    this._originUCS = group;
  }

  // ═══════════════════════════════════════════════════════════════
  // 2. CUSTOM AXES — thick colored lines with spheres at tips
  // ═══════════════════════════════════════════════════════════════

  _replaceAxes() {
    const scene = this._viewer.scene;
    if (!scene) return;

    // Remove viewer's default axes
    const defaultAxes = scene.getObjectByName("__smv_axes");
    if (defaultAxes) {
      scene.remove(defaultAxes);
      defaultAxes.dispose();
    }

    // Remove our previous axes
    if (this._customAxes) {
      scene.remove(this._customAxes);
      this._customAxes.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach((m) => m.dispose());
        }
      });
    }

    if (!this._viewer.hasAttribute("show-axes")) return;

    const axisLength = this._options.axesScale;
    const axesGroup = new THREE.Group();
    axesGroup.name = "__smg_axes";

    const axes = [
      { dir: [1, 0, 0], color: AXIS_COLORS["+x"] },
      { dir: [0, 1, 0], color: AXIS_COLORS["+y"] },
      { dir: [0, 0, 1], color: AXIS_COLORS["+z"] },
      { dir: [-1, 0, 0], color: AXIS_COLORS["-x"] },
      { dir: [0, -1, 0], color: AXIS_COLORS["-y"] },
      { dir: [0, 0, -1], color: AXIS_COLORS["-z"] },
    ];

    axes.forEach(({ dir, color }) => {
      const len =
        axisLength * (dir[0] < 0 || dir[1] < 0 || dir[2] < 0 ? 0.4 : 1);

      // Line
      const points = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(dir[0] * len, dir[1] * len, dir[2] * len),
      ];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const lineMat = new THREE.LineBasicMaterial({
        color,
        linewidth: 2,
        transparent: true,
        opacity: 0.8,
      });
      axesGroup.add(new THREE.Line(lineGeo, lineMat));

      // Sphere tip (positive axes only)
      if (dir[0] >= 0 && dir[1] >= 0 && dir[2] >= 0) {
        const sphereGeo = new THREE.SphereGeometry(len * 0.04, 12, 12);
        const sphereMat = new THREE.MeshBasicMaterial({ color });
        const sphere = new THREE.Mesh(sphereGeo, sphereMat);
        sphere.position.set(dir[0] * len, dir[1] * len, dir[2] * len);
        axesGroup.add(sphere);
      }
    });

    // Origin dot
    const originGeo = new THREE.SphereGeometry(0.03, 8, 8);
    const originMat = new THREE.MeshBasicMaterial({ color: 0xaaaaaa });
    axesGroup.add(new THREE.Mesh(originGeo, originMat));

    scene.add(axesGroup);
    this._customAxes = axesGroup;
  }

  // ═══════════════════════════════════════════════════════════════
  // 3. AXIS WIDGET — corner mini-scene for view selection
  // ═══════════════════════════════════════════════════════════════

  _buildAxisWidget() {
    const shadowRoot = this._viewer.shadowRoot;

    // Container
    this._axisWidgetEl = document.createElement("div");
    this._axisWidgetEl.className = "smg-axis-widget";

    // Tooltip
    this._tooltipEl = document.createElement("div");
    this._tooltipEl.className = "smg-axis-tooltip";

    shadowRoot.appendChild(this._axisWidgetEl);
    shadowRoot.appendChild(this._tooltipEl);

    // Mini renderer
    this._axisRenderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
    });
    this._axisRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this._axisRenderer.setSize(100, 100);
    this._axisWidgetEl.appendChild(this._axisRenderer.domElement);

    // Mini scene
    this._axisScene = new THREE.Scene();
    this._axisCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    this._axisCamera.position.set(0, 0, 3.5);
    this._axisCamera.lookAt(0, 0, 0);

    // Ambient light for the mini scene
    this._axisScene.add(new THREE.AmbientLight(0xffffff, 1.0));
    this._axisScene.add(new THREE.DirectionalLight(0xffffff, 0.5));

    // Build 6 axis arms with spheres + hitboxes
    this._buildAxisArms();

    // Event listeners
    this._axisWidgetEl.addEventListener("pointermove", (e) =>
      this._onAxisPointerMove(e),
    );
    this._axisWidgetEl.addEventListener("pointerdown", (e) =>
      this._onAxisPointerDown(e),
    );
    this._axisWidgetEl.addEventListener("pointerleave", () =>
      this._onAxisPointerLeave(),
    );

    // Drag-to-rotate: clicking empty area and dragging orbits the main camera
    this._axisDragging = false;
    this._axisDragStart = { x: 0, y: 0 };
    this._axisDragBound = {
      move: (e) => this._onAxisDragMove(e),
      up: (e) => this._onAxisDragEnd(e),
    };
  }

  _buildAxisArms() {
    const armLength = 1.0;
    const sphereRadius = 0.18;
    const hitboxRadius = 0.35; // larger invisible sphere for easy clicking

    const axisEntries = Object.entries(AXIS_VIEWS);

    axisEntries.forEach(([axis, { pos }]) => {
      const color = AXIS_COLORS[axis];
      const endPos = new THREE.Vector3(pos[0], pos[1], pos[2]).multiplyScalar(
        armLength,
      );

      // Arm line
      const linePoints = [new THREE.Vector3(0, 0, 0), endPos.clone()];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(linePoints);
      const lineMat = new THREE.LineBasicMaterial({ color, linewidth: 2 });
      this._axisScene.add(new THREE.Line(lineGeo, lineMat));

      // Visible sphere at tip
      const sphereGeo = new THREE.SphereGeometry(sphereRadius, 16, 16);
      const sphereMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.3,
        metalness: 0.2,
        emissive: color,
        emissiveIntensity: 0.15,
      });
      const sphere = new THREE.Mesh(sphereGeo, sphereMat);
      sphere.position.copy(endPos);
      sphere.userData.axis = axis;
      this._axisScene.add(sphere);

      // Hidden hitbox sphere (larger, invisible)
      const hitGeo = new THREE.SphereGeometry(hitboxRadius, 8, 8);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitbox = new THREE.Mesh(hitGeo, hitMat);
      hitbox.position.copy(endPos);
      hitbox.userData.axis = axis;
      this._axisScene.add(hitbox);

      this._axisSpheres.push({
        mesh: sphere,
        hitbox,
        axis,
        view: AXIS_VIEWS[axis],
        originalColor: color,
        material: sphereMat,
      });
    });

    // Origin sphere (small, gray)
    const originGeo = new THREE.SphereGeometry(0.1, 12, 12);
    const originMat = new THREE.MeshStandardMaterial({
      color: 0x888888,
      roughness: 0.5,
    });
    this._axisScene.add(new THREE.Mesh(originGeo, originMat));
  }

  _onAxisPointerMove(e) {
    const rect = this._axisWidgetEl.getBoundingClientRect();
    this._axisPointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._axisPointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this._axisRaycaster.setFromCamera(this._axisPointer, this._axisCamera);
    const hitboxes = this._axisSpheres.map((s) => s.hitbox);
    const intersects = this._axisRaycaster.intersectObjects(hitboxes, false);

    // Reset all highlights
    this._axisSpheres.forEach((s) => {
      s.material.emissiveIntensity = 0.15;
    });

    if (intersects.length > 0) {
      const axis = intersects[0].object.userData.axis;
      const entry = this._axisSpheres.find((s) => s.axis === axis);
      if (entry) {
        entry.material.emissiveIntensity = 0.6;
        this._hoveredAxis = axis;
        this._tooltipEl.textContent = `${AXIS_LABELS[axis]} — ${AXIS_VIEWS[axis].name}`;
        this._tooltipEl.classList.add("visible");
      }
    } else {
      this._hoveredAxis = null;
      this._tooltipEl.classList.remove("visible");
    }
  }

  _onAxisPointerDown(e) {
    // If hovering an axis sphere → snap camera to that view
    if (this._hoveredAxis) {
      e.stopPropagation();

      const view = AXIS_VIEWS[this._hoveredAxis];
      if (!view) return;

      const camera = this._viewer.camera;
      const controls = this._viewer.controls;
      if (!camera) return;

      const selected = this._viewer.selectedObject;
      let lookAtTarget = new THREE.Vector3(0, 0, 0);
      let dist;

      if (selected && selected.isMesh) {
        const box = new THREE.Box3().setFromObject(selected);
        box.getCenter(lookAtTarget);
        const objSize = box.getSize(new THREE.Vector3());
        dist = Math.max(objSize.x, objSize.y, objSize.z) * 2.5;
        dist = Math.max(dist, 1);
      } else {
        const halfGrid = this._options.gridSize / 2;
        const fov = camera.fov * (Math.PI / 180);
        dist = halfGrid / Math.tan(fov / 2);
        dist *= 1.15;
      }

      const targetPos = new THREE.Vector3(
        view.pos[0] * dist,
        view.pos[1] * dist,
        view.pos[2] * dist,
      ).add(lookAtTarget);

      this._animateCamera(camera, targetPos, lookAtTarget, controls);
      return;
    }

    // No axis hovered → start drag-to-rotate
    e.stopPropagation();
    this._axisDragging = true;
    this._axisDragStart.x = e.clientX;
    this._axisDragStart.y = e.clientY;
    this._axisWidgetEl.setPointerCapture(e.pointerId);
    this._axisWidgetEl.style.cursor = "grabbing";
    window.addEventListener("pointermove", this._axisDragBound.move);
    window.addEventListener("pointerup", this._axisDragBound.up);
  }

  _onAxisDragMove(e) {
    if (!this._axisDragging) return;
    const controls = this._viewer.controls;
    if (!controls) return;

    const dx = e.clientX - this._axisDragStart.x;
    const dy = e.clientY - this._axisDragStart.y;
    this._axisDragStart.x = e.clientX;
    this._axisDragStart.y = e.clientY;

    // Compute spherical rotation delta
    const camera = this._viewer.camera;
    const target = controls.target;
    const offset = camera.position.clone().sub(target);
    let theta = Math.atan2(offset.x, offset.z);
    let phi = Math.atan2(
      Math.sqrt(offset.x * offset.x + offset.z * offset.z),
      offset.y,
    );
    const radius = offset.length();

    theta -= dx * 0.008;
    phi -= dy * 0.008;
    phi = Math.max(0.05, Math.min(Math.PI - 0.05, phi));

    offset.x = radius * Math.sin(phi) * Math.sin(theta);
    offset.y = radius * Math.cos(phi);
    offset.z = radius * Math.sin(phi) * Math.cos(theta);

    camera.position.copy(target).add(offset);
    camera.lookAt(target);
    controls.update();
  }

  _onAxisDragEnd(e) {
    this._axisDragging = false;
    this._axisWidgetEl.style.cursor = "pointer";
    window.removeEventListener("pointermove", this._axisDragBound.move);
    window.removeEventListener("pointerup", this._axisDragBound.up);
  }

  _onAxisPointerLeave() {
    this._hoveredAxis = null;
    this._tooltipEl.classList.remove("visible");
    this._axisSpheres.forEach((s) => {
      s.material.emissiveIntensity = 0.15;
    });
  }

  _animateCamera(camera, targetPos, lookAt, controls) {
    const startPos = camera.position.clone();
    const startTime = performance.now();
    const duration = 400; // ms

    const animate = () => {
      const elapsed = performance.now() - startTime;
      const t = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const ease = 1 - Math.pow(1 - t, 3);

      camera.position.lerpVectors(startPos, targetPos, ease);
      camera.lookAt(lookAt);

      if (controls) {
        controls.target.copy(lookAt);
        controls.update();
      }

      if (t < 1) {
        requestAnimationFrame(animate);
      }
    };
    animate();
  }

  // ═══════════════════════════════════════════════════════════════
  // 4. PROPERTIES PANEL — right-click side panel
  // ═══════════════════════════════════════════════════════════════

  _buildRightPanel() {
    const shadowRoot = this._viewer.shadowRoot;

    // Right-side unified stack: tabs + gizmo tools
    this._propsStackEl = document.createElement("div");
    this._propsStackEl.className = "smg-props-stack";

    // ── Properties panel (tab 1) ──
    this._propsPanelEl = document.createElement("div");
    this._propsPanelEl.className = "smg-props-panel";
    this._propsPanelEl.innerHTML = `
            <div class="smg-props-header">
                <span class="smg-props-title">Object</span>
                <button class="smg-props-close">✕</button>
            </div>
            <div class="smg-props-body"></div>
        `;
    this._propsPanelEl
      .querySelector(".smg-props-close")
      .addEventListener("click", () => {
        this._switchTab(null);
      });

    // ── Tree panel (tab 2) ──
    this._treePanelEl = document.createElement("div");
    this._treePanelEl.className = "smg-tree-panel";
    this._treePanelEl.innerHTML = `
            <div class="smg-props-header">
                <span class="smg-props-title">Scene Tree</span>
                <button class="smg-props-close smg-tree-refresh" title="Refresh" style="color:#6d9eeb;">↻</button>
            </div>
            <div class="smg-tree-body"></div>
        `;
    this._treeBodyEl = this._treePanelEl.querySelector(".smg-tree-body");
    this._treePanelEl
      .querySelector(".smg-tree-refresh")
      .addEventListener("click", (e) => {
        e.stopPropagation();
        this._buildTreeTab();
      });

    // ── Tab toggle buttons row ──
    const tabRow = document.createElement("div");
    tabRow.className = "smg-panel-btn-row";

    // Properties toggle
    this._propsToggleEl = document.createElement("button");
    this._propsToggleEl.className = "smg-panel-toggle";
    this._propsToggleEl.title = "Properties";
    this._propsToggleEl.innerHTML = `<svg viewBox="0 0 14 14" fill="none">
      <circle cx="7" cy="7" r="5.5" stroke="currentColor" stroke-width="1.2" fill="none"/>
      <circle cx="7" cy="4.5" r="0.8" fill="currentColor"/>
      <line x1="7" y1="6.5" x2="7" y2="10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`;
    this._propsToggleEl.addEventListener("click", () => {
      if (this._activeTab === "props") {
        this._switchTab(null);
      } else {
        // Use current viewer selection if no propsTarget set
        const objs = this._viewer.selectedObjects || [];
        if (objs.length > 1) {
          this.showMultiProperties();
        } else if (objs.length === 1) {
          this.showProperties(objs[0]);
        } else if (this._propsTarget) {
          this.showProperties(this._propsTarget);
        }
      }
    });

    // Tree toggle
    this._treeToggleEl = document.createElement("button");
    this._treeToggleEl.className = "smg-panel-toggle";
    this._treeToggleEl.title = "Scene Tree";
    this._treeToggleEl.innerHTML = `<svg viewBox="0 0 14 14" fill="none">
      <line x1="4" y1="3" x2="4" y2="11" stroke="currentColor" stroke-width="1" opacity="0.5"/>
      <line x1="4" y1="4" x2="11" y2="4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      <line x1="4" y1="7.5" x2="10" y2="7.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      <line x1="6" y1="11" x2="9" y2="11" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="3" cy="4" r="1.2" fill="currentColor" opacity="0.6"/>
      <circle cx="3" cy="7.5" r="1.2" fill="currentColor" opacity="0.6"/>
      <circle cx="5" cy="11" r="1.2" fill="currentColor" opacity="0.6"/>
    </svg>`;
    this._treeToggleEl.addEventListener("click", () => {
      if (this._activeTab === "tree") {
        this._switchTab(null);
      } else {
        this._buildTreeTab();
        this._switchTab("tree");
      }
    });

    tabRow.appendChild(this._propsToggleEl);
    tabRow.appendChild(this._treeToggleEl);

    // Material panel
    this._matPanelEl = document.createElement("div");
    this._matPanelEl.className = "smg-mat-panel";
    this._matPanelEl.innerHTML = `
      <div class="smg-props-header">
        <span class="smg-props-title">Material</span>
      </div>
      <div class="smg-mat-body"></div>
    `;
    this._matBodyEl = this._matPanelEl.querySelector(".smg-mat-body");

    // Material toggle button (palette icon)
    this._matToggleEl = document.createElement("button");
    this._matToggleEl.className = "smg-panel-toggle";
    this._matToggleEl.title = "Material";
    this._matToggleEl.innerHTML = `<svg viewBox="0 0 14 14" fill="none">
      <path d="M7 1.5C3.96 1.5 1.5 3.13 1.5 5.2c0 1.2 1.02 2.27 2.6 2.97.2.09.3.32.2.52-.35.7-.3 1.5.15 2.1.14.18.37.21.55.1.5-.32 1.06-.56 1.65-.7.14-.03.28.02.38.12.56.57 1.22.89 1.97.89 2.76 0 5-2.09 5-4.7S10.76 1.5 7 1.5z" stroke="currentColor" stroke-width="1.1"/>
      <circle cx="4.5" cy="5" r="1" fill="#e74c3c"/>
      <circle cx="7" cy="4" r="1" fill="#2ecc71"/>
      <circle cx="9.5" cy="5" r="1" fill="#3498db"/>
      <circle cx="4" cy="7.5" r="0.8" fill="#f1c40f"/>
    </svg>`;
    this._matToggleEl.addEventListener("click", () => {
      if (this._activeTab === "material") {
        this._switchTab(null);
      } else {
        this._updateMatPanel();
        this._switchTab("material");
      }
    });

    // Hidden file input for texture loading
    this._texFileInput = document.createElement("input");
    this._texFileInput.type = "file";
    this._texFileInput.accept = "image/*";
    this._texFileInput.style.display = "none";
    shadowRoot.appendChild(this._texFileInput);

    tabRow.appendChild(this._matToggleEl);

    // History panel
    this._historyPanelEl = document.createElement("div");
    this._historyPanelEl.className = "smg-history-panel";
    this._historyPanelEl.innerHTML = `
      <div class="smg-props-header">
        <span class="smg-props-title">History</span>
      </div>
      <div class="smg-history-body"></div>
    `;
    this._historyBodyEl =
      this._historyPanelEl.querySelector(".smg-history-body");

    // History toggle button (clock icon)
    this._historyToggleEl = document.createElement("button");
    this._historyToggleEl.className = "smg-panel-toggle";
    this._historyToggleEl.title = "Undo History";
    this._historyToggleEl.innerHTML = `<svg viewBox="0 0 14 14" fill="none">
      <circle cx="7" cy="7" r="5.5" stroke="currentColor" stroke-width="1.1"/>
      <path d="M7 4v3.5l2.5 1.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M2.5 7H1M3.5 3.5L2.5 2.5" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" opacity="0.5"/>
    </svg>`;
    this._historyToggleEl.addEventListener("click", () => {
      if (this._activeTab === "history") {
        this._switchTab(null);
      } else {
        this._updateHistoryPanel();
        this._switchTab("history");
      }
    });

    tabRow.appendChild(this._historyToggleEl);

    // Light panel (tab 5)
    this._lightPanelEl = document.createElement("div");
    this._lightPanelEl.className = "smg-light-panel";
    this._lightPanelEl.innerHTML = `
      <div class="smg-props-header">
        <span class="smg-props-title">Lights</span>
      </div>
      <div class="smg-light-body"></div>
    `;
    this._lightBodyEl = this._lightPanelEl.querySelector(".smg-light-body");

    // Light toggle button (bulb icon)
    this._lightToggleEl = document.createElement("button");
    this._lightToggleEl.className = "smg-panel-toggle";
    this._lightToggleEl.title = "Lights";
    this._lightToggleEl.innerHTML = `<svg viewBox="0 0 14 14" fill="none">
      <path d="M7 1.5C4.8 1.5 3 3.3 3 5.5c0 1.3.6 2.4 1.5 3.2.3.3.5.7.5 1.1V11h4V9.8c0-.4.2-.8.5-1.1.9-.8 1.5-1.9 1.5-3.2C11 3.3 9.2 1.5 7 1.5z" stroke="#f1c40f" stroke-width="1.1" fill="none"/>
      <line x1="5.5" y1="11.5" x2="8.5" y2="11.5" stroke="#f1c40f" stroke-width="0.8" stroke-linecap="round"/>
      <line x1="5.5" y1="12.5" x2="8.5" y2="12.5" stroke="#f1c40f" stroke-width="0.8" stroke-linecap="round"/>
      <path d="M5.5 5.5C5.5 4.7 6.2 4 7 4" stroke="#f1c40f" stroke-width="0.6" stroke-linecap="round" opacity="0.6"/>
    </svg>`;
    this._lightToggleEl.addEventListener("click", () => {
      if (this._activeTab === "lights") {
        this._switchTab(null);
      } else {
        this._updateLightPanel();
        this._switchTab("lights");
      }
    });

    tabRow.appendChild(this._lightToggleEl);

    // ── Animation panel (tab 6) ──
    this._animPanelEl = document.createElement("div");
    this._animPanelEl.className = "smg-anim-panel";
    this._animPanelEl.innerHTML = `
      <div class="smg-anim-header">
        <span>🎬 Animation</span>
        <span class="smg-anim-time">0.00 / 0.00</span>
      </div>
      <div class="smg-anim-body">
        <div class="smg-anim-row">
          <label>Clip</label>
          <select class="smg-anim-clip-sel"></select>
        </div>
        <div class="smg-anim-row">
          <input type="range" class="smg-anim-scrub" min="0" max="1" step="0.001" value="0" />
        </div>
        <div class="smg-anim-controls">
          <button class="smg-anim-btn" data-act="reset" title="Reset">
            <svg viewBox="0 0 12 12" fill="currentColor"><path d="M2 2h2v8H2zM5 6l5 4V2z" transform="scale(-1,1) translate(-12,0)"/></svg>
          </button>
          <button class="smg-anim-btn" data-act="play" title="Play">
            <svg viewBox="0 0 12 12" fill="currentColor"><path d="M3 1.5v9l7-4.5z"/></svg>
          </button>
          <button class="smg-anim-btn" data-act="pause" title="Pause" style="display:none">
            <svg viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="1.5" width="2.5" height="9" rx="0.5"/><rect x="7.5" y="1.5" width="2.5" height="9" rx="0.5"/></svg>
          </button>
          <button class="smg-anim-btn" data-act="stop" title="Stop">
            <svg viewBox="0 0 12 12" fill="currentColor"><rect x="2.5" y="2.5" width="7" height="7" rx="1"/></svg>
          </button>
        </div>
        <div class="smg-anim-row">
          <label>Speed</label>
          <select class="smg-anim-speed">
            <option value="0.25">0.25×</option>
            <option value="0.5">0.5×</option>
            <option value="1" selected>1×</option>
            <option value="2">2×</option>
          </select>
        </div>
        <div class="smg-anim-row">
          <label>Loop</label>
          <select class="smg-anim-loop">
            <option value="repeat">Repeat</option>
            <option value="once">Once</option>
            <option value="pingpong">Ping-pong</option>
          </select>
        </div>
      </div>
    `;
    this._animTimeEl = this._animPanelEl.querySelector(".smg-anim-time");
    this._animClipSel = this._animPanelEl.querySelector(".smg-anim-clip-sel");
    this._animScrub = this._animPanelEl.querySelector(".smg-anim-scrub");
    this._animBtnPlay = this._animPanelEl.querySelector('[data-act="play"]');
    this._animBtnPause = this._animPanelEl.querySelector('[data-act="pause"]');
    this._animBtnStop = this._animPanelEl.querySelector('[data-act="stop"]');
    this._animBtnReset = this._animPanelEl.querySelector('[data-act="reset"]');
    this._animSpeedSel = this._animPanelEl.querySelector(".smg-anim-speed");
    this._animLoopSel = this._animPanelEl.querySelector(".smg-anim-loop");
    this._animAction = null;
    this._animPlaying = false;
    this._animScrubbing = false;

    // Wire animation controls
    this._animBtnPlay.addEventListener("click", () => this._playAnim());
    this._animBtnPause.addEventListener("click", () => this._pauseAnim());
    this._animBtnStop.addEventListener("click", () => this._stopAnim());
    this._animBtnReset.addEventListener("click", () => this._resetAnim());
    this._animSpeedSel.addEventListener("change", () => {
      if (this._animAction)
        this._animAction.timeScale = parseFloat(this._animSpeedSel.value) || 1;
    });
    this._animLoopSel.addEventListener("change", () => {
      if (!this._animAction) return;
      const map = {
        repeat: THREE.LoopRepeat,
        once: THREE.LoopOnce,
        pingpong: THREE.LoopPingPong,
      };
      this._animAction.loop = map[this._animLoopSel.value] || THREE.LoopRepeat;
      this._animAction.clampWhenFinished = this._animLoopSel.value === "once";
    });
    this._animClipSel.addEventListener("change", () => {
      const wasPlaying = this._animPlaying;
      this._stopAnim();
      if (wasPlaying) this._playAnim();
      else {
        const clip = this._getAnimClip();
        this._animScrub.max = clip?.duration || 1;
        this._animUpdateTime(0, clip?.duration || 0);
      }
    });
    this._animScrub.addEventListener("input", () => {
      this._animScrubbing = true;
      const mixer = this._viewer.mixer;
      const clip = this._getAnimClip();
      if (!mixer || !clip) return;
      const t = parseFloat(this._animScrub.value);
      if (!this._animAction) {
        const action = mixer.clipAction(clip);
        action.play();
        action.paused = true;
        this._animAction = action;
      }
      this._animAction.time = t;
      mixer.update(0);
      this._animUpdateTime(t, clip.duration);
    });
    this._animScrub.addEventListener("pointerup", () => {
      this._animScrubbing = false;
    });
    this._animScrub.addEventListener("pointercancel", () => {
      this._animScrubbing = false;
    });

    // Animation toggle button (film icon)
    this._animToggleEl = document.createElement("button");
    this._animToggleEl.className = "smg-panel-toggle";
    this._animToggleEl.title = "Animation";
    this._animToggleEl.innerHTML = `<svg viewBox="0 0 14 14" fill="none">
      <rect x="1.5" y="2" width="11" height="10" rx="1.5" stroke="currentColor" stroke-width="1.1"/>
      <path d="M5.5 5v4l3.5-2z" fill="currentColor"/>
    </svg>`;
    this._animToggleEl.addEventListener("click", () => {
      if (this._activeTab === "animation") {
        this._switchTab(null);
      } else {
        this._switchTab("animation");
      }
    });

    tabRow.appendChild(this._animToggleEl);

    // ── Skeleton panel (tab 7) ──
    this._skelPanelEl = document.createElement("div");
    this._skelPanelEl.className = "smg-skel-panel";
    this._skelPanelEl.innerHTML = `
      <div class="smg-skel-header">
        <span>🦴 Skeleton</span>
        <span class="smg-skel-count"></span>
      </div>
      <div class="smg-skel-body">
        <div class="smg-skel-toggle-row">
          <label>Show helper</label>
          <input type="checkbox" class="smg-skel-helper-cb" />
        </div>
        <div class="smg-skel-toggle-row smg-skel-pose-row" style="display:none">
          <label>Pose</label>
          <select class="smg-skel-pose-select" style="flex:1;background:#1a2232;color:#c9d1d9;border:1px solid #2d3a5a;border-radius:3px;font-size:10px;padding:1px 2px;max-width:140px">
            <option value="">(bind pose)</option>
          </select>
          <button class="smg-skel-pose-anim-btn" title="Generate animation clips from all poses" style="background:#2d3a5a;color:#6d9eeb;border:1px solid #3b4f7a;border-radius:3px;font-size:8px;padding:1px 4px;cursor:pointer;white-space:nowrap">▶ Anim</button>
        </div>
        <div class="smg-skel-bone-list"></div>
      </div>
    `;
    this._skelBodyEl = this._skelPanelEl.querySelector(".smg-skel-body");
    this._skelCountEl = this._skelPanelEl.querySelector(".smg-skel-count");
    this._skelHelperCb = this._skelPanelEl.querySelector(".smg-skel-helper-cb");
    this._skelBoneListEl = this._skelPanelEl.querySelector(
      ".smg-skel-bone-list",
    );
    this._skelPoseRow = this._skelPanelEl.querySelector(".smg-skel-pose-row");
    this._skelPoseSelect = this._skelPanelEl.querySelector(
      ".smg-skel-pose-select",
    );
    this._skelPoseAnimBtn = this._skelPanelEl.querySelector(
      ".smg-skel-pose-anim-btn",
    );
    this._skelHelper = null;
    this._skelBones = [];
    this._skelSelectedBone = null;
    this._skelPoseLibrary = null; // { poseName: { boneName: [qx,qy,qz,qw] } }
    this._skelCurrentPose = null;

    this._skelHelperCb.addEventListener("change", () => {
      this._toggleSkeletonHelper(this._skelHelperCb.checked);
    });

    this._skelPoseSelect.addEventListener("change", () => {
      const poseName = this._skelPoseSelect.value;
      this._applySkeletonPose(poseName || null);
    });

    this._skelPoseAnimBtn.addEventListener("click", () => {
      const count = this.generatePoseAnimations();
      if (count > 0) {
        this._switchTab("animation");
      }
    });

    // Skeleton toggle button (bone icon)
    this._skelToggleEl = document.createElement("button");
    this._skelToggleEl.className = "smg-panel-toggle";
    this._skelToggleEl.title = "Skeleton";
    this._skelToggleEl.innerHTML = `<svg viewBox="0 0 14 14" fill="none">
      <circle cx="7" cy="2.5" r="1.8" stroke="currentColor" stroke-width="1"/>
      <line x1="7" y1="4.3" x2="7" y2="9" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      <line x1="4" y1="6" x2="10" y2="6" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
      <line x1="7" y1="9" x2="5" y2="12.5" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
      <line x1="7" y1="9" x2="9" y2="12.5" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
    </svg>`;
    this._skelToggleEl.addEventListener("click", () => {
      if (this._activeTab === "skeleton") {
        this._switchTab(null);
      } else {
        this._buildBoneList();
        this._switchTab("skeleton");
      }
    });

    tabRow.appendChild(this._skelToggleEl);

    // Listen for model loads to auto-populate clips + detect skeleton
    this._viewer.addEventListener("model-loaded", (e) => {
      const anims = e.detail?.animations || this._viewer.animations || [];
      this._stopAnim();
      this._animAction = null;
      this._populateAnimClips();

      // Detect skeleton (reset helper + checkbox)
      const wasHelperOn = this._skelHelperCb?.checked;
      this._detectSkeleton(e.detail?.scene || this._viewer.model);
      if (this._skelHelperCb) this._skelHelperCb.checked = false;
      // Re-enable helper if was on and new model has bones
      if (wasHelperOn && this._skelBones.length > 0) {
        this._skelHelperCb.checked = true;
        this._toggleSkeletonHelper(true);
      }

      if (anims.length > 0) {
        this._switchTab("animation");
      } else if (this._skelBones.length > 0) {
        this._switchTab("skeleton");
      }
    });

    // Start animation tick loop
    this._tickAnimTransport();

    // ── Assemble right stack ──
    this._propsStackEl.appendChild(this._propsPanelEl);
    this._propsStackEl.appendChild(this._treePanelEl);
    this._propsStackEl.appendChild(this._matPanelEl);
    this._propsStackEl.appendChild(this._historyPanelEl);
    this._propsStackEl.appendChild(this._lightPanelEl);
    this._propsStackEl.appendChild(this._animPanelEl);
    this._propsStackEl.appendChild(this._skelPanelEl);
    this._propsStackEl.appendChild(tabRow);
    shadowRoot.appendChild(this._propsStackEl);

    // ── Smart Color Picker iframe ──
    this._colorPickerFrame = document.createElement("iframe");
    this._colorPickerFrame.className = "smg-color-picker-frame";
    const isLocalHost = ["localhost", "127.0.0.1", ""].includes(
      window.location.hostname,
    );
    this._colorPickerFrame.src = isLocalHost
      ? window.location.origin + "/color/smart-color-picker.html"
      : "https://color-picker.smdeltart.com/smart-color-picker.html";
    this._colorPickerTarget = null; // { mesh, prop, swatch }
    this._colorPickerOldValue = null;
    this._cpDragOriginX = 0;
    this._cpDragOriginY = 0;
    shadowRoot.appendChild(this._colorPickerFrame);

    // Listen for color picker messages
    window.addEventListener("message", (e) => {
      const msg = e.data;
      if (!msg || msg.type !== "smart-widget") return;
      if (msg.action === "scp:resize") {
        const h = msg.data?.height;
        if (h && this._colorPickerFrame) {
          this._colorPickerFrame.style.height = Math.min(h, 600) + "px";
        }
        return;
      }
      if (msg.action === "scp:color" && this._colorPickerTarget) {
        // Live preview
        const data = msg.data || {};
        const hex = data.hex;
        const { prop, swatch } = this._colorPickerTarget;

        if (data.gradientActive && data.gradientData && prop === "color") {
          // Gradient mode — render to canvas texture
          const tex = this._gradientToTexture(data.gradientData);
          this._applyToSelectedMeshes((m) => {
            m.map = tex;
            m.color.set(0xffffff); // white so texture shows true colors
            m.needsUpdate = true;
          });
          if (swatch) swatch.style.background = data.gradient || hex;
          const hexLabel = swatch?.nextElementSibling;
          if (hexLabel) hexLabel.textContent = "gradient";
        } else {
          // Solid color mode — remove gradient texture if present
          if (hex) {
            const c = new THREE.Color(hex);
            this._applyToSelectedMeshes((m) => {
              if (m[prop]) m[prop].copy(c);
              if (prop === "color" && m.map && m.map.__scpGradient) {
                m.map.dispose();
                m.map = null;
                m.needsUpdate = true;
              }
            });
            if (swatch) swatch.style.background = hex;
            const hexLabel = swatch?.nextElementSibling;
            if (hexLabel) hexLabel.textContent = hex;
          }
        }
      }
      if (msg.action === "scp:validate" && this._colorPickerTarget) {
        // Confirmed — push undo
        const hex = msg.data?.hex;
        if (hex && this._tools) {
          const c = new THREE.Color(hex);
          const { mesh, prop } = this._colorPickerTarget;
          this._tools.pushMaterialUndo(
            mesh,
            prop,
            this._colorPickerOldValue,
            c,
          );
        }
        this._closeColorPicker();
      }
      if (msg.action === "scp:close") {
        // Keep the last previewed color and push undo
        if (this._colorPickerTarget && this._tools) {
          const hex = msg.data?.hex;
          if (hex) {
            const c = new THREE.Color(hex);
            const { mesh, prop } = this._colorPickerTarget;
            if (this._colorPickerOldValue) {
              this._tools.pushMaterialUndo(
                mesh,
                prop,
                this._colorPickerOldValue,
                c,
              );
            }
          }
        }
        this._closeColorPicker();
      }
    });

    // Click outside to close color picker
    document.addEventListener("mousedown", (e) => {
      if (
        this._colorPickerFrame.classList.contains("open") &&
        !this._colorPickerFrame.contains(e.target)
      ) {
        // Close without undo — use last previewed color
        if (this._colorPickerTarget && this._tools) {
          const { mesh, prop } = this._colorPickerTarget;
          const mat = Array.isArray(mesh.material)
            ? mesh.material[0]
            : mesh.material;
          const curValue = mat[prop]?.clone?.() || mat[prop];
          if (this._colorPickerOldValue) {
            this._tools.pushMaterialUndo(
              mesh,
              prop,
              this._colorPickerOldValue,
              curValue,
            );
          }
        }
        this._closeColorPicker();
      }
    });

    // Tab state
    this._activeTab = null;

    // Right-click handler on viewer canvas
    const canvas = this._viewer.renderer?.domElement;
    if (canvas) {
      canvas.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        this._onRightClick(e);
      });
    }

    // Sync tree highlights & props whenever viewer selection changes
    this._viewer.addEventListener("object-selected", (e) => {
      this._syncTreeSelection();
      // Auto-update properties panel if it's open
      if (this._propsPanelOpen) {
        const objs = e.detail?.objects || [];
        if (objs.length === 0) {
          this.hideProperties();
        } else if (objs.length === 1) {
          this.showProperties(objs[0]);
        } else {
          this.showMultiProperties();
        }
      }
      // Auto-update material panel if it's open
      if (this._activeTab === "material") {
        this._updateMatPanel();
      }
    });

    // Auto-rebuild tree when scene structure changes (add/remove/transform)
    this._viewer.addEventListener("scene-changed", () => {
      if (this._activeTab === "tree") this._buildTreeTab();
      this._syncTreeSelection();
    });

    // Bone click-select from viewport pivot spheres
    this._viewer.addEventListener("bone-selected", (e) => {
      const bone = e.detail?.bone;
      if (bone) this._selectBone(bone);
    });

    // Auto-update history panel when undo/redo state changes
    this._viewer.addEventListener("undo-redo-changed", (e) => {
      this._lastHistoryDetail = e.detail || {};
      if (this._activeTab === "history") {
        this._updateHistoryPanel();
      }
    });
  }

  _onRightClick(e) {
    // Raycast to find clicked object
    const rect = this._viewer.renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, this._viewer.camera);

    const meshes = [];
    const model = this._viewer.model;
    if (model) {
      model.traverse((obj) => {
        if (obj.isMesh) meshes.push(obj);
      });
    }
    // Also check scene-level primitives
    this._viewer.scene.children.forEach((obj) => {
      if (
        obj.isMesh &&
        !obj.name?.startsWith("__smv_") &&
        !obj.name?.startsWith("__smg_")
      ) {
        meshes.push(obj);
      }
    });

    const intersects = raycaster.intersectObjects(meshes, false);
    if (intersects.length > 0) {
      const hit = intersects[0].object;
      if (e.shiftKey) {
        this._viewer.toggleSelectionByUuid(hit.uuid);
      } else {
        // If hit object is already in multi-selection, show multi props
        const sel = this._viewer.selectedObjects || [];
        if (sel.length > 1 && sel.some((o) => o.uuid === hit.uuid)) {
          this.showMultiProperties();
        } else {
          this.showProperties(hit);
          this._viewer.selectByUuid(hit.uuid);
        }
      }
      // Sync tree highlights
      this._syncTreeSelection();
    } else if (!e.shiftKey) {
      this.hideProperties();
    }
  }

  _updatePropsPanel() {
    const obj = this._propsTarget;
    if (!obj || !this._propsPanelEl) return;

    const objs = this._viewer.selectedObjects || [];
    const isMulti = this._propsMulti && objs.length > 1;

    const title = this._propsPanelEl.querySelector(".smg-props-title");
    if (isMulti) {
      title.innerHTML = `Selection <span class="smg-props-count">${objs.length}</span>`;
    } else {
      title.textContent = obj.name || obj.type || "Object";
    }

    const body = this._propsPanelEl.querySelector(".smg-props-body");
    body.innerHTML = "";

    if (isMulti) {
      // Compute aggregate: bounding box center for position, average rotation, average scale
      const center = this._viewer.getSelectionCenter();
      const avgRot = new THREE.Euler();
      const avgScale = new THREE.Vector3();
      objs.forEach((o) => {
        avgRot.x += o.rotation.x;
        avgRot.y += o.rotation.y;
        avgRot.z += o.rotation.z;
        avgScale.x += o.scale.x;
        avgScale.y += o.scale.y;
        avgScale.z += o.scale.z;
      });
      const n = objs.length;
      avgRot.x /= n;
      avgRot.y /= n;
      avgRot.z /= n;
      avgScale.x /= n;
      avgScale.y /= n;
      avgScale.z /= n;

      // Wrap aggregates as a virtual object for _createTransformSection
      const virtual = {
        position: center,
        rotation: avgRot,
        scale: avgScale,
      };
      body.appendChild(
        this._createTransformSection(
          "Position (center)",
          "position",
          virtual,
          objs,
        ),
      );
      body.appendChild(
        this._createTransformSection(
          "Rotation (avg)",
          "rotation",
          virtual,
          objs,
        ),
      );
      body.appendChild(
        this._createTransformSection("Scale (avg)", "scale", virtual, objs),
      );

      // Summary
      const section = document.createElement("div");
      section.className = "smg-props-section";
      const meshCount = objs.filter((o) => o.isMesh).length;
      section.innerHTML = `
                <div class="smg-props-label">Selection</div>
                <div style="font-size:10px;color:#8899aa;">
                    ${objs.length} objects (${meshCount} meshes)
                </div>
            `;
      body.appendChild(section);
    } else {
      // Position
      body.appendChild(
        this._createTransformSection("Position", "position", obj),
      );
      // Rotation (in degrees)
      body.appendChild(
        this._createTransformSection("Rotation", "rotation", obj),
      );
      // Scale
      body.appendChild(this._createTransformSection("Scale", "scale", obj));

      // Material info (clickable → opens material panel)
      if (obj.isMesh && obj.material) {
        const mat = obj.material;
        const section = document.createElement("div");
        section.className = "smg-props-section";
        section.style.cursor = "pointer";
        section.innerHTML = `
                <div class="smg-props-label">Material <span style="float:right;font-size:8px;color:#6d9eeb;">Edit →</span></div>
                <div style="font-size:10px;color:#8899aa;">
                    ${mat.type}<br>
                    ${mat.color ? "🎨 #" + mat.color.getHexString() : ""}
                    ${mat.roughness !== undefined ? "<br>R: " + mat.roughness.toFixed(2) : ""}
                    ${mat.metalness !== undefined ? " M: " + mat.metalness.toFixed(2) : ""}
                </div>
            `;
        section.addEventListener("click", () => {
          this._updateMatPanel();
          this._switchTab("material");
        });
        body.appendChild(section);
      }

      // Geometry info (read-only)
      if (obj.isMesh && obj.geometry) {
        const geo = obj.geometry;
        const verts = geo.attributes.position
          ? geo.attributes.position.count
          : 0;
        const section = document.createElement("div");
        section.className = "smg-props-section";
        section.innerHTML = `
                <div class="smg-props-label">Geometry</div>
                <div style="font-size:10px;color:#8899aa;">
                    ${geo.type}<br>
                    Vertices: ${verts.toLocaleString()}
                </div>
            `;
        body.appendChild(section);
      }
    }
  }

  _createTransformSection(label, prop, obj, multiObjs) {
    const section = document.createElement("div");
    section.className = "smg-props-section";

    const isRotation = prop === "rotation";
    const isPosition = prop === "position";
    const toDeg = isRotation ? 180 / Math.PI : 1;
    const fromDeg = isRotation ? Math.PI / 180 : 1;
    // Position: display in current unit; Scale/Rotation: raw
    const toDisp = isPosition ? this.unitFactor : toDeg;
    const fromDisp = isPosition ? 1 / this.unitFactor : fromDeg;
    const suffix = isPosition ? ` ${this.unitLabel}` : isRotation ? "°" : "";
    const locks = this._lockedAxes[prop] || {};

    const html = `
            <div class="smg-props-label">${label}${suffix ? ` <span style="font-size:8px;color:#6d9eeb;">${suffix}</span>` : ""}</div>
            ${["x", "y", "z"]
              .map((axis) => {
                const val = (obj[prop][axis] * toDisp).toFixed(3);
                const isLocked = !!locks[axis];
                return `
                    <div class="smg-props-row">
                        <span class="smg-props-axis ${axis}">${axis.toUpperCase()}</span>
                        <input class="smg-props-input${isLocked ? " locked" : ""}" type="text"
                               inputmode="decimal"
                               data-prop="${prop}" data-axis="${axis}"
                               value="${val}" spellcheck="false"
                               ${isLocked ? "disabled" : ""}>
                        <button class="smg-props-lock${isLocked ? " locked" : ""}"
                                data-prop="${prop}" data-axis="${axis}"
                                title="${isLocked ? "Unlock" : "Lock"} ${axis.toUpperCase()}">
                            ${isLocked ? "🔒" : "🔓"}
                        </button>
                    </div>
                `;
              })
              .join("")}
        `;

    section.innerHTML = html;

    // Lock button handlers
    section.querySelectorAll(".smg-props-lock").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.dataset.prop;
        const a = btn.dataset.axis;
        if (!this._lockedAxes[p]) this._lockedAxes[p] = {};
        this._lockedAxes[p][a] = !this._lockedAxes[p][a];
        const locked = this._lockedAxes[p][a];
        btn.classList.toggle("locked", locked);
        btn.textContent = locked ? "🔒" : "🔓";
        btn.title = (locked ? "Unlock" : "Lock") + " " + a.toUpperCase();
        const input = btn.parentElement.querySelector(".smg-props-input");
        if (input) {
          input.classList.toggle("locked", locked);
          input.disabled = locked;
        }
      });
    });

    // Input handlers
    section.querySelectorAll(".smg-props-input").forEach((input) => {
      const handleChange = () => {
        const val = parseFloat(input.value);
        if (isNaN(val)) return;
        const axis = input.dataset.axis;
        if (this._lockedAxes[prop]?.[axis]) return;

        if (multiObjs && multiObjs.length > 1) {
          // Multi-select: apply delta from center to all objects
          const oldCenter = obj[prop][axis];
          const delta = val * fromDisp - oldCenter;
          multiObjs.forEach((o) => {
            o[prop][axis] += delta;
            if (!isRotation) o.updateMatrix();
          });
          obj[prop][axis] = val * fromDisp; // update virtual center
        } else {
          obj[prop][axis] = val * fromDisp;
          if (!isRotation) obj.updateMatrix();
        }
      };

      input.addEventListener("change", handleChange);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          handleChange();
          input.blur();
        }
        if (e.key === "Escape") {
          // Revert to current value
          input.value = (obj[prop][input.dataset.axis] * toDisp).toFixed(3);
          input.blur();
        }
      });

      // Snap-aware step helper — uses actual gridUnit
      const getStep = () => {
        const mode = this._options.snapMode;
        const u = this._options.gridUnit;
        if (mode === "middle") return u / 2;
        if (mode === "intersection") return u;
        return 0.1; // off → fine
      };

      // Scroll to change value (snap-aware)
      input.addEventListener("wheel", (e) => {
        e.preventDefault();
        if (this._lockedAxes[prop]?.[input.dataset.axis]) return;
        const base = getStep();
        const step = e.shiftKey ? base * 0.1 : e.ctrlKey ? base * 10 : base;
        const delta = e.deltaY > 0 ? -step : step;
        const current = parseFloat(input.value) || 0;
        const raw = current + delta;
        input.value = (base >= 1 ? Math.round(raw / base) * base : raw).toFixed(
          3,
        );
        handleChange();
      });

      // Touch-drag to change value (mobile support)
      let touchStartX = 0,
        touchStartVal = 0;
      input.addEventListener(
        "touchstart",
        (e) => {
          if (document.activeElement === input) return; // editing text
          if (this._lockedAxes[prop]?.[input.dataset.axis]) return;
          e.preventDefault();
          touchStartX = e.touches[0].clientX;
          touchStartVal = parseFloat(input.value) || 0;
          input.style.cursor = "ew-resize";
        },
        { passive: false },
      );
      input.addEventListener(
        "touchmove",
        (e) => {
          if (!touchStartX) return;
          e.preventDefault();
          const dx = e.touches[0].clientX - touchStartX;
          const step = getStep();
          const delta = Math.round(dx / 20) * step;
          const raw = touchStartVal + delta;
          input.value = (
            step >= 1 ? Math.round(raw / step) * step : raw
          ).toFixed(3);
          handleChange();
        },
        { passive: false },
      );
      input.addEventListener("touchend", () => {
        touchStartX = 0;
        input.style.cursor = "";
      });
    });

    return section;
  }

  // ─── Material Panel ────────────────────────────────────────

  _updateMatPanel() {
    if (!this._matBodyEl) return;
    this._matBodyEl.innerHTML = "";

    const objs = this._viewer.selectedObjects || [];
    const mesh = objs.find((o) => o.isMesh);
    if (!mesh || !mesh.material) {
      this._matBodyEl.innerHTML = `<div class="smg-mat-empty">Select a mesh to<br>edit materials</div>`;
      return;
    }

    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const title = this._matPanelEl.querySelector(".smg-props-title");
    title.textContent = mat.name || mat.type || "Material";

    // ── Color Section ──
    const colorSec = document.createElement("div");
    colorSec.className = "smg-mat-section";
    const hasGradient = mat.map && mat.map.__scpGradient;
    const baseColor = mat.color ? "#" + mat.color.getHexString() : "#ffffff";
    const baseDisplay = hasGradient ? "gradient" : baseColor;
    const baseBg = hasGradient
      ? `url(${mat.map.image.toDataURL()})`
      : baseColor;
    const emissiveColor = mat.emissive
      ? "#" + mat.emissive.getHexString()
      : "#000000";
    colorSec.innerHTML = `
      <div class="smg-mat-label">Color</div>
      <div class="smg-mat-row">
        <label>Base</label>
        <div class="smg-color-swatch" data-prop="color" style="background:${baseBg};${hasGradient ? "background-size:cover;" : ""}"></div>
        <span style="font-size:9px;color:#8899aa;font-family:'Fira Code',monospace;">${baseDisplay}</span>
      </div>
      <div class="smg-mat-row">
        <label>Emissive</label>
        <div class="smg-color-swatch" data-prop="emissive" style="background:${emissiveColor}"></div>
        <span style="font-size:9px;color:#8899aa;font-family:'Fira Code',monospace;">${emissiveColor}</span>
      </div>
    `;
    colorSec.querySelectorAll(".smg-color-swatch").forEach((swatch) => {
      swatch.addEventListener("click", () => {
        this._openColorPicker(mesh, swatch.dataset.prop, swatch);
      });
    });
    this._matBodyEl.appendChild(colorSec);

    // ── PBR Section ──
    const pbrSec = document.createElement("div");
    pbrSec.className = "smg-mat-section";
    const rough = mat.roughness !== undefined ? mat.roughness : 0.5;
    const metal = mat.metalness !== undefined ? mat.metalness : 0.0;
    const opacity = mat.opacity !== undefined ? mat.opacity : 1.0;
    const emissiveInt =
      mat.emissiveIntensity !== undefined ? mat.emissiveIntensity : 1.0;
    pbrSec.innerHTML = `
      <div class="smg-mat-label">Properties</div>
      <div class="smg-mat-row">
        <label>Roughness</label>
        <input type="range" min="0" max="1" step="0.01" value="${rough}" data-prop="roughness">
        <span class="smg-mat-val">${rough.toFixed(2)}</span>
      </div>
      <div class="smg-mat-row">
        <label>Metalness</label>
        <input type="range" min="0" max="1" step="0.01" value="${metal}" data-prop="metalness">
        <span class="smg-mat-val">${metal.toFixed(2)}</span>
      </div>
      <div class="smg-mat-row">
        <label>Opacity</label>
        <input type="range" min="0" max="1" step="0.01" value="${opacity}" data-prop="opacity">
        <span class="smg-mat-val">${opacity.toFixed(2)}</span>
      </div>
      <div class="smg-mat-row">
        <label>Emissive ×</label>
        <input type="range" min="0" max="5" step="0.1" value="${emissiveInt}" data-prop="emissiveIntensity">
        <span class="smg-mat-val">${emissiveInt.toFixed(1)}</span>
      </div>
      <div class="smg-mat-row" style="margin-top:2px;">
        <label>Wireframe</label>
        <input type="checkbox" data-prop="wireframe" ${mat.wireframe ? "checked" : ""} style="accent-color:#6d9eeb;">
      </div>
      <div class="smg-mat-row">
        <label>Double Side</label>
        <input type="checkbox" data-prop="doubleSide" ${mat.side === THREE.DoubleSide ? "checked" : ""} style="accent-color:#6d9eeb;">
      </div>
    `;
    pbrSec.querySelectorAll('input[type="range"]').forEach((inp) => {
      let oldVal = parseFloat(inp.value);
      inp.addEventListener("pointerdown", () => {
        oldVal = parseFloat(inp.value);
      });
      inp.addEventListener("input", () => {
        const prop = inp.dataset.prop;
        const val = parseFloat(inp.value);
        inp.nextElementSibling.textContent =
          prop === "emissiveIntensity" ? val.toFixed(1) : val.toFixed(2);
        this._applyToSelectedMeshes((m) => {
          m[prop] = val;
          if (prop === "opacity") m.transparent = val < 1;
        });
      });
      inp.addEventListener("change", () => {
        const prop = inp.dataset.prop;
        const newVal = parseFloat(inp.value);
        if (this._tools && oldVal !== newVal) {
          this._tools.pushMaterialUndo(mesh, prop, oldVal, newVal);
        }
      });
    });
    pbrSec.querySelectorAll('input[type="checkbox"]').forEach((inp) => {
      inp.addEventListener("change", () => {
        const prop = inp.dataset.prop;
        if (prop === "wireframe") {
          this._applyToSelectedMeshes((m) => {
            m.wireframe = inp.checked;
          });
        } else if (prop === "doubleSide") {
          this._applyToSelectedMeshes((m) => {
            m.side = inp.checked ? THREE.DoubleSide : THREE.FrontSide;
          });
        }
      });
    });
    this._matBodyEl.appendChild(pbrSec);

    // ── Texture Slots ──
    const texSec = document.createElement("div");
    texSec.className = "smg-mat-section";
    const texSlots = [
      { key: "map", label: "Color Map" },
      { key: "normalMap", label: "Normal Map" },
      { key: "roughnessMap", label: "Roughness Map" },
      { key: "metalnessMap", label: "Metalness Map" },
      { key: "aoMap", label: "AO Map" },
      { key: "emissiveMap", label: "Emissive Map" },
    ];
    let texHTML = `<div class="smg-mat-label">Textures</div>`;
    texSlots.forEach(({ key, label }) => {
      const tex = mat[key];
      const hasImg = tex && tex.image;
      texHTML += `<div class="smg-mat-tex-slot" data-slot="${key}">
        <div class="smg-mat-tex-thumb" data-slot="${key}">
          ${hasImg ? `<img src="${this._getTexThumbSrc(tex)}">` : "—"}
        </div>
        <div class="smg-mat-tex-info">
          <div class="smg-mat-tex-name">${label}</div>
          <div class="smg-mat-tex-size">${hasImg ? `${tex.image.width}×${tex.image.height}` : "none"}</div>
        </div>
        ${hasImg ? `<button class="smg-mat-tex-remove" data-slot="${key}" title="Remove">✕</button>` : ""}
      </div>`;
    });
    texSec.innerHTML = texHTML;
    texSec.querySelectorAll(".smg-mat-tex-slot").forEach((slot) => {
      const key = slot.dataset.slot;
      slot.addEventListener("click", (e) => {
        if (e.target.closest(".smg-mat-tex-remove")) {
          this._applyToSelectedMeshes((m) => {
            m[key] = null;
            m.needsUpdate = true;
          });
          this._updateMatPanel();
          return;
        }
        this._texFileInput.dataset.slot = key;
        this._texFileInput.click();
      });
    });
    this._texFileInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const slot = this._texFileInput.dataset.slot;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const loader = new THREE.TextureLoader();
        loader.load(ev.target.result, (tex) => {
          tex.colorSpace =
            slot === "map" || slot === "emissiveMap"
              ? THREE.SRGBColorSpace
              : THREE.LinearSRGBColorSpace;
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          this._applyToSelectedMeshes((m) => {
            m[slot] = tex;
            m.needsUpdate = true;
          });
          this._updateMatPanel();
        });
      };
      reader.readAsDataURL(file);
      this._texFileInput.value = "";
    };
    this._matBodyEl.appendChild(texSec);

    // ── UV Projection ──
    const uvSec = document.createElement("div");
    uvSec.className = "smg-mat-section";
    uvSec.innerHTML = `
      <div class="smg-mat-label">UV Projection</div>
      <div style="display:flex;flex-wrap:wrap;gap:3px;">
        <button class="smg-mat-uv-btn" data-uv="box">Box</button>
        <button class="smg-mat-uv-btn" data-uv="sphere">Sphere</button>
        <button class="smg-mat-uv-btn" data-uv="cylinder">Cylinder</button>
        <button class="smg-mat-uv-btn" data-uv="planar">Planar</button>
        <button class="smg-mat-uv-btn" data-uv="view">From View</button>
        <button class="smg-mat-uv-btn" data-uv="viewBounds">View Bounds</button>
      </div>
    `;
    uvSec.querySelectorAll(".smg-mat-uv-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.uv;
        const targets = (this._viewer.selectedObjects || []).filter(
          (o) => o.isMesh,
        );
        targets.forEach((m) => this._applyUVProjection(m, mode));
        uvSec
          .querySelectorAll(".smg-mat-uv-btn")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        setTimeout(() => btn.classList.remove("active"), 800);
      });
    });
    this._matBodyEl.appendChild(uvSec);
  }

  _getTexThumbSrc(tex) {
    if (!tex || !tex.image) return "";
    if (tex.image.src) return tex.image.src;
    if (tex.image instanceof HTMLCanvasElement) return tex.image.toDataURL();
    if (tex.image instanceof ImageBitmap) {
      const c = document.createElement("canvas");
      c.width = Math.min(tex.image.width, 64);
      c.height = Math.min(tex.image.height, 64);
      c.getContext("2d").drawImage(tex.image, 0, 0, c.width, c.height);
      return c.toDataURL();
    }
    return "";
  }

  _applyToSelectedMeshes(fn) {
    const objs = this._viewer.selectedObjects || [];
    objs.forEach((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(fn);
    });
  }

  /** Open smart-color-picker for a material property */
  _openColorPicker(mesh, prop, swatch) {
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const color = mat[prop];
    const hex = color ? "#" + color.getHexString() : "#ffffff";

    this._colorPickerTarget = { mesh, prop, swatch };
    this._colorPickerOldValue = color
      ? color.clone()
      : new THREE.Color(0xffffff);

    // Position near the swatch
    const rect = swatch.getBoundingClientRect();
    const frame = this._colorPickerFrame;
    frame.style.left = Math.max(4, rect.left - 310) + "px";
    frame.style.top = Math.max(4, rect.top - 100) + "px";
    frame.classList.add("open");

    // Send open command to iframe
    frame.contentWindow?.postMessage(
      {
        type: "smart-widget",
        action: "scp:open",
        data: { hex, alpha: 1 },
      },
      "*",
    );
  }

  /** Close smart-color-picker */
  _closeColorPicker() {
    this._colorPickerFrame.classList.remove("open");
    this._colorPickerTarget = null;
    this._colorPickerOldValue = null;
    if (this._activeTab === "material") this._updateMatPanel();
  }

  // ─── Light Panel ──────────────────────────────────────────

  _updateLightPanel() {
    if (!this._lightBodyEl) return;
    this._lightBodyEl.innerHTML = "";

    const lights = this._viewer.lights || [];
    if (lights.length === 0) {
      this._lightBodyEl.innerHTML =
        '<div style="padding:12px;text-align:center;color:#4a5568;font-size:10px;">No lights</div>';
      return;
    }

    // Shadow master toggle
    const shadowSection = document.createElement("div");
    shadowSection.className = "smg-light-section";
    const shadowRow = document.createElement("div");
    shadowRow.className = "smg-light-row";
    const shadowLabel = document.createElement("label");
    shadowLabel.textContent = "Shadows";
    const shadowToggle = document.createElement("button");
    const shadowsEnabled = this._viewer.renderer?.shadowMap?.enabled ?? true;
    shadowToggle.className = `smg-light-toggle${shadowsEnabled ? " on" : ""}`;
    shadowToggle.title = "Toggle shadows";
    shadowToggle.addEventListener("click", () => {
      const r = this._viewer.renderer;
      if (!r) return;
      r.shadowMap.enabled = !r.shadowMap.enabled;
      shadowToggle.classList.toggle("on", r.shadowMap.enabled);
      // Force shadow map update on all lights
      lights.forEach((l) => {
        if (l.shadow) l.shadow.needsUpdate = true;
      });
      // Toggle shadow plane visibility
      const sp = this._viewer.scene?.getObjectByName("__smv_shadow_plane");
      if (sp) sp.visible = r.shadowMap.enabled;
    });
    shadowRow.append(shadowLabel, shadowToggle);
    shadowSection.appendChild(shadowRow);
    this._lightBodyEl.appendChild(shadowSection);

    // Individual lights
    lights.forEach((light, idx) => {
      const item = document.createElement("div");
      item.className = "smg-light-item";

      // Header row
      const header = document.createElement("div");
      header.className = "smg-light-item-header";
      const icon = document.createElement("span");
      icon.className = "smg-light-item-icon";
      icon.textContent = light.isAmbientLight
        ? "○"
        : light.isPointLight
          ? "●"
          : light.isSpotLight
            ? "◎"
            : "◉";
      const nameEl = document.createElement("span");
      nameEl.className = "smg-light-item-name";
      const typeName = light.isAmbientLight
        ? "Ambient"
        : light.isPointLight
          ? "Point"
          : light.isSpotLight
            ? "Spot"
            : light.isDirectionalLight
              ? "Directional"
              : "Light";
      nameEl.textContent = light.name || `${typeName} ${idx + 1}`;
      nameEl.title = typeName;
      header.append(icon, nameEl);

      // Visible toggle
      const visToggle = document.createElement("button");
      visToggle.className = `smg-light-toggle${light.visible ? " on" : ""}`;
      visToggle.title = "Toggle light";
      visToggle.addEventListener("click", (e) => {
        e.stopPropagation();
        light.visible = !light.visible;
        visToggle.classList.toggle("on", light.visible);
      });
      header.appendChild(visToggle);
      item.appendChild(header);

      // Controls section
      const controls = document.createElement("div");
      controls.className = "smg-light-section";
      controls.style.paddingTop = "4px";

      // Intensity slider
      const intRow = document.createElement("div");
      intRow.className = "smg-light-row";
      const intLabel = document.createElement("label");
      intLabel.textContent = "Intensity";
      const intSlider = document.createElement("input");
      intSlider.type = "range";
      intSlider.min = "0";
      intSlider.max = "5";
      intSlider.step = "0.05";
      intSlider.value = String(light.intensity);
      const intVal = document.createElement("span");
      intVal.className = "smg-light-val";
      intVal.textContent = light.intensity.toFixed(2);
      intSlider.addEventListener("input", () => {
        light.intensity = parseFloat(intSlider.value);
        intVal.textContent = light.intensity.toFixed(2);
      });
      intRow.append(intLabel, intSlider, intVal);
      controls.appendChild(intRow);

      // Color swatch
      const colorRow = document.createElement("div");
      colorRow.className = "smg-light-row";
      const colorLabel = document.createElement("label");
      colorLabel.textContent = "Color";
      const colorSwatch = document.createElement("div");
      colorSwatch.className = "smg-light-color-swatch";
      colorSwatch.style.background = "#" + light.color.getHexString();
      const colorHex = document.createElement("span");
      colorHex.className = "smg-light-val";
      colorHex.style.width = "auto";
      colorHex.style.flex = "1";
      colorHex.textContent = "#" + light.color.getHexString();
      // Use native color input as fallback (no iframe needed for lights)
      const colorInput = document.createElement("input");
      colorInput.type = "color";
      colorInput.value = "#" + light.color.getHexString();
      colorInput.style.cssText =
        "width:0;height:0;opacity:0;position:absolute;pointer-events:none;";
      colorSwatch.addEventListener("click", () => colorInput.click());
      colorInput.addEventListener("input", () => {
        light.color.set(colorInput.value);
        colorSwatch.style.background = colorInput.value;
        colorHex.textContent = colorInput.value;
      });
      colorRow.append(colorLabel, colorSwatch, colorHex, colorInput);
      controls.appendChild(colorRow);

      // Position controls (not for AmbientLight)
      if (!light.isAmbientLight) {
        const posRow = document.createElement("div");
        posRow.className = "smg-light-row";
        const posLabel = document.createElement("label");
        posLabel.textContent = "Position";

        ["x", "y", "z"].forEach((axis) => {
          const inp = document.createElement("input");
          inp.type = "number";
          inp.value = light.position[axis].toFixed(1);
          inp.step = "0.5";
          inp.style.cssText =
            "flex:1 1 0;min-width:0;width:auto;font-size:9px;color:#c9d1d9;background:#0d1117;border:1px solid #2d3a5a;border-radius:3px;padding:1px 2px;text-align:center;";
          inp.title = axis.toUpperCase();
          inp.addEventListener("change", () => {
            light.position[axis] = parseFloat(inp.value) || 0;
          });
          posRow.appendChild(inp);
        });
        posRow.prepend(posLabel);
        controls.appendChild(posRow);

        // Shadow toggle per light (only for shadow-capable lights)
        if (
          light.isDirectionalLight ||
          light.isPointLight ||
          light.isSpotLight
        ) {
          const shRow = document.createElement("div");
          shRow.className = "smg-light-row";
          const shLabel = document.createElement("label");
          shLabel.textContent = "Shadow";
          const shToggle = document.createElement("button");
          shToggle.className = `smg-light-toggle${light.castShadow ? " on" : ""}`;
          shToggle.addEventListener("click", () => {
            light.castShadow = !light.castShadow;
            shToggle.classList.toggle("on", light.castShadow);
          });
          shRow.append(shLabel, shToggle);
          controls.appendChild(shRow);
        }
      }

      item.appendChild(controls);
      this._lightBodyEl.appendChild(item);
    });
  }

  // ─── Gradient → CanvasTexture ─────────────────────────────

  _gradientToTexture(gradientData, size = 256) {
    // Reuse canvas between calls for performance
    if (!this._gradCanvas) {
      this._gradCanvas = document.createElement("canvas");
    }
    const canvas = this._gradCanvas;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    const stops = gradientData.stops || [];
    if (stops.length === 0) return null;

    let grad;
    if (gradientData.type === "radial") {
      const cx = size / 2,
        cy = size / 2,
        r = size / 2;
      grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    } else {
      // Linear gradient with angle
      const angle = ((gradientData.angle || 0) - 90) * (Math.PI / 180);
      const dx = (Math.cos(angle) * size) / 2;
      const dy = (Math.sin(angle) * size) / 2;
      const cx = size / 2,
        cy = size / 2;
      grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    }

    for (const stop of stops) {
      const a = stop.a !== undefined ? stop.a : 1;
      grad.addColorStop(
        Math.max(0, Math.min(1, stop.pos)),
        `rgba(${stop.r},${stop.g},${stop.b},${a})`,
      );
    }

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Reuse texture object if exists, otherwise create new
    if (this._gradTexture) {
      this._gradTexture.needsUpdate = true;
    } else {
      this._gradTexture = new THREE.CanvasTexture(canvas);
      this._gradTexture.__scpGradient = true;
    }
    return this._gradTexture;
  }

  // ─── UV Projection Methods ────────────────────────────────

  _applyUVProjection(mesh, mode) {
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    if (!pos) return;

    mesh.updateMatrixWorld(true);
    const count = pos.count;
    const uvs = new Float32Array(count * 2);
    const _v = new THREE.Vector3();

    // Compute local bounding box
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const size = bb.getSize(new THREE.Vector3());
    const min = bb.min;

    switch (mode) {
      case "box": {
        const _n = new THREE.Vector3();
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const norm = geo.attributes.normal;
        for (let i = 0; i < count; i++) {
          _v.fromBufferAttribute(pos, i);
          _n.fromBufferAttribute(norm, i);
          const ax = Math.abs(_n.x),
            ay = Math.abs(_n.y),
            az = Math.abs(_n.z);
          if (ax >= ay && ax >= az) {
            uvs[i * 2] = size.z > 0 ? (_v.z - min.z) / size.z : 0;
            uvs[i * 2 + 1] = size.y > 0 ? (_v.y - min.y) / size.y : 0;
          } else if (ay >= ax && ay >= az) {
            uvs[i * 2] = size.x > 0 ? (_v.x - min.x) / size.x : 0;
            uvs[i * 2 + 1] = size.z > 0 ? (_v.z - min.z) / size.z : 0;
          } else {
            uvs[i * 2] = size.x > 0 ? (_v.x - min.x) / size.x : 0;
            uvs[i * 2 + 1] = size.y > 0 ? (_v.y - min.y) / size.y : 0;
          }
        }
        break;
      }
      case "sphere": {
        const center = bb.getCenter(new THREE.Vector3());
        for (let i = 0; i < count; i++) {
          _v.fromBufferAttribute(pos, i).sub(center).normalize();
          uvs[i * 2] = 0.5 + Math.atan2(_v.z, _v.x) / (2 * Math.PI);
          uvs[i * 2 + 1] =
            0.5 - Math.asin(Math.max(-1, Math.min(1, _v.y))) / Math.PI;
        }
        break;
      }
      case "cylinder": {
        const center = bb.getCenter(new THREE.Vector3());
        for (let i = 0; i < count; i++) {
          _v.fromBufferAttribute(pos, i);
          uvs[i * 2] =
            0.5 + Math.atan2(_v.z - center.z, _v.x - center.x) / (2 * Math.PI);
          uvs[i * 2 + 1] = size.y > 0 ? (_v.y - min.y) / size.y : 0;
        }
        break;
      }
      case "planar": {
        for (let i = 0; i < count; i++) {
          _v.fromBufferAttribute(pos, i);
          uvs[i * 2] = size.x > 0 ? (_v.x - min.x) / size.x : 0;
          uvs[i * 2 + 1] = size.y > 0 ? (_v.y - min.y) / size.y : 0;
        }
        break;
      }
      case "view":
      case "viewBounds": {
        const cam = this._viewer.camera;
        if (!cam) break;
        const mvp = new THREE.Matrix4()
          .multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
          .multiply(mesh.matrixWorld);
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        // First pass: project
        const projected = [];
        for (let i = 0; i < count; i++) {
          _v.fromBufferAttribute(pos, i).applyMatrix4(mvp);
          projected.push(_v.x, _v.y);
          if (mode === "viewBounds") {
            if (_v.x < minX) minX = _v.x;
            if (_v.x > maxX) maxX = _v.x;
            if (_v.y < minY) minY = _v.y;
            if (_v.y > maxY) maxY = _v.y;
          }
        }
        // Second pass: normalize
        for (let i = 0; i < count; i++) {
          let u = projected[i * 2],
            v = projected[i * 2 + 1];
          if (mode === "viewBounds" && maxX > minX && maxY > minY) {
            u = (u - minX) / (maxX - minX);
            v = (v - minY) / (maxY - minY);
          } else {
            u = u * 0.5 + 0.5;
            v = v * 0.5 + 0.5;
          }
          uvs[i * 2] = u;
          uvs[i * 2 + 1] = v;
        }
        break;
      }
    }

    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.attributes.uv.needsUpdate = true;
    // Also update uv2 for aoMap compatibility
    geo.setAttribute("uv2", new THREE.Float32BufferAttribute(uvs.slice(), 2));
  }

  // ─── History Panel ──────────────────────────────────────────

  _updateHistoryPanel() {
    const body = this._historyPanelEl?.querySelector(".smg-history-body");
    if (!body) return;
    body.innerHTML = "";

    const detail = this._lastHistoryDetail || {};
    const undoActions = detail.undoActions || [];
    const redoActions = detail.redoActions || [];

    if (undoActions.length === 0 && redoActions.length === 0) {
      body.innerHTML =
        '<div style="padding:12px;text-align:center;color:#4a5568;font-size:9px;">No history yet</div>';
      return;
    }

    // Undo actions (oldest first) — past states
    undoActions.forEach((item, i) => {
      const row = document.createElement("div");
      row.className = "smg-history-row";
      row.innerHTML = `<span class="smg-h-index">${i + 1}</span><span class="smg-h-label" title="${item.mesh}: ${item.action}">${item.action}</span>`;
      row.addEventListener("click", () =>
        this._jumpToHistoryState(i, undoActions.length, redoActions.length),
      );
      body.appendChild(row);
    });

    // Current state marker
    const cur = document.createElement("div");
    cur.className = "smg-history-row current";
    cur.innerHTML = `<span class="smg-h-index">●</span><span class="smg-h-label">Current State</span>`;
    body.appendChild(cur);

    // Redo actions (nearest first) — future states
    redoActions
      .slice()
      .reverse()
      .forEach((item, i) => {
        const row = document.createElement("div");
        row.className = "smg-history-row future";
        row.innerHTML = `<span class="smg-h-index">${i + 1}</span><span class="smg-h-label" title="${item.mesh}: ${item.action}">${item.action}</span>`;
        row.addEventListener("click", () =>
          this._jumpToHistoryFuture(i + 1, redoActions.length),
        );
        body.appendChild(row);
      });

    // Scroll to current state
    requestAnimationFrame(() =>
      cur.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  }

  /** Jump backwards to a specific undo state by index */
  _jumpToHistoryState(targetIndex, undoLen, redoLen) {
    // Number of undos needed: from current position back to targetIndex
    const stepsBack = undoLen - targetIndex;
    if (stepsBack <= 0) return;
    // Dispatch multiple undos
    for (let i = 0; i < stepsBack; i++) {
      this._viewer.dispatchEvent(
        new CustomEvent("history-jump", { detail: { direction: "undo" } }),
      );
    }
  }

  /** Jump forward to a specific redo state */
  _jumpToHistoryFuture(steps, redoLen) {
    if (steps <= 0 || steps > redoLen) return;
    for (let i = 0; i < steps; i++) {
      this._viewer.dispatchEvent(
        new CustomEvent("history-jump", { detail: { direction: "redo" } }),
      );
    }
  }

  // ─── Tab Switching ─────────────────────────────────────────

  _switchTab(tab) {
    this._activeTab = tab;
    this._propsPanelEl.classList.toggle("open", tab === "props");
    this._treePanelEl.classList.toggle("open", tab === "tree");
    this._matPanelEl.classList.toggle("open", tab === "material");
    this._historyPanelEl.classList.toggle("open", tab === "history");
    this._lightPanelEl.classList.toggle("open", tab === "lights");
    if (this._animPanelEl)
      this._animPanelEl.classList.toggle("open", tab === "animation");
    if (this._skelPanelEl)
      this._skelPanelEl.classList.toggle("open", tab === "skeleton");
    if (this._propsToggleEl)
      this._propsToggleEl.classList.toggle("open", tab === "props");
    if (this._treeToggleEl)
      this._treeToggleEl.classList.toggle("open", tab === "tree");
    if (this._matToggleEl)
      this._matToggleEl.classList.toggle("open", tab === "material");
    if (this._historyToggleEl)
      this._historyToggleEl.classList.toggle("open", tab === "history");
    if (this._lightToggleEl)
      this._lightToggleEl.classList.toggle("open", tab === "lights");
    if (this._animToggleEl)
      this._animToggleEl.classList.toggle("open", tab === "animation");
    if (this._skelToggleEl)
      this._skelToggleEl.classList.toggle("open", tab === "skeleton");
    this._propsPanelOpen = tab === "props";
  }

  /** Sync tree row highlights with viewer's selectedObjects */
  _syncTreeSelection() {
    if (!this._treeBodyEl) return;
    const selected = this._viewer.selectedObjects || [];
    const uuids = new Set(selected.map((o) => o.uuid));
    this._treeBodyEl.querySelectorAll(".smg-tree-row").forEach((row) => {
      row.classList.toggle("selected", uuids.has(row.dataset.uuid));
    });
  }

  // ─── Scene Tree (Blender-like outliner) ────────────────────

  _buildTreeTab() {
    if (!this._treeBodyEl) return;
    this._treeBodyEl.innerHTML = "";
    const scene = this._viewer.scene;
    if (!scene) {
      this._treeBodyEl.innerHTML =
        '<div style="padding:12px;text-align:center;color:#4a5568;font-size:10px;">No scene</div>';
      return;
    }
    this._buildTreeNode(scene, this._treeBodyEl, 0);
  }

  _buildTreeNode(obj, parentEl, depth) {
    if (obj.name?.startsWith("__smv_") || obj.name?.startsWith("__smg_"))
      return;

    const visChildren =
      obj.children?.filter(
        (c) => !c.name?.startsWith("__smv_") && !c.name?.startsWith("__smg_"),
      ) || [];
    const hasChildren = visChildren.length > 0;
    const type = this._getNodeType(obj);
    const iconInfo = this._getNodeIcon(type);
    const name = obj.name || obj.type || `Object_${obj.id}`;

    const row = document.createElement("div");
    row.className = "smg-tree-row";
    row.style.paddingLeft = `${2 + depth * 10}px`; // compact indent
    row.dataset.uuid = obj.uuid;

    // Arrow
    const arrow = document.createElement("span");
    arrow.className = "smg-tree-arrow";
    arrow.textContent = hasChildren ? (depth <= 1 ? "▾" : "▸") : "";

    // Type icon badge (Blender-style colored)
    const iconEl = document.createElement("span");
    iconEl.className = `smg-tree-icon t-${type}`;
    iconEl.textContent = iconInfo.letter;
    iconEl.title = type;

    // Name
    const nameEl = document.createElement("span");
    nameEl.className = "smg-tree-name";
    nameEl.textContent = name;
    nameEl.title = `${name} (${type})`;

    // Action buttons container (visibility + selectability)
    const actionsEl = document.createElement("span");
    actionsEl.className = "smg-tree-actions";

    // Visibility toggle (eye)
    const visBtn = document.createElement("button");
    visBtn.className = `smg-tree-act${obj.visible ? "" : " off"}`;
    visBtn.textContent = obj.visible ? "👁" : "ー";
    visBtn.title = "Visibility";
    visBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      obj.visible = !obj.visible;
      visBtn.textContent = obj.visible ? "👁" : "ー";
      visBtn.classList.toggle("off", !obj.visible);
    });

    // Selectability toggle (pointer)
    const selBtn = document.createElement("button");
    const isSelectable = obj.userData._selectable !== false;
    selBtn.className = `smg-tree-act${isSelectable ? "" : " off"}`;
    selBtn.textContent = isSelectable ? "↗" : "⊘";
    selBtn.title = "Selectable";
    selBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const nowSelectable = obj.userData._selectable === false;
      obj.userData._selectable = nowSelectable ? undefined : false;
      selBtn.textContent = nowSelectable ? "↗" : "⊘";
      selBtn.classList.toggle("off", !nowSelectable);
    });

    actionsEl.append(visBtn, selBtn);
    row.append(arrow, iconEl, nameEl, actionsEl);

    const childrenEl = hasChildren ? document.createElement("div") : null;
    let expanded = depth <= 1;

    if (hasChildren) {
      arrow.addEventListener("click", (e) => {
        e.stopPropagation();
        expanded = !expanded;
        arrow.textContent = expanded ? "▾" : "▸";
        if (childrenEl) childrenEl.classList.toggle("collapsed", !expanded);
      });
    }

    // Click = toggle selection (no shift needed, mobile friendly)
    row.addEventListener("click", () => {
      this._viewer.toggleSelectionByUuid(obj.uuid);
    });

    parentEl.appendChild(row);

    if (childrenEl) {
      childrenEl.className = "smg-tree-children";
      if (!expanded) childrenEl.classList.add("collapsed");
      visChildren.forEach((child) => {
        this._buildTreeNode(child, childrenEl, depth + 1);
      });
      parentEl.appendChild(childrenEl);
    }
  }

  _getNodeType(obj) {
    if (obj.isScene) return "scene";
    if (obj.isMesh) return "mesh";
    if (obj.isGroup) return "group";
    if (obj.isLight) return "light";
    if (obj.isCamera) return "camera";
    if (obj.isBone) return "bone";
    if (obj.isLine || obj.isLineSegments) return "mesh";
    if (obj.isPoints) return "mesh";
    return "object";
  }

  _getNodeIcon(type) {
    const icons = {
      scene: { letter: "☰" },
      group: { letter: "▣" },
      mesh: { letter: "▲" },
      light: { letter: "◉" },
      camera: { letter: "⎚" },
      bone: { letter: "♦" },
      object: { letter: "○" },
    };
    return icons[type] || icons.object;
  }

  // ═══════════════════════════════════════════════════════════════
  // 5. DRAG INFO OVERLAY — position display while gizmo-dragging
  // ═══════════════════════════════════════════════════════════════

  _buildDragInfo() {
    const shadowRoot = this._viewer.shadowRoot;

    this._dragInfoEl = document.createElement("div");
    this._dragInfoEl.className = "smg-drag-info";

    // Single-axis label + input — dynamically set per drag
    this._dragInfoEl.innerHTML = `
            <span class="smg-drag-label x">X</span>
            <input type="text" value="0.000" spellcheck="false">
        `;

    this._dragAxisLabel = this._dragInfoEl.querySelector(".smg-drag-label");
    this._dragAxisInput = this._dragInfoEl.querySelector("input");
    this._dragAxis = null; // current axis being dragged
    this._dragPrevValues = null; // { x, y, z } snapshot before drag

    shadowRoot.appendChild(this._dragInfoEl);

    // Input: typing numbers/+/- auto-applies to dragged axis
    this._dragAxisInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const val = parseFloat(this._dragAxisInput.value);
        if (isNaN(val) || !this._dragAxis) return;
        const selected = this._viewer.selectedObject;
        if (selected) {
          const prop =
            this._activeGizmoMode === "rotate" ? "rotation" : "position";
          const fromDisp =
            this._activeGizmoMode === "rotate"
              ? Math.PI / 180
              : prop === "position"
                ? 1 / this.unitFactor
                : 1;
          selected[prop][this._dragAxis] = val * fromDisp;
        }
        this._dragAxisInput.blur();
      }
      if (e.key === "Escape") {
        this._dragAxisInput.blur();
      }
      e.stopPropagation();
    });
    this._dragAxisInput.addEventListener("click", (e) => e.stopPropagation());
  }

  /**
   * Call from SmartModelTools during gizmo drag events
   * @param {object} info - { position, axis, mode, isDragging, screenPos }
   */
  updateDragInfo(info) {
    if (!this._dragInfoEl) return;

    if (info.isDragging && info.axis) {
      // Determine which axis is being dragged
      const axisChar = info.axis.toLowerCase(); // 'x', 'y', or 'z'
      if (!["x", "y", "z"].includes(axisChar)) {
        this._dragInfoEl.classList.remove("visible");
        return;
      }

      this._dragAxis = axisChar;

      // Position near the object in screen space
      if (info.screenPos) {
        this._dragInfoEl.style.left = `${info.screenPos.x + 20}px`;
        this._dragInfoEl.style.top = `${info.screenPos.y - 15}px`;
      }

      // Update label color + letter
      this._dragAxisLabel.className = `smg-drag-label ${axisChar}`;
      this._dragAxisLabel.textContent = axisChar.toUpperCase();

      // Update value
      const prop =
        info.mode === "rotate"
          ? "rotation"
          : info.mode === "scale"
            ? "scale"
            : "position";
      const obj = info.object || this._viewer.selectedObject;
      if (obj) {
        const toDisp =
          info.mode === "rotate"
            ? 180 / Math.PI
            : prop === "position"
              ? this.unitFactor
              : 1;
        const val = obj[prop][axisChar] * toDisp;
        // Only update if user is not editing
        if (this._viewer.shadowRoot.activeElement !== this._dragAxisInput) {
          this._dragAxisInput.value = val.toFixed(3);
        }
      }

      this._dragInfoEl.classList.add("visible");
    } else {
      this._dragInfoEl.classList.remove("visible");
      this._dragAxis = null;
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // 6. COLLAPSIBLE PANELS — Grid/Axes panel + Gizmo panel
  // ═══════════════════════════════════════════════════════════════

  _buildPanelStack() {
    const shadowRoot = this._viewer.shadowRoot;

    this._panelStackEl = document.createElement("div");
    this._panelStackEl.className = "smg-panel-stack";

    // ── GRID PANEL (bottom, closer to UCS) ──
    this._buildGridPanel();

    shadowRoot.appendChild(this._panelStackEl);
  }

  // ─── Grid & Axes Panel ─────────────────────────────────────

  _buildGridPanel() {
    const wrapper = document.createElement("div");

    // Toggle button — grid icon
    const toggle = document.createElement("button");
    toggle.className = "smg-panel-toggle";
    toggle.title = "Grid & Axes";
    toggle.innerHTML = `<svg viewBox="0 0 14 14" fill="none">
      <line x1="1" y1="7" x2="13" y2="7" stroke="currentColor" stroke-width="1" opacity="0.6"/>
      <line x1="7" y1="1" x2="7" y2="13" stroke="currentColor" stroke-width="1" opacity="0.6"/>
      <line x1="1" y1="4" x2="13" y2="4" stroke="currentColor" stroke-width="0.5" opacity="0.3"/>
      <line x1="1" y1="10" x2="13" y2="10" stroke="currentColor" stroke-width="0.5" opacity="0.3"/>
      <line x1="4" y1="1" x2="4" y2="13" stroke="currentColor" stroke-width="0.5" opacity="0.3"/>
      <line x1="10" y1="1" x2="10" y2="13" stroke="currentColor" stroke-width="0.5" opacity="0.3"/>
    </svg>`;

    const body = document.createElement("div");
    body.className = "smg-panel-body";

    toggle.addEventListener("click", () => {
      const isOpen = body.classList.toggle("open");
      toggle.classList.toggle("open", isOpen);
    });

    // — Plane toggles row —
    const planeRow = document.createElement("div");
    planeRow.className = "smg-panel-btn-row";

    const planes = [
      { id: "xz", label: "XZ", color1: "#e74c3c", color2: "#3498db" },
      { id: "xy", label: "XY", color1: "#e74c3c", color2: "#2ecc71" },
      { id: "yz", label: "YZ", color1: "#2ecc71", color2: "#3498db" },
    ];

    planes.forEach(({ id, label, color1, color2 }) => {
      const btn = document.createElement("button");
      btn.className =
        "smg-plane-btn" + (this._planeEnabled[id] ? " active" : "");
      btn.title = `${label} plane`;
      btn.innerHTML = `
        <svg viewBox="0 0 14 14" fill="none">
          <circle cx="7" cy="7" r="6" stroke="#2d3a5a" stroke-width="0.5" fill="none" opacity="0.5"/>
          <line x1="2" y1="7" x2="12" y2="7" stroke="${color1}" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>
          <line x1="7" y1="2" x2="7" y2="12" stroke="${color2}" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>
          <line x1="4" y1="4.5" x2="10" y2="4.5" stroke="#4a5568" stroke-width="0.3" opacity="0.4"/>
          <line x1="4" y1="9.5" x2="10" y2="9.5" stroke="#4a5568" stroke-width="0.3" opacity="0.4"/>
          <line x1="4.5" y1="4" x2="4.5" y2="10" stroke="#4a5568" stroke-width="0.3" opacity="0.4"/>
          <line x1="9.5" y1="4" x2="9.5" y2="10" stroke="#4a5568" stroke-width="0.3" opacity="0.4"/>
        </svg>
        <span class="smg-plane-btn-label">${label}</span>`;

      btn.addEventListener("click", () => {
        this._planeEnabled[id] = !this._planeEnabled[id];
        btn.classList.toggle("active", this._planeEnabled[id]);
        this._updatePlaneGrids();
        // Notify editor that planes changed
        this._viewer.dispatchEvent(
          new CustomEvent("plane-toggled", {
            detail: {
              plane: id,
              enabled: this._planeEnabled[id],
              planes: { ...this._planeEnabled },
            },
            bubbles: true,
            composed: true,
          }),
        );
      });
      planeRow.appendChild(btn);
    });

    body.appendChild(planeRow);

    // Separator
    const sep1 = document.createElement("div");
    sep1.className = "smg-panel-sep";
    body.appendChild(sep1);

    // — Ratio slider —
    const ratioRow = document.createElement("div");
    ratioRow.className = "smg-grid-slider-row";
    const ratioLabel = document.createElement("div");
    ratioLabel.className = "smg-grid-slider-label";
    ratioLabel.innerHTML = `<span>Ratio</span><span class="smg-grid-slider-value smg-ratio-val">${this._options.gridUnit.toFixed(1)}</span>`;
    const ratioSlider = document.createElement("input");
    ratioSlider.type = "range";
    ratioSlider.className = "smg-grid-slider";
    ratioSlider.min = "0.1";
    ratioSlider.max = "1.0";
    ratioSlider.step = "0.1";
    ratioSlider.value = String(this._options.gridUnit);
    this._ratioSliderEl = ratioSlider;
    this._ratioValEl = ratioLabel.querySelector(".smg-ratio-val");
    ratioRow.appendChild(ratioLabel);
    ratioRow.appendChild(ratioSlider);
    body.appendChild(ratioRow);

    // — Extent slider —
    const sizeRow = document.createElement("div");
    sizeRow.className = "smg-grid-slider-row";
    const sizeLabel = document.createElement("div");
    sizeLabel.className = "smg-grid-slider-label";
    sizeLabel.innerHTML = `<span>Extent</span><span class="smg-grid-slider-value smg-size-val">${this._options.gridSize}</span>`;
    const sizeSlider = document.createElement("input");
    sizeSlider.type = "range";
    sizeSlider.className = "smg-grid-slider";
    sizeSlider.min = "4";
    sizeSlider.max = "100";
    sizeSlider.step = "2";
    sizeSlider.value = String(this._options.gridSize);
    sizeRow.appendChild(sizeLabel);
    sizeRow.appendChild(sizeSlider);
    body.appendChild(sizeRow);

    // — Axes scale slider —
    const axesRow = document.createElement("div");
    axesRow.className = "smg-grid-slider-row";
    const axesLabel = document.createElement("div");
    axesLabel.className = "smg-grid-slider-label";
    axesLabel.innerHTML = `<span>Axes</span><span class="smg-grid-slider-value smg-axes-val">${this._options.axesScale.toFixed(1)}</span>`;
    const axesSlider = document.createElement("input");
    axesSlider.type = "range";
    axesSlider.className = "smg-grid-slider";
    axesSlider.min = "0.5";
    axesSlider.max = "10";
    axesSlider.step = "0.1";
    axesSlider.value = String(this._options.axesScale);
    axesRow.appendChild(axesLabel);
    axesRow.appendChild(axesSlider);
    body.appendChild(axesRow);

    // Separator before origin
    const sep2 = document.createElement("div");
    sep2.className = "smg-panel-sep";
    body.appendChild(sep2);

    // — Grid Origin (UCS offset) X / Y / Z —
    const originRow = document.createElement("div");
    originRow.className = "smg-origin-row";
    originRow.innerHTML = `<div class="smg-origin-label">Origin</div>`;

    const axes = [
      { axis: "x", color: "#e74c3c", label: "X" },
      { axis: "y", color: "#2ecc71", label: "Y" },
      { axis: "z", color: "#3498db", label: "Z" },
    ];
    const originInputs = {};

    axes.forEach(({ axis, color, label }) => {
      const wrap = document.createElement("div");
      wrap.className = "smg-origin-input-wrap";
      const axisBtn = document.createElement("button");
      axisBtn.className = "smg-origin-axis";
      axisBtn.style.color = color;
      axisBtn.textContent = label;
      axisBtn.title = `Flip selected 180° around ${label}`;
      axisBtn.addEventListener("click", () => {
        this._viewer.dispatchEvent(
          new CustomEvent("axis-flip", {
            detail: { axis },
            bubbles: true,
            composed: true,
          }),
        );
      });
      wrap.appendChild(axisBtn);
      const inp = document.createElement("input");
      inp.type = "number";
      inp.className = "smg-origin-input";
      inp.value = "0";
      inp.step = String(this._options.gridUnit);
      inp.title = `Grid origin ${label} offset`;
      originInputs[axis] = inp;

      inp.addEventListener("change", () => {
        this._gridOrigin[axis] = this.fromDisplay(parseFloat(inp.value) || 0);
        this._replaceGrid();
        this._viewer.dispatchEvent(
          new CustomEvent("grid-origin-changed", {
            detail: { origin: this._gridOrigin.clone() },
            bubbles: true,
            composed: true,
          }),
        );
      });
      // Real-time update while typing
      inp.addEventListener("input", () => {
        const v = parseFloat(inp.value);
        if (!isNaN(v)) {
          this._gridOrigin[axis] = this.fromDisplay(v);
          this._updateOriginUCS();
        }
      });
      // Arrow key step: use grid unit (in display units)
      inp.addEventListener("keydown", (e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const displayStep = this._options.gridUnit * this.unitFactor;
          const delta = e.key === "ArrowUp" ? displayStep : -displayStep;
          const cur = parseFloat(inp.value) || 0;
          inp.value = (cur + delta).toFixed(2).replace(/\.?0+$/, "");
          inp.dispatchEvent(new Event("change"));
        }
      });

      wrap.appendChild(inp);
      originRow.appendChild(wrap);
    });

    body.appendChild(originRow);
    this._originInputs = originInputs;

    // — Unit selector —
    const unitRow = document.createElement("div");
    unitRow.className = "smg-unit-row";
    const unitLabel = document.createElement("span");
    unitLabel.className = "smg-unit-label";
    unitLabel.textContent = "Unit";
    const unitSelect = document.createElement("select");
    unitSelect.className = "smg-unit-select";
    unitSelect.title = "Display unit (internal: 1 unit = 1m)";
    // Group by Metric / Imperial
    const groups = {};
    for (const [key, def] of Object.entries(UNIT_DEFS)) {
      if (!groups[def.group]) groups[def.group] = [];
      groups[def.group].push({ key, ...def });
    }
    for (const [groupName, items] of Object.entries(groups)) {
      const optgroup = document.createElement("optgroup");
      optgroup.label = groupName;
      items.forEach(({ key, label, factor }) => {
        const opt = document.createElement("option");
        opt.value = key;
        opt.textContent = label;
        if (key === this._displayUnit) opt.selected = true;
        optgroup.appendChild(opt);
      });
      unitSelect.appendChild(optgroup);
    }
    const unitBadge = document.createElement("span");
    unitBadge.className = "smg-unit-badge";
    unitBadge.textContent = this.unitLabel;
    this._unitBadgeEl = unitBadge;

    unitSelect.addEventListener("change", () => {
      this._displayUnit = unitSelect.value;
      unitBadge.textContent = this.unitLabel;
      // Refresh origin inputs to display in new unit
      ["x", "y", "z"].forEach((a) => {
        originInputs[a].value = this.toDisplay(this._gridOrigin[a])
          .toFixed(2)
          .replace(/\.?0+$/, "");
        originInputs[a].step = String(
          parseFloat((this._options.gridUnit * this.unitFactor).toFixed(4)),
        );
      });
      // Notify editor
      this._viewer.dispatchEvent(
        new CustomEvent("unit-changed", {
          detail: {
            unit: this._displayUnit,
            factor: this.unitFactor,
            label: this.unitLabel,
          },
          bubbles: true,
          composed: true,
        }),
      );
      // Refresh properties panel if open
      if (this._propsPanelOpen) this._updatePropsPanel();
    });

    unitRow.appendChild(unitLabel);
    unitRow.appendChild(unitSelect);
    unitRow.appendChild(unitBadge);
    body.appendChild(unitRow);
    this._unitSelectEl = unitSelect;

    // — Slider events —
    ratioSlider.addEventListener("input", () => {
      const val = parseFloat(ratioSlider.value);
      // Use setter to keep everything in sync (slider, origins, event)
      this.gridUnit = val;
    });
    sizeSlider.addEventListener("input", () => {
      const val = parseInt(sizeSlider.value, 10);
      this._options.gridSize = val;
      this._options.gridDivisions = Math.min(
        Math.round(val / this._options.gridUnit),
        200,
      );
      sizeLabel.querySelector(".smg-size-val").textContent = String(val);
      this._replaceGrid();
      this._replaceAxes();
    });
    axesSlider.addEventListener("input", () => {
      const val = parseFloat(axesSlider.value);
      this._options.axesScale = val;
      axesLabel.querySelector(".smg-axes-val").textContent = val.toFixed(1);
      this._replaceAxes();
    });

    wrapper.appendChild(toggle);
    wrapper.appendChild(body);
    this._panelStackEl.appendChild(wrapper);

    // Initial plane build
    this._updatePlaneGrids();
  }

  // ─── Gizmo Panel ──────────────────────────────────────────

  _buildGizmoPanel() {
    const wrapper = document.createElement("div");

    // Toggle button — gizmo/move icon
    const toggle = document.createElement("button");
    toggle.className = "smg-panel-toggle";
    toggle.title = "Gizmo Tools";
    toggle.innerHTML = `<svg viewBox="0 0 14 14" fill="none">
      <line x1="7" y1="12" x2="7" y2="2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>
      <polyline points="4.5,4.5 7,2 9.5,4.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="2" y1="7" x2="12" y2="7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>
      <polyline points="4.5,9.5 7,12 9.5,9.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;

    const body = document.createElement("div");
    body.className = "smg-panel-body";

    // Track state
    this._activeGizmoMode = null;
    this._wireframeOn = false;
    this._gizmoBtns = {};
    this._toolBtns = {};

    toggle.addEventListener("click", () => {
      const isOpen = body.classList.toggle("open");
      toggle.classList.toggle("open", isOpen);
    });

    // — Row 1: Gizmo modes —
    const row1 = document.createElement("div");
    row1.className = "smg-panel-btn-row";

    const gizmoModes = [
      {
        id: "translate",
        label: "Move",
        color: "#e74c3c",
        svg: `<svg viewBox="0 0 14 14"><line x1="7" y1="12" x2="7" y2="2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><polyline points="4,5 7,2 10,5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/><line x1="2" y1="7" x2="12" y2="7" stroke="currentColor" stroke-width="1" opacity="0.4" stroke-linecap="round"/></svg>`,
      },
      {
        id: "rotate",
        label: "Rot",
        color: "#2ecc71",
        svg: `<svg viewBox="0 0 14 14"><path d="M4,10 A4,4 0 1,1 10,10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><polyline points="9,8 10,10 8,11" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
      },
      {
        id: "scale",
        label: "Scale",
        color: "#3498db",
        svg: `<svg viewBox="0 0 14 14"><rect x="3" y="3" width="8" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1" opacity="0.4"/><rect x="5" y="5" width="6" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="4" cy="4" r="1.2" fill="currentColor"/></svg>`,
      },
    ];

    gizmoModes.forEach(({ id, label, color, svg }) => {
      const btn = document.createElement("button");
      btn.className = "smg-plane-btn";
      btn.title = label;
      btn.style.color = color;
      btn.innerHTML = `${svg}<span class="smg-plane-btn-label">${label}</span>`;

      btn.addEventListener("click", () => {
        if (this._activeGizmoMode === id) {
          this._activeGizmoMode = null;
          btn.classList.remove("active");
          btn.style.borderColor = "";
          btn.style.boxShadow = "";
          this._viewer.dispatchEvent(
            new CustomEvent("gizmo-mode", { detail: { mode: null } }),
          );
        } else {
          Object.values(this._gizmoBtns).forEach((b) => {
            b.classList.remove("active");
            b.style.borderColor = "";
            b.style.boxShadow = "";
          });
          this._activeGizmoMode = id;
          btn.classList.add("active");
          btn.style.borderColor = color;
          btn.style.boxShadow = `0 0 5px ${color}40`;
          this._viewer.dispatchEvent(
            new CustomEvent("gizmo-mode", { detail: { mode: id } }),
          );
        }
      });
      this._gizmoBtns[id] = btn;
      row1.appendChild(btn);
    });
    body.appendChild(row1);

    // Separator
    const sep = document.createElement("div");
    sep.className = "smg-panel-sep";
    body.appendChild(sep);

    // — Row 2: Off / Wire / Snap —
    const row2 = document.createElement("div");
    row2.className = "smg-panel-btn-row";

    const tools = [
      {
        id: "off",
        label: "Off",
        color: "#6b7280",
        svg: `<svg viewBox="0 0 14 14"><line x1="3" y1="3" x2="11" y2="11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><line x1="11" y1="3" x2="3" y2="11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
      },
      {
        id: "wireframe",
        label: "Wire",
        color: "#f39c12",
        svg: `<svg viewBox="0 0 14 14"><polygon points="7,2 12,5.5 12,10.5 7,12 2,10.5 2,5.5" fill="none" stroke="currentColor" stroke-width="1.2"/><line x1="7" y1="2" x2="7" y2="12" stroke="currentColor" stroke-width="0.8" opacity="0.5"/><line x1="2" y1="5.5" x2="12" y2="5.5" stroke="currentColor" stroke-width="0.8" opacity="0.5"/></svg>`,
      },
      {
        id: "snap",
        label: "Snap",
        color: "#6b7280",
        svg: `<svg viewBox="0 0 14 14"><circle cx="7" cy="7" r="2" fill="currentColor" opacity="0.6"/><line x1="7" y1="1" x2="7" y2="5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><line x1="7" y1="9" x2="7" y2="13" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><line x1="1" y1="7" x2="5" y2="7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><line x1="9" y1="7" x2="13" y2="7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`,
      },
    ];

    tools.forEach(({ id, label, color, svg }) => {
      const btn = document.createElement("button");
      btn.className = "smg-plane-btn";
      btn.title = label;
      btn.style.color = color;
      btn.innerHTML = `${svg}<span class="smg-plane-btn-label">${label}</span>`;

      if (id === "snap" && this._options.snapMode !== "off") {
        const snapColor =
          this._options.snapMode === "middle" ? "#e67e22" : "#9b59b6";
        btn.classList.add("active");
        btn.style.color = snapColor;
        btn.style.borderColor = snapColor;
        btn.style.boxShadow = `0 0 5px ${snapColor}40`;
        const labelEl = btn.querySelector(".smg-plane-btn-label");
        if (labelEl)
          labelEl.textContent =
            this._options.snapMode === "middle" ? "0.5" : "1";
      }

      btn.addEventListener("click", () => {
        if (id === "off") {
          this._activeGizmoMode = null;
          Object.values(this._gizmoBtns).forEach((b) => {
            b.classList.remove("active");
            b.style.borderColor = "";
            b.style.boxShadow = "";
          });
          this._viewer.dispatchEvent(
            new CustomEvent("gizmo-mode", { detail: { mode: null } }),
          );
        } else if (id === "wireframe") {
          this._wireframeOn = !this._wireframeOn;
          btn.classList.toggle("active", this._wireframeOn);
          btn.style.borderColor = this._wireframeOn ? color : "";
          btn.style.boxShadow = this._wireframeOn ? `0 0 5px ${color}40` : "";
          this._viewer.dispatchEvent(
            new CustomEvent("tool-toggle", {
              detail: { tool: "wireframe", active: this._wireframeOn },
            }),
          );
        } else if (id === "snap") {
          const newMode = this.cycleSnapMode();
          const isActive = newMode !== "off";
          const snapColors = {
            off: "#6b7280",
            intersection: "#9b59b6",
            middle: "#e67e22",
          };
          const snapLabels = { off: "Snap", intersection: "1", middle: "0.5" };
          const snapColor = snapColors[newMode];
          btn.classList.toggle("active", isActive);
          btn.style.color = snapColor;
          btn.style.borderColor = isActive ? snapColor : "";
          btn.style.boxShadow = isActive ? `0 0 5px ${snapColor}40` : "";
          const labelEl = btn.querySelector(".smg-plane-btn-label");
          if (labelEl) {
            labelEl.textContent = snapLabels[newMode];
          }
          this._viewer.dispatchEvent(
            new CustomEvent("tool-toggle", {
              detail: { tool: "snap", active: isActive, mode: newMode },
            }),
          );
        }
      });
      this._toolBtns[id] = btn;
      row2.appendChild(btn);
    });
    body.appendChild(row2);

    wrapper.appendChild(toggle);
    wrapper.appendChild(body);
    this._panelStackEl.appendChild(wrapper);
  }

  _updatePlaneGrids() {
    const scene = this._viewer.scene;
    if (!scene) return;

    const { gridSize, gridDivisions } = this._options;

    // Cleanup helper
    const removePlane = (key) => {
      if (this._planeGrids[key]) {
        scene.remove(this._planeGrids[key]);
        this._planeGrids[key].traverse((c) => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) c.material.dispose();
        });
        this._planeGrids[key] = null;
      }
    };

    // XZ (ground) — handled by _replaceGrid, just toggle visibility
    if (this._customGrid) {
      this._customGrid.visible = this._planeEnabled.xz;
    }
    this._syncDotsVisibility();

    // XY plane (vertical, faces camera from front)
    removePlane("xy");
    if (this._planeEnabled.xy) {
      const g = new THREE.GridHelper(
        gridSize,
        gridDivisions,
        0x2d3a5a,
        0x1e2636,
      );
      g.material.transparent = true;
      g.material.opacity = 0.35;
      g.rotation.x = Math.PI / 2;
      g.name = "__smg_plane_xy";
      const group = new THREE.Group();
      group.add(g);
      // Major lines
      const mDiv = Math.max(Math.floor(gridDivisions / 5), 1);
      const mg = new THREE.GridHelper(gridSize, mDiv, 0x4a5568, 0x4a5568);
      mg.material.transparent = true;
      mg.material.opacity = 0.25;
      mg.rotation.x = Math.PI / 2;
      mg.position.z = 0.001;
      group.add(mg);
      // Snap dots at intersections + midpoints
      if (this._options.showDots) {
        const half = gridSize / 2;
        const step = gridSize / gridDivisions;
        const hStep = step / 2;
        // Intersection dots (full-grid)
        const intPts = [];
        for (let x = -half; x <= half + 0.001; x += step) {
          for (let z = -half; z <= half + 0.001; z += step) {
            intPts.push(x, 0.005, z);
          }
        }
        const ig = new THREE.BufferGeometry();
        ig.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(intPts, 3),
        );
        const im = new THREE.PointsMaterial({
          color: 0x9b59b6,
          size: 3,
          sizeAttenuation: false,
          transparent: true,
          opacity: 0.35,
        });
        const iDots = new THREE.Points(ig, im);
        iDots.rotation.x = Math.PI / 2;
        iDots.name = "__smg_plane_dots";
        group.add(iDots);
        // Middle dots (half-grid, excluding full-grid)
        const midPts = [];
        for (let x = -half; x <= half + 0.001; x += hStep) {
          for (let z = -half; z <= half + 0.001; z += hStep) {
            const onGX = Math.abs(Math.round(x / step) * step - x) < 0.0001;
            const onGZ = Math.abs(Math.round(z / step) * step - z) < 0.0001;
            if (onGX && onGZ) continue;
            midPts.push(x, 0.005, z);
          }
        }
        const mg2 = new THREE.BufferGeometry();
        mg2.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(midPts, 3),
        );
        const mm = new THREE.PointsMaterial({
          color: 0xe67e22,
          size: 2.5,
          sizeAttenuation: false,
          transparent: true,
          opacity: 0.25,
        });
        const mDots = new THREE.Points(mg2, mm);
        mDots.rotation.x = Math.PI / 2;
        mDots.name = "__smg_plane_dots_mid";
        group.add(mDots);
      }
      scene.add(group);
      group.position.copy(this._gridOrigin);
      this._planeGrids.xy = group;
    }

    // YZ plane (vertical, faces camera from side)
    removePlane("yz");
    if (this._planeEnabled.yz) {
      const g = new THREE.GridHelper(
        gridSize,
        gridDivisions,
        0x2d3a5a,
        0x1e2636,
      );
      g.material.transparent = true;
      g.material.opacity = 0.35;
      g.rotation.z = Math.PI / 2;
      g.name = "__smg_plane_yz";
      const group = new THREE.Group();
      group.add(g);
      const mDiv = Math.max(Math.floor(gridDivisions / 5), 1);
      const mg = new THREE.GridHelper(gridSize, mDiv, 0x4a5568, 0x4a5568);
      mg.material.transparent = true;
      mg.material.opacity = 0.25;
      mg.rotation.z = Math.PI / 2;
      mg.position.x = 0.001;
      group.add(mg);
      // Snap dots at intersections + midpoints
      if (this._options.showDots) {
        const half = gridSize / 2;
        const step = gridSize / gridDivisions;
        const hStep = step / 2;
        // Intersection dots (full-grid)
        const intPts = [];
        for (let x = -half; x <= half + 0.001; x += step) {
          for (let z = -half; z <= half + 0.001; z += step) {
            intPts.push(x, 0.005, z);
          }
        }
        const ig = new THREE.BufferGeometry();
        ig.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(intPts, 3),
        );
        const im = new THREE.PointsMaterial({
          color: 0x9b59b6,
          size: 3,
          sizeAttenuation: false,
          transparent: true,
          opacity: 0.35,
        });
        const iDots = new THREE.Points(ig, im);
        iDots.rotation.z = Math.PI / 2;
        iDots.name = "__smg_plane_dots";
        group.add(iDots);
        // Middle dots (half-grid, excluding full-grid)
        const midPts = [];
        for (let x = -half; x <= half + 0.001; x += hStep) {
          for (let z = -half; z <= half + 0.001; z += hStep) {
            const onGX = Math.abs(Math.round(x / step) * step - x) < 0.0001;
            const onGZ = Math.abs(Math.round(z / step) * step - z) < 0.0001;
            if (onGX && onGZ) continue;
            midPts.push(x, 0.005, z);
          }
        }
        const mg2 = new THREE.BufferGeometry();
        mg2.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(midPts, 3),
        );
        const mm = new THREE.PointsMaterial({
          color: 0xe67e22,
          size: 2.5,
          sizeAttenuation: false,
          transparent: true,
          opacity: 0.25,
        });
        const mDots = new THREE.Points(mg2, mm);
        mDots.rotation.z = Math.PI / 2;
        mDots.name = "__smg_plane_dots_mid";
        group.add(mDots);
      }
      scene.add(group);
      group.position.copy(this._gridOrigin);
      this._planeGrids.yz = group;
    }

    // Refresh origin UCS (intersection planes depend on which planes are active)
    this._updateOriginUCS();
  }

  // ═══════════════════════════════════════════════════════════════
  // RENDER LOOP HOOK — sync axis widget with main camera
  // ═══════════════════════════════════════════════════════════════

  _hookRenderLoop() {
    if (!this._axisScene) return;

    const originalAnimate = this._viewer._animate.bind(this._viewer);
    const self = this;

    this._viewer._animate = function () {
      if (self._viewer._disposed) return;

      self._viewer._animationId = requestAnimationFrame(() =>
        self._viewer._animate(),
      );

      const delta = self._viewer._clock.getDelta();

      if (self._viewer._mixer) self._viewer._mixer.update(delta);
      if (self._viewer._controls) self._viewer._controls.update();

      // Main render
      self._viewer._renderer.render(self._viewer._scene, self._viewer._camera);

      // Axis widget render — sync camera rotation
      if (self._axisCamera && self._axisRenderer && !self._disposed) {
        // Mirror main camera rotation but keep fixed distance
        const mainCam = self._viewer._camera;
        const dir = new THREE.Vector3();
        mainCam.getWorldDirection(dir);
        self._axisCamera.position.copy(dir.multiplyScalar(-3.5));
        self._axisCamera.lookAt(0, 0, 0);

        self._axisRenderer.render(self._axisScene, self._axisCamera);
      }

      // Update properties panel live values (if dragging)
      if (self._propsPanelOpen && self._propsTarget) {
        self._refreshPropsInputs();
      }
    };
  }

  _refreshPropsInputs() {
    if (!this._propsPanelEl || !this._propsTarget) return;

    const obj = this._propsTarget;
    this._propsPanelEl.querySelectorAll(".smg-props-input").forEach((input) => {
      if (document.activeElement === input) return; // don't overwrite while editing
      // Check if input is in shadow DOM focus
      if (this._viewer.shadowRoot.activeElement === input) return;

      const prop = input.dataset.prop;
      const axis = input.dataset.axis;
      const isRotation = prop === "rotation";
      const toDeg = isRotation ? 180 / Math.PI : 1;
      input.value = (obj[prop][axis] * toDeg).toFixed(3);
    });
  }

  // ─── Animation Transport Methods ──────────────────────────────

  _getAnimClip() {
    const anims = this._viewer.animations || [];
    const idx = parseInt(this._animClipSel.value, 10);
    return anims[idx] || null;
  }

  _animUpdateTime(t, dur) {
    if (this._animTimeEl) {
      this._animTimeEl.textContent = `${t.toFixed(2)} / ${dur.toFixed(2)}`;
    }
  }

  _populateAnimClips() {
    const anims = this._viewer.animations || [];
    this._animClipSel.innerHTML = "";
    anims.forEach((clip, i) => {
      const opt = document.createElement("option");
      opt.value = i;
      opt.textContent = clip.name || `Clip ${i}`;
      this._animClipSel.appendChild(opt);
    });
    if (anims.length > 0) {
      this._animScrub.max = anims[0].duration || 1;
      this._animScrub.value = 0;
      this._animUpdateTime(0, anims[0].duration || 0);
    }
  }

  _playAnim() {
    if (this._animAction?.paused) {
      this._animAction.paused = false;
      this._animPlaying = true;
      this._animBtnPlay.style.display = "none";
      this._animBtnPause.style.display = "";
      this._animBtnPause.classList.add("active");
      return;
    }
    const clip = this._getAnimClip();
    const mixer = this._viewer.mixer;
    if (!clip || !mixer) return;
    if (this._animAction) this._animAction.stop();
    const loopMap = {
      repeat: THREE.LoopRepeat,
      once: THREE.LoopOnce,
      pingpong: THREE.LoopPingPong,
    };
    const action = mixer.clipAction(clip);
    action.loop = loopMap[this._animLoopSel.value] || THREE.LoopRepeat;
    action.timeScale = parseFloat(this._animSpeedSel.value) || 1;
    if (this._animLoopSel.value === "once") action.clampWhenFinished = true;
    action.reset().play();
    this._animAction = action;
    this._animPlaying = true;
    this._animBtnPlay.style.display = "none";
    this._animBtnPause.style.display = "";
    this._animBtnPause.classList.add("active");
    this._animScrub.max = clip.duration;
  }

  _pauseAnim() {
    if (this._animAction) this._animAction.paused = true;
    this._animPlaying = false;
    this._animBtnPause.style.display = "none";
    this._animBtnPlay.style.display = "";
    this._animBtnPause.classList.remove("active");
    this._animBtnPlay.classList.add("active");
  }

  _stopAnim() {
    if (this._animAction) this._animAction.stop();
    this._animAction = null;
    this._animPlaying = false;
    this._animBtnPause.style.display = "none";
    this._animBtnPlay.style.display = "";
    this._animBtnPlay.classList.remove("active");
    this._animBtnPause.classList.remove("active");
    this._animScrub.value = 0;
    const clip = this._getAnimClip();
    this._animUpdateTime(0, clip?.duration || 0);
  }

  _resetAnim() {
    if (this._animAction) {
      this._animAction.reset();
      if (!this._animPlaying) this._animAction.stop();
    }
    this._animScrub.value = 0;
    const clip = this._getAnimClip();
    this._animUpdateTime(0, clip?.duration || 0);
  }

  _tickAnimTransport() {
    requestAnimationFrame(() => this._tickAnimTransport());
    if (this._animScrubbing || !this._animAction || !this._animPlaying) return;
    const clip = this._getAnimClip();
    if (!clip) return;
    const t = this._animAction.time % clip.duration;
    this._animScrub.value = t;
    this._animUpdateTime(t, clip.duration);
  }

  // ═══════════════════════════════════════════════════════════════
  // SKELETON VISUALIZATION
  // ═══════════════════════════════════════════════════════════════

  /** Traverse loaded model to find SkinnedMesh → extract skeleton + bones */
  _detectSkeleton(root) {
    // Dispose previous helper
    this._disposeSkeletonHelper();
    this._skelBones = [];
    this._skelSelectedBone = null;

    if (!root) {
      this._updateSkelCount();
      return;
    }

    const bones = [];
    root.traverse((obj) => {
      if (obj.isBone) bones.push(obj);
    });

    // Deduplicate (same bone may appear in multiple traversals)
    const seen = new Set();
    this._skelBones = bones.filter((b) => {
      if (seen.has(b.uuid)) return false;
      seen.add(b.uuid);
      return true;
    });

    // Find first SkinnedMesh for SkeletonHelper
    let skinnedMesh = null;
    root.traverse((obj) => {
      if (!skinnedMesh && obj.isSkinnedMesh) skinnedMesh = obj;
    });
    this._skelSkinnedMesh = skinnedMesh;

    this._updateSkelCount();
    this._buildBoneList();
  }

  _updateSkelCount() {
    if (this._skelCountEl) {
      const n = this._skelBones.length;
      this._skelCountEl.textContent = n > 0 ? `${n} bones` : "";
    }
  }

  /** Toggle skeleton axis + pivot visualization on each bone */
  _toggleSkeletonHelper(show) {
    const scene = this._viewer.scene;
    if (!scene) return;

    if (show) {
      if (this._skelHelper) return; // already shown
      const target = this._skelSkinnedMesh || this._viewer.model;
      if (!target) return;

      // SkeletonHelper — bone connection lines
      const helper = new THREE.SkeletonHelper(target);
      helper.name = "__smg_skelHelper";
      helper.raycast = () => {};
      scene.add(helper);
      this._skelHelper = helper;

      // Axis + pivot on each bone
      this._skelAxisHelpers = [];
      const avgLen = this._avgBoneLength();
      const axSize = Math.max(avgLen * 0.3, 0.02);
      const pivotGeo = new THREE.SphereGeometry(axSize * 0.35, 6, 6);
      const pivotMat = new THREE.MeshBasicMaterial({
        color: 0x3ecfcf,
        depthTest: false,
        transparent: true,
        opacity: 0.7,
      });

      for (const bone of this._skelBones) {
        // Axis helper (RGB = XYZ)
        const axes = new THREE.AxesHelper(axSize);
        axes.name = "__smg_boneAxis";
        axes.raycast = () => {};
        axes.renderOrder = 999;
        axes.material.depthTest = false;
        bone.add(axes);
        this._skelAxisHelpers.push(axes);

        // Pivot sphere (clickable for bone selection)
        const pivot = new THREE.Mesh(pivotGeo, pivotMat);
        pivot.name = "__smg_bonePivot";
        pivot.renderOrder = 999;
        bone.add(pivot);
        this._skelAxisHelpers.push(pivot);
      }
    } else {
      this._disposeSkeletonHelper();
    }
  }

  /** Average bone length for sizing axis helpers proportionally */
  _avgBoneLength() {
    if (this._skelBones.length < 2) return 0.1;
    let total = 0,
      count = 0;
    const wp = new THREE.Vector3(),
      wc = new THREE.Vector3();
    for (const bone of this._skelBones) {
      if (!bone.parent?.isBone) continue;
      bone.getWorldPosition(wc);
      bone.parent.getWorldPosition(wp);
      total += wc.distanceTo(wp);
      count++;
    }
    return count > 0 ? total / count : 0.1;
  }

  _disposeSkeletonHelper() {
    // Remove axis + pivot helpers from bones
    if (this._skelAxisHelpers) {
      for (const h of this._skelAxisHelpers) {
        h.parent?.remove(h);
        h.geometry?.dispose();
        if (h.material?.dispose) h.material.dispose();
      }
      this._skelAxisHelpers = null;
    }
    // Remove SkeletonHelper
    if (this._skelHelper) {
      this._skelHelper.parent?.remove(this._skelHelper);
      this._skelHelper.geometry?.dispose();
      this._skelHelper.material?.dispose();
      this._skelHelper = null;
    }
  }

  /** Build the bone list UI in the skeleton panel */
  _buildBoneList() {
    if (!this._skelBoneListEl) return;
    this._skelBoneListEl.innerHTML = "";

    if (this._skelBones.length === 0) {
      this._skelBoneListEl.innerHTML =
        '<div class="smg-skel-empty">No skeleton detected</div>';
      return;
    }

    // Build a flat list ordered by hierarchy depth
    const sorted = [...this._skelBones].sort((a, b) => {
      const da = this._boneDepth(a);
      const db = this._boneDepth(b);
      return da - db || a.name.localeCompare(b.name);
    });

    sorted.forEach((bone, i) => {
      const depth = this._boneDepth(bone);
      const row = document.createElement("div");
      row.className = "smg-skel-bone";
      row.style.paddingLeft = `${4 + depth * 8}px`;
      row.dataset.uuid = bone.uuid;

      if (this._skelSelectedBone === bone) row.classList.add("selected");

      const icon = document.createElement("span");
      icon.className = "smg-skel-bone-icon";
      icon.textContent = "♦";

      const name = document.createElement("span");
      name.className = "smg-skel-bone-name";
      name.textContent = bone.name || `Bone_${i}`;
      name.title = bone.name || `Bone_${i}`;

      const idx = document.createElement("span");
      idx.className = "smg-skel-bone-idx";
      idx.textContent = i;

      row.append(icon, name, idx);

      row.addEventListener("click", () => {
        this._selectBone(bone);
      });

      this._skelBoneListEl.appendChild(row);
    });
  }

  /** Get depth of a bone in the hierarchy */
  _boneDepth(bone) {
    let d = 0;
    let p = bone.parent;
    while (p && p.isBone) {
      d++;
      p = p.parent;
    }
    return d;
  }

  /** Select a bone → highlight in list, attach gizmo for FK rotation */
  _selectBone(bone) {
    this._skelSelectedBone = bone;

    // Update list highlight
    if (this._skelBoneListEl) {
      this._skelBoneListEl.querySelectorAll(".smg-skel-bone").forEach((row) => {
        row.classList.toggle("selected", row.dataset.uuid === bone.uuid);
      });
    }

    // Select in viewer (triggers gizmo attach in rotate mode)
    this._viewer._setSelection(bone);

    // Switch gizmo to rotate for FK posing
    if (this._gizmo) {
      this._gizmo.mode = "rotate";
      this._updateModeButtons?.();
    }
  }

  /**
   * Store pose library from skeleton JSON import.
   * Called externally after applySkeletonToScene().
   * @param {Object} allPoses - { poseName: { boneName: [qx,qy,qz,qw] } }
   * @param {string} [currentPose] - currently active pose name
   */
  setSkeletonPoses(allPoses, currentPose) {
    this._skelPoseLibrary = allPoses;
    this._skelCurrentPose = currentPose || null;

    if (!this._skelPoseSelect || !this._skelPoseRow) return;

    // Clear existing options
    this._skelPoseSelect.innerHTML = '<option value="">(bind pose)</option>';

    if (allPoses && typeof allPoses === "object") {
      const names = Object.keys(allPoses).sort();
      for (const name of names) {
        const opt = document.createElement("option");
        opt.value = name;
        opt.textContent = name;
        if (name === currentPose) opt.selected = true;
        this._skelPoseSelect.appendChild(opt);
      }
      this._skelPoseRow.style.display = names.length > 0 ? "" : "none";
      // Auto-generate animation clips from poses
      if (names.length > 0 && this._skelBones.length > 0) {
        this.generatePoseAnimations();
      }
    } else {
      this._skelPoseRow.style.display = "none";
    }
  }

  /**
   * Apply a named pose to the current skeleton.
   * MakeHuman format: each entry is { boneName: [qx,qy,qz,qw] } applied to bone.parent.
   * @param {string|null} poseName - pose name, or null for bind pose
   */
  _applySkeletonPose(poseName) {
    if (this._skelBones.length === 0) return;

    const boneByName = new Map();
    this._skelBones.forEach((b) => boneByName.set(b.name, b));

    if (!poseName) {
      // Reset to bind pose — identity quaternion for all bones
      this._skelBones.forEach((bone) => {
        if (bone.isBone) {
          bone.quaternion.set(0, 0, 0, 1);
        }
      });
      this._skelCurrentPose = null;
      console.log("[Pose] Reset to bind pose");
    } else {
      const poseData = this._skelPoseLibrary?.[poseName];
      if (!poseData) {
        console.warn("[Pose] Pose not found:", poseName);
        return;
      }

      // First reset to bind pose
      this._skelBones.forEach((bone) => {
        if (bone.isBone) {
          bone.quaternion.set(0, 0, 0, 1);
        }
      });

      // Apply MakeHuman pose: quaternion goes to bone.parent
      let applied = 0;
      for (const [boneName, quat] of Object.entries(poseData)) {
        const bone = boneByName.get(boneName);
        if (bone && bone.parent && bone.parent.isBone) {
          bone.parent.quaternion.set(quat[0], quat[1], quat[2], quat[3]);
          applied++;
        }
      }
      this._skelCurrentPose = poseName;
      console.log(`[Pose] Applied "${poseName}": ${applied} bones`);
    }

    // Update skeleton helper if visible
    if (this._skelHelper) {
      this._skelHelper.update();
    }
  }

  /**
   * Generate Three.js AnimationClips from pose library and register them
   * on the viewer so they appear in the animation panel.
   * Each pose → 1-second clip (bind→pose). Plus a combined "All Poses" sequence.
   */
  generatePoseAnimations() {
    if (!this._skelPoseLibrary || this._skelBones.length === 0 || !this._viewer)
      return;

    const poseNames = Object.keys(this._skelPoseLibrary).sort();
    if (poseNames.length === 0) return;

    // Build bone name → parent bone name map (MakeHuman applies to parent)
    const boneByName = new Map();
    this._skelBones.forEach((b) => boneByName.set(b.name, b));

    // Collect all parent bone names that are actually targeted by poses
    // pose format: { boneName: [qx,qy,qz,qw] } → applied to bone.parent
    const parentNameForBone = new Map();
    for (const poseName of poseNames) {
      for (const boneName of Object.keys(this._skelPoseLibrary[poseName])) {
        if (parentNameForBone.has(boneName)) continue;
        const bone = boneByName.get(boneName);
        if (bone?.parent?.isBone) {
          parentNameForBone.set(boneName, bone.parent.name);
        }
      }
    }

    const identity = [0, 0, 0, 1]; // identity quaternion
    const clips = [];

    // ── Individual pose clips: bind → pose over 1 second ──
    for (const poseName of poseNames) {
      const poseData = this._skelPoseLibrary[poseName];
      const tracks = [];

      for (const [boneName, quat] of Object.entries(poseData)) {
        const parentName = parentNameForBone.get(boneName);
        if (!parentName) continue;

        tracks.push(
          new THREE.QuaternionKeyframeTrack(
            `${parentName}.quaternion`,
            [0, 1],
            [...identity, quat[0], quat[1], quat[2], quat[3]],
          ),
        );
      }

      if (tracks.length > 0) {
        clips.push(new THREE.AnimationClip(`pose:${poseName}`, 1, tracks));
      }
    }

    // ── Combined "All Poses" sequence clip ──
    // Each pose holds ~1.5s, with 0.5s transition between them
    const holdTime = 1.5;
    const transTime = 0.5;
    const stepTime = holdTime + transTime;
    const totalDuration = poseNames.length * stepTime;

    // Gather all unique parent bones that appear in any pose
    const allParentBones = new Set();
    for (const poseName of poseNames) {
      for (const boneName of Object.keys(this._skelPoseLibrary[poseName])) {
        const pn = parentNameForBone.get(boneName);
        if (pn) allParentBones.add(pn);
      }
    }

    // Build per-parent-bone keyframe arrays
    const seqTracks = [];
    for (const parentBoneName of allParentBones) {
      const times = [0];
      const values = [...identity]; // start at bind pose

      for (let i = 0; i < poseNames.length; i++) {
        const poseData = this._skelPoseLibrary[poseNames[i]];
        const tStart = i * stepTime + transTime; // arrival at pose
        const tEnd = tStart + holdTime; // end of hold

        // Find the quaternion for this parent bone in this pose
        let quat = identity;
        for (const [boneName, q] of Object.entries(poseData)) {
          if (parentNameForBone.get(boneName) === parentBoneName) {
            quat = q;
            break;
          }
        }

        times.push(tStart, tEnd);
        values.push(quat[0], quat[1], quat[2], quat[3]);
        values.push(quat[0], quat[1], quat[2], quat[3]);
      }

      seqTracks.push(
        new THREE.QuaternionKeyframeTrack(
          `${parentBoneName}.quaternion`,
          times,
          values,
        ),
      );
    }

    if (seqTracks.length > 0) {
      clips.unshift(
        new THREE.AnimationClip(
          "All Poses (sequence)",
          totalDuration,
          seqTracks,
        ),
      );
    }

    // ── Register clips with the viewer ──
    if (!this._viewer._animations) this._viewer._animations = [];
    // Remove any previously generated pose clips
    this._viewer._animations = this._viewer._animations.filter(
      (c) => !c.name.startsWith("pose:") && c.name !== "All Poses (sequence)",
    );
    this._viewer._animations.push(...clips);

    // Ensure mixer exists for SkinnedMesh
    if (!this._viewer._mixer && this._viewer.model) {
      this._viewer._mixer = new THREE.AnimationMixer(this._viewer.model);
    }

    // Refresh animation panel dropdown
    this._populateAnimClips();

    console.log(
      `[Pose→Anim] Generated ${clips.length} animation clips (${poseNames.length} poses + 1 sequence)`,
    );
    return clips.length;
  }

  // ─── Style Injection ─────────────────────────────────────────

  _injectStyles() {
    const style = document.createElement("style");
    style.textContent = GIZMO_UI_STYLES;
    this._viewer.shadowRoot.appendChild(style);
  }
}

export { SmartGizmoUI, AXIS_COLORS, AXIS_VIEWS, UNIT_DEFS };
