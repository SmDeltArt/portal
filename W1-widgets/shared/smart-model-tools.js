/**
 * SmΔrt Model Tools v1.0
 * Editing tools addon for <smart-model-viewer>
 *
 * Provides: TransformControls gizmo, primitive creation, GLB export,
 * camera presets, wireframe toggle, screenshot.
 *
 * Usage:
 *   import { SmartModelTools } from './shared/smart-model-tools.js';
 *   const tools = new SmartModelTools(viewerElement);
 *   tools.enableGizmo('translate');
 *   tools.addPrimitive('cube', { size: 1 });
 *   tools.exportGLB('scene.glb');
 *
 * @author SmΔrt Collection
 * @version 1.0.0
 */

import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { STLExporter } from "three/addons/exporters/STLExporter.js";
import { OBJExporter } from "three/addons/exporters/OBJExporter.js";
import { PLYExporter } from "three/addons/exporters/PLYExporter.js";

class SmartModelTools {
  /**
   * @param {HTMLElement} viewerElement - A <smart-model-viewer> element
   * @param {object} [options]
   * @param {SmartGizmoUI} [options.gizmoUI] - GizmoUI instance for snap + drag info
   */
  constructor(viewerElement, options = {}) {
    this._viewer = viewerElement;
    this._gizmo = null;
    this._gizmoMode = null; // 'translate' | 'rotate' | 'scale' | null
    this._subElementType = null; // 'face' | 'vertex' | 'edge' | null
    this._subElementData = null; // current sub-element entries from viewer
    this._subDragStart = null; // pivot world position at drag start
    this._subVertexSnapshot = null; // vertex local positions at drag start
    this._transformUndoSnapshot = null; // whole-object pre-drag transform
    this._wireframeObjects = new Set();
    this._gizmoUI = options.gizmoUI || null;

    // Undo/Redo stacks
    this._undoStack = [];
    this._redoStack = [];
    this._maxUndoSteps = 50;

    // Listen for gizmo-mode events from GizmoUI panel buttons
    this._viewer.addEventListener("gizmo-mode", (e) => {
      const mode = e.detail?.mode;
      if (mode) {
        this.enableGizmo(mode);
      } else {
        this.disableGizmo();
      }
    });

    // Listen for tool-toggle events from GizmoUI panel buttons
    this._viewer.addEventListener("tool-toggle", (e) => {
      const { tool, active, mode } = e.detail || {};
      if (tool === "wireframe") {
        this.toggleWireframe("all");
      } else if (tool === "snap" && this._gizmoUI) {
        // Use the exact mode from the event (off/intersection/middle)
        if (mode) {
          this._gizmoUI.snapMode = mode;
        } else {
          this._gizmoUI.snapEnabled = active;
        }
      } else if (tool === "snap-cycle" && this._gizmoUI) {
        this._gizmoUI.cycleSnapMode();
      }
    });

    // Wait for viewer to fully initialize
    if (this._viewer.renderer) {
      this._initGizmo();
    } else {
      this._viewer.addEventListener(
        "model-loaded",
        () => {
          if (!this._gizmo) this._initGizmo();
        },
        { once: true },
      );
    }
  }

  /** Connect to a SmartGizmoUI instance for snap/drag features */
  setGizmoUI(gizmoUI) {
    this._gizmoUI = gizmoUI;
  }

  // ─── Gizmo (TransformControls) ───────────────────────────────

  _initGizmo() {
    const { camera, renderer, scene, controls } = this._viewer;
    if (!camera || !renderer || !scene) return;

    this._gizmo = new TransformControls(camera, renderer.domElement);
    this._gizmo.name = "__smv_gizmo";
    this._gizmo.setSize(1.0);
    scene.add(this._gizmo);

    // Enlarge invisible picker hit-areas for easier grabbing
    this._enlargeGizmoPickers(1.8);

    // Disable orbit when HOVERING gizmo (before click)
    this._gizmoHovered = false;
    renderer.domElement.addEventListener("pointermove", () => {
      if (!this._gizmo || !this._gizmo.enabled) return;
      if (this._gizmo.axis) {
        if (!this._gizmoHovered) {
          this._gizmoHovered = true;
          if (controls) controls.enabled = false;
          renderer.domElement.style.cursor = "grab";
        }
      } else if (this._gizmoHovered && !this._gizmo.dragging) {
        this._gizmoHovered = false;
        if (controls) controls.enabled = true;
        renderer.domElement.style.cursor = "";
      }
    });

    // Block viewer selection while gizmo is hovered or dragging
    renderer.domElement.addEventListener(
      "pointerdown",
      () => {
        if (this._gizmoHovered || this._gizmo?.axis) {
          this._viewer._gizmoInteracting = true;
          renderer.domElement.style.cursor = "grabbing";
        }
      },
      true,
    ); // capture phase — fires before viewer's handler

    renderer.domElement.addEventListener("pointerup", () => {
      this._viewer._gizmoInteracting = false;
      if (!this._gizmo?.dragging && !this._gizmo?.axis) {
        renderer.domElement.style.cursor = "";
      }
    });

    // Disable orbit when dragging gizmo
    this._gizmo.addEventListener("dragging-changed", (e) => {
      if (controls) controls.enabled = !e.value;
      if (e.value) {
        // drag started — snapshot locked values
        const obj = this._gizmo.object;
        if (obj) {
          const propMap = {
            translate: "position",
            rotate: "rotation",
            scale: "scale",
          };
          const prop = propMap[this._gizmoMode];
          if (prop) {
            this._lockedSnapshot = {
              x: obj[prop].x,
              y: obj[prop].y,
              z: obj[prop].z,
            };
          }

          // Whole-object transform — snapshot for undo
          if (!this._subElementType) {
            this._transformUndoSnapshot = {
              position: obj.position.clone(),
              rotation: obj.rotation.clone(),
              scale: obj.scale.clone(),
            };
          }
        }

        // Sub-element drag start — snapshot vertex positions for geometry editing
        // Includes ALL co-located vertices so adjacent faces move together
        if (this._subElementType && obj) {
          // Push undo snapshot before dragging
          const viewer = this._viewer;
          const meshesForUndo = new Set();
          const selArr =
            this._subElementType === "face"
              ? viewer._selectedFaces
              : this._subElementType === "vertex"
                ? viewer._selectedVertices
                : viewer._selectedEdges;
          for (const item of selArr || []) {
            const m = item.mesh;
            if (m && !meshesForUndo.has(m)) {
              meshesForUndo.add(m);
              this._pushUndo(m, `move ${this._subElementType}`);
            }
          }

          this._subDragStart = obj.position.clone();
          this._subScaleStart = obj.scale.clone();
          this._subRotStart = obj.quaternion.clone();
          this._subVertexSnapshot = [];

          if (this._subElementType === "face") {
            for (const f of viewer._selectedFaces || []) {
              const posAttr = f.mesh.geometry.attributes.position;
              // Expand each face vertex to include all co-located vertices
              const allVerts = [];
              for (const vi of f.vertices) {
                for (const cv of this._findColocatedVertices(f.mesh, vi)) {
                  if (!allVerts.find((v) => v.index === cv.index))
                    allVerts.push(cv);
                }
              }
              const centroid = this._computeVertexCentroid(allVerts);
              // Store face group triangle data for highlight updates
              const faceGroup = f._faceGroup || [f.faceIndex];
              const idx = f.mesh.geometry.index;
              const hlTriVerts = []; // per-triangle vertex indices for highlight rebuild
              for (const fi of faceGroup) {
                if (idx)
                  hlTriVerts.push(
                    idx.getX(fi * 3),
                    idx.getX(fi * 3 + 1),
                    idx.getX(fi * 3 + 2),
                  );
                else hlTriVerts.push(fi * 3, fi * 3 + 1, fi * 3 + 2);
              }
              this._subVertexSnapshot.push({
                mesh: f.mesh,
                vertices: allVerts,
                centroid,
                highlight: f._highlight,
                highlightType: "face",
                _hlTriVerts: hlTriVerts,
              });
            }
          } else if (this._subElementType === "vertex") {
            for (const v of viewer._selectedVertices || []) {
              // Expand to all co-located vertices
              const allVerts = this._findColocatedVertices(
                v.mesh,
                v.vertexIndex,
              );
              const centroid = this._computeVertexCentroid(allVerts);
              this._subVertexSnapshot.push({
                mesh: v.mesh,
                vertices: allVerts,
                centroid,
                highlight: v._highlight,
                highlightType: "vertex",
              });
            }
          } else if (this._subElementType === "edge") {
            for (const ed of viewer._selectedEdges || []) {
              // Expand each edge vertex to include all co-located vertices
              const allVerts = [];
              for (const vi of ed.edgeIndices) {
                for (const cv of this._findColocatedVertices(ed.mesh, vi)) {
                  if (!allVerts.find((v) => v.index === cv.index))
                    allVerts.push(cv);
                }
              }
              const centroid = this._computeVertexCentroid(allVerts);
              this._subVertexSnapshot.push({
                mesh: ed.mesh,
                vertices: allVerts,
                centroid,
                highlight: ed._highlight,
                highlightType: "edge",
              });
            }
          }
        }
      }
      if (!e.value) {
        // drag ended — restore cursor
        renderer.domElement.style.cursor = this._gizmoHovered ? "grab" : "";
        this._lockedSnapshot = null;

        // Whole-object transform — push undo with pre-drag snapshot
        if (this._transformUndoSnapshot && this._gizmo.object) {
          const obj = this._gizmo.object;
          this._pushUndoTransform(
            obj,
            `${this._gizmoMode} object`,
            this._transformUndoSnapshot.position,
            this._transformUndoSnapshot.rotation,
            this._transformUndoSnapshot.scale,
          );
          this._transformUndoSnapshot = null;
        }

        // Notify tree to refresh after transform
        this._viewer.dispatchEvent(
          new CustomEvent("scene-changed", {
            detail: { action: "transform" },
            bubbles: true,
            composed: true,
          }),
        );

        // Finalize sub-element drag
        if (this._subDragStart) {
          // Invalidate co-location cache since positions changed
          if (this._subVertexSnapshot) {
            // Push undo snapshot for each affected mesh
            const meshesSnapped = new Set();
            for (const item of this._subVertexSnapshot) {
              if (item.mesh && !meshesSnapped.has(item.mesh)) {
                meshesSnapped.add(item.mesh);
              }
              if (item.mesh) item.mesh.__colocCache = null;
            }
          }
          this._subDragStart = null;
          this._subScaleStart = null;
          this._subRotStart = null;
          this._subVertexSnapshot = null;
        }
      }

      // Drag info overlay (show/hide)
      if (this._gizmoUI && this._gizmo.object) {
        const axis = this._gizmo.axis; // 'X', 'Y', 'Z', 'XY', etc.
        const singleAxis =
          axis && axis.length === 1 ? axis.toLowerCase() : null;
        this._gizmoUI.updateDragInfo({
          isDragging: e.value,
          axis: singleAxis,
          mode: this._gizmoMode,
          object: this._gizmo.object,
          screenPos: singleAxis ? this._getScreenPos(this._gizmo.object) : null,
        });
      }
    });

    // Snap + lock enforcement + live position during drag
    this._gizmo.addEventListener("objectChange", () => {
      const obj = this._gizmo.object;
      if (!obj) return;

      // Snap to grid if enabled
      if (this._gizmoUI && this._gizmoUI.snapEnabled) {
        if (this._gizmoMode === "translate") {
          const snapped = this._gizmoUI.snapToGrid(obj.position);
          obj.position.copy(snapped);
        } else if (this._gizmoMode === "rotate") {
          // Snap rotation to increments based on gridUnit (e.g. 0.5 → 45°, 1.0 → 15°)
          const u = this._gizmoUI.gridUnit;
          const snapDeg = Math.max(1, Math.round(15 / u)) * (Math.PI / 180);
          const axis = this._gizmo.axis;
          if (axis) {
            const a = axis.toLowerCase();
            if (obj.rotation[a] !== undefined) {
              obj.rotation[a] = Math.round(obj.rotation[a] / snapDeg) * snapDeg;
            }
          }
        } else if (this._gizmoMode === "scale") {
          // Snap scale to gridUnit increments
          const u = this._gizmoUI.gridUnit;
          const axis = this._gizmo.axis;
          if (axis) {
            const axes =
              axis.length === 1 ? [axis.toLowerCase()] : ["x", "y", "z"];
            axes.forEach((a) => {
              if (obj.scale[a] !== undefined) {
                obj.scale[a] = Math.max(u, Math.round(obj.scale[a] / u) * u);
              }
            });
          }
        }
      }

      // Enforce locked axes from properties panel
      if (this._gizmoUI) {
        const locks = this._gizmoUI.lockedAxes;
        const propMap = {
          translate: "position",
          rotate: "rotation",
          scale: "scale",
        };
        const prop = propMap[this._gizmoMode];
        if (prop && locks[prop]) {
          const saved = this._lockedSnapshot;
          if (saved) {
            ["x", "y", "z"].forEach((a) => {
              if (locks[prop][a]) obj[prop][a] = saved[a];
            });
          }
        }
      }

      // Update drag info overlay with live value
      if (this._gizmoUI) {
        const axis = this._gizmo.axis;
        const singleAxis =
          axis && axis.length === 1 ? axis.toLowerCase() : null;
        this._gizmoUI.updateDragInfo({
          isDragging: true,
          axis: singleAxis,
          mode: this._gizmoMode,
          object: obj,
          screenPos: singleAxis ? this._getScreenPos(obj) : null,
        });
      }

      // ── Sub-element geometry editing ─────────────────────────
      if (
        this._subElementType &&
        this._subDragStart &&
        this._subVertexSnapshot
      ) {
        // Determine if translate, scale, or rotate mode
        const isScale = this._gizmoMode === "scale";
        const isRotate = this._gizmoMode === "rotate";
        let worldDelta, scaleFactor, rotQuat;
        if (isScale) {
          // Use object scale delta relative to start (uniform)
          scaleFactor = obj.scale.clone();
          if (this._subScaleStart) {
            scaleFactor.x /= this._subScaleStart.x;
            scaleFactor.y /= this._subScaleStart.y;
            scaleFactor.z /= this._subScaleStart.z;
          }
          // Reset object scale so only geometry changes
          if (this._subScaleStart) obj.scale.copy(this._subScaleStart);
        } else if (isRotate) {
          // Compute rotation delta from drag start
          rotQuat = obj.quaternion.clone();
          if (this._subRotStart) {
            const invStart = this._subRotStart.clone().invert();
            rotQuat.premultiply(invStart);
          }
          // Reset pivot rotation so only geometry changes
          if (this._subRotStart) obj.quaternion.copy(this._subRotStart);
        } else {
          worldDelta = new THREE.Vector3().subVectors(
            obj.position,
            this._subDragStart,
          );
        }

        for (const item of this._subVertexSnapshot) {
          const mesh = item.mesh;
          const posAttr = mesh.geometry.attributes.position;

          if (isScale) {
            // Scale selected vertices around their centroid in local space
            const cx = item.centroid.x,
              cy = item.centroid.y,
              cz = item.centroid.z;
            for (const v of item.vertices) {
              posAttr.setXYZ(
                v.index,
                cx + (v.pos.x - cx) * scaleFactor.x,
                cy + (v.pos.y - cy) * scaleFactor.y,
                cz + (v.pos.z - cz) * scaleFactor.z,
              );
            }
          } else if (isRotate) {
            // Rotate selected vertices around their centroid
            // Convert world-space rotation to mesh-local rotation
            const meshWorldQuat = mesh.getWorldQuaternion(
              new THREE.Quaternion(),
            );
            const invMeshQuat = meshWorldQuat.clone().invert();
            const localRotQuat = new THREE.Quaternion()
              .copy(invMeshQuat)
              .multiply(rotQuat)
              .multiply(meshWorldQuat);
            const cx = item.centroid.x,
              cy = item.centroid.y,
              cz = item.centroid.z;
            const offset = new THREE.Vector3();
            for (const v of item.vertices) {
              offset.set(v.pos.x - cx, v.pos.y - cy, v.pos.z - cz);
              offset.applyQuaternion(localRotQuat);
              posAttr.setXYZ(
                v.index,
                cx + offset.x,
                cy + offset.y,
                cz + offset.z,
              );
            }
          } else {
            // Convert world delta to mesh-local delta
            const invRot = new THREE.Matrix4()
              .extractRotation(mesh.matrixWorld)
              .invert();
            const invScale = mesh.getWorldScale(new THREE.Vector3());
            const localDelta = worldDelta.clone().applyMatrix4(invRot);
            localDelta.x /= invScale.x;
            localDelta.y /= invScale.y;
            localDelta.z /= invScale.z;

            // Apply delta to each vertex (from snapshot baseline)
            for (const v of item.vertices) {
              posAttr.setXYZ(
                v.index,
                v.pos.x + localDelta.x,
                v.pos.y + localDelta.y,
                v.pos.z + localDelta.z,
              );
            }
          }
          posAttr.needsUpdate = true;
          mesh.geometry.computeVertexNormals();
          mesh.geometry.computeBoundingSphere();
          if (mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();

          // Update highlight visuals — read actual geometry positions (works for both translate + scale)
          if (item.highlightType === "vertex" && item.highlight) {
            const wp = new THREE.Vector3().fromBufferAttribute(
              posAttr,
              item.vertices[0].index,
            );
            mesh.localToWorld(wp);
            item.highlight.position.copy(wp);
          } else if (item.highlightType === "face" && item.highlight) {
            const hPosAttr = item.highlight.geometry.attributes.position;
            const triVerts = item._hlTriVerts || [];
            for (let i = 0; i < triVerts.length && i < hPosAttr.count; i++) {
              const wp = new THREE.Vector3().fromBufferAttribute(
                posAttr,
                triVerts[i],
              );
              mesh.localToWorld(wp);
              hPosAttr.setXYZ(i, wp.x, wp.y, wp.z);
            }
            hPosAttr.needsUpdate = true;
          } else if (item.highlightType === "edge" && item.highlight) {
            const hPosAttr = item.highlight.geometry.attributes.position;
            for (let i = 0; i < item.vertices.length && i < 2; i++) {
              const wp = new THREE.Vector3().fromBufferAttribute(
                posAttr,
                item.vertices[i].index,
              );
              mesh.localToWorld(wp);
              hPosAttr.setXYZ(i, wp.x, wp.y, wp.z);
            }
            hPosAttr.needsUpdate = true;
          }
        }
      }
    });

    // Sync with viewer selection (single or multi)
    this._viewer.addEventListener("object-selected", (e) => {
      if (!this._gizmoMode) return;
      // Skip object-level gizmo attach if in sub-element mode
      if (this._viewer.selectionMode && this._viewer.selectionMode !== "object")
        return;
      // Reset sub-element gizmo constraints
      this._resetSubElementGizmo();
      const objects =
        e.detail.objects || (e.detail.object ? [e.detail.object] : []);
      if (objects.length === 0) {
        this._gizmo.detach();
        return;
      }
      if (objects.length === 1) {
        // Single selection — attach directly
        this._gizmo.attach(objects[0]);
        this._multiPivot = null;
      } else {
        // Multi-selection — create/update pivot at center
        this._attachToMultiCenter(objects);
      }
    });

    // ── Face selection → position gizmo on face center+normal ──
    this._facePivot = null;
    this._viewer.addEventListener("face-selected", (e) => {
      // Auto-enable gizmo in sub-element mode
      if (!this._gizmoMode) this.enableGizmo("translate");
      const { faces } = e.detail;
      this._clearFacePivot();
      if (!faces || faces.length === 0) {
        this._gizmo.detach();
        return;
      }
      // Center gizmo at the centroid of selected faces, oriented to first face normal
      const center = new THREE.Vector3();
      faces.forEach((f) => center.add(f.center));
      center.divideScalar(faces.length);

      const pivot = new THREE.Group();
      pivot.name = "__smv_face_pivot";
      pivot.position.copy(center);

      // Orient pivot so Z-axis aligns with face normal (first selected face)
      const normal = faces[0].normal.clone().normalize();
      const up = new THREE.Vector3(0, 1, 0);
      if (Math.abs(normal.dot(up)) > 0.99) up.set(1, 0, 0);
      const quat = new THREE.Quaternion();
      const mat4 = new THREE.Matrix4().lookAt(
        new THREE.Vector3(0, 0, 0),
        normal,
        up,
      );
      quat.setFromRotationMatrix(mat4);
      pivot.quaternion.copy(quat);

      this._viewer.scene.add(pivot);
      this._facePivot = pivot;
      this._gizmo.attach(pivot);
      this._configureSubElementGizmo("face");
    });

    // ── Vertex selection → position gizmo on vertex ──
    this._vertexPivot = null;
    this._viewer.addEventListener("vertex-selected", (e) => {
      // Auto-enable gizmo in sub-element mode
      if (!this._gizmoMode) this.enableGizmo("translate");
      const { vertices } = e.detail;
      this._clearVertexPivot();
      if (!vertices || vertices.length === 0) {
        this._gizmo.detach();
        return;
      }
      // Center at the average position
      const center = new THREE.Vector3();
      vertices.forEach((v) => center.add(v.position));
      center.divideScalar(vertices.length);

      const pivot = new THREE.Group();
      pivot.name = "__smv_vertex_pivot";
      pivot.position.copy(center);
      this._viewer.scene.add(pivot);
      this._vertexPivot = pivot;
      this._gizmo.attach(pivot);
      this._configureSubElementGizmo("vertex");
    });

    // ── Edge selection → position gizmo on edge midpoint ──
    this._edgePivot = null;
    this._viewer.addEventListener("edge-selected", (e) => {
      // Auto-enable gizmo in sub-element mode
      if (!this._gizmoMode) this.enableGizmo("translate");
      const { edges } = e.detail;
      this._clearEdgePivot();
      if (!edges || edges.length === 0) {
        this._gizmo.detach();
        return;
      }
      // Center at average midpoints
      const center = new THREE.Vector3();
      edges.forEach((ed) => {
        const mid = new THREE.Vector3()
          .addVectors(ed.positions[0], ed.positions[1])
          .multiplyScalar(0.5);
        center.add(mid);
      });
      center.divideScalar(edges.length);

      // Orient along first edge direction
      const pivot = new THREE.Group();
      pivot.name = "__smv_edge_pivot";
      pivot.position.copy(center);

      if (edges[0].positions.length === 2) {
        const dir = new THREE.Vector3()
          .subVectors(edges[0].positions[1], edges[0].positions[0])
          .normalize();
        const up = new THREE.Vector3(0, 1, 0);
        if (Math.abs(dir.dot(up)) > 0.99) up.set(1, 0, 0);
        const mat4 = new THREE.Matrix4().lookAt(
          new THREE.Vector3(0, 0, 0),
          dir,
          up,
        );
        pivot.quaternion.setFromRotationMatrix(mat4);
      }

      this._viewer.scene.add(pivot);
      this._edgePivot = pivot;
      this._gizmo.attach(pivot);
      this._configureSubElementGizmo("edge");
    });
  }

  _clearFacePivot() {
    if (this._facePivot) {
      this._gizmo.detach();
      this._viewer.scene.remove(this._facePivot);
      this._facePivot = null;
    }
  }

  _clearVertexPivot() {
    if (this._vertexPivot) {
      this._gizmo.detach();
      this._viewer.scene.remove(this._vertexPivot);
      this._vertexPivot = null;
    }
  }

  _clearEdgePivot() {
    if (this._edgePivot) {
      this._gizmo.detach();
      this._viewer.scene.remove(this._edgePivot);
      this._edgePivot = null;
    }
  }

  /**
   * Find ALL vertex indices in a mesh that share the same position as the
   * given vertex index (within epsilon). This is critical for meshes like
   * BoxGeometry where corner vertices are duplicated per-face for normals.
   * Moving all co-located vertices keeps the mesh as one solid object.
   */
  _findColocatedVertices(mesh, vertexIndex, epsilon = 1e-4) {
    const posAttr = mesh.geometry.attributes.position;
    const refPos = new THREE.Vector3().fromBufferAttribute(
      posAttr,
      vertexIndex,
    );
    const results = [];
    const tmp = new THREE.Vector3();
    const eps2 = epsilon * epsilon;

    // Use cache per mesh to avoid re-scanning for every vertex
    if (!mesh.__colocCache) mesh.__colocCache = new Map();
    const cached = mesh.__colocCache.get(vertexIndex);
    if (cached)
      return cached.map((c) => ({
        index: c,
        pos: new THREE.Vector3().fromBufferAttribute(posAttr, c),
      }));

    for (let i = 0; i < posAttr.count; i++) {
      tmp.fromBufferAttribute(posAttr, i);
      if (tmp.distanceToSquared(refPos) < eps2) {
        results.push(i);
      }
    }

    // Cache the index list for this vertex and all its co-located siblings
    for (const idx of results) {
      mesh.__colocCache.set(idx, results);
    }

    return results.map((i) => ({
      index: i,
      pos: new THREE.Vector3().fromBufferAttribute(posAttr, i),
    }));
  }

  /** Compute centroid of a vertex snapshot array [{index, pos}, ...] */
  _computeVertexCentroid(verts) {
    const c = new THREE.Vector3();
    for (const v of verts) c.add(v.pos);
    if (verts.length > 0) c.divideScalar(verts.length);
    return c;
  }

  /**
   * Configure gizmo for sub-element editing: restrict modes, axes, and size.
   * Vertex → translate + scale, all axes, half size
   * Face   → translate all axes (shared verts keep mesh connected); scale XY
   * Edge   → translate all axes, half size; scale along edge (Z)
   */
  _configureSubElementGizmo(type) {
    if (!this._gizmo) return;
    this._subElementType = type;

    // Reduce gizmo size for precision sub-element work
    this._gizmo.setSize(0.55);

    if (type === "vertex") {
      // Vertex: translate only, all axes
      this._gizmo.setMode("translate");
      this._gizmoMode = "translate";
      this._gizmo.showX = true;
      this._gizmo.showY = true;
      this._gizmo.showZ = true;
    } else if (type === "face") {
      // Face: translate all axes (shared vertices keep mesh connected)
      this._gizmo.setMode("translate");
      this._gizmoMode = "translate";
      this._gizmo.showX = true;
      this._gizmo.showY = true;
      this._gizmo.showZ = true;
    } else if (type === "edge") {
      // Edge: translate all axes
      this._gizmo.setMode("translate");
      this._gizmoMode = "translate";
      this._gizmo.showX = true;
      this._gizmo.showY = true;
      this._gizmo.showZ = true;
    }
  }

  /** Reset gizmo to full object-level configuration */
  _resetSubElementGizmo() {
    this._subElementType = null;
    this._subElementData = null;
    this._subDragStart = null;
    this._subScaleStart = null;
    this._subVertexSnapshot = null;
    if (!this._gizmo) return;
    this._gizmo.setSize(1.0);
    this._gizmo.showX = true;
    this._gizmo.showY = true;
    this._gizmo.showZ = true;
  }

  /** Allowed gizmo modes per sub-element type */
  _getAllowedModes() {
    // All modes available in all modes (object + sub-element)
    return ["translate", "rotate", "scale"];
  }

  /** Update axis visibility for the current sub-element type and gizmo mode */
  _applySubElementAxes() {
    if (!this._gizmo || !this._subElementType) return;
    // All sub-element types: all axes for all modes
    this._gizmo.showX = true;
    this._gizmo.showY = true;
    this._gizmo.showZ = true;
  }

  /**
   * Enlarge the invisible picker meshes inside TransformControls
   * so the gizmo axes are easier to grab with the mouse.
   * @param {number} factor - Scale multiplier (e.g. 1.8 = 80% larger hit area)
   */
  _enlargeGizmoPickers(factor) {
    if (!this._gizmo) return;
    const gizmoRoot = this._gizmo.children[0]; // TransformControlsGizmo
    if (!gizmoRoot || !gizmoRoot.picker) return;
    for (const mode of ["translate", "rotate", "scale"]) {
      const pickerGroup = gizmoRoot.picker[mode];
      if (!pickerGroup) continue;
      pickerGroup.children.forEach((child) => {
        child.scale.multiplyScalar(factor);
      });
    }
  }

  /** @returns {boolean} Whether the gizmo is currently hovered or dragging */
  get isGizmoActive() {
    return this._gizmoHovered || !!this._gizmo?.dragging;
  }

  /** Attach gizmo to a pivot at the center of multiple objects */
  _attachToMultiCenter(objects) {
    const scene = this._viewer.scene;
    if (!scene) return;

    // Remove old pivot
    if (this._multiPivot) {
      this._gizmo.detach();
      scene.remove(this._multiPivot);
      this._multiPivot = null;
    }

    // Calculate center of all selection bounding boxes
    const box = new THREE.Box3();
    objects.forEach((obj) => box.expandByObject(obj));
    const center = box.getCenter(new THREE.Vector3());

    // Create invisible pivot and parent selected objects
    const pivot = new THREE.Group();
    pivot.name = "__smv_multi_pivot";
    pivot.position.copy(center);
    scene.add(pivot);

    // Store original world positions
    this._multiObjects = objects;
    this._multiOrigParents = objects.map((o) => o.parent);
    this._multiOrigPositions = objects.map((o) => o.position.clone());

    // Re-parent objects under the pivot (relative positioning)
    objects.forEach((obj) => {
      const worldPos = new THREE.Vector3();
      obj.getWorldPosition(worldPos);
      pivot.attach(obj); // auto-adjusts local position
    });

    this._multiPivot = pivot;
    this._gizmo.attach(pivot);
  }

  /** Detach multi-selection pivot, restoring original parents */
  _detachMultiPivot() {
    if (!this._multiPivot || !this._multiObjects) return;
    const scene = this._viewer.scene;

    this._multiObjects.forEach((obj, i) => {
      const parent = this._multiOrigParents[i] || scene;
      parent.attach(obj);
    });

    scene.remove(this._multiPivot);
    this._multiPivot = null;
    this._multiObjects = null;
    this._multiOrigParents = null;
    this._multiOrigPositions = null;
  }

  /**
   * Enable transform gizmo
   * @param {'translate'|'rotate'|'scale'} mode
   */
  enableGizmo(mode = "translate") {
    if (!this._gizmo) return;

    // Enforce allowed modes for sub-element editing
    const allowed = this._getAllowedModes();
    if (!allowed.includes(mode)) mode = allowed[0];

    this._gizmoMode = mode;
    this._gizmo.setMode(mode);
    this._gizmo.visible = true;
    this._gizmo.enabled = true;

    // Apply sub-element axis constraints
    if (this._subElementType) {
      this._gizmo.setSize(0.55);
      this._applySubElementAxes();
    }

    // Attach to current selection
    const objects = this._viewer.selectedObjects || [];
    if (objects.length === 1) {
      this._gizmo.attach(objects[0]);
      this._multiPivot = null;
    } else if (objects.length > 1) {
      this._attachToMultiCenter(objects);
    }
  }

  /**
   * Disable transform gizmo
   */
  disableGizmo() {
    if (!this._gizmo) return;

    this._gizmoMode = null;
    this._gizmo.detach();
    this._gizmo.visible = false;
    this._gizmo.enabled = false;
    this._detachMultiPivot();
  }

  /** Get screen position of a 3D object for overlay placement */
  _getScreenPos(obj) {
    const pos = new THREE.Vector3();
    obj.getWorldPosition(pos);
    pos.project(this._viewer.camera);
    const rect = this._viewer.renderer.domElement.getBoundingClientRect();
    return {
      x: Math.round((pos.x * 0.5 + 0.5) * rect.width),
      y: Math.round((-pos.y * 0.5 + 0.5) * rect.height),
    };
  }

  /**
   * Toggle gizmo mode, cycling through allowed modes → off
   * @returns {string|null} Current mode after toggle
   */
  toggleGizmoMode() {
    const allowed = this._getAllowedModes();
    const modes = [...allowed, null];
    const idx = modes.indexOf(this._gizmoMode);
    const next = modes[(idx + 1) % modes.length];

    if (next) {
      this.enableGizmo(next);
    } else {
      this.disableGizmo();
    }
    return next;
  }

  /** @returns {string|null} Current gizmo mode */
  get gizmoMode() {
    return this._gizmoMode;
  }

  // ─── Primitive Creation ──────────────────────────────────────

  /**
   * Add a primitive to the scene
   * @param {'cube'|'sphere'|'cylinder'|'plane'|'torus'|'cone'|'circle'} type
   * @param {object} [options] - { size, color, position, name }
   * @returns {THREE.Mesh}
   */
  addPrimitive(type, options = {}) {
    const { scene } = this._viewer;
    if (!scene) return null;

    const size = options.size || 1;
    const color = options.color || "#6d9eeb";
    const pos = options.position || [0, size / 2, 0];
    const name = options.name || `${type}_${Date.now().toString(36)}`;

    let geometry;
    switch (type) {
      case "cube":
        geometry = new THREE.BoxGeometry(size, size, size);
        break;
      case "sphere":
        geometry = new THREE.SphereGeometry(size / 2, 32, 32);
        break;
      case "cylinder":
        geometry = new THREE.CylinderGeometry(size / 2, size / 2, size, 32);
        break;
      case "plane":
        geometry = new THREE.PlaneGeometry(size * 2, size * 2);
        break;
      case "circle":
        geometry = new THREE.CircleGeometry(size, 32);
        break;
      case "torus":
        geometry = new THREE.TorusGeometry(size / 2, size / 6, 16, 48);
        break;
      case "cone":
        geometry = new THREE.ConeGeometry(size / 2, size, 32);
        break;
      default:
        geometry = new THREE.BoxGeometry(size, size, size);
    }

    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: 0.5,
      metalness: 0.1,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (options.rotation) {
      mesh.rotation.set(
        options.rotation[0],
        options.rotation[1],
        options.rotation[2],
      );
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    scene.add(mesh);

    // Track for undo
    this._pushUndoAddObject(mesh);

    // Auto-select the new primitive
    this._viewer.selectByUuid(mesh.uuid);

    // Notify tree to rebuild (scene structure changed)
    this._viewer.dispatchEvent(
      new CustomEvent("scene-changed", {
        detail: { action: "add", object: mesh },
      }),
    );

    return mesh;
  }

  /**
   * Snapshot a mesh's full geometry state for undo/redo
   * @param {THREE.Mesh} mesh
   * @param {string} action - description e.g. "move face", "delete face"
   */
  _pushUndo(mesh, action) {
    if (!mesh || !mesh.geometry) return;
    const geo = mesh.geometry;
    const snapshot = {
      type: "geometry",
      mesh,
      action,
      ts: Date.now(),
      index: geo.index ? geo.index.array.slice() : null,
      position: geo.attributes.position.array.slice(),
      normal: geo.attributes.normal
        ? geo.attributes.normal.array.slice()
        : null,
      uv: geo.attributes.uv ? geo.attributes.uv.array.slice() : null,
    };
    this._undoStack.push(snapshot);
    if (this._undoStack.length > this._maxUndoSteps) this._undoStack.shift();
    this._redoStack = []; // clear redo on new action
    this._fireUndoRedoChanged();
  }

  /**
   * Push an object-add action to undo stack (undo = remove, redo = re-add)
   */
  _pushUndoAddObject(mesh) {
    if (!mesh) return;
    const parent = mesh.parent;
    this._undoStack.push({
      type: "object-add",
      mesh,
      parent,
      action: `add ${mesh.name || mesh.type}`,
      ts: Date.now(),
    });
    if (this._undoStack.length > this._maxUndoSteps) this._undoStack.shift();
    this._redoStack = [];
    this._fireUndoRedoChanged();
  }

  /**
   * Push an object-remove action to undo stack (undo = re-add, redo = remove)
   */
  _pushUndoRemoveObject(mesh, parent) {
    if (!mesh) return;
    this._undoStack.push({
      type: "object-remove",
      mesh,
      parent,
      action: `remove ${mesh.name || mesh.type}`,
      ts: Date.now(),
    });
    if (this._undoStack.length > this._maxUndoSteps) this._undoStack.shift();
    this._redoStack = [];
    this._fireUndoRedoChanged();
  }

  /**
   * Push a transform change to undo stack (position/rotation/scale)
   */
  _pushUndoTransform(mesh, action, oldPos, oldRot, oldScale) {
    if (!mesh) return;
    this._undoStack.push({
      type: "transform",
      mesh,
      action,
      ts: Date.now(),
      oldPosition: oldPos.clone(),
      oldRotation: oldRot.clone(),
      oldScale: oldScale.clone(),
      newPosition: mesh.position.clone(),
      newRotation: mesh.rotation.clone(),
      newScale: mesh.scale.clone(),
    });
    if (this._undoStack.length > this._maxUndoSteps) this._undoStack.shift();
    this._redoStack = [];
    this._fireUndoRedoChanged();
  }

  /**
   * Push a material property change to undo stack
   */
  _pushUndoMaterial(mesh, action, propName, oldValue, newValue) {
    if (!mesh || !mesh.material) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    this._undoStack.push({
      type: "material",
      mesh,
      mat,
      action,
      ts: Date.now(),
      propName,
      oldValue,
      newValue,
    });
    if (this._undoStack.length > this._maxUndoSteps) this._undoStack.shift();
    this._redoStack = [];
    this._fireUndoRedoChanged();
  }

  /**
   * Push a selection change to undo stack
   * @param {string} action - e.g. "select Box", "deselect"
   * @param {string[]} oldUuids - previous selection UUIDs
   * @param {string[]} newUuids - new selection UUIDs
   */
  _pushUndoSelection(action, oldUuids, newUuids) {
    this._undoStack.push({
      type: "selection",
      action,
      oldUuids,
      newUuids,
      ts: Date.now(),
    });
    if (this._undoStack.length > this._maxUndoSteps) this._undoStack.shift();
    this._redoStack = [];
    this._fireUndoRedoChanged();
  }

  /**
   * Undo/redo to a specific stack index (for history panel click).
   * index is 0-based into the undo stack. Undoes everything above that index.
   */
  undoToIndex(targetIndex) {
    const count = this._undoStack.length - 1 - targetIndex;
    for (let i = 0; i < count; i++) {
      if (!this.undo()) break;
    }
  }

  /** Fire the undo-redo-changed event with current stack info */
  _fireUndoRedoChanged() {
    this._viewer.dispatchEvent(
      new CustomEvent("undo-redo-changed", {
        detail: {
          canUndo: this._undoStack.length > 0,
          canRedo: this._redoStack.length > 0,
          undoActions: this._undoStack.map((s) => ({
            action: s.action,
            type: s.type,
            ts: s.ts || 0,
            mesh: s.mesh?.name || s.mesh?.type || "",
          })),
          redoActions: this._redoStack.map((s) => ({
            action: s.action,
            type: s.type,
            ts: s.ts || 0,
            mesh: s.mesh?.name || s.mesh?.type || "",
          })),
        },
      }),
    );
  }

  /** Restore a geometry snapshot (handles different array sizes after delete) */
  _restoreSnapshot(snapshot) {
    const geo = snapshot.mesh.geometry;

    // Position — may differ in size after delete (non-indexed)
    if (snapshot.position.length !== geo.attributes.position.array.length) {
      geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(snapshot.position.slice(), 3),
      );
    } else {
      geo.attributes.position.array.set(snapshot.position);
      geo.attributes.position.needsUpdate = true;
    }

    // Normal
    if (snapshot.normal) {
      if (
        !geo.attributes.normal ||
        snapshot.normal.length !== geo.attributes.normal.array.length
      ) {
        geo.setAttribute(
          "normal",
          new THREE.Float32BufferAttribute(snapshot.normal.slice(), 3),
        );
      } else {
        geo.attributes.normal.array.set(snapshot.normal);
        geo.attributes.normal.needsUpdate = true;
      }
    }

    // UV
    if (snapshot.uv) {
      if (
        !geo.attributes.uv ||
        snapshot.uv.length !== geo.attributes.uv.array.length
      ) {
        geo.setAttribute(
          "uv",
          new THREE.Float32BufferAttribute(snapshot.uv.slice(), 2),
        );
      } else {
        geo.attributes.uv.array.set(snapshot.uv);
        geo.attributes.uv.needsUpdate = true;
      }
    }

    // Index — may differ in size after face deletion
    if (snapshot.index !== null) {
      if (!geo.index || snapshot.index.length !== geo.index.array.length) {
        geo.setIndex(
          new THREE.BufferAttribute(new Uint32Array(snapshot.index), 1),
        );
      } else {
        geo.index.array.set(snapshot.index);
        geo.index.needsUpdate = true;
      }
    } else if (geo.index) {
      geo.setIndex(null);
    }

    // Clear groups that may have been added for dual-material rendering
    geo.clearGroups();

    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    if (geo.boundingBox) geo.computeBoundingBox();
    snapshot.mesh.__colocCache = null;
  }

  /** Undo the last change */
  undo() {
    if (this._undoStack.length === 0) return false;
    const snapshot = this._undoStack.pop();

    if (snapshot.type === "object-add") {
      // Undo add = remove the object
      if (snapshot.mesh.parent) snapshot.mesh.parent.remove(snapshot.mesh);
      this._redoStack.push({ ...snapshot });
      if (this._gizmo) this._gizmo.detach();
      this._viewer.clearSelection();
      this._viewer.dispatchEvent(
        new CustomEvent("scene-changed", { detail: { action: "remove" } }),
      );
    } else if (snapshot.type === "object-remove") {
      // Undo remove = re-add the object
      (snapshot.parent || this._viewer.scene).add(snapshot.mesh);
      this._redoStack.push({ ...snapshot });
      this._viewer.selectByUuid(snapshot.mesh.uuid);
      this._viewer.dispatchEvent(
        new CustomEvent("scene-changed", {
          detail: { action: "add", object: snapshot.mesh },
        }),
      );
    } else if (snapshot.type === "material") {
      // Undo material change = restore old value
      const mat = snapshot.mat;
      const curValue = this._getMaterialProp(mat, snapshot.propName);
      this._setMaterialProp(mat, snapshot.propName, snapshot.oldValue);
      snapshot.mesh.material.needsUpdate = true;
      this._redoStack.push({
        ...snapshot,
        oldValue: curValue,
        newValue: snapshot.oldValue,
      });
    } else if (snapshot.type === "transform") {
      // Undo transform = restore old position/rotation/scale
      const m = snapshot.mesh;
      const curPos = m.position.clone();
      const curRot = m.rotation.clone();
      const curScl = m.scale.clone();
      m.position.copy(snapshot.oldPosition);
      m.rotation.copy(snapshot.oldRotation);
      m.scale.copy(snapshot.oldScale);
      this._redoStack.push({
        ...snapshot,
        oldPosition: curPos,
        oldRotation: curRot,
        oldScale: curScl,
        newPosition: snapshot.oldPosition.clone(),
        newRotation: snapshot.oldRotation.clone(),
        newScale: snapshot.oldScale.clone(),
      });
      if (this._gizmo && this._gizmo.object === m) {
        this._gizmo.detach();
        this._gizmo.attach(m);
      }
    } else if (snapshot.type === "selection") {
      // Undo selection = restore old selection
      this._redoStack.push({ ...snapshot });
      this._restoreSelection(snapshot.oldUuids);
      this._fireUndoRedoChanged();
      return true;
    } else {
      // Geometry snapshot (original behavior)
      const geo = snapshot.mesh.geometry;
      this._redoStack.push({
        type: "geometry",
        mesh: snapshot.mesh,
        action: snapshot.action,
        index: geo.index ? geo.index.array.slice() : null,
        position: geo.attributes.position.array.slice(),
        normal: geo.attributes.normal
          ? geo.attributes.normal.array.slice()
          : null,
        uv: geo.attributes.uv ? geo.attributes.uv.array.slice() : null,
      });
      this._restoreSnapshot(snapshot);
    }

    // Clear selection highlights (they reference old geometry state)
    if (this._viewer._clearSubElements) this._viewer._clearSubElements();
    this._fireUndoRedoChanged();
    return true;
  }

  /** Redo the last undone change */
  redo() {
    if (this._redoStack.length === 0) return false;
    const snapshot = this._redoStack.pop();

    if (snapshot.type === "object-add") {
      // Redo add = re-add the object
      (snapshot.parent || this._viewer.scene).add(snapshot.mesh);
      this._undoStack.push({ ...snapshot });
      this._viewer.selectByUuid(snapshot.mesh.uuid);
      this._viewer.dispatchEvent(
        new CustomEvent("scene-changed", {
          detail: { action: "add", object: snapshot.mesh },
        }),
      );
    } else if (snapshot.type === "object-remove") {
      // Redo remove = remove the object again
      if (snapshot.mesh.parent) snapshot.mesh.parent.remove(snapshot.mesh);
      this._undoStack.push({ ...snapshot });
      if (this._gizmo) this._gizmo.detach();
      this._viewer.clearSelection();
      this._viewer.dispatchEvent(
        new CustomEvent("scene-changed", { detail: { action: "remove" } }),
      );
    } else if (snapshot.type === "material") {
      // Redo material change = apply new value
      const mat = snapshot.mat;
      const curValue = this._getMaterialProp(mat, snapshot.propName);
      this._setMaterialProp(mat, snapshot.propName, snapshot.newValue);
      snapshot.mesh.material.needsUpdate = true;
      this._undoStack.push({
        ...snapshot,
        oldValue: curValue,
        newValue: snapshot.newValue,
      });
    } else if (snapshot.type === "transform") {
      // Redo transform = apply new position/rotation/scale
      const m = snapshot.mesh;
      const curPos = m.position.clone();
      const curRot = m.rotation.clone();
      const curScl = m.scale.clone();
      m.position.copy(snapshot.newPosition);
      m.rotation.copy(snapshot.newRotation);
      m.scale.copy(snapshot.newScale);
      this._undoStack.push({
        ...snapshot,
        oldPosition: curPos,
        oldRotation: curRot,
        oldScale: curScl,
      });
      if (this._gizmo && this._gizmo.object === m) {
        this._gizmo.detach();
        this._gizmo.attach(m);
      }
    } else if (snapshot.type === "selection") {
      // Redo selection = apply new selection
      this._undoStack.push({ ...snapshot });
      this._restoreSelection(snapshot.newUuids);
      this._fireUndoRedoChanged();
      return true;
    } else {
      // Geometry snapshot (original behavior)
      const geo = snapshot.mesh.geometry;
      this._undoStack.push({
        type: "geometry",
        mesh: snapshot.mesh,
        action: snapshot.action,
        index: geo.index ? geo.index.array.slice() : null,
        position: geo.attributes.position.array.slice(),
        normal: geo.attributes.normal
          ? geo.attributes.normal.array.slice()
          : null,
        uv: geo.attributes.uv ? geo.attributes.uv.array.slice() : null,
      });
      this._restoreSnapshot(snapshot);
    }

    if (this._viewer._clearSubElements) this._viewer._clearSubElements();
    this._fireUndoRedoChanged();
    return true;
  }

  /** Get a material property value (supports Color objects) */
  _getMaterialProp(mat, propName) {
    const val = mat[propName];
    if (val && val.isColor) return val.clone();
    return val;
  }

  /** Set a material property value (supports Color objects) */
  _setMaterialProp(mat, propName, value) {
    if (value && value.isColor) {
      if (mat[propName] && mat[propName].isColor) mat[propName].copy(value);
      else mat[propName] = value.clone();
    } else {
      mat[propName] = value;
      if (propName === "opacity") mat.transparent = value < 1;
      if (propName === "side") mat.side = value;
    }
  }

  /** Restore selection from an array of UUIDs */
  _restoreSelection(uuids) {
    if (!uuids || uuids.length === 0) {
      this._viewer.clearSelection();
      return;
    }
    // Suppress selection undo tracking during restore
    this._restoringSelection = true;
    this._viewer.clearSelection();
    for (let i = 0; i < uuids.length; i++) {
      if (i === 0) {
        this._viewer.selectByUuid(uuids[i]);
      } else {
        this._viewer.toggleSelectionByUuid(uuids[i]);
      }
    }
    this._restoringSelection = false;
  }

  // ─── Sub-Element Deletion ────────────────────────────────────

  /**
   * Delete selected faces from the mesh geometry.
   * Removes face triangles from the index buffer, keeps mesh as one solid.
   */
  deleteSelectedFaces() {
    const viewer = this._viewer;
    const faces = viewer._selectedFaces || [];
    if (faces.length === 0) return false;

    // Group face deletions by mesh — include all triangles from face groups
    const byMesh = new Map();
    for (const f of faces) {
      if (!byMesh.has(f.mesh)) byMesh.set(f.mesh, []);
      const group = f._faceGroup || [f.faceIndex];
      for (const fi of group) {
        byMesh.get(f.mesh).push(fi);
      }
    }

    for (const [mesh, faceIndices] of byMesh) {
      this._pushUndo(mesh, "delete face");
      const geo = mesh.geometry;
      const idx = geo.index;

      if (idx) {
        // Indexed geometry — remove the face triplets
        const oldArr = idx.array;
        const removeSet = new Set(faceIndices);
        const newIndices = [];
        for (let fi = 0; fi < oldArr.length / 3; fi++) {
          if (!removeSet.has(fi)) {
            newIndices.push(
              oldArr[fi * 3],
              oldArr[fi * 3 + 1],
              oldArr[fi * 3 + 2],
            );
          }
        }
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(newIndices), 1));
        // Groups (e.g. BoxGeometry's 6 face-groups) reference old ranges —
        // clear them so the full index buffer renders as one draw call.
        geo.clearGroups();
      } else {
        // Non-indexed: remove vertex triplets
        const posAttr = geo.attributes.position;
        const removeSet = new Set(faceIndices);
        const newPos = [];
        for (let fi = 0; fi < posAttr.count / 3; fi++) {
          if (!removeSet.has(fi)) {
            for (let v = 0; v < 3; v++) {
              const vi = fi * 3 + v;
              newPos.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
            }
          }
        }
        geo.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(newPos, 3),
        );
        geo.clearGroups();
      }

      // Reset multi-material arrays to single material
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material[0];
      }

      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      if (geo.boundingBox) geo.computeBoundingBox();
      mesh.__colocCache = null;
    }

    viewer._clearSubElements();
    this._clearFacePivot();
    this._gizmo?.detach();
    viewer.dispatchEvent(
      new CustomEvent("scene-changed", { detail: { action: "delete-face" } }),
    );
    return true;
  }

  /**
   * Delete selected vertices and all faces that reference them.
   */
  deleteSelectedVertices() {
    const viewer = this._viewer;
    const verts = viewer._selectedVertices || [];
    if (verts.length === 0) return false;

    const byMesh = new Map();
    for (const v of verts) {
      if (!byMesh.has(v.mesh)) byMesh.set(v.mesh, new Set());
      // Include all co-located vertex indices
      const colocated = this._findColocatedVertices(v.mesh, v.vertexIndex);
      for (const cv of colocated) byMesh.get(v.mesh).add(cv.index);
    }

    for (const [mesh, vertexSet] of byMesh) {
      this._pushUndo(mesh, "delete vertex");
      const geo = mesh.geometry;
      const idx = geo.index;

      if (idx) {
        // Remove all faces referencing any deleted vertex
        const oldArr = idx.array;
        const newIndices = [];
        for (let fi = 0; fi < oldArr.length / 3; fi++) {
          const a = oldArr[fi * 3],
            b = oldArr[fi * 3 + 1],
            c = oldArr[fi * 3 + 2];
          if (!vertexSet.has(a) && !vertexSet.has(b) && !vertexSet.has(c)) {
            newIndices.push(a, b, c);
          }
        }
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(newIndices), 1));
        geo.clearGroups();
      } else {
        const posAttr = geo.attributes.position;
        const newPos = [];
        for (let fi = 0; fi < posAttr.count / 3; fi++) {
          const a = fi * 3,
            b = fi * 3 + 1,
            c = fi * 3 + 2;
          if (!vertexSet.has(a) && !vertexSet.has(b) && !vertexSet.has(c)) {
            for (let v = 0; v < 3; v++) {
              const vi = fi * 3 + v;
              newPos.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
            }
          }
        }
        geo.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(newPos, 3),
        );
        geo.clearGroups();
      }

      if (Array.isArray(mesh.material)) mesh.material = mesh.material[0];
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      if (geo.boundingBox) geo.computeBoundingBox();
      mesh.__colocCache = null;
    }

    viewer._clearSubElements();
    this._clearVertexPivot();
    this._gizmo?.detach();
    viewer.dispatchEvent(
      new CustomEvent("scene-changed", { detail: { action: "delete-vertex" } }),
    );
    return true;
  }

  /**
   * Delete selected edges and all faces that reference them.
   */
  deleteSelectedEdges() {
    const viewer = this._viewer;
    const edges = viewer._selectedEdges || [];
    if (edges.length === 0) return false;

    const byMesh = new Map();
    for (const ed of edges) {
      if (!byMesh.has(ed.mesh)) byMesh.set(ed.mesh, []);
      // Include co-located vertex variants
      const all0 = this._findColocatedVertices(ed.mesh, ed.edgeIndices[0]).map(
        (v) => v.index,
      );
      const all1 = this._findColocatedVertices(ed.mesh, ed.edgeIndices[1]).map(
        (v) => v.index,
      );
      byMesh.get(ed.mesh).push({ v0Set: new Set(all0), v1Set: new Set(all1) });
    }

    for (const [mesh, edgePairs] of byMesh) {
      this._pushUndo(mesh, "delete edge");
      const geo = mesh.geometry;
      const idx = geo.index;

      if (idx) {
        const oldArr = idx.array;
        const newIndices = [];
        for (let fi = 0; fi < oldArr.length / 3; fi++) {
          const a = oldArr[fi * 3],
            b = oldArr[fi * 3 + 1],
            c = oldArr[fi * 3 + 2];
          const tri = [a, b, c];
          let removeThis = false;
          for (const { v0Set, v1Set } of edgePairs) {
            const has0 = tri.some((v) => v0Set.has(v));
            const has1 = tri.some((v) => v1Set.has(v));
            if (has0 && has1) {
              removeThis = true;
              break;
            }
          }
          if (!removeThis) newIndices.push(a, b, c);
        }
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(newIndices), 1));
        geo.clearGroups();
      }

      if (Array.isArray(mesh.material)) mesh.material = mesh.material[0];
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      if (geo.boundingBox) geo.computeBoundingBox();
      mesh.__colocCache = null;
    }

    viewer._clearSubElements();
    this._clearEdgePivot();
    this._gizmo?.detach();
    viewer.dispatchEvent(
      new CustomEvent("scene-changed", { detail: { action: "delete-edge" } }),
    );
    return true;
  }

  /**
   * Remove currently selected object from scene
   * @returns {boolean} true if removed
   */
  removeSelected() {
    const obj = this._viewer.selectedObject;
    if (!obj) return false;

    // Don't remove scene root or cameras
    if (obj.isScene || obj.isCamera) return false;

    const parent = obj.parent;
    if (this._gizmo) this._gizmo.detach();
    this._viewer.clearSelection();

    // Track for undo (before removing, so we keep the reference)
    this._pushUndoRemoveObject(obj, parent);

    parent.remove(obj);

    // Notify tree to rebuild (scene structure changed)
    this._viewer.dispatchEvent(
      new CustomEvent("scene-changed", { detail: { action: "remove" } }),
    );

    return true;
  }

  // ─── Extrude Operations ─────────────────────────────────────

  /**
   * Extrude selected faces along their normals.
   * Duplicates face vertices, creates side quads, sets up gizmo for height drag.
   * @param {number} [initialOffset=0.01] - tiny initial offset so faces aren't coplanar
   * @returns {boolean}
   */
  extrudeSelectedFaces(initialOffset = 0.01) {
    const viewer = this._viewer;
    const faces = viewer._selectedFaces || [];
    if (faces.length === 0) return false;

    // Group by mesh
    const byMesh = new Map();
    for (const f of faces) {
      if (!byMesh.has(f.mesh)) byMesh.set(f.mesh, []);
      byMesh.get(f.mesh).push(f);
    }

    for (const [mesh, meshFaces] of byMesh) {
      this._pushUndo(mesh, "extrude face");
      const geo = mesh.geometry;
      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;
      const uvAttr = geo.attributes.uv;
      const hasIndex = !!geo.index;

      // Collect all vertex data as arrays
      let positions = Array.from(posAttr.array);
      let normals = normAttr ? Array.from(normAttr.array) : [];
      let uvs = uvAttr ? Array.from(uvAttr.array) : [];
      let indices = hasIndex ? Array.from(geo.index.array) : [];

      for (const f of meshFaces) {
        // Get all triangles in this face group
        const faceGroup = f._faceGroup || [f.faceIndex];
        const getTriVerts = (fi) => {
          if (hasIndex) {
            return [
              geo.index.getX(fi * 3),
              geo.index.getX(fi * 3 + 1),
              geo.index.getX(fi * 3 + 2),
            ];
          }
          return [fi * 3, fi * 3 + 1, fi * 3 + 2];
        };

        // Collect all triangles and their vertex indices
        const tris = faceGroup.map((fi) => getTriVerts(fi));

        // Compute face normal from first triangle (local space)
        const [i0, i1, i2] = tris[0];
        const p0 = new THREE.Vector3().fromBufferAttribute(posAttr, i0);
        const p1 = new THREE.Vector3().fromBufferAttribute(posAttr, i1);
        const p2 = new THREE.Vector3().fromBufferAttribute(posAttr, i2);
        const faceNormal = new THREE.Vector3()
          .crossVectors(
            new THREE.Vector3().subVectors(p1, p0),
            new THREE.Vector3().subVectors(p2, p0),
          )
          .normalize();

        // Collect unique vertex indices across all triangles
        const uniqueVerts = [...new Set(tris.flat())];

        // Map old vertex index → new vertex index
        const oldToNew = new Map();
        const baseIdx = positions.length / 3;
        for (let k = 0; k < uniqueVerts.length; k++) {
          const vi = uniqueVerts[k];
          oldToNew.set(vi, baseIdx + k);
          // Duplicate vertex offset along normal
          positions.push(
            positions[vi * 3] + faceNormal.x * initialOffset,
            positions[vi * 3 + 1] + faceNormal.y * initialOffset,
            positions[vi * 3 + 2] + faceNormal.z * initialOffset,
          );
          if (normals.length) {
            normals.push(
              normals[vi * 3],
              normals[vi * 3 + 1],
              normals[vi * 3 + 2],
            );
          }
          if (uvs.length) {
            uvs.push(uvs[vi * 2], uvs[vi * 2 + 1]);
          }
        }

        // Find boundary edges (edges that appear in only one triangle)
        const edgeCount = new Map(); // "min-max" → [origA, origB]
        const posEq = (a, b) => {
          const ax = positions[a * 3],
            ay = positions[a * 3 + 1],
            az = positions[a * 3 + 2];
          const bx = positions[b * 3],
            by = positions[b * 3 + 1],
            bz = positions[b * 3 + 2];
          return (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2 < 1e-8;
        };
        for (const tri of tris) {
          const edges = [
            [tri[0], tri[1]],
            [tri[1], tri[2]],
            [tri[2], tri[0]],
          ];
          for (const [ea, eb] of edges) {
            // Normalize edge key using sorted indices for position-based matching
            const key = ea < eb ? `${ea}-${eb}` : `${eb}-${ea}`;
            edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
          }
        }

        // Also check position-based duplicate edges for co-located vertices
        const boundaryEdges = [];
        for (const [key, count] of edgeCount) {
          if (count === 1) {
            const [sa, sb] = key.split("-").map(Number);
            boundaryEdges.push([sa, sb]);
          }
        }

        if (hasIndex) {
          // New top faces (one per triangle in group)
          for (const tri of tris) {
            indices.push(
              oldToNew.get(tri[0]),
              oldToNew.get(tri[1]),
              oldToNew.get(tri[2]),
            );
          }
          // Side quads along boundary edges only
          for (const [ea, eb] of boundaryEdges) {
            const na = oldToNew.get(ea),
              nb = oldToNew.get(eb);
            indices.push(ea, eb, nb);
            indices.push(ea, nb, na);
          }
        } else {
          // Non-indexed: append vertex triples directly
          const addTri = (v0, v1, v2) => {
            for (const vi of [v0, v1, v2]) {
              positions.push(
                positions[vi * 3],
                positions[vi * 3 + 1],
                positions[vi * 3 + 2],
              );
              if (normals.length)
                normals.push(
                  normals[vi * 3],
                  normals[vi * 3 + 1],
                  normals[vi * 3 + 2],
                );
              if (uvs.length) uvs.push(uvs[vi * 2], uvs[vi * 2 + 1]);
            }
          };
          // Side quads along boundary edges
          for (const [ea, eb] of boundaryEdges) {
            const na = oldToNew.get(ea),
              nb = oldToNew.get(eb);
            addTri(ea, eb, nb);
            addTri(ea, nb, na);
          }
        }
      }

      // Apply to geometry
      geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(new Float32Array(positions), 3),
      );
      if (normals.length)
        geo.setAttribute(
          "normal",
          new THREE.Float32BufferAttribute(new Float32Array(normals), 3),
        );
      if (uvs.length)
        geo.setAttribute(
          "uv",
          new THREE.Float32BufferAttribute(new Float32Array(uvs), 2),
        );
      if (hasIndex)
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));

      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      if (geo.boundingBox) geo.computeBoundingBox();
      mesh.__colocCache = null;
    }

    viewer._clearSubElements();
    this._gizmo?.detach();
    viewer.dispatchEvent(
      new CustomEvent("scene-changed", { detail: { action: "extrude-face" } }),
    );
    return true;
  }

  /**
   * Extrude selected vertices — duplicate and offset along averaged normal
   * @param {number} [initialOffset=0.01]
   * @returns {boolean}
   */
  extrudeSelectedVertices(initialOffset = 0.01) {
    const viewer = this._viewer;
    const verts = viewer._selectedVertices || [];
    if (verts.length === 0) return false;

    const byMesh = new Map();
    for (const v of verts) {
      if (!byMesh.has(v.mesh)) byMesh.set(v.mesh, []);
      byMesh.get(v.mesh).push(v);
    }

    for (const [mesh, meshVerts] of byMesh) {
      this._pushUndo(mesh, "extrude vertex");
      const geo = mesh.geometry;
      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;

      let positions = Array.from(posAttr.array);
      let normals = normAttr ? Array.from(normAttr.array) : [];
      let uvs = geo.attributes.uv ? Array.from(geo.attributes.uv.array) : [];
      let indices = geo.index ? Array.from(geo.index.array) : [];

      for (const v of meshVerts) {
        const vi = v.index;
        // Normal at vertex for direction
        const nx = normals.length ? normals[vi * 3] : 0;
        const ny = normals.length ? normals[vi * 3 + 1] : 1;
        const nz = normals.length ? normals[vi * 3 + 2] : 0;

        const newIdx = positions.length / 3;
        positions.push(
          positions[vi * 3] + nx * initialOffset,
          positions[vi * 3 + 1] + ny * initialOffset,
          positions[vi * 3 + 2] + nz * initialOffset,
        );
        if (normals.length) normals.push(nx, ny, nz);
        if (uvs.length) uvs.push(uvs[vi * 2] || 0, uvs[vi * 2 + 1] || 0);

        // Create an edge (degenerate line-face) between old and new vertex
        // For indexed geometry: add a degenerate triangle
        if (geo.index) {
          indices.push(vi, newIdx, newIdx); // degenerate — visible as edge
        }
      }

      geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(new Float32Array(positions), 3),
      );
      if (normals.length)
        geo.setAttribute(
          "normal",
          new THREE.Float32BufferAttribute(new Float32Array(normals), 3),
        );
      if (uvs.length)
        geo.setAttribute(
          "uv",
          new THREE.Float32BufferAttribute(new Float32Array(uvs), 2),
        );
      if (geo.index)
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));

      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      if (geo.boundingBox) geo.computeBoundingBox();
      mesh.__colocCache = null;
    }

    viewer._clearSubElements();
    this._gizmo?.detach();
    viewer.dispatchEvent(
      new CustomEvent("scene-changed", {
        detail: { action: "extrude-vertex" },
      }),
    );
    return true;
  }

  /**
   * Extrude selected edges — duplicate edge vertices and create quad faces
   * @param {number} [initialOffset=0.01]
   * @returns {boolean}
   */
  extrudeSelectedEdges(initialOffset = 0.01) {
    const viewer = this._viewer;
    const edges = viewer._selectedEdges || [];
    if (edges.length === 0) return false;

    const byMesh = new Map();
    for (const e of edges) {
      if (!byMesh.has(e.mesh)) byMesh.set(e.mesh, []);
      byMesh.get(e.mesh).push(e);
    }

    for (const [mesh, meshEdges] of byMesh) {
      this._pushUndo(mesh, "extrude edge");
      const geo = mesh.geometry;
      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;

      let positions = Array.from(posAttr.array);
      let normals = normAttr ? Array.from(normAttr.array) : [];
      let uvs = geo.attributes.uv ? Array.from(geo.attributes.uv.array) : [];
      let indices = geo.index ? Array.from(geo.index.array) : [];

      for (const e of meshEdges) {
        const [i0, i1] = e.vertices || [e.a, e.b];
        if (i0 === undefined || i1 === undefined) continue;

        // Average normal of both edge verts
        let nx = 0,
          ny = 1,
          nz = 0;
        if (normals.length) {
          nx = (normals[i0 * 3] + normals[i1 * 3]) / 2;
          ny = (normals[i0 * 3 + 1] + normals[i1 * 3 + 1]) / 2;
          nz = (normals[i0 * 3 + 2] + normals[i1 * 3 + 2]) / 2;
          const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          nx /= len;
          ny /= len;
          nz /= len;
        }

        const n0 = positions.length / 3;
        const n1 = n0 + 1;

        // Duplicate both vertices with offset
        for (const vi of [i0, i1]) {
          positions.push(
            positions[vi * 3] + nx * initialOffset,
            positions[vi * 3 + 1] + ny * initialOffset,
            positions[vi * 3 + 2] + nz * initialOffset,
          );
          if (normals.length) normals.push(nx, ny, nz);
          if (uvs.length) uvs.push(uvs[vi * 2] || 0, uvs[vi * 2 + 1] || 0);
        }

        // Create quad (2 triangles) between old edge and new edge
        if (geo.index) {
          indices.push(i0, i1, n1);
          indices.push(i0, n1, n0);
        } else {
          // Non-indexed: push 6 vertices for 2 triangles
          const pushVtx = (vi) => {
            positions.push(
              positions[vi * 3],
              positions[vi * 3 + 1],
              positions[vi * 3 + 2],
            );
            if (normals.length)
              normals.push(
                normals[vi * 3],
                normals[vi * 3 + 1],
                normals[vi * 3 + 2],
              );
            if (uvs.length) uvs.push(uvs[vi * 2] || 0, uvs[vi * 2 + 1] || 0);
          };
          pushVtx(i0);
          pushVtx(i1);
          pushVtx(n1);
          pushVtx(i0);
          pushVtx(n1);
          pushVtx(n0);
        }
      }

      geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(new Float32Array(positions), 3),
      );
      if (normals.length)
        geo.setAttribute(
          "normal",
          new THREE.Float32BufferAttribute(new Float32Array(normals), 3),
        );
      if (uvs.length)
        geo.setAttribute(
          "uv",
          new THREE.Float32BufferAttribute(new Float32Array(uvs), 2),
        );
      if (geo.index)
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));

      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      if (geo.boundingBox) geo.computeBoundingBox();
      mesh.__colocCache = null;
    }

    viewer._clearSubElements();
    this._gizmo?.detach();
    viewer.dispatchEvent(
      new CustomEvent("scene-changed", { detail: { action: "extrude-edge" } }),
    );
    return true;
  }

  /**
   * Public method: record a material property change for undo
   * @param {THREE.Mesh} mesh
   * @param {string} propName - e.g. 'color', 'roughness', 'metalness'
   * @param {*} oldValue
   * @param {*} newValue
   */
  pushMaterialUndo(mesh, propName, oldValue, newValue) {
    this._pushUndoMaterial(
      mesh,
      `change ${propName}`,
      propName,
      oldValue,
      newValue,
    );
  }

  // ─── Camera Presets ──────────────────────────────────────────

  /**
   * Set camera to preset view
   * @param {'front'|'back'|'top'|'bottom'|'left'|'right'|'perspective'} view
   */
  setCameraView(view) {
    this._viewer.setCameraView(view);
  }

  // ─── Wireframe ───────────────────────────────────────────────

  /**
   * Toggle wireframe on selected object or all meshes
   * @param {'selected'|'all'} scope
   * @returns {boolean} wireframe state
   */
  toggleWireframe(scope = "selected") {
    const { scene } = this._viewer;
    if (!scene) return false;

    if (scope === "selected") {
      const obj = this._viewer.selectedObject;
      if (obj && obj.isMesh && obj.material) {
        obj.material.wireframe = !obj.material.wireframe;
        return obj.material.wireframe;
      }
    } else {
      // Toggle all
      let anyWire = false;
      scene.traverse((obj) => {
        if (obj.isMesh && obj.material && !obj.name?.startsWith("__smv_")) {
          anyWire = anyWire || obj.material.wireframe;
        }
      });

      const newState = !anyWire;
      scene.traverse((obj) => {
        if (obj.isMesh && obj.material && !obj.name?.startsWith("__smv_")) {
          obj.material.wireframe = newState;
        }
      });
      return newState;
    }

    return false;
  }

  // ─── GLB Export ──────────────────────────────────────────────

  /**
   * Export scene as GLB file download
   * @param {string} [filename='scene.glb']
   * @returns {Promise<void>}
   */
  async exportGLB(filename = "scene.glb") {
    const { scene } = this._viewer;
    if (!scene) return;

    const exportScene = this._buildExportScene(scene);
    const exporter = new GLTFExporter();

    return new Promise((resolve, reject) => {
      exporter.parse(
        exportScene,
        (buffer) => {
          const blob = new Blob([buffer], { type: "application/octet-stream" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
          resolve();
        },
        (error) => reject(error),
        { binary: true },
      );
    });
  }

  // ─── Screenshot ──────────────────────────────────────────────

  /**
   * Capture current view as PNG download
   * @param {string} [filename='screenshot.png']
   */
  screenshot(filename = "screenshot.png") {
    const dataUrl = this._viewer.screenshot();
    if (!dataUrl) return;

    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    a.click();
  }

  // ─── GLTF (JSON) Export ──────────────────────────────────────

  async exportGLTF(filename = "scene.gltf") {
    const { scene } = this._viewer;
    if (!scene) return;

    const exportScene = this._buildExportScene(scene);
    const exporter = new GLTFExporter();

    return new Promise((resolve, reject) => {
      exporter.parse(
        exportScene,
        async (result) => {
          // result is a JSON object for non-binary GLTF
          const gltfJson = JSON.stringify(result, null, 2);
          const blob = new Blob([gltfJson], { type: "model/gltf+json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
          resolve();
        },
        (error) => reject(error),
        { binary: false },
      );
    });
  }

  // ─── STL Export ──────────────────────────────────────────────

  exportSTL(filename = "scene.stl") {
    const { scene } = this._viewer;
    if (!scene) return;

    const exportScene = this._buildExportScene(scene);
    const exporter = new STLExporter();
    const buffer = exporter.parse(exportScene, { binary: true });
    const blob = new Blob([buffer], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ─── OBJ Export ──────────────────────────────────────────────

  exportOBJ(filename = "scene.obj") {
    const { scene } = this._viewer;
    if (!scene) return;

    const exportScene = this._buildExportScene(scene);
    const exporter = new OBJExporter();
    const objString = exporter.parse(exportScene);
    const blob = new Blob([objString], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ─── OBJ+MTL ZIP Export ─────────────────────────────────────

  async exportOBJZip(filename = "scene") {
    const { scene } = this._viewer;
    if (!scene) return;

    const { default: JSZip } = await import("https://esm.sh/jszip@3.10.1");

    const exportScene = this._buildExportScene(scene);
    const baseName = filename.replace(/\.zip$/i, "").replace(/\.obj$/i, "");
    const objFilename = `${baseName}.obj`;
    const mtlFilename = `${baseName}.mtl`;

    // Collect unique materials and extract textures
    const materials = new Map(); // name → { mat, textureBlob, textureFilename }
    let matIdx = 0;
    exportScene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        const name = m.name || `material_${matIdx}`;
        if (materials.has(name)) continue;
        materials.set(name, {
          mat: m,
          textureBlob: null,
          textureFilename: null,
        });
        matIdx++;
      }
    });

    // Extract textures from materials via canvas
    for (const [name, info] of materials) {
      const tex = info.mat.map;
      if (!tex || !tex.image) continue;
      try {
        const img = tex.image;
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width || 512;
        canvas.height = img.naturalHeight || img.height || 512;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
        if (blob) {
          const safeName = name.replace(/[^a-zA-Z0-9_-]/g, "_");
          info.textureFilename = `${safeName}.png`;
          info.textureBlob = blob;
        }
      } catch (e) {
        console.warn(`[OBJ ZIP] Failed to extract texture for ${name}:`, e);
      }
    }

    // Build MTL content
    let mtlContent = `# SmΔrt 3D Editor Material File\n# ${new Date().toISOString()}\n\n`;
    for (const [name, info] of materials) {
      const m = info.mat;
      const c = m.color || new THREE.Color(0.8, 0.8, 0.8);
      mtlContent += `newmtl ${name}\n`;
      mtlContent += `Kd ${c.r.toFixed(4)} ${c.g.toFixed(4)} ${c.b.toFixed(4)}\n`;
      mtlContent += `Ka 0.2000 0.2000 0.2000\n`;
      mtlContent += `d ${(m.opacity ?? 1).toFixed(4)}\n`;
      mtlContent += `Ns ${((1 - (m.roughness ?? 0.7)) * 100).toFixed(1)}\n`;
      if (info.textureFilename) {
        mtlContent += `map_Kd ${info.textureFilename}\n`;
      }
      mtlContent += `\n`;
    }

    // Build OBJ content with material references
    const exporter = new OBJExporter();
    let objContent = exporter.parse(exportScene);
    objContent =
      `# SmΔrt 3D Editor Export\nmtllib ${mtlFilename}\n` + objContent;

    // Create ZIP
    const zip = new JSZip();
    zip.file(objFilename, objContent);
    zip.file(mtlFilename, mtlContent);
    for (const [, info] of materials) {
      if (info.textureBlob && info.textureFilename) {
        zip.file(info.textureFilename, info.textureBlob);
      }
    }

    // Include skeleton JSON if scene has SkinnedMeshes
    const skelData = this.serializeSceneSkeleton(scene);
    if (skelData) {
      zip.file(`${baseName}_skeleton.json`, JSON.stringify(skelData, null, 2));
      console.log(
        `[OBJ ZIP] Included skeleton: ${skelData.boneCount} bones, ${skelData.meshes.length} meshes`,
      );
    }

    const zipBlob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}.zip`;
    a.click();
    URL.revokeObjectURL(url);

    return {
      filename: `${baseName}.zip`,
      materials: materials.size,
      hasSkeleton: !!skelData,
    };
  }

  // ─── PLY Export ──────────────────────────────────────────────

  exportPLY(filename = "scene.ply") {
    const { scene } = this._viewer;
    if (!scene) return;

    const exportScene = this._buildExportScene(scene);
    const exporter = new PLYExporter();

    return new Promise((resolve) => {
      exporter.parse(
        exportScene,
        (buffer) => {
          const blob = new Blob([buffer], { type: "application/octet-stream" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
          resolve();
        },
        { binary: true },
      );
    });
  }

  // ─── Helper: build export scene ─────────────────────────────

  _buildExportScene(scene) {
    const exportScene = new THREE.Scene();
    scene.children.forEach((child) => {
      if (
        !child.name?.startsWith("__smv_") &&
        !child.isLight &&
        !(child instanceof TransformControls)
      ) {
        const cloned = child.clone(true);
        exportScene.add(cloned);
      }
    });

    // Re-bind SkinnedMesh skeletons in the cloned scene
    // (clone() duplicates bones but doesn't reconnect skeleton references)
    const clonedSkinnedMeshes = [];
    exportScene.traverse((obj) => {
      if (obj.isSkinnedMesh) clonedSkinnedMeshes.push(obj);
    });
    if (clonedSkinnedMeshes.length > 0) {
      // Collect all bones in the export scene by name
      const bonesByName = new Map();
      exportScene.traverse((obj) => {
        if (obj.isBone) bonesByName.set(obj.name, obj);
      });
      // Rebind each SkinnedMesh to bones found in the cloned tree
      for (const sm of clonedSkinnedMeshes) {
        if (!sm.skeleton) continue;
        const newBones = sm.skeleton.bones.map(
          (b) => bonesByName.get(b.name) || b,
        );
        const newSkeleton = new THREE.Skeleton(
          newBones,
          sm.skeleton.boneInverses.map((m) => m.clone()),
        );
        sm.bind(newSkeleton);
      }
    }

    // Convert non-standard materials to MeshStandardMaterial (avoids GLTFExporter warnings)
    exportScene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const converted = mats.map((m) => {
        if (m.isMeshStandardMaterial || m.isMeshBasicMaterial) return m;
        const std = new THREE.MeshStandardMaterial();
        if (m.color) std.color.copy(m.color);
        if (m.map) std.map = m.map;
        if (m.normalMap) std.normalMap = m.normalMap;
        if (m.emissive) std.emissive.copy(m.emissive);
        if (m.opacity !== undefined && m.opacity < 1) {
          std.opacity = m.opacity;
          std.transparent = true;
        }
        std.roughness = m.roughness ?? 0.7;
        std.metalness = m.metalness ?? 0.0;
        std.side = m.side ?? THREE.FrontSide;
        std.name = m.name || "";
        return std;
      });
      obj.material = converted.length === 1 ? converted[0] : converted;
    });
    return exportScene;
  }

  // ─── Skeleton Serialization ─────────────────────────────────

  /**
   * Extract skeleton data from scene SkinnedMeshes as smart-skeleton v2 JSON.
   * Returns null if no SkinnedMesh found.
   * @param {THREE.Scene} [scene]
   * @returns {object|null}
   */
  serializeSceneSkeleton(scene) {
    scene = scene || this._viewer?.scene;
    if (!scene) return null;

    // Find all SkinnedMeshes
    const skinnedMeshes = [];
    scene.traverse((obj) => {
      if (obj.isSkinnedMesh && obj.skeleton) skinnedMeshes.push(obj);
    });
    if (skinnedMeshes.length === 0) return null;

    // Use the first skeleton (they should all share the same bone hierarchy)
    const skeleton = skinnedMeshes[0].skeleton;
    const rootBone = skeleton.bones[0];

    // Build bone index map
    const boneIndexMap = new Map();
    skeleton.bones.forEach((b, i) => boneIndexMap.set(b, i));

    // Serialize bones
    const bonesData = skeleton.bones.map((bone) => ({
      name: bone.name,
      parent:
        bone.parent && boneIndexMap.has(bone.parent)
          ? boneIndexMap.get(bone.parent)
          : -1,
      position: bone.position.toArray(),
      quaternion: bone.quaternion.toArray(),
      scale: bone.scale.toArray(),
    }));

    // Serialize inverse bind matrices
    const boneInverses = skeleton.boneInverses.map((m) => m.toArray());

    // Serialize per-mesh skin data
    const meshesData = [];
    for (const sm of skinnedMeshes) {
      const geom = sm.geometry;
      const siAttr = geom.getAttribute("skinIndex");
      const swAttr = geom.getAttribute("skinWeight");
      if (!siAttr || !swAttr) continue;

      const vertCount = siAttr.count;
      const skinIndices = [];
      const skinWeights = [];
      for (let i = 0; i < vertCount; i++) {
        skinIndices.push([
          siAttr.getX(i),
          siAttr.getY(i),
          siAttr.getZ(i),
          siAttr.getW(i),
        ]);
        skinWeights.push([
          swAttr.getX(i),
          swAttr.getY(i),
          swAttr.getZ(i),
          swAttr.getW(i),
        ]);
      }
      meshesData.push({
        name: sm.name || "mesh",
        vertexCount: vertCount,
        skinIndices,
        skinWeights,
      });
    }

    if (meshesData.length === 0) return null;

    // Build v2 JSON with v1 backward compat (top-level = first mesh)
    return {
      format: "smart-skeleton",
      version: 2,
      boneCount: bonesData.length,
      rootBone: rootBone?.name || bonesData[0]?.name || "root",
      bones: bonesData,
      boneInverses,
      meshes: meshesData,
      vertexCount: meshesData[0].vertexCount,
      skinIndices: meshesData[0].skinIndices,
      skinWeights: meshesData[0].skinWeights,
    };
  }

  // ─── Scene Info ──────────────────────────────────────────────

  /**
   * Get scene statistics
   * @returns {{ meshes, vertices, triangles, materials, textures }}
   */
  getSceneStats() {
    const { scene } = this._viewer;
    if (!scene)
      return {
        meshes: 0,
        vertices: 0,
        triangles: 0,
        materials: 0,
        textures: 0,
      };

    let meshes = 0,
      vertices = 0,
      triangles = 0;
    const matSet = new Set(),
      texSet = new Set();

    scene.traverse((obj) => {
      if (obj.name?.startsWith("__smv_")) return;
      if (obj.isMesh) {
        meshes++;
        const geo = obj.geometry;
        if (geo) {
          if (geo.attributes.position)
            vertices += geo.attributes.position.count;
          if (geo.index) {
            triangles += geo.index.count / 3;
          } else if (geo.attributes.position) {
            triangles += geo.attributes.position.count / 3;
          }
        }
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        mats.forEach((m) => {
          if (m) {
            matSet.add(m.uuid);
            [
              "map",
              "normalMap",
              "roughnessMap",
              "metalnessMap",
              "aoMap",
              "emissiveMap",
            ].forEach((p) => {
              if (m[p]) texSet.add(m[p].uuid);
            });
          }
        });
      }
    });

    return {
      meshes,
      vertices,
      triangles: Math.round(triangles),
      materials: matSet.size,
      textures: texSet.size,
    };
  }

  // ─── Extrude Object (re-extrude with new depth) ──────────────

  /**
   * Re-extrude the selected object's SVG shapes with a new depth.
   * Works on groups containing ExtrudeGeometry meshes (SVG imports).
   * For flat primitives (Plane/Circle), creates an extruded version.
   * @param {number} depth - extrusion depth
   * @returns {{ meshCount: number }|null}
   */
  extrudeObject(depth = 2) {
    const { scene } = this._viewer;
    const selected = this._viewer.selectedObject;
    if (!selected || !scene) return null;

    // Find the top-level group or mesh
    let target = selected;
    while (
      target.parent &&
      target.parent !== scene &&
      target.parent !== this._viewer._model
    ) {
      target = target.parent;
    }

    // Collect meshes with ExtrudeGeometry or flat geometry
    const meshes = [];
    if (target.isMesh) {
      meshes.push(target);
    } else {
      target.traverse((c) => {
        if (c.isMesh) meshes.push(c);
      });
    }

    if (meshes.length === 0) return null;

    let reExtruded = 0;

    for (const mesh of meshes) {
      const geo = mesh.geometry;
      if (!geo) continue;

      // Check if this is an ExtrudeGeometry by looking for the shapes in userData
      // or check parameters
      const params = geo.parameters;
      if (mesh.userData._svgShape) {
        // Flat SVG ShapeGeometry → extrude using the stored shape
        const shape = mesh.userData._svgShape;
        const newGeo = new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: false,
        });
        geo.dispose();
        mesh.geometry = newGeo;
        reExtruded++;
      } else if (params && params.shapes) {
        // Re-extrude with new depth
        const shapes = Array.isArray(params.shapes)
          ? params.shapes
          : [params.shapes];
        const opts = { ...params.options, depth, bevelEnabled: false };
        const newGeo = new THREE.ExtrudeGeometry(shapes, opts);
        geo.dispose();
        mesh.geometry = newGeo;
        reExtruded++;
      } else if (
        geo.type === "PlaneGeometry" ||
        geo.type === "CircleGeometry"
      ) {
        // Convert flat geometry to extruded box/cylinder
        const box = new THREE.Box3().setFromObject(mesh);
        const size = new THREE.Vector3();
        box.getSize(size);
        let newGeo;
        if (geo.type === "PlaneGeometry") {
          newGeo = new THREE.BoxGeometry(size.x || 1, size.y || 1, depth);
        } else {
          const radius = Math.max(size.x, size.y) / 2 || 0.5;
          newGeo = new THREE.CylinderGeometry(radius, radius, depth, 32);
        }
        geo.dispose();
        mesh.geometry = newGeo;
        reExtruded++;
      }
    }

    if (reExtruded > 0) {
      this._pushUndo("extrude-object");
    }

    return { meshCount: reExtruded };
  }

  // ─── Revolve Object (lathe revolution) ──────────────────────

  /**
   * Revolve a 2D profile (from selected mesh) around an axis.
   * Extracts an edge profile from the mesh bounding cross-section,
   * then creates a LatheGeometry.
   * @param {"x"|"y"|"z"} axis - revolution axis
   * @param {number} angle - revolution angle in degrees (1-360)
   * @param {number} segments - number of radial segments
   * @returns {{ mesh: THREE.Mesh }|null}
   */
  revolveObject(axis = "y", angle = 360, segments = 32, pivot = null) {
    const { scene } = this._viewer;
    const selected = this._viewer.selectedObject;
    if (!selected || !scene) return null;

    // Find the top-level group or mesh
    let target = selected;
    while (
      target.parent &&
      target.parent !== scene &&
      target.parent !== this._viewer._model
    ) {
      target = target.parent;
    }

    // Collect all vertices from the object
    const allPoints = [];
    const collectVertices = (obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const pos = obj.geometry.attributes.position;
      if (!pos) return;
      const wm = obj.matrixWorld;
      for (let i = 0; i < pos.count; i++) {
        const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
        v.applyMatrix4(wm);
        // Offset by pivot to make revolution around that point
        if (pivot) v.sub(pivot);
        allPoints.push(v);
      }
    };

    if (target.isMesh) collectVertices(target);
    else target.traverse(collectVertices);

    if (allPoints.length < 2) return null;

    // Extract a 2D profile based on axis
    // For Y-axis: profile is in XY plane (distance from Y-axis, height)
    // For X-axis: profile is in YX plane (distance from X-axis, height along X)
    // For Z-axis: profile is in XZ plane (distance from Z-axis, height along Z)
    const profileMap = new Map(); // height-key → { dist, height }

    for (const p of allPoints) {
      let dist, height;
      if (axis === "y") {
        dist = Math.sqrt(p.x * p.x + p.z * p.z);
        height = p.y;
      } else if (axis === "x") {
        dist = Math.sqrt(p.y * p.y + p.z * p.z);
        height = p.x;
      } else {
        dist = Math.sqrt(p.x * p.x + p.y * p.y);
        height = p.z;
      }

      const key = height.toFixed(3);
      const existing = profileMap.get(key);
      // Keep the outermost point at each height
      if (!existing || dist > existing.dist) {
        profileMap.set(key, { dist, height });
      }
    }

    // Sort profile points by height
    const profileEntries = Array.from(profileMap.values());
    profileEntries.sort((a, b) => a.height - b.height);

    if (profileEntries.length < 2) return null;

    // Convert to THREE.Vector2 array for LatheGeometry (x = radius, y = height)
    const lathePoints = profileEntries.map(
      (p) => new THREE.Vector2(p.dist, p.height),
    );

    // Create LatheGeometry
    const phiLength = (angle / 360) * Math.PI * 2;
    const latheGeo = new THREE.LatheGeometry(
      lathePoints,
      segments,
      0,
      phiLength,
    );

    // Use material from original mesh or default
    let material;
    const firstMesh = target.isMesh ? target : null;
    if (!firstMesh) {
      target.traverse((c) => {
        if (c.isMesh && !firstMesh) material = c.material;
      });
    }
    if (!material && firstMesh) material = firstMesh.material;
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        color: 0x6d9eeb,
        roughness: 0.5,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });
    } else {
      material = material.clone();
    }

    const latheMesh = new THREE.Mesh(latheGeo, material);
    latheMesh.name = `Revolved (${axis.toUpperCase()}, ${angle}°)`;

    // Position at pivot or center of original bounding box
    if (pivot) {
      latheMesh.position.copy(pivot);
    } else {
      const box = new THREE.Box3().setFromObject(target);
      const center = box.getCenter(new THREE.Vector3());
      latheMesh.position.copy(center);
    }

    scene.add(latheMesh);

    this._pushUndo("revolve-object");

    return { mesh: latheMesh };
  }

  // ─── Terrain / Deform ────────────────────────────────────────

  /**
   * Apply terrain-style deformation to flat geometry.
   * Works across all selection modes:
   *  - object: deforms all vertices of selected object (re-tessellates planes)
   *  - face:   deforms only vertices of selected faces
   *  - vertex: deforms only selected vertices
   *  - edge:   deforms only vertices of selected edges
   *
   * @param {string} terrainType - waves|mountains|hills|crater|ripples
   * @param {number} amplitude
   * @param {number} frequency
   * @param {number} segments - used only in object mode to re-tessellate
   * @param {number} directionDeg - direction in degrees
   * @returns {{ vertexCount: number }|null}
   */
  deformTerrain(
    terrainType = "waves",
    amplitude = 1.0,
    frequency = 2.0,
    segments = 50,
    directionDeg = 0,
  ) {
    const { scene } = this._viewer;
    if (!scene) return null;
    const direction = (directionDeg * Math.PI) / 180;
    const mode = this._viewer._selectionMode || "object";

    // ---- Object mode: whole mesh(es) ----
    if (mode === "object") {
      const selected = this._viewer.selectedObject;
      if (!selected) return null;

      let target = selected;
      while (
        target.parent &&
        target.parent !== scene &&
        target.parent !== this._viewer._model
      ) {
        target = target.parent;
      }

      const meshes = [];
      if (target.isMesh) meshes.push(target);
      else
        target.traverse((c) => {
          if (c.isMesh) meshes.push(c);
        });
      if (meshes.length === 0) return null;

      let totalVerts = 0;
      for (const mesh of meshes) {
        this._pushUndo(mesh, "terrain deform");
        const geo = mesh.geometry;

        // Re-tessellate plane/circle with higher segment count
        if (geo.type === "PlaneGeometry" || geo.type === "CircleGeometry") {
          const box = new THREE.Box3().setFromBufferAttribute(
            geo.attributes.position,
          );
          const sz = new THREE.Vector3();
          box.getSize(sz);
          let newGeo;
          if (geo.type === "PlaneGeometry") {
            newGeo = new THREE.PlaneGeometry(
              sz.x || 2,
              sz.y || 2,
              segments,
              segments,
            );
          } else {
            const r = Math.max(sz.x, sz.y) / 2 || 1;
            newGeo = new THREE.CircleGeometry(r, segments);
          }
          // Copy UVs-preserving material
          geo.dispose();
          mesh.geometry = newGeo;
        }

        this._applyTerrainToPositions(
          mesh.geometry.attributes.position,
          null,
          terrainType,
          amplitude,
          frequency,
          direction,
        );
        mesh.geometry.attributes.position.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingSphere();
        totalVerts += mesh.geometry.attributes.position.count;
      }

      this._viewer.dispatchEvent(
        new CustomEvent("scene-changed", {
          detail: { action: "terrain-deform" },
        }),
      );
      return { vertexCount: totalVerts };
    }

    // ---- Sub-element modes: face / vertex / edge ----
    // Collect unique { mesh, vertexIndex } pairs from selection
    const vertMap = new Map(); // mesh.uuid -> { mesh, indices: Set }

    if (mode === "face") {
      for (const f of this._viewer._selectedFaces) {
        if (!vertMap.has(f.mesh.uuid))
          vertMap.set(f.mesh.uuid, { mesh: f.mesh, indices: new Set() });
        const entry = vertMap.get(f.mesh.uuid);
        for (const vi of f.vertices) entry.indices.add(vi);
      }
    } else if (mode === "vertex") {
      for (const v of this._viewer._selectedVertices) {
        if (!vertMap.has(v.mesh.uuid))
          vertMap.set(v.mesh.uuid, { mesh: v.mesh, indices: new Set() });
        vertMap.get(v.mesh.uuid).indices.add(v.vertexIndex);
      }
    } else if (mode === "edge") {
      for (const e of this._viewer._selectedEdges) {
        if (!vertMap.has(e.mesh.uuid))
          vertMap.set(e.mesh.uuid, { mesh: e.mesh, indices: new Set() });
        const entry = vertMap.get(e.mesh.uuid);
        for (const ei of e.edgeIndices) entry.indices.add(ei);
      }
    }

    if (vertMap.size === 0) return null;

    let totalVerts = 0;
    for (const { mesh, indices } of vertMap.values()) {
      this._pushUndo(mesh, "terrain deform");
      this._applyTerrainToPositions(
        mesh.geometry.attributes.position,
        indices,
        terrainType,
        amplitude,
        frequency,
        direction,
      );
      mesh.geometry.attributes.position.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
      totalVerts += indices.size;
    }

    this._viewer.dispatchEvent(
      new CustomEvent("scene-changed", {
        detail: { action: "terrain-deform" },
      }),
    );
    return { vertexCount: totalVerts };
  }

  /**
   * Core terrain displacement — modifies position attribute Z.
   * If `indices` is null, displaces ALL vertices; otherwise only the given set.
   */
  _applyTerrainToPositions(
    posAttr,
    indices,
    type,
    amplitude,
    frequency,
    direction,
  ) {
    const v = new THREE.Vector3();
    const count = posAttr.count;

    for (let i = 0; i < count; i++) {
      if (indices && !indices.has(i)) continue;
      v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));

      // Rotate XY by direction for directional effects
      const rx = v.x * Math.cos(direction) - v.y * Math.sin(direction);
      const ry = v.x * Math.sin(direction) + v.y * Math.cos(direction);

      let dz = 0;
      switch (type) {
        case "waves":
          dz = amplitude * Math.sin(rx * frequency);
          break;
        case "mountains":
          dz =
            amplitude *
            (Math.sin(rx * frequency) * Math.cos(ry * frequency) +
              Math.sin(rx * frequency * 2) * 0.5 +
              Math.cos(ry * frequency * 1.5) * 0.3);
          break;
        case "hills":
          dz =
            amplitude *
            Math.cos(rx * frequency * 0.5) *
            Math.cos(ry * frequency * 0.5) *
            0.8;
          break;
        case "crater": {
          const dist = Math.sqrt(v.x * v.x + v.y * v.y);
          dz =
            -amplitude *
            Math.exp(-dist * frequency * 0.5) *
            (1 + Math.sin(dist * frequency * 3) * 0.2);
          break;
        }
        case "ripples": {
          const distR = Math.sqrt(v.x * v.x + v.y * v.y);
          dz = amplitude * Math.sin(distR * frequency);
          break;
        }
      }

      posAttr.setZ(i, v.z + dz);
    }
  }

  // ─── Smart Array Duplicate ───────────────────────────────────

  /**
   * Multi-duplicate selected object with transform variations.
   *
   * @param {object} opts
   * @param {"linear"|"radial"|"grid"|"scatter"} opts.pattern
   * @param {number} opts.count       — copies for linear/radial/scatter (grid uses countX×countZ)
   * @param {number} opts.countX      — grid columns
   * @param {number} opts.countZ      — grid rows
   * @param {number} opts.spacingX    — offset per step X
   * @param {number} opts.spacingY    — offset per step Y
   * @param {number} opts.spacingZ    — offset per step Z
   * @param {"x"|"y"|"z"} opts.axis   — radial axis
   * @param {number} opts.angleDeg    — total radial span (360 = full circle)
   * @param {number} opts.radius      — radial distance from center
   * @param {number} opts.rotPerStepX — progressive rotation per copy (deg)
   * @param {number} opts.rotPerStepY
   * @param {number} opts.rotPerStepZ
   * @param {number} opts.scaleStep   — progressive scale multiplier per copy (e.g. 0.95)
   * @param {number} opts.jitterPos   — scatter position randomness
   * @param {number} opts.jitterRot   — scatter rotation randomness (deg)
   * @param {number} opts.jitterScale — scatter scale randomness (0-1)
   * @returns {{ clones: THREE.Object3D[] }|null}
   */
  arrayDuplicate(opts = {}) {
    const { scene } = this._viewer;
    const selected = this._viewer.selectedObject;
    if (!selected || !scene) return null;

    const pattern = opts.pattern || "linear";
    const count = Math.max(1, opts.count || 5);
    const deg = Math.PI / 180;

    // Find top-level target
    let target = selected;
    while (
      target.parent &&
      target.parent !== scene &&
      target.parent !== this._viewer._model
    ) {
      target = target.parent;
    }
    const parent = target.parent || scene;
    const basePos = target.position.clone();
    const baseRot = target.rotation.clone();
    const baseScale = target.scale.clone();

    const clones = [];

    if (pattern === "linear") {
      const sx = opts.spacingX || 0;
      const sy = opts.spacingY || 0;
      const sz = opts.spacingZ || 0;
      const rpx = (opts.rotPerStepX || 0) * deg;
      const rpy = (opts.rotPerStepY || 0) * deg;
      const rpz = (opts.rotPerStepZ || 0) * deg;
      const ss = opts.scaleStep ?? 1;

      for (let i = 1; i <= count; i++) {
        const c = target.clone(true);
        c.position.set(
          basePos.x + sx * i,
          basePos.y + sy * i,
          basePos.z + sz * i,
        );
        c.rotation.set(
          baseRot.x + rpx * i,
          baseRot.y + rpy * i,
          baseRot.z + rpz * i,
        );
        const s = Math.pow(ss, i);
        c.scale.set(baseScale.x * s, baseScale.y * s, baseScale.z * s);
        parent.add(c);
        this._pushUndoAddObject(c);
        clones.push(c);
      }
    } else if (pattern === "radial") {
      const axis = opts.axis || "y";
      const totalAngle = (opts.angleDeg ?? 360) * deg;
      const radius = opts.radius ?? 2;
      const ss = opts.scaleStep ?? 1;

      for (let i = 1; i <= count; i++) {
        const angle = (totalAngle / (count + 1)) * i;
        const c = target.clone(true);

        // Position on circle
        let ox = 0,
          oy = 0,
          oz = 0;
        if (axis === "y") {
          ox = Math.cos(angle) * radius;
          oz = Math.sin(angle) * radius;
        } else if (axis === "x") {
          oy = Math.cos(angle) * radius;
          oz = Math.sin(angle) * radius;
        } else {
          ox = Math.cos(angle) * radius;
          oy = Math.sin(angle) * radius;
        }

        c.position.set(basePos.x + ox, basePos.y + oy, basePos.z + oz);

        // Face center
        if (axis === "y") c.rotation.y = baseRot.y + angle;
        else if (axis === "x") c.rotation.x = baseRot.x + angle;
        else c.rotation.z = baseRot.z + angle;

        const s = Math.pow(ss, i);
        c.scale.set(baseScale.x * s, baseScale.y * s, baseScale.z * s);
        parent.add(c);
        this._pushUndoAddObject(c);
        clones.push(c);
      }
    } else if (pattern === "grid") {
      const cx = Math.max(1, opts.countX || 3);
      const cz = Math.max(1, opts.countZ || 3);
      const sx = opts.spacingX || 2;
      const sz = opts.spacingZ || 2;
      const rpx = (opts.rotPerStepX || 0) * deg;
      const rpy = (opts.rotPerStepY || 0) * deg;
      const rpz = (opts.rotPerStepZ || 0) * deg;
      const ss = opts.scaleStep ?? 1;

      let idx = 0;
      for (let gx = 0; gx < cx; gx++) {
        for (let gz = 0; gz < cz; gz++) {
          if (gx === 0 && gz === 0) continue; // skip original position
          idx++;
          const c = target.clone(true);
          c.position.set(basePos.x + sx * gx, basePos.y, basePos.z + sz * gz);
          c.rotation.set(
            baseRot.x + rpx * idx,
            baseRot.y + rpy * idx,
            baseRot.z + rpz * idx,
          );
          const s = Math.pow(ss, idx);
          c.scale.set(baseScale.x * s, baseScale.y * s, baseScale.z * s);
          parent.add(c);
          this._pushUndoAddObject(c);
          clones.push(c);
        }
      }
    } else if (pattern === "scatter") {
      const jp = opts.jitterPos ?? 2;
      const jr = (opts.jitterRot ?? 45) * deg;
      const js = opts.jitterScale ?? 0.3;

      for (let i = 0; i < count; i++) {
        const c = target.clone(true);
        c.position.set(
          basePos.x + (Math.random() - 0.5) * 2 * jp,
          basePos.y + (Math.random() - 0.5) * 2 * jp,
          basePos.z + (Math.random() - 0.5) * 2 * jp,
        );
        c.rotation.set(
          baseRot.x + (Math.random() - 0.5) * 2 * jr,
          baseRot.y + (Math.random() - 0.5) * 2 * jr,
          baseRot.z + (Math.random() - 0.5) * 2 * jr,
        );
        const s = 1 + (Math.random() - 0.5) * 2 * js;
        c.scale.set(baseScale.x * s, baseScale.y * s, baseScale.z * s);
        parent.add(c);
        this._pushUndoAddObject(c);
        clones.push(c);
      }
    }

    if (clones.length > 0) {
      this._viewer.dispatchEvent(
        new CustomEvent("scene-changed", {
          detail: { action: "array-duplicate", count: clones.length },
        }),
      );
    }

    return { clones };
  }

  // ─── Axis Primitive ──────────────────────────────────────────

  /**
   * Add an axis primitive at a given position/rotation (typically the UCS origin).
   * Returns the group. Each axis arm is a thin cylinder + cone arrowhead.
   * @param {object} options - { position: [x,y,z], name, size }
   */
  addAxis(options = {}) {
    const { scene } = this._viewer;
    if (!scene) return null;

    const size = options.size || 2;
    const pos = options.position || [0, 0, 0];
    const name = options.name || `Axis_${Date.now().toString(36)}`;
    const primary = (options.primaryAxis || "y").toLowerCase();

    const group = new THREE.Group();
    group.name = name;
    group.userData._isAxis = true;
    group.userData._primaryAxis = primary;
    group.position.set(pos[0], pos[1], pos[2]);

    const axesDef = [
      { dir: [1, 0, 0], color: 0xe74c3c, label: "X" },
      { dir: [0, 1, 0], color: 0x2ecc71, label: "Y" },
      { dir: [0, 0, 1], color: 0x3498db, label: "Z" },
    ];

    axesDef.forEach(({ dir, color, label }) => {
      const isPrimary = label.toLowerCase() === primary;
      const armMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.4,
        metalness: 0.2,
        emissive: color,
        emissiveIntensity: isPrimary ? 0.35 : 0.08,
        transparent: !isPrimary,
        opacity: isPrimary ? 1.0 : 0.35,
      });

      const thickness = isPrimary ? size * 0.025 : size * 0.01;
      const armLen = isPrimary ? size : size * 0.4;

      // Shaft
      const shaftGeo = new THREE.CylinderGeometry(
        thickness,
        thickness,
        armLen,
        8,
      );
      const shaft = new THREE.Mesh(shaftGeo, armMat);

      // Arrowhead (only for primary)
      const arm = new THREE.Group();
      arm.name = `${name}_${label}`;
      arm.add(shaft);
      if (isPrimary) {
        const coneGeo = new THREE.ConeGeometry(size * 0.06, size * 0.18, 12);
        const cone = new THREE.Mesh(coneGeo, armMat);
        cone.position.y = armLen / 2 + size * 0.09;
        arm.add(cone);
      }

      // Rotate from Y-default to target axis
      if (dir[0] === 1) arm.rotation.z = -Math.PI / 2;
      else if (dir[2] === 1) arm.rotation.x = Math.PI / 2;

      shaft.position.y = armLen / 2;
      group.add(arm);
    });

    // Center sphere
    const sphereGeo = new THREE.SphereGeometry(size * 0.04, 12, 12);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.1,
    });
    group.add(new THREE.Mesh(sphereGeo, sphereMat));

    scene.add(group);
    this._pushUndoAddObject(group);
    this._viewer.selectByUuid(group.uuid);
    this._viewer.dispatchEvent(
      new CustomEvent("scene-changed", {
        detail: { action: "add", object: group },
      }),
    );

    return group;
  }

  /**
   * Get all axis objects in the scene (for revolve axis selection).
   */
  getSceneAxes() {
    const { scene } = this._viewer;
    if (!scene) return [];
    const axes = [];
    scene.traverse((obj) => {
      if (obj.userData._isAxis) {
        axes.push({
          name: obj.name,
          uuid: obj.uuid,
          position: obj.position.clone(),
        });
      }
    });
    return axes;
  }

  // ─── 3D Sketch / Polyline ───────────────────────────────────

  /**
   * Start a new 3D sketch session. Points are added interactively.
   */
  startSketch3D() {
    this._sketch3D = {
      points: [],
      segments: [], // { type: 'line'|'arc', from, to, center?, radius? }
      currentMode: "line", // or 'arc'
      _arcRadius: 0, // default arc radius (0 = straight until set)
      group: null,
      labels: [],
      undoStack: [], // per-sketch undo: each entry = { points, segments snapshot }
      redoStack: [],
      pointMeshes: [], // visible dot meshes for each point
    };
    const { scene } = this._viewer;
    if (!scene) return;

    const group = new THREE.Group();
    group.name = `Sketch3D_${Date.now().toString(36)}`;
    group.userData._isSketch3D = true;
    scene.add(group);
    this._sketch3D.group = group;

    this._viewer.dispatchEvent(
      new CustomEvent("sketch3d-started", { detail: { group } }),
    );
    return group;
  }

  /**
   * Toggle between line and arc mode for the current sketch.
   */
  toggleSketchMode() {
    if (!this._sketch3D) return null;
    const modes = ["line", "arc", "tangent", "arctan"];
    const cur = modes.indexOf(this._sketch3D.currentMode);
    this._sketch3D.currentMode = modes[(cur + 1) % modes.length];
    return this._sketch3D.currentMode;
  }

  /**
   * Add a point to the active 3D sketch.
   * In 'line' mode: creates a straight segment from the last point.
   * In 'arc' mode: creates a 3-point arc (last point, this mid-control, next point).
   *   - First call in arc mode stores the midpoint, second call creates the arc.
   * @param {THREE.Vector3} point - 3D world position
   */
  addSketchPoint(point) {
    if (!this._sketch3D || !this._sketch3D.group) return null;

    const pts = this._sketch3D.points;
    const segs = this._sketch3D.segments;
    const group = this._sketch3D.group;
    const mode = this._sketch3D.currentMode;

    // Store the point
    pts.push(point.clone());

    // Save state for sketch undo
    this._pushSketchUndo();

    // Add visible point dot
    this._addSketchPointDot(point, pts.length - 1);

    if (pts.length < 2) return { mode, pointCount: pts.length };

    const from = pts[pts.length - 2];
    const to = pts[pts.length - 1];

    if (
      mode === "line" ||
      mode === "arc" ||
      mode === "tangent" ||
      mode === "arctan"
    ) {
      // Always create a straight line segment first
      const seg = { type: "line", from: from.clone(), to: to.clone() };
      seg.distance = from.distanceTo(to);
      const segIdx = segs.length;
      segs.push(seg);

      // Draw line
      const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
      const mat = new THREE.LineBasicMaterial({
        color: 0x6d9eeb,
        linewidth: 2,
      });
      const line = new THREE.Line(geo, mat);
      line.name = `seg_${segs.length}`;
      group.add(line);

      // Midpoint drag handle (drag to convert line → arc)
      const midPt = from.clone().add(to).multiplyScalar(0.5);
      const handleGeo = new THREE.SphereGeometry(0.06, 8, 8);
      const handleMat = new THREE.MeshBasicMaterial({
        color: 0xf39c12,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      });
      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.name = `handle_${segs.length}`;
      handle.position.copy(midPt);
      handle.userData._sketchHandle = true;
      handle.userData._segIndex = segIdx;
      handle.renderOrder = 999;
      group.add(handle);
      seg._lineMesh = line;
      seg._handleMesh = handle;

      // Distance label
      this._addSketchLabel(group, seg);

      // If arc mode, auto-apply stored arc radius to bend the segment
      if (mode === "arc") {
        const arcR = this._sketch3D._arcRadius || 0;
        if (arcR > 0.001) {
          this.setSegmentRadius(segIdx, arcR);
        }
      }

      // Tangent mode: arc tangent to previous segment direction
      if (mode === "tangent" && segIdx >= 1) {
        const prevSeg = segs[segIdx - 1];
        // Get tangent direction at end of previous segment
        let tangentDir;
        if (prevSeg.type === "arc" && prevSeg.center && prevSeg.normal) {
          // Tangent to arc = perpendicular to radius at endpoint, in arc plane
          const radial = from.clone().sub(prevSeg.center).normalize();
          tangentDir = radial.clone().cross(prevSeg.normal).normalize();
          // Ensure tangent points roughly toward 'to'
          if (tangentDir.dot(to.clone().sub(from)) < 0) tangentDir.negate();
        } else {
          // Tangent to line = line direction
          tangentDir = from.clone().sub(prevSeg.from).normalize();
        }
        // Place mid-control along tangent to create a tangent arc
        const chord = to.clone().sub(from);
        const chordLen = chord.length();
        if (chordLen > 1e-6) {
          // Propose best radius: match previous arc radius for G2, or use chord for G1
          const bestR =
            prevSeg.type === "arc" && prevSeg.radius > 0.001
              ? prevSeg.radius
              : chordLen;
          this._sketch3D._proposedRadius = bestR;
          // Offset midpoint along tangent direction at 1/2 chord length
          const tanMid = from
            .clone()
            .add(tangentDir.multiplyScalar(chordLen * 0.5));
          this.convertSegmentToArc(segIdx, tanMid);
        }
      }

      // Arctan mode: arc tangent + use stored radius
      if (mode === "arctan" && segIdx >= 1) {
        const prevSeg = segs[segIdx - 1];
        let tangentDir;
        if (prevSeg.type === "arc" && prevSeg.center && prevSeg.normal) {
          const radial = from.clone().sub(prevSeg.center).normalize();
          tangentDir = radial.clone().cross(prevSeg.normal).normalize();
          if (tangentDir.dot(to.clone().sub(from)) < 0) tangentDir.negate();
        } else {
          tangentDir = from.clone().sub(prevSeg.from).normalize();
        }
        const chord = to.clone().sub(from);
        const chordLen = chord.length();
        // Propose best radius: prev arc radius for continuity, or chord length
        const bestR =
          prevSeg.type === "arc" && prevSeg.radius > 0.001
            ? prevSeg.radius
            : chordLen;
        let arcR = this._sketch3D._arcRadius || 0;
        if (arcR < 0.001) arcR = bestR; // auto-use best if no manual radius set
        this._sketch3D._proposedRadius = arcR;
        if (chordLen > 1e-6) {
          if (arcR > 0.001) {
            // Use radius-based sagitta but biased toward tangent direction
            const halfC = chordLen / 2;
            const R = Math.max(arcR, halfC + 0.001);
            const sagitta = R - Math.sqrt(Math.max(0, R * R - halfC * halfC));
            const mid = from.clone().add(to).multiplyScalar(0.5);
            // Perpendicular in tangent direction
            const perp = tangentDir
              .clone()
              .cross(chord.normalize())
              .normalize();
            if (perp.lengthSq() < 1e-10) {
              // Fallback
              const tanMid = from.clone().add(
                tangentDir
                  .clone()
                  .normalize()
                  .multiplyScalar(chordLen * 0.5),
              );
              this.convertSegmentToArc(segIdx, tanMid);
            } else {
              const newMid = mid.clone().add(perp.multiplyScalar(sagitta));
              this.convertSegmentToArc(segIdx, newMid);
            }
          } else {
            // No radius → same as tangent
            const tanMid = from.clone().add(
              tangentDir
                .clone()
                .normalize()
                .multiplyScalar(chordLen * 0.5),
            );
            this.convertSegmentToArc(segIdx, tanMid);
          }
        }
      }
    }

    return {
      mode,
      pointCount: pts.length,
      segments: segs.length,
      proposedRadius: this._sketch3D?._proposedRadius || 0,
    };
  }

  /**
   * Convert a line segment to an arc by dragging its midpoint handle.
   * @param {number} segIndex - Index in segments array
   * @param {THREE.Vector3} dragPoint - The new midpoint position (on the plane)
   */
  convertSegmentToArc(segIndex, dragPoint) {
    if (!this._sketch3D) return null;
    const segs = this._sketch3D.segments;
    const group = this._sketch3D.group;
    if (segIndex < 0 || segIndex >= segs.length) return null;
    const oldSeg = segs[segIndex];

    // Build arc from: oldSeg.from → dragPoint → oldSeg.to
    const newSeg = this._buildArcSegment(oldSeg.from, dragPoint, oldSeg.to);
    newSeg._dragMid = dragPoint.clone();

    // Remove old line mesh, handle, and label
    if (oldSeg._lineMesh) group.remove(oldSeg._lineMesh);
    if (oldSeg._handleMesh) group.remove(oldSeg._handleMesh);
    if (oldSeg._labelSprite) group.remove(oldSeg._labelSprite);

    // Draw the new arc
    const curvePts = newSeg.curvePoints || [newSeg.from, newSeg.to];
    const geo = new THREE.BufferGeometry().setFromPoints(curvePts);
    const mat = new THREE.LineBasicMaterial({ color: 0xf39c12, linewidth: 2 });
    const line = new THREE.Line(geo, mat);
    line.name = `seg_${segIndex + 1}`;
    group.add(line);
    newSeg._lineMesh = line;

    // New label
    this._addSketchLabel(group, newSeg);

    // Replace segment
    segs[segIndex] = newSeg;
    return newSeg;
  }

  /**
   * Live-preview drag of a line→arc conversion (updates geometry without finalizing).
   */
  previewSegmentArc(segIndex, dragPoint) {
    if (!this._sketch3D) return;
    const segs = this._sketch3D.segments;
    const group = this._sketch3D.group;
    if (segIndex < 0 || segIndex >= segs.length) return;
    const seg = segs[segIndex];

    // Build preview arc
    const preview = this._buildArcSegment(seg.from, dragPoint, seg.to);
    const curvePts = preview.curvePoints || [seg.from, seg.to];

    // Update existing line mesh geometry in-place for live preview
    if (seg._lineMesh) {
      seg._lineMesh.geometry.dispose();
      seg._lineMesh.geometry = new THREE.BufferGeometry().setFromPoints(
        curvePts,
      );
      seg._lineMesh.material.color.setHex(0xf39c12); // orange preview
    }

    // Move handle to drag position
    if (seg._handleMesh) {
      seg._handleMesh.position.copy(dragPoint);
    }
  }

  /**
   * Revert a live preview back to the original straight line.
   */
  revertSegmentPreview(segIndex) {
    if (!this._sketch3D) return;
    const segs = this._sketch3D.segments;
    if (segIndex < 0 || segIndex >= segs.length) return;
    const seg = segs[segIndex];

    if (seg._lineMesh) {
      seg._lineMesh.geometry.dispose();
      const pts =
        seg.type === "arc" && seg.curvePoints
          ? seg.curvePoints
          : [seg.from, seg.to];
      seg._lineMesh.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      seg._lineMesh.material.color.setHex(
        seg.type === "arc" ? 0xf39c12 : 0x6d9eeb,
      );
    }
    if (seg._handleMesh) {
      const mid = seg._dragMid
        ? seg._dragMid.clone()
        : seg.from.clone().add(seg.to).multiplyScalar(0.5);
      seg._handleMesh.position.copy(mid);
    }
  }

  // ── Sketch Undo / Redo ────────────────────────────────────

  /** Push current sketch state to undo stack */
  _pushSketchUndo() {
    if (!this._sketch3D) return;
    this._sketch3D.undoStack.push({
      pointCount: this._sketch3D.points.length - 1, // before this add
      segCount: this._sketch3D.segments.length,
    });
    this._sketch3D.redoStack = [];
  }

  /** Undo last sketch point/segment */
  undoSketchPoint() {
    if (!this._sketch3D) return null;
    const sk = this._sketch3D;
    if (sk.points.length <= 0) return null;

    // Save for redo
    sk.redoStack.push({
      pointCount: sk.points.length,
      segCount: sk.segments.length,
    });

    // Remove last point
    sk.points.pop();

    // Remove its dot
    const dot = sk.pointMeshes.pop();
    if (dot && sk.group) sk.group.remove(dot);

    // Remove last segment if it exists for this point
    if (sk.segments.length > 0 && sk.points.length >= 1) {
      const seg = sk.segments.pop();
      if (seg._lineMesh && sk.group) sk.group.remove(seg._lineMesh);
      if (seg._handleMesh && sk.group) sk.group.remove(seg._handleMesh);
      if (seg._labelSprite && sk.group) sk.group.remove(seg._labelSprite);
    }

    this._viewer.dispatchEvent(
      new CustomEvent("sketch3d-changed", {
        detail: { points: sk.points.length, segments: sk.segments.length },
      }),
    );
    return { points: sk.points.length, segments: sk.segments.length };
  }

  /** Redo last undone sketch point */
  redoSketchPoint() {
    if (!this._sketch3D) return null;
    const sk = this._sketch3D;
    if (sk.redoStack.length === 0) return null;

    // We can't perfectly restore the visual — just notify
    // A simpler approach: redo is limited when sketch is active
    sk.redoStack.pop();
    return null; // redo not fully supported for sketch — user can re-click
  }

  /** Remove a specific point by index (and its adjacent segments) */
  removeSketchPoint(pointIndex) {
    if (!this._sketch3D) return null;
    const sk = this._sketch3D;
    if (pointIndex < 0 || pointIndex >= sk.points.length) return null;

    this._pushSketchUndo();

    // Clear all visual children and rebuild
    this._rebuildSketchAfterEdit(() => {
      sk.points.splice(pointIndex, 1);
    });

    this._viewer.dispatchEvent(
      new CustomEvent("sketch3d-changed", {
        detail: { points: sk.points.length, segments: sk.segments.length },
      }),
    );
    return { points: sk.points.length, segments: sk.segments.length };
  }

  /** Close the polyline by connecting last point to first */
  closeSketchLoop() {
    if (!this._sketch3D) return null;
    const sk = this._sketch3D;
    if (sk.points.length < 3) return null;

    const first = sk.points[0];
    const last = sk.points[sk.points.length - 1];
    if (first.distanceTo(last) < 0.001) return null; // already closed

    // Add the closing segment
    this.addSketchPoint(first.clone());
    sk.closed = true;

    return { points: sk.points.length, segments: sk.segments.length };
  }

  /** Add a visible dot mesh for a sketch point */
  _addSketchPointDot(position, index) {
    if (!this._sketch3D || !this._sketch3D.group) return;
    const geo = new THREE.SphereGeometry(0.045, 8, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x6d9eeb,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    const dot = new THREE.Mesh(geo, mat);
    dot.name = `pt_${index}`;
    dot.position.copy(position);
    dot.userData._sketchPoint = true;
    dot.userData._pointIndex = index;
    dot.renderOrder = 999;
    this._sketch3D.group.add(dot);
    this._sketch3D.pointMeshes.push(dot);
  }

  /** Get data about all sketch points & segments for the properties panel */
  getSketchData() {
    if (!this._sketch3D) return null;
    const sk = this._sketch3D;
    return {
      points: sk.points.map((p, i) => ({
        index: i,
        x: p.x,
        y: p.y,
        z: p.z,
      })),
      segments: sk.segments.map((s, i) => ({
        index: i,
        type: s.type,
        distance: s.distance,
        radius: s.radius || null,
        from: s.from.toArray(),
        to: s.to.toArray(),
      })),
      mode: sk.currentMode,
      closed: !!sk.closed,
      totalLength: sk.segments.reduce((sum, s) => sum + (s.distance || 0), 0),
    };
  }

  /** Move a sketch point to a new position and rebuild segments */
  setSketchPointPosition(pointIndex, newPos) {
    if (!this._sketch3D) return;
    const sk = this._sketch3D;
    if (pointIndex < 0 || pointIndex >= sk.points.length) return;

    this._pushSketchUndo();
    sk.points[pointIndex].copy(newPos);

    // Rebuild all visuals
    this._rebuildSketchVisuals();

    this._viewer.dispatchEvent(
      new CustomEvent("sketch3d-changed", {
        detail: { points: sk.points.length, segments: sk.segments.length },
      }),
    );
  }

  /** Set the radius of an arc segment (rebuild with new radius) */
  setSegmentRadius(segIndex, newRadius) {
    if (!this._sketch3D) return;
    const sk = this._sketch3D;
    if (segIndex < 0 || segIndex >= sk.segments.length) return;
    const seg = sk.segments[segIndex];

    // If radius is 0 or very small, convert to straight line
    if (newRadius <= 0.001) {
      if (seg.type === "arc") {
        // Revert to line — rebuild visuals will handle it
        seg.type = "line";
        seg.distance = seg.from.distanceTo(seg.to);
        delete seg.center;
        delete seg.radius;
        delete seg.curvePoints;
        delete seg.normal;
        delete seg._dragMid;
        this._rebuildSketchVisuals();
        this._viewer.dispatchEvent(
          new CustomEvent("sketch3d-changed", {
            detail: { points: sk.points.length, segments: sk.segments.length },
          }),
        );
      }
      return;
    }

    if (seg.type === "arc") {
      // Existing arc — recompute midpoint at new radius using sagitta
      const from = seg.from;
      const to = seg.to;
      const mid = from.clone().add(to).multiplyScalar(0.5);
      const chord = to.clone().sub(from);
      const halfChord = chord.length() / 2;

      // Direction of the arc bulge (from chord midpoint toward arc)
      let bulgeDir;
      if (seg._dragMid) {
        bulgeDir = seg._dragMid.clone().sub(mid);
      } else if (seg.curvePoints && seg.curvePoints.length > 2) {
        const arcMid = seg.curvePoints[Math.floor(seg.curvePoints.length / 2)];
        bulgeDir = arcMid.clone().sub(mid);
      } else if (seg.center) {
        bulgeDir = mid.clone().sub(seg.center); // opposite of center
      } else {
        bulgeDir = new THREE.Vector3(0, 1, 0);
      }
      bulgeDir.normalize();
      if (bulgeDir.lengthSq() < 1e-10) {
        bulgeDir.set(0, 1, 0);
      }

      const R = Math.max(newRadius, halfChord + 0.001);
      const sagitta = R - Math.sqrt(Math.max(0, R * R - halfChord * halfChord));
      const newMid = mid.clone().add(bulgeDir.multiplyScalar(sagitta));
      this.convertSegmentToArc(segIndex, newMid);
    } else {
      // Line → arc: compute perpendicular midpoint at the given radius
      const from = seg.from;
      const to = seg.to;
      const mid = from.clone().add(to).multiplyScalar(0.5);
      const chord = to.clone().sub(from);
      const halfChord = chord.length() / 2;

      // Determine plane normal from active grid plane or default to Y-up
      let planeNormal = new THREE.Vector3(0, 1, 0);
      if (this._gizmoUI) {
        const ap = this._gizmoUI.activePlane;
        if (ap === "xy") planeNormal = new THREE.Vector3(0, 0, 1);
        else if (ap === "yz") planeNormal = new THREE.Vector3(1, 0, 0);
      }

      // Perpendicular direction in the plane
      const perp = chord.clone().cross(planeNormal).normalize();
      if (perp.lengthSq() < 1e-10) {
        // Fallback if chord is parallel to plane normal
        perp.set(0, 0, 1).cross(chord).normalize();
      }

      // Sagitta = R - sqrt(R² - (chord/2)²), but we want offset
      const R = Math.max(newRadius, halfChord + 0.001);
      const sagitta = R - Math.sqrt(Math.max(0, R * R - halfChord * halfChord));
      const newMid = mid.clone().add(perp.multiplyScalar(sagitta));

      this.convertSegmentToArc(segIndex, newMid);
    }
  }

  /** Clear and rebuild all sketch visuals from points array */
  _rebuildSketchVisuals() {
    if (!this._sketch3D) return;
    const sk = this._sketch3D;
    const group = sk.group;
    if (!group) return;

    // Remove all children
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }

    // Rebuild point dots
    sk.pointMeshes = [];
    sk.points.forEach((p, i) => this._addSketchPointDot(p, i));

    // Rebuild segments
    const oldSegs = [...sk.segments];
    sk.segments = [];

    for (let i = 1; i < sk.points.length; i++) {
      const from = sk.points[i - 1];
      const to = sk.points[i];
      const oldSeg = oldSegs[i - 1];

      if (oldSeg && oldSeg.type === "arc" && oldSeg._dragMid) {
        // Re-create arc through the old drag midpoint
        const seg = this._buildArcSegment(from, oldSeg._dragMid, to);
        seg._dragMid = oldSeg._dragMid.clone();
        sk.segments.push(seg);

        const curvePts = seg.curvePoints || [from, to];
        const geo = new THREE.BufferGeometry().setFromPoints(curvePts);
        const mat = new THREE.LineBasicMaterial({
          color: 0xf39c12,
          linewidth: 2,
        });
        const line = new THREE.Line(geo, mat);
        line.name = `seg_${sk.segments.length}`;
        group.add(line);
        seg._lineMesh = line;
        this._addSketchLabel(group, seg);
      } else {
        // Line segment
        const seg = { type: "line", from: from.clone(), to: to.clone() };
        seg.distance = from.distanceTo(to);
        const segIdx = sk.segments.length;
        sk.segments.push(seg);

        const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
        const mat = new THREE.LineBasicMaterial({
          color: 0x6d9eeb,
          linewidth: 2,
        });
        const line = new THREE.Line(geo, mat);
        line.name = `seg_${sk.segments.length}`;
        group.add(line);
        seg._lineMesh = line;

        // Re-add handle
        const midPt = from.clone().add(to).multiplyScalar(0.5);
        const handleGeo = new THREE.SphereGeometry(0.06, 8, 8);
        const handleMat = new THREE.MeshBasicMaterial({
          color: 0xf39c12,
          transparent: true,
          opacity: 0.85,
          depthTest: false,
        });
        const handle = new THREE.Mesh(handleGeo, handleMat);
        handle.name = `handle_${sk.segments.length}`;
        handle.position.copy(midPt);
        handle.userData._sketchHandle = true;
        handle.userData._segIndex = segIdx;
        handle.renderOrder = 999;
        group.add(handle);
        seg._handleMesh = handle;

        this._addSketchLabel(group, seg);
      }
    }
  }

  /** Rebuild sketch after a point edit (splice etc.) */
  _rebuildSketchAfterEdit(editFn) {
    if (!this._sketch3D) return;
    const sk = this._sketch3D;
    const oldSegs = [...sk.segments];
    editFn();
    // Rebuild all visuals
    sk.segments = [];
    // Temporarily set segments to rebuild properly
    const savedPoints = sk.points.map((p) => p.clone());
    // Clear
    const group = sk.group;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    sk.pointMeshes = [];
    sk.points = savedPoints;
    // Rebuild: all become line segments (arcs lost on point removal)
    savedPoints.forEach((p, i) => this._addSketchPointDot(p, i));
    for (let i = 1; i < savedPoints.length; i++) {
      const from = savedPoints[i - 1];
      const to = savedPoints[i];
      const seg = { type: "line", from: from.clone(), to: to.clone() };
      seg.distance = from.distanceTo(to);
      const segIdx = sk.segments.length;
      sk.segments.push(seg);

      const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
      const mat = new THREE.LineBasicMaterial({
        color: 0x6d9eeb,
        linewidth: 2,
      });
      const line = new THREE.Line(geo, mat);
      line.name = `seg_${sk.segments.length}`;
      group.add(line);
      seg._lineMesh = line;

      const midPt = from.clone().add(to).multiplyScalar(0.5);
      const handleGeo = new THREE.SphereGeometry(0.06, 8, 8);
      const handleMat = new THREE.MeshBasicMaterial({
        color: 0xf39c12,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      });
      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.name = `handle_${sk.segments.length}`;
      handle.position.copy(midPt);
      handle.userData._sketchHandle = true;
      handle.userData._segIndex = segIdx;
      handle.renderOrder = 999;
      group.add(handle);
      seg._handleMesh = handle;

      this._addSketchLabel(group, seg);
    }
  }

  // ── Extrude Along Path ─────────────────────────────────────

  /**
   * Extrude a cross-section shape along a polyline path.
   * @param {object} options - { profileShape, profileRadius, segments, cap }
   *   profileShape: 'circle'|'square'|'custom', profileRadius: number,
   *   segments: tube segments, cap: boolean
   * @param {THREE.Group} [sketchGroup] - Optional sketch group (uses selected if null)
   */
  extrudeAlongPath(options = {}) {
    const { scene } = this._viewer;
    if (!scene) return null;

    const profileRadius = options.profileRadius || 0.1;
    const profileShape = options.profileShape || "circle";
    const tubularSegments = options.segments || 64;
    const radialSegments = options.radialSegments || 8;
    const cap = options.cap !== false;

    // Get path from active sketch or selected sketch group
    let pathPoints = [];
    let sketchGroup = options.sketchGroup || null;

    if (this._sketch3D && this._sketch3D.group) {
      // Active sketch — use its points
      pathPoints = this._sketch3D.points.map((p) => p.clone());
      sketchGroup = this._sketch3D.group;
    } else {
      // Look for a selected sketch group
      const sel = this._viewer.selectedObject;
      if (sel && sel.userData._isSketch3D) {
        sketchGroup = sel;
      } else if (sel && sel.parent?.userData._isSketch3D) {
        sketchGroup = sel.parent;
      }
      if (sketchGroup) {
        // Reconstruct path from segment data stored in group children
        const lines = [];
        sketchGroup.traverse((c) => {
          if (c.isLine && c.name.startsWith("seg_")) lines.push(c);
        });
        // Extract points from line geometries
        lines.forEach((l) => {
          const pos = l.geometry.attributes.position;
          if (pos) {
            for (let i = 0; i < pos.count; i++) {
              const p = new THREE.Vector3(
                pos.getX(i),
                pos.getY(i),
                pos.getZ(i),
              );
              if (
                pathPoints.length === 0 ||
                pathPoints[pathPoints.length - 1].distanceTo(p) > 0.001
              ) {
                pathPoints.push(p);
              }
            }
          }
        });
      }
    }

    if (pathPoints.length < 2) return null;

    // Build a CatmullRomCurve3 path
    const path = new THREE.CatmullRomCurve3(
      pathPoints,
      false,
      "catmullrom",
      0.01,
    );

    let mesh;
    const color = options.color || "#6d9eeb";
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.4,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });

    if (profileShape === "circle") {
      // TubeGeometry
      const geo = new THREE.TubeGeometry(
        path,
        tubularSegments,
        profileRadius,
        radialSegments,
        false,
      );
      mesh = new THREE.Mesh(geo, material);
    } else if (profileShape === "square") {
      // Extrude a square shape along the path using ExtrudeGeometry with path
      const r = profileRadius;
      const shape = new THREE.Shape();
      shape.moveTo(-r, -r);
      shape.lineTo(r, -r);
      shape.lineTo(r, r);
      shape.lineTo(-r, r);
      shape.closePath();

      const extrudeSettings = {
        steps: tubularSegments,
        extrudePath: path,
        bevelEnabled: false,
      };
      const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
      mesh = new THREE.Mesh(geo, material);
    } else {
      // Default to tube
      const geo = new THREE.TubeGeometry(
        path,
        tubularSegments,
        profileRadius,
        radialSegments,
        false,
      );
      mesh = new THREE.Mesh(geo, material);
    }

    if (cap && profileShape === "circle") {
      // Add cap circles at start and end
      const capGeo = new THREE.CircleGeometry(profileRadius, radialSegments);
      const startCap = new THREE.Mesh(capGeo.clone(), material);
      const endCap = new THREE.Mesh(capGeo.clone(), material);

      const startPt = pathPoints[0];
      const endPt = pathPoints[pathPoints.length - 1];
      const startDir = pathPoints[1].clone().sub(startPt).normalize();
      const endDir = pathPoints[pathPoints.length - 2]
        .clone()
        .sub(endPt)
        .normalize();

      startCap.position.copy(startPt);
      startCap.lookAt(startPt.clone().sub(startDir));
      endCap.position.copy(endPt);
      endCap.lookAt(endPt.clone().sub(endDir));

      mesh.add(startCap);
      mesh.add(endCap);
    }

    const name = `Extrude_${sketchGroup?.name || Date.now().toString(36)}`;
    mesh.name = name;
    mesh.userData._extrudedFromSketch = sketchGroup?.uuid || null;

    scene.add(mesh);
    this._pushUndoAddObject(mesh);
    this._viewer.selectByUuid(mesh.uuid);
    this._viewer.dispatchEvent(
      new CustomEvent("scene-changed", {
        detail: { action: "add", object: mesh },
      }),
    );

    return { mesh, pathLength: path.getLength(), name };
  }

  /**
   * Extrude a plane from a 3D polyline.
   * If closed → fill face with ShapeGeometry.
   * If open → extrude along normal to create a planar surface.
   */
  extrudePlaneFromPolyline(options = {}) {
    const { scene } = this._viewer;
    if (!scene) return null;

    const height = options.height || 0;
    const color = options.color || "#6d9eeb";

    // Get path points from active sketch or selected sketch group
    let pathPoints = [];
    let sketchGroup = options.sketchGroup || null;
    let isClosed = false;

    if (this._sketch3D && this._sketch3D.group) {
      pathPoints = this._sketch3D.points.map((p) => p.clone());
      sketchGroup = this._sketch3D.group;
      isClosed = !!this._sketch3D.closed;
    } else {
      const sel = this._viewer.selectedObject;
      if (sel && sel.userData._isSketch3D) sketchGroup = sel;
      else if (sel && sel.parent?.userData._isSketch3D)
        sketchGroup = sel.parent;
      if (sketchGroup) {
        isClosed = !!sketchGroup.userData._sketchData?.closed;
        const sd = sketchGroup.userData._sketchData;
        if (sd && sd.points) {
          pathPoints = sd.points.map((arr) => new THREE.Vector3(...arr));
        } else {
          const lines = [];
          sketchGroup.traverse((c) => {
            if (c.isLine && c.name.startsWith("seg_")) lines.push(c);
          });
          lines.forEach((l) => {
            const pos = l.geometry.attributes.position;
            if (pos) {
              for (let i = 0; i < pos.count; i++) {
                const p = new THREE.Vector3(
                  pos.getX(i),
                  pos.getY(i),
                  pos.getZ(i),
                );
                if (
                  pathPoints.length === 0 ||
                  pathPoints[pathPoints.length - 1].distanceTo(p) > 0.001
                )
                  pathPoints.push(p);
              }
            }
          });
        }
        // Detect closed from first==last point
        if (
          pathPoints.length >= 3 &&
          pathPoints[0].distanceTo(pathPoints[pathPoints.length - 1]) < 0.01
        ) {
          isClosed = true;
        }
      }
    }

    if (pathPoints.length < 3) return null;

    // Compute best-fit plane normal from polyline points
    const centroid = new THREE.Vector3();
    pathPoints.forEach((p) => centroid.add(p));
    centroid.divideScalar(pathPoints.length);

    // Newell's method for robust normal
    const planeNormal = new THREE.Vector3();
    for (let i = 0; i < pathPoints.length; i++) {
      const cur = pathPoints[i];
      const next = pathPoints[(i + 1) % pathPoints.length];
      planeNormal.x += (cur.y - next.y) * (cur.z + next.z);
      planeNormal.y += (cur.z - next.z) * (cur.x + next.x);
      planeNormal.z += (cur.x - next.x) * (cur.y + next.y);
    }
    if (planeNormal.lengthSq() < 1e-10) {
      planeNormal.set(0, 1, 0); // fallback
    }
    planeNormal.normalize();

    // Build 2D coordinate system on the plane
    let uAxis = new THREE.Vector3(1, 0, 0);
    if (Math.abs(planeNormal.dot(uAxis)) > 0.9) uAxis.set(0, 0, 1);
    uAxis.crossVectors(planeNormal, uAxis).normalize();
    const vAxis = new THREE.Vector3()
      .crossVectors(planeNormal, uAxis)
      .normalize();

    // Project 3D points to 2D (u,v)
    const pts2d = pathPoints.map((p) => {
      const d = p.clone().sub(centroid);
      return new THREE.Vector2(d.dot(uAxis), d.dot(vAxis));
    });

    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.4,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });

    let resultMesh;

    if (isClosed || height <= 0) {
      // Closed polyline → fill face with ShapeGeometry
      const shape = new THREE.Shape(pts2d);
      const geo = new THREE.ShapeGeometry(shape);
      resultMesh = new THREE.Mesh(geo, material);

      // Transform geometry back to 3D position
      const m = new THREE.Matrix4();
      m.makeBasis(uAxis, vAxis, planeNormal);
      m.setPosition(centroid);
      resultMesh.applyMatrix4(m);
    }

    if (!isClosed && height > 0) {
      // Open polyline → extrude to create a wall/plane along the normal
      const shape = new THREE.Shape();
      shape.moveTo(pts2d[0].x, pts2d[0].y);
      for (let i = 1; i < pts2d.length; i++) {
        shape.lineTo(pts2d[i].x, pts2d[i].y);
      }
      // Add return path offset by height in normal direction
      for (let i = pts2d.length - 1; i >= 0; i--) {
        shape.lineTo(pts2d[i].x, pts2d[i].y);
      }
      shape.closePath();

      const geo = new THREE.ShapeGeometry(shape);
      resultMesh = new THREE.Mesh(geo, material);

      const m = new THREE.Matrix4();
      m.makeBasis(uAxis, vAxis, planeNormal);
      m.setPosition(centroid);
      resultMesh.applyMatrix4(m);

      // If height > 0, extrude the open shape into a wall
      if (height > 0) {
        const wallShape = new THREE.Shape();
        wallShape.moveTo(pts2d[0].x, pts2d[0].y);
        for (let i = 1; i < pts2d.length; i++) {
          wallShape.lineTo(pts2d[i].x, pts2d[i].y);
        }

        const extSettings = {
          depth: height,
          bevelEnabled: false,
          steps: 1,
        };
        const extGeo = new THREE.ExtrudeGeometry(wallShape, extSettings);
        resultMesh = new THREE.Mesh(extGeo, material);

        const m2 = new THREE.Matrix4();
        m2.makeBasis(uAxis, vAxis, planeNormal);
        m2.setPosition(centroid);
        resultMesh.applyMatrix4(m2);
      }
    }

    if (!resultMesh) return null;

    const name = `Plane_${sketchGroup?.name || Date.now().toString(36)}`;
    resultMesh.name = name;
    resultMesh.userData._extrudedPlaneFromSketch = sketchGroup?.uuid || null;

    scene.add(resultMesh);
    this._pushUndoAddObject(resultMesh);
    this._viewer.selectByUuid(resultMesh.uuid);
    this._viewer.dispatchEvent(
      new CustomEvent("scene-changed", {
        detail: { action: "add", object: resultMesh },
      }),
    );

    return { mesh: resultMesh, name, closed: isClosed };
  }

  /**
   * Build an arc segment from 3 points using a circular arc approximation.
   */
  _buildArcSegment(from, mid, to) {
    // Compute the circumscribed circle of the 3 points in 3D
    const a = from.clone();
    const b = mid.clone();
    const c = to.clone();

    const ab = b.clone().sub(a);
    const ac = c.clone().sub(a);
    const normal = ab.clone().cross(ac).normalize();

    // Project to 2D plane defined by the 3 points
    const u = ab.clone().normalize();
    const v = normal.clone().cross(u).normalize();

    const a2 = { x: 0, y: 0 };
    const b2 = { x: ab.dot(u), y: ab.dot(v) };
    const c2 = { x: ac.dot(u), y: ac.dot(v) };

    // Circumcenter in 2D
    const D =
      2 * (a2.x * (b2.y - c2.y) + b2.x * (c2.y - a2.y) + c2.x * (a2.y - b2.y));

    let center, radius;
    if (Math.abs(D) < 1e-10) {
      // Degenerate (collinear) — fall back to straight line
      return {
        type: "line",
        from: from.clone(),
        to: to.clone(),
        distance: from.distanceTo(to),
      };
    }

    const ux =
      ((a2.x * a2.x + a2.y * a2.y) * (b2.y - c2.y) +
        (b2.x * b2.x + b2.y * b2.y) * (c2.y - a2.y) +
        (c2.x * c2.x + c2.y * c2.y) * (a2.y - b2.y)) /
      D;
    const uy =
      ((a2.x * a2.x + a2.y * a2.y) * (c2.x - b2.x) +
        (b2.x * b2.x + b2.y * b2.y) * (a2.x - c2.x) +
        (c2.x * c2.x + c2.y * c2.y) * (b2.x - a2.x)) /
      D;

    // Convert center back to 3D
    center = a
      .clone()
      .add(u.clone().multiplyScalar(ux))
      .add(v.clone().multiplyScalar(uy));
    radius = center.distanceTo(from);

    // Generate arc points
    const startVec = from.clone().sub(center);
    const endVec = to.clone().sub(center);

    // Angle from start to end
    const startAngle = Math.atan2(startVec.dot(v), startVec.dot(u));
    let endAngle = Math.atan2(endVec.dot(v), endVec.dot(u));
    // Determine direction based on midpoint
    const midVec = mid.clone().sub(center);
    const midAngle = Math.atan2(midVec.dot(v), midVec.dot(u));

    let sweep = endAngle - startAngle;
    if (sweep < 0) sweep += Math.PI * 2;
    const midSweep = midAngle - startAngle;
    const midSweepNorm = midSweep < 0 ? midSweep + Math.PI * 2 : midSweep;
    if (midSweepNorm > sweep) {
      // Go the other way
      sweep = sweep - Math.PI * 2;
    }

    const arcSteps = Math.max(8, Math.ceil(Math.abs(sweep) * 16));
    const curvePoints = [];
    for (let i = 0; i <= arcSteps; i++) {
      const t = i / arcSteps;
      const angle = startAngle + sweep * t;
      const pt = center
        .clone()
        .add(u.clone().multiplyScalar(Math.cos(angle) * radius))
        .add(v.clone().multiplyScalar(Math.sin(angle) * radius));
      curvePoints.push(pt);
    }

    const arcLen = curvePoints.reduce((sum, p, i) => {
      if (i === 0) return 0;
      return sum + p.distanceTo(curvePoints[i - 1]);
    }, 0);

    return {
      type: "arc",
      from: from.clone(),
      to: to.clone(),
      center: center.clone(),
      radius,
      distance: arcLen,
      curvePoints,
      normal: normal.clone(),
    };
  }

  /**
   * Add a dimension label sprite next to a sketch segment.
   */
  _addSketchLabel(group, seg) {
    const midPt =
      seg.type === "arc" && seg.curvePoints
        ? seg.curvePoints[Math.floor(seg.curvePoints.length / 2)]
        : seg.from.clone().add(seg.to).multiplyScalar(0.5);

    // Build label text
    let text = `${seg.distance.toFixed(2)}`;
    if (seg.type === "arc" && seg.radius) {
      text += ` R${seg.radius.toFixed(2)}`;
    }

    // Canvas-based sprite
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = 256;
    canvas.height = 64;
    ctx.fillStyle = "rgba(13, 17, 23, 0.8)";
    ctx.roundRect(0, 0, 256, 64, 8);
    ctx.fill();
    ctx.font = "bold 28px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = seg.type === "arc" ? "#f39c12" : "#6d9eeb";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 32);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    const spriteMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.name = `label_${group.children.length}`;
    sprite.position.copy(midPt);
    // Offset slightly away from line
    sprite.position.y += 0.15;
    sprite.scale.set(0.5, 0.125, 1);
    group.add(sprite);
    seg._labelSprite = sprite;
  }

  /**
   * Finish the current 3D sketch and create a final mesh/group.
   * Returns the sketch data.
   */
  finishSketch3D() {
    if (!this._sketch3D) return null;

    const group = this._sketch3D.group;
    if (!group) return null;

    // Clear arc state
    this._sketch3D._arcMid = null;

    const result = {
      points: this._sketch3D.points.map((p) => p.toArray()),
      segments: this._sketch3D.segments.map((s) => ({
        type: s.type,
        from: s.from.toArray(),
        to: s.to.toArray(),
        distance: s.distance,
        radius: s.radius || null,
        center: s.center ? s.center.toArray() : null,
        _dragMid: s._dragMid ? s._dragMid.toArray() : null,
      })),
      closed: !!this._sketch3D.closed,
      group,
    };

    // Store sketch data on group for tree display & later editing
    group.userData._sketchData = result;

    // Only push undo for new sketches (not resumed edits)
    const wasResumed = !!group.userData._sketchResumed;
    if (!wasResumed) {
      this._pushUndoAddObject(group);
    }
    delete group.userData._sketchResumed;

    this._viewer.selectByUuid(group.uuid);
    this._viewer.dispatchEvent(
      new CustomEvent("scene-changed", {
        detail: { action: wasResumed ? "edit" : "add", object: group },
      }),
    );
    this._viewer.dispatchEvent(
      new CustomEvent("sketch3d-finished", { detail: result }),
    );

    this._sketch3D = null;
    return result;
  }

  /**
   * Resume editing a finished 3D sketch group.
   * Reconstructs the live _sketch3D state from userData._sketchData.
   * @param {THREE.Group} group - The finished sketch group to edit
   * @returns {{ pointCount: number, segmentCount: number } | null}
   */
  resumeSketch3D(group) {
    if (!group || !group.userData._sketchData) return null;
    if (this._sketch3D) return null; // already editing

    const sd = group.userData._sketchData;

    // Reconstruct live points
    const points = (sd.points || []).map((arr) => new THREE.Vector3(...arr));
    if (points.length < 1) return null;

    // Reconstruct segments with _dragMid for arcs
    const segments = (sd.segments || []).map((s) => {
      const seg = {
        type: s.type,
        from: new THREE.Vector3(...s.from),
        to: new THREE.Vector3(...s.to),
        distance: s.distance,
      };
      if (s.radius) seg.radius = s.radius;
      if (s.center) seg.center = new THREE.Vector3(...s.center);
      if (s._dragMid) seg._dragMid = new THREE.Vector3(...s._dragMid);
      return seg;
    });

    // Set up live sketch state
    this._sketch3D = {
      points,
      segments,
      currentMode: "line",
      _arcRadius: 0,
      group,
      labels: [],
      undoStack: [],
      redoStack: [],
      pointMeshes: [],
      closed: !!sd.closed,
    };

    // Flag so finishSketch3D knows this was resumed (skip undo push)
    group.userData._sketchResumed = true;

    // Rebuild all visuals (dots, lines, handles, labels)
    this._rebuildSketchVisuals();

    this._viewer.dispatchEvent(
      new CustomEvent("sketch3d-started", { detail: { group, resumed: true } }),
    );

    return { pointCount: points.length, segmentCount: segments.length };
  }

  /**
   * Cancel the current 3D sketch, removing the partial group.
   */
  cancelSketch3D() {
    if (!this._sketch3D) return;
    const group = this._sketch3D.group;
    if (group && group.parent) {
      group.parent.remove(group);
    }
    this._sketch3D = null;
    this._viewer.dispatchEvent(new CustomEvent("sketch3d-cancelled", {}));
  }

  /** Is a 3D sketch currently active? */
  get isSketch3DActive() {
    return !!this._sketch3D;
  }

  // ─── Cleanup ─────────────────────────────────────────────────

  /**
   * Dispose tools (remove gizmo, etc.)
   */
  dispose() {
    if (this._gizmo) {
      this._gizmo.detach();
      this._gizmo.dispose();
      const { scene } = this._viewer;
      if (scene) scene.remove(this._gizmo);
      this._gizmo = null;
    }
  }
}

export { SmartModelTools };
