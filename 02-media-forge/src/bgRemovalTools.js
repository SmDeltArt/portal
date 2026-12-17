// Background Removal Tools: Color Picker and Draw-to-Erase
// This module adds advanced background removal capabilities to the viewer

export function initBackgroundRemovalTools(viewerState) {
  // ============================================================================
  // COLOR PICKER TOOL
  // ============================================================================

  const bgColorPickerCheckbox = document.getElementById('bgColorPickerMode');
  const vecColorPickerCheckbox = document.getElementById('vecColorPickerMode');
  const pickedColorsDisplay = document.getElementById('pickedColorsDisplay');
  const vecPickedColorsDisplay = document.getElementById('vecPickedColorsDisplay');
  const pickedColorsList = document.getElementById('pickedColorsList');
  const vecPickedColorsList = document.getElementById('vecPickedColorsList');
  const clearPickedColors = document.getElementById('clearPickedColors');
  const vecClearPickedColors = document.getElementById('vecClearPickedColors');

  const bgRemovalToleranceSlider = document.getElementById('bgRemovalTolerance');
  const bgRemovalToleranceValue = document.getElementById('bgRemovalToleranceValue');

  // Update tolerance display for Remove Background tool
  if (bgRemovalToleranceSlider && bgRemovalToleranceValue) {
    bgRemovalToleranceSlider.oninput = () => {
      bgRemovalToleranceValue.textContent = bgRemovalToleranceSlider.value;
    };
  }

  // Toggle color picker mode for Remove Background
  if (bgColorPickerCheckbox) {
    bgColorPickerCheckbox.addEventListener('change', (e) => {
      // Prevent enabling on SVG images
      if (e.target.checked && viewerState.isSvg) {
        e.target.checked = false;
        if (window.showFeedback) {
          window.showFeedback('Color picking only works with raster images', 'warning');
        }
        return;
      }

      viewerState.colorPickerMode = e.target.checked;
      updateImageCursor();

      if (e.target.checked && window.showFeedback) {
        window.showFeedback('Click on the image to pick background colors', 'info');
      }
    });
  }

  // Toggle color picker mode for Vectorization
  if (vecColorPickerCheckbox) {
    vecColorPickerCheckbox.addEventListener('change', (e) => {
      // Prevent enabling on SVG images
      if (e.target.checked && viewerState.isSvg) {
        e.target.checked = false;
        if (window.showFeedback) {
          window.showFeedback('Color picking only works with raster images', 'warning');
        }
        return;
      }

      viewerState.colorPickerMode = e.target.checked;
      updateImageCursor();

      if (e.target.checked && window.showFeedback) {
        window.showFeedback('Click on the image to pick background colors', 'info');
      }
    });
  }

  // Clear picked colors for Remove Background
  if (clearPickedColors) {
    clearPickedColors.addEventListener('click', () => {
      viewerState.pickedColors = [];
      updatePickedColorsDisplay();
    });
  }

  // Clear picked colors for Vectorization
  if (vecClearPickedColors) {
    vecClearPickedColors.addEventListener('click', () => {
      viewerState.pickedColors = [];
      updateVecPickedColorsDisplay();
    });
  }

  // Update cursor based on mode
  function updateImageCursor() {
    const viewerImage = document.getElementById('viewerImage');
    const imageWrapper = document.getElementById('image-content-wrapper');

    if (viewerState.colorPickerMode) {
      if (viewerImage) viewerImage.style.cursor = 'crosshair';
      if (imageWrapper) imageWrapper.style.cursor = 'crosshair';
    } else if (viewerState.eraserMode) {
      if (viewerImage) viewerImage.style.cursor = 'cell';
      if (imageWrapper) imageWrapper.style.cursor = 'cell';
    } else {
      if (viewerImage) viewerImage.style.cursor = '';
      if (imageWrapper) imageWrapper.style.cursor = '';
    }
  }

  // Handle image click for color picking
  function handleColorPick(event) {
    if (!viewerState.colorPickerMode) return;

    event.preventDefault();
    event.stopPropagation();

    const viewerImage = document.getElementById('viewerImage');
    if (!viewerImage || viewerState.isSvg) {
      if (window.showFeedback) {
        window.showFeedback('Color picking only works with raster images', 'error');
      }
      return;
    }

    // Check if currentImage is available
    if (!viewerState.currentImage) {
      console.warn('⚠️ Color picker: No image data available');
      if (window.showFeedback) {
        window.showFeedback('No image data available for color picking', 'error');
      }
      return;
    }

    // Get the clicked position on the image
    const rect = viewerImage.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    // Create a canvas to get pixel color
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = viewerImage.naturalWidth;
    canvas.height = viewerImage.naturalHeight;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => {
      console.error('❌ Color picker: Failed to load image');
      if (window.showFeedback) {
        window.showFeedback('Failed to load image for color picking', 'error');
      }
    };
    img.onload = () => {
      ctx.drawImage(img, 0, 0);

      // Scale click position to actual image coordinates
      const scaleX = img.naturalWidth / rect.width;
      const scaleY = img.naturalHeight / rect.height;
      const actualX = Math.floor(x * scaleX);
      const actualY = Math.floor(y * scaleY);

      const imageData = ctx.getImageData(actualX, actualY, 1, 1);
      const [r, g, b] = imageData.data;

      // Add color to picked colors
      viewerState.pickedColors.push([r, g, b]);

      console.log(`Picked color: rgb(${r}, ${g}, ${b})`);

      if (window.showFeedback) {
        window.showFeedback(`Picked color: rgb(${r}, ${g}, ${b})`, 'success');
      }

      updatePickedColorsDisplay();
      updateVecPickedColorsDisplay();
    };
    img.src = viewerState.currentImage;
  }

  // Update the picked colors display
  function updatePickedColorsDisplay() {
    if (!pickedColorsList || !pickedColorsDisplay) return;

    if (viewerState.pickedColors.length === 0) {
      pickedColorsDisplay.style.display = 'none';
      return;
    }

    pickedColorsDisplay.style.display = 'block';
    pickedColorsList.innerHTML = '';

    viewerState.pickedColors.forEach(([r, g, b], index) => {
      const colorBox = document.createElement('div');
      colorBox.style.cssText = `
                width: 30px;
                height: 30px;
                background-color: rgb(${r}, ${g}, ${b});
                border: 2px solid #fff;
                border-radius: 4px;
                cursor: pointer;
                position: relative;
            `;
      colorBox.title = `rgb(${r}, ${g}, ${b}) - Click to remove`;
      colorBox.addEventListener('click', () => {
        viewerState.pickedColors.splice(index, 1);
        updatePickedColorsDisplay();
      });
      pickedColorsList.appendChild(colorBox);
    });
  }

  // Update the vectorization picked colors display
  function updateVecPickedColorsDisplay() {
    if (!vecPickedColorsList || !vecPickedColorsDisplay) return;

    if (viewerState.pickedColors.length === 0) {
      vecPickedColorsDisplay.style.display = 'none';
      return;
    }

    vecPickedColorsDisplay.style.display = 'block';
    vecPickedColorsList.innerHTML = '';

    viewerState.pickedColors.forEach(([r, g, b], index) => {
      const colorBox = document.createElement('div');
      colorBox.style.cssText = `
                width: 30px;
                height: 30px;
                background-color: rgb(${r}, ${g}, ${b});
                border: 2px solid #fff;
                border-radius: 4px;
                cursor: pointer;
                position: relative;
            `;
      colorBox.title = `rgb(${r}, ${g}, ${b}) - Click to remove`;
      colorBox.addEventListener('click', () => {
        viewerState.pickedColors.splice(index, 1);
        updateVecPickedColorsDisplay();
      });
      vecPickedColorsList.appendChild(colorBox);
    });
  }

  // Attach click handler to image wrapper (using event delegation)
  const imageWrapper = document.getElementById('image-content-wrapper');
  if (imageWrapper) {
    imageWrapper.addEventListener('click', (e) => {
      // Only handle clicks on the image element
      if (e.target.id === 'viewerImage') {
        handleColorPick(e);
      }
    });
  }

  // ============================================================================
  // DRAW-TO-ERASE TOOL
  // ============================================================================

  const bgEraserBtn = document.getElementById('bgEraserBtn');
  const eraserControls = document.getElementById('eraserControls');
  const eraserSizeSlider = document.getElementById('eraserSize');
  const eraserSizeValue = document.getElementById('eraserSizeValue');
  const applyEraserBtn = document.getElementById('applyEraserBtn');
  const cancelEraserBtn = document.getElementById('cancelEraserBtn');

  // Update eraser size display
  if (eraserSizeSlider && eraserSizeValue) {
    eraserSizeSlider.oninput = () => {
      eraserSizeValue.textContent = eraserSizeSlider.value;
    };
  }

  // Toggle eraser mode
  if (bgEraserBtn) {
    bgEraserBtn.addEventListener('click', () => {
      viewerState.eraserMode = !viewerState.eraserMode;

      if (viewerState.eraserMode) {
        startEraserMode();
      } else {
        cancelEraserMode();
      }
    });
  }

  function startEraserMode() {
    if (!viewerState.currentImage || viewerState.isSvg) {
      if (window.showFeedback) {
        window.showFeedback('Eraser tool only works with raster images', 'error');
      }
      viewerState.eraserMode = false;
      return;
    }

    eraserControls.style.display = 'block';
    bgEraserBtn.classList.add('active');
    viewerState.eraserPaths = [];

    // Create eraser canvas overlay
    createEraserCanvas();
    updateImageCursor();

    if (window.showFeedback) {
      window.showFeedback('Draw on the image to mark areas to erase', 'info');
    }
  }

  function createEraserCanvas() {
    const imageWrapper = document.getElementById('image-content-wrapper');
    const viewerImage = document.getElementById('viewerImage');

    if (!imageWrapper || !viewerImage) return;

    // Remove existing eraser canvas
    const existing = document.getElementById('eraserCanvas');
    if (existing) existing.remove();

    // Create canvas overlay
    const canvas = document.createElement('canvas');
    canvas.id = 'eraserCanvas';
    canvas.style.cssText = `
            position: absolute;
            top: 0;
            left: 0;
            pointer-events: auto;
            z-index: 10;
        `;

    const rect = viewerImage.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';

    imageWrapper.appendChild(canvas);
    viewerState.eraserCanvas = canvas;

    // Set up drawing
    const ctx = canvas.getContext('2d');
    let isDrawing = false;
    let lastX = 0;
    let lastY = 0;

    canvas.addEventListener('mousedown', (e) => {
      if (!viewerState.eraserMode) return;
      isDrawing = true;
      const rect = canvas.getBoundingClientRect();
      lastX = e.clientX - rect.left;
      lastY = e.clientY - rect.top;

      // Start new path
      viewerState.eraserPaths.push([{ x: lastX, y: lastY }]);
    });

    canvas.addEventListener('mousemove', (e) => {
      if (!isDrawing || !viewerState.eraserMode) return;

      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Draw on canvas
      ctx.strokeStyle = 'rgba(255, 0, 0, 0.5)';
      ctx.lineWidth = parseInt(eraserSizeSlider.value);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(lastX, lastY);
      ctx.lineTo(x, y);
      ctx.stroke();

      // Add to current path
      const currentPath = viewerState.eraserPaths[viewerState.eraserPaths.length - 1];
      currentPath.push({ x, y });

      lastX = x;
      lastY = y;
    });

    canvas.addEventListener('mouseup', () => {
      isDrawing = false;
    });

    canvas.addEventListener('mouseleave', () => {
      isDrawing = false;
    });
  }

  if (applyEraserBtn) {
    applyEraserBtn.addEventListener('click', applyEraser);
  }

  if (cancelEraserBtn) {
    cancelEraserBtn.addEventListener('click', cancelEraserMode);
  }

  function applyEraser() {
    if (viewerState.eraserPaths.length === 0) {
      if (window.showFeedback) {
        window.showFeedback('Please draw on the image to mark areas to erase', 'warning');
      }
      return;
    }

    const viewerImage = document.getElementById('viewerImage');
    if (!viewerImage) return;

    // Create canvas from current image
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      // Scale eraser paths to actual image size
      const eraserCanvas = viewerState.eraserCanvas;
      const scaleX = img.naturalWidth / eraserCanvas.width;
      const scaleY = img.naturalHeight / eraserCanvas.height;
      const eraserSize = parseInt(eraserSizeSlider.value);
      const scaledEraserSize = eraserSize * Math.max(scaleX, scaleY);

      // Erase pixels along drawn paths
      let pixelsErased = 0;
      viewerState.eraserPaths.forEach(path => {
        path.forEach(point => {
          const actualX = Math.floor(point.x * scaleX);
          const actualY = Math.floor(point.y * scaleY);

          // Erase in a circle around this point
          for (let dy = -scaledEraserSize; dy <= scaledEraserSize; dy++) {
            for (let dx = -scaledEraserSize; dx <= scaledEraserSize; dx++) {
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist > scaledEraserSize) continue;

              const px = actualX + dx;
              const py = actualY + dy;

              if (px >= 0 && px < canvas.width && py >= 0 && py < canvas.height) {
                const idx = (py * canvas.width + px) * 4;
                data[idx + 3] = 0; // Make transparent
                pixelsErased++;
              }
            }
          }
        });
      });

      ctx.putImageData(imageData, 0, 0);

      const percentErased = ((pixelsErased / (data.length / 4)) * 100).toFixed(1);
      console.log(`Erased ${percentErased}% of pixels`);

      // Update image
      viewerState.currentImage = canvas.toDataURL('image/png');
      viewerImage.src = viewerState.currentImage;

      if (window.showFeedback) {
        window.showFeedback(`Background erased: ${percentErased}% of pixels removed`, 'success');
      }

      cancelEraserMode();
    };
    img.src = viewerState.currentImage;
  }

  function cancelEraserMode() {
    viewerState.eraserMode = false;
    viewerState.eraserPaths = [];

    if (eraserControls) eraserControls.style.display = 'none';
    if (bgEraserBtn) bgEraserBtn.classList.remove('active');

    // Remove eraser canvas
    const eraserCanvas = document.getElementById('eraserCanvas');
    if (eraserCanvas) eraserCanvas.remove();
    viewerState.eraserCanvas = null;

    updateImageCursor();
  }

  // Export functions for use in viewer.js
  return {
    updatePickedColorsDisplay,
    updateVecPickedColorsDisplay,
    cancelEraserMode
  };
}
