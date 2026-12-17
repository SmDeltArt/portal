/**
 * SmΔrt Model Viewer v1.0
 * Custom web component for 3D model viewing (GLB/GLTF)
 *
 * Usage (simple — any SPA):
 *   <smart-model-viewer src="model.glb" camera-controls auto-rotate></smart-model-viewer>
 *
 * Usage (advanced — Smart 3D Coding):
 *   const viewer = document.querySelector('smart-model-viewer');
 *   viewer.scene / viewer.camera / viewer.renderer / viewer.controls
 *   viewer.loadModel(url) / viewer.selectByUuid(uuid) / viewer.screenshot()
 *
 * Requires importmap:
 *   { "imports": { "three": "https://esm.sh/three@0.160.0", "three/addons/": "https://esm.sh/three@0.160.0/examples/jsm/" } }
 *
 * @author SmΔrt Collection
 * @version 1.0.0
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { MTLLoader } from "three/addons/loaders/MTLLoader.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { PLYLoader } from "three/addons/loaders/PLYLoader.js";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";

// ─── Lighting Presets ────────────────────────────────────────────
const LIGHT_PRESETS = {
  neutral: {
    ambient: { color: 0xffffff, intensity: 0.6 },
    directional: [
      { color: 0xffffff, intensity: 2.0, position: [5, 10, 7], shadow: true },
      { color: 0xb0c4de, intensity: 0.8, position: [-5, 5, -5], shadow: false },
    ],
  },
  studio: {
    ambient: { color: 0xffffff, intensity: 0.3 },
    directional: [
      { color: 0xffffff, intensity: 1.2, position: [3, 8, 5], shadow: true },
      { color: 0xffd4a6, intensity: 0.6, position: [-4, 6, -3], shadow: false },
      { color: 0xa6c8ff, intensity: 0.3, position: [0, 2, -8], shadow: false },
    ],
  },
  outdoor: {
    ambient: { color: 0x87ceeb, intensity: 0.5 },
    directional: [
      { color: 0xfffbe6, intensity: 1.4, position: [10, 15, 5], shadow: true },
      {
        color: 0x87ceeb,
        intensity: 0.3,
        position: [-5, 8, -10],
        shadow: false,
      },
    ],
  },
  dark: {
    ambient: { color: 0x1a1a2e, intensity: 0.2 },
    directional: [
      { color: 0x6d9eeb, intensity: 0.6, position: [3, 6, 4], shadow: true },
      { color: 0x4a5568, intensity: 0.2, position: [-3, 4, -4], shadow: false },
    ],
  },
};

// ─── Shadow DOM Styles ───────────────────────────────────────────
const VIEWER_STYLES = `
    :host {
        display: block;
        position: relative;
        width: 100%;
        height: 300px;
        overflow: hidden;
        background: var(--smv-background, transparent);
        border-radius: var(--smv-border-radius, 0);
    }

    canvas {
        display: block;
        width: 100% !important;
        height: 100% !important;
        outline: none;
    }

    /* Loading overlay */
    .smv-loading {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        background: rgba(21, 22, 32, 0.9);
        z-index: 10;
        transition: opacity 0.3s ease;
    }
    .smv-loading.hidden {
        opacity: 0;
        pointer-events: none;
    }
    .smv-loading-spinner {
        width: 40px;
        height: 40px;
        border: 3px solid rgba(109, 158, 235, 0.2);
        border-top-color: #6d9eeb;
        border-radius: 50%;
        animation: smv-spin 0.8s linear infinite;
    }
    .smv-loading-text {
        margin-top: 12px;
        font-family: 'Segoe UI', system-ui, sans-serif;
        font-size: 13px;
        color: #8899aa;
    }
    .smv-loading-bar {
        width: 60%;
        max-width: 200px;
        height: 3px;
        background: rgba(109, 158, 235, 0.15);
        border-radius: 2px;
        margin-top: 8px;
        overflow: hidden;
    }
    .smv-loading-fill {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #6d9eeb, #5a87d6);
        border-radius: 2px;
        transition: width 0.2s ease;
    }

    /* Poster overlay */
    .smv-poster {
        position: absolute;
        inset: 0;
        background-size: cover;
        background-position: center;
        z-index: 5;
        cursor: pointer;
        transition: opacity 0.3s ease;
    }
    .smv-poster.hidden {
        opacity: 0;
        pointer-events: none;
    }

    /* Error state */
    .smv-error {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        background: rgba(21, 22, 32, 0.95);
        z-index: 15;
        color: #e57373;
        font-family: 'Segoe UI', system-ui, sans-serif;
        font-size: 13px;
        text-align: center;
        padding: 20px;
    }
    .smv-error.hidden { display: none; }
    .smv-error-icon { font-size: 28px; margin-bottom: 8px; }
    .smv-error-msg { color: #8899aa; margin-top: 4px; word-break: break-word; }

    /* Grid info badge */
    .smv-info {
        position: absolute;
        bottom: 8px;
        left: 8px;
        font-family: 'Segoe UI Mono', 'Fira Code', monospace;
        font-size: 10px;
        color: rgba(136, 153, 170, 0.6);
        pointer-events: none;
        z-index: 2;
    }

    @keyframes smv-spin {
        to { transform: rotate(360deg); }
    }

    /* Selection outline via CSS — fallback glow */
    :host([has-selection]) {
        /* signal to consumers */
    }

    /* Scrollbar theme (if content ever scrolls) */
    ::-webkit-scrollbar { width: 6px; }
    ::-webkit-scrollbar-track { background: #1a2332; }
    ::-webkit-scrollbar-thumb { background: #4a5568; border-radius: 3px; }
    ::-webkit-scrollbar-thumb:hover { background: #6b7280; }
`;

// ─── Web Component ───────────────────────────────────────────────
class SmartModelViewer extends HTMLElement {
  static get observedAttributes() {
    return [
      "src",
      "format",
      "camera-controls",
      "auto-rotate",
      "auto-rotate-speed",
      "shadow-intensity",
      "environment",
      "background",
      "poster",
      "show-grid",
      "show-axes",
    ];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    // ── Three.js core objects (null until init) ──
    this._scene = null;
    this._camera = null;
    this._renderer = null;
    this._controls = null;
    this._clock = new THREE.Clock();
    this._animationId = null;
    this._resizeObserver = null;

    // ── Model state ──
    this._model = null; // loaded GLTF/GLB root
    this._animations = []; // AnimationClip[]
    this._mixer = null; // AnimationMixer (if animations present)

    // ── Selection state ──
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._selectedObject = null;
    this._selectedObjects = []; // multi-selection array
    this._selectionOutlines = null; // LineSegments[] for primary selection
    this._multiOutlines = []; // { target, outlines }[] for multi-select
    this._originalMaterials = new Map();
    this._selectionTints = new Map(); // mesh → { origEmissive, origEmissiveIntensity }
    this._gizmoInteracting = false;
    this._selectionEnabled = true; // false = navigate-only (orbit/pan/zoom), no raycasting

    // ── Sub-element selection (face/vertex/edge mode) ──
    this._selectionMode = "object"; // 'object' | 'face' | 'vertex' | 'edge'
    this._selectedFaces = []; // { mesh, faceIndex, face, point, normal }
    this._selectedVertices = []; // { mesh, vertexIndex, position }
    this._selectedEdges = []; // { mesh, edgeIndices: [a,b], positions: [va,vb] }
    this._faceHighlights = []; // THREE.Mesh helpers for visual feedback
    this._vertexHighlights = []; // THREE.Points/Mesh helpers
    this._edgeHighlights = []; // THREE.Line helpers

    // ── Scene helpers ──
    this._gridHelper = null;
    this._axesHelper = null;
    this._lights = [];

    // ── Flags ──
    this._initialized = false;
    this._disposed = false;

    // ── Build Shadow DOM ──
    this._buildDOM();
  }

  // ─── Lifecycle ───────────────────────────────────────────────

  connectedCallback() {
    if (!this._initialized && !this._disposed) {
      this._initThree();
      this._initialized = true;

      // Load src if specified
      const src = this.getAttribute("src");
      if (src) {
        this.loadModel(src, this.getAttribute("format") || "auto");
      }
    }
  }

  disconnectedCallback() {
    this.dispose();
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal || !this._initialized) return;

    switch (name) {
      case "src":
        if (newVal)
          this.loadModel(newVal, this.getAttribute("format") || "auto");
        break;
      case "camera-controls":
        this._updateControls();
        break;
      case "auto-rotate":
      case "auto-rotate-speed":
        this._updateAutoRotate();
        break;
      case "shadow-intensity":
        this._updateShadowIntensity();
        break;
      case "environment":
        this._applyLightPreset(newVal || "neutral");
        break;
      case "background":
        this._updateBackground();
        break;
      case "show-grid":
        this._updateGrid();
        break;
      case "show-axes":
        this._updateAxes();
        break;
      case "poster":
        this._updatePoster();
        break;
    }
  }

  // ─── Public API (Properties) ─────────────────────────────────

  /** @returns {THREE.Scene} */
  get scene() {
    return this._scene;
  }

  /** @returns {THREE.PerspectiveCamera} */
  get camera() {
    return this._camera;
  }

  /** @returns {THREE.WebGLRenderer} */
  get renderer() {
    return this._renderer;
  }

  /** @returns {OrbitControls} */
  get controls() {
    return this._controls;
  }

  /** @returns {THREE.Object3D|null} Currently selected object (first/primary) */
  get selectedObject() {
    return this._selectedObject;
  }

  /** @returns {THREE.Object3D[]} All selected objects */
  get selectedObjects() {
    return this._selectedObjects;
  }

  /** @returns {THREE.Object3D|null} The loaded model root */
  get model() {
    return this._model;
  }

  /** @returns {THREE.Light[]} Scene lights */
  get lights() {
    return this._lights;
  }

  /** @returns {THREE.AnimationClip[]} */
  get animations() {
    return this._animations;
  }

  /** @returns {THREE.AnimationMixer|null} */
  get mixer() {
    return this._mixer;
  }

  // ─── Public API (Methods) ────────────────────────────────────

  /**
   * Load a GLB or GLTF model
   * @param {string} url - URL to the model file
   * @param {string} [format='auto'] - Force 'glb' or 'gltf', or 'auto' to detect from URL
   * @returns {Promise<{scene: THREE.Group, animations: THREE.AnimationClip[]}>}
   */
  async loadModel(url, format = "auto") {
    // Clear previous model
    this._disposeModel();
    this._showLoading();
    this._hideError();

    // Detect format from extension
    if (format === "auto") {
      const ext = url.split(".").pop().toLowerCase().split("?")[0];
      if (ext === "fbx") format = "fbx";
      else if (ext === "obj") format = "obj";
      else if (ext === "gltf") format = "gltf";
      else if (ext === "glb") format = "glb";
      else if (ext === "stl") format = "stl";
      else if (ext === "ply") format = "ply";
      else if (ext === "svg") format = "svg";
    }

    // For blob:/data: URLs or unrecognised extensions, sniff the content
    if (format === "auto") {
      format = await this._sniffFormat(url);
    }

    if (format === "fbx") {
      return this._loadFBX(url);
    }
    if (format === "obj") {
      return this._loadOBJ(url);
    }
    if (format === "stl") {
      return this._loadSTL(url);
    }
    if (format === "ply") {
      return this._loadPLY(url);
    }
    if (format === "svg") {
      return this._loadSVG(url);
    }

    const loader = new GLTFLoader();

    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          this._model = gltf.scene;
          this._animations = gltf.animations || [];

          // Add model to scene
          this._scene.add(this._model);

          // Center model and fit camera
          this.centerModel();

          // Set up animation mixer if clips exist
          if (this._animations.length > 0) {
            this._mixer = new THREE.AnimationMixer(this._model);
          }

          this._hideLoading();
          this._hidePoster();

          // Dispatch event
          this.dispatchEvent(
            new CustomEvent("model-loaded", {
              detail: {
                scene: this._model,
                animations: this._animations,
                format,
              },
              bubbles: true,
              composed: true,
            }),
          );

          resolve({ scene: this._model, animations: this._animations });
        },
        (progress) => {
          const percent =
            progress.total > 0
              ? Math.round((progress.loaded / progress.total) * 100)
              : 0;
          this._updateProgress(percent);

          this.dispatchEvent(
            new CustomEvent("model-progress", {
              detail: {
                loaded: progress.loaded,
                total: progress.total,
                percent,
              },
              bubbles: true,
              composed: true,
            }),
          );
        },
        (error) => {
          this._hideLoading();
          this._showError(`Failed to load model`, url);

          this.dispatchEvent(
            new CustomEvent("model-error", {
              detail: { error: error.message || String(error), src: url },
              bubbles: true,
              composed: true,
            }),
          );

          reject(error);
        },
      );
    });
  }

  /**
   * Sniff format from a blob:/data: URL by reading the first bytes.
   * GLB starts with magic bytes "glTF", GLTF is JSON "{", OBJ starts with "#" or "v ",
   * FBX binary starts with "Kaydara FBX Binary".
   */
  async _sniffFormat(url) {
    try {
      const resp = await fetch(url);
      const buf = await resp.arrayBuffer();
      const head = new Uint8Array(buf, 0, Math.min(buf.byteLength, 256));

      // GLB magic: 0x46546C67 = "glTF"
      if (
        head.length >= 4 &&
        head[0] === 0x67 &&
        head[1] === 0x6c &&
        head[2] === 0x54 &&
        head[3] === 0x46
      ) {
        return "glb";
      }

      // FBX binary magic: "Kaydara FBX Binary"
      const fbxMagic = "Kaydara FBX Binary";
      const headStr = new TextDecoder().decode(head);
      if (headStr.startsWith(fbxMagic)) {
        return "fbx";
      }

      // OBJ: starts with # comment, "v " vertex, "vn", "vt", "f ", "o ", "g ", "mtllib", "usemtl"
      const trimmed = headStr.trimStart();
      if (/^(#|v\s|vn\s|vt\s|f\s|o\s|g\s|mtllib\s|usemtl\s)/m.test(trimmed)) {
        return "obj";
      }

      // GLTF JSON: starts with "{"
      if (trimmed.startsWith("{")) {
        return "gltf";
      }
    } catch {
      // Fetch failed — fall back to GLB and let its loader report the real error
    }
    return "glb";
  }

  async _loadFBX(url) {
    const loader = new FBXLoader();

    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (fbx) => {
          // Convert FBX materials (Phong/Lambert) → MeshStandardMaterial for PBR consistency
          fbx.traverse((child) => {
            if (child.isMesh && child.material) {
              const mats = Array.isArray(child.material)
                ? child.material
                : [child.material];
              const converted = mats.map((m) => {
                if (m.isMeshStandardMaterial) return m;
                const std = new THREE.MeshStandardMaterial();
                if (m.color) std.color.copy(m.color);
                if (m.map) {
                  std.map = m.map;
                  std.map.colorSpace = THREE.SRGBColorSpace;
                }
                if (m.normalMap) std.normalMap = m.normalMap;
                if (m.emissive) std.emissive.copy(m.emissive);
                if (m.emissiveMap) std.emissiveMap = m.emissiveMap;
                if (m.aoMap) std.aoMap = m.aoMap;
                if (m.alphaMap) {
                  std.alphaMap = m.alphaMap;
                  std.transparent = true;
                }
                if (m.opacity < 1) {
                  std.opacity = m.opacity;
                  std.transparent = true;
                }
                std.roughness = m.roughness !== undefined ? m.roughness : 0.7;
                std.metalness = m.metalness !== undefined ? m.metalness : 0.0;
                std.side = m.side;
                std.name = m.name || "FBX Material";
                m.dispose();
                return std;
              });
              child.material =
                converted.length === 1 ? converted[0] : converted;
              // Ensure UV2 for aoMap
              if (
                child.geometry &&
                !child.geometry.attributes.uv2 &&
                child.geometry.attributes.uv
              ) {
                child.geometry.attributes.uv2 = child.geometry.attributes.uv;
              }
            }
          });

          this._model = fbx;
          this._animations = fbx.animations || [];

          this._scene.add(this._model);
          this.centerModel();

          if (this._animations.length > 0) {
            this._mixer = new THREE.AnimationMixer(this._model);
          }

          this._hideLoading();
          this._hidePoster();

          this.dispatchEvent(
            new CustomEvent("model-loaded", {
              detail: {
                scene: this._model,
                animations: this._animations,
                format: "fbx",
              },
              bubbles: true,
              composed: true,
            }),
          );

          resolve({ scene: this._model, animations: this._animations });
        },
        (progress) => {
          const percent =
            progress.total > 0
              ? Math.round((progress.loaded / progress.total) * 100)
              : 0;
          this._updateProgress(percent);

          this.dispatchEvent(
            new CustomEvent("model-progress", {
              detail: {
                loaded: progress.loaded,
                total: progress.total,
                percent,
              },
              bubbles: true,
              composed: true,
            }),
          );
        },
        (error) => {
          this._hideLoading();
          this._showError(`Failed to load model`, url);

          this.dispatchEvent(
            new CustomEvent("model-error", {
              detail: { error: error.message || String(error), src: url },
              bubbles: true,
              composed: true,
            }),
          );

          reject(error);
        },
      );
    });
  }

  async _loadOBJ(url) {
    // Check for a companion .mtl file (same name, .mtl extension)
    const mtlUrl = url.replace(/\.obj(\?.*)?$/i, ".mtl$1");
    let materials = null;

    if (mtlUrl !== url) {
      try {
        const mtlLoader = new MTLLoader();
        // Derive base path for texture resolution
        const lastSlash = mtlUrl.lastIndexOf("/");
        if (lastSlash >= 0) {
          mtlLoader.setPath(mtlUrl.substring(0, lastSlash + 1));
        }
        const mtlFile =
          lastSlash >= 0 ? mtlUrl.substring(lastSlash + 1) : mtlUrl;
        materials = await new Promise((res, rej) =>
          mtlLoader.load(mtlFile, res, undefined, () => res(null)),
        );
        if (materials) materials.preload();
      } catch {
        materials = null; // MTL not found — proceed without
      }
    }

    const loader = new OBJLoader();
    if (materials) loader.setMaterials(materials);

    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (obj) => {
          // Collect meshes to remove (fully transparent helper/joint geometry)
          const toRemove = [];

          // Convert materials to MeshStandardMaterial for PBR consistency
          obj.traverse((child) => {
            if (child.isMesh && child.material) {
              const mats = Array.isArray(child.material)
                ? child.material
                : [child.material];

              // Skip fully transparent helper/joint meshes (MakeHuman d=0.0)
              const allInvisible = mats.every(
                (m) => m.opacity !== undefined && m.opacity <= 0.001,
              );
              if (allInvisible) {
                mats.forEach((m) => m.dispose());
                if (child.geometry) child.geometry.dispose();
                toRemove.push(child);
                return;
              }

              const converted = mats.map((m) => {
                if (m.isMeshStandardMaterial) return m;
                const std = new THREE.MeshStandardMaterial();
                if (m.color) std.color.copy(m.color);
                if (m.map) {
                  std.map = m.map;
                  std.map.colorSpace = THREE.SRGBColorSpace;
                }
                if (m.normalMap) std.normalMap = m.normalMap;
                if (m.emissive) std.emissive.copy(m.emissive);
                if (m.aoMap) std.aoMap = m.aoMap;
                if (m.alphaMap) {
                  std.alphaMap = m.alphaMap;
                  std.transparent = true;
                }
                if (m.opacity < 1) {
                  std.opacity = m.opacity;
                  std.transparent = true;
                }
                std.roughness = 0.7;
                std.metalness = 0.0;
                std.side = m.side;
                std.name = m.name || "OBJ Material";
                m.dispose();
                return std;
              });
              child.material =
                converted.length === 1 ? converted[0] : converted;
              // Compute normals if missing
              if (child.geometry && !child.geometry.attributes.normal) {
                child.geometry.computeVertexNormals();
              }
            }
          });

          // Remove invisible meshes from the scene graph
          for (const mesh of toRemove) {
            mesh.parent?.remove(mesh);
          }

          this._model = obj;
          this._animations = [];

          this._scene.add(this._model);
          this.centerModel();

          this._hideLoading();
          this._hidePoster();

          this.dispatchEvent(
            new CustomEvent("model-loaded", {
              detail: {
                scene: this._model,
                animations: [],
                format: "obj",
                url,
              },
              bubbles: true,
              composed: true,
            }),
          );

          resolve({ scene: this._model, animations: [] });
        },
        (progress) => {
          const percent =
            progress.total > 0
              ? Math.round((progress.loaded / progress.total) * 100)
              : 0;
          this._updateProgress(percent);
        },
        (error) => {
          this._hideLoading();
          this._showError("Failed to load OBJ model", url);

          this.dispatchEvent(
            new CustomEvent("model-error", {
              detail: { error: error.message || String(error), src: url },
              bubbles: true,
              composed: true,
            }),
          );

          reject(error);
        },
      );
    });
  }

  /**
   * Load OBJ with pre-loaded materials.
   * @param {string} objUrl - Blob URL or HTTP URL to the .obj file
   * @param {MaterialCreator|Map<string,THREE.Material>|null} materials
   *   - MaterialCreator from MTLLoader.parse()
   *   - OR a Map of materialName → MeshStandardMaterial (manual parsing)
   */
  async loadOBJWithMaterials(objUrl, materials) {
    if (this._model) {
      this._scene.remove(this._model);
      this._model.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach((m) => m.dispose());
        }
      });
      this._model = null;
    }
    this._showLoading();

    const loader = new OBJLoader();

    // If materials is a Map, create a MaterialCreator-compatible wrapper
    // so OBJLoader can look up materials by name during parsing
    if (materials instanceof Map) {
      const matMap = materials;
      const wrapper = {
        create(name) {
          return matMap.get(name) || new THREE.MeshStandardMaterial({ name });
        },
        preload() {},
      };
      loader.setMaterials(wrapper);
    } else if (materials) {
      loader.setMaterials(materials);
    }

    return new Promise((resolve, reject) => {
      loader.load(
        objUrl,
        (obj) => {
          // Collect meshes to remove (fully transparent helper/joint geometry)
          const toRemove = [];

          obj.traverse((child) => {
            if (child.isMesh && child.material) {
              const mats = Array.isArray(child.material)
                ? child.material
                : [child.material];

              // Skip fully transparent helper/joint meshes (MakeHuman d=0.0)
              const allInvisible = mats.every(
                (m) => m.opacity !== undefined && m.opacity <= 0.001,
              );
              if (allInvisible) {
                mats.forEach((m) => m.dispose());
                if (child.geometry) child.geometry.dispose();
                toRemove.push(child);
                return;
              }

              // Convert non-Standard materials to MeshStandardMaterial
              // (Map-based materials are already MeshStandardMaterial)
              const converted = mats.map((m) => {
                if (m.isMeshStandardMaterial) return m;
                const std = new THREE.MeshStandardMaterial();
                if (m.color) std.color.copy(m.color);
                if (m.map) {
                  std.map = m.map;
                  std.map.colorSpace = THREE.SRGBColorSpace;
                }
                if (m.normalMap) std.normalMap = m.normalMap;
                if (m.emissive) std.emissive.copy(m.emissive);
                if (m.aoMap) std.aoMap = m.aoMap;
                if (m.alphaMap) {
                  std.alphaMap = m.alphaMap;
                  std.transparent = true;
                }
                if (m.opacity < 1) {
                  std.opacity = m.opacity;
                  std.transparent = true;
                }
                std.roughness = 0.7;
                std.metalness = 0.0;
                std.side = m.side;
                std.name = m.name || "OBJ Material";
                m.dispose();
                return std;
              });
              child.material =
                converted.length === 1 ? converted[0] : converted;
              if (child.geometry && !child.geometry.attributes.normal) {
                // Only compute normals if not already present from OBJ vn data.
                // MakeHuman exports smooth per-vertex normals — recomputing on
                // unindexed BufferGeometry would overwrite them with flat normals.
                child.geometry.computeVertexNormals();
              }
            }
          });

          // Remove invisible meshes from the scene graph
          for (const mesh of toRemove) {
            mesh.parent?.remove(mesh);
          }

          this._model = obj;
          this._animations = [];
          this._scene.add(this._model);
          this.centerModel();
          this._hideLoading();
          this._hidePoster();

          this.dispatchEvent(
            new CustomEvent("model-loaded", {
              detail: { scene: this._model, animations: [], format: "obj" },
              bubbles: true,
              composed: true,
            }),
          );

          resolve({ scene: this._model, animations: [] });
        },
        (progress) => {
          const percent =
            progress.total > 0
              ? Math.round((progress.loaded / progress.total) * 100)
              : 0;
          this._updateProgress(percent);
        },
        (error) => {
          this._hideLoading();
          this._showError("Failed to load OBJ bundle", objUrl);
          reject(error);
        },
      );
    });
  }

  // ─── STL Loader ──────────────────────────────────────────────

  async _loadSTL(url) {
    const loader = new STLLoader();

    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (geometry) => {
          geometry.computeVertexNormals();

          const material = new THREE.MeshStandardMaterial({
            color: 0x8899aa,
            roughness: 0.5,
            metalness: 0.2,
          });

          // Use vertex colors if present
          if (geometry.hasAttribute("color")) {
            material.vertexColors = true;
          }

          const mesh = new THREE.Mesh(geometry, material);
          mesh.name = "STL Import";

          const group = new THREE.Group();
          group.name = "STL Model";
          group.add(mesh);

          this._model = group;
          this._animations = [];
          this._scene.add(this._model);
          this.centerModel();
          this._hideLoading();
          this._hidePoster();

          this.dispatchEvent(
            new CustomEvent("model-loaded", {
              detail: {
                scene: this._model,
                animations: [],
                format: "stl",
                url,
              },
              bubbles: true,
              composed: true,
            }),
          );

          resolve({ scene: this._model, animations: [] });
        },
        (progress) => {
          const percent =
            progress.total > 0
              ? Math.round((progress.loaded / progress.total) * 100)
              : 0;
          this._updateProgress(percent);
        },
        (error) => {
          this._hideLoading();
          this._showError("Failed to load STL model", url);
          reject(error);
        },
      );
    });
  }

  // ─── PLY Loader ──────────────────────────────────────────────

  async _loadPLY(url) {
    const loader = new PLYLoader();

    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (geometry) => {
          geometry.computeVertexNormals();

          const material = new THREE.MeshStandardMaterial({
            roughness: 0.5,
            metalness: 0.2,
          });

          // Use vertex colors if present
          if (geometry.hasAttribute("color")) {
            material.vertexColors = true;
          } else {
            material.color.set(0x8899aa);
          }

          const mesh = new THREE.Mesh(geometry, material);
          mesh.name = "PLY Import";

          const group = new THREE.Group();
          group.name = "PLY Model";
          group.add(mesh);

          this._model = group;
          this._animations = [];
          this._scene.add(this._model);
          this.centerModel();
          this._hideLoading();
          this._hidePoster();

          this.dispatchEvent(
            new CustomEvent("model-loaded", {
              detail: {
                scene: this._model,
                animations: [],
                format: "ply",
                url,
              },
              bubbles: true,
              composed: true,
            }),
          );

          resolve({ scene: this._model, animations: [] });
        },
        (progress) => {
          const percent =
            progress.total > 0
              ? Math.round((progress.loaded / progress.total) * 100)
              : 0;
          this._updateProgress(percent);
        },
        (error) => {
          this._hideLoading();
          this._showError("Failed to load PLY model", url);
          reject(error);
        },
      );
    });
  }

  // ─── SVG Loader ──────────────────────────────────────────────

  loadSVGFromText(svgText, options = {}) {
    const extrudeDepth = options.depth ?? 2;
    const gridPlane = options.gridPlane || "xz"; // "xz" | "xy" | "yz"
    const append = options.append ?? false; // true = stack, don't replace
    const groupName = options.name || "SVG Import";

    if (!append) {
      this._disposeModel();
    }
    this._showLoading();

    let data;
    try {
      const loader = new SVGLoader();
      data = loader.parse(svgText);
    } catch (err) {
      this._hideLoading();
      this._showError("Failed to parse SVG", err.message);
      throw err;
    }

    if (!data.paths || data.paths.length === 0) {
      // No vector paths (text-only / raster SVG) — import as flat image
      this._hideLoading();
      return this._loadSVGAsFlat(svgText, options);
    }

    const group = new THREE.Group();
    group.name = groupName;
    let meshCount = 0;

    data.paths.forEach((path) => {
      const fillColor = path.userData?.style?.fill;
      // Skip paths with fill="none" (stroke-only)
      if (fillColor === "none" || fillColor === undefined) return;

      const color = path.color ?? new THREE.Color(0x888888);
      const material = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.6,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });

      const shapes = SVGLoader.createShapes(path);
      shapes.forEach((shape) => {
        const geometry = new THREE.ShapeGeometry(shape);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.userData._svgShape = shape; // keep shape for later extrude/revolve
        group.add(mesh);
        meshCount++;
      });
    });

    // If no filled shapes found, try all paths (including strokes)
    if (meshCount === 0) {
      data.paths.forEach((path) => {
        const color = path.color ?? new THREE.Color(0x888888);
        const material = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.6,
          metalness: 0.1,
          side: THREE.DoubleSide,
        });
        const shapes = SVGLoader.createShapes(path);
        shapes.forEach((shape) => {
          const geometry = new THREE.ShapeGeometry(shape);
          const mesh = new THREE.Mesh(geometry, material);
          mesh.userData._svgShape = shape;
          group.add(mesh);
          meshCount++;
        });
      });
    }

    // If many paths produced no shapes (non-closed / text-heavy SVG), import as flat textured plane
    const totalPaths = data.paths.length;
    if (meshCount === 0 || (totalPaths > 4 && meshCount < totalPaths * 0.3)) {
      group.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) c.material.dispose();
      });
      this._hideLoading();
      return this._loadSVGAsFlat(svgText, options);
    }

    // SVG is authored in XY (Y-down). Rotate to match active grid plane.
    // Default SVG: X-right, Y-down → we flip Y then orient to plane.
    group.scale.set(0.1, -0.1, 0.1); // flip Y + scale ×0.1

    // Rotate to match grid plane
    if (gridPlane === "xz") {
      // Lay flat on ground (XZ) — rotate -90° around X
      group.rotation.x = -Math.PI / 2;
    } else if (gridPlane === "yz") {
      // Stand on YZ wall — rotate 90° around Y
      group.rotation.x = -Math.PI / 2;
      group.rotation.y = -Math.PI / 2;
    }
    // "xy" = default SVG orientation, no extra rotation needed

    if (append) {
      // Stack mode: add to existing scene without replacing
      this._scene.add(group);
    } else {
      this._model = group;
      this._animations = [];
      this._scene.add(this._model);
    }
    this.centerModel();
    this._hideLoading();
    this._hidePoster();

    this.dispatchEvent(
      new CustomEvent("model-loaded", {
        detail: { scene: group, animations: [], format: "svg" },
        bubbles: true,
        composed: true,
      }),
    );

    return { scene: group, animations: [], meshCount };
  }

  /**
   * Fallback: render SVG as a flat textured plane (preserves text, colors, gradients).
   * Used when SVGLoader can't extract closed shapes.
   */
  _loadSVGAsFlat(svgText, options = {}) {
    const gridPlane = options.gridPlane || "xz";
    const append = options.append ?? false;
    const groupName = options.name || "SVG Import";

    if (!append) this._disposeModel();
    this._showLoading();

    // Parse SVG dimensions from viewBox / width / height
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");
    const svgEl = doc.querySelector("svg");
    let w = 300,
      h = 150;
    const vb = svgEl?.getAttribute("viewBox");
    if (vb) {
      const p = vb
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      if (p.length >= 4) {
        w = p[2];
        h = p[3];
      }
    }
    const ew = parseFloat(svgEl?.getAttribute("width"));
    const eh = parseFloat(svgEl?.getAttribute("height"));
    if (ew > 0) w = ew;
    if (eh > 0) h = eh;

    const aspect = w / h;
    const baseH = 10;
    const baseW = baseH * aspect;

    return new Promise((resolve, reject) => {
      // Render SVG to canvas
      const maxRes = 2048;
      const canvas = document.createElement("canvas");
      if (aspect >= 1) {
        canvas.width = maxRes;
        canvas.height = Math.round(maxRes / aspect);
      } else {
        canvas.height = maxRes;
        canvas.width = Math.round(maxRes * aspect);
      }
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const img = new Image();
      const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);

      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;

        const geometry = new THREE.PlaneGeometry(baseW, baseH);
        const material = new THREE.MeshStandardMaterial({
          map: texture,
          side: THREE.DoubleSide,
          roughness: 0.8,
          metalness: 0.0,
        });

        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = groupName;

        // Orient to grid plane + scale ×0.1
        const s = 0.1;
        if (gridPlane === "xz") {
          mesh.rotation.x = -Math.PI / 2;
        } else if (gridPlane === "yz") {
          mesh.rotation.y = Math.PI / 2;
        }
        mesh.scale.set(s, s, s);

        if (append) {
          this._scene.add(mesh);
        } else {
          this._model = mesh;
          this._animations = [];
          this._scene.add(this._model);
        }
        this.centerModel();
        this._hideLoading();
        this._hidePoster();

        this.dispatchEvent(
          new CustomEvent("model-loaded", {
            detail: { scene: mesh, animations: [], format: "svg-flat" },
            bubbles: true,
            composed: true,
          }),
        );

        resolve({ scene: mesh, animations: [], meshCount: 1, flat: true });
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        this._hideLoading();
        reject(new Error("Failed to render SVG to canvas"));
      };

      img.src = url;
    });
  }

  async _loadSVG(url) {
    this._showLoading();
    try {
      const response = await fetch(url);
      const svgText = await response.text();
      return this.loadSVGFromText(svgText);
    } catch (error) {
      this._hideLoading();
      this._showError("Failed to load SVG", url);
      throw error;
    }
  }

  /**
   * Center model in view and fit camera
   */
  centerModel() {
    if (!this._model) return;

    const box = new THREE.Box3().setFromObject(this._model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    // Move model so its center is at origin
    this._model.position.sub(center);

    // Fit camera
    const maxDim = Math.max(size.x, size.y, size.z);
    const fov = this._camera.fov * (Math.PI / 180);
    let cameraZ = maxDim / 2 / Math.tan(fov / 2);
    cameraZ *= 1.5; // padding

    this._camera.position.set(cameraZ * 0.8, cameraZ * 0.6, cameraZ);
    this._camera.lookAt(0, 0, 0);
    this._camera.near = maxDim * 0.01;
    this._camera.far = maxDim * 100;
    this._camera.updateProjectionMatrix();

    if (this._controls) {
      this._controls.target.set(0, 0, 0);
      this._controls.update();
    }

    // Scale grid to model
    this._updateGridScale(maxDim);
  }

  /**
   * Select an object by UUID
   * @param {string} uuid
   */
  selectByUuid(uuid) {
    if (!this._scene) return;

    let target = null;
    this._scene.traverse((obj) => {
      if (obj.uuid === uuid) target = obj;
    });

    if (target) {
      this._setSelection(target);
    }
  }

  /**
   * Toggle object in/out of multi-selection by UUID (shift-style)
   * @param {string} uuid
   */
  toggleSelectionByUuid(uuid) {
    if (!this._scene) return;
    let target = null;
    this._scene.traverse((obj) => {
      if (obj.uuid === uuid) target = obj;
    });
    if (target) {
      this._toggleSelection(target);
    }
  }

  /** Get the center point of all selected objects */
  getSelectionCenter() {
    if (this._selectedObjects.length === 0) return new THREE.Vector3();
    const center = new THREE.Vector3();
    const box = new THREE.Box3();
    this._selectedObjects.forEach((obj) => {
      const b = new THREE.Box3().setFromObject(obj);
      box.union(b);
    });
    box.getCenter(center);
    return center;
  }

  /**
   * Clear selection
   */
  clearSelection() {
    this._clearSelection();
  }

  /**
   * Capture current view as PNG data URL
   * @returns {string} data URL
   */
  screenshot() {
    if (!this._renderer) return "";
    this._renderer.render(this._scene, this._camera);
    return this._renderer.domElement.toDataURL("image/png");
  }

  /**
   * Play a named animation clip
   * @param {string} name - clip name (or index)
   * @param {object} [options] - { loop, timeScale, clampWhenFinished }
   */
  playAnimation(name, options = {}) {
    if (!this._mixer || this._animations.length === 0) return null;

    const clip =
      typeof name === "number"
        ? this._animations[name]
        : THREE.AnimationClip.findByName(this._animations, name);

    if (!clip) return null;

    const action = this._mixer.clipAction(clip);
    action.loop = options.loop !== undefined ? options.loop : THREE.LoopRepeat;
    if (options.timeScale) action.timeScale = options.timeScale;
    if (options.clampWhenFinished) action.clampWhenFinished = true;
    action.play();
    return action;
  }

  /**
   * Stop all animations
   */
  stopAnimations() {
    if (this._mixer) this._mixer.stopAllAction();
  }

  /**
   * Set camera to a preset view
   * @param {'front'|'back'|'top'|'bottom'|'left'|'right'|'perspective'} view
   */
  setCameraView(view) {
    if (!this._camera || !this._model) return;

    const box = new THREE.Box3().setFromObject(this._model);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const dist = maxDim * 2;

    const positions = {
      front: [0, 0, dist],
      back: [0, 0, -dist],
      top: [0, dist, 0.01],
      bottom: [0, -dist, 0.01],
      left: [-dist, 0, 0],
      right: [dist, 0, 0],
      perspective: [dist * 0.7, dist * 0.5, dist * 0.7],
    };

    const pos = positions[view] || positions.perspective;
    this._camera.position.set(pos[0], pos[1], pos[2]);
    this._camera.lookAt(0, 0, 0);

    if (this._controls) {
      this._controls.target.set(0, 0, 0);
      this._controls.update();
    }
  }

  /**
   * Clean up Three.js resources
   */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    // Stop render loop
    if (this._animationId) {
      cancelAnimationFrame(this._animationId);
      this._animationId = null;
    }

    // Disconnect resize observer
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }

    // Dispose model
    this._disposeModel();

    // Dispose helpers
    if (this._gridHelper) {
      this._scene.remove(this._gridHelper);
      this._gridHelper.dispose();
    }
    if (this._axesHelper) {
      this._scene.remove(this._axesHelper);
      this._axesHelper.dispose();
    }

    // Dispose selection outlines
    this._removeEdgeOutlines(this._selectionOutlines);
    if (this._multiOutlines) {
      for (const entry of this._multiOutlines) {
        this._removeEdgeOutlines(entry.outlines);
      }
    }

    // Dispose lights
    this._lights.forEach((l) => {
      this._scene.remove(l);
      if (l.dispose) l.dispose();
    });
    this._lights = [];

    // Dispose controls
    if (this._controls) this._controls.dispose();

    // Dispose renderer
    if (this._renderer) {
      this._renderer.dispose();
      this._renderer.forceContextLoss();
    }

    // Remove event listeners
    this._removeEventListeners();
  }

  // ─── Internal: DOM Setup ─────────────────────────────────────

  _buildDOM() {
    const style = document.createElement("style");
    style.textContent = VIEWER_STYLES;

    // Canvas will be created by Three.js renderer
    this._container = document.createElement("div");
    this._container.style.cssText = "position:absolute;inset:0;";

    // Loading overlay
    this._loadingEl = document.createElement("div");
    this._loadingEl.className = "smv-loading hidden";
    this._loadingEl.innerHTML = `
            <div class="smv-loading-spinner"></div>
            <div class="smv-loading-text">Loading model…</div>
            <div class="smv-loading-bar"><div class="smv-loading-fill"></div></div>
        `;

    // Poster overlay
    this._posterEl = document.createElement("div");
    this._posterEl.className = "smv-poster hidden";

    // Error overlay
    this._errorEl = document.createElement("div");
    this._errorEl.className = "smv-error hidden";
    this._errorEl.innerHTML = `
            <div class="smv-error-icon">⚠️</div>
            <div class="smv-error-title">Load Error</div>
            <div class="smv-error-msg"></div>
        `;

    // Info badge
    this._infoEl = document.createElement("div");
    this._infoEl.className = "smv-info";

    this.shadowRoot.append(
      style,
      this._container,
      this._loadingEl,
      this._posterEl,
      this._errorEl,
      this._infoEl,
    );
  }

  // ─── Internal: Three.js Init ─────────────────────────────────

  _initThree() {
    const rect = this.getBoundingClientRect();
    const w = rect.width || 300;
    const h = rect.height || 300;

    // Scene
    this._scene = new THREE.Scene();

    // Camera — same FOV as App 5/6
    this._camera = new THREE.PerspectiveCamera(75, w / h, 0.1, 1000);
    this._camera.position.set(3, 2, 3);

    // Renderer — matching App 5/6 settings
    this._renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this._renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this._renderer.setSize(w, h);
    this._renderer.outputColorSpace = THREE.SRGBColorSpace;
    this._renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this._renderer.toneMappingExposure = 1.0;
    this._renderer.shadowMap.enabled = true;
    this._renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this._container.appendChild(this._renderer.domElement);

    // Controls (only if camera-controls attribute present)
    this._updateControls();

    // Lighting
    const env = this.getAttribute("environment") || "neutral";
    this._applyLightPreset(env);

    // Background
    this._updateBackground();

    // Grid & Axes
    this._updateGrid();
    this._updateAxes();

    // Shadow plane
    this._updateShadowIntensity();

    // Poster
    this._updatePoster();

    // Resize observer
    this._resizeObserver = new ResizeObserver(() => this._onResize());
    this._resizeObserver.observe(this);

    // Event listeners
    this._setupEventListeners();

    // Start render loop
    this._animate();
  }

  // ─── Internal: Render Loop ───────────────────────────────────

  _animate() {
    if (this._disposed) return;

    this._animationId = requestAnimationFrame(() => this._animate());

    const delta = this._clock.getDelta();

    // Update animation mixer
    if (this._mixer) this._mixer.update(delta);

    // Update controls
    if (this._controls) this._controls.update();

    // Edge outlines are children of their meshes — no manual update needed

    // Render
    this._renderer.render(this._scene, this._camera);
  }

  // ─── Internal: Resize ────────────────────────────────────────

  _onResize() {
    if (!this._renderer || this._disposed) return;

    const rect = this.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    if (w === 0 || h === 0) return;

    this._camera.aspect = w / h;
    this._camera.updateProjectionMatrix();
    this._renderer.setSize(w, h);
  }

  // ─── Internal: Controls ──────────────────────────────────────

  _updateControls() {
    const enabled = this.hasAttribute("camera-controls");

    if (enabled && !this._controls && this._renderer) {
      this._controls = new OrbitControls(
        this._camera,
        this._renderer.domElement,
      );
      this._controls.enableDamping = true;
      this._controls.dampingFactor = 0.08;
      this._controls.enablePan = true;
      this._controls.screenSpacePanning = true;
      this._controls.minDistance = 0.1;
      this._controls.maxDistance = 500;
      this._updateAutoRotate();
    } else if (!enabled && this._controls) {
      this._controls.dispose();
      this._controls = null;
    }
  }

  _updateAutoRotate() {
    if (!this._controls) return;
    this._controls.autoRotate = this.hasAttribute("auto-rotate");
    this._controls.autoRotateSpeed =
      parseFloat(this.getAttribute("auto-rotate-speed")) || 1;
  }

  // ─── Internal: Lighting ──────────────────────────────────────

  _applyLightPreset(name) {
    // Remove existing lights
    this._lights.forEach((l) => {
      this._scene.remove(l);
      if (l.dispose) l.dispose();
    });
    this._lights = [];

    const preset = LIGHT_PRESETS[name] || LIGHT_PRESETS.neutral;

    // Ambient
    const ambient = new THREE.AmbientLight(
      preset.ambient.color,
      preset.ambient.intensity,
    );
    this._scene.add(ambient);
    this._lights.push(ambient);

    // Directionals
    preset.directional.forEach((d) => {
      const light = new THREE.DirectionalLight(d.color, d.intensity);
      light.position.set(d.position[0], d.position[1], d.position[2]);

      if (d.shadow) {
        light.castShadow = true;
        light.shadow.mapSize.set(2048, 2048);
        light.shadow.camera.near = 0.1;
        light.shadow.camera.far = 50;
        const s = 10;
        light.shadow.camera.left = -s;
        light.shadow.camera.right = s;
        light.shadow.camera.top = s;
        light.shadow.camera.bottom = -s;
      }

      this._scene.add(light);
      this._lights.push(light);
    });
  }

  // ─── Internal: Background ────────────────────────────────────

  _updateBackground() {
    if (!this._scene) return;

    const bg = this.getAttribute("background");

    if (!bg || bg === "transparent") {
      this._scene.background = null;
    } else if (bg.startsWith("#") || bg.startsWith("rgb")) {
      this._scene.background = new THREE.Color(bg);
    } else {
      // Named color
      try {
        this._scene.background = new THREE.Color(bg);
      } catch {
        this._scene.background = null;
      }
    }
  }

  // ─── Internal: Shadow Plane ──────────────────────────────────

  _updateShadowIntensity() {
    if (!this._scene) return;

    const intensity = parseFloat(this.getAttribute("shadow-intensity")) || 0;

    // Remove existing shadow plane
    const existing = this._scene.getObjectByName("__smv_shadow_plane");
    if (existing) {
      this._scene.remove(existing);
      existing.geometry.dispose();
      existing.material.dispose();
    }

    if (intensity > 0) {
      const geo = new THREE.PlaneGeometry(50, 50);
      const mat = new THREE.ShadowMaterial({ opacity: intensity * 0.5 });
      const plane = new THREE.Mesh(geo, mat);
      plane.name = "__smv_shadow_plane";
      plane.rotation.x = -Math.PI / 2;
      plane.position.y = -0.01;
      plane.receiveShadow = true;
      this._scene.add(plane);
    }
  }

  // ─── Internal: Grid & Axes ───────────────────────────────────

  _updateGrid() {
    if (!this._scene) return;

    if (this._gridHelper) {
      this._scene.remove(this._gridHelper);
      this._gridHelper.dispose();
      this._gridHelper = null;
    }

    if (this.hasAttribute("show-grid")) {
      this._gridHelper = new THREE.GridHelper(20, 20, 0x4a5568, 0x2d3a5a);
      this._gridHelper.name = "__smv_grid";
      this._scene.add(this._gridHelper);
    }
  }

  _updateGridScale(modelSize) {
    // If gizmo-ui owns the grid (__smg_grid), don't re-create __smv_grid
    if (this._scene.getObjectByName("__smg_grid")) {
      if (this._gridHelper) {
        this._scene.remove(this._gridHelper);
        this._gridHelper.dispose();
        this._gridHelper = null;
      }
      return;
    }

    if (!this._gridHelper) return;

    const gridSize = Math.max(modelSize * 3, 5);
    this._scene.remove(this._gridHelper);
    this._gridHelper.dispose();

    const divisions = Math.min(Math.round(gridSize), 40);
    this._gridHelper = new THREE.GridHelper(
      gridSize,
      divisions,
      0x4a5568,
      0x2d3a5a,
    );
    this._gridHelper.name = "__smv_grid";
    this._scene.add(this._gridHelper);
  }

  _updateAxes() {
    if (!this._scene) return;

    if (this._axesHelper) {
      this._scene.remove(this._axesHelper);
      this._axesHelper.dispose();
      this._axesHelper = null;
    }

    if (this.hasAttribute("show-axes")) {
      this._axesHelper = new THREE.AxesHelper(2);
      this._axesHelper.name = "__smv_axes";
      this._scene.add(this._axesHelper);
    }
  }

  // ─── Internal: Poster ────────────────────────────────────────

  _updatePoster() {
    const posterUrl = this.getAttribute("poster");
    if (posterUrl) {
      this._posterEl.style.backgroundImage = `url(${CSS.escape(posterUrl)})`;
      this._posterEl.classList.remove("hidden");
    } else {
      this._posterEl.classList.add("hidden");
    }
  }

  // ─── Internal: Selection (Raycaster) ─────────────────────────

  _onPointerDown(e) {
    if (!this.hasAttribute("camera-controls")) return;

    // Skip selection when in navigate-only mode
    if (!this._selectionEnabled) return;

    // Skip selection when gizmo is being grabbed
    if (this._gizmoInteracting) return;

    const rect = this._renderer.domElement.getBoundingClientRect();
    this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this._raycaster.setFromCamera(this._pointer, this._camera);

    // Get meshes to test (exclude helpers and non-selectable)
    const meshes = [];
    const collectMesh = (obj) => {
      if (obj.isMesh && obj.userData._selectable !== false) meshes.push(obj);
    };
    if (this._model) {
      this._model.traverse(collectMesh);
    }
    // Also include scene-level primitives (not internal helpers)
    this._scene.children.forEach((obj) => {
      if (
        obj.isMesh &&
        obj.userData._selectable !== false &&
        !obj.name?.startsWith("__smv_") &&
        !obj.name?.startsWith("__smg_")
      ) {
        meshes.push(obj);
      }
    });
    // Include bone pivot spheres for skeleton click-select
    this._scene.traverse((obj) => {
      if (obj.name === "__smg_bonePivot" && obj.isMesh) meshes.push(obj);
    });

    // In sub-element modes, allow clicking on back-facing geometry
    if (this._selectionMode !== "object") {
      for (const m of meshes) {
        if (m.material && m.material.side !== undefined) {
          m.__origSide = m.material.side;
          m.material.side = THREE.DoubleSide;
        }
      }
    }

    const intersects = this._raycaster.intersectObjects(meshes, false);

    // Restore original side after sub-element raycast
    if (this._selectionMode !== "object") {
      for (const m of meshes) {
        if (m.__origSide !== undefined) {
          m.material.side = m.__origSide;
          delete m.__origSide;
        }
      }
    }

    if (intersects.length > 0) {
      const hit = intersects[0];
      const hitObj = hit.object;

      if (this._selectionMode === "object") {
        // Bone pivot click → select parent bone instead
        if (hitObj.name === "__smg_bonePivot" && hitObj.parent?.isBone) {
          this._setSelection(hitObj.parent);
          this.dispatchEvent(
            new CustomEvent("bone-selected", {
              detail: { bone: hitObj.parent },
              bubbles: true,
              composed: true,
            }),
          );
        } else if (e.shiftKey) {
          this._toggleSelection(hitObj);
        } else {
          this._setSelection(hitObj);
        }
      } else {
        // Sub-element selection (face/vertex/edge)
        // Always select the parent object first if not already
        if (this._selectedObject !== hitObj && !e.shiftKey && !e.ctrlKey) {
          this._setSelection(hitObj);
        }
        this._selectSubElement(hit, e);
      }
    } else if (!e.shiftKey) {
      if (this._selectionMode !== "object") {
        // In sub-element mode, do NOT clear selection on empty-space clicks.
        // Selection is only cleared by: Escape key, mode switch, or explicit
        // new pick (which clears-then-reselects in _selectSubElement).
        return;
      }
      this._clearSelection();
    }
  }

  // ─── Sub-Element Selection ────────────────────────────────────

  /** Set the selection mode: 'object', 'face', 'vertex', 'edge' */
  set selectionMode(mode) {
    if (this._selectionMode === mode) return;
    this._clearSubElements();
    this._selectionMode = mode;
  }
  get selectionMode() {
    return this._selectionMode;
  }

  /** Enable/disable click-to-select (false = navigate-only mode) */
  set selectionEnabled(v) {
    this._selectionEnabled = !!v;
  }
  get selectionEnabled() {
    return this._selectionEnabled;
  }

  /** Handle face/vertex/edge picking from a raycast intersection */
  _selectSubElement(intersection, event) {
    const mesh = intersection.object;
    const face = intersection.face;
    const point = intersection.point;
    if (!mesh || !face || !mesh.geometry) return;

    const multi = event.shiftKey || event.ctrlKey;

    if (this._selectionMode === "face") {
      this._selectFace(mesh, face, intersection.faceIndex, point, multi);
    } else if (this._selectionMode === "vertex") {
      this._selectVertex(mesh, face, point, multi);
    } else if (this._selectionMode === "edge") {
      this._selectEdge(mesh, face, point, multi);
    }
  }

  /** Select a face (triangle) on a mesh */
  _selectFace(mesh, face, faceIndex, hitPoint, multi) {
    if (!multi) this._clearSubElements();

    // Check if already selected — check all triangles in the group
    const existing = this._selectedFaces.findIndex(
      (f) =>
        f.mesh === mesh &&
        (f.faceIndex === faceIndex ||
          (f._faceGroup && f._faceGroup.includes(faceIndex))),
    );
    if (existing >= 0) {
      // Deselect entire face group (toggle off)
      const removed = this._selectedFaces.splice(existing, 1)[0];
      if (removed._highlight) {
        this._scene.remove(removed._highlight);
        removed._highlight.geometry.dispose();
        removed._highlight.material.dispose();
        const hi = this._faceHighlights.indexOf(removed._highlight);
        if (hi >= 0) this._faceHighlights.splice(hi, 1);
      }
      this._fireFaceEvent();
      return;
    }

    const geo = mesh.geometry;
    const posAttr = geo.attributes.position;
    const idx = geo.index;

    // Helper: get 3 vertex indices for a triangle by its faceIndex
    const getTriVerts = (fi) => {
      if (idx) {
        return [idx.getX(fi * 3), idx.getX(fi * 3 + 1), idx.getX(fi * 3 + 2)];
      }
      return [fi * 3, fi * 3 + 1, fi * 3 + 2];
    };

    // Helper: get local-space position
    const getPos = (vi) => new THREE.Vector3().fromBufferAttribute(posAttr, vi);

    // Helper: compute triangle normal (local space)
    const triNormal = (v0, v1, v2) => {
      const e1 = new THREE.Vector3().subVectors(v1, v0);
      const e2 = new THREE.Vector3().subVectors(v2, v0);
      return new THREE.Vector3().crossVectors(e1, e2).normalize();
    };

    // Helper: check if two vertex positions are co-located
    const posEq = (p1, p2) => p1.distanceToSquared(p2) < 1e-8;

    // Get clicked triangle data
    const [a, b, c] = getTriVerts(faceIndex);
    const pA = getPos(a),
      pB = getPos(b),
      pC = getPos(c);
    const clickedNormal = triNormal(pA, pB, pC);

    // Total triangle count
    const triCount = idx ? idx.count / 3 : posAttr.count / 3;

    // Flood-fill: find all coplanar triangles sharing edges with the clicked one
    // Uses position-based edge matching (handles co-located vertices)
    const groupFaceIndices = new Set([faceIndex]);
    const queue = [faceIndex];
    const normalThreshold = 0.999; // ~2.5° tolerance for coplanarity

    while (queue.length > 0) {
      const current = queue.pop();
      const [ca, cb, cc] = getTriVerts(current);
      const cPos = [getPos(ca), getPos(cb), getPos(cc)];
      // Edges of current triangle (pairs of positions)
      const edges = [
        [cPos[0], cPos[1]],
        [cPos[1], cPos[2]],
        [cPos[2], cPos[0]],
      ];

      for (let fi = 0; fi < triCount; fi++) {
        if (groupFaceIndices.has(fi)) continue;
        const [na, nb, nc] = getTriVerts(fi);
        const nPos = [getPos(na), getPos(nb), getPos(nc)];
        const nNorm = triNormal(nPos[0], nPos[1], nPos[2]);

        // Must be coplanar (same or opposite normal)
        if (Math.abs(clickedNormal.dot(nNorm)) < normalThreshold) continue;

        // Must share at least one edge (2 co-located vertex positions)
        const nEdges = [
          [nPos[0], nPos[1]],
          [nPos[1], nPos[2]],
          [nPos[2], nPos[0]],
        ];
        let sharesEdge = false;
        for (const [e0, e1] of edges) {
          for (const [n0, n1] of nEdges) {
            if (
              (posEq(e0, n0) && posEq(e1, n1)) ||
              (posEq(e0, n1) && posEq(e1, n0))
            ) {
              sharesEdge = true;
              break;
            }
          }
          if (sharesEdge) break;
        }
        if (!sharesEdge) continue;

        groupFaceIndices.add(fi);
        queue.push(fi);
      }
    }

    // Collect all unique vertex indices and world positions for the group
    const allVertIndices = new Set();
    const worldPositions = []; // for highlight mesh
    for (const fi of groupFaceIndices) {
      const [va, vb, vc] = getTriVerts(fi);
      allVertIndices.add(va);
      allVertIndices.add(vb);
      allVertIndices.add(vc);
      const wA = getPos(va);
      mesh.localToWorld(wA);
      const wB = getPos(vb);
      mesh.localToWorld(wB);
      const wC = getPos(vc);
      mesh.localToWorld(wC);
      worldPositions.push(wA.x, wA.y, wA.z, wB.x, wB.y, wB.z, wC.x, wC.y, wC.z);
    }

    const uniqueVerts = [...allVertIndices];

    // Compute group center and normal in world space
    const wA = getPos(a);
    mesh.localToWorld(wA);
    const wB = getPos(b);
    mesh.localToWorld(wB);
    const wC = getPos(c);
    mesh.localToWorld(wC);
    const center = new THREE.Vector3();
    for (let i = 0; i < worldPositions.length; i += 3) {
      center.x += worldPositions[i];
      center.y += worldPositions[i + 1];
      center.z += worldPositions[i + 2];
    }
    const nVerts = worldPositions.length / 3;
    center.divideScalar(nVerts);

    const normal = new THREE.Vector3();
    const edge1 = new THREE.Vector3().subVectors(wB, wA);
    const edge2 = new THREE.Vector3().subVectors(wC, wA);
    normal.crossVectors(edge1, edge2).normalize();

    // Create highlight covering all triangles in the group
    const hlGeo = new THREE.BufferGeometry();
    hlGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(worldPositions, 3),
    );
    hlGeo.computeVertexNormals();

    const hlMat = new THREE.MeshBasicMaterial({
      color: 0x6d9eeb,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
    });
    const hlMesh = new THREE.Mesh(hlGeo, hlMat);
    hlMesh.name = "__smv_face_highlight";
    hlMesh.renderOrder = 999;
    hlMesh.userData._selectable = false;
    this._scene.add(hlMesh);

    const entry = {
      mesh,
      faceIndex,
      face,
      point: hitPoint.clone(),
      center,
      normal,
      vertices: uniqueVerts,
      _faceGroup: [...groupFaceIndices],
      _highlight: hlMesh,
    };
    this._selectedFaces.push(entry);
    this._faceHighlights.push(hlMesh);

    this._fireFaceEvent();
  }

  /** Select the nearest vertex to the hit point */
  _selectVertex(mesh, face, hitPoint, multi) {
    if (!multi) this._clearSubElements();

    const geo = mesh.geometry;
    const posAttr = geo.attributes.position;
    const idx = geo.index;

    // Get the 3 vertex indices of the hit face
    let indices;
    if (idx) {
      indices = [idx.getX(face.a), idx.getX(face.b), idx.getX(face.c)];
    } else {
      indices = [face.a, face.b, face.c];
    }

    // Find nearest vertex to hit point
    let nearest = -1;
    let nearestDist = Infinity;
    const tmpV = new THREE.Vector3();
    for (const vi of indices) {
      tmpV.fromBufferAttribute(posAttr, vi);
      mesh.localToWorld(tmpV);
      const dist = tmpV.distanceTo(hitPoint);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = vi;
      }
    }
    if (nearest < 0) return;

    // Check if already selected (toggle off)
    const existing = this._selectedVertices.findIndex(
      (v) => v.mesh === mesh && v.vertexIndex === nearest,
    );
    if (existing >= 0) {
      const removed = this._selectedVertices.splice(existing, 1)[0];
      if (removed._highlight) {
        this._scene.remove(removed._highlight);
        removed._highlight.geometry.dispose();
        removed._highlight.material.dispose();
      }
      // Clean up connected edge highlights
      if (removed._edgeHighlights) {
        for (const line of removed._edgeHighlights) {
          this._scene.remove(line);
          if (line.geometry) line.geometry.dispose();
          if (line.material) line.material.dispose();
          const idx2 = this._edgeHighlights.indexOf(line);
          if (idx2 >= 0) this._edgeHighlights.splice(idx2, 1);
        }
      }
      this._fireVertexEvent();
      return;
    }

    // World position of the vertex
    const worldPos = new THREE.Vector3().fromBufferAttribute(posAttr, nearest);
    mesh.localToWorld(worldPos);

    // Create highlight sphere
    const sphereGeo = new THREE.SphereGeometry(0.04, 12, 8);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0x3498db,
      depthTest: false,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.copy(worldPos);
    sphere.name = "__smv_vertex_highlight";
    sphere.renderOrder = 1000;
    sphere.userData._selectable = false;
    this._scene.add(sphere);

    const entry = {
      mesh,
      vertexIndex: nearest,
      position: worldPos.clone(),
      _highlight: sphere,
      _edgeHighlights: [],
    };
    this._selectedVertices.push(entry);
    this._vertexHighlights.push(sphere);

    // Find and highlight all edges connected to this vertex
    this._highlightConnectedEdges(mesh, nearest, entry);

    this._fireVertexEvent();
  }

  /** Highlight all edges sharing the given vertex index (including co-located duplicates) */
  _highlightConnectedEdges(mesh, vertexIndex, vertexEntry) {
    const geo = mesh.geometry;
    const posAttr = geo.attributes.position;
    const idx = geo.index;
    const faceCount = idx ? idx.count / 3 : posAttr.count / 3;

    // Find all co-located vertex indices (same position, different index)
    const refPos = new THREE.Vector3().fromBufferAttribute(
      posAttr,
      vertexIndex,
    );
    const colocated = new Set();
    const tmp = new THREE.Vector3();
    const eps2 = 1e-8;
    for (let i = 0; i < posAttr.count; i++) {
      tmp.fromBufferAttribute(posAttr, i);
      if (tmp.distanceToSquared(refPos) < eps2) colocated.add(i);
    }

    const edgeSet = new Set(); // position-based keys to avoid duplicates

    for (let fi = 0; fi < faceCount; fi++) {
      let a, b, c;
      if (idx) {
        a = idx.getX(fi * 3);
        b = idx.getX(fi * 3 + 1);
        c = idx.getX(fi * 3 + 2);
      } else {
        a = fi * 3;
        b = fi * 3 + 1;
        c = fi * 3 + 2;
      }

      const tri = [a, b, c];
      if (!tri.some((v) => colocated.has(v))) continue;

      // Build edges from this face that include our vertex
      const pairs = [
        [a, b],
        [b, c],
        [c, a],
      ];
      for (const [i0, i1] of pairs) {
        if (!colocated.has(i0) && !colocated.has(i1)) continue;

        // Use position-based key to deduplicate edges across co-located vertices
        const p0 = new THREE.Vector3().fromBufferAttribute(posAttr, i0);
        const p1 = new THREE.Vector3().fromBufferAttribute(posAttr, i1);
        const key = [
          p0
            .toArray()
            .map((v) => v.toFixed(4))
            .join(","),
          p1
            .toArray()
            .map((v) => v.toFixed(4))
            .join(","),
        ]
          .sort()
          .join("|");
        if (edgeSet.has(key)) continue;
        edgeSet.add(key);

        mesh.localToWorld(p0);
        mesh.localToWorld(p1);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([p0, p1]);
        const lineMat = new THREE.LineBasicMaterial({
          color: 0x6d9eeb,
          linewidth: 1.5,
          depthTest: false,
          transparent: true,
          opacity: 0.6,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.name = "__smv_vtx_edge_highlight";
        line.renderOrder = 999;
        line.userData._selectable = false;
        this._scene.add(line);

        vertexEntry._edgeHighlights.push(line);
        this._edgeHighlights.push(line);
      }
    }
  }

  /** Select the nearest edge of the hit face */
  _selectEdge(mesh, face, hitPoint, multi) {
    if (!multi) this._clearSubElements();

    const geo = mesh.geometry;
    const posAttr = geo.attributes.position;
    const idx = geo.index;

    let a, b, c;
    if (idx) {
      a = idx.getX(face.a);
      b = idx.getX(face.b);
      c = idx.getX(face.c);
    } else {
      a = face.a;
      b = face.b;
      c = face.c;
    }

    const vA = new THREE.Vector3().fromBufferAttribute(posAttr, a);
    const vB = new THREE.Vector3().fromBufferAttribute(posAttr, b);
    const vC = new THREE.Vector3().fromBufferAttribute(posAttr, c);
    mesh.localToWorld(vA);
    mesh.localToWorld(vB);
    mesh.localToWorld(vC);

    // Find closest edge
    const edges = [
      [a, b, vA, vB],
      [b, c, vB, vC],
      [c, a, vC, vA],
    ];
    let bestEdge = null;
    let bestDist = Infinity;

    for (const [i0, i1, p0, p1] of edges) {
      const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
      const dist = mid.distanceTo(hitPoint);
      if (dist < bestDist) {
        bestDist = dist;
        bestEdge = { indices: [i0, i1], positions: [p0.clone(), p1.clone()] };
      }
    }
    if (!bestEdge) return;

    // Check if already selected
    const key = [
      Math.min(...bestEdge.indices),
      Math.max(...bestEdge.indices),
    ].join("-");
    const existing = this._selectedEdges.findIndex((e) => {
      const eKey = [
        Math.min(...e.edgeIndices),
        Math.max(...e.edgeIndices),
      ].join("-");
      return e.mesh === mesh && eKey === key;
    });
    if (existing >= 0) {
      const removed = this._selectedEdges.splice(existing, 1)[0];
      if (removed._highlight) {
        this._scene.remove(removed._highlight);
        removed._highlight.geometry.dispose();
        removed._highlight.material.dispose();
      }
      this._fireEdgeEvent();
      return;
    }

    // Create highlight line
    const lineGeo = new THREE.BufferGeometry().setFromPoints(
      bestEdge.positions,
    );
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xf39c12,
      linewidth: 2,
      depthTest: false,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    line.name = "__smv_edge_highlight";
    line.renderOrder = 1000;
    line.userData._selectable = false;
    this._scene.add(line);

    const entry = {
      mesh,
      edgeIndices: bestEdge.indices,
      positions: bestEdge.positions,
      _highlight: line,
    };
    this._selectedEdges.push(entry);
    this._edgeHighlights.push(line);

    this._fireEdgeEvent();
  }

  // ─── Programmatic Sub-Element Selection (for marquee) ────────

  /** Select a face by mesh + faceIndex (no raycast needed) */
  selectFaceByIndex(mesh, faceIndex, additive = true) {
    const dummyPoint = new THREE.Vector3();
    const geo = mesh.geometry;
    const posAttr = geo.attributes.position;
    const idx = geo.index;
    let a, b, c;
    if (idx) {
      a = idx.getX(faceIndex * 3);
      b = idx.getX(faceIndex * 3 + 1);
      c = idx.getX(faceIndex * 3 + 2);
    } else {
      a = faceIndex * 3;
      b = faceIndex * 3 + 1;
      c = faceIndex * 3 + 2;
    }
    const dummyFace = { a, b, c };
    this._selectFace(mesh, dummyFace, faceIndex, dummyPoint, additive);
  }

  /** Select a vertex by mesh + vertexIndex (no raycast needed) */
  selectVertexByIndex(mesh, vertexIndex, additive = true) {
    if (!additive) this._clearSubElements();

    // Skip if already selected
    const existing = this._selectedVertices.findIndex(
      (v) => v.mesh === mesh && v.vertexIndex === vertexIndex,
    );
    if (existing >= 0) return; // already selected, don't toggle off

    const posAttr = mesh.geometry.attributes.position;
    const worldPos = new THREE.Vector3().fromBufferAttribute(
      posAttr,
      vertexIndex,
    );
    mesh.localToWorld(worldPos);

    const sphereGeo = new THREE.SphereGeometry(0.04, 12, 8);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0x3498db,
      depthTest: false,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.copy(worldPos);
    sphere.name = "__smv_vertex_highlight";
    sphere.renderOrder = 1000;
    sphere.userData._selectable = false;
    this._scene.add(sphere);

    const entry = {
      mesh,
      vertexIndex,
      position: worldPos.clone(),
      _highlight: sphere,
      _edgeHighlights: [],
    };
    this._selectedVertices.push(entry);
    this._vertexHighlights.push(sphere);
    this._highlightConnectedEdges(mesh, vertexIndex, entry);
    this._fireVertexEvent();
  }

  /** Select an edge by mesh + index pair (no raycast needed) */
  selectEdgeByIndices(mesh, edgeIndices, additive = true) {
    if (!additive) this._clearSubElements();

    const [i0, i1] = edgeIndices;
    const key = [Math.min(i0, i1), Math.max(i0, i1)].join("-");
    const existing = this._selectedEdges.findIndex((e) => {
      const eKey = [
        Math.min(...e.edgeIndices),
        Math.max(...e.edgeIndices),
      ].join("-");
      return e.mesh === mesh && eKey === key;
    });
    if (existing >= 0) return; // already selected

    const posAttr = mesh.geometry.attributes.position;
    const p0 = new THREE.Vector3().fromBufferAttribute(posAttr, i0);
    const p1 = new THREE.Vector3().fromBufferAttribute(posAttr, i1);
    mesh.localToWorld(p0);
    mesh.localToWorld(p1);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([p0, p1]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xf39c12,
      linewidth: 2,
      depthTest: false,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    line.name = "__smv_edge_highlight";
    line.renderOrder = 1000;
    line.userData._selectable = false;
    this._scene.add(line);

    const entry = {
      mesh,
      edgeIndices: [i0, i1],
      positions: [p0.clone(), p1.clone()],
      _highlight: line,
    };
    this._selectedEdges.push(entry);
    this._edgeHighlights.push(line);
    this._fireEdgeEvent();
  }

  // ─── Select All Sub-Elements ─────────────────────────────────

  /** Select all faces on the selected object */
  selectAllFaces() {
    const mesh = this._selectedObject;
    if (!mesh?.geometry) return;

    this._clearSubElements();
    const geo = mesh.geometry;
    const posAttr = geo.attributes.position;
    const idx = geo.index;
    const faceCount = idx ? idx.count / 3 : Math.floor(posAttr.count / 3);

    for (let fi = 0; fi < faceCount; fi++) {
      let a, b, c;
      if (idx) {
        a = idx.getX(fi * 3);
        b = idx.getX(fi * 3 + 1);
        c = idx.getX(fi * 3 + 2);
      } else {
        a = fi * 3;
        b = fi * 3 + 1;
        c = fi * 3 + 2;
      }

      const vA = new THREE.Vector3().fromBufferAttribute(posAttr, a);
      const vB = new THREE.Vector3().fromBufferAttribute(posAttr, b);
      const vC = new THREE.Vector3().fromBufferAttribute(posAttr, c);
      mesh.localToWorld(vA);
      mesh.localToWorld(vB);
      mesh.localToWorld(vC);

      const center = new THREE.Vector3()
        .addVectors(vA, vB)
        .add(vC)
        .divideScalar(3);
      const normal = new THREE.Vector3()
        .crossVectors(
          new THREE.Vector3().subVectors(vB, vA),
          new THREE.Vector3().subVectors(vC, vA),
        )
        .normalize();

      const triGeo = new THREE.BufferGeometry();
      triGeo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(
          [vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z],
          3,
        ),
      );
      triGeo.computeVertexNormals();
      const triMat = new THREE.MeshBasicMaterial({
        color: 0x6d9eeb,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthTest: true,
        depthWrite: false,
      });
      const triMesh = new THREE.Mesh(triGeo, triMat);
      triMesh.name = "__smv_face_highlight";
      triMesh.renderOrder = 999;
      triMesh.userData._selectable = false;
      this._scene.add(triMesh);

      this._selectedFaces.push({
        mesh,
        faceIndex: fi,
        face: { a: fi * 3, b: fi * 3 + 1, c: fi * 3 + 2 },
        point: center.clone(),
        center,
        normal,
        vertices: [a, b, c],
        _highlight: triMesh,
      });
      this._faceHighlights.push(triMesh);
    }
    this._fireFaceEvent();
  }

  /** Select all unique vertices on the selected object */
  selectAllVertices() {
    const mesh = this._selectedObject;
    if (!mesh?.geometry) return;

    this._clearSubElements();
    const posAttr = mesh.geometry.attributes.position;

    // Deduplicate by position
    const seen = new Set();
    for (let i = 0; i < posAttr.count; i++) {
      const key = `${posAttr.getX(i).toFixed(4)},${posAttr.getY(i).toFixed(4)},${posAttr.getZ(i).toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const worldPos = new THREE.Vector3().fromBufferAttribute(posAttr, i);
      mesh.localToWorld(worldPos);

      const sphereGeo = new THREE.SphereGeometry(0.04, 12, 8);
      const sphereMat = new THREE.MeshBasicMaterial({
        color: 0x3498db,
        depthTest: false,
      });
      const sphere = new THREE.Mesh(sphereGeo, sphereMat);
      sphere.position.copy(worldPos);
      sphere.name = "__smv_vertex_highlight";
      sphere.renderOrder = 1000;
      sphere.userData._selectable = false;
      this._scene.add(sphere);

      const entry = {
        mesh,
        vertexIndex: i,
        position: worldPos.clone(),
        _highlight: sphere,
        _edgeHighlights: [],
      };
      this._selectedVertices.push(entry);
      this._vertexHighlights.push(sphere);
    }
    this._fireVertexEvent();
  }

  /** Select all unique edges on the selected object */
  selectAllEdges() {
    const mesh = this._selectedObject;
    if (!mesh?.geometry) return;

    this._clearSubElements();
    const geo = mesh.geometry;
    const posAttr = geo.attributes.position;
    const idx = geo.index;
    const faceCount = idx ? idx.count / 3 : Math.floor(posAttr.count / 3);
    const edgeSet = new Set();

    for (let fi = 0; fi < faceCount; fi++) {
      let a, b, c;
      if (idx) {
        a = idx.getX(fi * 3);
        b = idx.getX(fi * 3 + 1);
        c = idx.getX(fi * 3 + 2);
      } else {
        a = fi * 3;
        b = fi * 3 + 1;
        c = fi * 3 + 2;
      }

      const pairs = [
        [a, b],
        [b, c],
        [c, a],
      ];
      for (const [i0, i1] of pairs) {
        // Position-based key to deduplicate across co-located vertices
        const p0 = new THREE.Vector3().fromBufferAttribute(posAttr, i0);
        const p1 = new THREE.Vector3().fromBufferAttribute(posAttr, i1);
        const key = [
          p0
            .toArray()
            .map((v) => v.toFixed(4))
            .join(","),
          p1
            .toArray()
            .map((v) => v.toFixed(4))
            .join(","),
        ]
          .sort()
          .join("|");
        if (edgeSet.has(key)) continue;
        edgeSet.add(key);

        const wp0 = p0.clone();
        mesh.localToWorld(wp0);
        const wp1 = p1.clone();
        mesh.localToWorld(wp1);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([wp0, wp1]);
        const lineMat = new THREE.LineBasicMaterial({
          color: 0xf39c12,
          linewidth: 2,
          depthTest: false,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.name = "__smv_edge_highlight";
        line.renderOrder = 1000;
        line.userData._selectable = false;
        this._scene.add(line);

        this._selectedEdges.push({
          mesh,
          edgeIndices: [i0, i1],
          positions: [wp0, wp1],
          _highlight: line,
        });
        this._edgeHighlights.push(line);
      }
    }
    this._fireEdgeEvent();
  }

  /** Clear all sub-element selections and highlights */
  _clearSubElements() {
    const dispose = (arr) => {
      arr.forEach((h) => {
        if (h.parent) h.parent.remove(h);
        else this._scene.remove(h);
        if (h.geometry) h.geometry.dispose();
        if (h.material) h.material.dispose();
      });
    };
    dispose(this._faceHighlights);
    dispose(this._vertexHighlights);
    dispose(this._edgeHighlights);
    this._faceHighlights = [];
    this._vertexHighlights = [];
    this._edgeHighlights = [];
    this._selectedFaces = [];
    this._selectedVertices = [];
    this._selectedEdges = [];
  }

  _fireFaceEvent() {
    this.dispatchEvent(
      new CustomEvent("face-selected", {
        detail: {
          faces: this._selectedFaces.map((f) => ({
            mesh: f.mesh,
            faceIndex: f.faceIndex,
            center: f.center,
            normal: f.normal,
            vertices: f.vertices,
          })),
          count: this._selectedFaces.length,
          mode: "face",
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  _fireVertexEvent() {
    this.dispatchEvent(
      new CustomEvent("vertex-selected", {
        detail: {
          vertices: this._selectedVertices.map((v) => ({
            mesh: v.mesh,
            vertexIndex: v.vertexIndex,
            position: v.position,
            connectedEdges: (v._edgeHighlights || []).length,
          })),
          count: this._selectedVertices.length,
          mode: "vertex",
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  _fireEdgeEvent() {
    this.dispatchEvent(
      new CustomEvent("edge-selected", {
        detail: {
          edges: this._selectedEdges.map((e) => ({
            mesh: e.mesh,
            edgeIndices: e.edgeIndices,
            positions: e.positions,
          })),
          count: this._selectedEdges.length,
          mode: "edge",
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Apply subtle emissive tint to meshes for selection feedback */
  _applySelectionTint(obj) {
    const tint = new THREE.Color(0x6d9eeb);
    const apply = (mesh) => {
      if (!mesh.isMesh || !mesh.material) return;
      const mat = mesh.material;
      if (mat.emissive === undefined) return;
      if (this._selectionTints.has(mesh)) return;
      this._selectionTints.set(mesh, {
        emissive: mat.emissive.clone(),
        emissiveIntensity: mat.emissiveIntensity,
      });
      mat.emissive.copy(tint);
      mat.emissiveIntensity = 0.12;
    };
    if (obj.isMesh) apply(obj);
    else obj.traverse?.((c) => apply(c));
  }

  /** Remove emissive tint from meshes */
  _removeSelectionTint(obj) {
    const remove = (mesh) => {
      if (!mesh.isMesh) return;
      const saved = this._selectionTints.get(mesh);
      if (saved && mesh.material?.emissive) {
        mesh.material.emissive.copy(saved.emissive);
        mesh.material.emissiveIntensity = saved.emissiveIntensity;
      }
      this._selectionTints.delete(mesh);
    };
    if (obj?.isMesh) remove(obj);
    else obj?.traverse?.((c) => remove(c));
  }

  /** Clear all selection tints */
  _clearAllTints() {
    for (const [mesh, saved] of this._selectionTints) {
      if (mesh.material?.emissive) {
        mesh.material.emissive.copy(saved.emissive);
        mesh.material.emissiveIntensity = saved.emissiveIntensity;
      }
    }
    this._selectionTints.clear();
  }

  /** Build an EdgesGeometry outline for a mesh or group */
  _createEdgeOutline(obj) {
    const outlines = [];
    const addEdges = (mesh) => {
      if (!mesh.isMesh || !mesh.geometry) return;
      const edges = new THREE.EdgesGeometry(mesh.geometry, 30);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({
          color: 0x6d9eeb,
          transparent: true,
          opacity: 0.85,
          depthTest: true,
        }),
      );
      line.name = "__smv_edge_outline";
      line.userData._selectable = false;
      line.renderOrder = 999;
      line.raycast = () => {}; // never picked
      mesh.add(line); // child of mesh — follows transforms
      outlines.push(line);
    };
    if (obj.isMesh) addEdges(obj);
    else obj.traverse?.((c) => addEdges(c));
    return outlines;
  }

  /** Dispose edge outline children created for selection */
  _removeEdgeOutlines(outlines) {
    if (!outlines) return;
    for (const line of outlines) {
      if (line.parent) line.parent.remove(line);
      else this._scene.remove(line);
      line.geometry?.dispose();
      line.material?.dispose();
    }
  }

  _setSelection(obj) {
    // Clear previous
    this._clearSelection();

    this._selectedObject = obj;
    this._selectedObjects = [obj];

    // Add edge outline + emissive tint
    this._selectionOutlines = this._createEdgeOutline(obj);
    this._applySelectionTint(obj);

    this.toggleAttribute("has-selection", true);

    this.dispatchEvent(
      new CustomEvent("object-selected", {
        detail: {
          object: obj,
          objects: this._selectedObjects,
          uuid: obj.uuid,
          name: obj.name || "(unnamed)",
          type: obj.type,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Toggle an object in/out of multi-selection (shift+click) */
  _toggleSelection(obj) {
    const idx = this._selectedObjects.indexOf(obj);
    if (idx >= 0) {
      // Remove from selection
      this._selectedObjects.splice(idx, 1);
      // Remove its edge outlines + tint
      const entry = this._multiOutlines?.find((e) => e.target === obj);
      if (entry) {
        this._removeEdgeOutlines(entry.outlines);
        this._multiOutlines = this._multiOutlines.filter((e) => e !== entry);
      }
      this._removeSelectionTint(obj);
      // If also the main selection outline
      if (this._selectedObject === obj) {
        this._removeEdgeOutlines(this._selectionOutlines);
        this._selectionOutlines = null;
      }
      // Update primary
      this._selectedObject = this._selectedObjects[0] || null;
    } else {
      // Add to selection
      if (this._selectedObjects.length === 0) {
        // First object — use primary path
        this._setSelection(obj);
        return;
      }
      this._selectedObjects.push(obj);
      const outlines = this._createEdgeOutline(obj);
      if (!this._multiOutlines) this._multiOutlines = [];
      this._multiOutlines.push({ target: obj, outlines });
      this._applySelectionTint(obj);
    }

    this.toggleAttribute("has-selection", this._selectedObjects.length > 0);

    this.dispatchEvent(
      new CustomEvent("object-selected", {
        detail: {
          object: this._selectedObject,
          objects: this._selectedObjects,
          uuid: this._selectedObject?.uuid,
          name: this._selectedObject?.name || "(unnamed)",
          type: this._selectedObject?.type,
          multi: true,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  _clearSelection() {
    // Remove edge outlines
    this._removeEdgeOutlines(this._selectionOutlines);
    this._selectionOutlines = null;
    // Clear multi-selection outlines
    if (this._multiOutlines) {
      for (const entry of this._multiOutlines) {
        this._removeEdgeOutlines(entry.outlines);
      }
    }
    this._multiOutlines = [];
    // Remove all emissive tints
    this._clearAllTints();
    this._selectedObject = null;
    this._selectedObjects = [];
    this.toggleAttribute("has-selection", false);

    // Notify addons that selection was cleared
    this.dispatchEvent(
      new CustomEvent("object-selected", {
        detail: { object: null, objects: [], uuid: null },
        bubbles: true,
        composed: true,
      }),
    );
  }

  // ─── Internal: Loading/Error UI ──────────────────────────────

  _showLoading() {
    this._loadingEl.classList.remove("hidden");
    const fill = this._loadingEl.querySelector(".smv-loading-fill");
    if (fill) fill.style.width = "0%";
  }

  _hideLoading() {
    this._loadingEl.classList.add("hidden");
  }

  _updateProgress(percent) {
    const fill = this._loadingEl.querySelector(".smv-loading-fill");
    if (fill) fill.style.width = `${percent}%`;
    const text = this._loadingEl.querySelector(".smv-loading-text");
    if (text) text.textContent = `Loading… ${percent}%`;
  }

  _showError(title, detail) {
    this._errorEl.classList.remove("hidden");
    const titleEl = this._errorEl.querySelector(".smv-error-title");
    const msgEl = this._errorEl.querySelector(".smv-error-msg");
    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = detail || "";
  }

  _hideError() {
    this._errorEl.classList.add("hidden");
  }

  _hidePoster() {
    this._posterEl.classList.add("hidden");
  }

  // ─── Internal: Model Cleanup ─────────────────────────────────

  _disposeModel() {
    if (this._model) {
      this._clearSelection();

      this._model.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const materials = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          materials.forEach((mat) => {
            // Dispose all texture maps
            [
              "map",
              "normalMap",
              "roughnessMap",
              "metalnessMap",
              "aoMap",
              "emissiveMap",
              "displacementMap",
              "alphaMap",
              "envMap",
              "lightMap",
              "bumpMap",
              "specularMap",
            ].forEach((prop) => {
              if (mat[prop]) mat[prop].dispose();
            });
            mat.dispose();
          });
        }
      });

      this._scene.remove(this._model);
      this._model = null;
    }

    if (this._mixer) {
      this._mixer.stopAllAction();
      this._mixer = null;
    }

    this._animations = [];
  }

  // ─── Internal: Event Listeners ───────────────────────────────

  _setupEventListeners() {
    this._boundPointerDown = (e) => this._onPointerDown(e);
    this._renderer.domElement.addEventListener(
      "pointerdown",
      this._boundPointerDown,
    );
  }

  _removeEventListeners() {
    if (this._renderer && this._boundPointerDown) {
      this._renderer.domElement.removeEventListener(
        "pointerdown",
        this._boundPointerDown,
      );
    }
  }
}

// ─── Register ────────────────────────────────────────────────────
if (!customElements.get("smart-model-viewer")) {
  customElements.define("smart-model-viewer", SmartModelViewer);
}

export { SmartModelViewer, LIGHT_PRESETS };
