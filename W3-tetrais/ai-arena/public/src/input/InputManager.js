// TetrAIs 3D Input Manager with Complete Pointer, Mouse, and Settings Lifecycle
import { tetraisKeyboard } from './TetrAIsKeyboardManager.js';
import {pointOnDragPlane,cameraMoveForWorld} from './cursor-grid-drag.js';

export const DEFAULT_CONTROL_SETTINGS = {
  touchThreshold: 8, // Drag activation threshold in pixels (5-60px)
  moveSensitivity: 0.18, // Movement sensitivity scale (0.02-0.30)
  autoDropOnRelease: false, // Drop piece on release (hard drop on valid drag release)
  autoZoom: true, // Enable automatic camera framing
  touchControls: true, // Show controls on touch / mobile screens
  reverseMobileControls: false, // Swap mobile movement and rotation sides
  centerDrag: true, // Center button in drag (soft drop included in drag-across)
  rotateDrag: true, // Rotation drag (X,Y,Z sequential drag-across)
  mouseRotationMode: 'direct',
  mouseGestureInterval: 250,
  rotationSpeed: 150, // Rotation button repeat interval in milliseconds (50-300ms)
  moveSpeed: 75, // Move button repeat interval in milliseconds (25-200ms)
  moveAcceleration: true, // Accelerate movement button repeat intervals
};

export const ROTATION_SEQUENCE = ['z', 'y', 'x'];
export const TOUCH_ROTATION_SEQUENCE = ['z', 'y', 'x'];

export class InputManager {
  constructor(options = {}) {
    this.onAction = options.onAction || (() => {});
    this.getIsPaused = options.getIsPaused || (() => false);
    this.getCameraTheta = options.getCameraTheta || (() => 0);
    this.active = options.active !== false;
    this.pieceControlsEnabled = true;

    this.pressedKeys = new Set();
    this.activeRepeatTimers = new Set();
    this.disposables = [];

    // Control settings
    this.touchThreshold = DEFAULT_CONTROL_SETTINGS.touchThreshold;
    this.pieceMoveSensitivity = DEFAULT_CONTROL_SETTINGS.moveSensitivity;
    this.autoDropOnRelease = DEFAULT_CONTROL_SETTINGS.autoDropOnRelease;
    this.autoZoom = DEFAULT_CONTROL_SETTINGS.autoZoom;
    this.touchControls = DEFAULT_CONTROL_SETTINGS.touchControls;
    this.reverseMobileControls = DEFAULT_CONTROL_SETTINGS.reverseMobileControls;
    this.centerDrag = DEFAULT_CONTROL_SETTINGS.centerDrag;
    this.rotateDrag = DEFAULT_CONTROL_SETTINGS.rotateDrag;
    this.mouseRotationMode = DEFAULT_CONTROL_SETTINGS.mouseRotationMode;
    this.mouseGestureInterval = DEFAULT_CONTROL_SETTINGS.mouseGestureInterval;
    this.rotationSpeed = DEFAULT_CONTROL_SETTINGS.rotationSpeed;
    this.moveSpeed = DEFAULT_CONTROL_SETTINGS.moveSpeed;
    this.moveAcceleration = DEFAULT_CONTROL_SETTINGS.moveAcceleration;

    // Active piece drag state
    this.isDraggingPiece = false;
    this.dragPointerId = null;
    this.dragPieceId = null;
    this.dragStartPointerX = 0;
    this.dragStartPointerY = 0;
    this.dragLastPointerX = 0;
    this.dragLastPointerY = 0;
    this.accumulatedX = 0;
    this.accumulatedY = 0;
    this.hasMovedPiece = false;
    this.isDragThresholdMet = false;

    this.rightClickCount = 0;
    this.rightClickTimer = null;
    this.rightClickPieceId = null;
    // Legacy mouse clicks and touchscreen taps retain separate axis cycles.
    this.rightClickSequenceIndex = 0;
    this.touchTapSequenceIndex = 0;
    this.dragPointerType = null;
    this.isRightButtonPressed = false;

    // Camera orbit state (middle mouse button)
    this.isOrbitingCamera = false;
    this.orbitPointerId = null;
    this.orbitStartX = 0;
    this.orbitStartY = 0;

    // References for raycasting and canvas lifecycle
    this.canvasElement = null;
    this.cameraGetter = null;
    this.activePieceGroupGetter = null;
    this.activePieceGetter = null;
    this.projectedPieceGroupGetter = null;

    this.loadPreferences();
    if (this.active) {
      this.setupGlobalListeners();
    }
  }

  loadPreferences() {
    if (typeof localStorage === 'undefined') return;
    try {
      const savedThreshold = localStorage.getItem('tetrais_touch_threshold');
      if (savedThreshold !== null) {
        const val = parseInt(savedThreshold, 10);
        if (!isNaN(val) && val >= 5 && val <= 60) this.touchThreshold = val;
      }

      const savedSensitivity = localStorage.getItem('tetrais_move_sensitivity');
      if (savedSensitivity !== null) {
        const val = parseFloat(savedSensitivity);
        if (!isNaN(val) && val >= 0.02 && val <= 0.3) this.pieceMoveSensitivity = val;
      }

      // Upgrade the former default pair together; retain any customized combination.
      if(Number(savedThreshold)===25&&Number(savedSensitivity)===.1){
        this.touchThreshold=DEFAULT_CONTROL_SETTINGS.touchThreshold;
        this.pieceMoveSensitivity=DEFAULT_CONTROL_SETTINGS.moveSensitivity;
      }
      const savedAutoDrop = localStorage.getItem('tetrais_auto_drop_on_release');
      if (savedAutoDrop !== null) {
        this.autoDropOnRelease = savedAutoDrop === 'true';
      }

      const savedAutoZoom = localStorage.getItem('tetrais_auto_zoom');
      if (savedAutoZoom !== null) {
        this.autoZoom = savedAutoZoom === 'true';
      }

      const savedTouchControls = localStorage.getItem('tetrais_touch_controls');
      if (savedTouchControls !== null) {
        this.touchControls = savedTouchControls === 'true';
      }

      const savedReverseMobileControls = localStorage.getItem('tetrais_reverse_mobile_controls');
      if (savedReverseMobileControls !== null) {
        this.reverseMobileControls = savedReverseMobileControls === 'true';
      }

      const savedCenterDrag = localStorage.getItem('tetrais_center_drag');
      if (savedCenterDrag !== null) {
        this.centerDrag = savedCenterDrag === 'true';
      }

      const savedRotateDrag = localStorage.getItem('tetrais_rotate_drag');
      if (savedRotateDrag !== null) {
        this.rotateDrag = savedRotateDrag === 'true';
      }

      const mode = localStorage.getItem('tetrais_mouse_rotation_mode');
      if (mode === 'direct' || mode === 'legacy') this.mouseRotationMode = mode;
      const interval = Number(localStorage.getItem('tetrais_mouse_gesture_interval'));
      if (interval >= 180 && interval <= 400) this.mouseGestureInterval = interval;

      const savedRotationSpeed = localStorage.getItem('tetrais_rotation_speed');
      if (savedRotationSpeed !== null) {
        const val = parseInt(savedRotationSpeed, 10);
        if (!isNaN(val) && val >= 50 && val <= 300) this.rotationSpeed = val;
      }

      const savedMoveSpeed = localStorage.getItem('tetrais_move_speed');
      if (savedMoveSpeed !== null) {
        const val = parseInt(savedMoveSpeed, 10);
        if (!isNaN(val) && val >= 25 && val <= 200) this.moveSpeed = val;
      }

      const savedMoveAcceleration = localStorage.getItem('tetrais_move_acceleration');
      if (savedMoveAcceleration !== null) {
        this.moveAcceleration = savedMoveAcceleration === 'true';
      }
    } catch (err) {
      console.warn('Could not read control preferences:', err);
    }
  }

  savePreference(key, value) {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, String(value));
    } catch (err) {
      console.warn('Could not save control preference:', err);
    }
  }

  resetControlPreferences() {
    this.touchThreshold = DEFAULT_CONTROL_SETTINGS.touchThreshold;
    this.pieceMoveSensitivity = DEFAULT_CONTROL_SETTINGS.moveSensitivity;
    this.autoDropOnRelease = DEFAULT_CONTROL_SETTINGS.autoDropOnRelease;
    this.autoZoom = DEFAULT_CONTROL_SETTINGS.autoZoom;
    this.touchControls = DEFAULT_CONTROL_SETTINGS.touchControls;
    this.reverseMobileControls = DEFAULT_CONTROL_SETTINGS.reverseMobileControls;
    this.centerDrag = DEFAULT_CONTROL_SETTINGS.centerDrag;
    this.rotateDrag = DEFAULT_CONTROL_SETTINGS.rotateDrag;
    this.mouseRotationMode = DEFAULT_CONTROL_SETTINGS.mouseRotationMode;
    this.mouseGestureInterval = DEFAULT_CONTROL_SETTINGS.mouseGestureInterval;
    this.rotationSpeed = DEFAULT_CONTROL_SETTINGS.rotationSpeed;
    this.moveSpeed = DEFAULT_CONTROL_SETTINGS.moveSpeed;
    this.moveAcceleration = DEFAULT_CONTROL_SETTINGS.moveAcceleration;

    this.savePreference('tetrais_touch_threshold', this.touchThreshold);
    this.savePreference('tetrais_move_sensitivity', this.pieceMoveSensitivity);
    this.savePreference('tetrais_auto_drop_on_release', this.autoDropOnRelease);
    this.savePreference('tetrais_auto_zoom', this.autoZoom);
    this.savePreference('tetrais_touch_controls', this.touchControls);
    this.savePreference('tetrais_reverse_mobile_controls', this.reverseMobileControls);
    this.savePreference('tetrais_center_drag', this.centerDrag);
    this.savePreference('tetrais_rotate_drag', this.rotateDrag);
    this.cancelMouseRotationGesture();
    this.savePreference('tetrais_mouse_rotation_mode', this.mouseRotationMode);
    this.savePreference('tetrais_mouse_gesture_interval', this.mouseGestureInterval);
    this.savePreference('tetrais_rotation_speed', this.rotationSpeed);
    this.savePreference('tetrais_move_speed', this.moveSpeed);
    this.savePreference('tetrais_move_acceleration', this.moveAcceleration);
  }

  setTouchThreshold(val) {
    const num = Math.max(5, Math.min(60, parseInt(val, 10) || 25));
    this.touchThreshold = num;
    this.savePreference('tetrais_touch_threshold', num);
  }

  setMoveSensitivity(val) {
    const num = Math.max(0.02, Math.min(0.3, parseFloat(val) || 0.1));
    this.pieceMoveSensitivity = parseFloat(num.toFixed(2));
    this.savePreference('tetrais_move_sensitivity', this.pieceMoveSensitivity);
  }

  setAutoDropOnRelease(enabled) {
    this.autoDropOnRelease = Boolean(enabled);
    this.savePreference('tetrais_auto_drop_on_release', this.autoDropOnRelease);
  }

  setAutoZoom(enabled) {
    this.autoZoom = Boolean(enabled);
    this.savePreference('tetrais_auto_zoom', this.autoZoom);
  }

  setTouchControls(enabled) {
    this.touchControls = Boolean(enabled);
    this.savePreference('tetrais_touch_controls', this.touchControls);
  }

  setReverseMobileControls(enabled) {
    this.reverseMobileControls = Boolean(enabled);
    this.savePreference('tetrais_reverse_mobile_controls', this.reverseMobileControls);
  }

  setCenterDrag(enabled) {
    this.centerDrag = Boolean(enabled);
    this.savePreference('tetrais_center_drag', this.centerDrag);
  }

  setRotateDrag(enabled) {
    this.rotateDrag = Boolean(enabled);
    this.savePreference('tetrais_rotate_drag', this.rotateDrag);
  }

  setMouseRotationMode(mode) {
    this.cancelMouseRotationGesture();
    this.mouseRotationMode = mode === 'legacy' ? 'legacy' : 'direct';
    this.rightClickSequenceIndex = 0;
    this.savePreference('tetrais_mouse_rotation_mode', this.mouseRotationMode);
  }

  setMouseGestureInterval(value) {
    this.cancelMouseRotationGesture();
    this.mouseGestureInterval = Math.max(180, Math.min(400, Number(value) || 250));
    this.savePreference('tetrais_mouse_gesture_interval', this.mouseGestureInterval);
  }

  setRotationSpeed(val) {
    const num = Math.max(50, Math.min(300, parseInt(val, 10) || 150));
    this.rotationSpeed = num;
    this.savePreference('tetrais_rotation_speed', num);
  }

  setMoveSpeed(val) {
    const num = Math.max(25, Math.min(200, parseInt(val, 10) || 75));
    this.moveSpeed = num;
    this.savePreference('tetrais_move_speed', num);
  }

  setMoveAcceleration(enabled) {
    this.moveAcceleration = Boolean(enabled);
    this.savePreference('tetrais_move_acceleration', this.moveAcceleration);
  }

  setActive(active) {
    this.active = active;
    if (!active) this.cancelAllGestures();
  }

  setPieceControlsEnabled(enabled) {
    this.pieceControlsEnabled = Boolean(enabled);
    if (!this.pieceControlsEnabled) this.cancelPieceDrag();
  }

  setupGlobalListeners() {
    if (typeof window === 'undefined') return;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);

    window.addEventListener('keydown', this.handleKeyDown);
    this.disposables.push(() => window.removeEventListener('keydown', this.handleKeyDown));

    window.addEventListener('keyup', this.handleKeyUp);
    this.disposables.push(() => window.removeEventListener('keyup', this.handleKeyUp));

    window.addEventListener('blur', this.handleBlur);
    this.disposables.push(() => window.removeEventListener('blur', this.handleBlur));

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.disposables.push(() => document.removeEventListener('visibilitychange', this.handleVisibilityChange));
    }
  }

  handleBlur() {
    this.cancelAllGestures();
  }

  handleVisibilityChange() {
    if (typeof document !== 'undefined' && document.hidden) {
      this.cancelAllGestures();
    }
  }

  cancelAllGestures() {
    this.clearHeldInputs();
    this.cancelPieceDrag();
    this.cancelCameraOrbit();
  }

  clearHeldInputs() {
    this.pressedKeys.clear();
    for (const timer of this.activeRepeatTimers) {
      clearTimeout(timer);
    }
    this.activeRepeatTimers.clear();
  }

  cancelMouseRotationGesture() {
    clearTimeout(this.rightClickTimer);
    this.rightClickTimer = null;
    this.rightClickCount = 0;
    this.rightClickPieceId = null;
  }

  executeRightClickRotation() {
    if (!this.active || this.getIsPaused() || !this.pieceControlsEnabled) return;
    if (this.mouseRotationMode === 'legacy') {
      const axis = ROTATION_SEQUENCE[this.rightClickSequenceIndex];
      this.rightClickSequenceIndex = (this.rightClickSequenceIndex + 1) % 3;
      this.onAction('rotate', axis);this.reanchorMouseDrag?.();
      return;
    }
    const now = performance.now();
    // A delayed timer must not merge clicks whose actual gap exceeds the interval.
    if (this.rightClickCount && now - this.lastRightClickAt >= this.mouseGestureInterval) this.completeMouseRotationGesture();
    clearTimeout(this.rightClickTimer);
    if (this.rightClickCount === 0) this.rightClickPieceId = this.activePieceGetter?.()?.pieceId ?? null;
    this.lastRightClickAt = now;
    this.rightClickCount++;
    if (this.rightClickCount === 3) this.completeMouseRotationGesture();
    else {
      this.rightClickTimer = setTimeout(() => this.completeMouseRotationGesture(), this.mouseGestureInterval);
    }
  }

  completeMouseRotationGesture() {
    if (!this.rightClickCount) return;
    const axis = ROTATION_SEQUENCE[this.rightClickCount - 1];
    const pieceId = this.rightClickPieceId;
    this.cancelMouseRotationGesture();
    if (!this.active || !this.pieceControlsEnabled || this.getIsPaused() ||
        (pieceId !== null && this.activePieceGetter?.()?.pieceId !== pieceId)) return;
    this.onAction('rotate', axis);this.reanchorMouseDrag?.();
  }

  executeTouchTapRotation() {
    if (this.getIsPaused() || !this.pieceControlsEnabled) return;
    const axis = TOUCH_ROTATION_SEQUENCE[this.touchTapSequenceIndex];
    this.touchTapSequenceIndex = (this.touchTapSequenceIndex + 1) % TOUCH_ROTATION_SEQUENCE.length;
    this.onAction('rotate', axis);
  }

  cancelPieceDrag() {
    this.cancelMouseRotationGesture();this.mouseDrag=null;this.reanchorMouseDrag=null;
    if (this.isDraggingPiece) {
      if (this.canvasElement && this.dragPointerId !== null) {
        try {
          if (this.canvasElement.hasPointerCapture && this.canvasElement.hasPointerCapture(this.dragPointerId)) {
            this.canvasElement.releasePointerCapture(this.dragPointerId);
          }
        } catch (err) {}
      }
      if (this.canvasElement) {
        this.canvasElement.style.cursor = 'default';
      }
    }
    this.isDraggingPiece = false;
    this.dragPointerId = null;
    this.dragPieceId = null;
    this.dragPointerType = null;
    this.hasMovedPiece = false;
    this.isDragThresholdMet = false;
    this.isRightButtonPressed = false;
    this.accumulatedX = 0;
    this.accumulatedY = 0;
  }

  cancelCameraOrbit() {
    if (this.isOrbitingCamera) {
      if (this.canvasElement && this.orbitPointerId !== null) {
        try {
          if (this.canvasElement.hasPointerCapture && this.canvasElement.hasPointerCapture(this.orbitPointerId)) {
            this.canvasElement.releasePointerCapture(this.orbitPointerId);
          }
        } catch (err) {}
      }
    }
    this.isOrbitingCamera = false;
    this.orbitPointerId = null;
  }

  isTypingInInput(e) {
    return Boolean(e.target?.closest?.('input, textarea, select, button, [role="button"], [contenteditable="true"]'));
  }

  isActionHeld(action) {
    return tetraisKeyboard.codesForAction(action).some((code) => this.pressedKeys.has(code));
  }

  handleKeyDown(e) {
    if (!this.active || this.isTypingInInput(e) ||
        (typeof document !== 'undefined' && document.getElementById('apiSettingsDialog')?.open)) return;
    const action = tetraisKeyboard.actionForCode(e.code);
    if (!action) return;
    const arenaStage=typeof document!=='undefined' && document.getElementById('arenaStage');
    if(arenaStage && !arenaStage.hidden && !['toggleSettings','toggleMusic'].includes(action))return;
    const settingsOpen = typeof document !== 'undefined' &&
      document.getElementById('tutorial-screen')?.style.display === 'flex';
    if (settingsOpen && action !== 'toggleSettings') return;

    const isRotation = action === 'rotateX' || action === 'rotateY' || action === 'rotateZ';
    if (e.altKey || e.metaKey || (e.ctrlKey && !isRotation)) return;
    e.preventDefault();
    this.pressedKeys.add(e.code);

    if (e.repeat && ['hardDrop', 'togglePause', 'restart', 'toggleMusic', 'toggleSettings'].includes(action)) {
      return;
    }

    if (action === 'togglePause') {
      this.onAction('togglePause');
      return;
    }
    if (action === 'toggleSettings') {
      this.onAction('toggleSettings');
      return;
    }
    if (action === 'toggleMusic') {
      this.onAction('toggleMusic');
      return;
    }
    if (action === 'restart') {
      this.onAction('restart');
      return;
    }
    if (this.getIsPaused()) return;

    if (action === 'hardDrop') {
      this.onAction('hardDrop');
      return;
    }
    if (action === 'softDrop') {
      this.onAction('move', { dx: 0, dy: -1, dz: 0 });
      return;
    }
    if (isRotation) {
      const axis = action.slice(-1).toLowerCase();
      this.onAction('rotate', e.ctrlKey ? '-' + axis : axis);
      return;
    }

    const up = this.isActionHeld('moveUp');
    const down = this.isActionHeld('moveDown');
    const left = this.isActionHeld('moveLeft');
    const right = this.isActionHeld('moveRight');
    if (up && left) {
      this.onAction('moveDiagonal', { dx: -1, dz: -1 });
    } else if (up && right) {
      this.onAction('moveDiagonal', { dx: 1, dz: -1 });
    } else if (down && left) {
      this.onAction('moveDiagonal', { dx: -1, dz: 1 });
    } else if (down && right) {
      this.onAction('moveDiagonal', { dx: 1, dz: 1 });
    } else {
      const moves = {
        moveUp: { dx: 0, dy: 0, dz: -1 },
        moveDown: { dx: 0, dy: 0, dz: 1 },
        moveLeft: { dx: -1, dy: 0, dz: 0 },
        moveRight: { dx: 1, dy: 0, dz: 0 },
      };
      if (moves[action]) this.onAction('move', moves[action]);
    }
  }

  handleKeyUp(e) {
    this.pressedKeys.delete(e.code);
  }

  bindRepeatButton(buttonElement, actionName, actionData = null, options = {}) {
    if (!buttonElement) return;

    let timeoutId = null;
    let currentDelay = options.getDelay ? options.getDelay() : (options.initialDelay || 150);
    const minDelay = options.minDelay || 25;
    const accel = options.accel || 0.9;

    const step = () => {
      if (this.getIsPaused()) return;
      this.onAction(actionName, actionData);
      const useAccel = typeof options.useAcceleration === 'function'
        ? options.useAcceleration()
        : Boolean(options.useAcceleration);

      if (useAccel) {
        currentDelay = Math.max(minDelay, currentDelay * accel);
      }
      timeoutId = setTimeout(step, currentDelay);
      this.activeRepeatTimers.add(timeoutId);
    };

    const start = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      if (this.getIsPaused()) return;
      this.onAction(actionName, actionData);
      currentDelay = options.getDelay ? options.getDelay() : (options.initialDelay || 150);
      timeoutId = setTimeout(step, currentDelay);
      this.activeRepeatTimers.add(timeoutId);
    };

    const stop = () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
        this.activeRepeatTimers.delete(timeoutId);
        timeoutId = null;
      }
    };

    buttonElement.addEventListener('pointerdown', start);
    buttonElement.addEventListener('pointerup', stop);
    buttonElement.addEventListener('pointerleave', stop);
    buttonElement.addEventListener('pointercancel', stop);

    this.disposables.push(() => {
      stop();
      buttonElement.removeEventListener('pointerdown', start);
      buttonElement.removeEventListener('pointerup', stop);
      buttonElement.removeEventListener('pointerleave', stop);
      buttonElement.removeEventListener('pointercancel', stop);
    });
  }

  setupCanvasPointerControls(canvas, cameraGetter, activePieceGroupGetter, activePieceGetter, projectedPieceGroupGetter, {blockSize=1}={}) {
    if (!canvas || !window.THREE) return;
    this.canvasElement = canvas;
    this.cameraGetter = typeof cameraGetter === 'function' ? cameraGetter : () => cameraGetter;
    this.activePieceGroupGetter = activePieceGroupGetter;
    this.activePieceGetter = activePieceGetter;
    this.projectedPieceGroupGetter = projectedPieceGroupGetter;

    const THREE = window.THREE;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const raycastPiece = (clientX, clientY, padding = 0) => {
      const camera = this.cameraGetter();
      const activeGroup = this.activePieceGroupGetter();
      if (!camera || !activeGroup || activeGroup.children.length === 0) return null;

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const projectedGroup = this.projectedPieceGroupGetter?.();
      const selectableBlocks = [
        ...activeGroup.children,
        ...(projectedGroup?.children || []),
      ];
      // Forgiving CSS-pixel grab target, for the active piece and landing ghost only.
      // Hover keeps a single ray; extra samples run only on an explicit grab.
      const offsets=padding?[[0,0],[-padding,0],[padding,0],[0,-padding],[0,padding],[-padding,-padding],[padding,-padding],[-padding,padding],[padding,padding]]:[[0,0]];
      for(const [dx,dy]of offsets){
        pointer.x=((clientX+dx-rect.left)/rect.width)*2-1;
        pointer.y=-((clientY+dy-rect.top)/rect.height)*2+1;
        raycaster.setFromCamera(pointer,camera);
        const hit=raycaster.intersectObjects(selectableBlocks,true)[0];if(hit)return hit;
      }
      return null;
    };

    const cursorAtPlane=(x,y,height)=>{
      const rect=canvas.getBoundingClientRect(),camera=this.cameraGetter();
      if(!camera||rect.width<=0||rect.height<=0)return null;
      camera.updateMatrixWorld?.();
      pointer.x=((x-rect.left)/rect.width)*2-1;pointer.y=-((y-rect.top)/rect.height)*2+1;
      raycaster.setFromCamera(pointer,camera);return pointOnDragPlane(raycaster.ray,height);
    };
    const planeHeight=(state,piece)=>(piece.blocks[state.blockIndex]||piece.blocks[0]).y*state.blockSize+state.surfaceOffset;
    const reanchor=()=>{
      const state=this.mouseDrag,piece=this.activePieceGetter?.();if(!state||!piece?.blocks?.length)return;
      const point=cursorAtPlane(this.dragLastPointerX,this.dragLastPointerY,state.ghostHeight??planeHeight(state,piece));
      state.anchor=point;state.pivot={x:piece.blocks[0].x,z:piece.blocks[0].z};
    };
    const beginMouseDrag=(hit,piece)=>{
      if(!piece?.blocks?.length||!hit.point)return null;
      const active=this.activePieceGroupGetter(),ghost=this.projectedPieceGroupGetter?.();
      let block=hit.object;while(block?.parent&&block.parent!==active&&block.parent!==ghost)block=block.parent;
      const group=block?.parent,index=Math.max(0,group?.children?.indexOf(block)??0),isGhost=group===ghost&&!!ghost;
      // Ghost grabbing retains its landing-height plane. Active grabbing follows gravity.
      const state={blockIndex:index,blockSize,surfaceOffset:hit.point.y-piece.blocks[index]?.y*blockSize,ghostHeight:isGhost?hit.point.y:null,anchor:null,pivot:null};
      if(!Number.isFinite(state.surfaceOffset))state.surfaceOffset=hit.point.y-piece.blocks[0].y*blockSize;
      this.mouseDrag=state;this.reanchorMouseDrag=reanchor;reanchor();return state;
    };
    const followMouse=(x,y,piece)=>{
      const state=this.mouseDrag;if(!state)return;
      const point=cursorAtPlane(x,y,state.ghostHeight??planeHeight(state,piece));if(!point)return;
      if(!state.anchor){state.anchor=point;state.pivot={x:piece.blocks[0].x,z:piece.blocks[0].z};return;}
      const target={x:state.pivot.x+Math.round((point.x-state.anchor.x)/state.blockSize),z:state.pivot.z+Math.round((point.z-state.anchor.z)/state.blockSize)};
      const move=(dx,dz,diagonal=false)=>{
        const data=cameraMoveForWorld(dx,dz,this.getCameraTheta());
        const before={x:piece.blocks[0].x,z:piece.blocks[0].z};
        this.onAction(diagonal?'moveDiagonal':'move',diagonal?data:{...data,dy:0});
        const current=this.activePieceGetter?.();if(current?.pieceId!==piece.pieceId)return false;
        const changed=current.blocks[0].x!==before.x||current.blocks[0].z!==before.z;
        if(changed)this.hasMovedPiece=true;return changed;
      };
      // Bound work and never teleport through occupied cells or a wall.
      for(let step=0;step<20;step++){
        const current=this.activePieceGetter?.();if(!current||current.pieceId!==this.dragPieceId)break;
        piece=current;const dx=Math.sign(target.x-piece.blocks[0].x),dz=Math.sign(target.z-piece.blocks[0].z);
        if(!dx&&!dz)break;
        if(dx&&dz){if(move(dx,dz,true))continue;const a=move(dx,0),b=move(0,dz);if(!a&&!b)break;}
        else if(!move(dx,dz))break;
      }
    };

    // A chorded mouse button emits pointermove, not another pointerdown.
    // Both feed this one edge detector; contextmenu never rotates.
    const recognizeMouseButtons = (e) => {
      if (e.pointerType !== 'mouse') return;
      const rightDown = (e.buttons & 2) !== 0;
      const pressed = rightDown && !this.isRightButtonPressed;
      this.isRightButtonPressed = rightDown;
      if (pressed) this.executeRightClickRotation();
    };

    const onPointerDown = (e) => {
      if (e.target !== canvas || !this.active) return;
      recognizeMouseButtons(e);

      // Only the primary pointer may grab a piece; touch-action is disabled on the canvas.
      if (e.button === 0 && e.isPrimary !== false) {
        if (this.getIsPaused() || !this.pieceControlsEnabled) return;
        const hit = raycastPiece(e.clientX, e.clientY, e.pointerType==='touch'?14:8);
        if (hit) {
          e.preventDefault();
          const currentPiece = this.activePieceGetter ? this.activePieceGetter() : null;
          this.isDraggingPiece = true;
          this.dragPointerId = e.pointerId;
          this.dragPieceId = currentPiece ? currentPiece.pieceId : null;
          this.dragPointerType = e.pointerType;
          this.dragStartPointerX = e.clientX;
          this.dragStartPointerY = e.clientY;
          this.dragLastPointerX = e.clientX;
          this.dragLastPointerY = e.clientY;
          this.accumulatedX = 0;
          this.accumulatedY = 0;
          this.hasMovedPiece = false;
          this.isDragThresholdMet = false;
          this.mouseDrag=null;this.reanchorMouseDrag=null;
          if(e.pointerType==='mouse')beginMouseDrag(hit,currentPiece);
          this.rightClickSequenceIndex = 0; // Reset sequence on new grab

          canvas.style.cursor = 'grabbing';

          if (canvas.setPointerCapture) {
            try {
              canvas.setPointerCapture(e.pointerId);
            } catch (err) {}
          }
        }
      } else if (e.button === 1) {
        // Middle button: Orbit camera (only if not currently dragging a piece)
        if (this.isDraggingPiece) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        this.isOrbitingCamera = true;
        this.orbitPointerId = e.pointerId;
        this.orbitStartX = e.clientX;
        this.orbitStartY = e.clientY;
        if (canvas.setPointerCapture) {
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (err) {}
        }
      } else if (e.button === 2) {
        e.preventDefault();
      }
    };

    const onPointerMove = (e) => {
      if (!this.active) return;
      recognizeMouseButtons(e);
      if (this.isDraggingPiece && e.pointerType === 'mouse' && !(e.buttons & 1) && e.pointerId === this.dragPointerId) {
        onPointerUp({ button: 0, pointerId: e.pointerId });
        return;
      }
      if (this.isDraggingPiece) {
        if (e.pointerId !== this.dragPointerId || this.getIsPaused()) return;

        const currentPiece = this.activePieceGetter ? this.activePieceGetter() : null;
        if (!currentPiece || (this.dragPieceId !== null && currentPiece.pieceId !== this.dragPieceId)) {
          this.cancelPieceDrag();
          return;
        }

        const deltaX = e.clientX - this.dragLastPointerX;
        const deltaY = e.clientY - this.dragLastPointerY;
        this.dragLastPointerX = e.clientX;
        this.dragLastPointerY = e.clientY;

        let justActivated=false;
        if (!this.isDragThresholdMet) {
          const dist = Math.hypot(
            e.clientX - this.dragStartPointerX,
            e.clientY - this.dragStartPointerY
          );
          if (dist >= (e.pointerType==='mouse'?2:this.touchThreshold)) {
            this.isDragThresholdMet = true;justActivated=true;
          }
        }

        if(this.isDragThresholdMet&&e.pointerType==='mouse'){followMouse(e.clientX,e.clientY,currentPiece);return;}
        if (this.isDragThresholdMet) {
          // Include the activation distance even when it arrived in many small events.
          this.accumulatedX += justActivated ? e.clientX-this.dragStartPointerX : deltaX;
          this.accumulatedY += justActivated ? e.clientY-this.dragStartPointerY : deltaY;

          // Step size in pixels inversely proportional to sensitivity
          const stepSizePx = Math.max(8, Math.round(3 / this.pieceMoveSensitivity));

          while (
            Math.abs(this.accumulatedX) >= stepSizePx ||
            Math.abs(this.accumulatedY) >= stepSizePx
          ) {
            const canX = Math.abs(this.accumulatedX) >= stepSizePx;
            const canZ = Math.abs(this.accumulatedY) >= stepSizePx;

            if (canX && canZ) {
              const stepX = this.accumulatedX > 0 ? 1 : -1;
              const stepZ = this.accumulatedY > 0 ? 1 : -1;
              const moved = this.onAction('moveDiagonal', { dx: stepX, dz: stepZ });
              this.accumulatedX -= stepX * stepSizePx;
              this.accumulatedY -= stepZ * stepSizePx;
              if (moved !== false) {
                this.hasMovedPiece = true;
              } else {
                // A blocked diagonal must not strand the open axis at the grid edge.
                const movedX=this.onAction('move',{dx:stepX,dy:0,dz:0});
                const movedZ=this.onAction('move',{dx:0,dy:0,dz:stepZ});
                if(movedX!==false||movedZ!==false)this.hasMovedPiece=true;
                if(movedX===false)this.accumulatedX=0;
                if(movedZ===false)this.accumulatedY=0;
                if(movedX===false&&movedZ===false)break;
              }
            } else if (canX) {
              const stepX = this.accumulatedX > 0 ? 1 : -1;
              const moved = this.onAction('move', { dx: stepX, dy: 0, dz: 0 });
              this.accumulatedX -= stepX * stepSizePx;
              if (moved !== false) {
                this.hasMovedPiece = true;
              } else {
                this.accumulatedX = 0;
                break;
              }
            } else if (canZ) {
              const stepZ = this.accumulatedY > 0 ? 1 : -1;
              const moved = this.onAction('move', { dx: 0, dy: 0, dz: stepZ });
              this.accumulatedY -= stepZ * stepSizePx;
              if (moved !== false) {
                this.hasMovedPiece = true;
              } else {
                this.accumulatedY = 0;
                break;
              }
            }
          }
        }
      } else if (this.isOrbitingCamera) {
        if (e.pointerId !== this.orbitPointerId) return;
        const dx = e.clientX - this.orbitStartX;
        const dy = e.clientY - this.orbitStartY;
        this.orbitStartX = e.clientX;
        this.orbitStartY = e.clientY;
        this.onAction('cameraOrbit', { dx, dy });
      } else if (e.pointerType === 'mouse') {
        // Hover visual feedback
        const hit = this.pieceControlsEnabled && raycastPiece(e.clientX, e.clientY);
        canvas.style.cursor = hit ? 'grab' : 'default';
      }
    };

    const onPointerUp = (e) => {
      recognizeMouseButtons(e);
      // Releasing right mouse button must NOT end the left-button drag gesture
      if (e.button === 2) {
        e.preventDefault();
        this.isRightButtonPressed = false;
        return;
      }

      if (this.isDraggingPiece && e.pointerId === this.dragPointerId) {
        const pointerId = this.dragPointerId;
        const wasTouchTap = this.dragPointerType === 'touch' && !this.isDragThresholdMet && !this.hasMovedPiece;
        const wasValidDrag = this.hasMovedPiece && this.isDragThresholdMet;
        const currentPiece = this.activePieceGetter ? this.activePieceGetter() : null;
        const pieceMatches = currentPiece && (this.dragPieceId === null || currentPiece.pieceId === this.dragPieceId);

        this.isDraggingPiece = false;this.mouseDrag=null;this.reanchorMouseDrag=null;
        this.dragPointerId = null;
        this.dragPieceId = null;
        this.dragPointerType = null;
        this.hasMovedPiece = false;
        this.isDragThresholdMet = false;
        this.isRightButtonPressed = false;
        this.accumulatedX = 0;
        this.accumulatedY = 0;
        canvas.style.cursor = 'default';

        if (canvas.releasePointerCapture) {
          try {
            if (canvas.hasPointerCapture && canvas.hasPointerCapture(pointerId)) {
              canvas.releasePointerCapture(pointerId);
            }
          } catch (err) {}
        }

        if (wasTouchTap && pieceMatches && !this.getIsPaused()) {
          this.executeTouchTapRotation();
        }
        if (this.autoDropOnRelease && wasValidDrag && pieceMatches && !this.getIsPaused()) {
          this.onAction('hardDrop');
        }
      }

      if (this.isOrbitingCamera && e.pointerId === this.orbitPointerId) {
        if (canvas.releasePointerCapture) {
          try {
            if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
              canvas.releasePointerCapture(e.pointerId);
            }
          } catch (err) {}
        }
        this.isOrbitingCamera = false;
        this.orbitPointerId = null;
      }
    };

    const onPointerCancel = (e) => {
      if (e.pointerId === this.dragPointerId) {
        this.cancelPieceDrag();
      }
      if (e.pointerId === this.orbitPointerId) {
        this.cancelCameraOrbit();
      }
    };

    const onLostPointerCapture = (e) => {
      if (e.pointerId === this.dragPointerId) {
        // Some browsers drop capture after a chorded contextmenu even when canceled.
        if (e.pointerType === 'mouse' && (e.buttons & 1) && this.active && this.pieceControlsEnabled && !this.getIsPaused()) {
          try { canvas.setPointerCapture(e.pointerId); return; } catch {}
        }
        this.cancelPieceDrag();
      }
      if (e.pointerId === this.orbitPointerId) {
        this.cancelCameraOrbit();
      }
    };

    const onContextMenu = (e) => {
      e.preventDefault();
    };

    const onWheel = (e) => {
      if (this.isDraggingPiece) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      this.onAction('cameraZoom', { deltaY: e.deltaY });
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('lostpointercapture', onLostPointerCapture);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    this.disposables.push(() => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('lostpointercapture', onLostPointerCapture);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('wheel', onWheel);
    });
  }

  destroy() {
    this.cancelAllGestures();
    for (const dispose of this.disposables) {
      try {
        dispose();
      } catch (err) {}
    }
    this.disposables = [];
    this.canvasElement = null;
    this.cameraGetter = null;
    this.activePieceGroupGetter = null;
    this.activePieceGetter = null;
    this.projectedPieceGroupGetter = null;
  }
}
