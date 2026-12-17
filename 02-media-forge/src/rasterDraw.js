// Raster Draw Tool - MS Paint-like functionality for images

const rasterDrawState = {
  isActive: false,
  currentTool: 'select-rect',
  color: '#000000',
  strokeColor: '#000000',
  size: 5,
  canvas: null,
  ctx: null,
  overlayCanvas: null, // Separate canvas for selection marquee
  overlayCtx: null,
  isDrawing: false,
  startX: 0,
  startY: 0,
  imageData: null,
  shapeFilled: true,
  shapeStroked: true,
  historyStack: [], // Internal undo stack for drawing actions
  historyIndex: -1, // Current position in history
  // Selection state
  selection: null, // { x, y, width, height, path: [...points], imageData }
  selectionCanvas: null,
  tolerance: 32, // Color tolerance for fill tool (0-100)
  magicWandSensitivity: 30, // Detection sensitivity for magic wand (1-100)
  isInvertedSelection: false,
  selectionMode: null, // 'add' or 'subtract' mode for next selection
  clipboard: null, // Copied selection data
  isDraggingSelection: false,
  dragOffsetX: 0,
  dragOffsetY: 0,
  animationFrameId: null, // For rendering selection marquee
  marchingAntsOffset: 0, // For animated selection border
  // Resize state
  isResizingSelection: false,
  resizeHandle: null, // 'nw', 'ne', 'sw', 'se', 'n', 's', 'e', 'w'
  resizeStartX: 0,
  resizeStartY: 0,
  resizeOriginalSelection: null,
  contextMenuInputs: null, // Reference to context menu input elements
  aspectRatioLocked: false, // Lock aspect ratio when resizing
  originalAspectRatio: 1, // Original width/height ratio
  selectionCommitted: false, // Track if selection has been committed
  // Shape editing state
  editingShape: null, // Current shape being edited: { type, x1, y1, x2, y2, color, size, filled, stroked, text, font, fontSize }
  isDraggingShape: false, // Moving entire shape
  isResizingShape: false, // Resizing shape via corner/edge handles
  shapeResizeHandle: null, // Which handle is being dragged
  shapeResizeStartX: 0,
  shapeResizeStartY: 0,
  shapeOriginalBounds: null, // Original bounds before resize
  // Badge and comment tool state
  badgeStyle: 'military', // 'military', 'shield', 'ribbon'
  arrowDirection: 'right', // 'left', 'right' - for line/comment tools
  commentFrameStyle: 'rectangle', // 'rectangle', 'line'
  commentStep: 0, // 0=start point, 1=end point, 2=frame position
  commentStartX: 0,
  commentStartY: 0,
  commentEndX: 0,
  commentEndY: 0
};

/**
 * Setup raster draw tool
 */
function setupRasterDrawTool() {
  const drawSection = document.querySelector('.raster-draw-section');
  if (!drawSection) {
    console.error('Raster draw section not found!');
    return;
  }

  // Show the draw panel
  drawSection.classList.remove('hidden');

  // Enable drawing mode to block pan/zoom
  if (window.imageViewer && window.imageViewer.getViewerState) {
    const viewerState = window.imageViewer.getViewerState();
    viewerState.isDrawingMode = true;
  }

  // Get references to DOM elements
  const imageDisplayArea = document.querySelector('.image-display-area');
  const imageContentWrapper = document.getElementById('image-content-wrapper');
  const viewerImage = document.getElementById('viewerImage');

  if (!viewerImage || !imageDisplayArea || !imageContentWrapper) return;

  // Disable image dragging while drawing
  viewerImage.style.pointerEvents = 'none';
  viewerImage.setAttribute('data-drawing-active', 'true');

  // Disable text selection on image display area
  imageDisplayArea.style.userSelect = 'none';
  imageDisplayArea.style.webkitUserSelect = 'none';

  // Create canvas if it doesn't exist, or reactivate existing one
  let canvas = document.getElementById('rasterDrawCanvas');
  const isReactivating = !!canvas;

  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'rasterDrawCanvas';
    canvas.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      pointer-events: auto;
      z-index: 15;
      cursor: crosshair;
      user-select: none;
      -webkit-user-select: none;
      -moz-user-select: none;
      -ms-user-select: none;
    `;
    imageContentWrapper.appendChild(canvas);
  } else {
    // Show existing canvas
    canvas.style.display = 'block';
  }

  // Match canvas size and position to image exactly
  const imgRect = viewerImage.getBoundingClientRect();
  const areaRect = imageDisplayArea.getBoundingClientRect();

  // Save canvas content before resizing (setting width/height clears canvas!)
  let savedImageData = null;
  if (isReactivating && canvas.width > 0 && canvas.height > 0) {
    const tempCtx = canvas.getContext('2d');
    savedImageData = tempCtx.getImageData(0, 0, canvas.width, canvas.height);
  }

  canvas.width = viewerImage.naturalWidth;
  canvas.height = viewerImage.naturalHeight;
  canvas.style.width = viewerImage.offsetWidth + 'px';
  canvas.style.height = viewerImage.offsetHeight + 'px';

  // Position canvas to exactly overlay the image
  const imgOffsetLeft = viewerImage.offsetLeft;
  const imgOffsetTop = viewerImage.offsetTop;

  canvas.style.left = imgOffsetLeft + 'px';
  canvas.style.top = imgOffsetTop + 'px';

  rasterDrawState.canvas = canvas;
  rasterDrawState.ctx = canvas.getContext('2d', { willReadFrequently: true });
  rasterDrawState.isActive = true;

  // Restore saved content after resize
  if (savedImageData) {
    rasterDrawState.ctx.putImageData(savedImageData, 0, 0);
  }

  // Create separate overlay canvas for selection marquee
  let overlayCanvas = document.getElementById('rasterDrawOverlay');
  if (!overlayCanvas) {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.id = 'rasterDrawOverlay';
    overlayCanvas.style.cssText = `
      position: absolute;
      pointer-events: none;
      z-index: 16;
      user-select: none;
      -webkit-user-select: none;
      -moz-user-select: none;
      -ms-user-select: none;
    `;
    imageContentWrapper.appendChild(overlayCanvas);
  } else {
    // Show existing overlay
    overlayCanvas.style.display = 'block';
  }

  // Match overlay to main canvas
  overlayCanvas.width = canvas.width;
  overlayCanvas.height = canvas.height;
  overlayCanvas.style.width = canvas.style.width;
  overlayCanvas.style.height = canvas.style.height;
  overlayCanvas.style.left = canvas.style.left;
  overlayCanvas.style.top = canvas.style.top;

  rasterDrawState.overlayCanvas = overlayCanvas;
  rasterDrawState.overlayCtx = overlayCanvas.getContext('2d');

  // Only initialize canvas with image if this is first activation
  if (!isReactivating) {
    // Draw the current image onto the canvas
    const ctx = rasterDrawState.ctx;
    ctx.drawImage(viewerImage, 0, 0, canvas.width, canvas.height);

    // Initialize history with empty canvas
    rasterDrawState.historyStack = [];
    rasterDrawState.historyIndex = -1;
    saveToHistoryStack(); // Save initial state with image

    // Save initial state for shape preview
    saveRasterDrawState();
  }

  // Setup event listeners
  setupRasterDrawEvents();

  // Override viewer undo/redo to work with drawing canvas
  overrideUndoRedo();

  if (window.showFeedback) {
    window.showFeedback('Draw tool activated. Select a tool and start drawing! Use Ctrl+Z/Ctrl+Y for undo/redo.', 'info');
  }
}

/**
 * Setup event listeners for drawing
 */
function setupRasterDrawEvents() {
  const canvas = rasterDrawState.canvas;
  if (!canvas) return;

  // Tool selection
  const toolButtons = document.querySelectorAll('.draw-tool-btn');
  toolButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      toolButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      rasterDrawState.currentTool = btn.dataset.tool;
      updateToolOptions();
    });
  });

  // Tolerance control for Fill
  const toleranceInput = document.getElementById('rasterDrawTolerance');
  const toleranceValue = document.getElementById('rasterDrawToleranceValue');
  if (toleranceInput) {
    toleranceInput.addEventListener('input', (e) => {
      rasterDrawState.tolerance = parseInt(e.target.value);
      toleranceValue.textContent = rasterDrawState.tolerance;
    });
  }

  // Sensitivity control for Magic Wand
  const sensitivityInput = document.getElementById('magicWandSensitivity');
  const sensitivityValue = document.getElementById('magicWandSensitivityValue');
  if (sensitivityInput) {
    sensitivityInput.addEventListener('input', (e) => {
      rasterDrawState.magicWandSensitivity = parseInt(e.target.value);
      sensitivityValue.textContent = rasterDrawState.magicWandSensitivity;
    });
  }

  // Size control
  const sizeInput = document.getElementById('rasterDrawSize');
  const sizeValue = document.getElementById('rasterDrawSizeValue');
  if (sizeInput) {
    sizeInput.addEventListener('input', (e) => {
      rasterDrawState.size = parseInt(e.target.value);
      sizeValue.textContent = rasterDrawState.size;
    });
  }

  // Color picker
  const colorInput = document.getElementById('rasterDrawColor');
  const colorHex = document.getElementById('rasterDrawColorHex');
  if (colorInput) {
    colorInput.addEventListener('input', (e) => {
      rasterDrawState.color = e.target.value;
      colorHex.textContent = e.target.value.toUpperCase();
    });
  }

  // Quick colors
  const quickColorButtons = document.querySelectorAll('.quick-color-btn');
  quickColorButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const color = btn.dataset.color;
      rasterDrawState.color = color;
      colorInput.value = color;
      colorHex.textContent = color.toUpperCase();
    });
  });

  // Shape options
  const shapeFilled = document.getElementById('shapeFilled');
  const shapeStroked = document.getElementById('shapeStroked');
  if (shapeFilled) {
    shapeFilled.addEventListener('change', (e) => {
      rasterDrawState.shapeFilled = e.target.checked;
      // Update editing shape if active
      if (rasterDrawState.editingShape) {
        rasterDrawState.editingShape.filled = e.target.checked;
        restoreRasterDrawState();
        renderShape(rasterDrawState.editingShape);
        drawShapeHandles(rasterDrawState.editingShape);
      }
    });
  }
  if (shapeStroked) {
    shapeStroked.addEventListener('change', (e) => {
      rasterDrawState.shapeStroked = e.target.checked;
      // Update editing shape if active
      if (rasterDrawState.editingShape) {
        rasterDrawState.editingShape.stroked = e.target.checked;
        restoreRasterDrawState();
        renderShape(rasterDrawState.editingShape);
        drawShapeHandles(rasterDrawState.editingShape);
      }
    });
  }

  // Update editing shape when color changes
  if (colorInput) {
    colorInput.addEventListener('input', (e) => {
      rasterDrawState.color = e.target.value;
      if (rasterDrawState.editingShape) {
        rasterDrawState.editingShape.color = e.target.value;
        restoreRasterDrawState();
        renderShape(rasterDrawState.editingShape);
        drawShapeHandles(rasterDrawState.editingShape);
      }
      if (colorHex) colorHex.textContent = e.target.value;
    });
  }

  // Stroke color picker
  const strokeColorInput = document.getElementById('rasterStrokeColor');
  const strokeColorHex = document.getElementById('rasterStrokeColorHex');
  if (strokeColorInput) {
    strokeColorInput.addEventListener('input', (e) => {
      rasterDrawState.strokeColor = e.target.value;
      if (rasterDrawState.editingShape) {
        rasterDrawState.editingShape.strokeColor = e.target.value;
        restoreRasterDrawState();
        renderShape(rasterDrawState.editingShape);
        drawShapeHandles(rasterDrawState.editingShape);
      }
      if (strokeColorHex) strokeColorHex.textContent = e.target.value;
    });
  }

  // Update editing shape when size changes
  if (sizeInput) {
    sizeInput.addEventListener('input', (e) => {
      rasterDrawState.size = parseInt(e.target.value);
      if (rasterDrawState.editingShape) {
        rasterDrawState.editingShape.size = parseInt(e.target.value);
        restoreRasterDrawState();
        renderShape(rasterDrawState.editingShape);
        drawShapeHandles(rasterDrawState.editingShape);
      }
      if (sizeValue) sizeValue.textContent = e.target.value;
    });
  }

  // Badge style buttons
  const badgeStyleButtons = document.querySelectorAll('.badge-style-btn');
  badgeStyleButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      badgeStyleButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      rasterDrawState.badgeStyle = btn.dataset.style;
      if (rasterDrawState.editingShape && rasterDrawState.editingShape.type === 'badge') {
        rasterDrawState.editingShape.badgeStyle = btn.dataset.style;
        restoreRasterDrawState();
        renderShape(rasterDrawState.editingShape);
        drawShapeHandles(rasterDrawState.editingShape);
      }
    });
  });

  // Arrow direction buttons
  const arrowDirectionButtons = document.querySelectorAll('.arrow-direction-btn');
  arrowDirectionButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      arrowDirectionButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      rasterDrawState.arrowDirection = btn.dataset.direction;
      if (rasterDrawState.editingShape && (rasterDrawState.editingShape.type === 'line' || rasterDrawState.editingShape.type === 'comment')) {
        rasterDrawState.editingShape.arrowDirection = btn.dataset.direction;
        restoreRasterDrawState();
        renderShape(rasterDrawState.editingShape);
        drawShapeHandles(rasterDrawState.editingShape);
      }
    });
  });

  // Comment text input
  const commentTextInput = document.getElementById('commentTextInput');
  if (commentTextInput) {
    commentTextInput.addEventListener('input', (e) => {
      if (rasterDrawState.editingShape && rasterDrawState.editingShape.type === 'comment') {
        rasterDrawState.editingShape.text = e.target.value;
        restoreRasterDrawState();
        renderShape(rasterDrawState.editingShape);
        drawShapeHandles(rasterDrawState.editingShape);
      }
    });
  }

  // Comment frame style buttons
  const commentFrameButtons = document.querySelectorAll('.comment-frame-btn');
  commentFrameButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      commentFrameButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      rasterDrawState.commentFrameStyle = btn.dataset.frame;
      if (rasterDrawState.editingShape && rasterDrawState.editingShape.type === 'comment') {
        rasterDrawState.editingShape.commentFrameStyle = btn.dataset.frame;
        restoreRasterDrawState();
        renderShape(rasterDrawState.editingShape);
        drawShapeHandles(rasterDrawState.editingShape);
      }
    });
  });

  // Drawing events
  canvas.addEventListener('mousedown', startRasterDraw);
  canvas.addEventListener('mousemove', continueRasterDraw);
  canvas.addEventListener('mouseup', endRasterDraw);
  canvas.addEventListener('mouseleave', endRasterDraw);

  // Update cursor on hover for resize handles
  canvas.addEventListener('mousemove', (e) => {
    if (rasterDrawState.isDrawing || rasterDrawState.isResizingSelection || rasterDrawState.isResizingShape) return;

    const coords = getCanvasCoordinates(e);

    // Check for shape editing handles first
    if (rasterDrawState.editingShape) {
      const shapeHandle = getShapeResizeHandle(coords.x, coords.y, rasterDrawState.editingShape);
      if (shapeHandle) {
        const cursorMap = {
          'nw': 'nw-resize',
          'ne': 'ne-resize',
          'sw': 'sw-resize',
          'se': 'se-resize',
          'n': 'n-resize',
          's': 's-resize',
          'e': 'e-resize',
          'w': 'w-resize'
        };
        canvas.style.cursor = cursorMap[shapeHandle] || 'crosshair';
        return;
      }

      // Check if hovering over shape center (move cursor)
      const bounds = getShapeBounds(rasterDrawState.editingShape);
      const centerX = bounds.x + bounds.width / 2;
      const centerY = bounds.y + bounds.height / 2;
      const distToCenter = Math.sqrt((coords.x - centerX) ** 2 + (coords.y - centerY) ** 2);

      if (distToCenter <= 6 || isPointInShapeBounds(coords.x, coords.y, rasterDrawState.editingShape)) {
        canvas.style.cursor = 'move';
        return;
      }
    }

    // Check for selection handles
    const handle = getResizeHandleAtPosition(coords.x, coords.y);

    if (handle) {
      const cursorMap = {
        'nw': 'nw-resize',
        'ne': 'ne-resize',
        'sw': 'sw-resize',
        'se': 'se-resize',
        'n': 'n-resize',
        's': 's-resize',
        'e': 'e-resize',
        'w': 'w-resize'
      };
      canvas.style.cursor = cursorMap[handle] || 'crosshair';
    } else {
      // Reset to default cursor based on tool
      const tool = rasterDrawState.currentTool;
      if (tool === 'fill') {
        canvas.style.cursor = 'pointer';
      } else if (tool === 'text') {
        canvas.style.cursor = 'text';
      } else {
        canvas.style.cursor = 'crosshair';
      }
    }
  });

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    // Show context menu only if there's a selection
    if (rasterDrawState.selection) {
      showSelectionContextMenu(e);
    }
  });

  // Touch events with passive: false to allow preventDefault
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousedown', {
      clientX: touch.clientX,
      clientY: touch.clientY
    });
    canvas.dispatchEvent(mouseEvent);
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousemove', {
      clientX: touch.clientX,
      clientY: touch.clientY
    });
    canvas.dispatchEvent(mouseEvent);
  }, { passive: false });

  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    const mouseEvent = new MouseEvent('mouseup', {});
    canvas.dispatchEvent(mouseEvent);
  }, { passive: false });

  // Action buttons
  const clearBtn = document.getElementById('clearRasterDrawBtn');
  const applyBtn = document.getElementById('applyRasterDrawBtn');
  const undoDrawBtn = document.getElementById('undoRasterDrawBtn');
  const redoDrawBtn = document.getElementById('redoRasterDrawBtn');
  const clearSelectionBtn = document.getElementById('clearSelectionBtn');
  const invertSelectionBtn = document.getElementById('invertSelectionBtn');

  if (clearBtn) {
    clearBtn.addEventListener('click', clearRasterDrawCanvas);
  }
  if (applyBtn) {
    applyBtn.addEventListener('click', applyRasterDraw);
  }
  if (undoDrawBtn) {
    undoDrawBtn.addEventListener('click', undoRasterDraw);
  }
  if (redoDrawBtn) {
    redoDrawBtn.addEventListener('click', redoRasterDraw);
  }
  if (clearSelectionBtn) {
    clearSelectionBtn.addEventListener('click', clearSelection);
  }
  if (invertSelectionBtn) {
    invertSelectionBtn.addEventListener('click', invertSelection);
  }

  // Update undo/redo button states initially
  updateDrawUndoRedoButtons();
}

/**
 * Override viewer undo/redo to work with drawing canvas
 */
function overrideUndoRedo() {
  // Store original handlers
  const undoBtn = document.getElementById('undoBtn');
  const redoBtn = document.getElementById('redoBtn');

  if (undoBtn) {
    // Remove existing listeners by cloning
    const newUndoBtn = undoBtn.cloneNode(true);
    undoBtn.parentNode.replaceChild(newUndoBtn, undoBtn);
    newUndoBtn.addEventListener('click', undoRasterDraw);
  }

  if (redoBtn) {
    const newRedoBtn = redoBtn.cloneNode(true);
    redoBtn.parentNode.replaceChild(newRedoBtn, redoBtn);
    newRedoBtn.addEventListener('click', redoRasterDraw);
  }

  // Add keyboard shortcuts
  document.addEventListener('keydown', handleRasterDrawKeyboard);
}

/**
 * Handle keyboard shortcuts for drawing
 */
function handleRasterDrawKeyboard(e) {
  if (!rasterDrawState.isActive) return;

  // Don't intercept keyboard shortcuts if user is typing in an input field
  const target = e.target;
  if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
    return;
  }

  // Escape to commit editing shape
  if (e.key === 'Escape' && rasterDrawState.editingShape) {
    e.preventDefault();
    commitShape();
    return;
  }

  // Ctrl+Z for undo
  if (e.ctrlKey && e.key === 'z' && !e.shiftKey) {
    e.preventDefault();
    undoRasterDraw();
  }

  // Ctrl+Y or Ctrl+Shift+Z for redo
  if ((e.ctrlKey && e.key === 'y') || (e.ctrlKey && e.shiftKey && e.key === 'z')) {
    e.preventDefault();
    redoRasterDraw();
  }

  // Ctrl+C to copy selection
  if (e.ctrlKey && e.key === 'c') {
    e.preventDefault();
    if (rasterDrawState.selection) {
      copySelection();
      if (window.showFeedback) {
        window.showFeedback('Selection copied', 'success');
      }
    }
  }

  // Ctrl+V to paste
  if (e.ctrlKey && e.key === 'v') {
    e.preventDefault();
    if (rasterDrawState.clipboard) {
      pasteSelection();
      if (window.showFeedback) {
        window.showFeedback('Pasted', 'success');
      }
    }
  }

  // Delete key to delete selection
  if (e.key === 'Delete' && rasterDrawState.selection) {
    e.preventDefault();
    deleteSelection();
  }

  // Ctrl+A to select entire image
  if (e.ctrlKey && e.key === 'a') {
    e.preventDefault();
    selectEntireImage();
  }
}

/**
 * Update tool-specific options visibility
 */
function updateToolOptions() {
  const tool = rasterDrawState.currentTool;
  const shapeOptions = document.querySelector('.shape-options');
  const textOptions = document.querySelector('.text-options');
  const badgeOptions = document.querySelector('.badge-options');
  const commentOptions = document.querySelector('.comment-options');
  const arrowOptions = document.querySelector('.arrow-options');

  if (shapeOptions) {
    shapeOptions.style.display = ['rectangle', 'circle', 'triangle', 'star', 'badge'].includes(tool) ? 'flex' : 'none';
  }
  if (textOptions) {
    textOptions.style.display = (tool === 'text' || tool === 'comment') ? 'flex' : 'none';
    // Auto-focus text input when text tool is selected
    if (tool === 'text') {
      const textInput = document.getElementById('rasterTextInput');
      if (textInput) {
        setTimeout(() => textInput.focus(), 100);
      }
    }
  }
  if (badgeOptions) {
    badgeOptions.style.display = tool === 'badge' ? 'flex' : 'none';
  }
  if (commentOptions) {
    commentOptions.style.display = tool === 'comment' ? 'flex' : 'none';
    // Auto-focus comment input when comment tool is selected
    if (tool === 'comment') {
      const commentInput = document.getElementById('commentTextInput');
      if (commentInput) {
        setTimeout(() => commentInput.focus(), 100);
      }
    }
  }
  if (arrowOptions) {
    arrowOptions.style.display = (tool === 'line' || tool === 'comment') ? 'flex' : 'none';
  }

  // Update cursor
  if (rasterDrawState.canvas) {
    if (tool === 'fill') {
      rasterDrawState.canvas.style.cursor = 'pointer';
    } else if (tool === 'text') {
      rasterDrawState.canvas.style.cursor = 'text';
    } else {
      rasterDrawState.canvas.style.cursor = 'crosshair';
    }
  }
}

/**
 * Get mouse position relative to canvas
 */
function getCanvasCoordinates(e) {
  const canvas = rasterDrawState.canvas;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY
  };
}

/**
 * Start drawing
 */
function startRasterDraw(e) {
  // Right click is for context menu, not drawing
  if (e.button === 2) return;

  // Prevent browser text selection
  e.preventDefault();

  const coords = getCanvasCoordinates(e);

  // Check if we have an editing shape - handle interaction with it
  if (rasterDrawState.editingShape) {
    const shape = rasterDrawState.editingShape;

    // Check if clicking on shape resize handle
    const shapeHandle = getShapeResizeHandle(coords.x, coords.y, shape);
    if (shapeHandle) {
      rasterDrawState.isResizingShape = true;
      rasterDrawState.shapeResizeHandle = shapeHandle;
      rasterDrawState.shapeResizeStartX = coords.x;
      rasterDrawState.shapeResizeStartY = coords.y;
      rasterDrawState.shapeOriginalBounds = getShapeBounds(shape);
      return;
    }

    // Check if clicking center (move handle) or inside shape
    const bounds = getShapeBounds(shape);
    const centerX = bounds.x + bounds.width / 2;
    const centerY = bounds.y + bounds.height / 2;
    const distToCenter = Math.sqrt((coords.x - centerX) ** 2 + (coords.y - centerY) ** 2);

    if (distToCenter <= 6 || isPointInShapeBounds(coords.x, coords.y, shape)) {
      rasterDrawState.isDraggingShape = true;
      rasterDrawState.dragOffsetX = coords.x - shape.x1;
      rasterDrawState.dragOffsetY = coords.y - shape.y1;
      rasterDrawState.isDrawing = true;
      return;
    }

    // Clicking outside shape - commit it
    commitShape();
    // Continue to potentially start new shape below
  }

  // Check if clicking on a resize handle
  const handle = getResizeHandleAtPosition(coords.x, coords.y);
  if (handle && rasterDrawState.selection) {
    rasterDrawState.isResizingSelection = true;
    rasterDrawState.resizeHandle = handle;
    rasterDrawState.resizeStartX = coords.x;
    rasterDrawState.resizeStartY = coords.y;
    rasterDrawState.resizeOriginalSelection = {
      x: rasterDrawState.selection.x,
      y: rasterDrawState.selection.y,
      width: rasterDrawState.selection.width,
      height: rasterDrawState.selection.height
    };
    // Store original aspect ratio
    rasterDrawState.originalAspectRatio = rasterDrawState.selection.width / rasterDrawState.selection.height;
    return;
  }

  // Check if clicking outside selection to commit/deselect
  // BUT: if Ctrl is held or in add/subtract mode, keep selection for combining
  const isAddMode = e.ctrlKey || rasterDrawState.selectionMode === 'add';
  const isSubtractMode = rasterDrawState.selectionMode === 'subtract';
  const useModifier = isAddMode || isSubtractMode;

  if (rasterDrawState.selection && !isPointInSelection(coords.x, coords.y) && !useModifier) {
    // Commit selection and clear it (only if NOT using modifier keys)
    commitSelection();
    // Continue to create new selection below
  } else if (rasterDrawState.selection && isPointInSelection(coords.x, coords.y)) {
    // Clicking inside selection - prepare for drag but don't start yet
    // This is handled in the dragging section below
  }

  rasterDrawState.isDrawing = true;
  rasterDrawState.startX = coords.x;
  rasterDrawState.startY = coords.y;

  const ctx = rasterDrawState.ctx;
  const tool = rasterDrawState.currentTool;

  // Check if clicking inside existing selection for dragging
  if (rasterDrawState.selection && isPointInSelection(coords.x, coords.y)) {
    rasterDrawState.isDraggingSelection = true;
    rasterDrawState.dragOffsetX = coords.x - rasterDrawState.selection.x;
    rasterDrawState.dragOffsetY = coords.y - rasterDrawState.selection.y;

    // Store the image data being dragged
    const sel = rasterDrawState.selection;
    if (!sel.imageData) {
      // Get the pixels we're about to move (ensure integer coords)
      const x = Math.floor(sel.x);
      const y = Math.floor(sel.y);
      const width = Math.floor(sel.width);
      const height = Math.floor(sel.height);

      // COPY pixels (don't clear original - like MS Paint)
      sel.imageData = ctx.getImageData(x, y, width, height);

      // For selections with exact pixels (magic wand), mask using pixel array
      if (sel.pixels && sel.pixels.length > 0) {
        const pixelSet = new Set(sel.pixels.map(([px, py]) => `${px},${py}`));
        const data = sel.imageData.data;
        for (let py = 0; py < height; py++) {
          for (let px = 0; px < width; px++) {
            const worldX = x + px;
            const worldY = y + py;

            // Check if this pixel is in the selected pixels
            if (!pixelSet.has(`${worldX},${worldY}`)) {
              // Make pixel transparent if not selected
              const idx = (py * width + px) * 4;
              data[idx + 3] = 0; // Set alpha to 0
            }
          }
        }
      }
      // For freehand selections, mask using polygon path
      else if (sel.path && sel.path.length > 2) {
        const data = sel.imageData.data;
        for (let py = 0; py < height; py++) {
          for (let px = 0; px < width; px++) {
            const worldX = x + px;
            const worldY = y + py;

            // Check if this pixel is inside the selection path
            if (!isPointInPolygon(worldX, worldY, sel.path)) {
              // Make pixel transparent if outside selection
              const idx = (py * width + px) * 4;
              data[idx + 3] = 0; // Set alpha to 0
            }
          }
        }
      }

      // Save current canvas as base (with original pixels still there)
      saveRasterDrawState();
    }
    return;
  }

  if (tool === 'select-rect' || tool === 'select-freehand') {
    // Check for Ctrl key or context menu mode
    const isAddMode = e.ctrlKey || rasterDrawState.selectionMode === 'add';
    const isSubtractMode = rasterDrawState.selectionMode === 'subtract';
    const useModifier = isAddMode || isSubtractMode;

    // Store modifier state for combining selections later
    rasterDrawState.pendingSelectionModifier = useModifier;
    rasterDrawState.pendingSelectionMode = isSubtractMode ? 'subtract' : 'add';

    // If NOT using modifier, clear existing selection
    if (!useModifier && rasterDrawState.selection) {
      commitSelection();
    }

    // Start new selection
    rasterDrawState.newSelection = {
      startX: coords.x,
      startY: coords.y,
      path: [[coords.x, coords.y]]
    };

    saveRasterDrawState();
  } else if (tool === 'pencil' || tool === 'eraser') {
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = rasterDrawState.color;
    }

    ctx.lineWidth = rasterDrawState.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(coords.x, coords.y);
  } else if (tool === 'magic-wand') {
    // Magic wand selection - start tracking for drag
    rasterDrawState.magicWandDragStart = { x: coords.x, y: coords.y };
    rasterDrawState.isMagicWandDragging = false;

    // Single click - check for Ctrl key or context menu mode
    const isAddMode = e.ctrlKey || rasterDrawState.selectionMode === 'add';
    const isSubtractMode = rasterDrawState.selectionMode === 'subtract';
    const useModifier = isAddMode || isSubtractMode;

    // Store modifier state for use during drag
    rasterDrawState.magicWandUseModifier = useModifier;

    console.log('Magic wand click:', {
      ctrlKey: e.ctrlKey,
      selectionMode: rasterDrawState.selectionMode,
      useModifier,
      hasSelection: !!rasterDrawState.selection
    });

    // If NOT using Ctrl or add/subtract mode, clear existing selection first
    if (!useModifier && rasterDrawState.selection) {
      commitSelection();
    }

    // For subtract mode, simulate Ctrl+click on selected area
    if (isSubtractMode) {
      magicWandSelect(coords.x, coords.y, true); // true = treat as Ctrl+click
    } else {
      magicWandSelect(coords.x, coords.y, useModifier);
    }

    // Clear selection mode after use
    rasterDrawState.selectionMode = null;
  } else if (tool === 'fill') {
    floodFill(coords.x, coords.y);
    saveToHistoryStack(); // Save after fill
  } else if (tool === 'text') {
    addText(coords.x, coords.y);
    saveToHistoryStack(); // Save after text
  } else {
    // Save state for shapes
    saveRasterDrawState();
  }
}

/**
 * Continue drawing
 */
function continueRasterDraw(e) {
  // Handle shape resizing
  if (rasterDrawState.isResizingShape && rasterDrawState.editingShape) {
    const coords = getCanvasCoordinates(e);
    const shape = rasterDrawState.editingShape;
    const handle = rasterDrawState.shapeResizeHandle;
    const orig = rasterDrawState.shapeOriginalBounds;

    const dx = coords.x - rasterDrawState.shapeResizeStartX;
    const dy = coords.y - rasterDrawState.shapeResizeStartY;

    // Update shape coordinates based on handle
    if (shape.type === 'line') {
      // For lines, adjust endpoints
      if (handle === 'nw' || handle === 'w' || handle === 'sw') {
        shape.x1 = orig.x + dx;
      }
      if (handle === 'nw' || handle === 'n' || handle === 'ne') {
        shape.y1 = orig.y + dy;
      }
      if (handle === 'ne' || handle === 'e' || handle === 'se') {
        shape.x2 = orig.x + orig.width + dx;
      }
      if (handle === 'sw' || handle === 's' || handle === 'se') {
        shape.y2 = orig.y + orig.height + dy;
      }
    } else if (shape.type === 'rectangle' || shape.type === 'triangle') {
      // Adjust corners
      if (handle.includes('w')) {
        shape.x1 = orig.x + dx;
      }
      if (handle.includes('n')) {
        shape.y1 = orig.y + dy;
      }
      if (handle.includes('e')) {
        shape.x2 = orig.x + orig.width + dx;
      }
      if (handle.includes('s')) {
        shape.y2 = orig.y + orig.height + dy;
      }
      // Edge handles
      if (handle === 'n') {
        shape.y1 = orig.y + dy;
      } else if (handle === 's') {
        shape.y2 = orig.y + orig.height + dy;
      } else if (handle === 'w') {
        shape.x1 = orig.x + dx;
      } else if (handle === 'e') {
        shape.x2 = orig.x + orig.width + dx;
      }
    } else if (shape.type === 'circle' || shape.type === 'star') {
      // For circular shapes, adjust radius
      const centerX = orig.x + orig.width / 2;
      const centerY = orig.y + orig.height / 2;
      shape.x1 = centerX;
      shape.y1 = centerY;

      // Calculate new radius from center to handle
      const newRadius = Math.sqrt((coords.x - centerX) ** 2 + (coords.y - centerY) ** 2);
      const angle = Math.atan2(coords.y - centerY, coords.x - centerX);
      shape.x2 = centerX + newRadius * Math.cos(angle);
      shape.y2 = centerY + newRadius * Math.sin(angle);
    } else if (shape.type === 'text') {
      // Text only moves, doesn't resize via handles (just repositions)
      if (handle.includes('w')) {
        shape.x1 = orig.x + dx;
      }
      if (handle.includes('n')) {
        shape.y1 = orig.y + dy;
      }
    }

    // Redraw with updated shape WITHOUT handles during resize for cleaner look
    restoreRasterDrawState();
    renderShape(shape);
    // Don't draw handles during active resizing
    return;
  }

  // Handle shape dragging (moving)
  if (rasterDrawState.isDraggingShape && rasterDrawState.editingShape) {
    const coords = getCanvasCoordinates(e);
    const shape = rasterDrawState.editingShape;

    const newX1 = coords.x - rasterDrawState.dragOffsetX;
    const newY1 = coords.y - rasterDrawState.dragOffsetY;

    // Calculate offset from original position
    const dx = newX1 - shape.x1;
    const dy = newY1 - shape.y1;

    // Move shape by updating all coordinates
    shape.x1 = newX1;
    shape.y1 = newY1;
    shape.x2 += dx;
    shape.y2 += dy;

    // Redraw: restore clean canvas, then draw moved shape WITHOUT handles during drag
    restoreRasterDrawState();
    renderShape(shape);
    // Don't draw handles during drag - cleaner visual feedback
    return;
  }  // Handle selection resizing
  if (rasterDrawState.isResizingSelection) {
    const coords = getCanvasCoordinates(e);
    const dx = coords.x - rasterDrawState.resizeStartX;
    const dy = coords.y - rasterDrawState.resizeStartY;
    const orig = rasterDrawState.resizeOriginalSelection;
    const handle = rasterDrawState.resizeHandle;

    let newX = orig.x;
    let newY = orig.y;
    let newWidth = orig.width;
    let newHeight = orig.height;

    // Calculate new bounds based on handle being dragged
    switch (handle) {
      case 'nw':
        newX = orig.x + dx;
        newY = orig.y + dy;
        newWidth = orig.width - dx;
        newHeight = orig.height - dy;
        break;
      case 'ne':
        newY = orig.y + dy;
        newWidth = orig.width + dx;
        newHeight = orig.height - dy;
        break;
      case 'sw':
        newX = orig.x + dx;
        newWidth = orig.width - dx;
        newHeight = orig.height + dy;
        break;
      case 'se':
        newWidth = orig.width + dx;
        newHeight = orig.height + dy;
        break;
      case 'n':
        newY = orig.y + dy;
        newHeight = orig.height - dy;
        break;
      case 's':
        newHeight = orig.height + dy;
        break;
      case 'w':
        newX = orig.x + dx;
        newWidth = orig.width - dx;
        break;
      case 'e':
        newWidth = orig.width + dx;
        break;
    }

    // Apply aspect ratio lock for corner handles
    if (rasterDrawState.aspectRatioLocked && ['nw', 'ne', 'sw', 'se'].includes(handle)) {
      const ratio = rasterDrawState.originalAspectRatio;
      // Use width as primary, adjust height
      newHeight = Math.round(newWidth / ratio);

      // Adjust position for top handles
      if (handle === 'nw' || handle === 'ne') {
        newY = orig.y + orig.height - newHeight;
      }
    }

    // Enforce minimum size
    if (newWidth < 10) {
      newWidth = 10;
      if (handle.includes('w')) newX = orig.x + orig.width - 10;
    }
    if (newHeight < 10) {
      newHeight = 10;
      if (handle.includes('n')) newY = orig.y + orig.height - 10;
    }

    // Capture original content on first resize
    const sel = rasterDrawState.selection;
    const ctx = rasterDrawState.ctx;

    if (!sel.originalImageData) {
      const x = Math.floor(orig.x);
      const y = Math.floor(orig.y);
      const w = Math.floor(orig.width);
      const h = Math.floor(orig.height);
      sel.originalImageData = ctx.getImageData(x, y, w, h);
      sel.originalWidth = orig.width;
      sel.originalHeight = orig.height;
      sel.originalX = orig.x;
      sel.originalY = orig.y;
      // Save background state (everything except the selection)
      const fullCanvas = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
      saveRasterDrawState();
      // Clear the original selection area
      ctx.clearRect(x, y, w, h);
      // Save this cleared state
      rasterDrawState.imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
    }

    // Restore canvas to remove previous preview (with selection area already cleared)
    if (rasterDrawState.imageData) {
      ctx.putImageData(rasterDrawState.imageData, 0, 0);
    }    // Create temp canvas for scaling
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = Math.floor(sel.originalWidth);
    tempCanvas.height = Math.floor(sel.originalHeight);
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.putImageData(sel.originalImageData, 0, 0);

    // Draw scaled content
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tempCanvas,
      0, 0, tempCanvas.width, tempCanvas.height,
      Math.floor(newX), Math.floor(newY), Math.floor(newWidth), Math.floor(newHeight)
    );

    // Update selection bounds
    rasterDrawState.selection.x = newX;
    rasterDrawState.selection.y = newY;
    rasterDrawState.selection.width = newWidth;
    rasterDrawState.selection.height = newHeight;

    // Update path for rectangular selections
    if (!rasterDrawState.selection.pixels) {
      rasterDrawState.selection.path = [
        [newX, newY],
        [newX + newWidth, newY],
        [newX + newWidth, newY + newHeight],
        [newX, newY + newHeight]
      ];
    }

    drawSelectionMarquee();
    updateContextMenuInputs();
    return;
  }

  if (!rasterDrawState.isDrawing) return;

  const coords = getCanvasCoordinates(e);
  const ctx = rasterDrawState.ctx;
  const tool = rasterDrawState.currentTool;

  // Handle dragging selection
  if (rasterDrawState.isDraggingSelection && rasterDrawState.selection) {
    const newX = coords.x - rasterDrawState.dragOffsetX;
    const newY = coords.y - rasterDrawState.dragOffsetY;

    // Clear entire canvas and restore base image (clears all marquees)
    if (rasterDrawState.imageData) {
      ctx.putImageData(rasterDrawState.imageData, 0, 0);
    }

    // Draw the selection image data at new position (ensure integer coords)
    if (rasterDrawState.selection.imageData) {
      const x = Math.floor(newX);
      const y = Math.floor(newY);
      ctx.putImageData(rasterDrawState.selection.imageData, x, y);

      // Update selection position for marquee
      rasterDrawState.selection.x = newX;
      rasterDrawState.selection.y = newY;

      // Clear overlay to remove any previous marquee, then draw fresh marquee
      if (rasterDrawState.overlayCtx) {
        rasterDrawState.overlayCtx.clearRect(0, 0, rasterDrawState.overlayCanvas.width, rasterDrawState.overlayCanvas.height);
      }

      // Draw marquee DURING drag so user can see what they're moving
      drawSelectionMarquee();
    }

    return;
  }

  // For magic wand - detect drag
  if (tool === 'magic-wand' && rasterDrawState.magicWandDragStart && !rasterDrawState.isMagicWandDragging) {
    const startX = rasterDrawState.magicWandDragStart.x;
    const startY = rasterDrawState.magicWandDragStart.y;
    const dist = Math.sqrt((coords.x - startX) ** 2 + (coords.y - startY) ** 2);

    if (dist > 5) {
      rasterDrawState.isMagicWandDragging = true;
      rasterDrawState.magicWandDragDirection = (coords.x > startX) ? 'right' : 'left';
      // Only clear if NOT using Ctrl/modifier mode
      if (!rasterDrawState.magicWandUseModifier) {
        clearSelection();
      }
    }
  }

  if (tool === 'select-rect') {
    // Update selection bounds for preview
    const sel = rasterDrawState.newSelection;
    if (sel) {
      sel.x = Math.min(sel.startX, coords.x);
      sel.y = Math.min(sel.startY, coords.y);
      sel.width = Math.abs(coords.x - sel.startX);
      sel.height = Math.abs(coords.y - sel.startY);

      // Show live preview marquee while selecting
      restoreRasterDrawState();
      drawNewSelectionPreview(sel);
    }
  } else if (tool === 'select-freehand' && rasterDrawState.newSelection) {
    // Add point to freehand path
    rasterDrawState.newSelection.path.push([coords.x, coords.y]);

    // Show live preview of freehand path
    restoreRasterDrawState();
    drawNewSelectionPreview(rasterDrawState.newSelection);
  } else if (tool === 'pencil' || tool === 'eraser') {
    // Draw continuous line
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
  } else if (tool === 'line' || tool === 'rectangle' || tool === 'circle' || tool === 'triangle' || tool === 'star' || tool === 'badge') {
    // Restore saved state and draw preview
    restoreRasterDrawState();
    drawShape(tool, rasterDrawState.startX, rasterDrawState.startY, coords.x, coords.y, true);
  } else if (tool === 'comment' && rasterDrawState.commentStep === 1) {
    // Show preview of rappel line from start to current position
    restoreRasterDrawState();
    const ctx = rasterDrawState.ctx;
    ctx.strokeStyle = rasterDrawState.color;
    ctx.lineWidth = rasterDrawState.size;
    ctx.beginPath();
    ctx.moveTo(rasterDrawState.commentStartX, rasterDrawState.commentStartY);
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
  } else if (tool === 'comment' && rasterDrawState.commentStep === 2) {
    // Show preview of rappel line + line to text frame
    restoreRasterDrawState();
    const ctx = rasterDrawState.ctx;
    ctx.strokeStyle = rasterDrawState.color;
    ctx.lineWidth = rasterDrawState.size;
    ctx.beginPath();
    ctx.moveTo(rasterDrawState.commentStartX, rasterDrawState.commentStartY);
    ctx.lineTo(rasterDrawState.commentEndX, rasterDrawState.commentEndY);
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
  }
}

/**
 * End drawing
 */
function endRasterDraw(e, cancel = false) {
  // Finalize shape resizing
  if (rasterDrawState.isResizingShape) {
    rasterDrawState.isResizingShape = false;
    rasterDrawState.shapeResizeHandle = null;

    // Redraw with handles now that resize is complete
    restoreRasterDrawState();
    renderShape(rasterDrawState.editingShape);
    drawShapeHandles(rasterDrawState.editingShape);

    if (window.showFeedback) {
      window.showFeedback('Shape resized - click outside to commit', 'success');
    }
    return;
  }

  // Finalize shape dragging
  if (rasterDrawState.isDraggingShape) {
    rasterDrawState.isDraggingShape = false;
    rasterDrawState.isDrawing = false;

    // Redraw with handles now that drag is complete
    restoreRasterDrawState();
    renderShape(rasterDrawState.editingShape);
    drawShapeHandles(rasterDrawState.editingShape);

    if (window.showFeedback) {
      window.showFeedback('Shape moved - click outside to commit', 'success');
    }
    return;
  }  // Finalize selection resizing
  if (rasterDrawState.isResizingSelection) {
    rasterDrawState.isResizingSelection = false;
    rasterDrawState.resizeHandle = null;

    // Clear the original image data since resize is finalized
    if (rasterDrawState.selection && rasterDrawState.selection.originalImageData) {
      // Update stored original to current size for next resize
      const sel = rasterDrawState.selection;
      const ctx = rasterDrawState.ctx;
      const x = Math.floor(sel.x);
      const y = Math.floor(sel.y);
      const w = Math.floor(sel.width);
      const h = Math.floor(sel.height);
      sel.originalImageData = ctx.getImageData(x, y, w, h);
      sel.originalWidth = sel.width;
      sel.originalHeight = sel.height;
      sel.originalX = sel.x;
      sel.originalY = sel.y;
    }

    // Save to history
    saveToHistoryStack();

    if (window.showFeedback) {
      const sel = rasterDrawState.selection;
      window.showFeedback(`Selection resized to ${Math.round(sel.width)}×${Math.round(sel.height)}px - click outside to commit`, 'success');
    }
    return;
  }

  if (!rasterDrawState.isDrawing) return;
  rasterDrawState.isDrawing = false;

  // End dragging selection
  if (rasterDrawState.isDraggingSelection) {
    rasterDrawState.isDraggingSelection = false;

    // Commit the final position of the dragged pixels
    if (rasterDrawState.selection && rasterDrawState.selection.imageData) {
      const sel = rasterDrawState.selection;
      const ctx = rasterDrawState.ctx;

      // Place pixels at final position (ensure integer coords)
      const x = Math.floor(sel.x);
      const y = Math.floor(sel.y);
      ctx.putImageData(sel.imageData, x, y);

      // Clear the stored imageData but KEEP the selection active
      sel.imageData = null;

      // Save this final state to history
      saveToHistoryStack();

      // Keep selection marquee visible (don't clear)
      drawSelectionMarquee();

      if (window.showFeedback) {
        window.showFeedback('Selection moved - click outside to commit', 'info');
      }
    }
    return;
  } if (cancel) {
    restoreRasterDrawState();
    return;
  }

  const coords = getCanvasCoordinates(e);
  const tool = rasterDrawState.currentTool;

  // For magic wand drag - select all touched colors
  if (tool === 'magic-wand' && rasterDrawState.isMagicWandDragging) {
    const startX = rasterDrawState.magicWandDragStart.x;
    const endX = coords.x;
    const direction = rasterDrawState.magicWandDragDirection;

    magicWandDragSelect(startX, rasterDrawState.magicWandDragStart.y, endX, coords.y, direction);

    rasterDrawState.magicWandDragStart = null;
    rasterDrawState.isMagicWandDragging = false;
    rasterDrawState.magicWandDragDirection = null;
    return;
  }

  // Clear magic wand tracking
  rasterDrawState.magicWandDragStart = null;
  rasterDrawState.isMagicWandDragging = false;

  if (tool === 'select-rect' && rasterDrawState.newSelection) {
    // Finalize rectangle selection
    const newSel = rasterDrawState.newSelection;
    newSel.x = Math.floor(Math.min(newSel.startX, coords.x));
    newSel.y = Math.floor(Math.min(newSel.startY, coords.y));
    newSel.width = Math.floor(Math.abs(coords.x - newSel.startX));
    newSel.height = Math.floor(Math.abs(coords.y - newSel.startY));

    // Combine with existing selection if using modifier
    if (rasterDrawState.pendingSelectionModifier && rasterDrawState.selection) {
      combineRectSelection(newSel, rasterDrawState.pendingSelectionMode === 'subtract');
    } else {
      // Replace existing selection
      rasterDrawState.selection = newSel;

      // Initialize resize tracking
      rasterDrawState.resizeOriginalSelection = {
        width: newSel.width,
        height: newSel.height
      };
      rasterDrawState.originalAspectRatio = newSel.width / newSel.height;
    }

    rasterDrawState.newSelection = null;
    rasterDrawState.pendingSelectionModifier = false;

    // Draw final marquee
    drawSelectionMarquee();
    return;
  } else if (tool === 'select-freehand' && rasterDrawState.newSelection) {
    // Close freehand selection - auto-close to first point
    const newSel = rasterDrawState.newSelection;
    const path = newSel.path;
    if (path && path.length > 2) {
      // Calculate bounds for freehand selection
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      path.forEach(([x, y]) => {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      });

      // Store bounds for easier manipulation
      newSel.x = Math.floor(minX);
      newSel.y = Math.floor(minY);
      newSel.width = Math.floor(maxX - minX);
      newSel.height = Math.floor(maxY - minY);

      // Auto-close the path by adding first point at end
      if (path[0][0] !== path[path.length - 1][0] || path[0][1] !== path[path.length - 1][1]) {
        path.push([...path[0]]);
      }

      // Combine with existing selection if using modifier
      if (rasterDrawState.pendingSelectionModifier && rasterDrawState.selection) {
        combineFreehandSelection(newSel, rasterDrawState.pendingSelectionMode === 'subtract');
      } else {
        // Replace existing selection
        rasterDrawState.selection = newSel;

        // Initialize resize tracking
        rasterDrawState.resizeOriginalSelection = {
          width: newSel.width,
          height: newSel.height
        };
        rasterDrawState.originalAspectRatio = newSel.width / newSel.height;
      }
    }

    rasterDrawState.newSelection = null;
    rasterDrawState.pendingSelectionModifier = false;

    // Draw final marquee
    drawSelectionMarquee();
    return;
  } else if (tool === 'pencil' || tool === 'eraser') {
    // Pencil and eraser already drew on canvas, just save
    // Reset composite operation
    rasterDrawState.ctx.globalCompositeOperation = 'source-over';
    saveToHistoryStack();
  } else if (tool === 'line' || tool === 'rectangle' || tool === 'circle' || tool === 'triangle' || tool === 'star' || tool === 'badge') {
    // Create editable shape instead of committing immediately
    // IMPORTANT: Restore to the SAVED state (before any preview drawing)
    restoreRasterDrawState();

    rasterDrawState.editingShape = createEditableShape(tool, rasterDrawState.startX, rasterDrawState.startY, coords.x, coords.y);

    // The canvas is now clean (restored), so save this clean state
    saveRasterDrawState();

    // Now render shape and handles on the clean canvas
    renderShape(rasterDrawState.editingShape);
    drawShapeHandles(rasterDrawState.editingShape);

    if (window.showFeedback) {
      window.showFeedback('Shape created - Drag handles to resize, center to move, click outside to commit', 'info');
    }
  } else if (tool === 'comment') {
    // 3-click workflow: start point -> end point -> text frame
    if (rasterDrawState.commentStep === 0) {
      // First click: start point
      rasterDrawState.commentStartX = coords.x;
      rasterDrawState.commentStartY = coords.y;
      rasterDrawState.commentStep = 1;

      if (window.showFeedback) {
        window.showFeedback('Click to set the end point of the rappel line', 'info');
      }
    } else if (rasterDrawState.commentStep === 1) {
      // Second click: end point
      rasterDrawState.commentEndX = coords.x;
      rasterDrawState.commentEndY = coords.y;
      rasterDrawState.commentStep = 2;

      if (window.showFeedback) {
        window.showFeedback('Click to place the text frame', 'info');
      }
    } else if (rasterDrawState.commentStep === 2) {
      // Third click: text frame position
      const commentTextInput = document.getElementById('commentTextInput');
      const text = commentTextInput ? commentTextInput.value.trim() : 'Comment';

      // Create editable comment shape
      restoreRasterDrawState();

      rasterDrawState.editingShape = createEditableShape('comment', coords.x, coords.y, coords.x, coords.y, text);
      rasterDrawState.editingShape.commentStartX = rasterDrawState.commentStartX;
      rasterDrawState.editingShape.commentStartY = rasterDrawState.commentStartY;
      rasterDrawState.editingShape.commentEndX = rasterDrawState.commentEndX;
      rasterDrawState.editingShape.commentEndY = rasterDrawState.commentEndY;
      rasterDrawState.editingShape.commentFrameStyle = rasterDrawState.commentFrameStyle;

      // Reset comment step
      rasterDrawState.commentStep = 0;

      // Save clean state
      saveRasterDrawState();

      // Render comment and handles
      renderShape(rasterDrawState.editingShape);
      drawShapeHandles(rasterDrawState.editingShape);

      if (window.showFeedback) {
        window.showFeedback('Comment created - Drag to move, click outside to commit', 'info');
      }
    }
  } else if (tool === 'text') {
    const textInput = document.getElementById('rasterTextInput');
    if (textInput && textInput.value.trim()) {
      // Create editable text shape
      rasterDrawState.editingShape = createEditableShape('text', coords.x, coords.y, coords.x, coords.y, textInput.value);

      // Save current canvas state (should already be clean for text tool)
      saveRasterDrawState();

      // Render text and handles
      renderShape(rasterDrawState.editingShape);
      drawShapeHandles(rasterDrawState.editingShape);

      if (window.showFeedback) {
        window.showFeedback('Text created - Drag to move, click outside to commit', 'info');
      }
    }
  }

  // Reset composite operation for shapes
  rasterDrawState.ctx.globalCompositeOperation = 'source-over';
}

/**
 * Draw shape
 */
function drawShape(shape, x1, y1, x2, y2, isPreview) {
  const ctx = rasterDrawState.ctx;

  ctx.fillStyle = rasterDrawState.color;
  ctx.strokeStyle = rasterDrawState.strokeColor;
  ctx.lineWidth = rasterDrawState.size;

  if (shape === 'line') {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Add arrow triangle preview if arrowDirection is set
    if (rasterDrawState.arrowDirection && rasterDrawState.arrowDirection !== 'none') {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const triangleSize = Math.max(12, rasterDrawState.size * 3.5); // Scale with stroke width

      ctx.save();
      ctx.fillStyle = rasterDrawState.strokeColor;

      if (rasterDrawState.arrowDirection === 'right') {
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(
          x2 - triangleSize * Math.cos(angle - Math.PI / 7),
          y2 - triangleSize * Math.sin(angle - Math.PI / 7)
        );
        ctx.lineTo(
          x2 - triangleSize * Math.cos(angle + Math.PI / 7),
          y2 - triangleSize * Math.sin(angle + Math.PI / 7)
        );
        ctx.closePath();
        ctx.fill();
      } else if (rasterDrawState.arrowDirection === 'left') {
        const reverseAngle = angle + Math.PI;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(
          x1 - triangleSize * Math.cos(reverseAngle - Math.PI / 7),
          y1 - triangleSize * Math.sin(reverseAngle - Math.PI / 7)
        );
        ctx.lineTo(
          x1 - triangleSize * Math.cos(reverseAngle + Math.PI / 7),
          y1 - triangleSize * Math.sin(reverseAngle + Math.PI / 7)
        );
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  } else if (shape === 'rectangle') {
    const width = x2 - x1;
    const height = y2 - y1;

    if (rasterDrawState.shapeFilled) {
      ctx.fillRect(x1, y1, width, height);
    }
    if (rasterDrawState.shapeStroked) {
      ctx.strokeRect(x1, y1, width, height);
    }
  } else if (shape === 'circle') {
    const radius = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));

    ctx.beginPath();
    ctx.arc(x1, y1, radius, 0, 2 * Math.PI);

    if (rasterDrawState.shapeFilled) {
      ctx.fill();
    }
    if (rasterDrawState.shapeStroked) {
      ctx.stroke();
    }
  } else if (shape === 'triangle') {
    const width = x2 - x1;
    const height = y2 - y1;

    ctx.beginPath();
    ctx.moveTo(x1 + width / 2, y1); // Top center
    ctx.lineTo(x2, y2); // Bottom right
    ctx.lineTo(x1, y2); // Bottom left
    ctx.closePath();

    if (rasterDrawState.shapeFilled) {
      ctx.fill();
    }
    if (rasterDrawState.shapeStroked) {
      ctx.stroke();
    }
  } else if (shape === 'star') {
    const centerX = x1;
    const centerY = y1;
    const outerRadius = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
    const innerRadius = outerRadius * 0.4;
    const points = 5;

    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const radius = i % 2 === 0 ? outerRadius : innerRadius;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = centerX + radius * Math.cos(angle);
      const y = centerY + radius * Math.sin(angle);

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();

    if (rasterDrawState.shapeFilled) {
      ctx.fill();
    }
    if (rasterDrawState.shapeStroked) {
      ctx.stroke();
    }
  } else if (shape === 'badge') {
    const centerX = x1;
    const centerY = y1;
    const radius = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));

    ctx.save();

    // Draw badge shape based on style
    if (rasterDrawState.badgeStyle === 'military') {
      // Draw improved military star
      const points = 5;
      const outerRadius = radius;
      const innerRadius = radius * 0.38;

      ctx.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? outerRadius : innerRadius;
        const angle = (i * Math.PI) / points - Math.PI / 2;
        const x = centerX + r * Math.cos(angle);
        const y = centerY + r * Math.sin(angle);

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      if (rasterDrawState.shapeFilled) ctx.fill();
      if (rasterDrawState.shapeStroked) ctx.stroke();

      // Add small circles at outer points
      const circleRadius = radius * 0.08;
      ctx.fillStyle = rasterDrawState.color;
      for (let i = 0; i < points; i++) {
        const angle = (i * 2 * Math.PI) / points - Math.PI / 2;
        const x = centerX + outerRadius * Math.cos(angle);
        const y = centerY + outerRadius * Math.sin(angle);

        ctx.beginPath();
        ctx.arc(x, y, circleRadius, 0, Math.PI * 2);
        ctx.fill();
        if (rasterDrawState.shapeStroked) {
          ctx.strokeStyle = rasterDrawState.strokeColor;
          ctx.stroke();
        }
      }
    } else if (rasterDrawState.badgeStyle === 'shield') {
      // Draw shield shape
      ctx.beginPath();
      ctx.moveTo(centerX, centerY - radius);
      ctx.quadraticCurveTo(centerX + radius, centerY - radius, centerX + radius * 0.7, centerY);
      ctx.quadraticCurveTo(centerX + radius, centerY + radius * 0.5, centerX, centerY + radius);
      ctx.quadraticCurveTo(centerX - radius, centerY + radius * 0.5, centerX - radius * 0.7, centerY);
      ctx.quadraticCurveTo(centerX - radius, centerY - radius, centerX, centerY - radius);
      ctx.closePath();
    } else if (rasterDrawState.badgeStyle === 'ribbon') {
      // Draw improved ribbon badge
      const width = radius * 1.8;
      const height = radius * 1.4;
      const foldDepth = height * 0.25;

      ctx.beginPath();
      ctx.moveTo(centerX - width / 2, centerY - height / 2);
      ctx.lineTo(centerX + width / 2, centerY - height / 2);
      ctx.lineTo(centerX + width / 2, centerY + foldDepth);
      ctx.lineTo(centerX + width / 3, centerY + height / 2);
      ctx.lineTo(centerX + width / 6, centerY + foldDepth);
      ctx.lineTo(centerX, centerY + foldDepth * 1.5);
      ctx.lineTo(centerX - width / 6, centerY + foldDepth);
      ctx.lineTo(centerX - width / 3, centerY + height / 2);
      ctx.lineTo(centerX - width / 2, centerY + foldDepth);
      ctx.closePath();
    }

    if (rasterDrawState.shapeFilled) ctx.fill();
    if (rasterDrawState.shapeStroked) ctx.stroke();

    ctx.restore();
  }
}

/**
 * Flood fill algorithm with color tolerance
 */
function floodFill(startX, startY) {
  const ctx = rasterDrawState.ctx;
  const imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const pixels = imageData.data;
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;

  startX = Math.floor(startX);
  startY = Math.floor(startY);

  const targetColor = getPixelColor(pixels, startX, startY, width);
  const fillColor = hexToRgb(rasterDrawState.color);

  // Don't fill if clicking on the fill color or on transparent pixels
  if (colorsSimilar(targetColor, fillColor, 5) || targetColor[3] === 0) {
    if (window.showFeedback) {
      window.showFeedback('Cannot fill transparent area or same color', 'warning');
    }
    return;
  }

  const visited = new Uint8Array(width * height);
  const stack = [[startX, startY]];
  const tolerance = rasterDrawState.tolerance;
  let pixelsFilled = 0;

  while (stack.length > 0) {
    const [x, y] = stack.pop();

    if (x < 0 || x >= width || y < 0 || y >= height) continue;

    const index = y * width + x;
    if (visited[index]) continue;

    const currentColor = getPixelColor(pixels, x, y, width);

    if (colorsSimilar(currentColor, targetColor, tolerance)) {
      visited[index] = 1;
      setPixelColor(pixels, x, y, width, fillColor);
      pixelsFilled++;

      stack.push([x + 1, y]);
      stack.push([x - 1, y]);
      stack.push([x, y + 1]);
      stack.push([x, y - 1]);
    }
  }

  ctx.putImageData(imageData, 0, 0);

  if (window.showFeedback && pixelsFilled > 0) {
    window.showFeedback(`Filled ${pixelsFilled} pixels with tolerance ${tolerance}`, 'success');
  }
}

/**
 * Get pixel color
 */
function getPixelColor(pixels, x, y, width) {
  const index = (y * width + x) * 4;
  return [pixels[index], pixels[index + 1], pixels[index + 2], pixels[index + 3]];
}

/**
 * Set pixel color
 */
function setPixelColor(pixels, x, y, width, color) {
  const index = (y * width + x) * 4;
  pixels[index] = color[0];
  pixels[index + 1] = color[1];
  pixels[index + 2] = color[2];
  pixels[index + 3] = 255;
}

/**
 * Check if colors match exactly
 */
function colorsMatch(c1, c2) {
  return c1[0] === c2[0] && c1[1] === c2[1] && c1[2] === c2[2] && c1[3] === c2[3];
}

/**
 * Check if colors are similar within tolerance
 */
function colorsSimilar(c1, c2, tolerance) {
  // Use Euclidean distance for better color matching
  const rDiff = c1[0] - c2[0];
  const gDiff = c1[1] - c2[1];
  const bDiff = c1[2] - c2[2];
  const aDiff = c1[3] - c2[3];

  const distance = Math.sqrt(rDiff * rDiff + gDiff * gDiff + bDiff * bDiff + aDiff * aDiff);
  return distance <= tolerance * 2; // Scale tolerance for Euclidean distance
}

/**
 * Convert hex to RGB
 */
function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? [
    parseInt(result[1], 16),
    parseInt(result[2], 16),
    parseInt(result[3], 16),
    255
  ] : [0, 0, 0, 255];
}

/**
 * Add text
 */
function addText(x, y) {
  const textInput = document.getElementById('rasterTextInput');
  const textSize = document.getElementById('rasterTextSize');
  const textFont = document.getElementById('rasterTextFont');

  if (!textInput || !textInput.value.trim()) {
    if (window.showFeedback) {
      window.showFeedback('Please enter text first', 'warning');
    }
    return;
  }

  const ctx = rasterDrawState.ctx;
  const fontSize = textSize ? parseInt(textSize.value) : 24;
  const fontFamily = textFont ? textFont.value : 'Arial';

  ctx.font = `${fontSize}px ${fontFamily}`;
  ctx.fillStyle = rasterDrawState.color;
  ctx.textBaseline = 'top';
  ctx.fillText(textInput.value, x, y);
}

/**
 * Create editable shape object after drawing
 */
function createEditableShape(type, x1, y1, x2, y2, text = '') {
  const textSize = document.getElementById('rasterTextSize');
  const textFont = document.getElementById('rasterTextFont');

  const shape = {
    type,
    x1,
    y1,
    x2,
    y2,
    color: rasterDrawState.color,
    strokeColor: rasterDrawState.strokeColor,
    size: rasterDrawState.size,
    filled: rasterDrawState.shapeFilled,
    stroked: rasterDrawState.shapeStroked,
    text: text,
    fontSize: textSize ? parseInt(textSize.value) : 24,
    fontFamily: textFont ? textFont.value : 'Arial'
  };

  // Add line-specific properties (arrow)
  if (type === 'line') {
    shape.arrowDirection = rasterDrawState.arrowDirection;
  }

  // Add badge-specific properties
  if (type === 'badge') {
    shape.badgeStyle = rasterDrawState.badgeStyle;
  }

  // Add comment-specific properties
  if (type === 'comment') {
    shape.commentFrameStyle = rasterDrawState.commentFrameStyle;
    shape.commentStartX = rasterDrawState.commentStartX;
    shape.commentStartY = rasterDrawState.commentStartY;
    shape.commentEndX = rasterDrawState.commentEndX;
    shape.commentEndY = rasterDrawState.commentEndY;
    shape.arrowDirection = rasterDrawState.arrowDirection;
  }

  return shape;
}

/**
 * Get bounding box for a shape
 */
function getShapeBounds(shape) {
  if (shape.type === 'line') {
    const minX = Math.min(shape.x1, shape.x2);
    const minY = Math.min(shape.y1, shape.y2);
    const maxX = Math.max(shape.x1, shape.x2);
    const maxY = Math.max(shape.y1, shape.y2);
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  } else if (shape.type === 'rectangle') {
    const width = shape.x2 - shape.x1;
    const height = shape.y2 - shape.y1;
    return { x: shape.x1, y: shape.y1, width, height };
  } else if (shape.type === 'circle' || shape.type === 'star' || shape.type === 'badge') {
    const radius = Math.sqrt((shape.x2 - shape.x1) ** 2 + (shape.y2 - shape.y1) ** 2);
    return { x: shape.x1 - radius, y: shape.y1 - radius, width: radius * 2, height: radius * 2 };
  } else if (shape.type === 'triangle') {
    const width = shape.x2 - shape.x1;
    const height = shape.y2 - shape.y1;
    return { x: shape.x1, y: shape.y1, width, height };
  } else if (shape.type === 'text') {
    const ctx = rasterDrawState.ctx;
    ctx.font = `${shape.fontSize}px ${shape.fontFamily}`;
    const metrics = ctx.measureText(shape.text);
    const width = metrics.width;
    const height = shape.fontSize * 1.2; // Approximate height
    return { x: shape.x1, y: shape.y1, width, height };
  } else if (shape.type === 'comment') {
    // For comment, bounds include the text frame
    const ctx = rasterDrawState.ctx;
    ctx.font = `${shape.fontSize}px ${shape.fontFamily}`;
    const metrics = ctx.measureText(shape.text);
    const width = metrics.width + 16; // Add padding
    const height = shape.fontSize * 1.2 + 16;
    return { x: shape.x1 - 8, y: shape.y1 - height / 2 - 8, width, height };
  }
  return { x: 0, y: 0, width: 0, height: 0 };
}

/**
 * Check if point is inside shape bounds
 */
function isPointInShapeBounds(x, y, shape) {
  const bounds = getShapeBounds(shape);
  return x >= bounds.x && x <= bounds.x + bounds.width &&
    y >= bounds.y && y <= bounds.y + bounds.height;
}

/**
 * Get resize handle at point for shape
 */
function getShapeResizeHandle(x, y, shape) {
  const bounds = getShapeBounds(shape);
  const handleSize = 8;

  const handles = {
    nw: { x: bounds.x, y: bounds.y },
    ne: { x: bounds.x + bounds.width, y: bounds.y },
    sw: { x: bounds.x, y: bounds.y + bounds.height },
    se: { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    n: { x: bounds.x + bounds.width / 2, y: bounds.y },
    s: { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height },
    w: { x: bounds.x, y: bounds.y + bounds.height / 2 },
    e: { x: bounds.x + bounds.width, y: bounds.y + bounds.height / 2 }
  };

  for (const [handle, pos] of Object.entries(handles)) {
    if (Math.abs(x - pos.x) <= handleSize && Math.abs(y - pos.y) <= handleSize) {
      return handle;
    }
  }

  return null;
}

/**
 * Draw shape editing handles
 */
function drawShapeHandles(shape) {
  const overlayCtx = rasterDrawState.overlayCtx;
  if (!overlayCtx) return;

  const bounds = getShapeBounds(shape);
  const handleSize = 8;

  // Draw bounding box
  overlayCtx.strokeStyle = '#00ff00';
  overlayCtx.lineWidth = 2;
  overlayCtx.setLineDash([5, 5]);
  overlayCtx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
  overlayCtx.setLineDash([]);

  // Draw corner handles
  overlayCtx.fillStyle = '#ffffff';
  overlayCtx.strokeStyle = '#000000';
  overlayCtx.lineWidth = 1;

  const handles = [
    { x: bounds.x, y: bounds.y }, // nw
    { x: bounds.x + bounds.width, y: bounds.y }, // ne
    { x: bounds.x, y: bounds.y + bounds.height }, // sw
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height }, // se
    { x: bounds.x + bounds.width / 2, y: bounds.y }, // n
    { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height }, // s
    { x: bounds.x, y: bounds.y + bounds.height / 2 }, // w
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height / 2 } // e
  ];

  handles.forEach(handle => {
    overlayCtx.fillRect(handle.x - handleSize / 2, handle.y - handleSize / 2, handleSize, handleSize);
    overlayCtx.strokeRect(handle.x - handleSize / 2, handle.y - handleSize / 2, handleSize, handleSize);
  });

  // Draw center move handle (larger circle)
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;
  overlayCtx.beginPath();
  overlayCtx.arc(centerX, centerY, 6, 0, Math.PI * 2);
  overlayCtx.fillStyle = '#00ff00';
  overlayCtx.fill();
  overlayCtx.strokeStyle = '#000000';
  overlayCtx.lineWidth = 2;
  overlayCtx.stroke();
}

/**
 * Render shape (with current editing state)
 */
function renderShape(shape, isPreview = false) {
  const ctx = rasterDrawState.ctx;

  ctx.fillStyle = shape.color;
  ctx.strokeStyle = shape.strokeColor || shape.color;
  ctx.lineWidth = shape.size;

  if (shape.type === 'line') {
    ctx.beginPath();
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
    ctx.stroke();

    // Add arrow triangle if arrowDirection is set
    if (shape.arrowDirection) {
      const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
      const triangleSize = Math.max(12, shape.size * 3.5); // Scale with stroke width

      ctx.save();
      ctx.fillStyle = shape.strokeColor || shape.color;

      if (shape.arrowDirection === 'right') {
        // Triangle at end point (x2, y2)
        ctx.beginPath();
        ctx.moveTo(shape.x2, shape.y2);
        ctx.lineTo(
          shape.x2 - triangleSize * Math.cos(angle - Math.PI / 7),
          shape.y2 - triangleSize * Math.sin(angle - Math.PI / 7)
        );
        ctx.lineTo(
          shape.x2 - triangleSize * Math.cos(angle + Math.PI / 7),
          shape.y2 - triangleSize * Math.sin(angle + Math.PI / 7)
        );
        ctx.closePath();
        ctx.fill();
      } else if (shape.arrowDirection === 'left') {
        // Triangle at start point (x1, y1)
        const reverseAngle = angle + Math.PI;
        ctx.beginPath();
        ctx.moveTo(shape.x1, shape.y1);
        ctx.lineTo(
          shape.x1 - triangleSize * Math.cos(reverseAngle - Math.PI / 7),
          shape.y1 - triangleSize * Math.sin(reverseAngle - Math.PI / 7)
        );
        ctx.lineTo(
          shape.x1 - triangleSize * Math.cos(reverseAngle + Math.PI / 7),
          shape.y1 - triangleSize * Math.sin(reverseAngle + Math.PI / 7)
        );
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  } else if (shape.type === 'rectangle') {
    const width = shape.x2 - shape.x1;
    const height = shape.y2 - shape.y1;

    if (shape.filled) {
      ctx.fillRect(shape.x1, shape.y1, width, height);
    }
    if (shape.stroked) {
      ctx.strokeStyle = shape.strokeColor || shape.color;
      ctx.strokeRect(shape.x1, shape.y1, width, height);
    }
  } else if (shape.type === 'circle') {
    const radius = Math.sqrt((shape.x2 - shape.x1) ** 2 + (shape.y2 - shape.y1) ** 2);

    ctx.beginPath();
    ctx.arc(shape.x1, shape.y1, radius, 0, 2 * Math.PI);

    if (shape.filled) {
      ctx.fill();
    }
    if (shape.stroked) {
      ctx.strokeStyle = shape.strokeColor || shape.color;
      ctx.stroke();
    }
  } else if (shape.type === 'triangle') {
    const width = shape.x2 - shape.x1;
    const height = shape.y2 - shape.y1;

    ctx.beginPath();
    ctx.moveTo(shape.x1 + width / 2, shape.y1); // Top center
    ctx.lineTo(shape.x2, shape.y2); // Bottom right
    ctx.lineTo(shape.x1, shape.y2); // Bottom left
    ctx.closePath();

    if (shape.filled) {
      ctx.fill();
    }
    if (shape.stroked) {
      ctx.strokeStyle = shape.strokeColor || shape.color;
      ctx.stroke();
    }
  } else if (shape.type === 'star') {
    const outerRadius = Math.sqrt((shape.x2 - shape.x1) ** 2 + (shape.y2 - shape.y1) ** 2);
    const innerRadius = outerRadius * 0.4;
    const points = 5;

    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const radius = i % 2 === 0 ? outerRadius : innerRadius;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = shape.x1 + radius * Math.cos(angle);
      const y = shape.y1 + radius * Math.sin(angle);

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();

    if (shape.filled) {
      ctx.fill();
    }
    if (shape.stroked) {
      ctx.strokeStyle = shape.strokeColor || shape.color;
      ctx.stroke();
    }
  } else if (shape.type === 'text') {
    ctx.font = `${shape.fontSize}px ${shape.fontFamily}`;
    ctx.fillStyle = shape.color;
    ctx.textBaseline = 'top';
    ctx.fillText(shape.text, shape.x1, shape.y1);
  } else if (shape.type === 'badge') {
    // Draw military badge with star/shield shape and arrow
    const centerX = shape.x1;
    const centerY = shape.y1;
    const radius = Math.sqrt((shape.x2 - shape.x1) ** 2 + (shape.y2 - shape.y1) ** 2);

    ctx.save();

    if (shape.badgeStyle === 'military') {
      // Draw improved military star with better proportions
      const points = 5;
      const outerRadius = radius;
      const innerRadius = radius * 0.38; // Better star shape

      ctx.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? outerRadius : innerRadius;
        const angle = (i * Math.PI) / points - Math.PI / 2;
        const x = centerX + r * Math.cos(angle);
        const y = centerY + r * Math.sin(angle);

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      if (shape.filled) ctx.fill();
      if (shape.stroked) {
        ctx.strokeStyle = shape.strokeColor || shape.color;
        ctx.stroke();
      }

      // Add small circles at outer points
      const circleRadius = radius * 0.08; // Small circles at points
      ctx.fillStyle = shape.color;
      for (let i = 0; i < points; i++) {
        const angle = (i * 2 * Math.PI) / points - Math.PI / 2;
        const x = centerX + outerRadius * Math.cos(angle);
        const y = centerY + outerRadius * Math.sin(angle);

        ctx.beginPath();
        ctx.arc(x, y, circleRadius, 0, Math.PI * 2);
        ctx.fill();
        if (shape.stroked) {
          ctx.strokeStyle = shape.strokeColor || shape.color;
          ctx.stroke();
        }
      }
    } else if (shape.badgeStyle === 'shield') {
      // Draw shield shape
      ctx.beginPath();
      ctx.moveTo(centerX, centerY - radius);
      ctx.quadraticCurveTo(centerX + radius, centerY - radius, centerX + radius * 0.7, centerY);
      ctx.quadraticCurveTo(centerX + radius, centerY + radius * 0.5, centerX, centerY + radius);
      ctx.quadraticCurveTo(centerX - radius, centerY + radius * 0.5, centerX - radius * 0.7, centerY);
      ctx.quadraticCurveTo(centerX - radius, centerY - radius, centerX, centerY - radius);
      ctx.closePath();
    } else if (shape.badgeStyle === 'ribbon') {
      // Draw improved ribbon badge with smoother design
      const width = radius * 1.8;
      const height = radius * 1.4;
      const foldDepth = height * 0.25;

      ctx.beginPath();
      // Top edge
      ctx.moveTo(centerX - width / 2, centerY - height / 2);
      ctx.lineTo(centerX + width / 2, centerY - height / 2);
      // Right edge with fold
      ctx.lineTo(centerX + width / 2, centerY + foldDepth);
      ctx.lineTo(centerX + width / 3, centerY + height / 2);
      ctx.lineTo(centerX + width / 6, centerY + foldDepth);
      // Center fold
      ctx.lineTo(centerX, centerY + foldDepth * 1.5);
      ctx.lineTo(centerX - width / 6, centerY + foldDepth);
      // Left edge with fold
      ctx.lineTo(centerX - width / 3, centerY + height / 2);
      ctx.lineTo(centerX - width / 2, centerY + foldDepth);
      ctx.closePath();
    }

    if (shape.filled) ctx.fill();
    if (shape.stroked) {
      ctx.strokeStyle = shape.strokeColor || shape.color;
      ctx.stroke();
    }

    ctx.restore();
  } else if (shape.type === 'comment') {
    // Draw comment with rappel line
    const startX = shape.commentStartX;
    const startY = shape.commentStartY;
    const endX = shape.commentEndX;
    const endY = shape.commentEndY;

    ctx.strokeStyle = shape.strokeColor || shape.color;

    // Measure text first to calculate frame dimensions
    ctx.font = `${shape.fontSize}px ${shape.fontFamily}`;
    const metrics = ctx.measureText(shape.text);
    const textWidth = metrics.width;
    const textHeight = shape.fontSize * 1.2;
    const padding = 8;

    // Calculate junction point at bottom corner based on arrow direction
    const frameX = shape.x1;
    const frameY = shape.y1;
    const frameBottom = frameY + textHeight / 2 + padding;

    // Junction point: right corner if arrow right, left corner if arrow left
    const junctionX = shape.arrowDirection === 'right'
      ? frameX + textWidth + padding  // Right bottom corner
      : frameX - padding;              // Left bottom corner
    const junctionY = frameBottom;

    // Draw rappel line to junction point
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.lineTo(junctionX, junctionY);
    ctx.stroke();

    // Add arrow triangle at junction if arrowDirection is set
    if (shape.arrowDirection) {
      const angle = Math.atan2(junctionY - endY, junctionX - endX);
      const triangleSize = Math.max(12, shape.size * 3); // Scale with stroke width

      ctx.save();
      ctx.fillStyle = shape.strokeColor || shape.color;

      if (shape.arrowDirection === 'right') {
        // Triangle pointing to frame (right corner)
        ctx.beginPath();
        ctx.moveTo(junctionX, junctionY);
        ctx.lineTo(
          junctionX - triangleSize * Math.cos(angle - Math.PI / 7),
          junctionY - triangleSize * Math.sin(angle - Math.PI / 7)
        );
        ctx.lineTo(
          junctionX - triangleSize * Math.cos(angle + Math.PI / 7),
          junctionY - triangleSize * Math.sin(angle + Math.PI / 7)
        );
        ctx.closePath();
        ctx.fill();
      } else if (shape.arrowDirection === 'left') {
        // Triangle pointing away from frame
        const reverseAngle = Math.atan2(startY - endY, startX - endX);
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(
          startX - triangleSize * Math.cos(reverseAngle - Math.PI / 7),
          startY - triangleSize * Math.sin(reverseAngle - Math.PI / 7)
        );
        ctx.lineTo(
          startX - triangleSize * Math.cos(reverseAngle + Math.PI / 7),
          startY - triangleSize * Math.sin(reverseAngle + Math.PI / 7)
        );
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    // Draw frame
    if (shape.commentFrameStyle === 'rectangle') {
      ctx.strokeStyle = shape.strokeColor || shape.color;
      ctx.strokeRect(frameX - padding, frameY - textHeight / 2 - padding, textWidth + padding * 2, textHeight + padding * 2);
      if (shape.filled) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.fillRect(frameX - padding, frameY - textHeight / 2 - padding, textWidth + padding * 2, textHeight + padding * 2);
      }
    } else {
      // Line style - just underline
      ctx.strokeStyle = shape.strokeColor || shape.color;
      ctx.beginPath();
      ctx.moveTo(frameX, frameY + textHeight / 2);
      ctx.lineTo(frameX + textWidth, frameY + textHeight / 2);
      ctx.stroke();
    }

    // Draw text
    ctx.fillStyle = shape.color;
    ctx.textBaseline = 'middle';
    ctx.fillText(shape.text, frameX, frameY);
  }
}

/**
 * Commit shape to canvas
 */
function commitShape() {
  if (!rasterDrawState.editingShape) return;

  // Restore canvas to clean state
  restoreRasterDrawState();

  // Draw shape permanently
  renderShape(rasterDrawState.editingShape);

  // Save to history
  saveToHistoryStack();

  // Clear editing state
  rasterDrawState.editingShape = null;

  // Clear overlay
  if (rasterDrawState.overlayCtx) {
    rasterDrawState.overlayCtx.clearRect(0, 0, rasterDrawState.overlayCanvas.width, rasterDrawState.overlayCanvas.height);
  }

  if (window.showFeedback) {
    window.showFeedback('Shape committed - Click outside to apply changes', 'success');
  }
}

/**
 * Save canvas state to temporary storage (for shape preview)
 */
function saveRasterDrawState() {
  const ctx = rasterDrawState.ctx;
  rasterDrawState.imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
}

/**
 * Restore canvas state from temporary storage (for shape preview)
 */
function restoreRasterDrawState() {
  if (rasterDrawState.imageData) {
    rasterDrawState.ctx.putImageData(rasterDrawState.imageData, 0, 0);
  }
}

/**
 * Save canvas state to history stack (for undo/redo)
 */
function saveToHistoryStack() {
  const ctx = rasterDrawState.ctx;
  const imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);

  // Remove any states after current index (when making new action after undo)
  rasterDrawState.historyStack = rasterDrawState.historyStack.slice(0, rasterDrawState.historyIndex + 1);

  // Add new state
  rasterDrawState.historyStack.push(imageData);
  rasterDrawState.historyIndex++;

  // Limit history size to 50 states
  if (rasterDrawState.historyStack.length > 50) {
    rasterDrawState.historyStack.shift();
    rasterDrawState.historyIndex--;
  }

  // Update button states
  updateDrawUndoRedoButtons();
}

/**
 * Undo last drawing action
 */
function undoRasterDraw() {
  if (rasterDrawState.historyIndex > 0) {
    rasterDrawState.historyIndex--;
    const imageData = rasterDrawState.historyStack[rasterDrawState.historyIndex];
    rasterDrawState.ctx.putImageData(imageData, 0, 0);
    updateDrawUndoRedoButtons();

    if (window.showFeedback) {
      window.showFeedback('Drawing action undone', 'info');
    }
  }
}

/**
 * Redo last undone action
 */
function redoRasterDraw() {
  if (rasterDrawState.historyIndex < rasterDrawState.historyStack.length - 1) {
    rasterDrawState.historyIndex++;
    const imageData = rasterDrawState.historyStack[rasterDrawState.historyIndex];
    rasterDrawState.ctx.putImageData(imageData, 0, 0);
    updateDrawUndoRedoButtons();

    if (window.showFeedback) {
      window.showFeedback('Drawing action redone', 'info');
    }
  }
}

/**
 * Update undo/redo button states
 */
function updateDrawUndoRedoButtons() {
  const undoBtn = document.getElementById('undoRasterDrawBtn');
  const redoBtn = document.getElementById('redoRasterDrawBtn');

  if (undoBtn) {
    undoBtn.disabled = rasterDrawState.historyIndex <= 0;
  }
  if (redoBtn) {
    redoBtn.disabled = rasterDrawState.historyIndex >= rasterDrawState.historyStack.length - 1;
  }
}

/**
 * Clear canvas
 */
function clearRasterDrawCanvas() {
  if (!confirm('Are you sure you want to clear all drawings?')) return;

  const ctx = rasterDrawState.ctx;
  if (!ctx) return;

  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // Save cleared state to history
  saveToHistoryStack();

  if (window.showFeedback) {
    window.showFeedback('Canvas cleared', 'info');
  }
}

/**
 * Apply drawings to image
 */
function applyRasterDraw() {
  const canvas = rasterDrawState.canvas;
  const viewerImage = document.getElementById('viewerImage');

  if (!canvas || !viewerImage) return;

  // Create a temporary canvas to merge image and drawings
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = viewerImage.naturalWidth;
  tempCanvas.height = viewerImage.naturalHeight;
  const tempCtx = tempCanvas.getContext('2d');

  // Draw original image
  tempCtx.drawImage(viewerImage, 0, 0);

  // Draw the drawings on top
  tempCtx.drawImage(canvas, 0, 0);

  // Convert to data URL and update image
  const dataURL = tempCanvas.toDataURL('image/png');
  viewerImage.src = dataURL;

  // Update viewer state
  if (window.viewerState) {
    window.viewerState.currentImage = dataURL;
    if (window.viewerState.originalFilename) {
      window.viewerState.originalFilename = window.viewerState.originalFilename.replace(/\.[^/.]+$/, '') + '_edited.png';
    }
  }

  // Clear and deactivate
  deactivateRasterDrawTool();

  if (window.showFeedback) {
    window.showFeedback('Drawings applied successfully!', 'success');
  }

  // Save to history
  if (window.saveStateToHistory) {
    window.saveStateToHistory();
  }
}

/**
 * Deactivate raster draw tool
 */
function deactivateRasterDrawTool() {
  const canvas = document.getElementById('rasterDrawCanvas');
  if (canvas) {
    // Hide canvas instead of removing it to preserve drawings
    canvas.style.display = 'none';
  }

  const overlayCanvas = document.getElementById('rasterDrawOverlay');
  if (overlayCanvas) {
    // Hide overlay instead of removing it to preserve selections
    overlayCanvas.style.display = 'none';
  }

  // Disable drawing mode to restore pan/zoom
  if (window.imageViewer && window.imageViewer.getViewerState) {
    const viewerState = window.imageViewer.getViewerState();
    viewerState.isDrawingMode = false;
  }

  // Re-enable image dragging
  const viewerImage = document.getElementById('viewerImage');
  if (viewerImage) {
    viewerImage.style.pointerEvents = '';
    viewerImage.removeAttribute('data-drawing-active');
  }

  // Re-enable text selection
  const imageDisplayArea = document.querySelector('.image-display-area');
  if (imageDisplayArea) {
    imageDisplayArea.style.userSelect = '';
    imageDisplayArea.style.webkitUserSelect = '';
  }

  // Remove keyboard listener
  document.removeEventListener('keydown', handleRasterDrawKeyboard);

  // Mark as inactive but keep state and history
  rasterDrawState.isActive = false;
  rasterDrawState.isDrawing = false;

  // Note: We DON'T clear canvas, ctx, selection, or historyStack
  // This preserves drawings when switching tools
}

/**
 * Completely reset and remove raster draw tool
 * Called when closing viewer or loading new image
 */
function resetRasterDrawTool() {
  // First deactivate
  deactivateRasterDrawTool();

  // Then remove canvases completely
  const canvas = document.getElementById('rasterDrawCanvas');
  if (canvas) {
    canvas.remove();
  }

  const overlayCanvas = document.getElementById('rasterDrawOverlay');
  if (overlayCanvas) {
    overlayCanvas.remove();
  }

  // Clear all state
  rasterDrawState.historyStack = [];
  rasterDrawState.historyIndex = -1;
  rasterDrawState.canvas = null;
  rasterDrawState.ctx = null;
  rasterDrawState.overlayCanvas = null;
  rasterDrawState.overlayCtx = null;
  rasterDrawState.selection = null;
  rasterDrawState.clipboard = null;
}

/**
 * Select entire image
 */
function selectEntireImage() {
  const canvas = rasterDrawState.canvas;
  if (!canvas) return;

  const width = canvas.width;
  const height = canvas.height;

  // Create selection for entire canvas
  rasterDrawState.selection = {
    x: 0,
    y: 0,
    width: width,
    height: height,
    path: [[0, 0], [width, 0], [width, height], [0, height]], // Rectangle path
    pixels: null, // No pixel array needed for rectangle
    type: 'rectangle'
  };

  drawSelectionMarquee();

  if (window.showFeedback) {
    window.showFeedback('Entire image selected', 'success');
  }
}

/**
 * Commit current selection (finalize it without clearing)
 */
function commitSelection() {
  if (!rasterDrawState.selection) return;

  // If selection was being dragged/modified, save to history
  if (rasterDrawState.selection.imageData) {
    const sel = rasterDrawState.selection;
    const ctx = rasterDrawState.ctx;
    const x = Math.floor(sel.x);
    const y = Math.floor(sel.y);
    ctx.putImageData(sel.imageData, x, y);
    saveToHistoryStack();
  }

  // Clear selection state
  rasterDrawState.selection = null;
  rasterDrawState.isInvertedSelection = false;
  rasterDrawState.selectionCommitted = true;

  // Clear overlay canvas
  if (rasterDrawState.overlayCtx) {
    rasterDrawState.overlayCtx.clearRect(0, 0, rasterDrawState.overlayCanvas.width, rasterDrawState.overlayCanvas.height);
  }
}

/**
 * Commit current selection (finalize it and clear from view)
 */
function commitSelection() {
  if (!rasterDrawState.selection) return;

  // If selection has image data (was dragged/modified), commit it to canvas
  if (rasterDrawState.selection.imageData) {
    const sel = rasterDrawState.selection;
    const ctx = rasterDrawState.ctx;
    const x = Math.floor(sel.x);
    const y = Math.floor(sel.y);
    ctx.putImageData(sel.imageData, x, y);
    saveToHistoryStack();
  }

  // Reset resize tracking
  rasterDrawState.resizeOriginalSelection = null;
  rasterDrawState.aspectRatioLocked = false;
  rasterDrawState.originalAspectRatio = 1;

  // Clear stored image data
  if (rasterDrawState.selection) {
    rasterDrawState.selection.originalImageData = null;
  }

  // Clear selection state
  clearSelection();
}

/**
 * Clear current selection
 */
function clearSelection() {
  rasterDrawState.selection = null;
  rasterDrawState.isInvertedSelection = false;

  // Clear overlay canvas
  if (rasterDrawState.overlayCtx) {
    rasterDrawState.overlayCtx.clearRect(0, 0, rasterDrawState.overlayCanvas.width, rasterDrawState.overlayCanvas.height);
  }
}

/**
 * Draw selection preview while selecting
 */
function drawSelectionPreview(type, x1, y1, x2, y2) {
  const ctx = rasterDrawState.ctx;
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;

  if (type === 'rect') {
    const width = x2 - x1;
    const height = y2 - y1;
    ctx.strokeRect(x1, y1, width, height);
  } else if (type === 'freehand' && rasterDrawState.selection) {
    ctx.beginPath();
    const path = rasterDrawState.selection.path;
    path.forEach((point, i) => {
      if (i === 0) ctx.moveTo(point[0], point[1]);
      else ctx.lineTo(point[0], point[1]);
    });
    ctx.stroke();
  }

  ctx.setLineDash([]);
}

/**
 * Draw marching ants selection marquee
 */
function drawSelectionMarquee() {
  if (!rasterDrawState.selection) return;

  // Draw on overlay canvas, not main canvas
  const overlayCtx = rasterDrawState.overlayCtx;
  if (!overlayCtx) return;

  // Clear overlay first
  overlayCtx.clearRect(0, 0, overlayCtx.canvas.width, overlayCtx.canvas.height);

  const sel = rasterDrawState.selection;

  overlayCtx.save();

  if (sel.width !== undefined && sel.height !== undefined) {
    // Draw semi-transparent overlay to show selected area
    overlayCtx.fillStyle = 'rgba(0, 200, 255, 0.25)'; // Light blue with 25% opacity

    // For selections with pixel data (like combined magic wand), draw more detailed outline
    if (sel.pixels && sel.pixels.length > 0 && sel.path && sel.path.length > 2) {
      // Fill the path area
      overlayCtx.beginPath();
      sel.path.forEach((point, i) => {
        if (i === 0) overlayCtx.moveTo(point[0], point[1]);
        else overlayCtx.lineTo(point[0], point[1]);
      });
      overlayCtx.closePath();
      overlayCtx.fill();

      // Draw detailed pixel-based path
      overlayCtx.globalCompositeOperation = 'source-over';

      // White outer path
      overlayCtx.beginPath();
      sel.path.forEach((point, i) => {
        if (i === 0) overlayCtx.moveTo(point[0], point[1]);
        else overlayCtx.lineTo(point[0], point[1]);
      });
      overlayCtx.closePath();
      overlayCtx.setLineDash([8, 4]);
      overlayCtx.strokeStyle = '#fff';
      overlayCtx.lineWidth = 3;
      overlayCtx.stroke();

      // Black inner path
      overlayCtx.beginPath();
      sel.path.forEach((point, i) => {
        if (i === 0) overlayCtx.moveTo(point[0], point[1]);
        else overlayCtx.lineTo(point[0], point[1]);
      });
      overlayCtx.closePath();
      overlayCtx.setLineDash([8, 4]);
      overlayCtx.lineDashOffset = 6;
      overlayCtx.strokeStyle = '#000';
      overlayCtx.lineWidth = 3;
      overlayCtx.stroke();
    } else {
      // Rectangle selection - draw semi-transparent fill
      overlayCtx.fillStyle = 'rgba(0, 200, 255, 0.25)'; // Light blue with 25% opacity
      overlayCtx.fillRect(sel.x, sel.y, sel.width, sel.height);

      // Rectangle selection - draw dual border for better visibility
      // White outer border
      overlayCtx.setLineDash([8, 4]);
      overlayCtx.strokeStyle = '#fff';
      overlayCtx.lineWidth = 3;
      overlayCtx.globalCompositeOperation = 'source-over';
      overlayCtx.strokeRect(sel.x, sel.y, sel.width, sel.height);

      // Black inner border
      overlayCtx.setLineDash([8, 4]);
      overlayCtx.lineDashOffset = 6;
      overlayCtx.strokeStyle = '#000';
      overlayCtx.lineWidth = 3;
      overlayCtx.strokeRect(sel.x, sel.y, sel.width, sel.height);
    }
  } else if (sel.path && sel.path.length > 0) {
    // Freehand selection - draw semi-transparent fill
    overlayCtx.fillStyle = 'rgba(0, 200, 255, 0.25)'; // Light blue with 25% opacity
    overlayCtx.beginPath();
    sel.path.forEach((point, i) => {
      if (i === 0) overlayCtx.moveTo(point[0], point[1]);
      else overlayCtx.lineTo(point[0], point[1]);
    });
    overlayCtx.closePath();
    overlayCtx.fill();

    // Freehand selection - draw dual border
    overlayCtx.globalCompositeOperation = 'source-over';

    // White outer path
    overlayCtx.beginPath();
    sel.path.forEach((point, i) => {
      if (i === 0) overlayCtx.moveTo(point[0], point[1]);
      else overlayCtx.lineTo(point[0], point[1]);
    });
    overlayCtx.closePath();
    overlayCtx.setLineDash([8, 4]);
    overlayCtx.strokeStyle = '#fff';
    overlayCtx.lineWidth = 3;
    overlayCtx.stroke();

    // Black inner path
    overlayCtx.beginPath();
    sel.path.forEach((point, i) => {
      if (i === 0) overlayCtx.moveTo(point[0], point[1]);
      else overlayCtx.lineTo(point[0], point[1]);
    });
    overlayCtx.closePath();
    overlayCtx.setLineDash([8, 4]);
    overlayCtx.lineDashOffset = 6;
    overlayCtx.strokeStyle = '#000';
    overlayCtx.lineWidth = 3;
    overlayCtx.stroke();
  }

  overlayCtx.restore();

  // Draw resize handles for rectangular/bounded selections
  if (sel.width !== undefined && sel.height !== undefined) {
    drawResizeHandles(overlayCtx, sel);
  }
}

/**
 * Draw new selection preview (for add/remove mode)
 */
function drawNewSelectionPreview(newSel) {
  // Draw existing selection first
  if (rasterDrawState.selection) {
    drawSelectionMarquee();
  }

  // Draw new selection preview on overlay
  const overlayCtx = rasterDrawState.overlayCtx;
  if (!overlayCtx || !newSel) return;

  overlayCtx.save();
  overlayCtx.globalCompositeOperation = 'source-over';

  if (newSel.path && newSel.path.length > 1) {
    // Freehand preview - semi-transparent fill
    overlayCtx.fillStyle = 'rgba(0, 200, 255, 0.25)';
    overlayCtx.beginPath();
    newSel.path.forEach((point, i) => {
      if (i === 0) overlayCtx.moveTo(point[0], point[1]);
      else overlayCtx.lineTo(point[0], point[1]);
    });
    overlayCtx.closePath();
    overlayCtx.fill();

    // Draw border
    overlayCtx.beginPath();
    newSel.path.forEach((point, i) => {
      if (i === 0) overlayCtx.moveTo(point[0], point[1]);
      else overlayCtx.lineTo(point[0], point[1]);
    });
    overlayCtx.setLineDash([4, 4]);
    overlayCtx.strokeStyle = '#00ff00';
    overlayCtx.lineWidth = 2;
    overlayCtx.stroke();
  } else if (newSel.width !== undefined && newSel.height !== undefined) {
    // Rectangle preview - semi-transparent fill
    overlayCtx.fillStyle = 'rgba(0, 200, 255, 0.25)';
    overlayCtx.fillRect(newSel.x, newSel.y, newSel.width, newSel.height);

    // Rectangle preview - draw border
    overlayCtx.setLineDash([4, 4]);
    overlayCtx.strokeStyle = '#00ff00';
    overlayCtx.lineWidth = 2;
    overlayCtx.strokeRect(newSel.x, newSel.y, newSel.width, newSel.height);
  }

  overlayCtx.restore();
}

/**
 * Combine rectangle selection with existing selection
 */
function combineRectSelection(newRect, isSubtract) {
  const existing = rasterDrawState.selection;

  // Convert both selections to pixel arrays
  const existingPixels = selectionToPixels(existing);
  const newPixels = rectToPixels(newRect);

  // Combine or subtract
  const combinedPixels = combinePixelArrays(existingPixels, newPixels, isSubtract);

  if (combinedPixels.length === 0) {
    clearSelection();
    return;
  }

  // Calculate new bounds
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  combinedPixels.forEach(([x, y]) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });

  // Create outline path
  const pathPoints = createOutlineFromPixels(combinedPixels, minX, minY, maxX, maxY);

  // Update selection
  rasterDrawState.selection = {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    path: pathPoints,
    pixels: combinedPixels,
    type: 'combined'
  };

  // Update resize tracking
  rasterDrawState.resizeOriginalSelection = {
    width: rasterDrawState.selection.width,
    height: rasterDrawState.selection.height
  };
  rasterDrawState.originalAspectRatio = rasterDrawState.selection.width / rasterDrawState.selection.height;

  // Clear cached image data
  if (rasterDrawState.selection.originalImageData) {
    rasterDrawState.selection.originalImageData = null;
  }

  // Show feedback
  if (window.showFeedback) {
    const action = isSubtract ? 'subtracted from' : 'added to';
    window.showFeedback(`Rectangle ${action} selection (${combinedPixels.length} pixels)`, 'success');
  }
}

/**
 * Combine freehand selection with existing selection
 */
function combineFreehandSelection(newFreehand, isSubtract) {
  const existing = rasterDrawState.selection;

  // Convert both selections to pixel arrays
  const existingPixels = selectionToPixels(existing);
  const newPixels = freehandToPixels(newFreehand);

  // Combine or subtract
  const combinedPixels = combinePixelArrays(existingPixels, newPixels, isSubtract);

  if (combinedPixels.length === 0) {
    clearSelection();
    return;
  }

  // Calculate new bounds
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  combinedPixels.forEach(([x, y]) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });

  // Create outline path
  const pathPoints = createOutlineFromPixels(combinedPixels, minX, minY, maxX, maxY);

  // Update selection
  rasterDrawState.selection = {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    path: pathPoints,
    pixels: combinedPixels,
    type: 'combined'
  };

  // Update resize tracking
  rasterDrawState.resizeOriginalSelection = {
    width: rasterDrawState.selection.width,
    height: rasterDrawState.selection.height
  };
  rasterDrawState.originalAspectRatio = rasterDrawState.selection.width / rasterDrawState.selection.height;

  // Clear cached image data
  if (rasterDrawState.selection.originalImageData) {
    rasterDrawState.selection.originalImageData = null;
  }

  // Show feedback
  if (window.showFeedback) {
    const action = isSubtract ? 'subtracted from' : 'added to';
    window.showFeedback(`Freehand ${action} selection (${combinedPixels.length} pixels)`, 'success');
  }
}

/**
 * Convert any selection type to pixel array
 */
function selectionToPixels(sel) {
  if (!sel) return [];

  // Already has pixels
  if (sel.pixels && sel.pixels.length > 0) {
    return sel.pixels;
  }

  // Rectangle selection
  if (sel.width !== undefined && sel.height !== undefined && (!sel.path || sel.path.length <= 2)) {
    return rectToPixels(sel);
  }

  // Freehand selection
  if (sel.path && sel.path.length > 2) {
    return freehandToPixels(sel);
  }

  return [];
}

/**
 * Convert rectangle to pixel array
 */
function rectToPixels(rect) {
  const pixels = [];
  const x = Math.floor(rect.x);
  const y = Math.floor(rect.y);
  const w = Math.floor(rect.width);
  const h = Math.floor(rect.height);

  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      pixels.push([px, py]);
    }
  }

  return pixels;
}

/**
 * Convert freehand path to pixel array
 */
function freehandToPixels(freehand) {
  const pixels = [];
  const minX = Math.floor(freehand.x);
  const minY = Math.floor(freehand.y);
  const maxX = Math.floor(freehand.x + freehand.width);
  const maxY = Math.floor(freehand.y + freehand.height);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (isPointInPolygon(x, y, freehand.path)) {
        pixels.push([x, y]);
      }
    }
  }

  return pixels;
}

/**
 * Combine two pixel arrays (add or subtract)
 */
function combinePixelArrays(existingPixels, newPixels, isSubtract) {
  const existingSet = new Set(existingPixels.map(([x, y]) => `${x},${y}`));

  if (isSubtract) {
    // Remove newPixels from existing
    const newSet = new Set(newPixels.map(([x, y]) => `${x},${y}`));
    return existingPixels.filter(([x, y]) => !newSet.has(`${x},${y}`));
  } else {
    // Add newPixels to existing
    const combined = [...existingPixels];
    newPixels.forEach(pixel => {
      const key = `${pixel[0]},${pixel[1]}`;
      if (!existingSet.has(key)) {
        combined.push(pixel);
      }
    });
    return combined;
  }
}

/**
 * Draw resize handles on selection corners and edges
 */
function drawResizeHandles(ctx, sel) {
  const handleSize = 8;
  const handles = [
    { x: sel.x, y: sel.y, cursor: 'nw-resize', pos: 'nw' },
    { x: sel.x + sel.width, y: sel.y, cursor: 'ne-resize', pos: 'ne' },
    { x: sel.x, y: sel.y + sel.height, cursor: 'sw-resize', pos: 'sw' },
    { x: sel.x + sel.width, y: sel.y + sel.height, cursor: 'se-resize', pos: 'se' },
    { x: sel.x + sel.width / 2, y: sel.y, cursor: 'n-resize', pos: 'n' },
    { x: sel.x + sel.width / 2, y: sel.y + sel.height, cursor: 's-resize', pos: 's' },
    { x: sel.x, y: sel.y + sel.height / 2, cursor: 'w-resize', pos: 'w' },
    { x: sel.x + sel.width, y: sel.y + sel.height / 2, cursor: 'e-resize', pos: 'e' }
  ];

  handles.forEach(handle => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.fillRect(handle.x - handleSize / 2, handle.y - handleSize / 2, handleSize, handleSize);
    ctx.strokeRect(handle.x - handleSize / 2, handle.y - handleSize / 2, handleSize, handleSize);
  });
}

/**
 * Get resize handle at mouse position
 */
function getResizeHandleAtPosition(x, y) {
  if (!rasterDrawState.selection) return null;

  const sel = rasterDrawState.selection;
  if (sel.width === undefined || sel.height === undefined) return null;

  const handleSize = 16; // Larger hit area for easier grabbing
  const handles = [
    { x: sel.x, y: sel.y, pos: 'nw' },
    { x: sel.x + sel.width, y: sel.y, pos: 'ne' },
    { x: sel.x, y: sel.y + sel.height, pos: 'sw' },
    { x: sel.x + sel.width, y: sel.y + sel.height, pos: 'se' },
    { x: sel.x + sel.width / 2, y: sel.y, pos: 'n' },
    { x: sel.x + sel.width / 2, y: sel.y + sel.height, pos: 's' },
    { x: sel.x, y: sel.y + sel.height / 2, pos: 'w' },
    { x: sel.x + sel.width, y: sel.y + sel.height / 2, pos: 'e' }
  ];

  for (const handle of handles) {
    const dx = x - handle.x;
    const dy = y - handle.y;
    if (Math.abs(dx) < handleSize && Math.abs(dy) < handleSize) {
      return handle.pos;
    }
  }

  return null;
}

/**
 * Magic wand selection
 */
function magicWandSelect(startX, startY, ctrlKey = false) {
  console.log('magicWandSelect called:', { startX, startY, ctrlKey, hasExistingSelection: !!rasterDrawState.selection });

  const ctx = rasterDrawState.ctx;
  const imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const pixels = imageData.data;
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;

  startX = Math.floor(startX);
  startY = Math.floor(startY);

  const targetColor = getPixelColor(pixels, startX, startY, width);

  if (targetColor[3] === 0) {
    if (window.showFeedback) {
      window.showFeedback('Cannot select transparent area', 'warning');
    }
    return;
  }

  const visited = new Uint8Array(width * height);
  const stack = [[startX, startY]];
  const tolerance = rasterDrawState.magicWandSensitivity; // Use magic wand sensitivity
  const selectedPixels = [];
  let minX = width, minY = height, maxX = 0, maxY = 0;

  while (stack.length > 0) {
    const [x, y] = stack.pop();

    if (x < 0 || x >= width || y < 0 || y >= height) continue;

    const index = y * width + x;
    if (visited[index]) continue;

    const currentColor = getPixelColor(pixels, x, y, width);

    if (colorsSimilar(currentColor, targetColor, tolerance)) {
      visited[index] = 1;
      selectedPixels.push([x, y]);

      // Track bounds
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);

      stack.push([x + 1, y]);
      stack.push([x - 1, y]);
      stack.push([x, y + 1]);
      stack.push([x, y - 1]);
    }
  }

  if (selectedPixels.length > 0) {
    // Create a path by finding the outline of selected pixels
    const pathPoints = createOutlineFromPixels(selectedPixels, minX, minY, maxX, maxY);

    // If Ctrl is held and there's an existing selection, add or remove
    if (ctrlKey && rasterDrawState.selection && rasterDrawState.selection.pixels) {
      const existingPixels = rasterDrawState.selection.pixels;
      const existingSet = new Set(existingPixels.map(([x, y]) => `${x},${y}`));

      // Check if clicking on already selected area - if so, remove (deselect)
      const clickedKey = `${startX},${startY}`;
      const isRemoving = existingSet.has(clickedKey);

      let combinedPixels;
      if (isRemoving) {
        // Remove these pixels from selection
        const selectedSet = new Set(selectedPixels.map(([x, y]) => `${x},${y}`));
        combinedPixels = existingPixels.filter(([x, y]) => {
          const key = `${x},${y}`;
          return !selectedSet.has(key);
        });
      } else {
        // Add new pixels to selection
        combinedPixels = [...existingPixels];
        selectedPixels.forEach(pixel => {
          const key = `${pixel[0]},${pixel[1]}`;
          if (!existingSet.has(key)) {
            combinedPixels.push(pixel);
          }
        });
      }

      if (combinedPixels.length === 0) {
        clearSelection();
        return;
      }

      // Recalculate bounds with new combined pixels
      let newMinX = width, newMinY = height, newMaxX = 0, newMaxY = 0;
      combinedPixels.forEach(([x, y]) => {
        newMinX = Math.min(newMinX, x);
        newMinY = Math.min(newMinY, y);
        newMaxX = Math.max(newMaxX, x);
        newMaxY = Math.max(newMaxY, y);
      });

      // Create new arrays instead of modifying existing ones
      const newPathPoints = createOutlineFromPixels(combinedPixels, newMinX, newMinY, newMaxX, newMaxY);

      // Update selection with new data
      rasterDrawState.selection = {
        x: newMinX,
        y: newMinY,
        width: newMaxX - newMinX + 1,
        height: newMaxY - newMinY + 1,
        path: newPathPoints.length > 0 ? newPathPoints : null,
        pixels: combinedPixels,
        type: 'magic-wand'
      };

      // Update resize tracking for combined selection
      rasterDrawState.resizeOriginalSelection = {
        width: rasterDrawState.selection.width,
        height: rasterDrawState.selection.height
      };
      rasterDrawState.originalAspectRatio = rasterDrawState.selection.width / rasterDrawState.selection.height;

      // Clear any cached image data since selection changed
      if (rasterDrawState.selection.originalImageData) {
        rasterDrawState.selection.originalImageData = null;
      }

      drawSelectionMarquee();

      if (window.showFeedback) {
        const action = isRemoving ? 'removed from' : 'added to';
        window.showFeedback(`${selectedPixels.length} pixels ${action} selection`, 'success');
      }
      return;
    }

    rasterDrawState.selection = {
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
      path: pathPoints.length > 0 ? pathPoints : null,
      pixels: selectedPixels,
      type: 'magic-wand'
    };

    // Initialize resize tracking
    rasterDrawState.resizeOriginalSelection = {
      width: rasterDrawState.selection.width,
      height: rasterDrawState.selection.height
    };
    rasterDrawState.originalAspectRatio = rasterDrawState.selection.width / rasterDrawState.selection.height;

    drawSelectionMarquee();

    if (window.showFeedback) {
      window.showFeedback(`Selected ${selectedPixels.length} pixels (tolerance: ${tolerance})`, 'success');
    }
  }
}

/**
 * Magic wand drag selection
 * Left-to-right: select everything inside the drag area
 * Right-to-left: select each color touched during drag
 */
function magicWandDragSelect(startX, startY, endX, endY, direction) {
  const ctx = rasterDrawState.ctx;
  const imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const pixels = imageData.data;
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const tolerance = rasterDrawState.magicWandSensitivity;

  // Define drag area bounds
  const minX = Math.floor(Math.min(startX, endX));
  const maxX = Math.floor(Math.max(startX, endX));
  const minY = Math.floor(Math.min(startY, endY));
  const maxY = Math.floor(Math.max(startY, endY));

  const selectedPixels = [];
  let boundsMinX = width, boundsMinY = height, boundsMaxX = 0, boundsMaxY = 0;

  if (direction === 'right') {
    // Left-to-right: Select connected regions within the drag area
    // Use flood fill from multiple seed points within the drag area
    const visited = new Uint8Array(width * height);

    // Sample seed points in a grid pattern within the drag area
    const sampleStep = Math.max(1, Math.floor(Math.min(maxX - minX, maxY - minY) / 10));

    for (let sy = minY; sy <= maxY; sy += sampleStep) {
      for (let sx = minX; sx <= maxX; sx += sampleStep) {
        if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
          const seedColor = getPixelColor(pixels, sx, sy, width);

          // Skip transparent pixels
          if (seedColor[3] === 0) continue;

          // Skip if already visited
          const seedIndex = sy * width + sx;
          if (visited[seedIndex]) continue;

          // Flood fill from this seed point
          const stack = [[sx, sy]];
          const regionColor = seedColor;

          while (stack.length > 0) {
            const [x, y] = stack.pop();

            if (x < 0 || x >= width || y < 0 || y >= height) continue;

            const index = y * width + x;
            if (visited[index]) continue;

            const currentColor = getPixelColor(pixels, x, y, width);

            // Check if color is similar and pixel is within drag bounds
            if (colorsSimilar(currentColor, regionColor, tolerance) &&
              x >= minX && x <= maxX && y >= minY && y <= maxY) {
              visited[index] = 1;
              selectedPixels.push([x, y]);
              boundsMinX = Math.min(boundsMinX, x);
              boundsMinY = Math.min(boundsMinY, y);
              boundsMaxX = Math.max(boundsMaxX, x);
              boundsMaxY = Math.max(boundsMaxY, y);

              // Add neighbors to stack
              stack.push([x + 1, y]);
              stack.push([x - 1, y]);
              stack.push([x, y + 1]);
              stack.push([x, y - 1]);
            }
          }
        }
      }
    }
  } else {
    // Right-to-left: Select each unique color touched along the drag path
    const touchedColors = [];
    const visited = new Uint8Array(width * height);

    // Sample points along the drag path
    const dist = Math.sqrt((endX - startX) ** 2 + (endY - startY) ** 2);
    const steps = Math.ceil(dist);

    for (let i = 0; i <= steps; i++) {
      const t = steps > 0 ? i / steps : 0;
      const x = Math.floor(startX + (endX - startX) * t);
      const y = Math.floor(startY + (endY - startY) * t);

      if (x >= 0 && x < width && y >= 0 && y < height) {
        const color = getPixelColor(pixels, x, y, width);
        if (color[3] > 0) {
          // Check if this color is new
          const isNewColor = !touchedColors.some(tc =>
            colorsSimilar(tc, color, 0) // Exact match for color collection
          );

          if (isNewColor) {
            touchedColors.push(color);
          }
        }
      }
    }

    // Now select all pixels matching any of the touched colors
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const color = getPixelColor(pixels, x, y, width);

        // Check if pixel matches any touched color
        if (touchedColors.some(tc => colorsSimilar(color, tc, tolerance))) {
          const index = y * width + x;
          if (!visited[index]) {
            visited[index] = 1;
            selectedPixels.push([x, y]);
            boundsMinX = Math.min(boundsMinX, x);
            boundsMinY = Math.min(boundsMinY, y);
            boundsMaxX = Math.max(boundsMaxX, x);
            boundsMaxY = Math.max(boundsMaxY, y);
          }
        }
      }
    }
  }

  if (selectedPixels.length > 0) {
    const pathPoints = createOutlineFromPixels(selectedPixels, boundsMinX, boundsMinY, boundsMaxX, boundsMaxY);

    rasterDrawState.selection = {
      x: boundsMinX,
      y: boundsMinY,
      width: boundsMaxX - boundsMinX + 1,
      height: boundsMaxY - boundsMinY + 1,
      path: pathPoints.length > 0 ? pathPoints : null,
      pixels: selectedPixels,
      type: 'magic-wand'
    };

    drawSelectionMarquee();

    if (window.showFeedback) {
      const mode = direction === 'right' ? 'area' : 'touched colors';
      window.showFeedback(`Selected ${selectedPixels.length} pixels (${mode})`, 'success');
    }
  } else {
    if (window.showFeedback) {
      window.showFeedback('No pixels selected in drag area', 'warning');
    }
  }
}

/**
 * Create outline path from selected pixels for proper masking
 */
function createOutlineFromPixels(pixels, minX, minY, maxX, maxY) {
  // Create a bitmap of selected pixels
  const width = maxX - minX + 3; // Add padding for border detection
  const height = maxY - minY + 3;
  const bitmap = new Uint8Array(width * height);

  pixels.forEach(([x, y]) => {
    const localX = x - minX + 1; // Offset by 1 for padding
    const localY = y - minY + 1;
    if (localX >= 0 && localX < width && localY >= 0 && localY < height) {
      bitmap[localY * width + localX] = 1;
    }
  });

  // Moore-Neighbor tracing to find outer contour
  // Find starting point (leftmost-topmost edge pixel)
  let startX = -1, startY = -1;
  outerLoop: for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (bitmap[y * width + x] === 1) {
        startX = x;
        startY = y;
        break outerLoop;
      }
    }
  }

  if (startX === -1) return []; // No pixels found

  const contour = [];
  let x = startX, y = startY;
  let dir = 0; // Start looking left (7 o'clock)
  const dirX = [1, 1, 0, -1, -1, -1, 0, 1]; // 8-direction vectors
  const dirY = [0, -1, -1, -1, 0, 1, 1, 1];

  let iterations = 0;
  const maxIterations = width * height * 2; // Prevent infinite loops

  do {
    contour.push([minX + x - 1, minY + y - 1]); // Convert back to world coords

    // Look for next boundary pixel (clockwise from previous direction - 2)
    let foundNext = false;
    let checkDir = (dir + 6) % 8; // Start 90 degrees counter-clockwise

    for (let i = 0; i < 8; i++) {
      const nx = x + dirX[checkDir];
      const ny = y + dirY[checkDir];

      if (nx >= 0 && nx < width && ny >= 0 && ny < height && bitmap[ny * width + nx] === 1) {
        x = nx;
        y = ny;
        dir = checkDir;
        foundNext = true;
        break;
      }
      checkDir = (checkDir + 1) % 8; // Rotate clockwise
    }

    if (!foundNext) break; // No next pixel found

    iterations++;
  } while ((x !== startX || y !== startY) && iterations < maxIterations);

  // Simplify path using Douglas-Peucker algorithm for smoother outline
  return simplifyPath(contour, 1.0);
}

// Douglas-Peucker path simplification
function simplifyPath(points, tolerance) {
  if (points.length < 3) return points;

  const sqTolerance = tolerance * tolerance;

  // Find point with maximum distance from line segment
  let maxDist = 0;
  let maxIndex = 0;
  const first = points[0];
  const last = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDistanceSq(points[i], first, last);
    if (dist > maxDist) {
      maxDist = dist;
      maxIndex = i;
    }
  }

  // If max distance is greater than tolerance, recursively simplify
  if (maxDist > sqTolerance) {
    const left = simplifyPath(points.slice(0, maxIndex + 1), tolerance);
    const right = simplifyPath(points.slice(maxIndex), tolerance);
    return left.slice(0, -1).concat(right);
  }

  return [first, last];
}

function perpendicularDistanceSq(point, lineStart, lineEnd) {
  const [x, y] = point;
  const [x1, y1] = lineStart;
  const [x2, y2] = lineEnd;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;

  if (lengthSq === 0) {
    const dx0 = x - x1;
    const dy0 = y - y1;
    return dx0 * dx0 + dy0 * dy0;
  }

  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const dx0 = x - projX;
  const dy0 = y - projY;
  return dx0 * dx0 + dy0 * dy0;
}

/**
 * Invert selection
 */
function invertSelection() {
  rasterDrawState.isInvertedSelection = !rasterDrawState.isInvertedSelection;

  if (window.showFeedback) {
    const msg = rasterDrawState.isInvertedSelection ? 'Selection inverted' : 'Selection restored';
    window.showFeedback(msg, 'info');
  }

  // Redraw selection visual
  drawSelectionMarquee();
}

/**
 * Check if point is inside selection
 */
function isPointInSelection(x, y) {
  if (!rasterDrawState.selection) return false;
  const sel = rasterDrawState.selection;

  // For magic wand selections with exact pixels, check pixel array
  if (sel.pixels && sel.pixels.length > 0) {
    // Check if point is within bounding box first (quick check)
    if (x < sel.x || x > sel.x + sel.width || y < sel.y || y > sel.y + sel.height) {
      return false;
    }
    // Then check exact pixel
    const pixelKey = `${Math.floor(x)},${Math.floor(y)}`;
    return sel.pixels.some(([px, py]) => `${px},${py}` === pixelKey);
  }

  // For freehand selections, check if point is inside the path
  if (sel.path && sel.path.length > 2) {
    return isPointInPolygon(x, y, sel.path);
  }

  // For rectangular selections
  return x >= sel.x && x <= sel.x + sel.width &&
    y >= sel.y && y <= sel.y + sel.height;
}

/**
 * Check if point is inside polygon using ray casting algorithm
 */
function isPointInPolygon(x, y, path) {
  let inside = false;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const xi = path[i][0], yi = path[i][1];
    const xj = path[j][0], yj = path[j][1];

    const intersect = ((yi > y) !== (yj > y))
      && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Show context menu for selection
 */
function showSelectionContextMenu(e) {
  // Remove existing context menu
  const existingMenu = document.getElementById('selection-context-menu');
  if (existingMenu) existingMenu.remove();

  const menu = document.createElement('div');
  menu.id = 'selection-context-menu';

  // Calculate smart positioning to keep menu on screen
  const menuMaxHeight = 500;
  const menuWidth = 240;
  const viewportHeight = window.innerHeight;
  const viewportWidth = window.innerWidth;

  let menuX = e.clientX;
  let menuY = e.clientY;

  // Adjust horizontal position if too close to right edge
  if (menuX + menuWidth > viewportWidth - 10) {
    menuX = viewportWidth - menuWidth - 10;
  }

  // Adjust vertical position if too close to bottom
  if (menuY + menuMaxHeight > viewportHeight - 10) {
    // Position above cursor if not enough space below
    menuY = Math.max(10, viewportHeight - menuMaxHeight - 10);
  }

  menu.style.cssText = `
    position: fixed;
    left: ${menuX}px;
    top: ${menuY}px;
    background: #1e293b;
    border: 1px solid #475569;
    border-radius: 8px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    padding: 0;
    z-index: 10000;
    min-width: ${menuWidth}px;
    max-width: ${menuWidth}px;
    max-height: ${menuMaxHeight}px;
    overflow-y: auto;
    overflow-x: hidden;
    font-family: 'Segoe UI', sans-serif;
  `;

  // Add custom scrollbar styling
  const style = document.createElement('style');
  style.textContent = `
    #selection-context-menu::-webkit-scrollbar {
      width: 8px;
    }
    #selection-context-menu::-webkit-scrollbar-track {
      background: #0f172a;
      border-radius: 4px;
    }
    #selection-context-menu::-webkit-scrollbar-thumb {
      background: #475569;
      border-radius: 4px;
    }
    #selection-context-menu::-webkit-scrollbar-thumb:hover {
      background: #64748b;
    }
  `;
  document.head.appendChild(style);

  // Create menu content wrapper
  const menuContent = document.createElement('div');
  menuContent.style.cssText = 'padding: 8px 0;';

  // Prevent menu from closing when clicking inside it
  menuContent.addEventListener('click', (event) => {
    event.stopPropagation();
  });

  // Add size controls if selection exists
  if (rasterDrawState.selection) {
    const sel = rasterDrawState.selection;
    const sizeSection = document.createElement('div');
    sizeSection.style.cssText = 'padding: 8px 12px; border-bottom: 1px solid #475569; margin-bottom: 4px;';

    // Title
    const title = document.createElement('div');
    title.textContent = '📏 Selection Size';
    title.style.cssText = 'color: #94a3b8; font-size: 11px; margin-bottom: 8px; font-weight: 600;';
    sizeSection.appendChild(title);

    // Width input
    const widthRow = createSizeInput('W:', Math.round(sel.width), 'px', (value) => {
      resizeSelectionTo(value, null, null);
    });
    sizeSection.appendChild(widthRow);

    // Height input
    const heightRow = createSizeInput('H:', Math.round(sel.height), 'px', (value) => {
      resizeSelectionTo(null, value, null);
    });
    sizeSection.appendChild(heightRow);

    // Scale input - store original dimensions if not set
    if (!rasterDrawState.resizeOriginalSelection) {
      rasterDrawState.resizeOriginalSelection = {
        width: sel.width,
        height: sel.height
      };
    }
    const originalWidth = rasterDrawState.resizeOriginalSelection.width;
    const currentScale = Math.round((sel.width / originalWidth) * 100);

    const scaleRow = createSizeInput('Scale:', currentScale, '%', (value) => {
      const scale = value / 100;
      const newWidth = Math.round(originalWidth * scale);
      const newHeight = rasterDrawState.aspectRatioLocked
        ? Math.round(newWidth / rasterDrawState.originalAspectRatio)
        : Math.round(rasterDrawState.resizeOriginalSelection.height * scale);
      resizeSelectionTo(newWidth, newHeight, null);
    });
    sizeSection.appendChild(scaleRow);

    // Aspect ratio lock button
    const lockRow = document.createElement('div');
    lockRow.style.cssText = 'display: flex; align-items: center; gap: 6px; margin-top: 8px; padding-top: 8px; border-top: 1px solid #475569;';

    const lockBtn = document.createElement('button');
    lockBtn.textContent = rasterDrawState.aspectRatioLocked ? '🔒 Locked' : '🔓 Unlocked';
    lockBtn.style.cssText = `
      background: ${rasterDrawState.aspectRatioLocked ? '#3b82f6' : '#475569'};
      border: 1px solid ${rasterDrawState.aspectRatioLocked ? '#2563eb' : '#64748b'};
      border-radius: 4px;
      color: #e2e8f0;
      padding: 6px 12px;
      font-size: 11px;
      cursor: pointer;
      flex: 1;
      transition: all 0.2s;
    `;

    lockBtn.onclick = (e) => {
      e.stopPropagation();
      rasterDrawState.aspectRatioLocked = !rasterDrawState.aspectRatioLocked;
      lockBtn.textContent = rasterDrawState.aspectRatioLocked ? '🔒 Locked' : '🔓 Unlocked';
      lockBtn.style.background = rasterDrawState.aspectRatioLocked ? '#3b82f6' : '#475569';
      lockBtn.style.borderColor = rasterDrawState.aspectRatioLocked ? '#2563eb' : '#64748b';

      // Store current aspect ratio when locking
      if (rasterDrawState.aspectRatioLocked && rasterDrawState.selection) {
        rasterDrawState.originalAspectRatio = rasterDrawState.selection.width / rasterDrawState.selection.height;
      }
    };

    const lockLabel = document.createElement('span');
    lockLabel.textContent = 'Aspect Ratio';
    lockLabel.style.cssText = 'color: #94a3b8; font-size: 11px;';

    lockRow.appendChild(lockBtn);
    lockRow.appendChild(lockLabel);
    sizeSection.appendChild(lockRow);

    menuContent.appendChild(sizeSection);

    // Store references for live updates
    rasterDrawState.contextMenuInputs = {
      width: widthRow.querySelector('input'),
      height: heightRow.querySelector('input'),
      scale: scaleRow.querySelector('input'),
      originalWidth: originalWidth
    };

    // Store original aspect ratio if not already set
    if (!rasterDrawState.originalAspectRatio || rasterDrawState.originalAspectRatio === 1) {
      rasterDrawState.originalAspectRatio = sel.width / sel.height;
    }
  }

  const menuItems = [
    { label: '➕ Add to Selection', action: 'add', disabled: false },
    { label: '➖ Subtract from Selection', action: 'subtract', disabled: false },
    { label: '---', action: 'separator' },
    { label: '✂️ Cut', action: 'cut', disabled: false },
    { label: '📋 Copy', action: 'copy', disabled: false },
    { label: '📄 Paste', action: 'paste', disabled: !rasterDrawState.clipboard },
    { label: '---', action: 'separator' },
    { label: '🗑️ Delete Selection', action: 'delete', disabled: false },
    { label: '❌ Clear Selection', action: 'clear', disabled: false }
  ];

  menuItems.forEach(item => {
    if (item.action === 'separator') {
      const sep = document.createElement('div');
      sep.style.cssText = 'height: 1px; background: #475569; margin: 4px 8px;';
      menuContent.appendChild(sep);
    } else {
      const btn = document.createElement('div');
      btn.textContent = item.label;
      btn.style.cssText = `
        padding: 8px 16px;
        cursor: ${item.disabled ? 'not-allowed' : 'pointer'};
        opacity: ${item.disabled ? '0.4' : '1'};
        font-size: 13px;
        color: ${item.disabled ? '#94a3b8' : '#e2e8f0'};
        transition: background 0.2s;
      `;

      if (!item.disabled) {
        btn.onmouseover = () => btn.style.background = '#334155';
        btn.onmouseout = () => btn.style.background = 'transparent';
        btn.onclick = () => {
          handleContextMenuAction(item.action);
          menu.remove();
        };
      }

      menuContent.appendChild(btn);
    }
  });

  // Add menuContent to menu
  menu.appendChild(menuContent);

  document.body.appendChild(menu);

  // Close menu on click outside (but not when clicking inside menu)
  setTimeout(() => {
    const closeHandler = (event) => {
      if (!menu.contains(event.target)) {
        menu.remove();
        document.removeEventListener('click', closeHandler);
      }
    };
    document.addEventListener('click', closeHandler);
  }, 100);
}

/**
 * Create size input row for context menu
 */
function createSizeInput(label, value, unit, onChange) {
  const row = document.createElement('div');
  row.style.cssText = 'display: flex; align-items: center; gap: 6px; margin-bottom: 6px;';

  const labelEl = document.createElement('span');
  labelEl.textContent = label;
  labelEl.style.cssText = 'color: #e2e8f0; font-size: 12px; min-width: 45px;';

  const input = document.createElement('input');
  input.type = 'number';
  input.value = value;
  input.min = '1';
  input.style.cssText = `
    background: #0f172a;
    border: 1px solid #475569;
    border-radius: 4px;
    color: #e2e8f0;
    padding: 4px 8px;
    font-size: 12px;
    width: 70px;
    outline: none;
  `;

  input.addEventListener('focus', () => {
    input.style.borderColor = '#3b82f6';
  });

  input.addEventListener('blur', () => {
    input.style.borderColor = '#475569';
  });

  input.addEventListener('change', () => {
    const val = parseFloat(input.value);
    if (!isNaN(val) && val > 0) {
      onChange(val);
    }
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const val = parseFloat(input.value);
      if (!isNaN(val) && val > 0) {
        onChange(val);
      }
      input.blur();
    }
    e.stopPropagation(); // Prevent keyboard shortcuts while typing
  });

  const unitEl = document.createElement('span');
  unitEl.textContent = unit;
  unitEl.style.cssText = 'color: #94a3b8; font-size: 11px;';

  row.appendChild(labelEl);
  row.appendChild(input);
  row.appendChild(unitEl);

  return row;
}

/**
 * Resize selection to specific dimensions or scale
 */
function resizeSelectionTo(newWidth, newHeight, scale) {
  if (!rasterDrawState.selection) return;

  const sel = rasterDrawState.selection;
  const currentWidth = sel.width;
  const currentHeight = sel.height;

  let targetWidth = currentWidth;
  let targetHeight = currentHeight;

  if (scale !== null) {
    // Scale both dimensions
    targetWidth = Math.round(currentWidth * scale);
    targetHeight = Math.round(currentHeight * scale);
  } else {
    // Set specific dimensions with aspect ratio lock
    if (rasterDrawState.aspectRatioLocked && rasterDrawState.originalAspectRatio) {
      if (newWidth !== null && newHeight === null) {
        // Width changed, adjust height
        targetWidth = Math.round(newWidth);
        targetHeight = Math.round(targetWidth / rasterDrawState.originalAspectRatio);
      } else if (newHeight !== null && newWidth === null) {
        // Height changed, adjust width
        targetHeight = Math.round(newHeight);
        targetWidth = Math.round(targetHeight * rasterDrawState.originalAspectRatio);
      } else if (newWidth !== null && newHeight !== null) {
        // Both provided (from drag), use width as primary
        targetWidth = Math.round(newWidth);
        targetHeight = Math.round(newHeight);
      }
    } else {
      // No lock, set dimensions independently
      if (newWidth !== null) targetWidth = Math.round(newWidth);
      if (newHeight !== null) targetHeight = Math.round(newHeight);
    }
  }  // Ensure minimum size
  targetWidth = Math.max(1, targetWidth);
  targetHeight = Math.max(1, targetHeight);

  // If dimensions actually changed, scale the content
  if (targetWidth !== currentWidth || targetHeight !== currentHeight) {
    const ctx = rasterDrawState.ctx;

    // Store or retrieve the original image data of the selection
    if (!sel.originalImageData) {
      // First resize - capture the original content
      const x = Math.floor(sel.x);
      const y = Math.floor(sel.y);
      const w = Math.floor(currentWidth);
      const h = Math.floor(currentHeight);
      sel.originalImageData = ctx.getImageData(x, y, w, h);
      sel.originalWidth = currentWidth;
      sel.originalHeight = currentHeight;
      sel.originalX = sel.x;
      sel.originalY = sel.y;
    }

    // Create temporary canvas for scaling
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = Math.floor(sel.originalWidth);
    tempCanvas.height = Math.floor(sel.originalHeight);
    const tempCtx = tempCanvas.getContext('2d');

    // Put original image data on temp canvas
    tempCtx.putImageData(sel.originalImageData, 0, 0);

    // Clear BOTH old and new areas to prevent ghost images
    // Clear original area
    ctx.clearRect(Math.floor(sel.originalX || sel.x), Math.floor(sel.originalY || sel.y),
      Math.ceil(sel.originalWidth), Math.ceil(sel.originalHeight));
    // Clear current area (in case it moved)
    ctx.clearRect(Math.floor(sel.x), Math.floor(sel.y), Math.ceil(currentWidth), Math.ceil(currentHeight));    // Draw scaled version back to main canvas
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tempCanvas,
      0, 0, tempCanvas.width, tempCanvas.height,
      Math.floor(sel.x), Math.floor(sel.y), Math.floor(targetWidth), Math.floor(targetHeight)
    );
  }

  // Update selection bounds
  sel.width = targetWidth;
  sel.height = targetHeight;

  // For pixel-based selections, scale the pixel coordinates
  if (sel.pixels && sel.pixels.length > 0) {
    const scaleX = targetWidth / currentWidth;
    const scaleY = targetHeight / currentHeight;

    sel.pixels = sel.pixels.map(([x, y]) => [
      Math.round(sel.x + (x - sel.x) * scaleX),
      Math.round(sel.y + (y - sel.y) * scaleY)
    ]);

    // Recreate path from scaled pixels
    if (sel.pixels.length > 0) {
      const minX = Math.min(...sel.pixels.map(p => p[0]));
      const minY = Math.min(...sel.pixels.map(p => p[1]));
      const maxX = Math.max(...sel.pixels.map(p => p[0]));
      const maxY = Math.max(...sel.pixels.map(p => p[1]));
      sel.path = createOutlineFromPixels(sel.pixels, minX, minY, maxX, maxY);
    }
  } else if (sel.path && sel.path.length > 0) {
    // Scale path points
    const scaleX = targetWidth / currentWidth;
    const scaleY = targetHeight / currentHeight;

    sel.path = sel.path.map(([x, y]) => [
      sel.x + (x - sel.x) * scaleX,
      sel.y + (y - sel.y) * scaleY
    ]);
  }

  // Redraw selection
  drawSelectionMarquee();

  // Update context menu inputs if they exist
  updateContextMenuInputs();

  if (window.showFeedback) {
    window.showFeedback(`Selection resized to ${targetWidth}×${targetHeight}px`, 'info');
  }
}

/**
 * Update context menu input values
 */
function updateContextMenuInputs() {
  if (!rasterDrawState.contextMenuInputs || !rasterDrawState.selection) return;

  const sel = rasterDrawState.selection;
  const inputs = rasterDrawState.contextMenuInputs;

  if (inputs.width) inputs.width.value = Math.round(sel.width);
  if (inputs.height) inputs.height.value = Math.round(sel.height);

  // Update scale percentage relative to original
  if (inputs.scale && inputs.originalWidth) {
    const currentScale = Math.round((sel.width / inputs.originalWidth) * 100);
    inputs.scale.value = currentScale;
  }
}/**
 * Handle context menu actions
 */
function handleContextMenuAction(action) {
  switch (action) {
    case 'add':
      rasterDrawState.selectionMode = 'add';
      window.showFeedback('Add mode: Next magic wand click will add to selection', 'info');
      break;
    case 'subtract':
      rasterDrawState.selectionMode = 'subtract';
      window.showFeedback('Subtract mode: Next magic wand click will remove from selection', 'info');
      break;
    case 'cut':
      copySelection();
      deleteSelection();
      break;
    case 'copy':
      copySelection();
      break;
    case 'paste':
      pasteSelection();
      break;
    case 'delete':
      deleteSelection();
      break;
    case 'clear':
      clearSelection();
      break;
  }
}

/**
 * Copy selection to clipboard
 */
function copySelection() {
  if (!rasterDrawState.selection) return;

  const sel = rasterDrawState.selection;
  const ctx = rasterDrawState.ctx;

  // Ensure coordinates are integers
  const x = Math.floor(sel.x);
  const y = Math.floor(sel.y);
  const width = Math.floor(sel.width);
  const height = Math.floor(sel.height);

  const imageData = ctx.getImageData(x, y, width, height);

  // For freehand/magic wand selections, mask pixels outside the selection
  if (sel.pixels && sel.pixels.length > 0) {
    // Magic wand: use pixel array for exact masking (more accurate than path)
    const data = imageData.data;
    const pixelSet = new Set(sel.pixels.map(([px, py]) => `${px},${py}`));

    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const worldX = x + px;
        const worldY = y + py;

        // Check if this pixel was selected
        if (!pixelSet.has(`${worldX},${worldY}`)) {
          // Make pixel transparent if not in selection
          const idx = (py * width + px) * 4;
          data[idx + 3] = 0; // Set alpha to 0
        }
      }
    }
  } else if (sel.path && sel.path.length > 2) {
    // Freehand: use path polygon test
    const data = imageData.data;
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const worldX = x + px;
        const worldY = y + py;

        // Check if this pixel is inside the selection path
        if (!isPointInPolygon(worldX, worldY, sel.path)) {
          // Make pixel transparent if outside selection
          const idx = (py * width + px) * 4;
          data[idx + 3] = 0; // Set alpha to 0
        }
      }
    }
  }

  rasterDrawState.clipboard = {
    imageData: imageData,
    width: sel.width,
    height: sel.height,
    hasMask: sel.path && sel.path.length > 2 // Remember if this has transparency mask
  };

  if (window.showFeedback) {
    window.showFeedback('Selection copied to clipboard', 'success');
  }
}

/**
 * Paste selection from clipboard
 */
function pasteSelection() {
  if (!rasterDrawState.clipboard) return;

  const clip = rasterDrawState.clipboard;
  const ctx = rasterDrawState.ctx;

  // Paste at center of canvas or offset from original
  const pasteX = Math.floor(rasterDrawState.selection ? rasterDrawState.selection.x + 20 : 50);
  const pasteY = Math.floor(rasterDrawState.selection ? rasterDrawState.selection.y + 20 : 50);

  // Actually draw the image data onto the canvas
  ctx.putImageData(clip.imageData, pasteX, pasteY);

  // Save the state immediately so the paste is permanent
  saveToHistoryStack();

  // Create selection at paste location so user can reposition/resize it
  rasterDrawState.selection = {
    x: pasteX,
    y: pasteY,
    width: clip.width,
    height: clip.height,
    path: [[pasteX, pasteY], [pasteX + clip.width, pasteY],
    [pasteX + clip.width, pasteY + clip.height], [pasteX, pasteY + clip.height]]
  };

  // Initialize resize tracking for this new selection
  if (!rasterDrawState.resizeOriginalSelection) {
    rasterDrawState.resizeOriginalSelection = {
      width: clip.width,
      height: clip.height
    };
  }
  rasterDrawState.originalAspectRatio = clip.width / clip.height;

  // Draw marquee around pasted content
  drawSelectionMarquee();

  if (window.showFeedback) {
    window.showFeedback('Selection pasted - click outside to commit', 'success');
  }
}

/**
 * Delete selection content
 */
function deleteSelection() {
  if (!rasterDrawState.selection) return;

  const sel = rasterDrawState.selection;
  const ctx = rasterDrawState.ctx;

  // Clear the selected area (ensure integer coords)
  const x = Math.floor(sel.x);
  const y = Math.floor(sel.y);
  const width = Math.floor(sel.width);
  const height = Math.floor(sel.height);
  ctx.clearRect(x, y, width, height);

  clearSelection();
  saveToHistoryStack();

  if (window.showFeedback) {
    window.showFeedback('Selection deleted', 'success');
  }
}

/**
 * Get composite image with raster drawings applied
 * Returns a data URL of the base image + all drawings
 */
function getRasterCompositeImage() {
  const viewerImage = document.getElementById('viewerImage');
  const canvas = document.getElementById('rasterDrawCanvas');

  if (!viewerImage || !canvas || !rasterDrawState.isActive) {
    return null;
  }

  // Create temporary canvas for compositing
  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = viewerImage.naturalWidth;
  compositeCanvas.height = viewerImage.naturalHeight;
  const ctx = compositeCanvas.getContext('2d');

  // Draw base image
  ctx.drawImage(viewerImage, 0, 0);

  // Draw raster canvas on top
  ctx.drawImage(canvas, 0, 0);

  // Return as data URL
  return compositeCanvas.toDataURL('image/png');
}

/**
 * Get composite image of SVG + raster draw canvas
 * Used when raster draw tool is used on SVG images
 */
async function getSvgRasterCompositeImage() {
  const canvas = document.getElementById('rasterDrawCanvas');
  const wrapper = document.getElementById('image-content-wrapper');
  const svgElement = wrapper?.querySelector('svg');

  if (!canvas || !svgElement || !rasterDrawState.isActive) {
    return null;
  }

  try {
    // Temporarily reset transform for clean export
    const originalTransform = wrapper.style.transform;
    wrapper.style.transform = 'translate(0px, 0px) scale(1)';

    // Serialize SVG to data URL
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgElement);
    const svgDataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgString)))}`;

    // Restore transform
    wrapper.style.transform = originalTransform;

    // Create composite canvas
    const compositeCanvas = document.createElement('canvas');
    const svgWidth = svgElement.viewBox?.baseVal?.width || svgElement.width?.baseVal?.value || 800;
    const svgHeight = svgElement.viewBox?.baseVal?.height || svgElement.height?.baseVal?.value || 600;

    compositeCanvas.width = svgWidth;
    compositeCanvas.height = svgHeight;
    const ctx = compositeCanvas.getContext('2d');

    // Load and draw SVG as image
    const svgImage = new Image();
    await new Promise((resolve, reject) => {
      svgImage.onload = resolve;
      svgImage.onerror = reject;
      svgImage.src = svgDataUrl;
    });

    ctx.drawImage(svgImage, 0, 0, svgWidth, svgHeight);

    // Draw raster canvas on top
    ctx.drawImage(canvas, 0, 0, svgWidth, svgHeight);

    return compositeCanvas.toDataURL('image/png');
  } catch (error) {
    console.error('Error creating SVG+raster composite:', error);
    return null;
  }
}

// Export functions
if (typeof window !== 'undefined') {
  window.setupRasterDrawTool = setupRasterDrawTool;
  window.deactivateRasterDrawTool = deactivateRasterDrawTool;
  window.resetRasterDrawTool = resetRasterDrawTool;
  window.clearSelection = clearSelection;
  window.invertSelection = invertSelection;
  window.getRasterCompositeImage = getRasterCompositeImage;
  window.getSvgRasterCompositeImage = getSvgRasterCompositeImage;
}
