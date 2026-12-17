// CAD-AI Protection Suite - Image Viewer & Editor Module

/* @tweakable Text for the 'Open in Viewer' button when an image is ready to be viewed. */
const viewerButtonTextLoaded = "Open in Viewer";
/* @tweakable Text for the 'Open in Viewer' button when no image is loaded, prompting a file selection. */
const viewerButtonTextEmpty = "Load & Open Image";

/**
 * Mobile device detection
 */
function isMobileDevice() {
  return (
    "ontouchstart" in window ||
    navigator.maxTouchPoints > 0 ||
    /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    )
  );
}

/**
 * Haptic feedback for mobile devices
 */
function vibrateOnAction(pattern = 10) {
  if (navigator.vibrate && isMobileDevice()) {
    navigator.vibrate(pattern);
  }
}

/**
 * Detect browser zoom level
 * @returns {number} Browser zoom as decimal (1.0 = 100%, 0.8 = 80%, 1.5 = 150%)
 */
function getBrowserZoom() {
  // Method 1: window.devicePixelRatio / baseline
  const deviceRatio = window.devicePixelRatio || 1;

  // Method 2: Compare window dimensions
  const screenRatio = window.screen.width / window.innerWidth;

  // Method 3: Use innerWidth/outerWidth (CORRECTED - was inverted)
  // When zoomed IN (150%), outerWidth stays same, innerWidth decreases
  // When zoomed OUT (80%), outerWidth stays same, innerWidth increases
  const zoomRatio = window.innerWidth / window.outerWidth;

  // Use corrected method if valid, fallback to devicePixelRatio
  let zoom = zoomRatio > 0.1 && zoomRatio < 10 ? zoomRatio : deviceRatio;

  console.log("🔍 Browser Zoom Detection:", {
    devicePixelRatio: deviceRatio,
    screenRatio: screenRatio.toFixed(2),
    outerWidth: window.outerWidth,
    innerWidth: window.innerWidth,
    zoomRatio: zoomRatio.toFixed(2),
    detectedZoom: (zoom * 100).toFixed(0) + "%",
  });

  return zoom;
}

/**
 * Get zoom-aware coordinates for precision crop
 */
function getImageCoordinates(clientX, clientY, viewerImage) {
  const rect = viewerImage.getBoundingClientRect();
  const scaleX = viewerImage.naturalWidth / rect.width;
  const scaleY = viewerImage.naturalHeight / rect.height;

  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
    percentX: ((clientX - rect.left) / rect.width) * 100,
    percentY: ((clientY - rect.top) / rect.height) * 100,
  };
}

/**
 * Update the viewer header UI elements (filename and format badge)
 * @param {string} filename - The filename to display
 * @param {string} format - The format (png, jpg, svg, webp)
 * @param {number} width - Image width (optional)
 * @param {number} height - Image height (optional)
 */
function updateViewerHeader(
  filename = "untitled",
  format = "png",
  width = null,
  height = null,
) {
  const filenameInput = document.getElementById("viewerFilename");
  const formatBadge = document.getElementById("viewerFormatBadge");

  if (filenameInput) {
    // Remove extension if present
    const nameWithoutExt = filename.replace(/\.[^/.]+$/, "");
    filenameInput.value = nameWithoutExt;
  }

  if (formatBadge) {
    let formatText = format.toUpperCase();
    if (width && height) {
      formatText += ` (${width}×${height})`;
    }
    formatBadge.textContent = formatText;
    // Remove all format classes
    formatBadge.className = "format-badge";
    // Add new format class if format is valid
    if (format && format.trim()) {
      formatBadge.classList.add(format.toLowerCase());
    }
  }

  // Update tools visibility based on format
  const rasterToolsList = document.getElementById("rasterToolsList");
  const svgToolsList = document.getElementById("svgToolsList");

  if (format && format.toLowerCase() === "svg") {
    if (rasterToolsList) rasterToolsList.classList.add("hidden");
    if (svgToolsList) svgToolsList.classList.remove("hidden");

    // Check if SVG contains raster image
    checkSvgForRasterImage();
  } else {
    if (rasterToolsList) rasterToolsList.classList.remove("hidden");
    if (svgToolsList) svgToolsList.classList.add("hidden");
  }
}

/**
 * Get current filename from header input
 */
function getCurrentFilename() {
  const filenameInput = document.getElementById("viewerFilename");
  return filenameInput ? filenameInput.value : "untitled";
}

/**
 * Get current format from header selector
 */
function getCurrentFormat() {
  const formatSelect = document.getElementById("exportFormatSelect");
  return formatSelect ? formatSelect.value : "png";
}

function checkSvgForRasterImage() {
  // Check if current SVG contains embedded raster image
  const svgElement = document.querySelector("#image-content-wrapper svg");
  if (!svgElement) return;

  const hasRasterImage =
    svgElement.querySelector("image") ||
    svgElement.querySelector("metadata rasterImage");

  if (hasRasterImage) {
    console.log("🖼️ SVG contains raster image - adding vectorize tool");

    // Add vectorize tool button to SVG tools if not already present
    const svgToolsList = document.getElementById("svgToolsList");
    if (svgToolsList && !document.getElementById("vectorizeFromSvgToolBtn")) {
      const vectorizeBtn = document.createElement("button");
      vectorizeBtn.id = "vectorizeFromSvgToolBtn";
      vectorizeBtn.className = "tool-btn";
      vectorizeBtn.title = "Vectorize embedded raster";
      vectorizeBtn.innerHTML = "<span>🔷</span>";
      vectorizeBtn.onclick = async () => {
        // Extract raster from SVG and vectorize
        const imageElement = svgElement.querySelector("image");
        if (imageElement) {
          const href =
            imageElement.getAttribute("href") ||
            imageElement.getAttribute("xlink:href");
          if (href) {
            console.log("🔷 Extracting and vectorizing raster from SVG...");
            if (window.showFeedback) {
              window.showFeedback(
                "Vectorizing embedded raster image...",
                "info",
              );
            }

            try {
              // Vectorize the raster image directly
              const vectorizedSvgUrl = await vectorizeImage(href);

              if (vectorizedSvgUrl) {
                // Replace current image with vectorized version
                viewerState.currentImage = vectorizedSvgUrl;

                // Update display
                const wrapper = document.getElementById(
                  "image-content-wrapper",
                );
                wrapper.innerHTML = "";
                const parser = new DOMParser();
                const svgDoc = parser.parseFromString(
                  atob(vectorizedSvgUrl.split(",")[1]),
                  "image/svg+xml",
                );
                const newSvg = svgDoc.documentElement;
                wrapper.appendChild(newSvg);

                // Update format to svg
                const formatSelect =
                  document.getElementById("exportFormatSelect");
                if (formatSelect) formatSelect.value = "svg";

                // Update header
                updateViewerHeader(getCurrentFilename(), "svg");

                // Save to history
                saveStateToHistory();

                if (window.showFeedback) {
                  window.showFeedback(
                    "Raster vectorized successfully! ✨",
                    "success",
                  );
                }

                // Remove the vectorize button since it's now pure SVG
                vectorizeBtn.remove();
              }
            } catch (error) {
              console.error("❌ Vectorization failed:", error);
              if (window.showFeedback) {
                window.showFeedback(
                  "Vectorization failed: " + error.message,
                  "error",
                );
              }
            }
          }
        }
      };
      svgToolsList.appendChild(vectorizeBtn);
    }
  } else {
    // Remove the vectorize button if it exists and no raster found
    const vectorizeBtn = document.getElementById("vectorizeFromSvgToolBtn");
    if (vectorizeBtn) {
      vectorizeBtn.remove();
    }
  }
}

/**
 * Setup draggable functionality for the tools settings panel
 */
function setupDraggableToolsPanel() {
  const toolsPanel = document.querySelector(".viewer-tools");

  if (!toolsPanel) return;

  let isDragging = false;
  let currentX = 0;
  let currentY = 0;
  let initialX = 0;
  let initialY = 0;

  const dragStart = (e) => {
    // Only allow dragging from the panel itself or tool-section headers, not from inputs/buttons
    const target = e.target;

    // Prevent dragging if clicking on interactive elements
    if (
      target.matches(
        "button, input, select, textarea, label, a, .draw-tool-btn, .quick-color-btn",
      )
    ) {
      return;
    }

    // Only allow dragging from top 50px of panel (header area) or h4 headers
    const rect = toolsPanel.getBoundingClientRect();
    const clickY = e.type === "touchstart" ? e.touches[0].clientY : e.clientY;
    const offsetY = clickY - rect.top;

    // Allow drag only from top header area (first 50px) or from h4 elements
    if (offsetY > 50 && !target.matches("h4")) {
      return;
    }

    if (e.type === "touchstart") {
      initialX = e.touches[0].clientX - currentX;
      initialY = e.touches[0].clientY - currentY;
    } else {
      initialX = e.clientX - currentX;
      initialY = e.clientY - currentY;
    }

    isDragging = true;
    toolsPanel.style.cursor = "grabbing";
    e.preventDefault();
  };

  const drag = (e) => {
    if (!isDragging) return;

    e.preventDefault();

    if (e.type === "touchmove") {
      currentX = e.touches[0].clientX - initialX;
      currentY = e.touches[0].clientY - initialY;
    } else {
      currentX = e.clientX - initialX;
      currentY = e.clientY - initialY;
    }

    // Keep panel 20% visible minimum (80% max can go off-screen)
    const rect = toolsPanel.getBoundingClientRect();
    const visibleAmount = 0.2; // 20% must stay visible (at least 20% of panel width/height)

    // Calculate bounds: panel position is measured from its left/top corner
    // minX: allow 80% to go left off-screen (keep 20% visible on right)
    const minX = -(rect.width * (1 - visibleAmount));
    // maxX: allow 80% to go right off-screen (keep 20% visible on left)
    const maxX = window.innerWidth - rect.width * visibleAmount;
    // minY: allow 80% to go up off-screen (keep 20% visible at bottom)
    const minY = -(rect.height * (1 - visibleAmount));
    // maxY: allow 80% to go down off-screen (keep 20% visible at top)
    const maxY = window.innerHeight - rect.height * visibleAmount;

    // Clamp the position within calculated bounds
    currentX = Math.max(minX, Math.min(currentX, maxX));
    currentY = Math.max(minY, Math.min(currentY, maxY));

    toolsPanel.style.left = `${currentX}px`;
    toolsPanel.style.top = `${currentY}px`;
    toolsPanel.style.right = "auto";
    toolsPanel.style.bottom = "auto";
  };

  const dragEnd = (e) => {
    if (isDragging) {
      isDragging = false;
      toolsPanel.style.cursor = "move";

      // Ensure the position is locked in place
      const rect = toolsPanel.getBoundingClientRect();
      toolsPanel.style.left = `${rect.left}px`;
      toolsPanel.style.top = `${rect.top}px`;
      toolsPanel.style.right = "auto";
      toolsPanel.style.bottom = "auto";

      // Update current positions to the final position
      currentX = rect.left;
      currentY = rect.top;
    }
  };

  // Mouse events
  toolsPanel.addEventListener("mousedown", dragStart);
  document.addEventListener("mousemove", drag);
  document.addEventListener("mouseup", dragEnd);

  // Touch events
  toolsPanel.addEventListener("touchstart", dragStart, { passive: false });
  document.addEventListener("touchmove", drag, { passive: false });
  document.addEventListener("touchend", dragEnd);
}

/**
 * Setup tools panel collapse and close controls
 */
function setupToolsPanelControls() {
  const collapseBtn = document.getElementById("collapseRasterBtn");
  const closeBtn = document.getElementById("closeToolsBtn");
  const refreshBtn = document.getElementById("refreshRasterViewBtn");
  const applyQuickBtn = document.getElementById("applyRasterQuickBtn");
  const toolsPanel = document.querySelector(".viewer-tools");
  const toolsContent = document.querySelector(".viewer-tools-content");

  if (!toolsPanel) return;

  let collapseState = 0; // 0 = expanded, 1 = medium, 2 = fully collapsed

  // 3-state Collapse button
  if (collapseBtn) {
    collapseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      collapseState = (collapseState + 1) % 3;

      if (toolsContent) {
        toolsContent.classList.remove("medium-collapsed", "fully-collapsed");
      }

      switch (collapseState) {
        case 0: // Expanded
          collapseBtn.textContent = "▽";
          collapseBtn.title = "Collapse to 200px";
          break;
        case 1: // Medium (200px with scroll)
          if (toolsContent) toolsContent.classList.add("medium-collapsed");
          collapseBtn.textContent = "◁";
          collapseBtn.title = "Collapse fully";
          break;
        case 2: // Fully collapsed
          if (toolsContent) toolsContent.classList.add("fully-collapsed");
          collapseBtn.textContent = "▷";
          collapseBtn.title = "Expand";
          break;
      }
    });
  }

  // Refresh view button
  if (refreshBtn) {
    refreshBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (window.drawSelectionMarquee) {
        window.drawSelectionMarquee();
      }
      if (window.showFeedback) {
        window.showFeedback("View refreshed", "success");
      }
    });
  }

  // Quick apply button
  if (applyQuickBtn) {
    applyQuickBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const mainApplyBtn = document.getElementById("applyRasterDrawBtn");
      if (mainApplyBtn) {
        mainApplyBtn.click();
      }
    });
  }

  // Sidebar tool buttons event listeners
  const cropToolBtn = document.getElementById("cropToolBtn");
  const filterToolBtn = document.getElementById("filterToolBtn");
  const resizeToolBtn = document.getElementById("resizeToolBtn");
  const rasterDrawToolBtn = document.getElementById("rasterDrawToolBtn");
  const removeBackgroundToolBtn = document.getElementById(
    "removeBackgroundToolBtn",
  );
  const vectorizeToolBtn = document.getElementById("vectorizeToolBtn");

  // Activate crop tool
  if (cropToolBtn) {
    cropToolBtn.addEventListener("click", () => {
      console.log("✂️ Crop tool activated");
      document
        .querySelectorAll(".tool-section")
        .forEach((s) => s.classList.add("hidden"));
      document.querySelector(".crop-section")?.classList.remove("hidden");
      if (typeof showCropOverlay === "function") showCropOverlay();
    });
  }

  // Activate filter tool
  if (filterToolBtn) {
    filterToolBtn.addEventListener("click", () => {
      console.log("🎨 Filter tool activated");
      document
        .querySelectorAll(".tool-section")
        .forEach((s) => s.classList.add("hidden"));
      document.querySelector(".filter-section")?.classList.remove("hidden");
    });
  }

  // Activate resize tool
  if (resizeToolBtn) {
    resizeToolBtn.addEventListener("click", () => {
      console.log("📏 Resize tool activated");
      document
        .querySelectorAll(".tool-section")
        .forEach((s) => s.classList.add("hidden"));
      document.querySelector(".resize-section")?.classList.remove("hidden");
    });
  }

  // Activate raster draw tool
  if (rasterDrawToolBtn) {
    rasterDrawToolBtn.addEventListener("click", () => {
      console.log("✏️ Raster Draw tool activated");
      document
        .querySelectorAll(".tool-section")
        .forEach((s) => s.classList.add("hidden"));

      // Hide crop overlay if visible (without showing feedback)
      const cropOverlay = document.getElementById("cropOverlay");
      if (cropOverlay && cropOverlay.classList.contains("active")) {
        cropOverlay.classList.add("hidden");
        cropOverlay.classList.remove("active");
      }

      // Open draw tool
      if (typeof window.setupRasterDrawTool === "function") {
        window.setupRasterDrawTool();
      } else {
        console.error("❌ setupRasterDrawTool function not found");
      }
    });
  }

  // Activate remove background tool
  if (removeBackgroundToolBtn) {
    removeBackgroundToolBtn.addEventListener("click", () => {
      console.log("🧹 Remove background tool activated");
      document
        .querySelectorAll(".tool-section")
        .forEach((s) => s.classList.add("hidden"));
      document
        .querySelector(".remove-background-section")
        ?.classList.remove("hidden");
    });
  }

  // Activate vectorize tool
  if (vectorizeToolBtn) {
    vectorizeToolBtn.addEventListener("click", () => {
      console.log("🔷 Vectorize tool activated");
      document
        .querySelectorAll(".tool-section")
        .forEach((s) => s.classList.add("hidden"));
      document.querySelector(".vectorize-section")?.classList.remove("hidden");
    });
  }

  // Close button
  if (closeBtn) {
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();

      // Blink 3 times before closing
      let blinkCount = 0;
      const blinkInterval = setInterval(() => {
        closeBtn.style.opacity = closeBtn.style.opacity === "0.3" ? "1" : "0.3";
        blinkCount++;

        if (blinkCount >= 6) {
          // 3 blinks = 6 opacity changes
          clearInterval(blinkInterval);
          closeBtn.style.opacity = "1";

          // Now perform the close action
          if (window.deactivateRasterDrawTool) {
            window.deactivateRasterDrawTool();
          }
          const activeSection = toolsPanel.querySelector(
            ".tool-section:not(.hidden)",
          );
          if (activeSection) {
            activeSection.classList.add("hidden");
          }
          // Reset collapse state
          if (toolsContent) {
            toolsContent.classList.remove(
              "medium-collapsed",
              "fully-collapsed",
            );
          }
          if (collapseBtn) {
            collapseState = 0;
            collapseBtn.textContent = "▽";
          }
        }
      }, 100); // 100ms intervals for blink effect
    });
  }
}

const viewerState = {
  currentImage: null,
  originalImage: null,
  isAiGenerated: false,
  shouldOpenModalAfterUpload: false,
  cropData: { left: 0, top: 0, width: 100, height: 100 },
  currentFilter: "none",
  originalImageForFilter: null,
  filterIntensity: 100,
  filterPreviewMode: false,
  filters: [
    { name: "none", label: "Original" },
    { name: "sepia(100%)", label: "Sepia" },
    { name: "grayscale(100%)", label: "Grayscale" },
    { name: "hue-rotate(90deg)", label: "Hue Shift" },
    { name: "contrast(150%) brightness(120%)", label: "Enhanced" },
    { name: "blur(2px)", label: "Blur" },
  ],
  isDragging: false,
  dragHandle: null,
  dragStartPos: { x: 0, y: 0 },
  dragStartCrop: { left: 0, top: 0, width: 100, height: 100 },
  imageRect: null,
  isSvg: false,
  selectedTextElement: null,
  originalRasterImage: null, // To store pre-vectorization image
  originalFilename: null, // Filename from gallery or upload
  galleryItemId: null, // Track which gallery item is being edited for updates
  /* @tweakable The maximum number of undo/redo states to store in history. */
  maxHistoryStates: 10,
  undoStack: [],
  redoStack: [],
  historyLocked: false, // Prevents saving history during undo/redo
  /* @tweakable The z-index of the image viewer modal to control its stacking order. */
  viewerZIndex: 1000,
  /* @tweakable zoom level for the image viewer */
  zoomLevel: 1,
  /* @tweakable pan offset for the image viewer */
  panOffset: { x: 0, y: 0 },
  /* @tweakable minimum zoom level */
  minZoom: 0.2,
  /* @tweakable maximum zoom level */
  maxZoom: 10,
  /* @tweakable zoom sensitivity factor for mouse wheel */
  zoomSensitivity: 0.001,
  isPanning: false,
  panStart: { x: 0, y: 0 },
  /* @tweakable The currently active tool in the viewer (e.g., 'text', 'draw', 'crop'). */
  activeTool: null,
  /* @tweakable When true, the shape editing mode is enabled on double-click. */
  enableShapeEditing: true,
  editingShape: null, // The shape currently in edit mode
  editControlBox: null, // The <g> element for control points
  activeControlPoint: null, // The control point being dragged
  /* @tweakable The size of the control point handles for shape vertex editing. I've increased this for better visibility. */
  controlPointSize: 14,
  /* @tweakable The fill color of the control point handles for vertex editing. */
  controlPointFill: "#ffffff",
  /* @tweakable The stroke color of the control point handles for vertex editing. */
  controlPointStroke: "#3b82f6",
  /* @tweakable The stroke width of the control point handles for vertex editing. */
  controlPointStrokeWidth: 1.5,
  /* @tweakable The size of the resize handles for shape, group, and text editing. I've increased this for easier interaction. */
  resizeHandleSize: 14,
  /* @tweakable The fill color for resize handles. */
  resizeHandleFill: "#ffffff",
  /* @tweakable The stroke color for resize and rotation handles. */
  resizeHandleStroke: "#3b82f6",
  /* @tweakable The color of the rotation handle. */
  rotationHandleFill: "#f59e0b",
  isResizing: false,
  resizeStart: { x: 0, y: 0, bbox: null, transform: null },
  activeResizeHandle: null,
  /* @tweakable When exporting an SVG from the viewer, remove width and height attributes to improve scalability in other tools. */
  cleanSvgOnExport: true,
  /* @tweakable default text size for the text tool */
  defaultTextSize: 24,
  /* @tweakable default font family for the text tool */
  defaultFontFamily: "Arial, sans-serif",
  /* @tweakable default fill color for new text */
  defaultFillColor: "#3b82f6",
  /* @tweakable default second color for gradients */
  defaultGradientColor2: "#ef4444",
  /* @tweakable default gradient type for text */
  defaultGradientType: "linear",
  /* @tweakable The prompt sent to the AI for background removal. It should guide the AI to isolate the main subject. */
  removeBackgroundPrompt:
    "remove background, isolate main subject, make background transparent",
  minCropSize: 5,
  savedZoomForCrop: null,
  savedPanForCrop: null,
  isDraggingRect: false,
  imageDragDisabled: false,
  cropAspectRatioLocked: false,
  maxImageSize: 4000,
  isDrawingMode: false,
  currentDrawTool: "select", // select, pencil, rect, circle, eraser
  drawingShape: null, // The current shape being drawn
  selectedShape: null, // The currently selected shape for moving/filling
  /* @tweakable The stroke color for new drawings. */
  drawStrokeColor: "#ffffff",
  /* @tweakable The fill color for new drawings. */
  drawFillColor: "#3b82f6",
  /* @tweakable The stroke width for new drawings. */
  // Background removal enhancements
  colorPickerMode: false, // When true, clicking picks colors instead of normal interaction
  pickedColors: [], // Array of RGB colors picked by user
  eraserMode: false, // When true, user can draw to erase background areas
  eraserCanvas: null, // Canvas for eraser drawing
  eraserPaths: [], // Array of {x, y} paths drawn by user for erasing
  drawStrokeWidth: 2,
  /* @tweakable The opacity for new drawings (0-100). */
  drawOpacity: 100,
  /* @tweakable Whether to apply a fill to new shapes. */
  drawEnableFill: true,
  /* @tweakable Whether to apply a stroke to new shapes. */
  drawEnableStroke: true,
  /* @tweakable When true, new shapes will use the gradient settings. */
  drawUseGradient: false,
  /* @tweakable The first color of the drawing gradient. */
  drawGradientColor1: "#3b82f6",
  /* @tweakable The second color of the drawing gradient. */
  drawGradientColor2: "#ef4444",
  /* @tweakable The type of gradient ('linear' or 'radial') for drawings. */
  drawGradientType: "linear",
  aiShapeTypes: [
    "Circle",
    "Rectangle",
    "Star",
    "Heart",
    "Smiley",
    "Triangle",
    "Diamond",
    "Pentagon",
    "Sun",
    "Moon",
  ],
  aiSizeRange: { min: 20, max: 300, default: 100 },
  aiOpacityRange: { min: 0, max: 1, default: 1, step: 0.1 },
  aiStrokeRange: { min: 0, max: 20, default: 2 },
  aiDefaultColors: {
    fill: "#3b82f6",
    stroke: "#1e40af",
  },
  aiPreviewSize: 200,
  /* @tweakable Base prompt for non-realistic AI image generation. */
  aiPromptTemplate:
    "{prompt}, flat icon, {colorInstruction}, uniform 2px black outline, transparent background, no gradients, no shadows, no anti-aliasing, simple geometric design, vector art, clean lines",
  aiColorOptions: [
    { value: "2", label: "2 Colors (Minimal)" },
    { value: "4", label: "4 Colors (Simple)" },
    { value: "8", label: "8 Colors (Standard)" },
    { value: "16", label: "16 Colors (Detailed)" },
    { value: "unlimited", label: "Unlimited Colors" },
  ],
  aiStyleOptions: [
    { value: "outlined", label: "Outlined Style" },
    { value: "logo", label: "Logo Style" },
    { value: "illustration", label: "Illustration" },
    { value: "badge", label: "Badge/Emblem" },
    { value: "realistic", label: "Realistic Style" },
    /* @tweakable New AI generation style for creating sticker-like images. */
    { value: "sticker", label: "Sticker Style" },
    /* @tweakable New AI generation style for creating cartoonish images. */
    { value: "cartoon", label: "Cartoon Style" },
    /* @tweakable New AI generation style for creating isometric 3D-like images. */
    { value: "isometric", label: "Isometric Style" },
    /* @tweakable New AI generation style for creating 3D rendered images. */
    { value: "3d_render", label: "3D Render Style" },
  ],
  aiFormatOptions: [
    { value: "logo", label: "Logo" },
    { value: "symbol", label: "Symbol" },
    { value: "illustration", label: "Illustration" },
  ],
  aiReferenceOptions: [
    { value: "concept", label: "Abstract Concept" },
    { value: "object", label: "Physical Object" },
    { value: "text", label: "Text-based" },
    { value: "emoji", label: "Emoji Style" },
    { value: "brand", label: "Brand Element" },
  ],
  aiComplexityOptions: [
    { value: "simple", label: "Simple (Clean lines)" },
    { value: "moderate", label: "Moderate (Some detail)" },
    { value: "detailed", label: "Detailed (Rich features)" },
  ],
  aiDownloadFormats: [
    { format: "png", label: "PNG Image", mimeType: "image/png" },
    { format: "webp", label: "WEBP Image", mimeType: "image/webp" },
    { format: "jpg", label: "JPG Image", mimeType: "image/jpeg" },
    { format: "svg", label: "SVG Vector", mimeType: "image/svg+xml" },
  ],
  aiDownloadQuality: {
    webp: 0.9,
    jpg: 0.95,
  },
  aiDownloadPrefix: "ai-generated-",
  aiGenerationSettings: {
    baseResolution: 512,
    aspectRatio: "1:1",
    defaultTransparency: true,
    maxRetryAttempts: 3,
    retryDelay: 2000,
  },
  /* @tweakable Maps complexity levels to specific vectorization settings for stroke and detail. */
  aiComplexitySettings: {
    simple: {
      /* @tweakable The stroke width for the 'simple' complexity preset. */
      strokeWidth: 2,
      /* @tweakable The path detail for the 'simple' complexity preset (higher is less detail). */
      pathOmit: 16,
    },
    moderate: {
      /* @tweakable The stroke width for the 'moderate' complexity preset. */
      strokeWidth: 1,
      /* @tweakable The path detail for the 'moderate' complexity preset. */
      pathOmit: 8,
    },
    detailed: {
      /* @tweakable The stroke width for the 'detailed' complexity preset. */
      strokeWidth: 0.5,
      /* @tweakable The path detail for the 'detailed' complexity preset (lower is more detail). */
      pathOmit: 1,
    },
  },
  /* @tweakable Default settings for ImageTracerJS for simple vectorization */
  imageTracerSimple: {
    numberofcolors: 8,
    strokewidth: 1,
    pathomit: 16,
    blurradius: 0,
    colorsampling: 0,
    mincolorratio: 0.1,
    colorquantcycles: 1,
  },
  /* @tweakable Default settings for ImageTracerJS for moderate detail vectorization */
  imageTracerModerate: {
    numberofcolors: 16,
    strokewidth: 1,
    pathomit: 8,
    blurradius: 0,
    colorsampling: 1,
    mincolorratio: 0.02,
    colorquantcycles: 3,
  },
  /* @tweakable Default settings for ImageTracerJS for high detail vectorization */
  imageTracerDetailed: {
    numberofcolors: 32,
    strokewidth: 1,
    pathomit: 1,
    blurradius: 0,
    colorsampling: 2,
    mincolorratio: 0,
    colorquantcycles: 3,
  },
  /* @tweakable Default settings for ImageTracerJS for realistic images. */
  imageTracerRealistic: {
    numberofcolors: 64,
    strokewidth: 0.5,
    pathomit: 1,
    blurradius: 1,
    colorsampling: 2,
    mincolorratio: 0,
    colorquantcycles: 3,
  },
  templateColorPalette:
    "black #000000, white #ffffff, red #ff0000, green #00ff00, blue #0000ff, cyan #00ffff, magenta #ff00ff, yellow #ffff00",
  /* @tweakable Prompt templates for different AI generation styles for better quality control. */
  aiPromptTemplates: {
    realistic:
      "{prompt}, photorealistic, detailed, high quality, professional rendering, clean background, natural lighting, {colorInstruction}",
    flat: "{prompt}, flat icon, {colorInstruction}, uniform 2px black outline, transparent background, no gradients, no shadows, no anti-aliasing, simple geometric design, vector art, clean lines",
    outlined:
      "{prompt}, outlined style, {colorInstruction}, clean vector design, professional outline, transparent background, minimalist, line art",
    logo: "{prompt}, logo design, {colorInstruction}, professional branding, clean vector, scalable design, iconic, memorable",
    illustration:
      "{prompt}, illustration style, {colorInstruction}, artistic rendering, clean design, vector illustration, vibrant",
    badge:
      "{prompt}, badge or emblem style, {colorInstruction}, professional insignia design, clean vector, crest",
    /* @tweakable AI prompt template for generating sticker-style images. */
    sticker:
      "{prompt}, die-cut sticker, sticker design, {colorInstruction}, white border, vector illustration, vibrant colors, glossy finish",
    /* @tweakable AI prompt template for generating cartoon-style images. */
    cartoon:
      "{prompt}, cartoon style, {colorInstruction}, bold outlines, cel-shaded, animated movie style, fun and expressive",
    /* @tweakable AI prompt template for generating isometric 3D-like images. */
    isometric:
      "{prompt}, isometric 3d, {colorInstruction}, low-poly, blender render, game asset style, clean design",
    /* @tweakable AI prompt template for generating 3D rendered images. */
    "3d_render":
      "{prompt}, 3d render, {colorInstruction}, octane render, cinema 4d, physically-based rendering, high detail",
  },

  /* @tweakable Color instructions passed to the AI to control the color palette. */
  aiColorInstructions: {
    2: "exactly 2 solid colors only, no gradients, flat design",
    4: "exactly 4 solid colors only, no gradients, flat design",
    8: "exactly 8 solid colors maximum, limited palette, flat design",
    16: "maximum 16 colors, detailed but controlled palette",
    unlimited: "full color palette allowed",
    realistic: "natural colors and lighting, photorealistic rendering",
  },

  /* @tweakable Emphasis to add for realistic style prompts */
  realisticStyleEmphasis: 1.2,
  /* @tweakable The cursor to display when an SVG shape's control point is being dragged. */
  controlPointDragCursor: "grabbing",
  /* @tweakable The cursor to display when an SVG group's resize handle is being dragged. */
  resizeHandleDragCursor: "grabbing",
};

function disableZoomControls() {
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomResetBtn = document.getElementById("zoomResetBtn");

  [zoomInBtn, zoomOutBtn, zoomResetBtn].forEach((btn) => {
    if (btn) {
      btn.disabled = true;
      btn.style.opacity = "0.3";
      btn.style.cursor = "not-allowed";
      btn.title = "🔒 Zoom locked during crop";
    }
  });

  console.log("🚫 Zoom controls disabled");
}

function enableZoomControls() {
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomResetBtn = document.getElementById("zoomResetBtn");

  [zoomInBtn, zoomOutBtn, zoomResetBtn].forEach((btn) => {
    if (btn) {
      btn.disabled = false;
      btn.style.opacity = "1";
      btn.style.cursor = "pointer";
      btn.title =
        btn.id === "zoomInBtn"
          ? "Zoom in (+)"
          : btn.id === "zoomOutBtn"
            ? "Zoom out (-)"
            : "Reset zoom (0)";
    }
  });
}

function disableImageDrag() {
  viewerState.imageDragDisabled = true;
}

function enableImageDrag() {
  viewerState.imageDragDisabled = false;
}

function updateBrowserZoomDisplay(zoom) {
  const header = document.querySelector(".header");
  if (!header) return;

  let zoomDisplay = document.getElementById("browserZoomDisplay");

  if (zoom === null) {
    // Remove display
    if (zoomDisplay) zoomDisplay.remove();
    return;
  }

  const zoomPercent = (zoom * 100).toFixed(0) + "%";

  if (!zoomDisplay) {
    zoomDisplay = document.createElement("div");
    zoomDisplay.id = "browserZoomDisplay";
    zoomDisplay.style.cssText = `
            position: absolute;
            top: 10px;
            right: 120px;
            background: rgba(26, 26, 46, 0.9);
            padding: 6px 12px;
            border-radius: 6px;
            color: #64ffda;
            font-size: 12px;
            font-weight: 600;
            border: 1px solid rgba(100, 255, 218, 0.3);
            z-index: 1000;
        `;
    header.appendChild(zoomDisplay);
  }

  zoomDisplay.textContent = `🔍 Browser: ${zoomPercent}`;
  console.log("🔍 Browser zoom display updated:", zoomPercent);
}

function resetCropOverlay() {
  const viewerImage = document.getElementById("viewerImage");
  if (viewerImage && viewerImage.naturalWidth) {
    console.log(
      `🔄 Crop reset to initial image format: ${viewerImage.naturalWidth}×${viewerImage.naturalHeight}`,
    );
  }

  // Start with full image dimensions (100% of width and height)
  // This matches the initial file format (e.g., 800×600)
  viewerState.cropData = {
    left: 0, // Start at 0 (left edge)
    top: 0, // Start at 0 (top edge)
    width: 100, // 100% of image width
    height: 100, // 100% of image height
  };

  updateCropOverlay();
  updateCropInputs();

  if (window.showFeedback) {
    const img = document.getElementById("viewerImage");
    if (img) {
      window.showFeedback(
        `🔄 Reset to ${img.naturalWidth}×${img.naturalHeight}px`,
        "success",
      );
    }
  }
}

function updateCropOverlay() {
  const cropRect = document.querySelector(".crop-rectangle");
  const viewerImage = document.getElementById("viewerImage");

  if (cropRect && viewerImage) {
    // Get image display dimensions and natural dimensions
    const imgRect = viewerImage.getBoundingClientRect();
    const natWidth = viewerImage.naturalWidth;
    const natHeight = viewerImage.naturalHeight;

    // Calculate aspect ratio correction
    const displayAspect = imgRect.width / imgRect.height;
    const naturalAspect = natWidth / natHeight;

    // For percentage-based positioning, we need to account for image aspect vs container
    // If image is square (1024×1024) but displayed in a non-square container,
    // we need to adjust the percentages to maintain square crop visually

    let adjustedLeft = viewerState.cropData.left;
    let adjustedTop = viewerState.cropData.top;
    let adjustedWidth = viewerState.cropData.width;
    let adjustedHeight = viewerState.cropData.height;

    // Calculate pixel dimensions of crop based on natural image size
    const cropWidthPx = (viewerState.cropData.width / 100) * natWidth;
    const cropHeightPx = (viewerState.cropData.height / 100) * natHeight;

    // Convert back to display percentages accounting for aspect ratio
    if (displayAspect !== naturalAspect) {
      if (displayAspect > naturalAspect) {
        // Display is wider than image aspect - adjust horizontal percentages
        const scale = naturalAspect / displayAspect;
        adjustedLeft =
          viewerState.cropData.left * scale + (100 - 100 * scale) / 2;
        adjustedWidth = viewerState.cropData.width * scale;
      } else {
        // Display is taller than image aspect - adjust vertical percentages
        const scale = displayAspect / naturalAspect;
        adjustedTop =
          viewerState.cropData.top * scale + (100 - 100 * scale) / 2;
        adjustedHeight = viewerState.cropData.height * scale;
      }
    }

    cropRect.style.left = `${adjustedLeft}%`;
    cropRect.style.top = `${adjustedTop}%`;
    cropRect.style.width = `${adjustedWidth}%`;
    cropRect.style.height = `${adjustedHeight}%`;
  }
}

function updateCropInputs() {
  const viewerImage = document.getElementById("viewerImage");
  if (!viewerImage || !viewerImage.naturalWidth) return;

  const imgWidth = viewerImage.naturalWidth;
  const imgHeight = viewerImage.naturalHeight;

  // Calculate actual pixel values from percentages
  const leftPx = Math.round((viewerState.cropData.left / 100) * imgWidth);
  const topPx = Math.round((viewerState.cropData.top / 100) * imgHeight);
  const widthPx = Math.round((viewerState.cropData.width / 100) * imgWidth);
  const heightPx = Math.round((viewerState.cropData.height / 100) * imgHeight);

  const inputs = ["cropLeft", "cropTop", "cropWidth", "cropHeight"];
  const values = [leftPx, topPx, widthPx, heightPx];

  inputs.forEach((id, index) => {
    const input = document.getElementById(id);
    if (input) {
      input.value = values[index];
      input.type = "number";
      input.step = "1";
      input.min = index === 2 || index === 3 ? "10" : "0";
      // Store max values for validation
      if (index === 0 || index === 2) {
        input.max = imgWidth;
      } else if (index === 1 || index === 3) {
        input.max = imgHeight;
      }
      // Add POT presets for width/height
      if (index === 2 && !document.getElementById("widthPresets")) {
        createPresetDatalist("widthPresets", input);
      } else if (index === 3 && !document.getElementById("heightPresets")) {
        createPresetDatalist("heightPresets", input);
      }
    }
  });

  // Update crop info display
  updateCropDimensionDisplay(widthPx, heightPx, leftPx, topPx);
}

function createPresetDatalist(id, inputElement) {
  const datalist = document.createElement("datalist");
  datalist.id = id;

  // Standard POT sizes: 128, 256, 512, 1024, 2048, 4096
  const potSizes = [128, 256, 512, 1024, 2048, 4096];

  potSizes.forEach((size) => {
    const option = document.createElement("option");
    option.value = size;
    option.label = `${size}px (POT)`;
    datalist.appendChild(option);
  });

  inputElement.setAttribute("list", id);
  inputElement.parentElement.appendChild(datalist);
}
function createPOTPresetButtons() {
  const cropSection = document.querySelector(".crop-section");
  if (!cropSection || document.getElementById("potPresetButtons")) return;

  const presetContainer = document.createElement("div");
  presetContainer.id = "potPresetButtons";
  presetContainer.style.cssText = `
        margin: 10px 0;
        padding: 10px;
        background: rgba(59, 130, 246, 0.1);
        border-radius: 6px;
        border: 1px solid rgba(59, 130, 246, 0.3);
    `;

  const title = document.createElement("div");
  title.textContent = "📐 POT Presets:";
  title.style.cssText =
    "color: #3b82f6; font-size: 0.85rem; margin-bottom: 8px; font-weight: 600;";
  presetContainer.appendChild(title);

  const buttonContainer = document.createElement("div");
  buttonContainer.style.cssText = "display: flex; flex-wrap: wrap; gap: 6px;";

  const potSizes = [128, 256, 512, 1024, 2048];
  potSizes.forEach((size) => {
    const btn = document.createElement("button");
    btn.textContent = `${size}²`;
    btn.style.cssText = `
            padding: 6px 12px;
            background: rgba(59, 130, 246, 0.2);
            border: 1px solid rgba(59, 130, 246, 0.4);
            border-radius: 4px;
            color: #64ffda;
            font-size: 0.8rem;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s;
        `;
    btn.onmouseover = () => {
      btn.style.background = "rgba(59, 130, 246, 0.4)";
      btn.style.transform = "scale(1.05)";
    };
    btn.onmouseout = () => {
      btn.style.background = "rgba(59, 130, 246, 0.2)";
      btn.style.transform = "scale(1)";
    };
    btn.onclick = () => applyCropPreset(size, size);
    buttonContainer.appendChild(btn);
  });

  presetContainer.appendChild(buttonContainer);

  // Insert before crop actions
  const cropActions = cropSection.querySelector(".crop-actions");
  if (cropActions) {
    cropSection.insertBefore(presetContainer, cropActions);
  } else {
    cropSection.appendChild(presetContainer);
  }
}

function applyCropPreset(width, height) {
  const viewerImage = document.getElementById("viewerImage");
  if (!viewerImage || !viewerImage.naturalWidth) return;

  const natWidth = viewerImage.naturalWidth;
  const natHeight = viewerImage.naturalHeight;

  // Ensure square crop - both dimensions must be equal
  const cropSize = Math.min(width, height, natWidth, natHeight);
  const cropWidth = cropSize;
  const cropHeight = cropSize;

  // Center the crop
  const leftPx = Math.max(0, Math.floor((natWidth - cropWidth) / 2));
  const topPx = Math.max(0, Math.floor((natHeight - cropHeight) / 2));

  // Convert to percentages
  viewerState.cropData = {
    left: (leftPx / natWidth) * 100,
    top: (topPx / natHeight) * 100,
    width: (cropWidth / natWidth) * 100,
    height: (cropHeight / natHeight) * 100,
  };

  // Force immediate overlay update
  updateCropOverlay();
  updateCropInputs();

  // Small delay to ensure DOM is updated, then force refresh
  setTimeout(() => {
    updateCropOverlay();
  }, 10);

  if (window.showFeedback) {
    window.showFeedback(
      `📐 Preset: ${cropWidth}×${cropHeight}px (square)`,
      "success",
    );
  }
}

function updateCropFromInputs() {
  const viewerImage = document.getElementById("viewerImage");
  if (!viewerImage || !viewerImage.naturalWidth) return;

  const natWidth = viewerImage.naturalWidth;
  const natHeight = viewerImage.naturalHeight;

  const leftInput = document.getElementById("cropLeft");
  const topInput = document.getElementById("cropTop");
  const widthInput = document.getElementById("cropWidth");
  const heightInput = document.getElementById("cropHeight");

  // Get pixel values from inputs
  let leftPx = parseInt(leftInput?.value || 0);
  let topPx = parseInt(topInput?.value || 0);
  let widthPx = parseInt(widthInput?.value || natWidth);
  let heightPx = parseInt(heightInput?.value || natHeight);

  // If aspect ratio is locked, maintain proportions
  if (viewerState.cropAspectRatioLocked && viewerState.lastCropDimensions) {
    const lastWidth = viewerState.lastCropDimensions.width;
    const lastHeight = viewerState.lastCropDimensions.height;

    // Determine which dimension changed
    if (widthPx !== lastWidth && heightPx === lastHeight) {
      // Width changed, adjust height
      const ratio = lastHeight / lastWidth;
      heightPx = Math.round(widthPx * ratio);
    } else if (heightPx !== lastHeight && widthPx === lastWidth) {
      // Height changed, adjust width
      const ratio = lastWidth / lastHeight;
      widthPx = Math.round(heightPx * ratio);
    }
  }

  // Constrain to image bounds
  leftPx = Math.max(0, Math.min(natWidth - 10, leftPx));
  topPx = Math.max(0, Math.min(natHeight - 10, topPx));
  widthPx = Math.max(10, Math.min(natWidth - leftPx, widthPx));
  heightPx = Math.max(10, Math.min(natHeight - topPx, heightPx));

  // Store dimensions for next comparison
  viewerState.lastCropDimensions = { width: widthPx, height: heightPx };

  // Convert to percentages
  viewerState.cropData = {
    left: (leftPx / natWidth) * 100,
    top: (topPx / natHeight) * 100,
    width: (widthPx / natWidth) * 100,
    height: (heightPx / natHeight) * 100,
  };

  updateCropOverlay();
  updateCropInputs(); // Refresh to constrained values
}

function updateCropDimensionDisplay(width, height, left, top) {
  const cropInfoDiv = document.querySelector(".crop-dimensions-info");
  if (!cropInfoDiv) {
    const cropSection = document.querySelector(".crop-section");
    if (cropSection) {
      const infoDiv = document.createElement("div");
      infoDiv.className = "crop-dimensions-info";
      infoDiv.style.cssText =
        "margin-top: 10px; padding: 8px; background: rgba(59, 130, 246, 0.1); border-radius: 4px; font-size: 0.9rem; text-align: center;";
      cropSection.insertBefore(
        infoDiv,
        cropSection.querySelector(".crop-actions"),
      );
    }
  }

  const info = document.querySelector(".crop-dimensions-info");
  if (info) {
    info.innerHTML = `<div style="color: #3b82f6; font-weight: bold;">📐 Crop: ${width} × ${height}px</div><div style="color: #64748b; font-size: 0.85rem; margin-top: 4px;">Position: (${left}, ${top})</div>`;
  }
}

function updateImageInfo() {
  const imageInfo = document.querySelector(".image-info");
  const viewerImage = document.getElementById("viewerImage");
  if (imageInfo && viewerImage) {
    imageInfo.textContent = `${viewerImage.naturalWidth} × ${viewerImage.naturalHeight}px`;
  }
}

function initImageViewer() {
  // Setup viewer upload
  const viewerDropArea = document.getElementById("viewerDropArea");
  const viewerImageInput = document.getElementById("viewerImageInput");
  const selectViewerImageBtn = document.getElementById("selectViewerImageBtn");
  const viewerImagePreview = document.getElementById("viewerImagePreview");
  const openViewerBtn = document.getElementById("openViewerBtn");

  if (openViewerBtn) {
    openViewerBtn.textContent = viewerButtonTextEmpty;
  }

  if (viewerDropArea) {
    viewerDropArea.addEventListener("dragover", (e) => {
      e.preventDefault();
      viewerDropArea.classList.add("active");
    });

    viewerDropArea.addEventListener("dragleave", () => {
      viewerDropArea.classList.remove("active");
    });

    viewerDropArea.addEventListener("drop", (e) => {
      e.preventDefault();
      viewerDropArea.classList.remove("active");
      if (e.dataTransfer.files.length > 0) {
        handleViewerImageUpload(e.dataTransfer.files[0]);
      }
    });
  }

  if (selectViewerImageBtn && viewerImageInput) {
    selectViewerImageBtn.addEventListener("click", () => {
      viewerImageInput.click();
    });

    viewerImageInput.addEventListener("change", () => {
      if (viewerImageInput.files.length > 0) {
        handleViewerImageUpload(viewerImageInput.files[0]);
      }
    });
  }

  if (openViewerBtn) {
    openViewerBtn.addEventListener("click", () => {
      if (viewerState.currentImage) {
        openImageModal(viewerState.currentImage);
      } else {
        // If no image, trigger file selection
        viewerState.shouldOpenModalAfterUpload = true;
        if (viewerImageInput) {
          viewerImageInput.click();
        }
      }
    });
  }

  const sendToAssetGenLogoBtn = document.getElementById(
    "sendToAssetGenLogoBtn",
  );
  const sendToAssetGenBannerBtn = document.getElementById(
    "sendToAssetGenBannerBtn",
  );
  const sendToSvgExporterBtn = document.getElementById("sendToSvgExporterBtn");

  if (sendToAssetGenLogoBtn) {
    sendToAssetGenLogoBtn.addEventListener("click", () => {
      sendToModule("assetGenLogo");
    });
  }
  if (sendToAssetGenBannerBtn) {
    sendToAssetGenBannerBtn.addEventListener("click", () => {
      sendToModule("assetGenBanner");
    });
  }
  if (sendToSvgExporterBtn) {
    sendToSvgExporterBtn.addEventListener("click", () => {
      sendToModule("svgExporter");
    });
  }

  function handleViewerImageUpload(file) {
    if (!file || !file.type.startsWith("image/")) {
      if (window.showFeedback) {
        window.showFeedback("Please upload a valid image file.", "error");
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      viewerState.currentImage = e.target.result;
      viewerState.originalImage = e.target.result;
      viewerState.isAiGenerated = false; // Reset flag on manual upload

      const isSvg = viewerState.originalImage.startsWith("data:image/svg+xml");
      toggleViewerSendControls(isSvg); // Show controls for any uploaded SVG

      if (viewerImagePreview) {
        viewerImagePreview.innerHTML = `<img src="${e.target.result}" alt="Image Preview" style="cursor: pointer;" title="Click to open in viewer">`;
        const previewImg = viewerImagePreview.querySelector("img");
        if (previewImg) {
          previewImg.addEventListener("click", () => {
            openImageModal(viewerState.currentImage);
          });
        }
      }
      if (openViewerBtn) {
        openViewerBtn.disabled = false;
        openViewerBtn.textContent = viewerButtonTextLoaded;
      }

      if (viewerState.shouldOpenModalAfterUpload) {
        viewerState.shouldOpenModalAfterUpload = false; // Reset flag
        openImageModal(viewerState.currentImage);
      }
    };
    reader.readAsDataURL(file);
  }

  // Modal controls
  const closeViewerBtn = document.getElementById("closeViewerBtn");
  const modal = document.getElementById("imageViewerModal");

  if (closeViewerBtn && modal) {
    closeViewerBtn.addEventListener("click", closeModal);
  }
  document.addEventListener("keydown", (e) => {
    if (modal && !modal.classList.contains("hidden")) {
      if (e.key === "Escape") {
        closeModal();
      }

      // Undo/Redo shortcuts
      if (e.ctrlKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
      if (e.ctrlKey && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }

      // Prevent shortcuts when typing in inputs
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.tagName === "SELECT"
      ) {
        return;
      }

      /* @tweakable The key(s) to press to delete a selected shape or text element. */
      const deleteKeys = ["Delete", "Backspace"];
      if (
        deleteKeys.includes(e.key) &&
        (viewerState.selectedTextElement || viewerState.selectedShape)
      ) {
        e.preventDefault(); // Prevent browser back navigation on backspace

        let canDelete = true;
        if (
          viewerState.selectedShape &&
          viewerState.selectedShape.classList.contains("loaded-svg-group")
        ) {
          canDelete = false;
          if (window.showFeedback) {
            window.showFeedback(
              "The original SVG content cannot be deleted.",
              "warning",
            );
          }
        }

        if (canDelete) {
          saveStateToHistory();
          if (viewerState.selectedShape) {
            viewerState.selectedShape.remove();
            viewerState.selectedShape = null;
            exitShapeEditMode(); // Ensure edit mode is exited if the shape is deleted
            if (window.showFeedback) {
              window.showFeedback("Shape removed.", "info");
            }
          } else if (viewerState.selectedTextElement) {
            viewerState.selectedTextElement.remove();
            viewerState.selectedTextElement = null;
            if (window.showFeedback) {
              window.showFeedback("Text element removed.", "info");
            }
          }
        }
      }

      // Zoom shortcuts
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoom(1.2);
      }
      if (e.key === "-") {
        e.preventDefault();
        zoom(1 / 1.2);
      }
      if (e.key === "0") {
        e.preventDefault();
        resetZoom();
      }
    }
  });

  // Tool buttons
  const cropToolBtn = document.getElementById("cropToolBtn");
  const filterToolBtn = document.getElementById("filterToolBtn");
  const resizeToolBtn = document.getElementById("resizeToolBtn");
  const textToolBtn = document.getElementById("textToolBtn");
  const vectorizeToolBtn = document.getElementById("vectorizeToolBtn");
  const drawToolBtn = document.getElementById("drawToolBtn");
  const rasterDrawToolBtn = document.getElementById("rasterDrawToolBtn");
  const pathDeleteToolBtn = document.getElementById("pathDeleteToolBtn");
  const artboardToolBtn = document.getElementById("artboardToolBtn");
  const importSvgToolBtn = document.getElementById("importSvgToolBtn");
  const removeBackgroundToolBtn = document.getElementById(
    "removeBackgroundToolBtn",
  );
  const undoBtn = document.getElementById("undoBtn");
  const redoBtn = document.getElementById("redoBtn");

  if (cropToolBtn)
    cropToolBtn.addEventListener("click", () => activateTool("crop"));
  if (filterToolBtn)
    filterToolBtn.addEventListener("click", () => activateTool("filter"));
  if (resizeToolBtn)
    resizeToolBtn.addEventListener("click", () => activateTool("resize"));
  if (vectorizeToolBtn)
    vectorizeToolBtn.addEventListener("click", () => activateTool("vectorize"));
  if (removeBackgroundToolBtn)
    removeBackgroundToolBtn.addEventListener("click", () =>
      activateTool("remove-background"),
    );
  if (textToolBtn)
    textToolBtn.addEventListener("click", () => activateTool("text"));
  if (drawToolBtn)
    drawToolBtn.addEventListener("click", () => activateTool("draw"));
  if (rasterDrawToolBtn)
    rasterDrawToolBtn.addEventListener("click", () =>
      activateTool("rasterDraw"),
    );
  if (pathDeleteToolBtn)
    pathDeleteToolBtn.addEventListener("click", () =>
      activateTool("path-delete"),
    );
  if (artboardToolBtn)
    artboardToolBtn.addEventListener("click", () => activateTool("artboard"));
  if (importSvgToolBtn)
    importSvgToolBtn.addEventListener("click", () =>
      activateTool("import-svg"),
    );
  if (undoBtn) undoBtn.addEventListener("click", undo);
  if (redoBtn) redoBtn.addEventListener("click", redo);

  // Reload Original button
  const reloadOriginalBtn = document.getElementById("reloadOriginalBtn");
  if (reloadOriginalBtn) {
    reloadOriginalBtn.addEventListener("click", () => {
      if (viewerState.originalImage) {
        saveStateToHistory(); // Save current state for undo

        // Check if original is raster (not SVG)
        const isOriginalRaster = !viewerState.originalImage.includes("svg");

        if (isOriginalRaster) {
          // For raster images, restore directly
          viewerState.isSvg = false;
          viewerState.currentImage = viewerState.originalImage;
          const viewerImage = document.getElementById("viewerImage");
          const wrapper = document.getElementById("image-content-wrapper");

          if (wrapper && viewerImage) {
            // Just update the image src, no reload
            viewerImage.src = viewerState.originalImage;
            viewerImage.style.filter = "";

            // Update display info
            viewerImage.onload = () => {
              const filename = getCurrentFilename();
              const format = getCurrentFormat();
              updateViewerHeader(
                filename,
                format,
                viewerImage.naturalWidth,
                viewerImage.naturalHeight,
              );
              updateImageInfo();
            };
          }
        } else {
          // For SVG, need to restore via openImageModalWithContent
          viewerState.isSvg = true;
          const svgContent = atob(viewerState.originalImage.split(",")[1]);
          openImageModalWithContent(svgContent, "svg");
        }

        if (window.showFeedback) {
          window.showFeedback("✓ Original image restored!", "success");
        }
      } else {
        if (window.showFeedback) {
          window.showFeedback("No original image available", "info");
        }
      }
    });
  }

  function activateTool(toolName) {
    deactivateAllTools();
    viewerState.activeTool = toolName; // Set the active tool
    const toolBtn = document.getElementById(`${toolName}ToolBtn`);
    const toolSection = document.querySelector(`.${toolName}-section`);
    if (toolBtn) toolBtn.classList.add("active");
    if (toolSection) toolSection.classList.remove("hidden");

    // Don't disable other buttons - allow switching between tools
    // Keep all tool buttons and zoom controls active

    if (toolName === "crop") {
      showCropOverlay();
      setupCropDragHandlers();
    } else if (toolName === "vectorize") {
      setupVectorizeTool();
    } else if (toolName === "remove-background") {
      setupRemoveBackgroundTool();
    } else if (toolName === "text") {
      setupTextTool();
    } else if (toolName === "draw") {
      setupDrawTool();
    } else if (toolName === "rasterDraw") {
      if (typeof window.setupRasterDrawTool === "function") {
        window.setupRasterDrawTool();
      }
    } else if (toolName === "path-delete") {
      setupPathDeleteTool();
    } else if (toolName === "artboard") {
      setupArtboardTool();
    } else if (toolName === "import-svg") {
      setupImportSvgTool();
    }
  }

  function disableControlsExceptUndoRedo(disable) {
    // Disable/enable all tool buttons
    const toolButtons = document.querySelectorAll(
      ".tool-btn:not(#undoBtn):not(#redoBtn)",
    );
    toolButtons.forEach((btn) => {
      if (disable) {
        btn.style.opacity = "0.3";
        btn.style.pointerEvents = "none";
      } else {
        btn.style.opacity = "";
        btn.style.pointerEvents = "";
      }
    });

    // Disable/enable zoom controls
    const zoomButtons = document.querySelectorAll(
      "#zoomInBtn, #zoomOutBtn, #zoomResetBtn",
    );
    zoomButtons.forEach((btn) => {
      if (disable) {
        btn.style.opacity = "0.3";
        btn.style.pointerEvents = "none";
      } else {
        btn.style.opacity = "";
        btn.style.pointerEvents = "";
      }
    });
  }

  function deactivateAllTools() {
    // Remove active class from all tool buttons
    document
      .querySelectorAll(".tool-btn")
      .forEach((btn) => btn.classList.remove("active"));
    document
      .querySelectorAll(".tool-section")
      .forEach((section) => section.classList.add("hidden"));

    // No need to re-enable controls since we never disable them

    hideCropOverlay();
    deactivateTextTool();
    deactivateDrawTool();
    viewerState.selectedShape = null;
    exitShapeEditMode();

    // Deactivate raster draw tool
    if (typeof window.deactivateRasterDrawTool === "function") {
      window.deactivateRasterDrawTool();
    }

    // Deactivate drawing tool
    if (
      window.imageViewer &&
      typeof window.imageViewer.deactivateDrawTool === "function"
    ) {
      window.imageViewer.deactivateDrawTool();
    }

    // Exit shape editing mode
    if (
      window.imageViewer &&
      typeof window.imageViewer.exitShapeEditMode === "function"
    ) {
      window.imageViewer.exitShapeEditMode();
    }

    // Clean up path delete tool if active
    if (viewerState.pathDeleteCleanup) {
      viewerState.pathDeleteCleanup();
      viewerState.pathDeleteCleanup = null;
    }

    // Clear history for the closed image
    viewerState.undoStack = [];
    viewerState.redoStack = [];
    updateUndoRedoButtons();

    // Clear reference to pre-vectorized image
    viewerState.originalRasterImage = null;
  }

  // Function to reset viewer state when closing the modal
  function resetViewerStateOnClose() {
    /* @tweakable If true, the SVG content wrapper is cleared when the viewer closes to ensure a fresh start. */
    const clearSvgWrapperOnClose = true;

    if (viewerState.originalImage) {
      // Reset crop data state
      viewerState.cropData = { left: 0, top: 0, width: 100, height: 100 };

      // Reset zoom and pan
      resetZoom();

      // Reset text tool state
      viewerState.selectedTextElement = null;

      // Reset drawing tool state
      deactivateDrawTool();
    }

    // Exit shape editing mode on close
    exitShapeEditMode();

    // Clear the image content wrapper to ensure no SVG elements persist
    if (clearSvgWrapperOnClose) {
      const wrapper = document.getElementById("image-content-wrapper");
      if (wrapper) {
        wrapper.innerHTML = `<img id="viewerImage" src="" alt="Viewer Image">`;
      }
    }
  }

  // Crop functionality
  function showCropOverlay() {
    const overlay = document.getElementById("cropOverlay");
    if (overlay) {
      const viewerImage = document.getElementById("viewerImage");
      const browserZoom = getBrowserZoom();

      console.log("🎯 Activating Crop Tool:", {
        isMobile: isMobileDevice(),
        browserZoom: (browserZoom * 100).toFixed(0) + "%",
        imageSize: viewerImage
          ? `${viewerImage.naturalWidth}×${viewerImage.naturalHeight}`
          : "N/A",
      });

      // Save current zoom AND pan state, then reset to 1:1 view
      if (viewerImage) {
        const computedStyle = window.getComputedStyle(viewerImage);
        const matrix = new DOMMatrix(computedStyle.transform);
        viewerState.savedZoomForCrop = matrix.a || 1;
        viewerState.savedPanForCrop = { x: matrix.e || 0, y: matrix.f || 0 };

        // Reset to 100% zoom, no pan (1:1 view)
        viewerImage.style.transform = "scale(1) translate(0px, 0px)";
        viewerImage.style.transformOrigin = "center center";

        console.log("🔒 Viewer state saved and reset:", {
          previousZoom: (viewerState.savedZoomForCrop * 100).toFixed(0) + "%",
          previousPan: viewerState.savedPanForCrop,
          resetTo: "100% zoom, centered, pan disabled",
        });
      }

      // Disable zoom controls and image drag
      disableZoomControls();
      disableImageDrag();

      // Update browser zoom display in header
      updateBrowserZoomDisplay(browserZoom);

      if (window.showFeedback) {
        window.showFeedback(
          `🔒 Crop Mode: 1:1 view, drag disabled (Browser: ${(browserZoom * 100).toFixed(0)}%)`,
          "info",
        );
      }

      overlay.classList.remove("hidden");
      overlay.classList.add("active");
      resetCropOverlay();
      createPOTPresetButtons();
    }
  }

  function hideCropOverlay() {
    const overlay = document.getElementById("cropOverlay");
    if (overlay) {
      console.log("🎯 Deactivating Crop Tool");

      // Restore previous zoom AND pan
      if (viewerState.savedZoomForCrop !== null) {
        const viewerImage = document.getElementById("viewerImage");
        if (viewerImage) {
          const panX = viewerState.savedPanForCrop?.x || 0;
          const panY = viewerState.savedPanForCrop?.y || 0;
          viewerImage.style.transform = `scale(${viewerState.savedZoomForCrop}) translate(${panX}px, ${panY}px)`;

          console.log("🔓 Viewer state restored:", {
            zoom: (viewerState.savedZoomForCrop * 100).toFixed(0) + "%",
            pan: { x: panX, y: panY },
          });

          viewerState.savedZoomForCrop = null;
          viewerState.savedPanForCrop = null;
        }
      }

      // Re-enable zoom controls and image drag
      enableZoomControls();
      enableImageDrag();

      // Remove browser zoom display
      updateBrowserZoomDisplay(null);

      if (window.showFeedback) {
        window.showFeedback("🔓 Normal view restored", "success");
      }

      overlay.classList.add("hidden");
      overlay.classList.remove("active");
    }
  }

  function resetCropOverlay() {
    viewerState.cropData = { left: 10, top: 10, width: 80, height: 80 };
    updateCropOverlay();
    updateCropInputs();
  }

  function updateCropOverlay() {
    const cropRect = document.querySelector(".crop-rectangle");
    if (cropRect) {
      cropRect.style.left = `${viewerState.cropData.left}%`;
      cropRect.style.top = `${viewerState.cropData.top}%`;
      cropRect.style.width = `${viewerState.cropData.width}%`;
      cropRect.style.height = `${viewerState.cropData.height}%`;
    }
  }

  function updateCropInputs() {
    const viewerImage = document.getElementById("viewerImage");
    if (!viewerImage || !viewerImage.naturalWidth) return;

    const imgWidth = viewerImage.naturalWidth;
    const imgHeight = viewerImage.naturalHeight;

    // Calculate actual pixel values from percentages
    const leftPx = Math.round((viewerState.cropData.left / 100) * imgWidth);
    const topPx = Math.round((viewerState.cropData.top / 100) * imgHeight);
    const widthPx = Math.round((viewerState.cropData.width / 100) * imgWidth);
    const heightPx = Math.round(
      (viewerState.cropData.height / 100) * imgHeight,
    );

    const inputs = ["cropLeft", "cropTop", "cropWidth", "cropHeight"];
    const values = [leftPx, topPx, widthPx, heightPx];

    inputs.forEach((id, index) => {
      const input = document.getElementById(id);
      if (input) {
        input.value = values[index];
        // Store max values for validation
        if (index === 0 || index === 2) {
          input.max = imgWidth;
        } else if (index === 1 || index === 3) {
          input.max = imgHeight;
        }
      }
    });

    // Update crop info display
    updateCropDimensionDisplay(widthPx, heightPx, leftPx, topPx);
  }

  function updateCropDimensionDisplay(width, height, left, top) {
    const cropInfoDiv = document.querySelector(".crop-dimensions-info");
    if (!cropInfoDiv) {
      const cropSection = document.querySelector(".crop-section");
      if (cropSection) {
        const infoDiv = document.createElement("div");
        infoDiv.className = "crop-dimensions-info";
        infoDiv.style.cssText =
          "margin-top: 10px; padding: 8px; background: rgba(59, 130, 246, 0.1); border-radius: 4px; font-size: 0.9rem; text-align: center;";
        cropSection.insertBefore(
          infoDiv,
          cropSection.querySelector(".crop-actions"),
        );
      }
    }

    const info = document.querySelector(".crop-dimensions-info");
    if (info) {
      info.innerHTML = `<div style="color: #3b82f6; font-weight: bold;">📐 Crop: ${width} × ${height}px</div><div style="color: #64748b; font-size: 0.85rem; margin-top: 4px;">Position: (${left}, ${top})</div>`;
    }
  }
  function updateImageInfo() {
    const imageInfo = document.querySelector(".image-info");
    const viewerImage = document.getElementById("viewerImage");
    if (imageInfo && viewerImage) {
      imageInfo.textContent = `${viewerImage.naturalWidth} × ${viewerImage.naturalHeight}px`;
    }
  }
  ["cropLeft", "cropTop", "cropWidth", "cropHeight"].forEach((id, index) => {
    const input = document.getElementById(id);
    if (input) {
      input.addEventListener("change", () => {
        const keys = ["left", "top", "width", "height"];
        let value = Math.max(0, Math.min(100, parseInt(input.value) || 0));
        if (keys[index] === "width" || keys[index] === "height") {
          value = Math.max(viewerState.minCropSize, value);
        }
        viewerState.cropData[keys[index]] = value;
        updateCropOverlay();
        updateCropInputs();
      });

      input.addEventListener("input", () => {
        const keys = ["left", "top", "width", "height"];
        let value = Math.max(0, Math.min(100, parseInt(input.value) || 0));
        if (keys[index] === "width" || keys[index] === "height") {
          value = Math.max(viewerState.minCropSize, value);
        }
        viewerState.cropData[keys[index]] = value;
        updateCropOverlay();
      });
    }
  });

  // Crop action buttons
  const applyCropBtn = document.getElementById("applyCropBtn");
  const resetCropBtn = document.getElementById("resetCropBtn");

  if (applyCropBtn) {
    applyCropBtn.addEventListener("click", applyCrop);
  }

  if (resetCropBtn) {
    resetCropBtn.addEventListener("click", resetCropOverlay);
  }

  // Manual dimension input changes for crop
  const cropLeft = document.getElementById("cropLeft");
  const cropTop = document.getElementById("cropTop");
  const cropWidth = document.getElementById("cropWidth");
  const cropHeight = document.getElementById("cropHeight");

  if (cropLeft) cropLeft.addEventListener("input", updateCropFromInputs);
  if (cropTop) cropTop.addEventListener("input", updateCropFromInputs);
  if (cropWidth) cropWidth.addEventListener("input", updateCropFromInputs);
  if (cropHeight) cropHeight.addEventListener("input", updateCropFromInputs);

  // Aspect ratio lock toggle
  const cropRatioLockBtn = document.getElementById("cropRatioLockBtn");
  if (cropRatioLockBtn) {
    cropRatioLockBtn.addEventListener("click", () => {
      viewerState.cropAspectRatioLocked = !viewerState.cropAspectRatioLocked;
      cropRatioLockBtn.textContent = viewerState.cropAspectRatioLocked
        ? "🔒"
        : "🔓";
      cropRatioLockBtn.title = viewerState.cropAspectRatioLocked
        ? "Unlock Aspect Ratio"
        : "Lock Aspect Ratio";

      // Store current dimensions when locking
      if (viewerState.cropAspectRatioLocked) {
        const widthPx = parseInt(cropWidth?.value || 100);
        const heightPx = parseInt(cropHeight?.value || 100);
        viewerState.lastCropDimensions = { width: widthPx, height: heightPx };
      }
    });
  }

  // Zoom controls
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomResetBtn = document.getElementById("zoomResetBtn");
  const imageDisplayArea = document.querySelector(".image-display-area");

  if (zoomInBtn) zoomInBtn.addEventListener("click", () => zoom(1.2));
  if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => zoom(1 / 1.2));
  if (zoomResetBtn) zoomResetBtn.addEventListener("click", resetZoom);
  if (imageDisplayArea) {
    imageDisplayArea.addEventListener("wheel", handleWheelZoom, {
      passive: false,
    });
    imageDisplayArea.addEventListener("mousedown", startPan);
    imageDisplayArea.addEventListener("mousemove", pan);
    imageDisplayArea.addEventListener("mouseup", endPan);
    imageDisplayArea.addEventListener("mouseleave", endPan);
  }

  async function applyCrop() {
    try {
      const viewerImage = document.getElementById("viewerImage");
      if (!viewerImage || !viewerState.currentImage) return;

      saveStateToHistory();

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const cropX = (viewerState.cropData.left / 100) * img.width;
        const cropY = (viewerState.cropData.top / 100) * img.height;
        const cropWidth = (viewerState.cropData.width / 100) * img.width;
        const cropHeight = (viewerState.cropData.height / 100) * img.height;

        canvas.width = cropWidth;
        canvas.height = cropHeight;

        ctx.drawImage(
          img,
          cropX,
          cropY,
          cropWidth,
          cropHeight,
          0,
          0,
          cropWidth,
          cropHeight,
        );

        const croppedDataUrl = canvas.toDataURL("image/png");
        viewerState.currentImage = croppedDataUrl;
        viewerImage.src = croppedDataUrl;
        updateResizeInputsFromImage(cropWidth, cropHeight);
        if (window.showFeedback) {
          window.showFeedback("Crop applied successfully!", "success");
        }
        updateImageInfo();
      };
      img.onerror = () => {
        if (window.showFeedback) {
          window.showFeedback(
            "Error: Could not crop image (CORS restriction)",
            "error",
          );
        }
      };
      img.src = viewerState.currentImage;
    } catch (error) {
      console.error("Crop error:", error);
      if (window.showFeedback) {
        window.showFeedback("Error applying crop: " + error.message, "error");
      }
    }
  }

  function updateResizeInputsFromImage(width, height) {
    const resizeWidth = document.getElementById("resizeWidth");
    const resizeHeight = document.getElementById("resizeHeight");
    if (resizeWidth && resizeHeight) {
      resizeWidth.value = Math.round(width || 800);
      resizeHeight.value = Math.round(height || 600);
    }
  }
  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const filterValue = btn.dataset.filter;
      viewerState.currentFilter = filterValue;
      viewerState.filterPreviewMode = true;
      previewFilterWithIntensity(filterValue, viewerState.filterIntensity);
      document
        .querySelectorAll(".filter-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  // Filter intensity slider
  const filterIntensitySlider = document.getElementById(
    "filterIntensitySlider",
  );
  const filterIntensityValue = document.getElementById("filterIntensityValue");
  if (filterIntensitySlider && filterIntensityValue) {
    filterIntensitySlider.addEventListener("input", (e) => {
      viewerState.filterIntensity = parseInt(e.target.value);
      filterIntensityValue.textContent = viewerState.filterIntensity;
      if (viewerState.currentFilter !== "none") {
        viewerState.filterPreviewMode = true;
        previewFilterWithIntensity(
          viewerState.currentFilter,
          viewerState.filterIntensity,
        );
      }
    });
  }

  // Apply Filter button - commits the preview to history
  const applyFilterBtn = document.getElementById("applyFilterBtn");
  if (applyFilterBtn) {
    applyFilterBtn.addEventListener("click", () => {
      if (
        !viewerState.filterPreviewMode ||
        viewerState.currentFilter === "none"
      ) {
        if (window.showFeedback) {
          window.showFeedback("No filter to apply", "info");
        }
        return;
      }

      commitFilterToImage();
      if (window.showFeedback) {
        window.showFeedback(
          `✓ ${viewerState.currentFilter} filter applied!`,
          "success",
        );
      }
    });
  }

  // Reset Filter button - cancels preview
  const resetFilterBtn = document.getElementById("resetFilterBtn");
  if (resetFilterBtn) {
    resetFilterBtn.addEventListener("click", () => {
      resetFilterPreview();
      if (window.showFeedback) {
        window.showFeedback("Filter preview reset", "info");
      }
    });
  }

  function previewFilterWithIntensity(filterType, intensity) {
    const viewerImage = document.getElementById("viewerImage");
    if (!viewerImage) return;

    // Reset to original when selecting "none"
    if (filterType === "none") {
      resetFilterPreview();
      return;
    }

    // Work from current committed image (allows stacking)
    const sourceImage = viewerState.currentImage;

    // For SVG, apply CSS filter (preview only)
    if (viewerState.isSvg) {
      const svg = document.querySelector("#image-content-wrapper svg");
      if (svg) {
        svg.style.filter = buildFilterString(filterType, intensity);
      }
      return;
    }

    // For raster images, show preview via CSS filter (fast)
    viewerImage.style.filter = buildFilterString(filterType, intensity);
  }

  function commitFilterToImage() {
    const viewerImage = document.getElementById("viewerImage");
    if (!viewerImage || !viewerState.filterPreviewMode) return;

    saveStateToHistory();

    const filterType = viewerState.currentFilter;
    const intensity = viewerState.filterIntensity;

    // For SVG, CSS filter is the only option (already applied)
    if (viewerState.isSvg) {
      viewerState.filterPreviewMode = false;
      return;
    }

    // For raster images, bake the filter into the image permanently
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;

      // Special canvas-based filters
      if (filterType === "pixelate") {
        applyPixelateEffect(ctx, img, intensity);
      } else if (filterType === "edge-detect") {
        applyEdgeDetect(ctx, img, intensity);
      } else if (filterType === "posterize") {
        applyPosterize(ctx, img, intensity);
      } else {
        // Standard CSS filters
        ctx.filter = buildFilterString(filterType, intensity);
        ctx.drawImage(img, 0, 0);
      }

      const filteredDataUrl = canvas.toDataURL("image/png");
      viewerState.currentImage = filteredDataUrl;
      viewerImage.src = filteredDataUrl;
      viewerImage.style.filter = ""; // Clear CSS filter since it's now baked in

      // Reset to "Original" button and clear preview mode
      viewerState.filterPreviewMode = false;
      viewerState.currentFilter = "none";
      document
        .querySelectorAll(".filter-btn")
        .forEach((b) => b.classList.remove("active"));
      document
        .querySelector('.filter-btn[data-filter="none"]')
        ?.classList.add("active");
    };

    img.src = viewerState.currentImage;
  }

  function resetFilterPreview() {
    const viewerImage = document.getElementById("viewerImage");
    if (!viewerImage) return;

    // Clear CSS filters
    viewerImage.style.filter = "";

    if (viewerState.isSvg) {
      const svg = document.querySelector("#image-content-wrapper svg");
      if (svg) {
        svg.style.filter = "";
      }
    }

    // Reset state
    viewerState.filterPreviewMode = false;
    viewerState.currentFilter = "none";
    document
      .querySelectorAll(".filter-btn")
      .forEach((b) => b.classList.remove("active"));
    document
      .querySelector('.filter-btn[data-filter="none"]')
      ?.classList.add("active");
  }

  function buildFilterString(filterType, intensity) {
    const percent = intensity / 100;

    switch (filterType) {
      case "grayscale":
        return `grayscale(${percent * 100}%)`;
      case "sepia":
        return `sepia(${percent * 100}%)`;
      case "invert":
        return `invert(${percent * 100}%)`;
      case "blur":
        return `blur(${Math.round(percent * 10)}px)`;
      case "brightness":
        return `brightness(${50 + percent * 150}%)`;
      case "contrast":
        return `contrast(${50 + percent * 150}%)`;
      case "saturate":
        return `saturate(${percent * 200}%)`;
      case "hue-rotate":
        return `hue-rotate(${Math.round(percent * 360)}deg)`;
      default:
        return "";
    }
  }

  function applyPixelateEffect(ctx, img, intensity) {
    const size = Math.max(1, Math.round(20 - (intensity / 100) * 19));
    const w = img.width;
    const h = img.height;

    ctx.imageSmoothingEnabled = false;
    const tempCanvas = document.createElement("canvas");
    const tempCtx = tempCanvas.getContext("2d");
    tempCanvas.width = Math.ceil(w / size);
    tempCanvas.height = Math.ceil(h / size);

    tempCtx.drawImage(img, 0, 0, tempCanvas.width, tempCanvas.height);
    ctx.drawImage(
      tempCanvas,
      0,
      0,
      tempCanvas.width,
      tempCanvas.height,
      0,
      0,
      w,
      h,
    );
  }

  function applyEdgeDetect(ctx, img, intensity) {
    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, img.width, img.height);
    const data = imageData.data;
    const w = img.width;
    const threshold = (100 - intensity) * 2;

    const grayscale = new Uint8ClampedArray(data.length);
    for (let i = 0; i < data.length; i += 4) {
      const gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      grayscale[i] = grayscale[i + 1] = grayscale[i + 2] = gray;
      grayscale[i + 3] = data[i + 3];
    }

    for (let y = 1; y < img.height - 1; y++) {
      for (let x = 1; x < img.width - 1; x++) {
        const idx = (y * w + x) * 4;
        const gx =
          -grayscale[idx - 4] +
          grayscale[idx + 4] +
          -2 * grayscale[((y - 1) * w + x) * 4] +
          2 * grayscale[((y + 1) * w + x) * 4] +
          -grayscale[((y - 1) * w + x - 1) * 4] +
          grayscale[((y + 1) * w + x + 1) * 4];
        const gy =
          -grayscale[((y - 1) * w + x) * 4] +
          grayscale[((y + 1) * w + x) * 4] +
          -2 * grayscale[idx - 4] +
          2 * grayscale[idx + 4] +
          -grayscale[((y - 1) * w + x - 1) * 4] +
          grayscale[((y - 1) * w + x + 1) * 4];
        const magnitude = Math.sqrt(gx * gx + gy * gy);
        const edge = magnitude > threshold ? 255 : 0;
        data[idx] = data[idx + 1] = data[idx + 2] = edge;
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  function applyPosterize(ctx, img, intensity) {
    const levels = Math.max(2, Math.round(2 + (intensity / 100) * 14));
    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, img.width, img.height);
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.floor(data[i] / (256 / levels)) * (256 / levels);
      data[i + 1] = Math.floor(data[i + 1] / (256 / levels)) * (256 / levels);
      data[i + 2] = Math.floor(data[i + 2] / (256 / levels)) * (256 / levels);
    }
    ctx.putImageData(imageData, 0, 0);
  }
  const resizeWidth = document.getElementById("resizeWidth");
  const resizeHeight = document.getElementById("resizeHeight");
  const resizeScale = document.getElementById("resizeScale");
  const applyResizeBtn = document.getElementById("applyResizeBtn");
  const downloadResizedBtn = document.getElementById("downloadResizedBtn");
  const resizeAspectLockBtn = document.getElementById("resizeAspectLockBtn");
  const resizeAlgorithm = document.getElementById("resizeAlgorithm");
  const resizeFitMode = document.getElementById("resizeFitMode");

  // Aspect ratio lock state (default: locked)
  let resizeAspectLocked = true;

  // Aspect ratio lock toggle
  if (resizeAspectLockBtn) {
    resizeAspectLockBtn.addEventListener("click", () => {
      resizeAspectLocked = !resizeAspectLocked;
      resizeAspectLockBtn.textContent = resizeAspectLocked ? "🔒" : "🔓";
      resizeAspectLockBtn.title = resizeAspectLocked
        ? "Unlock Aspect Ratio"
        : "Lock Aspect Ratio";
    });
  }

  // Width/Height input handlers with aspect ratio lock
  if (resizeWidth && resizeHeight) {
    resizeWidth.addEventListener("input", () => {
      if (resizeAspectLocked) {
        updateResizeAspectRatio("width");
      }
      updateResizeScale();
    });

    resizeHeight.addEventListener("input", () => {
      if (resizeAspectLocked) {
        updateResizeAspectRatio("height");
      }
      updateResizeScale();
    });
  }

  // Scale percentage input
  if (resizeScale && resizeWidth && resizeHeight) {
    resizeScale.addEventListener("input", () => {
      const viewerImage = document.getElementById("viewerImage");
      if (!viewerImage) return;

      const scale = parseInt(resizeScale.value) / 100;
      resizeWidth.value = Math.round(viewerImage.naturalWidth * scale);
      resizeHeight.value = Math.round(viewerImage.naturalHeight * scale);
    });
  }

  function updateResizeAspectRatio(changedDimension) {
    const viewerImage = document.getElementById("viewerImage");
    if (!viewerImage || !resizeWidth || !resizeHeight) return;

    const aspectRatio = viewerImage.naturalWidth / viewerImage.naturalHeight;
    if (changedDimension === "width") {
      const newWidth = parseInt(resizeWidth.value);
      resizeHeight.value = Math.round(newWidth / aspectRatio);
    } else {
      const newHeight = parseInt(resizeHeight.value);
      resizeWidth.value = Math.round(newHeight * aspectRatio);
    }
  }

  function updateResizeScale() {
    const viewerImage = document.getElementById("viewerImage");
    if (!viewerImage || !resizeWidth || !resizeScale) return;

    const scale =
      (parseInt(resizeWidth.value) / viewerImage.naturalWidth) * 100;
    resizeScale.value = Math.round(scale);
  }

  // Preset size buttons
  document.querySelectorAll(".resize-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const size = btn.dataset.size;
      const viewerImage = document.getElementById("viewerImage");
      if (size === "original" && viewerImage) {
        if (resizeWidth) resizeWidth.value = viewerImage.naturalWidth;
        if (resizeHeight) resizeHeight.value = viewerImage.naturalHeight;
      } else {
        const [width, height] = size.split("x").map(Number);
        if (resizeWidth) resizeWidth.value = width;
        if (resizeHeight) resizeHeight.value = height;
      }
      updateResizeScale();
    });
  });

  // Add event listeners to all text tool inputs to apply changes to selected text
  const textToolInputs = document.querySelectorAll(
    ".text-section .control-group input, .text-section .control-group select, .text-section .control-group textarea",
  );
  textToolInputs.forEach((input) => {
    const eventType =
      input.type === "range" || input.type === "color" ? "input" : "change";
    input.addEventListener(eventType, () => {
      if (viewerState.selectedTextElement) {
        applyCurrentStylesToText(viewerState.selectedTextElement);
      }
    });
  });

  if (applyResizeBtn) {
    applyResizeBtn.addEventListener("click", applyResize);
  }

  if (downloadResizedBtn) {
    downloadResizedBtn.addEventListener("click", downloadResizedImage);
  }

  function updateAspectRatio(changedDimension) {
    const viewerImage = document.getElementById("viewerImage");
    if (!viewerImage || !resizeWidth || !resizeHeight) return;

    const aspectRatio = viewerImage.naturalWidth / viewerImage.naturalHeight;
    if (changedDimension === "width") {
      const newWidth = parseInt(resizeWidth.value);
      resizeHeight.value = Math.round(newWidth / aspectRatio);
    } else {
      const newHeight = parseInt(resizeHeight.value);
      resizeWidth.value = Math.round(newHeight * aspectRatio);
    }
  }

  // Preset size buttons
  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const size = btn.dataset.size;
      const viewerImage = document.getElementById("viewerImage");
      if (size === "original" && viewerImage) {
        if (resizeWidth) resizeWidth.value = viewerImage.naturalWidth;
        if (resizeHeight) resizeHeight.value = viewerImage.naturalHeight;
      } else {
        const [width, height] = size.split("x").map(Number);
        if (resizeWidth) resizeWidth.value = width;
        if (resizeHeight) resizeHeight.value = height;
      }
    });
  });

  // Download buttons
  const downloadOriginalBtn = document.getElementById("downloadOriginalBtn");
  const downloadEditedBtn = document.getElementById("downloadEditedBtn");
  const sendToGalleryBtn = document.getElementById("sendToGalleryBtn");

  // Helper function to get selected download format
  function getSelectedDownloadFormat() {
    const formatSelect = document.getElementById("exportFormatSelect");
    return formatSelect ? formatSelect.value : "png";
  }

  if (downloadOriginalBtn) {
    downloadOriginalBtn.addEventListener("click", () => {
      if (viewerState.originalImage) {
        const selectedFormat = getSelectedDownloadFormat();
        downloadImageInFormat(
          viewerState.originalImage,
          "original-image",
          selectedFormat,
        );
      }
    });
  }

  if (sendToGalleryBtn) {
    sendToGalleryBtn.addEventListener("click", async () => {
      let imageToSend = viewerState.currentImage;
      let imageName = getCurrentFilename();

      // If it's an SVG with raster draw tool active, create composite
      if (
        viewerState.isSvg &&
        window.getSvgRasterCompositeImage &&
        typeof window.getSvgRasterCompositeImage === "function"
      ) {
        const compositeImage = await window.getSvgRasterCompositeImage();
        if (compositeImage) {
          imageToSend = compositeImage;
          imageName = imageName + "_edited";
          console.log("🎨 Created SVG+raster composite for gallery");
        }
        // If no raster composite, serialize SVG to capture vector edits
        else {
          const wrapper = document.getElementById("image-content-wrapper");
          const svgElement = wrapper.querySelector("svg");
          if (svgElement) {
            const originalTransform = wrapper.style.transform;
            wrapper.style.transform = "translate(0px, 0px) scale(1)";

            const serializer = new XMLSerializer();
            const svgString = serializer.serializeToString(svgElement);
            imageToSend = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgString)))}`;

            wrapper.style.transform = originalTransform;
            imageName = imageName || "Edited SVG";
            console.log("✏️ Serialized SVG with drawings for gallery");
          }
        }
      }
      // For raster images, check for raster draw composite
      else if (
        window.getRasterCompositeImage &&
        typeof window.getRasterCompositeImage === "function"
      ) {
        const compositeImage = window.getRasterCompositeImage();
        if (compositeImage) {
          imageToSend = compositeImage;
          imageName = imageName + "_edited";
          console.log("🎨 Created raster composite for gallery");
        }
      }

      // Add suffix if not already added
      if (!imageName.endsWith("_edited") && !viewerState.isSvg) {
        imageName = imageName + "_edited";
      }

      // Add or update in gallery
      if (window.imageGallery) {
        let imageId;

        // If we have a gallery item ID, update it
        if (
          viewerState.galleryItemId &&
          window.imageGallery.updateGalleryItem
        ) {
          const updated = window.imageGallery.updateGalleryItem(
            viewerState.galleryItemId,
            imageToSend,
            imageName,
          );
          if (updated) {
            imageId = viewerState.galleryItemId;
            console.log(`✅ Updated gallery item: ${imageId}`);
            if (window.showFeedback) {
              window.showFeedback(
                `Gallery item updated successfully!`,
                "success",
              );
            }
          }
        }

        // Otherwise add as new item
        if (!imageId && window.imageGallery.addGeneratedImage) {
          imageId = window.imageGallery.addGeneratedImage(
            imageToSend,
            imageName,
          );
          console.log(`✅ Sent to gallery with ID: ${imageId}`);
          if (window.showFeedback) {
            if (imageId) {
              window.showFeedback(
                `Image added to gallery successfully!`,
                "success",
              );
            } else {
              window.showFeedback(
                `Could not add to gallery (may be full)`,
                "warning",
              );
            }
          }
        }
      } else {
        console.error("Gallery not available");
        if (window.showFeedback) {
          window.showFeedback(`Gallery not available`, "error");
        }
      }
    });
  }

  if (downloadEditedBtn) {
    downloadEditedBtn.addEventListener("click", async () => {
      let imageToDownload = viewerState.currentImage;

      // If it's an SVG with raster draw tool active, create composite
      if (
        viewerState.isSvg &&
        window.getSvgRasterCompositeImage &&
        typeof window.getSvgRasterCompositeImage === "function"
      ) {
        const compositeImage = await window.getSvgRasterCompositeImage();
        if (compositeImage) {
          imageToDownload = compositeImage;
          console.log("🎨 Created SVG+raster composite for download");
        }
        // If no raster composite, serialize SVG to capture vector edits
        else {
          const wrapper = document.getElementById("image-content-wrapper");
          const svgElement = wrapper.querySelector("svg");
          if (svgElement) {
            const originalTransform = wrapper.style.transform;
            wrapper.style.transform = "translate(0px, 0px) scale(1)";

            const serializer = new XMLSerializer();
            const svgString = serializer.serializeToString(svgElement);
            imageToDownload = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgString)))}`;

            wrapper.style.transform = originalTransform;
            console.log("✏️ Serialized SVG with drawings for download");
          }
        }
      }
      // For raster images, check for raster draw composite
      else if (
        window.getRasterCompositeImage &&
        typeof window.getRasterCompositeImage === "function"
      ) {
        const compositeImage = window.getRasterCompositeImage();
        if (compositeImage) {
          imageToDownload = compositeImage;
          console.log("🎨 Created raster composite for download");
        }
      }

      if (imageToDownload) {
        const selectedFormat = getCurrentFormat();
        const filename = getCurrentFilename();
        await downloadImageInFormat(imageToDownload, filename, selectedFormat);
      }
    });
  }

  // Background color picker for viewer (synced between toolbar and settings)
  // Moved to initBackgroundColorPicker() function called when modal opens

  // Format selector change listener
  const exportFormatSelect = document.getElementById("exportFormatSelect");
  if (exportFormatSelect) {
    exportFormatSelect.addEventListener("change", () => {
      const selectedFormat = exportFormatSelect.value;
      const formatBadge = document.getElementById("viewerFormatBadge");
      if (formatBadge) {
        // Extract current size if present
        const currentText = formatBadge.textContent;
        const sizeMatch = currentText.match(/\((\d+×\d+)\)/);
        const sizeText = sizeMatch ? ` ${sizeMatch[0]}` : "";

        formatBadge.textContent = selectedFormat.toUpperCase() + sizeText;
        formatBadge.className = "format-badge";
        formatBadge.classList.add(selectedFormat.toLowerCase());
      }
    });
  }

  async function downloadImageInFormat(dataUrl, baseName, format) {
    const filename = `${baseName}.${format}`;

    // If it's an SVG and we want an SVG, handle it specially
    if (viewerState.isSvg && format === "svg") {
      const wrapper = document.getElementById("image-content-wrapper");
      const svgElement = wrapper.querySelector("svg");
      if (svgElement) {
        // Serialize the current SVG DOM
        const serializer = new XMLSerializer();
        // Use a clone to avoid modifying the displayed SVG's attributes for serialization
        const svgToSerialize = svgElement.cloneNode(true);
        const svgString = serializer.serializeToString(svgToSerialize);
        // Use unescape and encodeURIComponent for robust base64 encoding
        const updatedSvgDataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgString)))}`;
        downloadTextAsFile(svgString, filename, "image/svg+xml");
        if (window.showFeedback) {
          window.showFeedback(`Downloaded as SVG!`, "success");
        }
        return;
      }
    }

    try {
      if (format === "svg") {
        await downloadAsSvg(dataUrl, filename);
      } else {
        await convertAndDownloadImage(dataUrl, format, filename);
      }
      if (window.showFeedback) {
        window.showFeedback(
          `Downloaded as ${format.toUpperCase()}!`,
          "success",
        );
      }
    } catch (error) {
      console.error(`Error downloading as ${format}:`, error);
      if (window.showFeedback) {
        window.showFeedback(`Download failed: ${error.message}`, "error");
      }
    }
  }

  async function downloadAsSvg(dataUrl, filename) {
    try {
      if (dataUrl.startsWith("data:image/svg+xml")) {
        const svgContent = atob(dataUrl.split(",")[1]);
        downloadTextAsFile(svgContent, filename, "image/svg+xml");
        return;
      }

      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise((resolve, reject) => {
        img.onload = () => {
          const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" 
     width="${img.width}" height="${img.height}" viewBox="0 0 ${img.width} ${img.height}">
    <title>Converted Image</title>
    <desc>Converted from raster format</desc>
    <image xlink:href="${dataUrl}" width="${img.width}" height="${img.height}"/>
</svg>`;
          downloadTextAsFile(svgContent, filename, "image/svg+xml");
          resolve();
        };
        img.onerror = () =>
          reject(new Error("Failed to load image for SVG conversion"));
        img.src = dataUrl;
      });
    } catch (error) {
      throw new Error(`SVG conversion failed: ${error.message}`);
    }
  }

  async function convertAndDownloadImage(dataUrl, format, filename) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d");
          if (format === "jpg" || format === "jpeg") {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(img, 0, 0);
          let convertedDataUrl;
          switch (format) {
            case "png":
              convertedDataUrl = canvas.toDataURL("image/png");
              break;
            case "jpg":
            case "jpeg":
              convertedDataUrl = canvas.toDataURL("image/jpeg", 0.95);
              break;
            case "webp":
              convertedDataUrl = canvas.toDataURL("image/webp", 0.9);
              break;
            default:
              throw new Error(`Unsupported format: ${format}`);
          }
          downloadImage(convertedDataUrl, filename);
          resolve();
        } catch (error) {
          reject(error);
        }
      };
      img.onerror = () => {
        reject(new Error("Failed to load image for conversion"));
      };
      img.src = dataUrl;
    });
  }
  injectAiSvgGenerator();
  // Initialize AI Background Generator
  if (window.initAiBackgroundGenerator) {
    window.initAiBackgroundGenerator();
  }
}

function updateResizeInputsFromImage(width, height) {
  const resizeWidth = document.getElementById("resizeWidth");
  const resizeHeight = document.getElementById("resizeHeight");
  if (resizeWidth && resizeHeight) {
    /* @tweakable default width for the resize tool when no image dimension is available */
    resizeWidth.value = Math.round(width || 800);
    /* @tweakable default height for the resize tool when no image dimension is available */
    resizeHeight.value = Math.round(height || 600);
  }
}

function injectAiSvgGenerator() {
  // Create the modal if it doesn't exist
  if (!document.getElementById("aiSvgGeneratorModal")) {
    createAiSvgGeneratorModal();
  }

  // The button is now in the main gallery section (managed by imageGallery.js)
  // Just ensure the modal exists
}

function createAiSvgGeneratorModal() {
  if (document.getElementById("aiSvgGeneratorModal")) return;

  const container = document.getElementById("aiInlinePanelContainer");
  const panel = document.createElement("div");
  panel.id = "aiSvgGeneratorModal";
  panel.className = "ai-svg-inline-panel hidden";
  panel.innerHTML = `
        <div class="ai-inline-grid">
            <!-- LEFT col: all settings full-width -->
            <div class="ai-inline-col ai-inline-controls">
                <div class="ai-col-label">⚙️ Settings</div>
                <div class="ai-ctrl-2col">
                    <div class="control-group">
                        <label for="aiColorCount">Colors:</label>
                        <select id="aiColorCount">
                            ${viewerState.aiColorOptions
                              .map(
                                (option) =>
                                  `<option value="${option.value}"${option.value === "16" ? " selected" : ""}>${option.label}</option>`,
                              )
                              .join("")}
                        </select>
                    </div>
                    <div class="control-group">
                        <label for="aiStyle">Style:</label>
                        <select id="aiStyle">
                            ${viewerState.aiStyleOptions
                              .map(
                                (option) =>
                                  `<option value="${option.value}"${option.value === "outlined" ? " selected" : ""}>${option.label}</option>`,
                              )
                              .join("")}
                        </select>
                    </div>
                    <div class="control-group">
                        <label for="aiSizePreset">Size:</label>
                        <select id="aiSizePreset">
                            <option value="512x512" selected>Logo (512×512)</option>
                            <option value="1024x1024">Icon Large (1024×1024)</option>
                            <option value="256x256">Icon Small (256×256)</option>
                            <option value="1920x1080">Banner HD</option>
                            <option value="800x600">Thumbnail</option>
                            <option value="2048x2048">Print (2048×2048)</option>
                        </select>
                    </div>
                    <div class="control-group">
                        <label for="aiComplexity">Complexity:</label>
                        <select id="aiComplexity">
                            ${viewerState.aiComplexityOptions
                              .map(
                                (option) =>
                                  `<option value="${option.value}"${option.value === "moderate" ? " selected" : ""}>${option.label}</option>`,
                              )
                              .join("")}
                        </select>
                    </div>
                </div>
                <div class="control-group ai-ctrl-full">
                    <label for="aiStrokeWidth">Stroke Width:</label>
                    <div class="range-with-value">
                        <input type="range" id="aiStrokeWidth" min="0" max="5" step="0.5" value="1">
                        <span id="aiStrokeWidthValue">1</span>
                    </div>
                </div>
                <div class="control-group ai-ctrl-full">
                    <label for="aiPathOmit">Path Detail:</label>
                    <div class="range-with-value">
                        <input type="range" id="aiPathOmit" min="0" max="32" step="1" value="8">
                        <span id="aiPathOmitValue">8</span>
                    </div>
                </div>
                <div class="control-group ai-ctrl-full">
                    <label><input type="checkbox" id="aiTransparentBg" checked> Transparent Background</label>
                </div>
                <div class="control-group ai-ctrl-full">
                    <label for="aiCustomPrompt">Custom Prompt:</label>
                    <textarea id="aiCustomPrompt" placeholder="Optional: extra details or overrides" rows="2"></textarea>
                </div>
            </div>
            <!-- RIGHT col: preview only + side-by-side action buttons -->
            <div class="ai-inline-col ai-inline-preview">
                <div class="ai-col-label">
                    🖼 Preview
                    <button id="aiSvgZoomPreviewBtn" class="icon-btn" title="View at actual size" style="margin-left:auto;padding:2px 8px;font-size:0.8em;">🔍 1:1</button>
                </div>
                <div id="aiPreviewContainer" class="ai-preview-box">
                    <span class="preview-placeholder">Preview will appear here</span>
                </div>
                <div class="ai-action-row">
                    <button id="generateAiBtn" class="primary-btn">🤖 Generate</button>
                    <button id="useGeneratedSvgBtn" class="primary-btn" disabled>✅ Use SVG</button>
                </div>
                <div class="ai-download-section" style="display:none;margin-top:6px;">
                    <div class="ai-download-formats">
                        <button class="ai-format-btn secondary-btn" data-format="svg" data-vectorized="true">💾 SVG Vector</button>
                    </div>
                </div>
            </div>
        </div>
        <button id="closeAiGeneratorBtn" class="ai-inline-close" title="Close panel">✕ Close</button>
    `;

  (container || document.body).appendChild(panel);
  setupAiGeneratorEventListeners();
  createAiSvgZoomPreviewModal();
}

function createAiSvgZoomPreviewModal() {
  if (document.getElementById("aiSvgZoomPreviewModal")) return;

  const modal = document.createElement("div");
  modal.id = "aiSvgZoomPreviewModal";
  modal.className = "ai-zoom-preview-modal hidden";
  modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.95);
        z-index: 10001;
        align-items: center;
        justify-content: center;
        flex-direction: column;
        padding: 20px;
    `;

  modal.innerHTML = `
        <div style="position: absolute; top: 20px; right: 20px; display: flex; gap: 10px; align-items: center; z-index: 10;">
            <div id="aiSvgFormatToggle" style="display: none; align-items: center; gap: 4px; background: rgba(30, 30, 50, 0.9); padding: 4px; border-radius: 6px;">
                <button id="aiSvgTogglePng" class="icon-btn" title="Show PNG" 
                        style="padding: 6px 12px; font-size: 0.85em; background: rgba(59, 130, 246, 0.2); border: 1px solid rgba(59, 130, 246, 0.5);">
                    🖼️ PNG
                </button>
                <button id="aiSvgToggleSvg" class="icon-btn" title="Show SVG" 
                        style="padding: 6px 12px; font-size: 0.85em; background: rgba(139, 92, 246, 0.4); border: 1px solid rgba(139, 92, 246, 0.7);">
                    🔷 SVG
                </button>
            </div>
            <div id="aiSvgZoomColorPickerGroup" style="display: none; align-items: center; gap: 8px; background: rgba(30, 30, 50, 0.9); padding: 8px 12px; border-radius: 6px;">
                <span style="color: #94a3b8; font-size: 0.9em;">🎨 Background:</span>
                <input type="color" id="aiSvgZoomBgColor" value="#1a1a2e" 
                       title="Preview background color" 
                       style="width: 40px; height: 28px; border: 2px solid rgba(255,255,255,0.2); border-radius: 4px; cursor: pointer; background: none;">
            </div>
            <button id="closeAiSvgZoomPreviewBtn" class="icon-btn" title="Close (ESC)" 
                    style="font-size: 24px; padding: 8px 16px; background: rgba(255,255,255,0.1); border: 2px solid rgba(255,255,255,0.2);">
                ×
            </button>
        </div>
        <div style="text-align: center; margin-bottom: 15px; color: #94a3b8;">
            <div id="aiSvgZoomInfo" style="font-size: 1.1em; font-weight: 600; color: white;"></div>
            <div style="font-size: 0.9em; margin-top: 4px;">Viewing at actual 1:1 size</div>
        </div>
        <div id="aiSvgZoomContainer" style="overflow: auto; max-width: 100%; max-height: calc(100vh - 150px); border: 2px solid rgba(255,255,255,0.2); border-radius: 8px;">
            <!-- Preview content will be inserted here -->
        </div>
    `;

  document.body.appendChild(modal);

  // Stop propagation to prevent closing parent modals
  modal.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  // Event listeners
  const closeBtn = document.getElementById("closeAiSvgZoomPreviewBtn");
  closeBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeAiSvgZoomPreview();
  });

  // ESC key to close
  modal.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeAiSvgZoomPreview();
    }
  });

  // Click on modal background to close
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      e.stopPropagation();
      closeAiSvgZoomPreview();
    }
  });

  // Background color picker
  const bgColorInput = document.getElementById("aiSvgZoomBgColor");
  const container = document.getElementById("aiSvgZoomContainer");

  bgColorInput?.addEventListener("input", (e) => {
    if (container) {
      container.style.backgroundColor = e.target.value;
    }
  });

  // PNG/SVG toggle buttons
  const pngBtn = document.getElementById("aiSvgTogglePng");
  const svgBtn = document.getElementById("aiSvgToggleSvg");

  pngBtn?.addEventListener("click", () => {
    const img = container?.querySelector("img");
    const useBtn = document.getElementById("useGeneratedSvgBtn");
    const pngUrl = useBtn?.dataset.pngImageUrl;

    if (img && pngUrl) {
      img.src = pngUrl;
      pngBtn.style.background = "rgba(59, 130, 246, 0.4)";
      pngBtn.style.borderColor = "rgba(59, 130, 246, 0.7)";
      svgBtn.style.background = "rgba(139, 92, 246, 0.2)";
      svgBtn.style.borderColor = "rgba(139, 92, 246, 0.5)";
    }
  });

  svgBtn?.addEventListener("click", () => {
    const img = container?.querySelector("img");
    const useBtn = document.getElementById("useGeneratedSvgBtn");
    const svgUrl = useBtn?.dataset.svgImageUrl;

    if (img && svgUrl) {
      img.src = svgUrl;
      svgBtn.style.background = "rgba(139, 92, 246, 0.4)";
      svgBtn.style.borderColor = "rgba(139, 92, 246, 0.7)";
      pngBtn.style.background = "rgba(59, 130, 246, 0.2)";
      pngBtn.style.borderColor = "rgba(59, 130, 246, 0.5)";
    }
  });
}
function openAiSvgZoomPreview() {
  const modal = document.getElementById("aiSvgZoomPreviewModal");
  const container = document.getElementById("aiSvgZoomContainer");
  const previewContainer = document.getElementById("aiPreviewContainer");
  const infoDiv = document.getElementById("aiSvgZoomInfo");
  const colorPickerGroup = document.getElementById("aiSvgZoomColorPickerGroup");
  const formatToggle = document.getElementById("aiSvgFormatToggle");
  const bgColorInput = document.getElementById("aiSvgZoomBgColor");
  const useBtn = document.getElementById("useGeneratedSvgBtn");

  if (!modal || !container || !previewContainer) return;

  // Get size from select
  const sizePreset =
    document.getElementById("aiSizePreset")?.value || "512x512";
  const [width, height] = sizePreset.split("x").map(Number);

  // Get transparency setting
  const hasTransparency =
    document.getElementById("aiTransparentBg")?.checked ?? true;

  // Check if both PNG and SVG are available
  const pngUrl = useBtn?.dataset.pngImageUrl;
  const svgUrl = useBtn?.dataset.svgImageUrl;
  const hasBothFormats = pngUrl && svgUrl;

  // Clone preview content at actual size (default to SVG if available)
  const previewImg = previewContainer.querySelector("img");
  if (previewImg) {
    const displayUrl = svgUrl || pngUrl || previewImg.src;
    container.innerHTML = `<img src="${displayUrl}" alt="AI Generated Shape" style="display: block; width: ${width}px; height: ${height}px; object-fit: contain;">`;
  } else {
    container.innerHTML =
      '<div style="padding: 40px; color: #94a3b8;">Generate an AI shape first</div>';
  }

  // Update info display
  infoDiv.textContent = `${width} × ${height} (${hasBothFormats ? "PNG/SVG" : "SVG"})`;

  // Show/hide format toggle
  if (hasBothFormats && formatToggle) {
    formatToggle.style.display = "flex";
    // Set initial state (SVG is active)
    const svgBtn = document.getElementById("aiSvgToggleSvg");
    const pngBtn = document.getElementById("aiSvgTogglePng");
    if (svgBtn && pngBtn) {
      svgBtn.style.background = "rgba(139, 92, 246, 0.4)";
      svgBtn.style.borderColor = "rgba(139, 92, 246, 0.7)";
      pngBtn.style.background = "rgba(59, 130, 246, 0.2)";
      pngBtn.style.borderColor = "rgba(59, 130, 246, 0.5)";
    }
  } else if (formatToggle) {
    formatToggle.style.display = "none";
  }

  // Show/hide color picker based on transparency
  if (hasTransparency && previewImg) {
    colorPickerGroup.style.display = "flex";
    container.style.background = `
            repeating-conic-gradient(rgba(128,128,128,0.15) 0% 25%, rgba(64,64,64,0.15) 0% 50%) 50% / 20px 20px
        `;
    container.style.backgroundColor = bgColorInput.value;
  } else {
    colorPickerGroup.style.display = "none";
    container.style.background = "none";
    container.style.backgroundColor = "#000";
  }

  // Show modal
  modal.style.display = "flex";
  modal.classList.remove("hidden");
  modal.focus();
  modal.tabIndex = -1;
}
function closeAiSvgZoomPreview() {
  const modal = document.getElementById("aiSvgZoomPreviewModal");
  if (modal) {
    modal.style.display = "none";
    modal.classList.add("hidden");
  }
}

function setupAiGeneratorEventListeners() {
  document
    .getElementById("closeAiGeneratorBtn")
    ?.addEventListener("click", closeAiSvgGeneratorModal);

  // Inline panel — no backdrop click-to-close, no drag needed

  const controls = [
    "aiColorCount",
    "aiStyle",
    "aiSizePreset",
    "aiTransparentBg",
    "aiComplexity",
    "aiStrokeWidth",
    "aiPathOmit",
  ];
  controls.forEach((id) => {
    const element = document.getElementById(id);
    element?.addEventListener("input", updateAiPreviewText);
  });

  const complexitySelect = document.getElementById("aiComplexity");
  if (complexitySelect) {
    complexitySelect.addEventListener(
      "change",
      updateVectorSlidersFromComplexity,
    );
    // Initial call to set sliders based on default complexity
    updateVectorSlidersFromComplexity();
  }

  const customPromptInput = document.getElementById("aiCustomPrompt");
  if (customPromptInput) {
    customPromptInput.addEventListener("keydown", (e) => {
      // Trigger generation on Enter, but not Shift+Enter for new lines
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault(); // Prevent new line
        generateAiShape();
      }
    });
  }

  const strokeWidthInput = document.getElementById("aiStrokeWidth");
  const strokeWidthValue = document.getElementById("aiStrokeWidthValue");
  if (strokeWidthInput && strokeWidthValue) {
    strokeWidthInput.addEventListener(
      "input",
      () => (strokeWidthValue.textContent = strokeWidthInput.value),
    );
  }
  const pathOmitInput = document.getElementById("aiPathOmit");
  const pathOmitValue = document.getElementById("aiPathOmitValue");
  if (pathOmitInput && pathOmitValue) {
    pathOmitInput.addEventListener(
      "input",
      () => (pathOmitValue.textContent = pathOmitInput.value),
    );
  }

  // Generation buttons - removed procedural generation
  document
    .getElementById("generateAiBtn")
    ?.addEventListener("click", generateAiShape);
  document
    .getElementById("useGeneratedSvgBtn")
    ?.addEventListener("click", useGeneratedSvg);

  // Zoom preview button
  document
    .getElementById("aiSvgZoomPreviewBtn")
    ?.addEventListener("click", openAiSvgZoomPreview);
}

function updateVectorSlidersFromComplexity() {
  const complexity =
    document.getElementById("aiComplexity")?.value || "moderate";
  const settings = viewerState.aiComplexitySettings[complexity];
  if (!settings) return;

  const strokeWidthInput = document.getElementById("aiStrokeWidth");
  const strokeWidthValue = document.getElementById("aiStrokeWidthValue");
  const pathOmitInput = document.getElementById("aiPathOmit");
  const pathOmitValue = document.getElementById("aiPathOmitValue");

  if (strokeWidthInput && strokeWidthValue) {
    strokeWidthInput.value = settings.strokeWidth;
    strokeWidthValue.textContent = settings.strokeWidth;
  }
  if (pathOmitInput && pathOmitValue) {
    pathOmitInput.value = settings.pathOmit;
    pathOmitValue.textContent = settings.pathOmit;
  }
}

function updateAiPreviewText() {
  const previewContainer = document.getElementById("aiPreviewContainer");
  if (!previewContainer) return;

  const colorCount = document.getElementById("aiColorCount")?.value || "16";
  const style = document.getElementById("aiStyle")?.value || "outlined";
  const sizePreset =
    document.getElementById("aiSizePreset")?.value || "512x512";
  const complexity =
    document.getElementById("aiComplexity")?.value || "moderate";

  const previewText = `${sizePreset} • ${style} • ${complexity} • ${colorCount} colors`;
  previewContainer.innerHTML = `<div class="preview-placeholder">${previewText}<br><small>Click Generate to create</small></div>`;
}

// ==========================================
// API Settings Detection & Fallback
// ==========================================

function isWebSimEnvironment() {
  return (
    window.location.hostname.includes("websim.ai") ||
    window.location.hostname.includes("websim") ||
    typeof websim !== "undefined"
  );
}

function loadApiSettings() {
  try {
    // Priority: local cache from postMessage > app-specific > shared > legacy
    const keys = [
      "mediaForgeApiSettings",
      "smdeltartApiSettings",
      "cadAiApiSettings",
      "ai-api-settings",
    ];
    for (const key of keys) {
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved);
    }
    return null;
  } catch (e) {
    return null;
  }
}

function getProviderFromSettings(apiSettings, apiType) {
  const typeCapitalized = apiType.charAt(0).toUpperCase() + apiType.slice(1);
  if (apiSettings[`websim${typeCapitalized}Radio`] === true) {
    return "websim";
  } else if (apiSettings[`paid${typeCapitalized}ApiRadio`] === true) {
    return "paid";
  } else if (apiSettings[`free${typeCapitalized}ApiRadio`] === true) {
    return "free";
  }
  return "websim";
}

function getApiCredentials(apiSettings, apiType, providerType) {
  if (providerType === "websim") {
    return { provider: "websim", apiKey: null };
  }

  const typeCapitalized = apiType.charAt(0).toUpperCase() + apiType.slice(1);

  if (providerType === "paid") {
    const selectKey = `paid${typeCapitalized}Api`;
    const keyKey = `paid${typeCapitalized}ApiKey`;
    const selectedProvider = apiSettings[selectKey];
    const apiKey = apiSettings[keyKey];
    return { provider: selectedProvider, apiKey: apiKey };
  } else if (providerType === "free") {
    const selectKey = `free${typeCapitalized}Api`;
    const keyKey = `free${typeCapitalized}ApiKey`;
    const selectedProvider = apiSettings[selectKey];
    const apiKey = apiSettings[keyKey];
    return { provider: selectedProvider, apiKey: apiKey };
  }

  return { provider: null, apiKey: null };
}

async function generateImageWithAPI(prompt, width, height, transparent) {
  // Route to configured provider via apiUtils, fall back to Pollinations

  // Fallback to API Settings
  const apiSettings = loadApiSettings();

  // If no settings, use free Pollinations API (best for transparency + no CORS)
  if (!apiSettings) {
    console.log(
      "✨ Using free Pollinations API (supports transparency, no CORS issues)",
    );
    return await callExternalImageAPI(
      "pollinations",
      null,
      prompt,
      width,
      height,
      transparent,
    );
  }

  const providerType = getProviderFromSettings(apiSettings, "image");
  const credentials = getApiCredentials(apiSettings, "image", providerType);

  // If websim selected or no provider, use Pollinations
  if (!credentials.provider || credentials.provider === "websim") {
    console.log("✨ WebSim not available, using free Pollinations API");
    return await callExternalImageAPI(
      "pollinations",
      null,
      prompt,
      width,
      height,
      transparent,
    );
  }

  // If no API key for paid service, fall back to Pollinations
  if (!credentials.apiKey && credentials.provider !== "pollinations") {
    console.log(
      `✨ No API key for ${credentials.provider}, using free Pollinations API`,
    );
    return await callExternalImageAPI(
      "pollinations",
      null,
      prompt,
      width,
      height,
      transparent,
    );
  }

  // Call configured external image API
  return await callExternalImageAPI(
    credentials.provider,
    credentials.apiKey,
    prompt,
    width,
    height,
    transparent,
  );
}

async function callExternalImageAPI(
  provider,
  apiKey,
  prompt,
  width,
  height,
  transparent = false,
) {
  // Use Pollinations by default (free, no CORS issues, supports transparency)
  if (!provider || provider === "pollinations" || provider === "free") {
    // Simplify prompt for Pollinations (it's more sensitive to complex prompts)
    const simplifiedPrompt = prompt
      .replace(/exactly \d+ colors?/gi, "") // Remove color count specifics
      .replace(/strict color limit/gi, "") // Remove strict language
      .replace(/precisely/gi, "") // Remove precise language
      .replace(/\s+/g, " ") // Clean up whitespace
      .trim();

    const encodedPrompt = encodeURIComponent(simplifiedPrompt);
    const imageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width}&height=${height}&nologo=true&enhance=true`;
    console.log(
      `🎨 Using Pollinations with simplified prompt: "${simplifiedPrompt.substring(0, 80)}..."`,
    );
    return { url: imageUrl };
  }

  if (provider === "openai-dalle" || provider === "openai") {
    const url = "https://api.openai.com/v1/images/generations";
    const headers = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    };
    const apiSettings = loadApiSettings();
    const model = (apiSettings && apiSettings.openaiImageModel) || "dall-e-3";
    const isGptImage1 = model.startsWith("gpt-image-");
    const body = { model, n: 1, size: "1024x1024" };
    // dall-e-3 supports quality param; gpt-image-1 does not
    if (!isGptImage1) body.quality = "standard";

    // Transparency handling:
    // gpt-image-1 → native transparent PNG via background:"transparent"
    // dall-e-3 → inject pure chroma-key green (#00FF00) into prompt for vectorizer to strip
    if (isGptImage1 && transparent) {
      body.background = "transparent";
      body.output_format = "png";
      body.prompt = prompt;
    } else if (!isGptImage1 && transparent) {
      body.prompt =
        prompt +
        ", solid pure bright green (#00FF00) background, no gradients on background";
      console.log(
        "[viewer] dall-e-3: chroma-key green BG injected for transparency",
      );
    } else {
      body.prompt = prompt;
    }

    const response = await fetch(url, {
      method: "POST",
      headers: headers,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `OpenAI API failed: ${response.status}. Try using Pollinations (free) instead in Settings.`,
      );
    }

    const data = await response.json();
    // gpt-image-1 returns b64_json; dall-e-3 returns url
    if (data.data[0].b64_json) {
      return { url: `data:image/png;base64,${data.data[0].b64_json}` };
    }
    const imageUrl = data.data[0].url;

    // Fetch image via browser (CORS allowed on OpenAI CDN URLs)
    try {
      const imgResponse = await fetch(imageUrl);
      if (!imgResponse.ok) throw new Error(`HTTP ${imgResponse.status}`);
      const blob = await imgResponse.blob();
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve({ url: reader.result });
        reader.readAsDataURL(blob);
      });
    } catch (fetchError) {
      // If CORS blocks the fetch, return the URL directly — browser can still display it
      console.warn(
        "[viewer] Could not convert to data URL, returning direct URL:",
        fetchError.message,
      );
      return { url: imageUrl };
    }
  }

  throw new Error(
    `Image provider "${provider}" not implemented. Using Pollinations (free) instead.`,
  );
}

// ==========================================
// AI Generation Function
// ==========================================

async function generateAiShape() {
  const generateBtn = document.getElementById("generateAiBtn");
  const previewContainer = document.getElementById("aiPreviewContainer");
  const useBtn = document.getElementById("useGeneratedSvgBtn");
  const downloadSection = document.querySelector(".ai-download-section");
  if (!generateBtn || !previewContainer) return;
  // Disable button and show loading state
  generateBtn.disabled = true;
  generateBtn.textContent = "🤖 Generating...";
  previewContainer.innerHTML =
    '<div class="preview-placeholder">Generating AI image...<br><small>Please wait...</small></div>';
  try {
    const colorCount = document.getElementById("aiColorCount")?.value || "16";
    const style = document.getElementById("aiStyle")?.value || "outlined";
    const sizePreset =
      document.getElementById("aiSizePreset")?.value || "512x512";
    const complexity =
      document.getElementById("aiComplexity")?.value || "moderate";
    const transparentBg =
      document.getElementById("aiTransparentBg")?.checked ?? true;
    const customPrompt = document
      .getElementById("aiCustomPrompt")
      ?.value.trim();

    // Parse size
    const [width, height] = sizePreset.split("x").map(Number);

    let finalPrompt;
    // The user's custom prompt is the "latest input" and takes precedence.
    if (customPrompt) {
      finalPrompt = customPrompt;
    } else {
      const basePrompt = `${complexity} logo in ${style} style`;

      // Choose appropriate template based on style
      let templateKey = "flat"; // default
      if (style === "realistic") {
        templateKey = "realistic";
      } else if (viewerState.aiPromptTemplates[style]) {
        templateKey = style;
      }

      const template = viewerState.aiPromptTemplates[templateKey];

      // Get appropriate color instruction with enhanced specificity
      let colorInstruction;
      if (style === "realistic") {
        colorInstruction = viewerState.aiColorInstructions["realistic"];
      } else {
        colorInstruction =
          viewerState.aiColorInstructions[colorCount] ||
          `exactly ${colorCount} colors maximum, strict color limit`;
      }

      finalPrompt = template
        .replace("{prompt}", basePrompt)
        .replace("{colorInstruction}", colorInstruction);

      // Add complexity modifiers
      if (complexity === "simple") {
        finalPrompt += ", minimalist, simple shapes, low detail";
      } else if (complexity === "detailed") {
        finalPrompt += ", intricate details, complex design, high detail";
      }
    }

    // Use API-aware image generation with fallback
    const result = await generateImageWithAPI(
      finalPrompt,
      width,
      height,
      transparentBg,
    );

    if (result?.url) {
      previewContainer.innerHTML =
        '<div class="preview-placeholder">Vectorizing with ImageTracerJS...<br><small>Converting to SVG format...</small></div>';
      try {
        // If transparency was requested, enable background removal during vectorization
        // Store the transparency preference temporarily
        if (transparentBg) {
          // Set a flag to enable background removal in vectorization
          const bgCheckbox = document.getElementById("aiRemoveBackground");
          const wasChecked = bgCheckbox ? bgCheckbox.checked : false;
          if (bgCheckbox) bgCheckbox.checked = true;

          console.log(
            "🎨 Transparency requested - enabling background removal for vectorization",
          );
        }

        const vectorizedSvg = await performImageTracerVectorization(
          result.url,
          style,
        );
        if (vectorizedSvg && vectorizedSvg.startsWith("data:image/svg+xml")) {
          previewContainer.innerHTML = `<img src="${vectorizedSvg}" alt="Vectorized Shape" style="max-width: 100%; max-height: 100%; object-fit: contain;">`;
          if (useBtn) {
            useBtn.disabled = false;
            useBtn.dataset.svgType = "ai";
            useBtn.dataset.aiImageUrl = vectorizedSvg; // SVG version
            useBtn.dataset.originalImageUrl = result.url; // PNG version
            useBtn.dataset.pngImageUrl = result.url; // Store PNG explicitly
            useBtn.dataset.svgImageUrl = vectorizedSvg; // Store SVG explicitly
            useBtn.dataset.shapeType = "shape";
          }
          // Auto-send SVG to gallery immediately — no need to click "Use"
          const ts = new Date().toISOString().slice(0, 10).replace(/-/g, "");
          if (window.imageGallery?.addGeneratedImage) {
            window.imageGallery.addGeneratedImage(
              vectorizedSvg,
              `ai-generated-${ts}.svg`,
            );
            // Also add the source PNG
            window.imageGallery.addGeneratedImage(
              result.url,
              `ai-source-${ts}.png`,
            );
          }
          if (downloadSection) {
            downloadSection.innerHTML = `
                            <div class="ai-download-formats">
                                <button class="ai-format-btn secondary-btn" data-format="svg" data-vectorized="true" title="Download Vectorized SVG">💾 SVG Vector</button>
                                <button class="ai-format-btn secondary-btn" data-format="png" title="Download Original PNG">🖼️ PNG Original</button>
                            </div>
                        `;
            downloadSection.style.display = "block";
            const svgBtn = downloadSection.querySelector('[data-format="svg"]');
            const pngBtn = downloadSection.querySelector('[data-format="png"]');
            if (svgBtn) {
              svgBtn.addEventListener("click", () => {
                downloadVectorizedSvg(vectorizedSvg, "shape");
              });
            }
            if (pngBtn) {
              pngBtn.addEventListener("click", () => {
                downloadAiImageInFormat(result.url, "png");
              });
            }
          }
          if (window.showFeedback) {
            window.showFeedback(
              "AI shape generated and vectorized successfully!",
              "success",
            );
          }
        } else {
          throw new Error(
            "ImageTracerJS vectorization failed to produce valid SVG",
          );
        }
      } catch (vectorError) {
        console.error("ImageTracerJS vectorization failed:", vectorError);
        previewContainer.innerHTML = `<img src="${result.url}" alt="AI Generated Shape" style="max-width: 100%; max-height: 100%; object-fit: contain;">`;
        if (useBtn) {
          useBtn.disabled = false;
          useBtn.dataset.svgType = "ai";
          useBtn.dataset.aiImageUrl = result.url;
          useBtn.dataset.originalImageUrl = result.url;
          useBtn.dataset.shapeType = "shape";
        }
        // Auto-send PNG to gallery when vectorization fails
        if (window.imageGallery?.addGeneratedImage) {
          const ts = new Date().toISOString().slice(0, 10).replace(/-/g, "");
          window.imageGallery.addGeneratedImage(
            result.url,
            `ai-generated-${ts}.png`,
          );
        }
        if (downloadSection) {
          downloadSection.innerHTML = `
                        <div class="ai-download-formats">
                            <button class="ai-format-btn secondary-btn" data-format="png" title="Download PNG">🖼️ PNG</button>
                        </div>
                    `;
          downloadSection.style.display = "block";
          const pngBtn = downloadSection.querySelector('[data-format="png"]');
          if (pngBtn) {
            pngBtn.addEventListener("click", () => {
              downloadAiImageInFormat(result.url, "png");
            });
          }
        }
        if (window.showFeedback) {
          window.showFeedback(
            `AI shape generated (vectorization failed: ${vectorError.message})`,
            "warning",
          );
        }
      }
    } else {
      throw new Error("AI generation failed - no image returned");
    }
  } catch (error) {
    console.error("AI generation error:", error);
    previewContainer.innerHTML =
      '<div class="preview-placeholder" style="color: #ef4444;">Generation failed<br><small>Please try again</small></div>';
    if (window.showFeedback) {
      window.showFeedback(`AI generation failed: ${error.message}`, "error");
    }
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = "🤖 Generate AI SVG";
  }
}

async function performImageTracerVectorization(
  imageUrl,
  style = "outlined",
  customOptions = null,
  resolution = 512,
) {
  return new Promise((resolve, reject) => {
    if (typeof ImageTracer === "undefined") {
      const script = document.createElement("script");
      script.src =
        "https://cdn.jsdelivr.net/npm/imagetracerjs@1.2.6/imagetracer_v1.2.6.js";
      script.onload = () => performVectorization();
      script.onerror = () =>
        reject(new Error("Failed to load ImageTracerJS library"));
      document.head.appendChild(script);
    } else {
      performVectorization();
    }
    function performVectorization() {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const targetSize = resolution; // Use passed resolution
          canvas.width = targetSize;
          canvas.height = targetSize;
          // Use willReadFrequently for better performance with getImageData
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          // Disable image smoothing for cleaner vectorization
          ctx.imageSmoothingEnabled = false;

          // Fill with white background to preserve colors
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          // Calculate scaling and centering
          const scale = Math.min(
            targetSize / img.width,
            targetSize / img.height,
          );
          const scaledWidth = img.width * scale;
          const scaledHeight = img.height * scale;
          const offsetX = (targetSize - scaledWidth) / 2;
          const offsetY = (targetSize - scaledHeight) / 2;
          ctx.drawImage(img, offsetX, offsetY, scaledWidth, scaledHeight);

          const complexity =
            document.getElementById("aiComplexity")?.value || "moderate";
          const colorCount =
            document.getElementById("aiColorCount")?.value || "16";

          let options;
          if (customOptions) {
            options = customOptions;
          } else if (style === "realistic") {
            options = { ...viewerState.imageTracerRealistic };
          } else if (complexity === "simple") {
            options = { ...viewerState.imageTracerSimple };
          } else if (complexity === "detailed") {
            options = { ...viewerState.imageTracerDetailed };
          } else {
            options = { ...viewerState.imageTracerModerate };
          }

          // Link color count setting to the vectorizer
          if (colorCount === "unlimited") {
            options.numberofcolors = 64;
          } else if (style === "realistic") {
            options.numberofcolors = 64; // Force higher colors for realistic
          } else {
            options.numberofcolors = parseInt(colorCount);
          }

          // Link new quality controls to vectorizer
          const strokeWidth = document.getElementById("aiStrokeWidth")?.value;
          const pathOmit = document.getElementById("aiPathOmit")?.value;
          const removeBackground =
            document.getElementById("aiRemoveBackground")?.checked;

          if (strokeWidth !== undefined) {
            /* @tweakable Adjusts the thickness of strokes in the vectorized SVG. */
            options.strokewidth = parseFloat(strokeWidth);
          }
          if (pathOmit !== undefined) {
            /* @tweakable Controls the level of detail by omitting smaller paths. Higher values mean less detail. */
            options.pathomit = parseInt(pathOmit);
          }

          // Background removal - detect and remove dominant edge color
          if (removeBackground) {
            // Get tolerance value from slider (default 30)
            const toleranceSlider = document.getElementById("bgTolerance");
            const tolerance = toleranceSlider
              ? parseInt(toleranceSlider.value)
              : 30;

            // Get image data
            const imageData = ctx.getImageData(0, 0, targetSize, targetSize);
            const data = imageData.data;

            // Improved edge-based background detection
            // Sample edges (not just corners) to get better background color
            const edgeSamples = [];
            const sampleSize = 5; // How many pixels to sample on each edge

            // Top edge
            for (let i = 0; i < sampleSize; i++) {
              const x = Math.floor((targetSize / sampleSize) * i);
              const idx = (0 * targetSize + x) * 4;
              edgeSamples.push([data[idx], data[idx + 1], data[idx + 2]]);
            }

            // Bottom edge
            for (let i = 0; i < sampleSize; i++) {
              const x = Math.floor((targetSize / sampleSize) * i);
              const idx = ((targetSize - 1) * targetSize + x) * 4;
              edgeSamples.push([data[idx], data[idx + 1], data[idx + 2]]);
            }

            // Left edge
            for (let i = 1; i < sampleSize - 1; i++) {
              const y = Math.floor((targetSize / sampleSize) * i);
              const idx = (y * targetSize + 0) * 4;
              edgeSamples.push([data[idx], data[idx + 1], data[idx + 2]]);
            }

            // Right edge
            for (let i = 1; i < sampleSize - 1; i++) {
              const y = Math.floor((targetSize / sampleSize) * i);
              const idx = (y * targetSize + (targetSize - 1)) * 4;
              edgeSamples.push([data[idx], data[idx + 1], data[idx + 2]]);
            }

            // Calculate median edge color (more robust than average)
            const avgColor = {
              r: Math.round(
                edgeSamples.reduce((sum, s) => sum + s[0], 0) /
                  edgeSamples.length,
              ),
              g: Math.round(
                edgeSamples.reduce((sum, s) => sum + s[1], 0) /
                  edgeSamples.length,
              ),
              b: Math.round(
                edgeSamples.reduce((sum, s) => sum + s[2], 0) /
                  edgeSamples.length,
              ),
            };

            const bgHex = `#${avgColor.r.toString(16).padStart(2, "0")}${avgColor.g.toString(16).padStart(2, "0")}${avgColor.b.toString(16).padStart(2, "0")}`;
            console.log(
              `🎨 Background removal: detected edge color ${bgHex}, tolerance ${tolerance}`,
            );

            // Remove background by making similar colors transparent
            let pixelsRemoved = 0;

            for (let i = 0; i < data.length; i += 4) {
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];

              // Calculate color difference (Manhattan distance)
              const diff =
                Math.abs(r - avgColor.r) +
                Math.abs(g - avgColor.g) +
                Math.abs(b - avgColor.b);

              // If color is similar to background, make it transparent
              if (diff < tolerance) {
                data[i + 3] = 0; // Set alpha to 0 (transparent)
                pixelsRemoved++;
              }
            }

            // Put the modified image data back
            ctx.putImageData(imageData, 0, 0);

            const pixelPercent = (
              (pixelsRemoved / (targetSize * targetSize)) *
              100
            ).toFixed(1);
            console.log(
              `✨ Background removed: ${pixelPercent}% of pixels made transparent`,
            );
          }
          const svgString = ImageTracer.imagedataToSVG(
            ctx.getImageData(0, 0, canvas.width, canvas.height),
            options,
          );
          const wrappedSvg = `<svg width="${targetSize}" height="${targetSize}" viewBox="0 0 ${targetSize} ${targetSize}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
    <title>AI Generated Vectorized Shape</title>
    <desc>Vectorized using ImageTracerJS with template settings</desc>
    ${svgString.replace(/<\?xml[^>]*>|<svg[^>]*>|<\/svg>/g, "")}
</svg>`;
          const svgDataUrl = `data:image/svg+xml;base64,${btoa(wrappedSvg)}`;
          resolve(svgDataUrl);
        } catch (error) {
          reject(
            new Error(`ImageTracerJS processing failed: ${error.message}`),
          );
        }
      };
      img.onerror = () => {
        reject(
          new Error("Failed to load image for ImageTracerJS vectorization"),
        );
      };
      img.src = imageUrl;
    }
  });
}

async function createFallbackVectorization(imageUrl, shapeType) {
  try {
    return await performImageTracerVectorization(imageUrl);
  } catch (error) {
    console.warn(
      "ImageTracerJS fallback failed, using simple SVG wrapper:",
      error,
    );
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" 
     width="${img.width}" height="${img.height}" viewBox="0 0 ${img.width} ${img.height}">
    <title>AI Generated ${shapeType}</title>
    <desc>Simple embedded fallback when vectorization fails</desc>
    <image xlink:href="${imageUrl}" width="${img.width}" height="${img.height}"/>
</svg>`;
          const svgDataUrl = `data:image/svg+xml;base64,${btoa(svgContent)}`;
          resolve(svgDataUrl);
        } catch (error) {
          reject(new Error(`Fallback vectorization failed: ${error.message}`));
        }
      };
      img.onerror = () => {
        reject(new Error("Failed to load image for fallback vectorization"));
      };
      img.src = imageUrl;
    });
  }
}

async function downloadAiImageInFormat(imageUrl, format) {
  if (!imageUrl || !format) {
    console.error("Missing imageUrl or format for download");
    if (window.showFeedback) {
      window.showFeedback("Download failed: Missing image or format", "error");
    }
    return;
  }

  try {
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const filename = `${viewerState.aiDownloadPrefix}${timestamp}.${format}`;

    if (format === "svg") {
      // Download SVG content directly
      try {
        const response = await fetch(imageUrl);
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.includes("svg")) {
          const svgContent = await response.text();
          downloadTextAsFile(svgContent, filename, "image/svg+xml");
        } else {
          // Not SVG, download as PNG
          downloadImage(imageUrl, filename.replace(".svg", ".png"));
        }
      } catch (error) {
        console.warn("SVG download failed, falling back to PNG:", error);
        downloadImage(imageUrl, filename.replace(".svg", ".png"));
      }
    } else if (format === "png") {
      // Download PNG directly - already a data URL
      downloadImage(imageUrl, filename);
    } else {
      // For other formats (jpg, webp), convert using canvas
      await convertImageFormat(imageUrl, format, filename);
    }

    if (window.showFeedback) {
      window.showFeedback(
        `AI image downloaded as ${format.toUpperCase()}!`,
        "success",
      );
    }
  } catch (error) {
    console.error(`Error downloading AI image as ${format}:`, error);
    if (window.showFeedback) {
      window.showFeedback(`Download failed: ${error.message}`, "error");
    }
  }
}

async function convertImageFormat(imageUrl, format, filename) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");

        // Fill white background for JPG
        if (format === "jpg" || format === "jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        ctx.drawImage(img, 0, 0);

        let convertedDataUrl;
        switch (format) {
          case "jpg":
          case "jpeg":
            convertedDataUrl = canvas.toDataURL("image/jpeg", 0.95);
            break;
          case "webp":
            convertedDataUrl = canvas.toDataURL("image/webp", 0.9);
            break;
          default:
            convertedDataUrl = canvas.toDataURL("image/png");
        }

        downloadImage(convertedDataUrl, filename);
        resolve();
      } catch (error) {
        reject(error);
      }
    };
    img.onerror = () => {
      reject(new Error("Failed to load image for conversion"));
    };
    img.src = imageUrl;
  });
}

function downloadTextAsFile(content, filename, mimeType = "text/plain") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function downloadImage(dataUrl, filename) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function useGeneratedSvg() {
  const useBtn = document.getElementById("useGeneratedSvgBtn");
  const svgType = useBtn?.dataset.svgType;

  if (svgType === "ai" && useBtn?.dataset.aiImageUrl) {
    const imageUrl = useBtn.dataset.aiImageUrl;
    const shapeType = useBtn.dataset.shapeType || "shape";

    const isVectorized = imageUrl.startsWith("data:image/svg+xml");
    const filename = isVectorized
      ? `ai-generated-${shapeType}-vectorized.svg`
      : `ai-generated-${shapeType}.png`;

    loadGeneratedImage(imageUrl, filename, true); // Pass true for isAiGenerated
  }

  // Don't close the modal - let user download PNG/SVG files
  // User can manually close when done
}

function loadGeneratedImage(imageUrl, filename, isAiGenerated = false) {
  // Update viewer state
  viewerState.currentImage = imageUrl;
  viewerState.originalImage = imageUrl;
  viewerState.isAiGenerated = isAiGenerated;

  const isSvg = imageUrl.startsWith("data:image/svg+xml");
  toggleViewerSendControls(isSvg);

  // Add to gallery
  if (window.imageGallery && window.imageGallery.addGeneratedImage) {
    const galleryId = window.imageGallery.addGeneratedImage(
      imageUrl,
      filename || "AI Generated SVG",
    );
    console.log(`✅ Sent to gallery with ID: ${galleryId}`);
  }

  // Update viewer preview
  const viewerImagePreview = document.getElementById("viewerImagePreview");
  if (viewerImagePreview) {
    viewerImagePreview.innerHTML = `<img src="${imageUrl}" alt="Generated Image" style="cursor: pointer;" title="Click to open in viewer">`;
    const previewImg = viewerImagePreview.querySelector("img");
    if (previewImg) {
      previewImg.addEventListener("click", () => {
        openImageModal(imageUrl);
      });
    }
  }

  const openViewerBtn = document.getElementById("openViewerBtn");
  if (openViewerBtn) {
    openViewerBtn.disabled = false;
    openViewerBtn.textContent = "Open in Viewer";
  }

  // Open in viewer modal immediately
  openImageModal(imageUrl);

  if (window.showFeedback) {
    window.showFeedback(
      `Generated ${filename} added to gallery and opened in viewer!`,
      "success",
    );
  }
}

/**
 * @tweakable Controls whether the 'Send to...' buttons are visible after AI generation.
 */
const showSendToModuleControls = true;

function toggleViewerSendControls(show) {
  const controls = document.getElementById("viewerSendControls");
  if (!controls) return;

  if (show && showSendToModuleControls) {
    controls.classList.remove("hidden");
  } else {
    controls.classList.add("hidden");
  }
}

function sendToModule(target) {
  if (!viewerState.originalImage) {
    window.showFeedback &&
      window.showFeedback("No content to send.", "warning");
    return;
  }
  const isSvg = viewerState.originalImage.startsWith("data:image/svg+xml");
  if (!isSvg) {
    window.showFeedback &&
      window.showFeedback("Only SVG content can be sent.", "warning");
    return;
  }

  const wrapper = document.getElementById("image-content-wrapper");
  const svgElement = wrapper.querySelector("svg");
  let dataUrl = viewerState.originalImage; // Default to original

  if (svgElement) {
    // Serialize the current SVG DOM to include any modifications like added text
    const serializer = new XMLSerializer();
    const svgToSerialize = svgElement.cloneNode(true);

    // Optionally clean SVG for better compatibility
    if (viewerState.cleanSvgOnExport) {
      svgToSerialize.removeAttribute("width");
      svgToSerialize.removeAttribute("height");
    }

    const svgString = serializer.serializeToString(svgToSerialize);
    dataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgString)))}`;
  }

  let targetViewId = "";
  let successMessage = "";

  switch (target) {
    case "assetGenLogo":
      window.assetGenerator?.handleUploadFromDataUrl(dataUrl, "logo");
      targetViewId = "assetGenerationView";
      successMessage = "SVG sent to Asset Generation as Logo.";
      break;
    case "assetGenBanner":
      window.assetGenerator?.handleUploadFromDataUrl(dataUrl, "banner");
      targetViewId = "assetGenerationView";
      successMessage = "SVG sent to Asset Generation as Banner.";
      break;
    case "svgExporter":
      window.svgExporter?.handleSvgUploadFromDataUrl(dataUrl);
      targetViewId = "svgExporterView";
      successMessage = "SVG sent to SVG Exporter.";
      break;
    default:
      return;
  }

  if (window.setActiveView) {
    window.setActiveView(targetViewId);
    window.showFeedback && window.showFeedback(successMessage, "success");
  }
}

// Global viewer state management functions
function resetViewerStateOnClose() {
  // Reset all state variables
  viewerState.currentImage = null;
  viewerState.originalImage = null;
  viewerState.isAiGenerated = false;
  viewerState.isSvg = false;
  viewerState.selectedTextElement = null;
  viewerState.selectedShape = null;
  viewerState.editingShape = null;
  viewerState.activeTool = null;
  viewerState.isDragging = false;
  viewerState.isResizing = false;
  viewerState.isPanning = false;
  viewerState.isDrawingMode = false;
  viewerState.colorPickerMode = false;
  viewerState.eraserMode = false;
  viewerState.originalFilename = null;
  viewerState.galleryItemId = null;

  // Clear drawing state
  viewerState.currentDrawTool = "select";
  viewerState.drawingShape = null;
  viewerState.pickedColors = [];
  viewerState.eraserPaths = [];

  // Reset zoom and pan
  viewerState.zoomLevel = 1;
  viewerState.panOffset = { x: 0, y: 0 };

  // Clear history
  viewerState.undoStack = [];
  viewerState.redoStack = [];

  // Completely reset raster draw tool (remove canvases and clear state)
  if (typeof window.resetRasterDrawTool === "function") {
    window.resetRasterDrawTool();
  }

  // Clear the viewer content
  const wrapper = document.getElementById("image-content-wrapper");
  if (wrapper) {
    wrapper.innerHTML = "";
  }

  // Remove any edit control boxes
  if (viewerState.editControlBox) {
    viewerState.editControlBox.remove();
    viewerState.editControlBox = null;
  }
}

function deactivateAllToolsGlobal() {
  // Deactivate all active tools
  viewerState.activeTool = null;

  // Hide all tool panels
  const toolPanels = [
    "cropPanel",
    "filterPanel",
    "resizePanel",
    "textPanel",
    "vectorizePanel",
    "drawPanel",
    "pathDeletePanel",
    "artboardPanel",
    "importSvgPanel",
    "removeBackgroundPanel",
  ];
  toolPanels.forEach((panelId) => {
    const panel = document.getElementById(panelId);
    if (panel && panel.style.display !== "none") {
      panel.style.display = "none";
    }
  });

  // Remove active class from all tool buttons
  const toolButtons = [
    "cropToolBtn",
    "filterToolBtn",
    "resizeToolBtn",
    "textToolBtn",
    "vectorizeToolBtn",
    "drawToolBtn",
    "pathDeleteToolBtn",
    "artboardToolBtn",
    "importSvgToolBtn",
    "removeBackgroundToolBtn",
  ];
  toolButtons.forEach((btnId) => {
    const btn = document.getElementById(btnId);
    if (btn) {
      btn.classList.remove("active");
    }
  });

  // Exit specific tool modes
  if (viewerState.isDrawingMode) {
    viewerState.isDrawingMode = false;
  }
  if (viewerState.colorPickerMode) {
    viewerState.colorPickerMode = false;
  }
  if (viewerState.eraserMode) {
    viewerState.eraserMode = false;
  }

  // Exit shape editing mode
  if (viewerState.editingShape && typeof exitShapeEditMode === "function") {
    exitShapeEditMode();
  }

  // Clear selections
  if (viewerState.selectedTextElement) {
    viewerState.selectedTextElement.classList.remove("selected-text");
    viewerState.selectedTextElement = null;
  }
  if (viewerState.selectedShape) {
    viewerState.selectedShape.classList.remove("selected-shape");
    viewerState.selectedShape = null;
  }
}

// Initialize background color picker controls
function initBackgroundColorPicker() {
  const viewerBgColorInput = document.getElementById("viewerBgColor");
  const viewerSettingsBgColorInput = document.getElementById(
    "viewerSettingsBgColor",
  );
  const checkerboardIntensitySlider = document.getElementById(
    "checkerboardIntensity",
  );
  const checkerboardIntensityValue = document.getElementById(
    "checkerboardIntensityValue",
  );
  const checkerboardSizeSlider = document.getElementById("checkerboardSize");
  const checkerboardSizeValue = document.getElementById(
    "checkerboardSizeValue",
  );

  // Popup controls
  const checkerboardToggleBtn = document.getElementById(
    "checkerboardToggleBtn",
  );
  const checkerboardPopup = document.getElementById("checkerboardPopup");
  const checkerboardCloseBtn = document.getElementById("checkerboardCloseBtn");
  const checkerboardPopupIntensity = document.getElementById(
    "checkerboardPopupIntensity",
  );
  const checkerboardPopupIntensityValue = document.getElementById(
    "checkerboardPopupIntensityValue",
  );
  const checkerboardPopupSize = document.getElementById(
    "checkerboardPopupSize",
  );
  const checkerboardPopupSizeValue = document.getElementById(
    "checkerboardPopupSizeValue",
  );

  console.log("🎨 Background color picker setup:", {
    toolbarPicker: !!viewerBgColorInput,
    settingsPicker: !!viewerSettingsBgColorInput,
    intensitySlider: !!checkerboardIntensitySlider,
    sizeSlider: !!checkerboardSizeSlider,
    popupBtn: !!checkerboardToggleBtn,
  });

  // Function to update checkerboard pattern with current intensity and size
  function updateCheckerboard() {
    const displayArea = document.querySelector(".image-display-area");
    if (!displayArea) return;

    const intensity = checkerboardPopupIntensity
      ? parseInt(checkerboardPopupIntensity.value)
      : checkerboardIntensitySlider
        ? parseInt(checkerboardIntensitySlider.value)
        : 15;
    const size = checkerboardPopupSize
      ? parseInt(checkerboardPopupSize.value)
      : checkerboardSizeSlider
        ? parseInt(checkerboardSizeSlider.value)
        : 20;
    const opacity = (intensity / 100) * 0.15; // Max 0.15 opacity
    const halfSize = size / 2;

    displayArea.style.backgroundImage = `
            linear-gradient(45deg, rgba(100, 100, 120, ${opacity}) 25%, transparent 25%),
            linear-gradient(-45deg, rgba(100, 100, 120, ${opacity}) 25%, transparent 25%),
            linear-gradient(45deg, transparent 75%, rgba(100, 100, 120, ${opacity}) 75%),
            linear-gradient(-45deg, transparent 75%, rgba(100, 100, 120, ${opacity}) 75%)
        `;
    displayArea.style.backgroundSize = `${size}px ${size}px`;
    displayArea.style.backgroundPosition = `0 0, 0 ${halfSize}px, ${halfSize}px -${halfSize}px, -${halfSize}px 0px`;

    console.log("✅ Checkerboard updated:", { intensity, size, opacity });
  }

  // Toggle checkerboard popup
  if (checkerboardToggleBtn && checkerboardPopup) {
    console.log("✅ Setting up checkerboard popup toggle");
    checkerboardToggleBtn.addEventListener("click", (e) => {
      console.log("🎯 Checkerboard button clicked!");
      e.stopPropagation();
      const isVisible = checkerboardPopup.style.display !== "none";

      if (isVisible) {
        console.log("👁️ Hiding checkerboard popup");
        checkerboardPopup.style.display = "none";
      } else {
        console.log("👁️ Showing checkerboard popup");
        // Position popup below the button
        const rect = checkerboardToggleBtn.getBoundingClientRect();
        checkerboardPopup.style.display = "block";
        checkerboardPopup.style.position = "fixed";
        checkerboardPopup.style.top = rect.bottom + 8 + "px";
        checkerboardPopup.style.left = rect.left - 100 + "px";
        console.log("📍 Popup positioned at:", {
          top: rect.bottom + 8,
          left: rect.left - 100,
        });

        // Sync popup values with main sliders
        if (checkerboardIntensitySlider) {
          checkerboardPopupIntensity.value = checkerboardIntensitySlider.value;
          checkerboardPopupIntensityValue.textContent =
            checkerboardIntensitySlider.value;
        }
        if (checkerboardSizeSlider) {
          checkerboardPopupSize.value = checkerboardSizeSlider.value;
          checkerboardPopupSizeValue.textContent = checkerboardSizeSlider.value;
        }
      }
    });

    // Close popup
    if (checkerboardCloseBtn) {
      checkerboardCloseBtn.addEventListener("click", () => {
        console.log("❌ Closing checkerboard popup via close button");
        checkerboardPopup.style.display = "none";
      });
    }

    // Close popup when clicking outside
    document.addEventListener("click", (e) => {
      if (
        checkerboardPopup.style.display !== "none" &&
        !checkerboardPopup.contains(e.target) &&
        e.target !== checkerboardToggleBtn
      ) {
        console.log("❌ Closing checkerboard popup (clicked outside)");
        checkerboardPopup.style.display = "none";
      }
    });
    console.log("✅ Checkerboard popup toggle attached");
  } else {
    console.error("❌ Checkerboard popup elements not found:", {
      btn: !!checkerboardToggleBtn,
      popup: !!checkerboardPopup,
    });
  }

  // Popup intensity slider
  if (checkerboardPopupIntensity && checkerboardPopupIntensityValue) {
    checkerboardPopupIntensity.addEventListener("input", (e) => {
      const intensity = parseInt(e.target.value);
      checkerboardPopupIntensityValue.textContent = intensity;
      if (checkerboardIntensitySlider) {
        checkerboardIntensitySlider.value = intensity;
        if (checkerboardIntensityValue)
          checkerboardIntensityValue.textContent = intensity;
      }
      updateCheckerboard();
    });
  }

  // Popup size slider
  if (checkerboardPopupSize && checkerboardPopupSizeValue) {
    checkerboardPopupSize.addEventListener("input", (e) => {
      const size = parseInt(e.target.value);
      checkerboardPopupSizeValue.textContent = size;
      if (checkerboardSizeSlider) {
        checkerboardSizeSlider.value = size;
        if (checkerboardSizeValue) checkerboardSizeValue.textContent = size;
      }
      updateCheckerboard();
    });
  }

  // Sync toolbar color picker with settings and update background
  if (viewerBgColorInput) {
    const updateColor = (e) => {
      console.log("🎨 Toolbar color picker changed:", e.target.value);
      const displayArea = document.querySelector(".image-display-area");
      if (displayArea) {
        displayArea.style.backgroundColor = e.target.value;
        console.log("✅ Background color applied:", e.target.value);
      } else {
        console.error("❌ .image-display-area not found");
      }
      if (viewerSettingsBgColorInput) {
        viewerSettingsBgColorInput.value = e.target.value;
      }
    };
    viewerBgColorInput.addEventListener("input", updateColor);
    viewerBgColorInput.addEventListener("change", updateColor);
    console.log("✅ Color picker events attached to toolbar picker");
  }

  // Sync settings panel color picker with toolbar
  if (viewerSettingsBgColorInput) {
    const updateColorFromSettings = (e) => {
      console.log("🎨 Settings color picker changed:", e.target.value);
      const displayArea = document.querySelector(".image-display-area");
      if (displayArea) {
        displayArea.style.backgroundColor = e.target.value;
        console.log("✅ Background color applied:", e.target.value);
      }
      if (viewerBgColorInput) {
        viewerBgColorInput.value = e.target.value;
      }
    };
    viewerSettingsBgColorInput.addEventListener(
      "input",
      updateColorFromSettings,
    );
    viewerSettingsBgColorInput.addEventListener(
      "change",
      updateColorFromSettings,
    );
    console.log("✅ Color picker events attached to settings picker");
  }

  // Checkerboard intensity control
  if (checkerboardIntensitySlider && checkerboardIntensityValue) {
    checkerboardIntensitySlider.addEventListener("input", (e) => {
      const intensity = parseInt(e.target.value);
      checkerboardIntensityValue.textContent = intensity;
      updateCheckerboard();
    });
    console.log("✅ Checkerboard intensity slider attached");
  }

  // Checkerboard size control
  if (checkerboardSizeSlider && checkerboardSizeValue) {
    checkerboardSizeSlider.addEventListener("input", (e) => {
      const size = parseInt(e.target.value);
      checkerboardSizeValue.textContent = size;
      updateCheckerboard();
    });
    console.log("✅ Checkerboard size slider attached");
  }
}

function closeModal() {
  const modal = document.getElementById("imageViewerModal");
  if (modal) {
    modal.classList.add("hidden");
  }

  // Restore body scroll (locked when viewer opened)
  document.body.style.overflow = "";
  document.documentElement.style.overflow = "";

  // Hide background color picker
  const bgColorPickerToolbar = document.getElementById("viewerBgColorPicker");
  if (bgColorPickerToolbar) {
    bgColorPickerToolbar.style.display = "none";
  }

  // Reset all tools and viewer state for next use
  deactivateAllToolsGlobal();
  resetViewerStateOnClose();
}

function openImageModal(imageSrc, filename = null, galleryItemId = null) {
  const modal = document.getElementById("imageViewerModal");
  const wrapper = document.getElementById("image-content-wrapper");

  if (!modal || !wrapper) {
    console.error("Modal or wrapper not found!");
    return;
  }

  // Reset viewer state for fresh start
  resetViewerStateOnClose();

  /* @tweakable Controls whether the modal resets scroll position on open. */
  const resetScrollOnOpen = true;
  if (resetScrollOnOpen) {
    const toolsPanel = modal.querySelector(".viewer-tools");
    if (toolsPanel) {
      toolsPanel.scrollTop = 0;
    }
  }

  viewerState.isSvg = imageSrc.startsWith("data:image/svg+xml");
  viewerState.currentImage = imageSrc;
  viewerState.originalImage = imageSrc;
  viewerState.galleryItemId = galleryItemId; // Store for updates

  // Store filename if provided
  if (filename) {
    viewerState.originalFilename = filename;
  }

  // Detect format from image source
  let detectedFormat = "png";
  if (imageSrc.startsWith("data:image/")) {
    const mimeMatch = imageSrc.match(/data:image\/([^;,]+)/);
    if (mimeMatch) {
      detectedFormat = mimeMatch[1].replace("+xml", ""); // svg+xml -> svg
    }
  } else if (filename) {
    const extMatch = filename.match(/\.([^.]+)$/);
    if (extMatch) {
      detectedFormat = extMatch[1].toLowerCase();
    }
  }

  // Update header with filename and format
  updateViewerHeader(
    filename || viewerState.originalFilename || "untitled",
    detectedFormat,
  );

  // Set format selector to detected format
  const formatSelect = document.getElementById("exportFormatSelect");
  if (formatSelect) {
    formatSelect.value = detectedFormat;
  }

  // Reset zoom and pan for new image
  resetZoom(); // New logic for SVG vs Raster tools
  const rasterButtons = [
    document.getElementById("cropToolBtn"),
    document.getElementById("filterToolBtn"),
    document.getElementById("resizeToolBtn"),
    document.getElementById("vectorizeToolBtn"),
    document.getElementById("removeBackgroundToolBtn"),
  ];
  const svgButtons = [
    document.getElementById("textToolBtn"),
    document.getElementById("drawToolBtn"),
    document.getElementById("pathDeleteToolBtn"),
  ];
  const artboardButton = document.getElementById("artboardToolBtn");
  const importSvgButton = document.getElementById("importSvgToolBtn");

  // Disable color picker checkboxes for SVG images
  const bgColorPickerCheckbox = document.getElementById("bgColorPickerMode");
  const vecColorPickerCheckbox = document.getElementById("vecColorPickerMode");

  if (viewerState.isSvg) {
    // Disable and uncheck color pickers for SVG
    if (bgColorPickerCheckbox) {
      bgColorPickerCheckbox.disabled = true;
      bgColorPickerCheckbox.checked = false;
    }
    if (vecColorPickerCheckbox) {
      vecColorPickerCheckbox.disabled = true;
      vecColorPickerCheckbox.checked = false;
    }
    viewerState.colorPickerMode = false;

    rasterButtons.forEach((btn) => {
      if (btn) {
        btn.style.display = "none";
        btn.disabled = true;
      }
    });
    svgButtons.forEach((btn) => {
      if (btn) {
        btn.style.display = "inline-flex";
        btn.disabled = false;
      }
    });
    if (artboardButton) {
      artboardButton.style.display = "inline-flex";
      artboardButton.disabled = false;
    }
    if (importSvgButton) {
      importSvgButton.style.display = "inline-flex";
      importSvgButton.disabled = false;
    }
  } else {
    // Enable color pickers for raster images
    if (bgColorPickerCheckbox) {
      bgColorPickerCheckbox.disabled = false;
    }
    if (vecColorPickerCheckbox) {
      vecColorPickerCheckbox.disabled = false;
    }

    rasterButtons.forEach((btn) => {
      if (btn) {
        btn.style.display = "inline-flex";
        btn.disabled = false;
      }
    });
    // Ensure vectorize is disabled if it's already an svg
    const vectorizeBtn = document.getElementById("vectorizeToolBtn");
    if (vectorizeBtn) vectorizeBtn.disabled = viewerState.isSvg;

    svgButtons.forEach((btn) => {
      if (btn) {
        btn.style.display = "none";
        btn.disabled = true;
      }
    });
    if (artboardButton) {
      artboardButton.style.display = "none";
      artboardButton.disabled = true;
    }
    if (importSvgButton) {
      importSvgButton.style.display = "none";
      importSvgButton.disabled = true;
    }
  }

  wrapper.innerHTML = ""; // Clear previous content

  if (viewerState.isSvg) {
    // It's an SVG, so parse and inject it.
    try {
      const svgString = atob(imageSrc.split(",")[1]);
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgString, "image/svg+xml");
      const svgElement = svgDoc.documentElement;
      if (svgElement.nodeName === "parsererror")
        throw new Error("SVG parse error");

      // Set some attributes for proper display and interaction
      svgElement.setAttribute("width", "100%");
      svgElement.setAttribute("height", "100%");

      /* @tweakable When true, the initially loaded SVG content is wrapped in a selectable group. */
      const groupLoadedSvg = true;

      if (groupLoadedSvg) {
        const group = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "g",
        );
        group.classList.add("loaded-svg-group", "drawn-shape");

        // Move all children from the loaded SVG into the new group
        while (svgElement.firstChild) {
          group.appendChild(svgElement.firstChild);
        }

        svgElement.appendChild(group);
        makeShapeDraggable(group);
      }

      wrapper.appendChild(svgElement);

      // Set currentImage for SVG (though it won't be used for color picking)
      viewerState.currentImage = imageSrc;

      updateImageInfo(svgElement);
      updateResizeInputsFromImage(
        parseFloat(svgElement.getAttribute("width")) ||
          svgElement.viewBox.baseVal.width,
        parseFloat(svgElement.getAttribute("height")) ||
          svgElement.viewBox.baseVal.height,
      );
    } catch (e) {
      console.error("Failed to inject SVG:", e);
      // Fallback to img tag if injection fails
      wrapper.innerHTML = `<img id="viewerImage" src="${imageSrc}" alt="Viewer Image">`;
      document.getElementById("textToolBtn").disabled = true;
    }
  } else {
    // It's a raster image, use the img tag.
    const img = document.createElement("img");
    img.id = "viewerImage";
    img.src = imageSrc;
    img.alt = "Viewer Image";
    wrapper.appendChild(img);

    // Set currentImage for raster images
    viewerState.currentImage = imageSrc;

    img.onload = () => {
      updateImageInfo(img);
      updateResizeInputsFromImage(img.naturalWidth, img.naturalHeight);
      // Update header with size
      const filename = getCurrentFilename();
      const format = getCurrentFormat();
      updateViewerHeader(filename, format, img.naturalWidth, img.naturalHeight);
    };
  }

  // Common setup
  modal.classList.remove("hidden");
  // Lock page scroll so main content doesn't scroll behind the viewer on mobile
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";
  resetCropOverlay();

  // Show background color picker in viewer toolbar
  const bgColorPickerToolbar = document.getElementById("viewerBgColorPicker");
  if (bgColorPickerToolbar) {
    bgColorPickerToolbar.style.display = "flex";
  }

  // Initialize background color picker controls (do this after modal is visible)
  initBackgroundColorPicker();

  // Setup draggable tools panel
  setupDraggableToolsPanel();

  // Setup tools panel controls (collapse/close)
  setupToolsPanelControls();

  // Initialize history with clean state
  viewerState.undoStack = [];
  viewerState.redoStack = [];
  saveStateToHistory();
}
window.openImageModal = openImageModal;

function setupViewerDragFunctionality() {
  const modal = document.getElementById("imageViewerModal");
  const header = modal?.querySelector(".viewer-header");
  if (!modal || !header) return;

  let isDragging = false;
  let dragOffset = { x: 0, y: 0 };

  header.removeEventListener("mousedown", header._dragMouseDown);
  document.removeEventListener("mousemove", header._dragMouseMove);
  document.removeEventListener("mouseup", header._dragMouseUp);

  const dragMouseDown = (e) => {
    // Prevent drag if interacting with tool content
    if (e.target.closest(".viewer-content")) return;
    isDragging = true;
    const rect = modal.getBoundingClientRect();
    dragOffset.x = e.clientX - rect.left;
    dragOffset.y = e.clientY - rect.top;
    e.preventDefault();
  };

  const dragMouseMove = (e) => {
    if (!isDragging) return;
    const newX = Math.max(
      0,
      Math.min(window.innerWidth - modal.offsetWidth, e.clientX - dragOffset.x),
    );
    const newY = Math.max(
      0,
      Math.min(
        window.innerHeight - modal.offsetHeight,
        e.clientY - dragOffset.y,
      ),
    );
    modal.style.left = `${newX}px`;
    modal.style.top = `${newY}px`;
  };

  const dragMouseUp = () => {
    isDragging = false;
  };

  // Store references for cleanup
  header._dragMouseDown = dragMouseDown;
  header._dragMouseMove = dragMouseMove;
  header._dragMouseUp = dragMouseUp;

  header.addEventListener("mousedown", dragMouseDown);
  document.addEventListener("mousemove", dragMouseMove);
  document.addEventListener("mouseup", dragMouseUp);

  header.addEventListener("touchstart", (e) => {
    isDragging = true;
    const touch = e.touches[0];
    const rect = modal.getBoundingClientRect();
    dragOffset.x = touch.clientX - rect.left;
    dragOffset.y = touch.clientY - rect.top;
    e.preventDefault();
  });

  document.addEventListener("touchmove", (e) => {
    if (!isDragging) return;
    const touch = e.touches[0];
    const newX = Math.max(
      0,
      Math.min(
        window.innerWidth - modal.offsetWidth,
        touch.clientX - dragOffset.x,
      ),
    );
    const newY = Math.max(
      0,
      Math.min(
        window.innerHeight - modal.offsetHeight,
        touch.clientY - dragOffset.y,
      ),
    );
    modal.style.left = `${newX}px`;
    modal.style.top = `${newY}px`;
    e.preventDefault();
  });

  document.addEventListener("touchend", () => {
    isDragging = false;
  });
}

function clearViewerState() {
  viewerState.currentImage = null;
  viewerState.originalImage = null;
  viewerState.cropData = { left: 0, top: 0, width: 100, height: 100 };
  viewerState.currentFilter = "none";
  viewerState.isDragging = false;
  viewerState.dragHandle = null;
  viewerState.dragStartPos = { x: 0, y: 0 };
  viewerState.dragStartCrop = { left: 0, top: 0, width: 100, height: 100 };
  viewerState.imageRect = null;
  const viewerImagePreview = document.getElementById("viewerImagePreview");
  if (viewerImagePreview) viewerImagePreview.innerHTML = "";
  const openViewerBtn = document.getElementById("openViewerBtn");
  if (openViewerBtn) {
    openViewerBtn.disabled = false;
    openViewerBtn.textContent = viewerButtonTextEmpty;
  }
  const viewerImageInput = document.getElementById("viewerImageInput");
  if (viewerImageInput) viewerImageInput.value = "";
}

function openAiSvgGeneratorModal() {
  const modal = document.getElementById("aiSvgGeneratorModal");
  if (modal) {
    const isHidden = modal.classList.contains("hidden");
    if (isHidden) {
      // Close BG panel if open
      const bgPanel = document.getElementById("aiBgGeneratorModal");
      if (bgPanel) bgPanel.classList.add("hidden");
      modal.classList.remove("hidden");
      modal.scrollIntoView({ behavior: "smooth", block: "nearest" });
      updateAiPreviewText();
    } else {
      closeAiSvgGeneratorModal();
      return;
    }
  }
}

function closeAiSvgGeneratorModal() {
  const modal = document.getElementById("aiSvgGeneratorModal");
  if (modal) {
    modal.classList.add("hidden");
    const colorSelect = document.getElementById("aiColorCount");
    if (colorSelect) colorSelect.value = "8";
    const styleSelect = document.getElementById("aiStyle");
    if (styleSelect) styleSelect.value = "flat";
    const customPrompt = document.getElementById("aiCustomPrompt");
    if (customPrompt) customPrompt.value = "";
    // Reset preview
    const previewContainer = document.getElementById("aiPreviewContainer");
    if (previewContainer) {
      previewContainer.innerHTML =
        '<span class="preview-placeholder">Preview will appear here</span>';
    }
    // Hide download section
    const downloadSection = document.querySelector(".ai-download-section");
    if (downloadSection) {
      downloadSection.style.display = "none";
    }
    // Reset use button
    const useBtn = document.getElementById("useGeneratedSvgBtn");
    if (useBtn) {
      useBtn.disabled = true;
      delete useBtn.dataset.svgType;
      delete useBtn.dataset.aiImageUrl;
      delete useBtn.dataset.originalImageUrl;
      delete useBtn.dataset.shapeType;
    }
  }
}

function setupPopupDragFunctionality() {
  const modal = document.getElementById("aiSvgGeneratorModal");
  const header = modal?.querySelector(".popup-header");
  if (!modal || !header) return;

  let isDragging = false;
  let dragOffset = { x: 0, y: 0 };

  header.removeEventListener("mousedown", header._dragMouseDown);
  document.removeEventListener("mousemove", header._dragMouseMove);
  document.removeEventListener("mouseup", header._dragMouseUp);

  const dragMouseDown = (e) => {
    isDragging = true;
    const rect = modal.getBoundingClientRect();
    dragOffset.x = e.clientX - rect.left;
    dragOffset.y = e.clientY - rect.top;
    // Prevent text selection during drag
    e.preventDefault();
  };

  const dragMouseMove = (e) => {
    if (!isDragging) return;
    const newX = Math.max(
      0,
      Math.min(window.innerWidth - modal.offsetWidth, e.clientX - dragOffset.x),
    );
    const newY = Math.max(
      0,
      Math.min(
        window.innerHeight - modal.offsetHeight,
        e.clientY - dragOffset.y,
      ),
    );
    modal.style.left = `${newX}px`;
    modal.style.top = `${newY}px`;
    modal.style.transform = "none";
  };

  const dragMouseUp = () => {
    isDragging = false;
  };
  header._dragMouseDown = dragMouseDown;
  header._dragMouseMove = dragMouseMove;
  header._dragMouseUp = dragMouseUp;

  header.addEventListener("mousedown", dragMouseDown);
  document.addEventListener("mousemove", dragMouseMove);
  document.addEventListener("mouseup", dragMouseUp);

  header.addEventListener(
    "touchstart",
    (e) => {
      isDragging = true;
      const touch = e.touches[0];
      const rect = modal.getBoundingClientRect();
      dragOffset.x = touch.clientX - rect.left;
      dragOffset.y = touch.clientY - rect.top;
      e.preventDefault();
    },
    { passive: false },
  );

  document.addEventListener("touchmove", (e) => {
    if (!isDragging) return;
    const touch = e.touches[0];
    const newX = Math.max(
      0,
      Math.min(
        window.innerWidth - modal.offsetWidth,
        touch.clientX - dragOffset.x,
      ),
    );
    const newY = Math.max(
      0,
      Math.min(
        window.innerHeight - modal.offsetHeight,
        touch.clientY - dragOffset.y,
      ),
    );
    modal.style.left = `${newX}px`;
    modal.style.top = `${newY}px`;
    modal.style.transform = "none";
    e.preventDefault();
  });

  document.addEventListener("touchend", () => {
    isDragging = false;
  });
}

function downloadVectorizedSvg(svgDataUrl, shapeType) {
  try {
    if (!svgDataUrl || !svgDataUrl.startsWith("data:image/svg+xml")) {
      throw new Error("Invalid SVG data URL provided");
    }
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const filename = `ai-vectorized-${shapeType}-${timestamp}.svg`;
    const svgContent = atob(svgDataUrl.split(",")[1]);
    downloadTextAsFile(svgContent, filename, "image/svg+xml");
    if (window.showFeedback) {
      window.showFeedback(
        `Vectorized ${shapeType} SVG downloaded successfully!`,
        "success",
      );
    }
  } catch (error) {
    console.error("Error downloading vectorized SVG:", error);
    if (window.showFeedback) {
      window.showFeedback(`Download failed: ${error.message}`, "error");
    }
  }
}

function setupCropDragHandlers() {
  const cropOverlay = document.getElementById("cropOverlay");
  const cropRectangle = cropOverlay?.querySelector(".crop-rectangle");
  const viewerImage = document.getElementById("viewerImage");
  if (!cropOverlay || !cropRectangle || !viewerImage) return;

  const isMobile = isMobileDevice();

  // Mobile: enlarge handles for touch
  if (isMobile) {
    const handles = cropOverlay.querySelectorAll(".crop-handle");
    handles.forEach((handle) => {
      handle.classList.add("mobile-size");
    });
  }

  const handles = cropOverlay.querySelectorAll(".crop-handle");
  handles.forEach((handle) => {
    handle.addEventListener("mousedown", startCropDrag);
    handle.addEventListener("touchstart", startCropDrag, { passive: false });
  });

  // Make crop rectangle itself draggable (move entire crop area)
  cropRectangle.addEventListener("mousedown", startCropRectangleDrag);
  cropRectangle.addEventListener("touchstart", startCropRectangleDrag, {
    passive: false,
  });
  cropRectangle.style.cursor = "move";

  // Global handlers for drag and end
  document.addEventListener("mousemove", updateCropDrag);
  document.addEventListener("mouseup", endCropDrag);
  document.addEventListener("touchmove", updateCropDrag, { passive: false });
  document.addEventListener("touchend", endCropDrag);

  // Disable wheel zoom during crop
  const imageDisplayArea = document.querySelector(".image-display-area");
  if (imageDisplayArea) {
    imageDisplayArea.addEventListener("wheel", preventWheelZoomDuringCrop, {
      passive: false,
    });
  }

  // Pinch-to-zoom on crop overlay (mobile only)
  if (isMobile) {
    setupCropPinchZoom(cropOverlay, viewerImage);
  }
}

function preventWheelZoomDuringCrop(e) {
  const cropOverlay = document.getElementById("cropOverlay");
  if (cropOverlay && !cropOverlay.classList.contains("hidden")) {
    e.preventDefault();
    e.stopPropagation();
    console.log("🚫 Wheel zoom blocked during crop");
    return false;
  }
}

function startCropRectangleDrag(e) {
  // Only drag if clicking on the rectangle itself, not the handles
  if (e.target.classList.contains("crop-handle")) {
    return;
  }

  e.preventDefault();
  e.stopPropagation();

  const viewerImage = document.getElementById("viewerImage");
  if (!viewerImage) return;

  vibrateOnAction(10);

  viewerState.isDraggingRect = true;
  viewerState.imageRect = viewerImage.getBoundingClientRect();

  const clientX = e.type === "touchstart" ? e.touches[0].clientX : e.clientX;
  const clientY = e.type === "touchstart" ? e.touches[0].clientY : e.clientY;

  viewerState.dragStartPos = { x: clientX, y: clientY };
  viewerState.dragStartCrop = { ...viewerState.cropData };

  console.log("🖐️ Crop rectangle drag started:", viewerState.cropData);

  if (!isMobileDevice()) {
    document.body.style.cursor = "move";
  }
}

function setupCropPinchZoom(cropOverlay, viewerImage) {
  let initialDistance = 0;
  let initialZoom = 1;

  cropOverlay.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const touch1 = e.touches[0];
        const touch2 = e.touches[1];
        initialDistance = Math.hypot(
          touch2.clientX - touch1.clientX,
          touch2.clientY - touch1.clientY,
        );
        const computedStyle = window.getComputedStyle(viewerImage);
        const matrix = new DOMMatrix(computedStyle.transform);
        initialZoom = matrix.a || 1;
      }
    },
    { passive: false },
  );

  cropOverlay.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const touch1 = e.touches[0];
        const touch2 = e.touches[1];
        const currentDistance = Math.hypot(
          touch2.clientX - touch1.clientX,
          touch2.clientY - touch1.clientY,
        );

        if (initialDistance > 0) {
          const scale = currentDistance / initialDistance;
          const newZoom = Math.max(0.5, Math.min(3, initialZoom * scale));
          viewerImage.style.transform = `scale(${newZoom})`;
          vibrateOnAction(5); // Light feedback
        }
      }
    },
    { passive: false },
  );
}
function startCropDrag(e) {
  e.preventDefault();
  const viewerImage = document.getElementById("viewerImage");
  if (!viewerImage) return;

  // Haptic feedback on grab
  vibrateOnAction(10);

  viewerState.isDragging = true;
  viewerState.dragHandle = e.target;
  // Get image bounds for calculations
  viewerState.imageRect = viewerImage.getBoundingClientRect();
  // Store initial mouse/touch position
  const clientX = e.type === "touchstart" ? e.touches[0].clientX : e.clientX;
  const clientY = e.type === "touchstart" ? e.touches[0].clientY : e.clientY;
  viewerState.dragStartPos = { x: clientX, y: clientY };
  viewerState.dragStartCrop = { ...viewerState.cropData };

  const handleType = viewerState.dragHandle.classList.contains("corner")
    ? "corner"
    : "edge";
  const handleClass = Array.from(viewerState.dragHandle.classList).find((c) =>
    [
      "top-left",
      "top-right",
      "bottom-left",
      "bottom-right",
      "top",
      "bottom",
      "left",
      "right",
    ].includes(c),
  );

  console.log("✋ Crop drag started:", {
    handleType,
    handleClass,
    startPos: `(${clientX}, ${clientY})`,
    cropData: viewerState.cropData,
  });

  // Add dragging class for visual feedback
  viewerState.dragHandle.classList.add("dragging");

  if (!isMobileDevice()) {
    document.body.style.cursor = getCursorForHandle(viewerState.dragHandle);
  }
}
function getCursorForHandle(handle) {
  if (
    handle.classList.contains("top-left") ||
    handle.classList.contains("bottom-right")
  ) {
    return "nw-resize";
  } else if (
    handle.classList.contains("top-right") ||
    handle.classList.contains("bottom-left")
  ) {
    return "ne-resize";
  } else if (
    handle.classList.contains("top") ||
    handle.classList.contains("bottom")
  ) {
    return "n-resize";
  } else if (
    handle.classList.contains("left") ||
    handle.classList.contains("right")
  ) {
    return "e-resize";
  }
  return "move";
}
function updateCropDrag(e) {
  // Handle rectangle dragging (move entire crop)
  if (viewerState.isDraggingRect && viewerState.imageRect) {
    e.preventDefault();

    const clientX = e.type === "touchmove" ? e.touches[0].clientX : e.clientX;
    const clientY = e.type === "touchmove" ? e.touches[0].clientY : e.clientY;

    const viewerImage = document.getElementById("viewerImage");
    if (!viewerImage) return;

    const computedStyle = window.getComputedStyle(viewerImage);
    const matrix = new DOMMatrix(computedStyle.transform);
    const currentScale = matrix.a || 1;

    const deltaX =
      ((clientX - viewerState.dragStartPos.x) /
        (viewerState.imageRect.width * currentScale)) *
      100;
    const deltaY =
      ((clientY - viewerState.dragStartPos.y) /
        (viewerState.imageRect.height * currentScale)) *
      100;

    let newLeft = viewerState.dragStartCrop.left + deltaX;
    let newTop = viewerState.dragStartCrop.top + deltaY;

    // Constrain to image edges
    newLeft = Math.max(
      0,
      Math.min(100 - viewerState.dragStartCrop.width, newLeft),
    );
    newTop = Math.max(
      0,
      Math.min(100 - viewerState.dragStartCrop.height, newTop),
    );

    // Snap to edges (within 2% threshold)
    if (newLeft < 2) newLeft = 0;
    if (newTop < 2) newTop = 0;
    if (newLeft > 100 - viewerState.dragStartCrop.width - 2)
      newLeft = 100 - viewerState.dragStartCrop.width;
    if (newTop > 100 - viewerState.dragStartCrop.height - 2)
      newTop = 100 - viewerState.dragStartCrop.height;

    viewerState.cropData = {
      left: newLeft,
      top: newTop,
      width: viewerState.dragStartCrop.width,
      height: viewerState.dragStartCrop.height,
    };

    updateCropOverlay();
    updateCropInputs();
    return;
  }

  // Handle dragging (resize crop)
  if (
    !viewerState.isDragging ||
    !viewerState.dragHandle ||
    !viewerState.imageRect
  )
    return;
  e.preventDefault();

  const clientX = e.type === "touchmove" ? e.touches[0].clientX : e.clientX;
  const clientY = e.type === "touchmove" ? e.touches[0].clientY : e.clientY;

  // Use improved coordinate calculation that accounts for zoom
  const viewerImage = document.getElementById("viewerImage");
  if (!viewerImage) return;

  // Get current zoom level from transform
  const computedStyle = window.getComputedStyle(viewerImage);
  const matrix = new DOMMatrix(computedStyle.transform);
  const currentScale = matrix.a || 1;

  // Calculate delta with zoom compensation
  const deltaX =
    ((clientX - viewerState.dragStartPos.x) /
      (viewerState.imageRect.width * currentScale)) *
    100;
  const deltaY =
    ((clientY - viewerState.dragStartPos.y) /
      (viewerState.imageRect.height * currentScale)) *
    100;
  const handle = viewerState.dragHandle;
  const startCrop = viewerState.dragStartCrop;
  let newCrop = { ...startCrop };
  if (handle.classList.contains("corner")) {
    if (handle.classList.contains("top-left")) {
      newCrop.left = Math.max(
        0,
        Math.min(
          startCrop.left + startCrop.width - viewerState.minCropSize,
          startCrop.left + deltaX,
        ),
      );
      newCrop.top = Math.max(
        0,
        Math.min(
          startCrop.top + startCrop.height - viewerState.minCropSize,
          startCrop.top + deltaY,
        ),
      );
      newCrop.width = startCrop.width - (newCrop.left - startCrop.left);
      newCrop.height = startCrop.height - (newCrop.top - startCrop.top);
    } else if (handle.classList.contains("top-right")) {
      newCrop.top = Math.max(
        0,
        Math.min(
          startCrop.top + startCrop.height - viewerState.minCropSize,
          startCrop.top + deltaY,
        ),
      );
      newCrop.width = Math.max(
        viewerState.minCropSize,
        Math.min(100 - startCrop.left, startCrop.width + deltaX),
      );
      newCrop.height = startCrop.height - (newCrop.top - startCrop.top);
    } else if (handle.classList.contains("bottom-left")) {
      newCrop.left = Math.max(
        0,
        Math.min(
          startCrop.left + startCrop.width - viewerState.minCropSize,
          startCrop.left + deltaX,
        ),
      );
      newCrop.width = startCrop.width - (newCrop.left - startCrop.left);
      newCrop.height = Math.max(
        viewerState.minCropSize,
        Math.min(100 - startCrop.top, startCrop.height + deltaY),
      );
    } else if (handle.classList.contains("bottom-right")) {
      newCrop.width = Math.max(
        viewerState.minCropSize,
        Math.min(100 - startCrop.left, startCrop.width + deltaX),
      );
      newCrop.height = Math.max(
        viewerState.minCropSize,
        Math.min(100 - startCrop.top, startCrop.height + deltaY),
      );
    }
  } else if (handle.classList.contains("edge")) {
    if (handle.classList.contains("top")) {
      newCrop.top = Math.max(
        0,
        Math.min(
          startCrop.top + startCrop.height - viewerState.minCropSize,
          startCrop.top + deltaY,
        ),
      );
      newCrop.height = startCrop.height - (newCrop.top - startCrop.top);
    } else if (handle.classList.contains("bottom")) {
      newCrop.height = Math.max(
        viewerState.minCropSize,
        Math.min(100 - startCrop.top, startCrop.height + deltaY),
      );
    } else if (handle.classList.contains("left")) {
      newCrop.left = Math.max(
        0,
        Math.min(
          startCrop.left + startCrop.width - viewerState.minCropSize,
          startCrop.left + deltaX,
        ),
      );
      newCrop.width = startCrop.width - (newCrop.left - startCrop.left);
    } else if (handle.classList.contains("right")) {
      newCrop.width = Math.max(
        viewerState.minCropSize,
        Math.min(100 - startCrop.left, startCrop.width + deltaX),
      );
    }
  }
  newCrop.left = Math.max(0, Math.min(100 - newCrop.width, newCrop.left));
  newCrop.top = Math.max(0, Math.min(100 - newCrop.height, newCrop.top));
  newCrop.width = Math.max(
    viewerState.minCropSize,
    Math.min(100 - newCrop.left, newCrop.width),
  );
  newCrop.height = Math.max(
    viewerState.minCropSize,
    Math.min(100 - newCrop.top, newCrop.height),
  );
  // Update crop state and UI
  viewerState.cropData = newCrop;
  updateCropOverlay();
  updateCropInputs();
}

function endCropDrag(e) {
  if (!viewerState.isDragging && !viewerState.isDraggingRect) return;

  // Haptic feedback on release
  vibrateOnAction(5);

  if (viewerState.isDraggingRect) {
    console.log("✋ Crop rectangle drag ended:", viewerState.cropData);
    viewerState.isDraggingRect = false;
  }

  viewerState.isDragging = false;
  if (viewerState.dragHandle) {
    viewerState.dragHandle.classList.remove("dragging");
    viewerState.dragHandle = null;
  }

  if (!isMobileDevice()) {
    document.body.style.cursor = "";
  }

  viewerState.imageRect = null;
}

async function applyResize() {
  try {
    const viewerImage = document.getElementById("viewerImage");
    const resizeWidth = document.getElementById("resizeWidth");
    const resizeHeight = document.getElementById("resizeHeight");
    const resizeAlgorithm = document.getElementById("resizeAlgorithm");
    const resizeFitMode = document.getElementById("resizeFitMode");

    if (
      !viewerImage ||
      !resizeWidth ||
      !resizeHeight ||
      !viewerState.currentImage
    ) {
      if (window.showFeedback) {
        window.showFeedback("Missing required elements for resize", "error");
      }
      return;
    }

    saveStateToHistory();

    const targetWidth = parseInt(resizeWidth.value) || 800;
    const targetHeight = parseInt(resizeHeight.value) || 600;
    const algorithm = resizeAlgorithm?.value || "smooth";
    const fitMode = resizeFitMode?.value || "fill";

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      // Apply resize algorithm settings
      switch (algorithm) {
        case "pixelated":
          ctx.imageSmoothingEnabled = false;
          break;
        case "smooth":
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "medium";
          break;
        case "high-quality":
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          break;
      }

      // Calculate dimensions based on fit mode
      let srcX = 0,
        srcY = 0,
        srcWidth = img.width,
        srcHeight = img.height;
      let destWidth = targetWidth,
        destHeight = targetHeight;

      switch (fitMode) {
        case "contain": {
          // Fit inside - maintain aspect ratio, may add letterboxing
          const imgAspect = img.width / img.height;
          const targetAspect = targetWidth / targetHeight;

          if (imgAspect > targetAspect) {
            destWidth = targetWidth;
            destHeight = targetWidth / imgAspect;
          } else {
            destHeight = targetHeight;
            destWidth = targetHeight * imgAspect;
          }

          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const offsetX = (targetWidth - destWidth) / 2;
          const offsetY = (targetHeight - destHeight) / 2;
          ctx.drawImage(img, offsetX, offsetY, destWidth, destHeight);
          break;
        }

        case "cover": {
          // Cover - fill entire canvas, may crop
          const imgAspect = img.width / img.height;
          const targetAspect = targetWidth / targetHeight;

          if (imgAspect > targetAspect) {
            srcWidth = img.height * targetAspect;
            srcX = (img.width - srcWidth) / 2;
          } else {
            srcHeight = img.width / targetAspect;
            srcY = (img.height - srcHeight) / 2;
          }

          canvas.width = targetWidth;
          canvas.height = targetHeight;
          ctx.drawImage(
            img,
            srcX,
            srcY,
            srcWidth,
            srcHeight,
            0,
            0,
            targetWidth,
            targetHeight,
          );
          break;
        }

        case "scale-down": {
          // Only scale down if image is larger
          if (img.width <= targetWidth && img.height <= targetHeight) {
            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);
          } else {
            const imgAspect = img.width / img.height;
            const targetAspect = targetWidth / targetHeight;

            if (imgAspect > targetAspect) {
              destWidth = targetWidth;
              destHeight = targetWidth / imgAspect;
            } else {
              destHeight = targetHeight;
              destWidth = targetHeight * imgAspect;
            }

            canvas.width = destWidth;
            canvas.height = destHeight;
            ctx.drawImage(img, 0, 0, destWidth, destHeight);
          }
          break;
        }

        case "fill":
        default: {
          // Stretch to fill
          canvas.width = targetWidth;
          canvas.height = targetHeight;
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
          break;
        }
      }

      const resizedDataUrl = canvas.toDataURL("image/png");
      viewerState.currentImage = resizedDataUrl;
      viewerImage.src = resizedDataUrl;
      updateResizeInputsFromImage(canvas.width, canvas.height);

      // Update header with new size
      const filename = getCurrentFilename();
      const format = getCurrentFormat();
      updateViewerHeader(filename, format, canvas.width, canvas.height);

      if (window.showFeedback) {
        window.showFeedback(
          `✓ Resized to ${canvas.width}×${canvas.height}px (${fitMode}, ${algorithm})`,
          "success",
        );
      }
      updateImageInfo();
    };

    img.onerror = () => {
      if (window.showFeedback) {
        window.showFeedback(
          "Error: Could not resize image (CORS restriction)",
          "error",
        );
      }
    };
    img.src = viewerState.currentImage;
  } catch (error) {
    console.error("Resize error:", error);
    if (window.showFeedback) {
      window.showFeedback("Error applying resize: " + error.message, "error");
    }
  }
}

async function downloadResizedImage() {
  try {
    const resizeWidth = document.getElementById("resizeWidth");
    const resizeHeight = document.getElementById("resizeHeight");
    if (!resizeWidth || !resizeHeight || !viewerState.currentImage) return;

    saveStateToHistory();

    const targetWidth = parseInt(resizeWidth.value) || 800;
    const targetHeight = parseInt(resizeHeight.value) || 600;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      const selectedFormat = getSelectedDownloadFormat();
      const resizedDataUrl = canvas.toDataURL(`image/${selectedFormat}`, 0.95);
      downloadImage(
        resizedDataUrl,
        `resized-${targetWidth}x${targetHeight}.${selectedFormat}`,
      );
      if (window.showFeedback) {
        window.showFeedback(
          `Resized image downloaded as ${selectedFormat.toUpperCase()}!`,
          "success",
        );
      }
    };
    img.onerror = () => {
      if (window.showFeedback) {
        window.showFeedback("Error: Could not download resized image", "error");
      }
    };
    img.src = viewerState.currentImage;
  } catch (error) {
    console.error("Download resize error:", error);
    if (window.showFeedback) {
      window.showFeedback(
        "Error downloading resized image: " + error.message,
        "error",
      );
    }
  }
}

// --- ZOOM & PAN IMPLEMENTATION ---

function updateImageTransform() {
  const wrapper = document.getElementById("image-content-wrapper");
  if (wrapper) {
    const { x, y } = viewerState.panOffset;
    const scale = viewerState.zoomLevel;
    wrapper.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }
  const zoomIndicator = document.getElementById("zoomLevelIndicator");
  if (zoomIndicator) {
    zoomIndicator.textContent = `${Math.round(viewerState.zoomLevel * 100)}%`;
  }
}

function zoom(factor, mousePos = null) {
  const wrapper = document.getElementById("image-content-wrapper");
  if (!wrapper) return;

  saveStateToHistory();

  const newZoom = Math.max(
    viewerState.minZoom,
    Math.min(viewerState.maxZoom, viewerState.zoomLevel * factor),
  );
  if (newZoom === viewerState.zoomLevel) return;

  const rect = wrapper.getBoundingClientRect();
  const imageDisplayArea = wrapper.parentElement.getBoundingClientRect();

  // If mousePos is not provided, use the center of the viewport
  const zoomOrigin = mousePos
    ? { x: mousePos.x - rect.left, y: mousePos.y - rect.top }
    : {
        x: imageDisplayArea.width / 2 - rect.left,
        y: imageDisplayArea.height / 2 - rect.top,
      };

  const zoomFactor = newZoom / viewerState.zoomLevel;

  // Adjust pan offset to zoom towards the origin point
  viewerState.panOffset.x =
    viewerState.panOffset.x - zoomOrigin.x * (zoomFactor - 1);
  viewerState.panOffset.y =
    viewerState.panOffset.y - zoomOrigin.y * (zoomFactor - 1);

  viewerState.zoomLevel = newZoom;
  const imageDisplayAreaEl = document.querySelector(".image-display-area");
  imageDisplayAreaEl.style.cursor = newZoom > 1 ? "grab" : "default";

  updateImageTransform();
}

function resetZoom() {
  viewerState.zoomLevel = 1;
  viewerState.panOffset = { x: 0, y: 0 };
  const imageDisplayAreaEl = document.querySelector(".image-display-area");
  if (imageDisplayAreaEl) {
    imageDisplayAreaEl.style.cursor = "default";
  }
  updateImageTransform();
}

function handleWheelZoom(e) {
  // Block zoom during crop tool
  const cropOverlay = document.getElementById("cropOverlay");
  if (cropOverlay && !cropOverlay.classList.contains("hidden")) {
    e.preventDefault();
    e.stopPropagation();
    console.log("🚫 Wheel zoom blocked during crop");
    return false;
  }

  if (viewerState.isDrawingMode) return; // Disable zoom in drawing mode
  e.preventDefault();
  const factor = 1 - e.deltaY * viewerState.zoomSensitivity;
  zoom(factor, { x: e.clientX, y: e.clientY });
}

function startPan(e) {
  if (e.button !== 0) return; // Only left mouse button
  if (viewerState.zoomLevel <= 1 && !viewerState.isDrawingMode) return;
  if (viewerState.isDrawingMode) return; // Disable panning in drawing mode

  // Disable panning when drag selection mode is active
  const dragSelectCheckbox = document.getElementById("pathDragSelectMode");
  if (dragSelectCheckbox && dragSelectCheckbox.checked) return;

  e.preventDefault();
  const imageDisplayArea = e.currentTarget;
  imageDisplayArea.classList.add("grabbing");
  const wrapper = document.getElementById("image-content-wrapper");
  if (wrapper) wrapper.classList.add("no-transition");

  viewerState.isPanning = true;
  viewerState.panStart = {
    x: e.clientX - viewerState.panOffset.x,
    y: e.clientY - viewerState.panOffset.y,
  };
}

function pan(e) {
  if (!viewerState.isPanning) return;
  e.preventDefault();

  viewerState.panOffset.x = e.clientX - viewerState.panStart.x;
  viewerState.panOffset.y = e.clientY - viewerState.panStart.y;

  updateImageTransform();
}

function endPan(e) {
  if (!viewerState.isPanning) return;

  const imageDisplayArea = document.querySelector(".image-display-area");
  if (imageDisplayArea) imageDisplayArea.classList.remove("grabbing");

  const wrapper = document.getElementById("image-content-wrapper");
  if (wrapper) wrapper.classList.remove("no-transition");

  viewerState.isPanning = false;
}

window.imageViewer = {
  initImageViewer,
  clearViewerState,
  getViewerState: () => viewerState,
};

// --- TEXT TOOL IMPLEMENTATION ---

function setupTextTool() {
  const wrapper = document.getElementById("image-content-wrapper");
  if (!wrapper || !viewerState.isSvg) return;

  wrapper.style.cursor = "crosshair";
  wrapper.addEventListener("click", addTextToSvg);
}

function deactivateTextTool() {
  const wrapper = document.getElementById("image-content-wrapper");
  if (!wrapper) return;

  wrapper.style.cursor = viewerState.isDrawingMode ? "crosshair" : "default";
  wrapper.removeEventListener("click", addTextToSvg);
}

function addTextToSvg(event) {
  const wrapper = document.getElementById("image-content-wrapper");
  const svg = wrapper.querySelector("svg");
  if (!svg) return;

  // Deselect any currently selected text element if clicking on the SVG background
  if (
    viewerState.selectedTextElement &&
    !event.target.classList.contains("draggable-text")
  ) {
    viewerState.selectedTextElement.classList.remove("selected");
    viewerState.selectedTextElement = null;
  }

  // Prevent adding text when clicking on already added text
  if (event.target.classList.contains("draggable-text")) return;

  saveStateToHistory();

  const pt = svg.createSVGPoint();
  pt.x = event.clientX;
  pt.y = event.clientY;

  // Transform viewport coordinates to SVG coordinates
  const svgP = pt.matrixTransform(svg.getScreenCTM().inverse());

  const textContent = document.getElementById("textContent").value;
  const fontFamily = document.getElementById("textFontFamily").value;
  const fontSize = document.getElementById("textFontSize").value;
  const fontWeight = document.getElementById("textFontWeight").value;
  const fill = document.getElementById("textFillColor").value;
  const stroke = document.getElementById("textStrokeColor").value;
  const strokeWidth = document.getElementById("textStrokeWidth").value;
  const useGradient = document.getElementById("textUseGradient").checked;

  const textElement = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "text",
  );
  textElement.setAttribute("x", svgP.x);
  textElement.setAttribute("y", svgP.y);
  textElement.setAttribute("font-family", fontFamily);
  textElement.setAttribute("font-size", fontSize);
  textElement.setAttribute("font-weight", fontWeight);

  if (useGradient) {
    const color2 = document.getElementById("textGradientColor2").value;
    const gradientType = document.getElementById("textGradientType").value;
    const gradientId = `text-gradient-${Date.now()}`;

    const defs =
      svg.querySelector("defs") ||
      document.createElementNS("http://www.w3.org/2000/svg", "defs");
    if (!svg.querySelector("defs")) {
      svg.insertBefore(defs, svg.firstChild);
    }

    let gradient;
    if (gradientType === "radial") {
      gradient = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "radialGradient",
      );
    } else {
      gradient = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "linearGradient",
      );
      gradient.setAttribute("x1", "0%");
      gradient.setAttribute("y1", "0%");
      gradient.setAttribute("x2", "100%");
      gradient.setAttribute("y2", "0%");
    }
    gradient.id = gradientId;

    const stop1 = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "stop",
    );
    stop1.setAttribute("offset", "0%");
    stop1.setAttribute("stop-color", fill);
    const stop2 = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "stop",
    );
    stop2.setAttribute("offset", "100%");
    stop2.setAttribute("stop-color", color2);

    gradient.appendChild(stop1);
    gradient.appendChild(stop2);
    defs.appendChild(gradient);

    textElement.setAttribute("fill", `url(#${gradientId})`);
  } else {
    textElement.setAttribute("fill", fill);
  }

  textElement.setAttribute("stroke", stroke);
  textElement.setAttribute("stroke-width", strokeWidth);
  textElement.setAttribute("class", "draggable-text");
  /* @tweakable Anchor text to the middle for more intuitive placement */
  textElement.setAttribute("text-anchor", "middle");
  textElement.textContent = textContent;

  svg.appendChild(textElement);
  makeTextDraggable(textElement);

  if (window.showFeedback) {
    window.showFeedback(
      "Text added! You can drag it to reposition.",
      "success",
    );
  }
}

function makeTextDraggable(element) {
  let isDragging = false;
  let offset = { x: 0, y: 0 };
  let hasDragged = false;

  const startDrag = (e) => {
    // Only drag with select tool active, and not in shape edit mode
    if (
      (viewerState.activeTool !== "text" &&
        viewerState.currentDrawTool !== "select") ||
      viewerState.editingShape
    )
      return;

    const wasSelected = viewerState.selectedTextElement === element;
    element.dataset.wasSelectedOnClick = wasSelected;

    isDragging = true;
    hasDragged = false; // Reset drag flag

    // Deselect previous element
    if (
      viewerState.selectedTextElement &&
      viewerState.selectedTextElement !== element
    ) {
      viewerState.selectedTextElement.classList.remove("selected");
    }
    viewerState.selectedTextElement = element;

    // Update UI from selected text
    updateTextUIFromElement(element);

    const CTM = element.ownerSVGElement.getScreenCTM();
    offset.x =
      (e.clientX - CTM.e) / CTM.a - parseFloat(element.getAttribute("x"));
    offset.y =
      (e.clientY - CTM.f) / CTM.d - parseFloat(element.getAttribute("y"));
    element.classList.add("selected");
    e.stopPropagation(); // Prevent adding new text
  };

  const drag = (e) => {
    if (isDragging) {
      e.preventDefault();
      hasDragged = true;
      const CTM = element.ownerSVGElement.getScreenCTM();
      const newX = (e.clientX - CTM.e) / CTM.a - offset.x;
      const newY = (e.clientY - CTM.f) / CTM.d - offset.y;
      element.setAttribute("x", newX);
      element.setAttribute("y", newY);
    }
  };

  const endDrag = () => {
    if (isDragging && hasDragged) {
      saveStateToHistory();
    } else if (
      isDragging &&
      !hasDragged &&
      element.dataset.wasSelectedOnClick === "true"
    ) {
      // This was a click on an already selected item, enter edit mode
      if (viewerState.enableShapeEditing) {
        enterShapeEditMode(element);
      }
    }

    isDragging = false;
    hasDragged = false;
    delete element.dataset.wasSelectedOnClick;
    // Don't remove 'selected' class immediately to allow for z-index changes
    // It will be removed when another element is selected or background is clicked.
  };

  element.addEventListener("mousedown", startDrag);
  document.addEventListener("mousemove", drag);
  document.addEventListener("mouseup", endDrag);

  // Remove dblclick listener
  /*
    element.addEventListener('dblclick', (e) => {
        if (viewerState.enableShapeEditing && viewerState.currentDrawTool === 'select') {
            enterShapeEditMode(element);
            e.stopPropagation();
        }
    });
    */

  // Add touch events
  element.addEventListener("touchstart", (e) => {
    const touch = e.touches[0];
    const fakeMouseEvent = new MouseEvent("mousedown", {
      clientX: touch.clientX,
      clientY: touch.clientY,
    });
    startDrag(fakeMouseEvent);
    e.stopPropagation();
  });

  document.addEventListener("touchmove", (e) => {
    if (isDragging) {
      const touch = e.touches[0];
      const fakeMouseEvent = new MouseEvent("mousemove", {
        clientX: touch.clientX,
        clientY: touch.clientY,
      });
      drag(fakeMouseEvent);
      e.preventDefault();
    }
  });

  document.addEventListener("touchend", endDrag);
}

// --- DRAWING TOOL IMPLEMENTATION ---

function setupDrawTool() {
  viewerState.isDrawingMode = true;
  const wrapper = document.getElementById("image-content-wrapper");
  const svg = wrapper?.querySelector("svg");
  if (!svg) return;

  wrapper.style.cursor = "crosshair";
  svg.addEventListener("mousedown", drawMouseDown);

  // Setup tool selection buttons
  document.querySelectorAll(".draw-tool-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      document
        .querySelectorAll(".draw-tool-btn")
        .forEach((b) => b.classList.remove("active"));
      e.currentTarget.classList.add("active");
      viewerState.currentDrawTool = e.currentTarget.id.replace(
        "draw-tool-",
        "",
      );

      // Clear selection when changing tools
      if (viewerState.selectedShape) {
        viewerState.selectedShape.classList.remove("selected");
        viewerState.selectedShape = null;
      }

      if (viewerState.currentDrawTool === "eraser") {
        wrapper.style.cursor =
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='10'/></svg>\") 12 12, crosshair";
      } else if (
        viewerState.currentDrawTool === "select" ||
        viewerState.currentDrawTool === "fill"
      ) {
        wrapper.style.cursor = "default";
      } else {
        wrapper.style.cursor = "crosshair";
      }
    });
  });

  // Setup color/stroke inputs
  const drawEnableFill = document.getElementById("drawEnableFill");
  const drawEnableStroke = document.getElementById("drawEnableStroke");
  const drawUseGradient = document.getElementById("drawUseGradient");
  const drawGradientControls = document.getElementById("drawGradientControls");
  const drawSolidColorControls = document.getElementById(
    "drawSolidColorControls",
  );
  const drawGradientColor1 = document.getElementById("drawGradientColor1");
  const drawGradientColor2 = document.getElementById("drawGradientColor2");
  const drawGradientType = document.getElementById("drawGradientType");
  const drawFillColor = document.getElementById("drawFillColor");
  const drawStrokeColor = document.getElementById("drawStrokeColor");
  const drawStrokeWidth = document.getElementById("drawStrokeWidth");
  const drawStrokeWidthValue = document.getElementById("drawStrokeWidthValue");
  const drawOpacity = document.getElementById("drawOpacity");
  const drawOpacityValue = document.getElementById("drawOpacityValue");

  const updateAndApply = (key, value) => {
    viewerState[key] = value;
    if (viewerState.selectedShape) {
      applyCurrentStylesToShape(viewerState.selectedShape);
    }
  };

  drawEnableFill.onchange = (e) =>
    updateAndApply("drawEnableFill", e.target.checked);
  drawEnableStroke.onchange = (e) =>
    updateAndApply("drawEnableStroke", e.target.checked);

  drawUseGradient.onchange = (e) => {
    drawGradientControls.classList.toggle("hidden", !e.target.checked);
    drawSolidColorControls.classList.toggle("hidden", e.target.checked);
    updateAndApply("drawUseGradient", e.target.checked);
  };
  drawGradientColor1.oninput = (e) =>
    updateAndApply("drawGradientColor1", e.target.value);
  drawGradientColor2.oninput = (e) =>
    updateAndApply("drawGradientColor2", e.target.value);
  drawGradientType.onchange = (e) =>
    updateAndApply("drawGradientType", e.target.value);
  drawFillColor.oninput = (e) =>
    updateAndApply("drawFillColor", e.target.value);
  drawStrokeColor.oninput = (e) =>
    updateAndApply("drawStrokeColor", e.target.value);
  drawStrokeWidth.oninput = (e) => {
    drawStrokeWidthValue.textContent = e.target.value;
    updateAndApply("drawStrokeWidth", e.target.value);
  };
  drawOpacity.oninput = (e) => {
    drawOpacityValue.textContent = e.target.value;
    updateAndApply("drawOpacity", e.target.value);
  };

  // Z-index controls
  const bringForwardBtn = document.getElementById("bringForwardBtn");
  const sendBackwardBtn = document.getElementById("sendBackwardBtn");

  bringForwardBtn.onclick = () => moveShapeZ(1);
  sendBackwardBtn.onclick = () => moveShapeZ(-1);

  // Clear drawings button
  const clearDrawingBtn = document.getElementById("clearDrawingBtn");
  clearDrawingBtn.onclick = () => {
    if (confirm("Are you sure you want to remove all drawings?")) {
      svg.querySelectorAll(".drawn-shape").forEach((shape) => shape.remove());
    }
  };
}

function deactivateDrawTool() {
  // Only deactivate if currently in drawing mode
  if (!viewerState.isDrawingMode) return;

  viewerState.isDrawingMode = false;
  const wrapper = document.getElementById("image-content-wrapper");
  const svg = wrapper?.querySelector("svg");
  if (!svg) return;

  wrapper.style.cursor = viewerState.zoomLevel > 1 ? "grab" : "default";
  svg.removeEventListener("mousedown", drawMouseDown);
  svg.removeEventListener("mousemove", drawMouseMove); // Also remove this to be safe
  document.removeEventListener("mouseup", drawMouseUp);
}

let startPoint = { x: 0, y: 0 };

function drawMouseDown(e) {
  if (e.button !== 0) return;
  const svg = e.currentTarget;

  // If in edit mode, only allow exiting, not selecting other shapes.
  // The exit logic is handled by 'exitShapeEditModeOnClickOutside'.
  if (viewerState.editingShape) {
    return;
  }

  // Deselect previous shape if clicking on SVG background
  if (viewerState.selectedShape && e.target === svg) {
    viewerState.selectedShape.classList.remove("selected");
    viewerState.selectedShape = null;
    exitShapeEditMode();
  }

  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  startPoint = pt.matrixTransform(svg.getScreenCTM().inverse());

  const tool = viewerState.currentDrawTool;

  if (tool === "select") {
    if (e.target.classList.contains("drawn-shape")) {
      // Select the new shape
      if (viewerState.selectedShape) {
        viewerState.selectedShape.classList.remove("selected");
      }
      viewerState.selectedShape = e.target;
      viewerState.selectedShape.classList.add("selected");

      updateDrawUIFromShape(viewerState.selectedShape);
      makeShapeDraggable(e.target);
    } else if (e.target.closest(".drawn-shape")) {
      // Handle clicks on children of a group
      const parentGroup = e.target.closest(".drawn-shape");
      if (viewerState.selectedShape) {
        viewerState.selectedShape.classList.remove("selected");
      }
      viewerState.selectedShape = parentGroup;
      viewerState.selectedShape.classList.add("selected");

      updateDrawUIFromShape(viewerState.selectedShape);
      makeShapeDraggable(parentGroup);
    }
    return;
  }
  if (tool === "fill") {
    if (e.target.classList.contains("drawn-shape")) {
      saveStateToHistory();
      applyCurrentStylesToShape(e.target);
    }
    return;
  }
  if (tool === "eraser") {
    if (
      e.target.classList.contains("drawn-shape") &&
      !e.target.classList.contains("loaded-svg-group")
    ) {
      saveStateToHistory();
      e.target.remove();
    }
    document.addEventListener("mousemove", drawMouseMove);
    document.addEventListener("mouseup", drawMouseUp);
    return;
  }

  const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");

  if (tool === "rect") {
    shape.setAttribute(
      "d",
      `M ${startPoint.x} ${startPoint.y} L ${startPoint.x} ${startPoint.y} L ${startPoint.x} ${startPoint.y} L ${startPoint.x} ${startPoint.y} Z`,
    );
  } else if (
    tool === "circle" ||
    tool === "line" ||
    tool === "triangle" ||
    tool === "star" ||
    tool === "arc"
  ) {
    // Set a minimal path so getAttribute('d') doesn't return null
    shape.setAttribute("d", `M ${startPoint.x} ${startPoint.y}`);
  } else if (tool === "pencil") {
    shape.setAttribute("d", `M ${startPoint.x} ${startPoint.y}`);
  }

  applyCurrentStylesToShape(shape);

  shape.classList.add("drawn-shape");

  svg.appendChild(shape);
  viewerState.drawingShape = shape;

  document.addEventListener("mousemove", drawMouseMove);
  document.addEventListener("mouseup", drawMouseUp);
}

function drawMouseMove(e) {
  if (!viewerState.drawingShape && viewerState.currentDrawTool !== "eraser")
    return;

  const svg = viewerState.drawingShape
    ? viewerState.drawingShape.ownerSVGElement
    : document.querySelector("#image-content-wrapper svg");
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const currentPoint = pt.matrixTransform(svg.getScreenCTM().inverse());
  const tool = viewerState.currentDrawTool;

  if (tool === "eraser") {
    if (
      e.target.classList.contains("drawn-shape") &&
      !e.target.classList.contains("loaded-svg-group") &&
      e.buttons === 1
    ) {
      // Check if mouse is down
      e.target.remove();
    }
    return;
  }

  const shape = viewerState.drawingShape;
  const dx = currentPoint.x - startPoint.x;
  const dy = currentPoint.y - startPoint.y;

  if (tool === "rect") {
    shape.setAttribute(
      "d",
      `M ${startPoint.x} ${startPoint.y} L ${startPoint.x + dx} ${startPoint.y} L ${startPoint.x + dx} ${startPoint.y + dy} L ${startPoint.x} ${startPoint.y + dy} Z`,
    );
  } else if (tool === "line") {
    shape.setAttribute(
      "d",
      `M ${startPoint.x} ${startPoint.y} L ${currentPoint.x} ${currentPoint.y}`,
    );
  } else if (tool === "arc") {
    const radius = Math.sqrt(dx * dx + dy * dy);
    // Using a large-arc-flag of 0 to draw the smaller arc, and sweep-flag 1 for a standard direction.
    shape.setAttribute(
      "d",
      `M ${startPoint.x} ${startPoint.y} A ${radius} ${radius} 0 0 1 ${currentPoint.x} ${currentPoint.y}`,
    );
  } else if (tool === "triangle") {
    const p1 = { x: startPoint.x, y: startPoint.y };
    const p2 = { x: currentPoint.x, y: currentPoint.y };
    const p3 = { x: startPoint.x - dx, y: currentPoint.y };
    shape.setAttribute(
      "d",
      `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y} L ${p3.x} ${p3.y} Z`,
    );
  } else if (tool === "circle") {
    const rx = Math.abs(dx) / 2;
    const ry = Math.abs(dy) / 2;
    const cx = startPoint.x + dx / 2;
    const cy = startPoint.y + dy / 2;
    shape.setAttribute(
      "d",
      `M ${cx - rx}, ${cy} a ${rx},${ry} 0 1,0 ${rx * 2},0 a ${rx},${ry} 0 1,0 -${rx * 2},0`,
    );
  } else if (tool === "star") {
    const radius = Math.sqrt(dx * dx + dy * dy);
    shape.setAttribute(
      "d",
      getStarPath(startPoint.x, startPoint.y, 5, radius, radius / 2),
    );
  } else if (tool === "pencil") {
    const d = shape.getAttribute("d");
    shape.setAttribute("d", d + ` L ${currentPoint.x} ${currentPoint.y}`);
  }
}

function drawMouseUp(e) {
  if (viewerState.drawingShape) {
    // Prevent creating zero-size shapes
    if (viewerState.drawingShape.getTotalLength() < 2) {
      viewerState.drawingShape.remove();
    } else {
      saveStateToHistory();
      makeShapeDraggable(viewerState.drawingShape);
    }
  }
  viewerState.drawingShape = null;
  document.removeEventListener("mousemove", drawMouseMove);
  document.removeEventListener("mouseup", drawMouseUp);
}

function makeShapeDraggable(element) {
  let isDragging = false;
  let offset = { x: 0, y: 0 };
  let hasDragged = false;

  element.addEventListener("mousedown", (e) => {
    if (
      viewerState.currentDrawTool !== "select" ||
      viewerState.activeTool === "text" ||
      viewerState.editingShape
    )
      return;

    const wasSelected = viewerState.selectedShape === element;
    element.dataset.wasSelectedOnClick = wasSelected;

    isDragging = true;
    hasDragged = false; // Reset drag flag

    if (viewerState.selectedShape && viewerState.selectedShape !== element) {
      viewerState.selectedShape.classList.remove("selected");
    }
    viewerState.selectedShape = element;
    viewerState.selectedShape.classList.add("selected");

    updateDrawUIFromShape(element);

    const CTM = element.ownerSVGElement.getScreenCTM();
    const startClickPoint = element.ownerSVGElement.createSVGPoint();
    startClickPoint.x = e.clientX;
    startClickPoint.y = e.clientY;

    const startSvgPoint = startClickPoint.matrixTransform(CTM.inverse());

    const currentTransform = parseTransform(element.getAttribute("transform"));

    /* @tweakable This offset ensures the shape moves correctly relative to the cursor. */
    offset.x = startSvgPoint.x - currentTransform.translateX;
    offset.y = startSvgPoint.y - currentTransform.translateY;

    e.stopPropagation();
  });

  document.addEventListener("mousemove", (e) => {
    if (isDragging) {
      e.preventDefault();
      hasDragged = true;
      const CTM = element.ownerSVGElement.getScreenCTM();
      const p = element.ownerSVGElement.createSVGPoint();
      p.x = e.clientX;
      p.y = e.clientY;
      const pT = p.matrixTransform(CTM.inverse());

      const newTx = pT.x - offset.x;
      const newTy = pT.y - offset.y;

      const currentTransform = parseTransform(
        element.getAttribute("transform"),
      );

      // Reconstruct the transform string, preserving scale
      let newTransform = `translate(${newTx}, ${newTy})`;
      if (currentTransform.scaleX !== 1 || currentTransform.scaleY !== 1) {
        newTransform += ` scale(${currentTransform.scaleX}, ${currentTransform.scaleY})`;
      }

      element.setAttribute("transform", newTransform);
    }
  });

  document.addEventListener("mouseup", () => {
    if (isDragging && hasDragged) {
      saveStateToHistory();
    } else if (
      isDragging &&
      !hasDragged &&
      element.dataset.wasSelectedOnClick === "true"
    ) {
      // This was a click on an already selected item, enter edit mode
      if (viewerState.enableShapeEditing) {
        enterShapeEditMode(element);
      }
    }
    isDragging = false;
    hasDragged = false;
    delete element.dataset.wasSelectedOnClick;
  });

  // Remove dblclick in favor of single click on selected
  /*
    element.addEventListener('dblclick', (e) => {
        if (viewerState.enableShapeEditing && viewerState.currentDrawTool === 'select') {
            enterShapeEditMode(element);
            e.stopPropagation();
        }
    });
    */
}

function applyCurrentStylesToShape(shape) {
  const svg = document.querySelector("#image-content-wrapper svg");
  if (!svg) return;

  // Apply Fill
  if (viewerState.drawEnableFill) {
    if (viewerState.drawUseGradient) {
      const color1 = viewerState.drawGradientColor1;
      const color2 = viewerState.drawGradientColor2;
      const gradientType = viewerState.drawGradientType;
      const gradientId = `shape-gradient-${Date.now()}`;

      const defs =
        svg.querySelector("defs") ||
        document.createElementNS("http://www.w3.org/2000/svg", "defs");
      if (!svg.querySelector("defs")) {
        svg.insertBefore(defs, svg.firstChild);
      }

      let gradient;
      if (gradientType === "radial") {
        gradient = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "radialGradient",
        );
      } else {
        gradient = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "linearGradient",
        );
        gradient.setAttribute("x1", "0%");
        gradient.setAttribute("y1", "0%");
        gradient.setAttribute("x2", "100%");
        gradient.setAttribute("y2", "0%");
      }
      gradient.id = gradientId;

      const stop1 = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "stop",
      );
      stop1.setAttribute("offset", "0%");
      stop1.setAttribute("stop-color", color1);
      const stop2 = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "stop",
      );
      stop2.setAttribute("offset", "100%");
      stop2.setAttribute("stop-color", color2);

      gradient.appendChild(stop1);
      gradient.appendChild(stop2);
      defs.appendChild(gradient);

      shape.setAttribute("fill", `url(#${gradientId})`);
    } else {
      shape.setAttribute("fill", viewerState.drawFillColor);
    }
  } else {
    shape.setAttribute("fill", "none");
  }

  // Apply Stroke
  if (viewerState.drawEnableStroke) {
    shape.setAttribute("stroke", viewerState.drawStrokeColor);
    shape.setAttribute("stroke-width", viewerState.drawStrokeWidth);
  } else {
    shape.setAttribute("stroke", "none");
    shape.setAttribute("stroke-width", "0");
  }

  // Apply Opacity
  shape.setAttribute("opacity", viewerState.drawOpacity / 100);

  // Exception for tools that should never have a fill.
  const openPathTools = ["pencil", "line", "arc"];
  if (openPathTools.includes(viewerState.currentDrawTool)) {
    shape.setAttribute("fill", "none");
  }
}

function updateDrawUIFromShape(shape) {
  // Update fill
  const fill = shape.getAttribute("fill") || "none";
  const enableFillCheckbox = document.getElementById("drawEnableFill");
  const useGradientCheckbox = document.getElementById("drawUseGradient");

  if (fill === "none") {
    enableFillCheckbox.checked = false;
    viewerState.drawEnableFill = false;
  } else {
    enableFillCheckbox.checked = true;
    viewerState.drawEnableFill = true;
    if (fill.startsWith("url(#")) {
      useGradientCheckbox.checked = true;
      viewerState.drawUseGradient = true;
      // More complex: parse gradient and update colors
    } else {
      useGradientCheckbox.checked = false;
      viewerState.drawUseGradient = false;
      const fillColorInput = document.getElementById("drawFillColor");
      fillColorInput.value = fill;
      viewerState.drawFillColor = fill;
    }
  }
  useGradientCheckbox.dispatchEvent(new Event("change"));

  // Update stroke
  const stroke = shape.getAttribute("stroke") || "none";
  const strokeWidth = shape.getAttribute("stroke-width") || "0";
  const enableStrokeCheckbox = document.getElementById("drawEnableStroke");

  if (stroke === "none" || strokeWidth === "0") {
    enableStrokeCheckbox.checked = false;
    viewerState.drawEnableStroke = false;
  } else {
    enableStrokeCheckbox.checked = true;
    viewerState.drawEnableStroke = true;
    const strokeColorInput = document.getElementById("drawStrokeColor");
    strokeColorInput.value = stroke;
    viewerState.drawStrokeColor = stroke;
    const strokeWidthInput = document.getElementById("drawStrokeWidth");
    strokeWidthInput.value = strokeWidth;
    viewerState.drawStrokeWidth = strokeWidth;
    document.getElementById("drawStrokeWidthValue").textContent = strokeWidth;
  }

  // Update opacity
  const opacity = shape.getAttribute("opacity") || "1";
  const opacityInput = document.getElementById("drawOpacity");
  const opacityValue = parseFloat(opacity) * 100;
  opacityInput.value = opacityValue;
  viewerState.drawOpacity = opacityValue;
  document.getElementById("drawOpacityValue").textContent = opacityValue;
}

function getStarPath(centerX, centerY, points, outerRadius, innerRadius) {
  let path = "";
  let angle = Math.PI / points;

  for (let i = 0; i < 2 * points; i++) {
    let radius = i % 2 === 0 ? outerRadius : innerRadius;
    let x = centerX + Math.cos(i * angle) * radius;
    let y = centerY + Math.sin(i * angle) * radius;
    if (i === 0) {
      path += `M ${x} ${y}`;
    } else {
      path += ` L ${x} ${y}`;
    }
  }
  path += " Z";
  return path;
}

function moveShapeZ(direction) {
  /* @tweakable The element selected for z-index change, prioritizing drawn shapes over text. */
  const shape = viewerState.selectedShape || viewerState.selectedTextElement;
  if (!shape) {
    window.showFeedback &&
      window.showFeedback("Select a shape or text to move.", "warning");
    return;
  }

  saveStateToHistory();

  const parent = shape.parentElement;
  if (direction > 0) {
    // Move forward
    const nextSibling = shape.nextElementSibling;
    if (nextSibling) {
      parent.insertBefore(shape, nextSibling.nextSibling);
    } else {
      // It's already the last shape, so append it to move it to the very top
      parent.appendChild(shape);
    }
  } else {
    // Move backward
    const prevSibling = shape.previousElementSibling;
    // Don't move before <defs> or other non-shape elements at the start
    if (prevSibling && prevSibling.tagName.toLowerCase() !== "defs") {
      parent.insertBefore(shape, prevSibling);
    }
  }
}

// --- VECTORIZE TOOL IMPLEMENTATION ---

function setupVectorizeTool() {
  const presetSelect = document.getElementById("vectorizePreset");
  const detailSlider = document.getElementById("vectorizeDetail");
  const detailValue = document.getElementById("vectorizeDetailValue");
  const colorsSlider = document.getElementById("vectorizeColors");
  const colorsValue = document.getElementById("vectorizeColorsValue");

  // Background removal controls
  const bgCheckbox = document.getElementById("aiRemoveBackground");
  const bgToleranceContainer = document.getElementById("bgRemovalTolerance");
  const bgToleranceSlider = document.getElementById("bgTolerance");
  const bgToleranceValue = document.getElementById("bgToleranceValue");

  // Show/hide tolerance slider and options when checkbox is toggled
  const bgRemovalOptions = document.getElementById("bgRemovalOptions");
  if (bgCheckbox) {
    bgCheckbox.addEventListener("change", (e) => {
      if (bgRemovalOptions) {
        bgRemovalOptions.style.display = e.target.checked ? "block" : "none";
      }
      if (bgToleranceContainer) {
        bgToleranceContainer.style.display = e.target.checked
          ? "block"
          : "none";
      }
    });
  }

  // Update tolerance value display
  if (bgToleranceSlider && bgToleranceValue) {
    bgToleranceSlider.oninput = () => {
      bgToleranceValue.textContent = bgToleranceSlider.value;
    };
  }

  const updateSlidersFromPreset = (presetName) => {
    let settings;
    switch (presetName) {
      case "simple":
        settings = viewerState.imageTracerSimple;
        break;
      case "detailed":
        settings = viewerState.imageTracerDetailed;
        break;
      case "realistic":
        settings = viewerState.imageTracerRealistic;
        break;
      case "moderate":
      default:
        settings = viewerState.imageTracerModerate;
    }

    if (colorsSlider) {
      colorsSlider.value = settings.numberofcolors;
      if (colorsValue) colorsValue.textContent = settings.numberofcolors;
    }
    if (detailSlider) {
      detailSlider.value = settings.pathomit;
      if (detailValue) detailValue.textContent = settings.pathomit;
    }
  };

  if (presetSelect) {
    presetSelect.addEventListener("change", (e) =>
      updateSlidersFromPreset(e.target.value),
    );
    // Set initial slider values from default preset
    updateSlidersFromPreset(presetSelect.value);
  }

  if (detailSlider && detailValue) {
    detailSlider.oninput = () => {
      detailValue.textContent = detailSlider.value;
      if (presetSelect) presetSelect.value = ""; // Indicate custom settings
    };
  }

  if (colorsSlider && colorsValue) {
    colorsSlider.oninput = () => {
      colorsValue.textContent = colorsSlider.value;
      if (presetSelect) presetSelect.value = ""; // Indicate custom settings
    };
  }

  const applyBtn = document.getElementById("applyVectorizeBtn");
  if (applyBtn) {
    applyBtn.onclick = performVectorizationFromViewer;
  }

  // Initialize background removal tools (color picker + draw-to-erase)
  import("./bgRemovalTools.js")
    .then((module) => {
      window.bgRemovalToolsAPI = module.initBackgroundRemovalTools(viewerState);
    })
    .catch((err) => {
      console.error("Failed to load background removal tools:", err);
    });
}

async function performVectorizationFromViewer() {
  const applyBtn = document.getElementById("applyVectorizeBtn");
  if (applyBtn) {
    applyBtn.disabled = true;
    applyBtn.textContent = "Vectorizing...";
  }

  try {
    // Check if image data is available
    if (!viewerState.currentImage) {
      throw new Error("No image data available for vectorization");
    }

    // Check if it's already an SVG
    if (viewerState.isSvg) {
      throw new Error("Image is already vectorized (SVG format)");
    }

    saveStateToHistory();
    await vectorizeImage(viewerState.currentImage);
  } catch (error) {
    console.error("Vectorization from viewer failed:", error);
    if (window.showFeedback) {
      window.showFeedback(`Vectorization failed: ${error.message}`, "error");
    }
  } finally {
    if (applyBtn) {
      applyBtn.disabled = false;
      applyBtn.textContent = "Apply Vectorization";
    }
  }
}

async function vectorizeImage(imageUrl) {
  // Validate image URL
  if (!imageUrl || imageUrl === "null" || imageUrl === null) {
    throw new Error("Invalid or missing image data");
  }

  if (window.showFeedback) {
    window.showFeedback(
      "Starting vectorization... This may take a moment.",
      "info",
    );
  }

  /* @tweakable The base resolution for the canvas used during vectorization. Higher values capture more detail but are slower. */
  const vectorizationResolution = 512;
  const colorCount = document.getElementById("vectorizeColors")?.value;
  const pathOmit = document.getElementById("vectorizeDetail")?.value;
  const preset = document.getElementById("vectorizePreset")?.value;

  let options = {};
  if (preset && preset !== "") {
    switch (preset) {
      case "simple":
        options = { ...viewerState.imageTracerSimple };
        break;
      case "detailed":
        options = { ...viewerState.imageTracerDetailed };
        break;
      case "realistic":
        options = { ...viewerState.imageTracerRealistic };
        break;
      case "moderate":
      default:
        options = { ...viewerState.imageTracerModerate };
    }
  } else {
    options = { ...viewerState.imageTracerModerate };
  }

  if (colorCount) options.numberofcolors = parseInt(colorCount);
  if (pathOmit) options.pathomit = parseInt(pathOmit);

  const vectorizedSvgDataUrl = await performImageTracerVectorization(
    imageUrl,
    "custom",
    options,
    vectorizationResolution,
  );

  viewerState.originalRasterImage = imageUrl;
  viewerState.currentImage = vectorizedSvgDataUrl;
  openImageModal(vectorizedSvgDataUrl);

  // Update header to show SVG format
  const filename = viewerState.originalFilename || "vectorized";
  updateViewerHeader(filename, "svg");

  if (window.showFeedback) {
    window.showFeedback("Image vectorized successfully!", "success");
  }

  return vectorizedSvgDataUrl;
}
// Export vectorizeImage globally for use in AI BG Generator
window.vectorizeImage = vectorizeImage;

function enterShapeEditMode(shape) {
  if (viewerState.editingShape === shape) return; // Already editing this shape
  exitShapeEditMode(); // Exit any previous edit mode

  viewerState.editingShape = shape;
  const svg = shape.ownerSVGElement;

  // Create a group for control points
  const controlBox = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "g",
  );
  controlBox.id = "edit-control-box";
  svg.appendChild(controlBox);
  viewerState.editControlBox = controlBox;

  const tagName = shape.tagName.toLowerCase();
  // Apply resize/rotate handles to drawn shapes, groups, and text elements.
  if (
    shape.classList.contains("drawn-shape") ||
    tagName === "g" ||
    tagName === "text"
  ) {
    drawResizeHandles(shape);
    document.addEventListener("mousemove", dragResizeHandle);
    document.addEventListener("mouseup", endDragResizeHandle);
  } else {
    // Fallback to vertex editing for paths that are not standard drawn shapes.
    drawControlPoints(shape);
    document.addEventListener("mousemove", dragControlPoint);
    document.addEventListener("mouseup", endDragControlPoint);
  }

  svg.addEventListener("mousedown", exitShapeEditModeOnClickOutside);
}

function exitShapeEditMode() {
  if (viewerState.editControlBox) {
    viewerState.editControlBox.remove();
    viewerState.editControlBox = null;
  }
  if (viewerState.editingShape) {
    const svg = viewerState.editingShape.ownerSVGElement;
    if (svg) {
      // Add null check to prevent error if element is detached
      svg.removeEventListener("mousedown", exitShapeEditModeOnClickOutside);
    }
  }
  viewerState.editingShape = null;
  viewerState.activeControlPoint = null;
  viewerState.activeResizeHandle = null;
  viewerState.isResizing = false;
  document.removeEventListener("mousemove", dragControlPoint);
  document.removeEventListener("mouseup", endDragControlPoint);
  document.removeEventListener("mousemove", dragResizeHandle);
  document.removeEventListener("mouseup", endDragResizeHandle);
}

function exitShapeEditModeOnClickOutside(e) {
  // Exit if the click is not on one of the control handles.
  // This ensures that any click outside the active editing controls deselects the shape.
  if (!e.target.closest("#edit-control-box")) {
    exitShapeEditMode();
  }
}

function drawControlPoints(shape) {
  const controlBox = viewerState.editControlBox;
  if (!controlBox) return;
  controlBox.innerHTML = ""; // Clear existing points

  const d = shape.getAttribute("d");
  // Basic parser for M, L, Z commands. More complex paths (C, Q, A) won't be fully editable.
  const commands = d.match(/[MLZ][^MLZ]*/gi);
  if (!commands) return;

  let pointIndex = 0;
  commands.forEach((cmd) => {
    const type = cmd[0];
    const points = cmd.slice(1).trim().split(/[ ,]+/).map(parseFloat);

    if ((type === "M" || type === "L") && points.length >= 2) {
      const x = points[0];
      const y = points[1];
      createControlPoint(x, y, pointIndex++);
    }
  });
}

function createControlPoint(x, y, index) {
  const controlBox = viewerState.editControlBox;
  const shape = viewerState.editingShape;
  /* @tweakable The size of the control point handles for shape editing. */
  const size = viewerState.controlPointSize;

  // Apply shape's transform to the control point position
  const transformedPoint = applyTransformToPoint({ x, y }, shape);

  const handle = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  handle.setAttribute("x", transformedPoint.x - size / 2);
  handle.setAttribute("y", transformedPoint.y - size / 2);
  handle.setAttribute("width", size);
  handle.setAttribute("height", size);
  /* @tweakable The fill color of the control point handles. */
  handle.setAttribute("fill", viewerState.controlPointFill);
  /* @tweakable The stroke color of the control point handles. */
  handle.setAttribute("stroke", viewerState.controlPointStroke);
  /* @tweakable The stroke width of the control point handles. */
  handle.setAttribute("stroke-width", viewerState.controlPointStrokeWidth);
  handle.classList.add("control-handle");
  handle.dataset.pointIndex = index;

  handle.addEventListener("mousedown", (e) => {
    viewerState.activeControlPoint = handle;
    // This was causing a ReferenceError. Let's fix this logic.
    // We will use a flag in viewerState to track if a drag has started
    // to decide whether to save history on mouseup.
    viewerState.controlPointDragStarted = true;
    document.body.style.cursor = viewerState.controlPointDragCursor;
    e.stopPropagation();
  });

  controlBox.appendChild(handle);
}

function dragControlPoint(e) {
  if (!viewerState.activeControlPoint || !viewerState.editingShape) return;
  e.preventDefault();

  const shape = viewerState.editingShape;
  const svg = shape.ownerSVGElement;
  const handle = viewerState.activeControlPoint;
  const index = parseInt(handle.dataset.pointIndex);

  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const svgP = pt.matrixTransform(svg.getScreenCTM().inverse());

  // Inverse transform the point to get coordinates relative to the shape's original path data
  const newPoint = applyInverseTransformToPoint(svgP, shape);

  // Update path data
  updatePathDataPoint(shape, index, newPoint.x, newPoint.y);

  // Redraw control points
  drawControlPoints(shape);
}

function endDragControlPoint() {
  if (viewerState.activeControlPoint && viewerState.controlPointDragStarted) {
    saveStateToHistory();
  }
  viewerState.activeControlPoint = null;
  viewerState.controlPointDragStarted = false;
  document.body.style.cursor = "";
}

function updatePathDataPoint(shape, index, newX, newY) {
  const d = shape.getAttribute("d");
  const commands = d.match(/[MLZ][^MLZ]*/gi);
  let pointIndex = 0;

  const newCommands = commands.map((cmd) => {
    const type = cmd[0];
    let points = cmd
      .slice(1)
      .trim()
      .split(/[ ,]+/)
      .map((p) => p.trim());

    if ((type === "M" || type === "L") && points.length >= 2) {
      if (pointIndex === index) {
        points[0] = newX.toFixed(2);
        points[1] = newY.toFixed(2);
      }
      pointIndex++;
      return `${type} ${points.join(" ")}`;
    }
    return cmd;
  });

  shape.setAttribute("d", newCommands.join(" "));
}

// Helper functions for transforms
function getTransformMatrix(shape) {
  return (
    shape.transform.baseVal.consolidate()?.matrix ||
    shape.ownerSVGElement.createSVGMatrix()
  );
}

function applyTransformToPoint(point, shape) {
  const matrix = getTransformMatrix(shape);
  const svgPoint = shape.ownerSVGElement.createSVGPoint();
  svgPoint.x = point.x;
  svgPoint.y = point.y;
  return svgPoint.matrixTransform(matrix);
}

function applyInverseTransformToPoint(point, shape) {
  const matrix = getTransformMatrix(shape).inverse();
  const svgPoint = shape.ownerSVGElement.createSVGPoint();
  svgPoint.x = point.x;
  svgPoint.y = point.y;
  return svgPoint.matrixTransform(matrix);
}

// --- ARTBOARD TOOL IMPLEMENTATION ---
function setupArtboardTool() {
  const svg = document.querySelector("#image-content-wrapper svg");
  if (!svg) return;

  const widthInput = document.getElementById("svgWidth");
  const heightInput = document.getElementById("svgHeight");
  const viewBoxInput = document.getElementById("svgViewBox");
  const applyBtn = document.getElementById("applyArtboardSizeBtn");

  const width = svg.getAttribute("width") || "";
  const height = svg.getAttribute("height") || "";
  const viewBox = svg.getAttribute("viewBox") || "";

  widthInput.value = width.replace("px", "");
  heightInput.value = height.replace("px", "");
  viewBoxInput.value = viewBox;

  applyBtn.onclick = () => {
    saveStateToHistory();
    const newWidth = widthInput.value;
    const newHeight = heightInput.value;
    const newViewBox = viewBoxInput.value;

    if (newWidth) svg.setAttribute("width", newWidth);
    else svg.removeAttribute("width");

    if (newHeight) svg.setAttribute("height", newHeight);
    else svg.removeAttribute("height");

    if (newViewBox) svg.setAttribute("viewBox", newViewBox);
    else svg.removeAttribute("viewBox");

    if (window.showFeedback) {
      window.showFeedback("Artboard size updated.", "success");
    }
  };
}

// --- IMPORT SVG FROM GALLERY IMPLEMENTATION ---
function setupImportSvgTool() {
  const svgGalleryImportList = document.getElementById("svgGalleryImportList");
  const svgImportMessage = document.getElementById("svgImportMessage");

  if (!svgGalleryImportList || !svgImportMessage) return;

  // Clear the list
  svgGalleryImportList.innerHTML = "";

  // Get all images from gallery
  const galleryImages = window.imageGallery
    ? window.imageGallery.getAllImages()
    : [];

  // Filter SVG images (excluding the currently open one if possible)
  const svgImages = galleryImages.filter((img) => {
    const isSvg = img.dataUrl.startsWith("data:image/svg+xml");
    const isNotCurrent = img.dataUrl !== viewerState.currentImage;
    return isSvg && isNotCurrent;
  });

  if (svgImages.length === 0) {
    svgImportMessage.textContent = "No other SVG images available in gallery";
    svgImportMessage.style.display = "block";
    return;
  }

  svgImportMessage.style.display = "none";

  // Create import items for each SVG
  svgImages.forEach((img) => {
    const item = document.createElement("div");
    item.className = "svg-import-item";

    const preview = document.createElement("img");
    preview.src = img.dataUrl;
    preview.alt = img.name;

    const info = document.createElement("div");
    info.className = "svg-import-item-info";

    const name = document.createElement("div");
    name.className = "svg-import-item-name";
    name.textContent = img.name;

    const type = document.createElement("div");
    type.className = "svg-import-item-type";
    type.textContent = "SVG - Click to import";

    info.appendChild(name);
    info.appendChild(type);

    item.appendChild(preview);
    item.appendChild(info);

    // Handle click to import
    item.addEventListener("click", () => {
      importSvgIntoCurrentSvg(img.dataUrl, img.name);
    });

    svgGalleryImportList.appendChild(item);
  });
}

async function importSvgIntoCurrentSvg(svgDataUrl, svgName) {
  try {
    const currentSvg = document.querySelector("#image-content-wrapper svg");
    if (!currentSvg) {
      throw new Error("No SVG currently loaded in viewer");
    }

    saveStateToHistory();

    // Decode the SVG data URL
    const svgContent = svgDataUrl.startsWith("data:image/svg+xml;base64,")
      ? atob(svgDataUrl.split(",")[1])
      : decodeURIComponent(svgDataUrl.split(",")[1]);

    // Parse the SVG content
    const parser = new DOMParser();
    const svgDoc = parser.parseFromString(svgContent, "image/svg+xml");
    const importedSvg = svgDoc.documentElement;

    // Create a group to contain the imported SVG elements
    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.setAttribute("class", "imported-svg-group");
    group.setAttribute("data-source", svgName);

    // Copy all child elements from imported SVG (excluding defs)
    Array.from(importedSvg.children).forEach((child) => {
      if (child.tagName.toLowerCase() !== "defs") {
        const clonedChild = child.cloneNode(true);
        group.appendChild(clonedChild);
      }
    });

    // Add the group to the current SVG
    currentSvg.appendChild(group);

    // Make the group draggable and selectable
    makeShapeDraggable(group);

    if (window.showFeedback) {
      window.showFeedback(`Imported "${svgName}" into current SVG`, "success");
    }
  } catch (error) {
    console.error("Failed to import SVG:", error);
    if (window.showFeedback) {
      window.showFeedback(`Failed to import SVG: ${error.message}`, "error");
    }
  }
}

// --- PATH DELETE TOOL ---
function setupPathDeleteTool() {
  const svg = document.querySelector("#image-content-wrapper svg");
  if (!svg) {
    console.warn("⚠️ Path Delete: No SVG found in viewer");
    return;
  }

  const selectedPathInfo = document.getElementById("selectedPathInfo");
  const selectedPathType = document.getElementById("selectedPathType");
  const selectedPathCount = document.getElementById("selectedPathCount");
  const deleteBtn = document.getElementById("deleteSelectedPathBtn");
  const colorPicker = document.getElementById("pathColorPicker");
  const selectByColorBtn = document.getElementById("selectByColorBtn");

  let selectedPaths = new Set(); // Multi-selection support

  console.log("🗑️ Path Delete Tool activated");

  // Function to update the selection info display
  function updateSelectionInfo() {
    if (selectedPaths.size === 0) {
      if (selectedPathInfo) {
        selectedPathInfo.style.display = "none";
      }
      return;
    }

    if (selectedPathInfo && selectedPathType && selectedPathCount) {
      selectedPathCount.textContent = selectedPaths.size;

      if (selectedPaths.size === 1) {
        const element = Array.from(selectedPaths)[0];
        const tagName = element.tagName.toLowerCase();
        const pathId = element.id || "(no id)";
        const pathClasses = element.className.baseVal || "(no classes)";
        selectedPathType.textContent = `${tagName} - id: ${pathId} - classes: ${pathClasses}`;
      } else {
        const tags = Array.from(selectedPaths).map((p) =>
          p.tagName.toLowerCase(),
        );
        const uniqueTags = [...new Set(tags)].join(", ");
        selectedPathType.textContent = `Multiple paths selected: ${uniqueTags}`;
      }

      selectedPathInfo.style.display = "block";
    }

    // Only log occasionally to avoid console spam
    if (selectedPaths.size % 10 === 0 || selectedPaths.size < 10) {
      console.log(`🗑️ Paths selected: ${selectedPaths.size}`);
    }
  }

  // Function to clear all selections
  function clearSelection() {
    selectedPaths.forEach((element) => {
      element.classList.remove("path-selected-for-deletion");
    });
    selectedPaths.clear();
    updateSelectionInfo();
  }

  // Function to add a path to selection
  function addToSelection(element) {
    element.classList.add("path-selected-for-deletion");
    selectedPaths.add(element);
    updateSelectionInfo();
  }

  // Function to remove a path from selection
  function removeFromSelection(element) {
    element.classList.remove("path-selected-for-deletion");
    selectedPaths.delete(element);
    updateSelectionInfo();
  }

  // Function to toggle path selection
  function togglePathSelection(element) {
    if (selectedPaths.has(element)) {
      removeFromSelection(element);
    } else {
      addToSelection(element);
    }
  }

  // Function to select a single path (clear others)
  function selectPath(element) {
    clearSelection();
    addToSelection(element);
  }

  // Function to get color from element (fill or stroke)
  function getPathColor(element) {
    const fill =
      element.getAttribute("fill") || window.getComputedStyle(element).fill;
    const stroke =
      element.getAttribute("stroke") || window.getComputedStyle(element).stroke;

    // Prioritize fill, fall back to stroke
    let color = fill && fill !== "none" ? fill : stroke;

    // Convert RGB to hex if needed
    if (color && color.startsWith("rgb")) {
      const rgb = color.match(/\d+/g);
      if (rgb && rgb.length >= 3) {
        color =
          "#" +
          rgb
            .slice(0, 3)
            .map((x) => parseInt(x).toString(16).padStart(2, "0"))
            .join("");
      }
    }

    return color;
  }

  // Function to normalize color for comparison (convert to lowercase hex)
  function normalizeColor(color) {
    if (!color || color === "none") return null;

    // Convert RGB to hex
    if (color.startsWith("rgb")) {
      const rgb = color.match(/\d+/g);
      if (rgb && rgb.length >= 3) {
        color =
          "#" +
          rgb
            .slice(0, 3)
            .map((x) => parseInt(x).toString(16).padStart(2, "0"))
            .join("");
      }
    }

    return color.toLowerCase();
  }

  // Function to select all paths with matching color
  function selectByColor() {
    if (!colorPicker) return;

    const targetColor = normalizeColor(colorPicker.value);
    if (!targetColor) {
      if (window.showFeedback) {
        window.showFeedback("Invalid color selected", "warning");
      }
      return;
    }

    const validTags = [
      "path",
      "rect",
      "circle",
      "ellipse",
      "line",
      "polyline",
      "polygon",
    ];
    const allShapes = svg.querySelectorAll(validTags.join(","));

    let matchCount = 0;
    allShapes.forEach((element) => {
      const fill = normalizeColor(
        element.getAttribute("fill") || window.getComputedStyle(element).fill,
      );
      const stroke = normalizeColor(
        element.getAttribute("stroke") ||
          window.getComputedStyle(element).stroke,
      );

      if (fill === targetColor || stroke === targetColor) {
        if (!selectedPaths.has(element)) {
          addToSelection(element);
          matchCount++;
        }
      }
    });

    if (matchCount > 0) {
      if (window.showFeedback) {
        window.showFeedback(
          `Selected ${matchCount} path(s) with matching color`,
          "success",
        );
      }
    } else {
      if (window.showFeedback) {
        window.showFeedback("No paths found with that color", "warning");
      }
    }
  }

  // Function to delete all selected paths
  function deleteSelectedPaths() {
    if (selectedPaths.size === 0) {
      if (window.showFeedback) {
        window.showFeedback(
          "No paths selected. Click a path first or use color picker.",
          "warning",
        );
      }
      return;
    }

    // Save to history before deleting (UNDO SUPPORT)
    saveStateToHistory();

    const count = selectedPaths.size;

    // Remove all selected paths from DOM
    selectedPaths.forEach((element) => {
      element.remove();
    });

    console.log(`🗑️ Deleted ${count} path(s)`);

    if (window.showFeedback) {
      window.showFeedback(`Deleted ${count} path(s)`, "success");
    }

    // Clear selection
    clearSelection();
  }

  // Handle Delete key press
  function handleDeleteKey(e) {
    if (e.key === "Delete" && selectedPaths.size > 0) {
      e.preventDefault();
      deleteSelectedPaths();
    }
  }

  // Add click handler to SVG (event delegation with SHIFT support)
  function handleSvgClick(e) {
    // Skip if drag select mode is active
    const dragSelectCheckbox = document.getElementById("pathDragSelectMode");
    if (dragSelectCheckbox && dragSelectCheckbox.checked) {
      return;
    }

    const clickedElement = e.target;

    // Check if clicked element is a path or shape element
    const validTags = [
      "path",
      "rect",
      "circle",
      "ellipse",
      "line",
      "polyline",
      "polygon",
    ];
    if (validTags.includes(clickedElement.tagName.toLowerCase())) {
      e.stopPropagation();

      if (e.shiftKey) {
        // SHIFT+Click: Add/remove from selection
        togglePathSelection(clickedElement);
      } else {
        // Regular click: Select only this path
        selectPath(clickedElement);
      }
    }
  }

  // --- DRAG SELECTION FUNCTIONALITY ---
  const dragSelectCheckbox = document.getElementById("pathDragSelectMode");
  let isDragging = false;
  let dragStartX = 0; // Screen coordinates for visual rectangle
  let dragStartY = 0;
  let dragStartScreenX = 0; // Absolute screen coordinates for SVG conversion
  let dragStartScreenY = 0;
  let selectionRect = null;
  let dragDirection = null; // 'left-to-right' or 'right-to-left'

  // Toggle cursor when drag select mode changes
  const wrapper = document.getElementById("image-content-wrapper");
  if (dragSelectCheckbox) {
    dragSelectCheckbox.addEventListener("change", (e) => {
      if (e.target.checked) {
        wrapper.classList.add("drag-select-mode");
        console.log("📦 Drag selection mode enabled");
      } else {
        wrapper.classList.remove("drag-select-mode");
        console.log("📦 Drag selection mode disabled");
      }
    });

    // Set initial state
    if (dragSelectCheckbox.checked) {
      wrapper.classList.add("drag-select-mode");
    }
  }

  // Helper function to convert screen coordinates to SVG coordinates
  function screenToSVGCoords(screenX, screenY) {
    const pt = svg.createSVGPoint();

    // Set point in screen coordinates
    pt.x = screenX;
    pt.y = screenY;

    // Get the screen CTM (Current Transformation Matrix)
    // This includes all transforms: browser zoom, viewer zoom, pan, etc.
    const ctm = svg.getScreenCTM();
    if (ctm) {
      // Apply inverse transform to convert screen coords to SVG coords
      const inverseCTM = ctm.inverse();
      const transformedPt = pt.matrixTransform(inverseCTM);
      return transformedPt;
    }

    // Fallback if CTM not available
    const rect = svg.getBoundingClientRect();
    pt.x = screenX - rect.left;
    pt.y = screenY - rect.top;
    return pt;
  }

  function handleDragStart(e) {
    if (!dragSelectCheckbox || !dragSelectCheckbox.checked) return;
    if (e.button !== 0) return; // Only left mouse button

    // Prevent pan mode from starting
    e.stopPropagation();
    e.preventDefault();

    isDragging = true;

    // Store screen coordinates for SVG conversion
    dragStartScreenX = e.clientX;
    dragStartScreenY = e.clientY;

    // Store relative coordinates for visual rectangle
    const rect = svg.getBoundingClientRect();
    dragStartX = e.clientX - rect.left;
    dragStartY = e.clientY - rect.top;

    // Create selection rectangle positioned relative to SVG
    selectionRect = document.createElement("div");
    selectionRect.className = "path-drag-selection-rect";
    selectionRect.style.position = "absolute";
    selectionRect.style.left = rect.left + "px";
    selectionRect.style.top = rect.top + "px";
    selectionRect.style.width = "0px";
    selectionRect.style.height = "0px";
    selectionRect.style.pointerEvents = "none";

    // Append to body to avoid coordinate issues with wrapper
    document.body.appendChild(selectionRect);
  }

  function handleDragMove(e) {
    if (!isDragging || !selectionRect) return;

    e.stopPropagation();
    e.preventDefault();

    const rect = svg.getBoundingClientRect();
    const currentX = e.clientX - rect.left;
    const currentY = e.clientY - rect.top;

    const width = Math.abs(currentX - dragStartX);
    const height = Math.abs(currentY - dragStartY);

    // Position relative to page (rect.left/top already included)
    const left = Math.min(currentX, dragStartX);
    const top = Math.min(currentY, dragStartY);

    // Determine drag direction
    if (currentX > dragStartX) {
      dragDirection = "left-to-right";
      selectionRect.className = "path-drag-selection-rect left-to-right";
    } else {
      dragDirection = "right-to-left";
      selectionRect.className = "path-drag-selection-rect right-to-left";
    }

    // Position in page coordinates
    selectionRect.style.left = rect.left + left + "px";
    selectionRect.style.top = rect.top + top + "px";
    selectionRect.style.width = width + "px";
    selectionRect.style.height = height + "px";
  }

  function handleDragEnd(e) {
    if (!isDragging || !selectionRect) return;

    e.stopPropagation();
    e.preventDefault();

    // Convert screen coordinates to SVG coordinates using absolute screen positions
    const startSVG = screenToSVGCoords(dragStartScreenX, dragStartScreenY);
    const endSVG = screenToSVGCoords(e.clientX, e.clientY);

    const selectionLeft = Math.min(startSVG.x, endSVG.x);
    const selectionTop = Math.min(startSVG.y, endSVG.y);
    const selectionRight = Math.max(startSVG.x, endSVG.x);
    const selectionBottom = Math.max(startSVG.y, endSVG.y);

    console.log("🔍 Drag selection bounds (SVG coords):", {
      left: selectionLeft,
      top: selectionTop,
      right: selectionRight,
      bottom: selectionBottom,
      direction: dragDirection,
    });

    // Get all valid path elements
    const validTags = [
      "path",
      "rect",
      "circle",
      "ellipse",
      "line",
      "polyline",
      "polygon",
    ];
    const allPaths = svg.querySelectorAll(validTags.join(","));

    // Clear previous selection if not holding SHIFT
    if (!e.shiftKey) {
      clearSelection();
    }

    let selectedCount = 0;

    // Select paths based on intersection with selection rectangle
    allPaths.forEach((path) => {
      try {
        const bbox = path.getBBox();
        const pathLeft = bbox.x;
        const pathTop = bbox.y;
        const pathRight = bbox.x + bbox.width;
        const pathBottom = bbox.y + bbox.height;

        let shouldSelect = false;

        if (dragDirection === "left-to-right") {
          // Touching: select if ANY part of path intersects with rectangle
          shouldSelect = !(
            pathRight < selectionLeft ||
            pathLeft > selectionRight ||
            pathBottom < selectionTop ||
            pathTop > selectionBottom
          );
        } else {
          // Fully within: select only if ENTIRE path is within rectangle
          shouldSelect =
            pathLeft >= selectionLeft &&
            pathRight <= selectionRight &&
            pathTop >= selectionTop &&
            pathBottom <= selectionBottom;
        }

        if (shouldSelect && !selectedPaths.has(path)) {
          addToSelection(path);
          selectedCount++;
        }
      } catch (error) {
        // Skip paths that can't get bounding box
        console.warn("Could not get bbox for path:", error);
      }
    });

    console.log(
      `🔍 Selected ${selectedCount} new path(s), total: ${selectedPaths.size}`,
    );

    // Remove selection rectangle
    selectionRect.remove();
    selectionRect = null;
    isDragging = false;
    dragDirection = null;

    updateSelectionInfo();
  }

  // Attach drag event listeners to SVG with capture phase for priority
  svg.addEventListener("mousedown", handleDragStart, true);
  document.addEventListener("mousemove", handleDragMove);
  document.addEventListener("mouseup", handleDragEnd);

  // Attach event listeners
  svg.addEventListener("click", handleSvgClick);
  document.addEventListener("keydown", handleDeleteKey);

  if (deleteBtn) {
    deleteBtn.addEventListener("click", deleteSelectedPaths);
  }

  if (selectByColorBtn) {
    selectByColorBtn.addEventListener("click", selectByColor);
  }

  // Clear selection button
  const clearSelectionBtn = document.getElementById("clearSelectionBtn");
  if (clearSelectionBtn) {
    clearSelectionBtn.addEventListener("click", () => {
      clearSelection();
      if (window.showFeedback) {
        window.showFeedback("Selection cleared", "info");
      }
    });
  }

  // ESC key to clear selection
  function handleEscKey(e) {
    if (e.key === "Escape" && selectedPaths.size > 0) {
      clearSelection();
      if (window.showFeedback) {
        window.showFeedback("Selection cleared", "info");
      }
    }
  }
  document.addEventListener("keydown", handleEscKey);

  // Cleanup function for when tool is deactivated
  viewerState.pathDeleteCleanup = () => {
    clearSelection();

    // Remove drag select mode class
    const wrapper = document.getElementById("image-content-wrapper");
    if (wrapper) {
      wrapper.classList.remove("drag-select-mode");
    }

    // Uncheck drag select mode
    if (dragSelectCheckbox) {
      dragSelectCheckbox.checked = false;
    }

    // Remove click and drag listeners (with capture phase)
    svg.removeEventListener("click", handleSvgClick);
    svg.removeEventListener("mousedown", handleDragStart, true);
    document.removeEventListener("keydown", handleDeleteKey);
    document.removeEventListener("keydown", handleEscKey);
    document.removeEventListener("mousemove", handleDragMove);
    document.removeEventListener("mouseup", handleDragEnd);

    // Remove any leftover selection rectangle
    if (selectionRect) {
      selectionRect.remove();
      selectionRect = null;
    }

    if (deleteBtn) {
      deleteBtn.removeEventListener("click", deleteSelectedPaths);
    }
    if (selectByColorBtn) {
      selectByColorBtn.removeEventListener("click", selectByColor);
    }
    if (clearSelectionBtn) {
      clearSelectionBtn.removeEventListener("click", clearSelection);
    }

    console.log("🗑️ Path Delete Tool deactivated");
  };
}

// --- RESIZE HANDLE IMPLEMENTATION ---
function drawResizeHandles(group) {
  const controlBox = viewerState.editControlBox;
  if (!controlBox) return;
  controlBox.innerHTML = ""; // Clear existing points

  const bbox = group.getBBox();
  const matrix = getTransformMatrix(group);

  const corners = [
    { x: bbox.x, y: bbox.y, type: "top-left" },
    { x: bbox.x + bbox.width, y: bbox.y, type: "top-right" },
    { x: bbox.x + bbox.width, y: bbox.y + bbox.height, type: "bottom-right" },
    { x: bbox.x, y: bbox.y + bbox.height, type: "bottom-left" },
  ];

  corners.forEach((corner) => {
    const pt = applyTransformToPoint(corner, group);
    createResizeHandle(pt.x, pt.y, corner.type);
  });

  // Add rotation handle
  const rotationHandlePos = { x: bbox.x + bbox.width / 2, y: bbox.y - 20 };
  const transformedRotationHandlePos = applyTransformToPoint(
    rotationHandlePos,
    group,
  );
  createResizeHandle(
    transformedRotationHandlePos.x,
    transformedRotationHandlePos.y,
    "rotate",
  );
}

function createResizeHandle(x, y, type) {
  const controlBox = viewerState.editControlBox;
  const size = viewerState.resizeHandleSize;
  const handle = document.createElementNS("http://www.w3.org/2000/svg", "rect");

  handle.setAttribute("x", x - size / 2);
  handle.setAttribute("y", y - size / 2);
  handle.setAttribute("width", size);
  handle.setAttribute("height", size);
  handle.classList.add("resize-handle");
  handle.dataset.handleType = type;

  let cursor = "default";
  if (type === "top-left" || type === "bottom-right") cursor = "nwse-resize";
  if (type === "top-right" || type === "bottom-left") cursor = "nesw-resize";
  if (type === "rotate") {
    cursor = "crosshair";
    handle.setAttribute("fill", viewerState.rotationHandleFill);
    handle.setAttribute("stroke", viewerState.resizeHandleStroke);
  } else {
    handle.setAttribute("fill", viewerState.resizeHandleFill);
    handle.setAttribute("stroke", viewerState.resizeHandleStroke);
  }
  handle.style.cursor = cursor;

  handle.addEventListener("mousedown", (e) => {
    viewerState.isResizing = true;
    viewerState.activeResizeHandle = handle;
    /* @tweakable Flag to indicate a resize drag has started, for history saving. */
    viewerState.resizeDragStarted = true;

    const shape = viewerState.editingShape;
    const CTM = shape.ownerSVGElement.getScreenCTM();
    const start = shape.ownerSVGElement.createSVGPoint();
    start.x = e.clientX;
    start.y = e.clientY;

    viewerState.resizeStart = {
      x: start.x,
      y: start.y,
      bbox: shape.getBBox(),
      transform: parseTransform(shape.getAttribute("transform")),
      ctm: CTM,
    };
    document.body.style.cursor = viewerState.resizeHandleDragCursor;
    e.stopPropagation();
  });

  controlBox.appendChild(handle);
}

function dragResizeHandle(e) {
  if (!viewerState.isResizing) return;
  e.preventDefault();

  const shape = viewerState.editingShape;
  const handleType = viewerState.activeResizeHandle.dataset.handleType;
  const start = viewerState.resizeStart;

  const current = shape.ownerSVGElement.createSVGPoint();
  current.x = e.clientX;
  current.y = e.clientY;

  const deltaX = (current.x - start.x) / start.ctm.a;
  const deltaY = (current.y - start.y) / start.ctm.d;

  let sx = start.transform.scaleX,
    sy = start.transform.scaleY;
  let tx = start.transform.translateX,
    ty = start.transform.translateY;
  let rot = start.transform.rotate;
  const b = start.bbox;

  const proportional = e.shiftKey;
  const aspect = b.width / b.height;

  if (handleType === "rotate") {
    const center = applyTransformToPoint(
      { x: b.x + b.width / 2, y: b.y + b.height / 2 },
      shape,
    );
    const currentSvg = current.matrixTransform(start.ctm.inverse());
    const angle =
      Math.atan2(currentSvg.y - center.y, currentSvg.x - center.x) *
        (180 / Math.PI) +
      90;
    rot = angle;
  } else {
    // This logic gets complex. Let's simplify. We calculate scale and then adjust translate to keep an origin point fixed.
    let newWidth, newHeight;

    // Top-left handle
    if (handleType === "top-left") {
      newWidth = b.width - deltaX / sx;
      newHeight = b.height - deltaY / sy;
      if (proportional) newWidth = newHeight * aspect;

      const newSx = newWidth / b.width;
      const newSy = newHeight / b.height;

      // Adjust translate to keep bottom-right corner fixed
      const origBottomRight = {
        x: (b.x + b.width) * sx + tx,
        y: (b.y + b.height) * sy + ty,
      };
      tx = origBottomRight.x - (b.x + b.width) * newSx;
      ty = origBottomRight.y - (b.y + b.height) * newSy;
      sx = newSx;
      sy = newSy;
    }
    // Top-right handle
    else if (handleType === "top-right") {
      newWidth = b.width + deltaX / sx;
      newHeight = b.height - deltaY / sy;
      if (proportional) newWidth = newHeight * aspect;

      const newSx = newWidth / b.width;
      const newSy = newHeight / b.height;

      const origBottomLeft = {
        x: b.x * sx + tx,
        y: (b.y + b.height) * sy + ty,
      };
      tx = origBottomLeft.x - b.x * newSx;
      ty = origBottomLeft.y - (b.y + b.height) * newSy;
      sx = newSx;
      sy = newSy;
    }
    // Bottom-left handle
    else if (handleType === "bottom-left") {
      newWidth = b.width - deltaX / sx;
      newHeight = b.height + deltaY / sy;
      if (proportional) newWidth = newHeight * aspect;

      const newSx = newWidth / b.width;
      const newSy = newHeight / b.height;

      const origTopRight = { x: (b.x + b.width) * sx + tx, y: b.y * sy + ty };
      tx = origTopRight.x - (b.x + b.width) * newSx;
      ty = origTopRight.y - b.y * newSy;
      sx = newSx;
      sy = newSy;
    }
    // Bottom-right handle
    else if (handleType === "bottom-right") {
      newWidth = b.width + deltaX / sx;
      newHeight = b.height + deltaY / sy;
      if (proportional) newWidth = newHeight * aspect;

      const newSx = newWidth / b.width;
      const newSy = newHeight / b.height;

      const origTopLeft = { x: b.x * sx + tx, y: b.y * sy + ty };
      tx = origTopLeft.x - b.x * newSx;
      ty = origTopLeft.y - b.y * newSy;
      sx = newSx;
      sy = newSy;
    }
  }

  const centerX = b.x + b.width / 2;
  const centerY = b.y + b.height / 2;
  shape.setAttribute(
    "transform",
    `translate(${tx} ${ty}) rotate(${rot} ${centerX} ${centerY}) scale(${sx} ${sy})`,
  );
  drawResizeHandles(shape);
}

function endDragResizeHandle() {
  if (viewerState.isResizing && viewerState.resizeDragStarted) {
    saveStateToHistory();
  }
  viewerState.isResizing = false;
  viewerState.activeResizeHandle = null;
  viewerState.resizeDragStarted = false;
  document.body.style.cursor = "";
}

function parseTransform(transformString) {
  const result = {
    translateX: 0,
    translateY: 0,
    scaleX: 1,
    scaleY: 1,
    rotate: 0,
  };
  if (!transformString) return result;

  const translate = /translate\(([^)]+)\)/.exec(transformString);
  if (translate) {
    const parts = translate[1].split(/[ ,]+/);
    result.translateX = parseFloat(parts[0]) || 0;
    result.translateY = parseFloat(parts[1]) || result.translateX;
  }

  const scale = /scale\(([^)]+)\)/.exec(transformString);
  if (scale) {
    const parts = scale[1].split(/[ ,]+/);
    result.scaleX = parseFloat(parts[0]) || 1;
    result.scaleY = parseFloat(parts[1]) || result.scaleX;
  }

  const rotate = /rotate\(([^)]+)\)/.exec(transformString);
  if (rotate) {
    const parts = rotate[1].split(/[ ,]+/);
    result.rotate = parseFloat(parts[0]) || 0;
    // Note: This simple parser doesn't handle rotate(angle, cx, cy)
  }
  return result;
}

// --- NEW TEXT HELPER FUNCTIONS ---

function applyCurrentStylesToText(textElement) {
  if (!textElement) return;

  saveStateToHistory();

  const svg = textElement.ownerSVGElement;
  const textContent = document.getElementById("textContent").value;
  const fontFamily = document.getElementById("textFontFamily").value;
  const fontSize = document.getElementById("textFontSize").value;
  const fontWeight = document.getElementById("textFontWeight").value;
  const fill = document.getElementById("textFillColor").value;
  const stroke = document.getElementById("textStrokeColor").value;
  const strokeWidth = document.getElementById("textStrokeWidth").value;
  const useGradient = document.getElementById("textUseGradient").checked;

  textElement.textContent = textContent;
  textElement.setAttribute("font-family", fontFamily);
  textElement.setAttribute("font-size", fontSize);
  textElement.setAttribute("font-weight", fontWeight);
  textElement.setAttribute("stroke", stroke);
  textElement.setAttribute("stroke-width", strokeWidth);

  if (useGradient) {
    const color2 = document.getElementById("textGradientColor2").value;
    const gradientType = document.getElementById("textGradientType").value;
    let gradientId = textElement.getAttribute("fill").replace(/url\(#|\)/g, "");

    const defs =
      svg.querySelector("defs") ||
      document.createElementNS("http://www.w3.org/2000/svg", "defs");
    if (!svg.querySelector("defs")) {
      svg.insertBefore(defs, svg.firstChild);
    }

    let gradient = document.getElementById(gradientId);
    if (!gradient) {
      gradientId = `text-gradient-${Date.now()}`;
      if (gradientType === "radial") {
        gradient = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "radialGradient",
        );
      } else {
        gradient = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "linearGradient",
        );
      }
      gradient.id = gradientId;
      defs.appendChild(gradient);
    }

    gradient.innerHTML = `
            <stop offset="0%" stop-color="${fill}"></stop>
            <stop offset="100%" stop-color="${color2}"></stop>
        `;

    textElement.setAttribute("fill", `url(#${gradientId})`);
  } else {
    textElement.setAttribute("fill", fill);
  }
}

function updateTextUIFromElement(textElement) {
  document.getElementById("textContent").value = textElement.textContent;
  document.getElementById("textFontFamily").value =
    textElement.getAttribute("font-family") || viewerState.defaultFontFamily;
  document.getElementById("textFontSize").value =
    textElement.getAttribute("font-size") || viewerState.defaultTextSize;
  document.getElementById("textFontWeight").value =
    textElement.getAttribute("font-weight") || "normal";
  document.getElementById("textStrokeColor").value =
    textElement.getAttribute("stroke") || "#ffffff";
  document.getElementById("textStrokeWidth").value =
    textElement.getAttribute("stroke-width") || 1;

  const fill = textElement.getAttribute("fill");
  const useGradientCheckbox = document.getElementById("textUseGradient");

  if (fill && fill.startsWith("url(#")) {
    useGradientCheckbox.checked = true;
    const gradientId = fill.replace(/url\(#|\)/g, "");
    const gradient = document.getElementById(gradientId);
    if (gradient) {
      const stops = gradient.querySelectorAll("stop");
      if (stops.length >= 2) {
        document.getElementById("textFillColor").value =
          stops[0].getAttribute("stop-color");
        document.getElementById("textGradientColor2").value =
          stops[1].getAttribute("stop-color");
      }
      if (gradient.tagName.toLowerCase() === "radialgradient") {
        document.getElementById("textGradientType").value = "radial";
      } else {
        document.getElementById("textGradientType").value = "linear";
      }
    }
  } else {
    useGradientCheckbox.checked = false;
    document.getElementById("textFillColor").value =
      fill || viewerState.defaultFillColor;
  }
  // Trigger change event to show/hide gradient controls
  useGradientCheckbox.dispatchEvent(new Event("change"));
}

// --- HISTORY (UNDO/REDO) IMPLEMENTATION ---

function saveStateToHistory() {
  if (viewerState.historyLocked) return;

  const wrapper = document.getElementById("image-content-wrapper");
  if (!wrapper) return;

  let stateData;
  if (viewerState.isSvg) {
    const svgElement = wrapper.querySelector("svg");
    if (svgElement) {
      stateData = { type: "svg", data: svgElement.outerHTML };
    }
  } else {
    stateData = { type: "raster", data: viewerState.currentImage };
  }

  if (stateData) {
    viewerState.undoStack.push(stateData);
    if (viewerState.undoStack.length > viewerState.maxHistoryStates) {
      viewerState.undoStack.shift(); // Keep stack size manageable
    }
    viewerState.redoStack = []; // Clear redo stack on new action
    updateUndoRedoButtons();
  }
}

function restoreState(stateData) {
  if (!stateData) return;

  viewerState.historyLocked = true;

  if (stateData.type === "svg") {
    viewerState.isSvg = true;
    openImageModalWithContent(stateData.data, "svg");
  } else if (stateData.type === "raster") {
    viewerState.isSvg = false;
    openImageModalWithContent(stateData.data, "raster");
  }

  // Use a timeout to unlock history after the current execution stack clears
  setTimeout(() => {
    viewerState.historyLocked = false;
  }, 0);
}

function openImageModalWithContent(content, type) {
  const wrapper = document.getElementById("image-content-wrapper");
  if (!wrapper) return;

  wrapper.innerHTML = ""; // Clear previous content

  if (type === "svg") {
    viewerState.currentImage = `data:image/svg+xml;base64,${btoa(content)}`;
    wrapper.innerHTML = content;
    const svgElement = wrapper.firstElementChild;
    // Re-attach draggable handlers to all shapes after undo/redo
    svgElement
      .querySelectorAll(".drawn-shape, .draggable-text")
      .forEach((shape) => {
        if (shape.classList.contains("draggable-text")) {
          makeTextDraggable(shape);
        } else {
          makeShapeDraggable(shape);
        }
      });
  } else {
    viewerState.currentImage = content;
    const img = document.createElement("img");
    img.id = "viewerImage";
    img.src = content;
    img.alt = "Viewer Image";
    wrapper.appendChild(img);
    img.onload = () => updateImageInfo(img);
  }

  // Update tools availability based on new content type
  openImageModal(viewerState.currentImage);
}

function undo() {
  if (viewerState.undoStack.length === 0) return;

  // Save current state for redo
  const wrapper = document.getElementById("image-content-wrapper");
  let currentState;
  if (viewerState.isSvg) {
    const svgElement = wrapper.querySelector("svg");
    currentState = { type: "svg", data: svgElement.outerHTML };
  } else {
    currentState = { type: "raster", data: viewerState.currentImage };
  }
  viewerState.redoStack.push(currentState);

  const lastState = viewerState.undoStack.pop();
  restoreState(lastState);

  updateUndoRedoButtons();
}

function redo() {
  if (viewerState.redoStack.length === 0) return;

  // Save current state for undo
  const wrapper = document.getElementById("image-content-wrapper");
  let currentState;
  if (viewerState.isSvg) {
    const svgElement = wrapper.querySelector("svg");
    currentState = { type: "svg", data: svgElement.outerHTML };
  } else {
    currentState = { type: "raster", data: viewerState.currentImage };
  }
  viewerState.undoStack.push(currentState);

  const nextState = viewerState.redoStack.pop();
  restoreState(nextState);

  updateUndoRedoButtons();
}

function updateUndoRedoButtons() {
  const undoBtn = document.getElementById("undoBtn");
  const redoBtn = document.getElementById("redoBtn");

  if (undoBtn) {
    undoBtn.disabled = viewerState.undoStack.length === 0;
  }
  if (redoBtn) {
    redoBtn.disabled = viewerState.redoStack.length === 0;
  }
}

// --- REMOVE BACKGROUND TOOL IMPLEMENTATION ---

function setupRemoveBackgroundTool() {
  const applyBtn = document.getElementById("applyRemoveBackgroundBtn");
  if (applyBtn) {
    applyBtn.onclick = performBackgroundRemoval;
  }
}

async function performBackgroundRemoval() {
  // Early check before disabling button - prevent errors on SVG or invalid state
  if (!viewerState.currentImage || viewerState.isSvg) {
    console.warn("⚠️ Background removal: Not available for this image type");
    return;
  }

  const applyBtn = document.getElementById("applyRemoveBackgroundBtn");
  const loader = document.getElementById("removeBackgroundLoader");
  if (applyBtn) {
    applyBtn.disabled = true;
    applyBtn.textContent = "Removing...";
  }
  if (loader) loader.classList.remove("hidden");

  try {
    if (!viewerState.currentImage || viewerState.isSvg) {
      throw new Error(
        "Background removal is only available for raster images.",
      );
    }

    saveStateToHistory();

    if (window.showFeedback) {
      window.showFeedback("Removing background... Please wait.", "info");
    }

    let result = null;

    // Use client-side canvas-based background removal
    // This uses either picked colors or edge detection
    console.log("Using client-side background removal algorithm...");

    const img = new Image();
    img.crossOrigin = "anonymous";

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = viewerState.currentImage;
    });

    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    let edgeColors = [];

    // Use picked colors if available, otherwise sample edges
    if (viewerState.pickedColors && viewerState.pickedColors.length > 0) {
      console.log(`Using ${viewerState.pickedColors.length} picked color(s)`);
      edgeColors = [...viewerState.pickedColors];
    } else {
      // Sample edge colors (default behavior)
      const samplePoints = 5;

      // Top edge
      for (let i = 0; i < samplePoints; i++) {
        const x = Math.floor((canvas.width / (samplePoints + 1)) * (i + 1));
        const idx = (0 * canvas.width + x) * 4;
        edgeColors.push([data[idx], data[idx + 1], data[idx + 2]]);
      }

      // Bottom edge
      for (let i = 0; i < samplePoints; i++) {
        const x = Math.floor((canvas.width / (samplePoints + 1)) * (i + 1));
        const idx = ((canvas.height - 1) * canvas.width + x) * 4;
        edgeColors.push([data[idx], data[idx + 1], data[idx + 2]]);
      }

      // Left edge
      for (let i = 1; i < samplePoints - 1; i++) {
        const y = Math.floor((canvas.height / (samplePoints + 1)) * (i + 1));
        const idx = (y * canvas.width + 0) * 4;
        edgeColors.push([data[idx], data[idx + 1], data[idx + 2]]);
      }

      // Right edge
      for (let i = 1; i < samplePoints - 1; i++) {
        const y = Math.floor((canvas.height / (samplePoints + 1)) * (i + 1));
        const idx = (y * canvas.width + (canvas.width - 1)) * 4;
        edgeColors.push([data[idx], data[idx + 1], data[idx + 2]]);
      }
    }

    // Get tolerance from UI or use default
    const tolerance = parseInt(
      document.getElementById("bgRemovalTolerance")?.value ||
        document.getElementById("bgTolerance")?.value ||
        "30",
    );

    console.log(`Removing background with ${edgeColors.length} color(s)`);
    edgeColors.forEach((c, i) =>
      console.log(`  Color ${i + 1}: rgb(${c[0]}, ${c[1]}, ${c[2]})`),
    );
    console.log(`Tolerance: ${tolerance}`);

    // Remove background by checking distance to ANY of the picked/detected colors
    let pixelsChanged = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      // Check distance to each background color
      let minDistance = Infinity;
      for (const [bgR, bgG, bgB] of edgeColors) {
        const distance = Math.sqrt(
          Math.pow(r - bgR, 2) + Math.pow(g - bgG, 2) + Math.pow(b - bgB, 2),
        );
        minDistance = Math.min(minDistance, distance);
      }

      // If pixel matches any background color, make it transparent
      if (minDistance < tolerance) {
        data[i + 3] = 0;
        pixelsChanged++;
      }
    }

    ctx.putImageData(imageData, 0, 0);

    const percentRemoved = ((pixelsChanged / (data.length / 4)) * 100).toFixed(
      1,
    );
    console.log(
      `Background removed: ${percentRemoved}% of pixels made transparent`,
    );

    result = { url: canvas.toDataURL("image/png") };

    // Process the result (client-side removal)
    if (result && result.url) {
      /* @tweakable When checked, automatically vectorizes the image after background removal. */
      const vectorizeAfter = document.getElementById(
        "vectorizeAfterRemoveBg",
      )?.checked;

      if (vectorizeAfter) {
        // The feedback from vectorizeImage will cover success.
        await vectorizeImage(result.url);
      } else {
        viewerState.currentImage = result.url;
        openImageModal(viewerState.currentImage);
        if (window.showFeedback) {
          window.showFeedback("Background removed successfully!", "success");
        }
      }
    } else {
      throw new Error("AI service did not return an image.");
    }
  } catch (error) {
    console.error("Background removal failed:", error);
    if (window.showFeedback) {
      window.showFeedback(
        `Background removal failed: ${error.message}`,
        "error",
      );
    }
    // Optionally, restore previous state from history if you want to auto-undo on failure
    // undo();
  } finally {
    if (applyBtn) {
      applyBtn.disabled = false;
      applyBtn.textContent = "Remove Background";
    }
    if (loader) loader.classList.add("hidden");
  }
}

// Initialize viewer on page load
console.log("🚀 Initializing Image Viewer & Editor...");
initImageViewer();
console.log("✅ Image Viewer initialized");
