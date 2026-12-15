// TetrAIs 3D Three.js Render Manager
import { DeltaGridMarker } from './DeltaGridMarker.js';
import { DEFAULT_CAMERA_VIEW,fitBoardCamera,validateCameraView,wrapAngle,nativeCameraPlacement } from './camera-framing.js';

const BASE_COLORS = [[0, 1, 0], [0, 1, 1], [1, 0, 1]];
let nextRendererInstance=0;

export class RenderManager {
  constructor(options = {}) {
    this.THREE = window.THREE;
    if (!this.THREE) {
      throw new Error('Three.js must be loaded before RenderManager.');
    }

    this.container = options.container;
    this.width = options.width || 10;
    this.height = options.height || 22;
    this.depth = options.depth || 10;
    this.blockSize = options.blockSize || 1;
    this.isMiniView = options.isMiniView || false;
    this.enableStarfield = options.enableStarfield !== false;
    this.adaptiveCamera=options.adaptiveCamera!==false;
    this.framingZoom=1;this.focusY=0;this.cameraListeners=new Set();this.presentationDrivers=new Set();
    this.renderCosts=[];this.renderedFrames=0;

    // Performance settings
    this.performancePreset = options.performancePreset || 'auto';
    this.targetFPS = 60;
    this.frameInterval = 1000 / 60;
    this.lastFrameRender = 0;
    this.starCount = 1000;
    this.starfieldRotationRate = 0.0001;

    this.performanceSettings = {
      low: { fps: 30, stars: 300, starRotation: 0, pixelRatio: 1 },
      medium: { fps: 45, stars: 700, starRotation: 0.00005, pixelRatio: 1.5 },
      high: {
        fps: 60,
        stars: 1000,
        starRotation: 0.0001,
        pixelRatio: window.devicePixelRatio || 1,
      },
    };

    // Camera settings
    this.spherical = new this.THREE.Spherical(30, DEFAULT_CAMERA_VIEW.phi, DEFAULT_CAMERA_VIEW.theta);
    this.rotationPoint = new this.THREE.Vector3(0, 0, 0);
    this.rotateSpeed = 1;
    const savedSensitivity = Number(localStorage.getItem('tetrais_camera_sensitivity') ?? 1);
    this.cameraSensitivity = Number.isFinite(savedSensitivity) ? Math.max(.5, Math.min(2, savedSensitivity)) : 1;
    this.reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.LOOK_UP_GAIN = 0.35;
    this.LOOK_UP_BASELINE = 20;
    this.manualLookYOffset = 0;
    const savedAutoZoom = localStorage.getItem('tetrais_auto_zoom');
    this.autoZoomEnabled = savedAutoZoom !== null ? savedAutoZoom === 'true' : !this.isMiniView;

    // Materials and caching
    this.materialCache = {};
    this.materialCacheSolid = {};
    this.materialCacheGhost = {};

    this.initScene();
    this.initGeometries();
    this.initCamera();
    this.initRenderer();

    if (!this.isMiniView && this.enableStarfield) {
      this.initStarfield();
    }
  }

  initGeometries() {
    const THREE = this.THREE;
    this.sharedBlockGeometry = new THREE.BoxGeometry(
      this.blockSize,
      this.blockSize,
      this.blockSize
    );
    this.sharedEdgesGeometry = new THREE.EdgesGeometry(this.sharedBlockGeometry);
    this.sharedEdgeMaterial = new THREE.LineBasicMaterial({
      color: 0x000000,
      opacity: 0.2,
      transparent: true,
    });
    this.sharedSolidEdgeMaterial = new THREE.LineBasicMaterial({
      color: 0x000000,
      opacity: 1,
      transparent: false,
    });

    this.sharedGhostGeometry = new THREE.BoxGeometry(
      this.blockSize - 0.02,
      this.blockSize - 0.02,
      this.blockSize - 0.02
    );
    this.sharedGhostEdgesGeometry = new THREE.EdgesGeometry(
      this.sharedGhostGeometry
    );
  }

  initScene() {
    const THREE = this.THREE;
    this.scene = new THREE.Scene();
    this.gameGroup = new THREE.Group();
    this.scene.add(this.gameGroup);

    this.ambientLight = new THREE.AmbientLight(0x404040);
    this.gameGroup.add(this.ambientLight);

    this.directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
    this.directionalLight.position.set(0, 50, 50);
    this.gameGroup.add(this.directionalLight);

    this.piecesGroup = new THREE.Group();
    this.gameGroup.add(this.piecesGroup);

    this.activePieceGroup = new THREE.Group();
    this.piecesGroup.add(this.activePieceGroup);

    this.ghostPieceGroup = new THREE.Group();
    this.piecesGroup.add(this.ghostPieceGroup);

    this.deltaMarker = null;
    this.recreateGrid();
  }

  createRectangularGrid(width, depth, cellSize) {
    const THREE = this.THREE;
    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const halfWidth = (width * cellSize) / 2;
    const halfDepth = (depth * cellSize) / 2;

    for (let i = 0; i <= depth; i++) {
      const z = -halfDepth + i * cellSize;
      vertices.push(-halfWidth, 0, z, halfWidth, 0, z);
    }
    for (let j = 0; j <= width; j++) {
      const x = -halfWidth + j * cellSize;
      vertices.push(x, 0, -halfDepth, x, 0, halfDepth);
    }

    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(vertices, 3)
    );
    const material = new THREE.LineBasicMaterial({
      color: 0x888888,
      opacity: 0.5,
      transparent: true,
    });
    return new THREE.LineSegments(geometry, material);
  }

  recreateGrid() {
    const THREE = this.THREE;
    const depthCenterOffset =
      this.depth % 2 === 0 ? -this.blockSize / 2 : 0;
    if (this.base) {
      this.gameGroup.remove(this.base);
      this.disposeObject(this.base);
    }
    if (this.gridHelper) {
      this.gameGroup.remove(this.gridHelper);
      this.disposeObject(this.gridHelper);
    }
    if (this.gridEdges) {
      this.gameGroup.remove(this.gridEdges);
      this.disposeObject(this.gridEdges);
    }

    // The full rectangular floor shares the line-clear palette.
    this.baseMaterial = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const baseGeometry = new THREE.PlaneGeometry(
      this.width * this.blockSize,
      this.depth * this.blockSize
    );
    this.base = new THREE.Mesh(baseGeometry, this.baseMaterial);
    this.base.rotation.x = Math.PI / 2;
    this.base.position.set(
      -this.blockSize / 2,
      (-this.height / 2) * this.blockSize - this.blockSize / 2,
      depthCenterOffset
    );
    this.gameGroup.add(this.base);

    this.gridHelper = this.createRectangularGrid(
      this.width,
      this.depth,
      this.blockSize
    );
    this.gridHelper.position.set(
      -this.blockSize / 2,
      (-this.height / 2) * this.blockSize - this.blockSize / 2 + 0.01,
      depthCenterOffset
    );
    this.gameGroup.add(this.gridHelper);

    const gridEdgesGeometry = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(
        this.width * this.blockSize,
        this.height * this.blockSize,
        this.depth * this.blockSize
      )
    );
    const gridEdgesMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff,
      opacity: 0.3,
      transparent: true,
    });
    this.gridEdges = new THREE.LineSegments(gridEdgesGeometry, gridEdgesMaterial);
    this.gridEdges.position.set(
      -this.blockSize / 2,
      -this.blockSize / 2,
      depthCenterOffset
    );
    this.gameGroup.add(this.gridEdges);

    if (!this.deltaMarker) this.deltaMarker = new DeltaGridMarker(THREE, this.gameGroup);
    this.deltaMarker.setDepth(this.depth, this.width, this.blockSize, this.height);
    this.updateRotationPoint();
  }

  setGridDepth(newDepth) {
    this.depth = newDepth;
    this.recreateGrid();
    this.initCamera();
  }

  updateRotationPoint() {
    if(this.adaptiveCamera){this.applyAdaptiveCamera();return;}
    const depthFactor = (this.depth - 1) / 9;
    const pivotY =
      -((this.height / 2) * this.blockSize) + (7 - 4 * depthFactor);
    const baseRadius = 20 + 20 * depthFactor;
    const extraZ = (this.spherical.radius - baseRadius) * 0.2;
    const depthCenterOffset =
      this.depth % 2 === 0 ? -this.blockSize / 2 : 0;
    const pivotZ =
      depthCenterOffset - this.blockSize / 2 - extraZ - this.depth / 2;

    this.rotationPoint.set(-this.blockSize, pivotY, pivotZ);
    if (this.camera) {
      this.camera.lookAt(this.getLookTarget());
    }
  }

  getLookTarget() {
    if(this.adaptiveCamera)return this.rotationPoint.clone();
    const bias =
      Math.max(0, this.spherical.radius - this.LOOK_UP_BASELINE) *
      this.LOOK_UP_GAIN;
    return new this.THREE.Vector3(
      this.rotationPoint.x,
      this.rotationPoint.y + bias + this.manualLookYOffset,
      this.rotationPoint.z
    );
  }

  applyManualLookPan(dy) {
    if(this.adaptiveCamera){const args={depth:this.depth,height:this.height,blockSize:this.blockSize,highestY:this.highestY??(-this.height/2-1),zoom:this.framingZoom};const before=nativeCameraPlacement({...args,focusY:this.focusY,autoZoom:this.autoZoomEnabled}).focusY,base=nativeCameraPlacement({...args,focusY:0,autoZoom:false}).focusY;this.focusY=Math.max(-.45,Math.min(.45,before-base+dy/this.height));this.autoZoomEnabled=false;this.applyAdaptiveCamera();this.notifyCameraChange('focus');return;}
    this.manualLookYOffset = Math.max(
      -30,
      Math.min(30, this.manualLookYOffset + dy)
    );
    this.autoZoomEnabled = false;
    if (this.camera) {
      this.camera.lookAt(this.getLookTarget());
    }
  }

  recoverCameraFraming() {
    if(this.adaptiveCamera){this.applyCameraView(DEFAULT_CAMERA_VIEW);this.notifyCameraChange('reset');return;}
    this.manualLookYOffset = 0;
    const savedAutoZoom = localStorage.getItem('tetrais_auto_zoom');
    if (savedAutoZoom !== null) {
      this.autoZoomEnabled = savedAutoZoom === 'true';
    } else {
      this.autoZoomEnabled = !this.isMiniView;
    }
  }

  orbitCamera(dx, dy) {
    this.spherical.theta -= dx * 0.005 * this.rotateSpeed * this.cameraSensitivity;
    this.spherical.phi -= dy * 0.005 * this.rotateSpeed * this.cameraSensitivity;
    const EPS = 0.000001;
    this.spherical.phi = Math.max(
      EPS,
      Math.min(Math.PI - EPS, this.spherical.phi)
    );
    if(this.adaptiveCamera){this.spherical.theta=wrapAngle(this.spherical.theta);this.spherical.phi=Math.max(.05,Math.min(Math.PI-.05,this.spherical.phi));this.applyAdaptiveCamera();this.notifyCameraChange('orbit');return;}
    const offset = new this.THREE.Vector3().setFromSpherical(this.spherical);
    this.camera.position.copy(this.rotationPoint).add(offset);
    this.camera.lookAt(this.getLookTarget());
  }

  zoomCamera(deltaY) {
    if(this.adaptiveCamera){const current=this.spherical.radius,next=Math.max(5,current+deltaY*.05*this.cameraSensitivity);this.framingZoom=Math.max(.15,Math.min(4,this.framingZoom*next/current));this.applyAdaptiveCamera();this.notifyCameraChange('zoom');return;}
    this.spherical.radius += deltaY * 0.05 * this.cameraSensitivity;
    this.spherical.radius = Math.max(5, Math.min(100, this.spherical.radius));
    const offset = new this.THREE.Vector3().setFromSpherical(this.spherical);
    this.camera.position.copy(this.rotationPoint).add(offset);
    this.camera.lookAt(this.getLookTarget());
  }

  initCamera() {
    const THREE = this.THREE;
    const width = this.container ? this.container.clientWidth : window.innerWidth;
    const height = this.container ? this.container.clientHeight : window.innerHeight;
    const aspect = width > 0 && height > 0 ? width / height : 1;

    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 1000);
    if(this.adaptiveCamera){this.applyAdaptiveCamera();return;}
    const depthFactor = (this.depth - 1) / 9;
    const baseDistance = 24 + 14 * depthFactor;

    this.camera.position.set(
      this.rotationPoint.x + baseDistance * 0.6,
      this.rotationPoint.y + baseDistance * 0.8,
      this.rotationPoint.z + baseDistance
    );

    const offset = this.camera.position.clone().sub(this.rotationPoint);
    this.spherical.setFromVector3(offset);
    this.camera.lookAt(this.getLookTarget());
  }

  initRenderer() {
    const THREE = this.THREE;
    this.canvas = document.createElement('canvas');
    this.canvas.dataset.renderInstance=String(++nextRendererInstance);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });

    if (this.container) {
      this.container.appendChild(this.renderer.domElement);
    }

    this.applyPerformancePreset(this.performancePreset);
    this.handleResize();
  }

  applyPerformancePreset(preset) {
    this.performancePreset = ['auto', 'low', 'medium', 'high'].includes(preset) ? preset : 'auto';
    const activePreset = this.performancePreset === 'auto' ? 'high' : this.performancePreset;
    const settings = this.performanceSettings[activePreset];

    this.targetFPS = settings.fps;
    this.frameInterval = 1000 / this.targetFPS;
    this.starCount = settings.stars;
    this.starfieldRotationRate = settings.starRotation;

    if (this.renderer) {
      this.renderer.setPixelRatio(
        Math.min(settings.pixelRatio, window.devicePixelRatio || 1)
      );
    }
    if (this.starfieldGroup) {
      this.rebuildStarfield();
    }
  }

  initStarfield() {
    const THREE = this.THREE;
    this.starfieldGroup = new THREE.Group();
    this.gameGroup.add(this.starfieldGroup);
    this.rebuildStarfield();
  }

  rebuildStarfield() {
    const THREE = this.THREE;
    if (!this.starfieldGroup) return;

    while (this.starfieldGroup.children.length > 0) {
      const child = this.starfieldGroup.children[0];
      this.disposeObject(child);
      this.starfieldGroup.remove(child);
    }

    const positions = new Float32Array(this.starCount * 3);
    const colors = new Float32Array(this.starCount * 3);
    const range = 200;

    for (let i = 0; i < this.starCount; i++) {
      const radius = 35 + Math.sqrt(Math.random()) * range * 0.62;
      const arm = i % 4;
      const angle = arm * Math.PI / 2 + radius * 0.034 + (Math.random() - 0.5) * 0.72;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = (Math.random() - 0.5) * range * 0.75;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
      const blue = Math.random();
      colors[i * 3] = 0.05 + 0.10 * blue;
      colors[i * 3 + 1] = 0.38 + 0.32 * blue;
      colors[i * 3 + 2] = 0.75 + 0.25 * blue;
    }

    this.starGeometry = new THREE.BufferGeometry();
    this.starGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3)
    );
    this.starGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMat = new THREE.PointsMaterial({
      size: 0.62,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      opacity: 0.63,
    });
    const stars = new THREE.Points(this.starGeometry, starMat);
    this.starfieldGroup.add(stars);
  }

  handleResize() {
    if (!this.renderer || !this.camera) return;
    const bounds = this.canvas?.getBoundingClientRect();
    const width = Math.round(bounds?.width || (this.container ? this.container.clientWidth : window.innerWidth));
    const height = Math.round(bounds?.height || (this.container ? this.container.clientHeight : window.innerHeight));
    if (width <= 0 || height <= 0) return;

    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if(this.adaptiveCamera)this.applyAdaptiveCamera();
    this.queueCameraRender();
  }

  getCameraView() {return {theta:wrapAngle(this.spherical.theta),phi:this.spherical.phi,zoom:this.framingZoom,focusY:this.focusY,autoZoom:!!this.autoZoomEnabled};}
  applyCameraView(value,{render=true}={}) {
    const view=validateCameraView(value);this.adaptiveCamera=true;
    this.spherical.theta=view.theta;this.spherical.phi=view.phi;this.framingZoom=view.zoom;this.focusY=view.focusY;this.autoZoomEnabled=view.autoZoom;
    this.applyAdaptiveCamera();if(render)this.queueCameraRender();
  }
  applyAdaptiveCamera() {
    if(!this.camera)return;
    const native=nativeCameraPlacement({depth:this.depth,height:this.height,blockSize:this.blockSize,highestY:this.highestY??(-this.height/2-1),zoom:this.framingZoom,focusY:this.focusY,autoZoom:this.autoZoomEnabled});
    const fit=fitBoardCamera({width:this.width,height:this.height,depth:this.depth,blockSize:this.blockSize,aspect:this.camera.aspect,fov:this.camera.fov,theta:this.spherical.theta,phi:this.spherical.phi,focusY:native.focusY});
    this.rotationPoint.set(fit.target.x,fit.target.y,fit.target.z);this.spherical.radius=fit.radius*this.framingZoom*native.radiusScale;
    this.camera.position.copy(this.rotationPoint).add(new this.THREE.Vector3().setFromSpherical(this.spherical));
    this.camera.lookAt(this.rotationPoint);this.camera.updateMatrixWorld();
    if(this.canvas?.dataset) {
      const projected=fit.corners.map(c=>new this.THREE.Vector3(c.x,c.y,c.z).project(this.camera));
      const bounds={x:Math.max(...projected.map(p=>Math.abs(p.x))),y:Math.max(...projected.map(p=>Math.abs(p.y))),radius:this.spherical.radius,aspect:this.camera.aspect};
      const view=JSON.stringify(this.getCameraView()),metrics=JSON.stringify(bounds);
      if(this.canvas.dataset.cameraView!==view)this.canvas.dataset.cameraView=view;
      if(this.canvas.dataset.cameraBounds!==metrics)this.canvas.dataset.cameraBounds=metrics;
    }
  }
  onCameraChange(listener) {this.cameraListeners.add(listener);return ()=>this.cameraListeners.delete(listener);}
  onBeforeRender(listener) {this.presentationDrivers.add(listener);return ()=>this.presentationDrivers.delete(listener);}
  notifyCameraChange(reason) {for(const listener of this.cameraListeners)listener(this.getCameraView(),reason);this.queueCameraRender();}
  queueCameraRender() {
    if(!this.renderer || this.cameraRenderFrame!==undefined || this.destroyed)return;
    this.cameraRenderFrame=requestAnimationFrame(time=>{this.cameraRenderFrame=undefined;if(!this.destroyed)this.render(time);});
  }
  performanceSnapshot() {
    return {frames:this.renderedFrames||0,cpuMs:this.renderCosts?.length?this.renderCosts.reduce((a,b)=>a+b,0)/this.renderCosts.length:0,
      drawCalls:this.renderer?.info?.render?.calls||0,triangles:this.renderer?.info?.render?.triangles||0,geometries:this.renderer?.info?.memory?.geometries||0};
  }

  getCachedMaterial(color, opacity = 0.2, transparent = true) {
    const key = `${color}_${opacity}_${transparent}`;
    if (!this.materialCache[key]) {
      this.materialCache[key] = new this.THREE.MeshLambertMaterial({
        color,
        opacity,
        transparent,
      });
    }
    return this.materialCache[key];
  }

  getSolidMaterial(color) {
    if (!this.materialCacheSolid[color]) {
      this.materialCacheSolid[color] = new this.THREE.MeshLambertMaterial({
        color,
        opacity: 1,
        transparent: false,
      });
    }
    return this.materialCacheSolid[color];
  }

  getGhostMaterial(color) {
    if (!this.materialCacheGhost[color]) {
      this.materialCacheGhost[color] = new this.THREE.MeshLambertMaterial({
        color,
        opacity: 0.5,
        transparent: false,
      });
    }
    return this.materialCacheGhost[color];
  }

  renderActivePiece(piece, {opacity = .2} = {}) {
    const THREE = this.THREE;
    while (this.activePieceGroup.children.length > 0) {
      const child = this.activePieceGroup.children[0];
      this.activePieceGroup.remove(child);
      this.disposeObject(child);
    }
    if (!piece) return;

    const material = this.getCachedMaterial(piece.color, opacity, true);
    for (const pos of piece.blocks) {
      const cube = new THREE.Mesh(this.sharedBlockGeometry, material);
      const edges = new THREE.LineSegments(
        this.sharedEdgesGeometry,
        this.sharedEdgeMaterial
      );
      const block = new THREE.Group();
      block.add(cube);
      block.add(edges);
      block.position.set(
        pos.x * this.blockSize,
        pos.y * this.blockSize,
        pos.z * this.blockSize
      );
      this.activePieceGroup.add(block);
    }
  }

  renderGhostPiece(ghostBlocks, color = 0x00ffff) {
    const THREE = this.THREE;
    while (this.ghostPieceGroup.children.length > 0) {
      const child = this.ghostPieceGroup.children[0];
      this.ghostPieceGroup.remove(child);
      this.disposeObject(child);
    }
    if (!ghostBlocks || ghostBlocks.length === 0) return;

    const material = this.getGhostMaterial(color);
    for (const pos of ghostBlocks) {
      const cube = new THREE.Mesh(this.sharedGhostGeometry, material);
      const edges = new THREE.LineSegments(
        this.sharedGhostEdgesGeometry,
        this.sharedEdgeMaterial
      );
      const ghostBlock = new THREE.Group();
      ghostBlock.add(cube);
      ghostBlock.add(edges);
      ghostBlock.position.set(
        pos.x * this.blockSize,
        pos.y * this.blockSize,
        pos.z * this.blockSize
      );
      this.ghostPieceGroup.add(ghostBlock);
    }
  }

  rebuildMergedGridMesh(grid) {
    const THREE = this.THREE;
    if (this.mergedGridMesh) {
      this.piecesGroup.remove(this.mergedGridMesh);
      this.disposeObject(this.mergedGridMesh);
      this.mergedGridMesh = null;
    }
    if (this.mergedEdgesMesh) {
      this.piecesGroup.remove(this.mergedEdgesMesh);
      this.disposeObject(this.mergedEdgesMesh);
      this.mergedEdgesMesh = null;
    }

    const keys = Object.keys(grid);
    if (keys.length === 0) return;

    const positions = [];
    const colors = [];
    const edgePositions = [];
    const halfSize = this.blockSize / 2;
    const cubeVerts = [
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ];
    const cubeFaces = [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 4, 7, 3],
      [1, 2, 6, 5],
      [3, 7, 6, 2],
      [0, 1, 5, 4],
    ];
    const edgeIndices = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const block = grid[key];
      if (!block) continue;
      const [px, py, pz] = key.split(',').map((n) => Number(n) * this.blockSize);
      const col = block.blockColor || 0xffffff;
      const r = ((col >> 16) & 255) / 255;
      const g = ((col >> 8) & 255) / 255;
      const b = (col & 255) / 255;

      for (let f = 0; f < cubeFaces.length; f++) {
        const face = cubeFaces[f];
        const v0 = cubeVerts[face[0]];
        const v1 = cubeVerts[face[1]];
        const v2 = cubeVerts[face[2]];
        const v3 = cubeVerts[face[3]];

        positions.push(
          px + v0[0] * halfSize,
          py + v0[1] * halfSize,
          pz + v0[2] * halfSize,
          px + v1[0] * halfSize,
          py + v1[1] * halfSize,
          pz + v1[2] * halfSize,
          px + v2[0] * halfSize,
          py + v2[1] * halfSize,
          pz + v2[2] * halfSize,
          px + v0[0] * halfSize,
          py + v0[1] * halfSize,
          pz + v0[2] * halfSize,
          px + v2[0] * halfSize,
          py + v2[1] * halfSize,
          pz + v2[2] * halfSize,
          px + v3[0] * halfSize,
          py + v3[1] * halfSize,
          pz + v3[2] * halfSize
        );
        for (let c = 0; c < 6; c++) {
          colors.push(r, g, b);
        }
      }

      for (let e = 0; e < edgeIndices.length; e++) {
        const ei = edgeIndices[e];
        const ev0 = cubeVerts[ei[0]];
        const ev1 = cubeVerts[ei[1]];
        edgePositions.push(
          px + ev0[0] * halfSize,
          py + ev0[1] * halfSize,
          pz + ev0[2] * halfSize,
          px + ev1[0] * halfSize,
          py + ev1[1] * halfSize,
          pz + ev1[2] * halfSize
        );
      }
    }

    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3)
    );
    mergedGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    mergedGeo.computeVertexNormals();

    const mergedMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mergedGridMesh = new THREE.Mesh(mergedGeo, mergedMat);
    this.piecesGroup.add(this.mergedGridMesh);

    const edgesGeo = new THREE.BufferGeometry();
    edgesGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(edgePositions, 3)
    );
    this.mergedEdgesMesh = new THREE.LineSegments(
      edgesGeo,
      this.sharedSolidEdgeMaterial
    );
    this.piecesGroup.add(this.mergedEdgesMesh);
  }

  updateCameraPosition(highestY = -this.height / 2 - 3) {
    this.highestY=highestY;
    if(this.adaptiveCamera){if(this.autoZoomEnabled)this.applyAdaptiveCamera();return;}
    if (!this.autoZoomEnabled) return;

    const filledHeight = highestY + this.height / 2 + 1;
    const depthFactor = (this.depth - 1) / 9;
    const minRadius = 24 + 12 * depthFactor;
    const maxRadius = 34 + 16 * depthFactor;
    const newRadius =
      minRadius + (maxRadius - minRadius) * (filledHeight / this.height);

    this.spherical.radius += (newRadius - this.spherical.radius) * 0.1;
    const offset = new this.THREE.Vector3().setFromSpherical(this.spherical);
    const extraYOffset = (this.spherical.radius - minRadius) * 0.15;
    const extraZOffset = (this.spherical.radius - minRadius) * 0.15;

    this.camera.position.set(
      this.rotationPoint.x + offset.x - 1,
      this.rotationPoint.y + offset.y + extraYOffset,
      this.rotationPoint.z + offset.z + extraZOffset
    );
    this.camera.lookAt(this.getLookTarget());
  }

  updateBaseGridColor(linesCleared = 0, time = 0) {
    this.baseLinesCleared = Math.max(0, Math.trunc(linesCleared) || 0);
    if (!this.baseMaterial) return;
    // Flow through each palette color over six seconds; reduced motion stays static.
    const phase = this.baseLinesCleared + (this.reducedMotion ? 0 : Math.max(0, time) / 6000);
    const index = Math.floor(phase) % BASE_COLORS.length;
    const from = BASE_COLORS[index];
    const to = BASE_COLORS[(index + 1) % BASE_COLORS.length];
    const mix = phase % 1;
    this.baseMaterial.color.setRGB(
      from[0] + (to[0] - from[0]) * mix,
      from[1] + (to[1] - from[1]) * mix,
      from[2] + (to[2] - from[2]) * mix
    );
    this.baseMaterial.transparent = true;
    this.baseMaterial.opacity = 0.25;
  }

  render(time = performance.now()) {
    for(const driver of this.presentationDrivers||[])driver(time);
    if (this.starfieldGroup && !this.reducedMotion) {
      const dt = Math.min(2, Math.max(0, (time - (this.lastStarfieldTime ?? time)) / (1000 / 60)));
      this.starfieldGroup.rotation.y += this.starfieldRotationRate * dt;
      this.starfieldGroup.rotation.z = Math.sin(time * 0.00006) * 0.065;
      this.lastStarfieldTime = time;
    }
    this.updateBaseGridColor(this.baseLinesCleared || 0, time);
    this.deltaMarker?.update(time);
    const began=performance.now();this.renderer.render(this.scene, this.camera);
    this.renderedFrames=(this.renderedFrames||0)+1;this.renderCosts?.push(performance.now()-began);if(this.renderCosts?.length>60)this.renderCosts.shift();
  }

  disposeObject(obj) {
    if (!obj) return;
    const shared=new Set([this.sharedBlockGeometry,this.sharedEdgesGeometry,this.sharedGhostGeometry,this.sharedGhostEdgesGeometry,this.sharedEdgeMaterial,this.sharedSolidEdgeMaterial,
      ...Object.values(this.materialCache||{}),...Object.values(this.materialCacheSolid||{}),...Object.values(this.materialCacheGhost||{})]);
    const dispose=node=>{
      if(node.geometry){if(!shared.has(node.geometry))node.geometry.dispose();node.geometry=null;}
      for(const material of Array.isArray(node.material)?node.material:[node.material])if(material&&!shared.has(material))material.dispose?.();
      node.material=null;
    };
    if(obj.traverse)obj.traverse(dispose);else dispose(obj);
  }

  cleanup() {
    if (this.mergedGridMesh) {
      this.piecesGroup.remove(this.mergedGridMesh);
      this.disposeObject(this.mergedGridMesh);
      this.mergedGridMesh = null;
    }
    if (this.mergedEdgesMesh) {
      this.piecesGroup.remove(this.mergedEdgesMesh);
      this.disposeObject(this.mergedEdgesMesh);
      this.mergedEdgesMesh = null;
    }
    while (this.activePieceGroup.children.length > 0) {
      const child = this.activePieceGroup.children[0];
      this.activePieceGroup.remove(child);
      this.disposeObject(child);
    }
    while (this.ghostPieceGroup.children.length > 0) {
      const child = this.ghostPieceGroup.children[0];
      this.ghostPieceGroup.remove(child);
      this.disposeObject(child);
    }
  }

  destroy() {
    if(this.destroyed)return;
    this.destroyed=true;if(this.cameraRenderFrame!==undefined)cancelAnimationFrame(this.cameraRenderFrame);
    this.cameraListeners?.clear();this.presentationDrivers?.clear();
    this.deltaMarker?.dispose(this.gameGroup);
    this.deltaMarker = null;
    this.cleanup();
    const geometries=new Set([this.sharedBlockGeometry,this.sharedEdgesGeometry,this.sharedGhostGeometry,this.sharedGhostEdgesGeometry]);
    const materials=new Set([this.sharedEdgeMaterial,this.sharedSolidEdgeMaterial,...Object.values(this.materialCache||{}),...Object.values(this.materialCacheSolid||{}),...Object.values(this.materialCacheGhost||{})]);
    this.scene?.traverse(node=>{if(node.geometry)geometries.add(node.geometry);for(const material of Array.isArray(node.material)?node.material:[node.material])if(material)materials.add(material);});
    for(const geometry of geometries)geometry?.dispose();for(const material of materials)material?.dispose();
    this.scene?.clear();this.materialCache={};this.materialCacheSolid={};this.materialCacheGhost={};
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }
  }
}
