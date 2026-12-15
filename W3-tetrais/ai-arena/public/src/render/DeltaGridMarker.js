// Visual-only grid direction marker. Coordinates are world-space X/Z, not camera-relative.
const SQRT3 = Math.sqrt(3);
const TURN = (Math.PI * 2) / 3;
const COLORS = [0x22dfff, 0xa7ff24, 0xc951f5];

export function getDeltaGridLayout(depth, width = 10, blockSize = 1, height = 22) {
  const d = Math.max(1, Math.min(10, Math.round(Number(depth) || 1)));
  const w = Math.max(1, Math.round(Number(width) || 10));
  const b = Math.max(0.01, Number(blockSize) || 1);
  const side = Math.min(w, d) * b * 0.82;
  const altitude = SQRT3 * side / 2;
  const centerZ = (d % 2 === 0 ? -b / 2 : 0);
  const centerX = -b / 2;
  const floorY = -height * b / 2 - b / 2;
  // Triangle with true centroid at local (0, 0), not the SVG viewBox center.
  return {
    depth: d,
    side,
    altitude,
    centerX,
    centerZ,
    floorY,
    vertices: [
      { x: 0, z: -altitude * 2 / 3 }, // mirrored across X: apex points toward -Z
      { x: side / 2, z: altitude / 3 },
      { x: -side / 2, z: altitude / 3 },
    ],
  };
}

export class DeltaGridMarker {
  constructor(THREE, sceneGroup, options = {}) {
    this.THREE = THREE;
    this.group = new THREE.Group();
    this.group.name = 'TetrAIs Delta Grid Direction (-Z)';
    this.group.renderOrder = 4;
    this.colors = [...COLORS];
    this.reducedMotion = options.reducedMotion ??
      Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.steps = 0;
    this.targetRotation = 0;

    const height = SQRT3 / 2;
    const vertices = [
      [0, 0, -height * 2 / 3],
      [0.5, 0, height / 3],
      [-0.5, 0, height / 3],
    ];
    const points = vertices.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const outline = new THREE.BufferGeometry().setFromPoints(points);
    const glowOutline = new THREE.BufferGeometry().setFromPoints(points.map((p) => p.clone().multiplyScalar(1.04)));
    const fillGeometry = new THREE.BufferGeometry();
    fillGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
    fillGeometry.setIndex([0, 1, 2]);
    fillGeometry.computeVertexNormals();

    this.outlineMaterial = new THREE.LineBasicMaterial({
      color: COLORS[0], transparent: true, opacity: 0.92, depthWrite: false,
    });
    this.glowMaterial = new THREE.LineBasicMaterial({
      color: COLORS[0], transparent: true, opacity: 0.28,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.fillMaterial = new THREE.MeshBasicMaterial({
      color: COLORS[0], transparent: true, opacity: 0.075,
      depthWrite: false, side: THREE.DoubleSide,
    });

    this.outline = new THREE.LineLoop(outline, this.outlineMaterial);
    this.glow = new THREE.LineLoop(glowOutline, this.glowMaterial);
    this.face = new THREE.Mesh(fillGeometry, this.fillMaterial);
    this.face.renderOrder = 2;
    this.outline.renderOrder = 3;
    this.glow.renderOrder = 4;
    this.group.add(this.face, this.outline, this.glow);
    sceneGroup.add(this.group);
  }

  setDepth(depth, width = 10, blockSize = 1, height = 22) {
    const layout = getDeltaGridLayout(depth, width, blockSize, height);
    this.group.position.set(layout.centerX, layout.floorY + 0.037, layout.centerZ);
    this.group.scale.setScalar(layout.side);
    this.layout = layout;
    return layout;
  }

  advance() {
    this.steps++;
    this.targetRotation = this.steps * TURN;
    for (const material of [this.outlineMaterial, this.glowMaterial, this.fillMaterial]) {
      material.color.setHex(this.colors[this.steps % this.colors.length]);
    }
    if (this.reducedMotion) this.group.rotation.y = this.targetRotation;
  }

  update(time = 0) {
    const dt = Math.min(100, Math.max(0, time - (this.lastTime ?? time)));
    this.lastTime = time;
    if (this.reducedMotion) return;
    const remaining = this.targetRotation - this.group.rotation.y;
    this.group.rotation.y += Math.min(remaining, dt * TURN / 260);
  }

  dispose(sceneGroup) {
    sceneGroup?.remove(this.group);
    for (const child of this.group.children) {
      child.geometry?.dispose();
      child.material?.dispose();
    }
    this.group.clear();
  }
}
