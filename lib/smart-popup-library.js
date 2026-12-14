/**
 * SmΔrt Collection - Universal Popup Library
 * Reusable popup components for consistent UI across all Collection apps
 *
 * Three popup types available:
 * 1. Widget Popup (F1/F2/F3 style) - Draggable, resizable, small to medium content
 * 2. Slim Modal (Open Here style) - Full screen overlay, large content
 * 3. CAD-AI Container (API Settings style) - Centered iframe popup, simple and clean
 */

// ============================================================================
// WIDGET PATHS CONFIGURATION - Centralized URL management for all environments
// ============================================================================
const SMART_WIDGET_PATHS = {
  // Widget definitions with environment-specific paths
  widgets: {
    clipboard: {
      name: "Clipboard Manager",
      file: "clipboard-manager.html",
      icon: "📋",
    },
    "api-settings": {
      name: "API Settings",
      file: "api-settings.html",
      icon: "⚡",
    },
    "svg-editor": {
      name: "Smart SVG Editor",
      file: "smart-svg-editor.html",
      icon: "🎨",
    },
    cloudinary: {
      name: "Cloudinary Manager",
      file: "cloudinary-manager.html",
      icon: "☁️",
    },
    "llama-guide": {
      name: "Ollama Setup Guide",
      file: "llama31-install-guide.html",
      icon: "🦙",
    },
    "earth-fever": {
      name: "Earth's Fever",
      file: "earth-s-fever.html",
      icon: "🌍",
    },
    "tetrais-3d": {
      name: "TetrAIs 3D",
      url: "https://tetrais.smdeltart.com",
      icon: "🎮",
    },
  },

  /**
   * Detect current environment and return widget base URL
   * @returns {string} Base URL for widgets folder
   */
  getWidgetsBaseUrl() {
    const origin = window.location.origin;
    const hostname = window.location.hostname;
    const pathname = window.location.pathname;

    // Production subdomains (smdeltart.com)
    if (hostname.endsWith("smdeltart.com")) {
      return "https://widgets.smdeltart.com";
    }

    // Vercel preview deployments
    if (hostname.endsWith(".vercel.app")) {
      return `${origin}/widgets`;
    }

    // Local development - detect folder structure
    // Server running from /private/ → portal at /portal/, widgets at /widgets/
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      // Check if we're in portal context
      if (pathname.startsWith("/portal/") || pathname.includes("/portal/")) {
        return `${origin}/widgets`;
      }
      // Direct widget access
      if (pathname.startsWith("/widgets/") || pathname.includes("/widgets/")) {
        return `${origin}/widgets`;
      }
      // Fallback: assume sibling structure
      return `${origin}/widgets`;
    }

    // GitHub Pages or other hosting
    return `${origin}/widgets`;
  },

  /**
   * Get full URL for a widget
   * @param {string} widgetKey - Widget key (e.g., 'clipboard', 'api-settings')
   * @returns {string} Full URL to the widget
   */
  getWidgetUrl(widgetKey) {
    const widget = this.widgets[widgetKey];
    if (!widget) {
      console.warn(`⚠️ Unknown widget key: ${widgetKey}`);
      return null;
    }

    const baseUrl = this.getWidgetsBaseUrl();
    // Fixed URL takes priority (standalone subdomain)
    if (widget.url) {
      console.log(`📍 Widget URL [${widgetKey}]: ${widget.url}`);
      return widget.url;
    }
    const url = `${baseUrl}/${widget.file}`;
    console.log(`📍 Widget URL [${widgetKey}]: ${url}`);
    return url;
  },

  /**
   * Get widget info by key
   * @param {string} widgetKey - Widget key
   * @returns {Object} Widget info {name, file, icon, url}
   */
  getWidgetInfo(widgetKey) {
    const widget = this.widgets[widgetKey];
    if (!widget) return null;

    return {
      ...widget,
      url: this.getWidgetUrl(widgetKey),
    };
  },

  /**
   * Log current environment detection for debugging
   */
  debugEnvironment() {
    console.log("🔧 SMART_WIDGET_PATHS Environment Debug:");
    console.log("  origin:", window.location.origin);
    console.log("  hostname:", window.location.hostname);
    console.log("  pathname:", window.location.pathname);
    console.log("  baseUrl:", this.getWidgetsBaseUrl());
    console.log("  widgets:", Object.keys(this.widgets));
  },
};

// Make globally available
if (typeof window !== "undefined") {
  window.SMART_WIDGET_PATHS = SMART_WIDGET_PATHS;
}

// Configuration constants
const SMART_POPUP_CONFIG = {
  widget: {
    width: "30vw", // Viewport-relative for zoom responsiveness
    height: "70vh", // Auto-scales with browser zoom
    minWidth: "300px", // Minimum size constraint
    minHeight: "400px", // Prevent too small
    maxWidth: "90vw", // Maximum size constraint
    maxHeight: "90vh", // Prevent too large
    offsetX: 0,
    offsetY: 0,
  },
  slimModal: {
    maxWidth: "90vw",
    maxHeight: "90vh",
    fallbackWidth: "1280px",
    fallbackHeight: "720px",
  },
  cadContainer: {
    width: 420,
    height: 600,
    borderRadius: "12px",
    sizes: {
      small: { width: 300, height: 400 },
      medium: { width: 420, height: 600 },
      large: { width: 800, height: 700 },
      fullscreen: { width: "95vw", height: "95vh" },
    },
  },
  zIndex: {
    widget: 2000,
    slimModal: 2100,
    cadContainer: 2050,
  },
  // Animated favicon configuration
  favicon: {
    colors: {
      hex: ["#00ffff", "#1dff00", "#fcf20a"],
      urlEncoded: ["%2300ffff", "%231dff00", "%23fcf20a"],
      names: ["cyan", "green", "yellow"],
    },
    size: 32,
    strokeWidth: 2.5,
    frameInterval: 80,
    cx: 16,
    cy: 17.78,
  },
};

/**
 * Widget Registry - Track open widgets by URL to prevent duplicates
 * Allows only one instance per widget URL (except API Settings which can stack)
 */
const WIDGET_REGISTRY = new Map(); // Map<url, widgetInstance>

/**
 * SmΔrt Animated Favicon - Rotating delta triangle with color cycling
 * Used for new tab windows to maintain brand consistency
 */
class SmartAnimatedFavicon {
  constructor() {
    this.config = SMART_POPUP_CONFIG.favicon;
    this.rotation = 0;
    this.colorIndex = 0;
    this.intervalId = null;
    this.faviconElement = null;
  }

  /**
   * Create SVG favicon data URI
   */
  createFaviconSVG(rotation, colorUrlEncoded) {
    const { size, strokeWidth, cx, cy } = this.config;
    return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'%3E%3Cpolygon points='16,5.33 26.67,24 5.33,24' fill='none' stroke='${colorUrlEncoded}' stroke-width='${strokeWidth}' transform='rotate(${rotation} ${cx} ${cy})'/%3E%3C/svg%3E`;
  }

  /**
   * Initialize favicon in document
   */
  init(doc = document) {
    // Find or create favicon element
    this.faviconElement =
      doc.querySelector('link[rel="icon"]') || doc.getElementById("favicon");

    if (!this.faviconElement) {
      this.faviconElement = doc.createElement("link");
      this.faviconElement.rel = "icon";
      this.faviconElement.type = "image/svg+xml";
      this.faviconElement.id = "favicon";
      doc.head.appendChild(this.faviconElement);
    }

    return this;
  }

  /**
   * Update favicon with current rotation and color
   */
  update() {
    if (!this.faviconElement) return;

    const colorUrlEncoded = this.config.colors.urlEncoded[this.colorIndex];
    this.faviconElement.href = this.createFaviconSVG(
      this.rotation,
      colorUrlEncoded,
    );
  }

  /**
   * Animation frame
   */
  animate() {
    this.update();

    // Rotate 10 degrees each frame
    this.rotation = (this.rotation + 10) % 360;

    // Change color every 120 degrees
    if (this.rotation % 120 === 0) {
      this.colorIndex = (this.colorIndex + 1) % 3;
    }
  }

  /**
   * Start animation
   */
  start() {
    if (this.intervalId) return this;
    this.intervalId = setInterval(
      () => this.animate(),
      this.config.frameInterval,
    );
    return this;
  }

  /**
   * Stop animation
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    return this;
  }

  /**
   * Get injectable script for new tab windows
   * Returns a self-contained script string that can be injected into any page
   */
  static getInjectableScript() {
    return `
(function() {
    const config = {
        colors: ['%2300ffff', '%231dff00', '%23fcf20a'],
        size: 32, strokeWidth: 2.5, cx: 16, cy: 17.78, interval: 80
    };
    let rotation = 0, colorIndex = 0;
    
    function createSVG(rot, color) {
        return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='" + config.size + "' height='" + config.size + "' viewBox='0 0 " + config.size + " " + config.size + "'%3E%3Cpolygon points='16,5.33 26.67,24 5.33,24' fill='none' stroke='" + color + "' stroke-width='" + config.strokeWidth + "' transform='rotate(" + rot + " " + config.cx + " " + config.cy + ")'/%3E%3C/svg%3E";
    }
    
    let favicon = document.querySelector('link[rel="icon"]');
    if (!favicon) {
        favicon = document.createElement('link');
        favicon.rel = 'icon';
        favicon.type = 'image/svg+xml';
        document.head.appendChild(favicon);
    }
    
    setInterval(function() {
        favicon.href = createSVG(rotation, config.colors[colorIndex]);
        rotation = (rotation + 10) % 360;
        if (rotation % 120 === 0) colorIndex = (colorIndex + 1) % 3;
    }, config.interval);
})();`;
  }

  /**
   * Inject animated favicon into a new window after it loads
   * @param {Window} targetWindow - The window.open() returned window object
   * @param {string} title - Optional title to set
   */
  static injectIntoWindow(targetWindow, title = "") {
    if (!targetWindow) return;

    // Try to inject after the page loads
    const tryInject = () => {
      try {
        const doc = targetWindow.document;
        if (!doc || !doc.head) return false;

        // Set title if provided
        if (title && doc.title !== title) {
          doc.title = title;
        }

        // Check if already has our favicon script
        if (doc.querySelector("script[data-smart-favicon]")) return true;

        // Inject favicon script
        const script = doc.createElement("script");
        script.setAttribute("data-smart-favicon", "true");
        script.textContent = SmartAnimatedFavicon.getInjectableScript();
        doc.head.appendChild(script);

        console.log("✅ Animated favicon injected into new tab");
        return true;
      } catch (e) {
        // Cross-origin - can't inject
        console.log("⚠ Cannot inject favicon (cross-origin):", e.message);
        return false;
      }
    };

    // Try immediately
    if (!tryInject()) {
      // Wait for load event
      targetWindow.addEventListener("load", tryInject);
      // Also try after delays as fallback
      setTimeout(tryInject, 100);
      setTimeout(tryInject, 500);
      setTimeout(tryInject, 1000);
    }
  }
}

/**
 * Widget Popup - Draggable and resizable popup window
 * Perfect for tools, forms, and interactive widgets
 */
class SmartWidgetPopup {
  constructor(options = {}) {
    this.title = options.title || "Widget";
    this.icon = options.icon || "📱";
    this.url = options.url || "";

    // Support both px and viewport units with normalizeSize()
    this.width = this.normalizeSize(
      options.width || SMART_POPUP_CONFIG.widget.width,
    );
    this.height = this.normalizeSize(
      options.height || SMART_POPUP_CONFIG.widget.height,
    );
    this.minWidth = this.normalizeSize(
      options.minWidth || SMART_POPUP_CONFIG.widget.minWidth,
    );
    this.maxWidth = this.normalizeSize(
      options.maxWidth || SMART_POPUP_CONFIG.widget.maxWidth,
    );
    this.minHeight = this.normalizeSize(
      options.minHeight || SMART_POPUP_CONFIG.widget.minHeight,
    );
    this.maxHeight = this.normalizeSize(
      options.maxHeight || SMART_POPUP_CONFIG.widget.maxHeight,
    );

    this.onClose = options.onClose || (() => {});
    this.keepOthersOpen = options.keepOthersOpen !== false; // Default true - allow stacking

    this.element = null;
    this.isDragging = false;
    this.isResizing = false;
    this.widgetId = "smart-widget-popup-" + Date.now();
  }

  /**
   * Normalize size input to support multiple formats
   * @param {number|string} size - Size as number (becomes px), string with unit, or plain number string
   * @returns {string} Normalized size string with unit (px, vw, vh, %, rem, etc.)
   */
  normalizeSize(size) {
    // If number provided, convert to px for backward compatibility
    if (typeof size === "number") {
      return `${size}px`;
    }
    // If string with only digits, add px
    if (typeof size === "string" && /^\d+$/.test(size)) {
      return `${size}px`;
    }
    // Return as-is (already has unit like vw, vh, %, px, rem, em, etc.)
    return size;
  }

  show() {
    // 🔒 Singleton pattern: Close existing widget with same URL (except API Settings)
    // API Settings can stack (e.g., opened from clipboard manager)
    const isAPISettings = this.url.includes("api-settings-built.html");

    if (this.url && !isAPISettings && WIDGET_REGISTRY.has(this.url)) {
      const existingWidget = WIDGET_REGISTRY.get(this.url);
      console.log(`🔄 Closing existing widget before reopening: ${this.title}`);
      existingWidget.close();
    }

    // Only remove ALL widgets if keepOthersOpen is false
    if (!this.keepOthersOpen) {
      this.closeAll();
    }

    // Calculate z-index based on existing widgets (stack on top)
    const existingWidgets = document.querySelectorAll(
      '[id^="smart-widget-popup-"]',
    );
    const baseZIndex = SMART_POPUP_CONFIG.zIndex.widget;
    const zIndex = baseZIndex + existingWidgets.length * 10;

    // Create widget container
    this.element = document.createElement("div");
    this.element.id = this.widgetId;
    this.element.className = "smart-widget-popup";
    this.element.style.cssText = `
            position: fixed;
            width: ${this.width};
            height: ${this.height};
            min-width: ${this.minWidth};
            max-width: ${this.maxWidth};
            min-height: ${this.minHeight};
            max-height: ${this.maxHeight};
            left: 50%;
            top: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0, 0, 0, 0.95);
            backdrop-filter: blur(20px);
            border: 1px solid rgba(255, 255, 255, 0.2);
            border-radius: 8px;
            box-shadow: 0 20px 40px rgba(0, 0, 0, 0.5);
            z-index: ${zIndex};
            display: flex;
            flex-direction: column;
            overflow: hidden;
            transition: all 0.3s ease;
        `;

    // Create header
    const header = document.createElement("div");
    header.className = "smart-widget-header";
    header.style.cssText = `
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 6px 10px;
            background: linear-gradient(135deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.05));
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            cursor: grab;
            user-select: none;
            min-height: 32px;
            max-height: 32px;
        `;

    header.innerHTML = `
            <div class="smart-widget-title" style="
                display: flex;
                align-items: center;
                gap: 6px;
                font-size: 12px;
                font-weight: 600;
                color: #ffffff;
                font-family: 'Segoe UI', sans-serif;
                cursor: pointer;
            " title="Click to open in new page">
                <span style="font-size: 14px;">${this.icon}</span>
                <span class="smart-widget-title-text">${this.title}</span>
            </div>
            <div class="smart-widget-controls" style="display: flex; gap: 2px;">
                <button class="smart-widget-extract-btn" style="
                    background: none;
                    border: none;
                    color: rgba(255, 255, 255, 0.6);
                    font-size: 12px;
                    cursor: pointer;
                    padding: 2px 6px;
                    border-radius: 4px;
                    transition: all 0.2s ease;
                    min-width: 20px;
                    height: 20px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                " title="Open in new page">↗</button>
                <button class="smart-widget-close-btn" style="
                    background: none;
                    border: none;
                    color: rgba(255, 255, 255, 0.8);
                    font-size: 14px;
                    cursor: pointer;
                    padding: 2px 6px;
                    border-radius: 4px;
                    transition: all 0.2s ease;
                    min-width: 20px;
                    height: 20px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                ">×</button>
            </div>
        `;

    // Create content
    const content = document.createElement("div");
    content.className = "smart-widget-content";
    content.style.cssText = `
            flex: 1;
            position: relative;
            overflow: hidden;
            background: #000000;
            display: flex;
            align-items: center;
            justify-content: center;
        `;

    if (this.url) {
      content.innerHTML = `
                <iframe src="${this.url}" title="${this.title}" style="
                    width: 100%;
                    height: 100%;
                    border: none;
                    background: white;
                    border-radius: 0 0 8px 8px;
                    overflow: hidden;
                "></iframe>
            `;

      // Add custom scrollbar styles to the iframe when it loads
      const iframe = content.querySelector("iframe");
      iframe.addEventListener("load", () => {
        try {
          const iframeDoc =
            iframe.contentDocument || iframe.contentWindow.document;
          const style = iframeDoc.createElement("style");
          style.textContent = `
                        /* Custom Scrollbar for Widget */
                        ::-webkit-scrollbar {
                            width: 8px;
                            background: rgba(0, 0, 0, 0.1);
                        }
                        
                        ::-webkit-scrollbar-track {
                            background: rgba(0, 0, 0, 0.1);
                            border-radius: 4px;
                        }
                        
                        ::-webkit-scrollbar-thumb {
                            background: linear-gradient(45deg, #6d9eeb, #5a87d6);
                            border-radius: 4px;
                            transition: all 0.3s ease;
                        }
                        
                        ::-webkit-scrollbar-thumb:hover {
                            background: linear-gradient(45deg, #5a87d6, #4a76c5);
                        }
                        
                        /* Hide the internal close button to avoid double */
                        .close-btn {
                            display: none !important;
                        }
                        
                        /* Ensure main container fits properly */
                        .main-container {
                            margin: 0 !important;
                            border-radius: 0 !important;
                            max-height: none !important;
                            height: 100vh !important;
                        }
                    `;
          iframeDoc.head.appendChild(style);
        } catch (e) {
          console.log("Cross-origin iframe - cannot style scrollbar");
        }
      });
    }

    // Create resize handle
    const resizeHandle = document.createElement("div");
    resizeHandle.className = "smart-widget-resize-handle";
    resizeHandle.style.cssText = `
            position: absolute;
            bottom: 0;
            right: 0;
            width: 20px;
            height: 20px;
            cursor: nw-resize;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(255, 255, 255, 0.1);
            border-radius: 8px 0 8px 0;
            transition: all 0.2s ease;
        `;
    resizeHandle.innerHTML =
      '<span style="font-size: 10px; color: rgba(255, 255, 255, 0.6);">↘</span>';

    // Assemble widget
    this.element.appendChild(header);
    this.element.appendChild(content);
    this.element.appendChild(resizeHandle);
    document.body.appendChild(this.element);

    // Add event listeners
    this.setupEventListeners(header, resizeHandle);

    // Prevent body scroll
    document.body.style.overflow = "hidden";

    // Register widget in global registry (for singleton pattern)
    if (this.url && !this.url.includes("api-settings-built.html")) {
      WIDGET_REGISTRY.set(this.url, this);
      console.log(`📥 Widget registered: ${this.url}`);
    }

    return this;
  }

  setupEventListeners(header, resizeHandle) {
    // Close button
    const closeBtn = this.element.querySelector(".smart-widget-close-btn");
    closeBtn.addEventListener("click", () => this.close());
    closeBtn.addEventListener("mouseenter", (e) => {
      e.target.style.background = "rgba(255, 255, 255, 0.1)";
      e.target.style.color = "#ffffff";
    });
    closeBtn.addEventListener("mouseleave", (e) => {
      e.target.style.background = "none";
      e.target.style.color = "rgba(255, 255, 255, 0.8)";
    });

    // Extract button (open in new page) - if URL exists
    const extractBtn = this.element.querySelector(".smart-widget-extract-btn");
    if (extractBtn && this.url) {
      extractBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        window.open(this.url, "_blank");
        console.log(`↗️ Opened ${this.title} in new tab`);
      });
      extractBtn.addEventListener("mouseenter", (e) => {
        e.target.style.background = "rgba(255, 255, 255, 0.1)";
        e.target.style.color = "#ffffff";
      });
      extractBtn.addEventListener("mouseleave", (e) => {
        e.target.style.background = "none";
        e.target.style.color = "rgba(255, 255, 255, 0.6)";
      });
    }

    // Title click - open in new page
    const titleEl = this.element.querySelector(".smart-widget-title");
    if (titleEl && this.url) {
      titleEl.addEventListener("click", (e) => {
        // Don't trigger if dragging started
        if (!this.isDragging) {
          e.stopPropagation();
          window.open(this.url, "_blank");
          console.log(`📖 Opened ${this.title} in new tab via title click`);
        }
      });
      titleEl.addEventListener("mouseenter", () => {
        titleEl.style.textDecoration = "underline";
        titleEl.style.opacity = "0.9";
      });
      titleEl.addEventListener("mouseleave", () => {
        titleEl.style.textDecoration = "none";
        titleEl.style.opacity = "1";
      });
    }

    // Dragging
    this.makeDraggable(header);

    // Resizing
    this.makeResizable(resizeHandle);

    // Resize handle hover
    resizeHandle.addEventListener("mouseenter", () => {
      resizeHandle.style.background = "rgba(255, 255, 255, 0.2)";
      resizeHandle.title = "Drag to resize | Double-click to reset";
    });
    resizeHandle.addEventListener("mouseleave", () => {
      resizeHandle.style.background = "rgba(255, 255, 255, 0.1)";
    });

    // Double-click to reset to responsive size
    resizeHandle.addEventListener("dblclick", (e) => {
      this.element.style.width = this.width; // Reset to original vw/vh
      this.element.style.height = this.height;
      this.element.style.minWidth = this.minWidth;
      this.element.style.maxWidth = this.maxWidth;
      this.element.style.minHeight = this.minHeight;
      this.element.style.maxHeight = this.maxHeight;
      console.log("🔄 Widget size reset to responsive defaults");
      e.stopPropagation();
    });
  }

  makeDraggable(header) {
    let isDragging = false;
    let startX, startY, startLeft, startTop;

    header.addEventListener("mousedown", (e) => {
      isDragging = true;
      header.style.cursor = "grabbing";

      const rect = this.element.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      startLeft = rect.left;
      startTop = rect.top;

      e.preventDefault();
    });

    document.addEventListener("mousemove", (e) => {
      if (!isDragging) return;

      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;

      this.element.style.left = startLeft + deltaX + "px";
      this.element.style.top = startTop + deltaY + "px";
      this.element.style.transform = "none";
    });

    document.addEventListener("mouseup", () => {
      if (isDragging) {
        isDragging = false;
        header.style.cursor = "grab";
      }
    });
  }

  makeResizable(resizeHandle) {
    let isResizing = false;
    let startX, startY, startWidth, startHeight;

    resizeHandle.addEventListener("mousedown", (e) => {
      isResizing = true;

      startX = e.clientX;
      startY = e.clientY;

      // Get computed pixel values (works with vw/vh/px)
      const computedStyle = window.getComputedStyle(this.element);
      startWidth = parseInt(computedStyle.width);
      startHeight = parseInt(computedStyle.height);

      e.preventDefault();
      e.stopPropagation();
    });

    document.addEventListener("mousemove", (e) => {
      if (!isResizing) return;

      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;

      // Calculate new dimensions in pixels
      const newWidth = Math.max(
        startWidth + deltaX,
        this.parseSize(this.minWidth),
      );
      const newHeight = Math.max(
        startHeight + deltaY,
        this.parseSize(this.minHeight),
      );

      // Apply new size in pixels (overrides vw/vh)
      this.element.style.width = newWidth + "px";
      this.element.style.height = newHeight + "px";
    });

    document.addEventListener("mouseup", () => {
      isResizing = false;
    });
  }

  /**
   * Parse size string to pixels for resize operations
   * @param {string} size - Size with unit (e.g., '300px', '30vw')
   * @returns {number} Size in pixels
   */
  parseSize(size) {
    if (typeof size === "number") return size;

    // If already px, just parse it
    if (size.endsWith("px")) {
      return parseInt(size);
    }

    // For vw/vh/%, create temp element to compute actual pixels
    const temp = document.createElement("div");
    temp.style.position = "absolute";
    temp.style.visibility = "hidden";
    temp.style.width = size;
    document.body.appendChild(temp);
    const pixels = temp.offsetWidth;
    document.body.removeChild(temp);
    return pixels;
  }

  close() {
    if (this.element) {
      this.element.remove();
      this.element = null;
    }

    // Remove from widget registry
    if (this.url && WIDGET_REGISTRY.get(this.url) === this) {
      WIDGET_REGISTRY.delete(this.url);
      console.log(`📤 Widget unregistered: ${this.url}`);
    }

    // Only restore body overflow if no other widgets are open
    const remainingWidgets = document.querySelectorAll(
      '[id^="smart-widget-popup-"]',
    );
    if (remainingWidgets.length === 0) {
      document.body.style.overflow = "auto";
    }
    this.onClose();
  }

  closeAll() {
    const allWidgets = document.querySelectorAll('[id^="smart-widget-popup-"]');
    allWidgets.forEach((widget) => widget.remove());
    document.body.style.overflow = "auto";
  }

  static exists() {
    return document.querySelector('[id^="smart-widget-popup-"]') !== null;
  }
}

/**
 * Slim Modal - Full screen overlay popup
 * Perfect for documents, guides, and large content
 */
class SmartSlimModal {
  constructor(options = {}) {
    this.title = options.title || "Document";
    this.url = options.url || "";
    this.onClose = options.onClose || (() => {});

    this.element = null;
  }

  show() {
    // Remove any existing modal
    this.close();

    // Create modal container
    this.element = document.createElement("div");
    this.element.id = "smart-slim-modal";
    this.element.className = "smart-slim-modal";
    this.element.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: ${SMART_POPUP_CONFIG.slimModal.maxWidth};
            height: ${SMART_POPUP_CONFIG.slimModal.maxHeight};
            max-width: ${SMART_POPUP_CONFIG.slimModal.fallbackWidth};
            max-height: ${SMART_POPUP_CONFIG.slimModal.fallbackHeight};
            border-radius: 18px;
            overflow: hidden;
            backdrop-filter: blur(6px);
            background: rgba(0, 0, 0, 0.95);
            border: 1px solid rgba(255, 255, 255, 0.2);
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8);
            z-index: ${SMART_POPUP_CONFIG.zIndex.slimModal};
            display: block;
        `;

    // Create close button
    const closeBtn = document.createElement("button");
    closeBtn.className = "smart-slim-close";
    closeBtn.innerHTML = "×";
    closeBtn.style.cssText = `
            position: absolute;
            top: 12px;
            right: 12px;
            width: 32px;
            height: 32px;
            background: rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.2);
            border-radius: 50%;
            color: white;
            font-size: 18px;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.3s ease;
            z-index: 1;
            font-weight: normal;
            line-height: 1;
            font-family: 'Segoe UI', sans-serif;
        `;

    // Create iframe
    const iframe = document.createElement("iframe");
    iframe.src = this.url;
    iframe.title = this.title;
    iframe.style.cssText = `
            width: 100%;
            height: 100%;
            border: none;
            background: white;
        `;

    // Assemble modal
    this.element.appendChild(closeBtn);
    this.element.appendChild(iframe);
    document.body.appendChild(this.element);

    // Add event listeners
    closeBtn.addEventListener("click", () => this.close());
    closeBtn.addEventListener("mouseenter", () => {
      closeBtn.style.background = "rgba(255, 100, 100, 0.3)";
      closeBtn.style.borderColor = "rgba(255, 100, 100, 0.5)";
      closeBtn.style.color = "#ff6666";
      closeBtn.style.transform = "scale(1.1)";
    });
    closeBtn.addEventListener("mouseleave", () => {
      closeBtn.style.background = "rgba(255, 255, 255, 0.1)";
      closeBtn.style.borderColor = "rgba(255, 255, 255, 0.2)";
      closeBtn.style.color = "white";
      closeBtn.style.transform = "scale(1)";
    });

    // Prevent body scroll
    document.body.style.overflow = "hidden";

    return this;
  }

  close() {
    if (this.element) {
      this.element.remove();
      this.element = null;
    }
    document.body.style.overflow = "auto";
    this.onClose();
  }

  static exists() {
    return document.getElementById("smart-slim-modal") !== null;
  }
}

/**
 * CAD-AI Container - Simple centered iframe popup
 * Perfect for API settings, configuration tools, and simple widgets
 */
class SmartCADContainer {
  constructor(options = {}) {
    this.title = options.title || "Smart Tool";
    this.url = options.url || "";
    this.size = options.size || "medium"; // 'small', 'medium', 'large', 'fullscreen'
    this.onClose = options.onClose || (() => {});

    this.element = null;
    this.iframe = null;
  }

  show() {
    // Remove any existing CAD container
    this.close();

    // Get size configuration
    const sizeConfig =
      SMART_POPUP_CONFIG.cadContainer.sizes[this.size] ||
      SMART_POPUP_CONFIG.cadContainer.sizes.medium;

    // Create overlay container
    this.element = document.createElement("div");
    this.element.id = "smart-cad-container";
    this.element.className = "smart-cad-container";
    this.element.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-color: rgba(0, 0, 0, 0.7);
            backdrop-filter: blur(4px);
            z-index: ${SMART_POPUP_CONFIG.zIndex.cadContainer};
            display: flex;
            align-items: center;
            justify-content: center;
            animation: smartCADFadeIn 0.3s ease-out;
        `;

    // Create popup frame
    const frame = document.createElement("div");
    frame.className = "smart-cad-frame";
    frame.style.cssText = `
            position: relative;
            background: white;
            border-radius: ${SMART_POPUP_CONFIG.cadContainer.borderRadius};
            width: ${typeof sizeConfig.width === "string" ? sizeConfig.width : sizeConfig.width + "px"};
            height: ${typeof sizeConfig.height === "string" ? sizeConfig.height : sizeConfig.height + "px"};
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
            overflow: hidden;
            transition: all 0.3s ease;
        `;

    // Create close button
    const closeBtn = document.createElement("button");
    closeBtn.className = "smart-cad-close";
    closeBtn.innerHTML = "✕";
    closeBtn.style.cssText = `
            position: absolute;
            top: 15px;
            right: 15px;
            background: #e74c3c;
            border: none;
            color: white;
            font-size: 18px;
            cursor: pointer;
            width: 35px;
            height: 35px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: ${SMART_POPUP_CONFIG.zIndex.cadContainer + 1};
            transition: all 0.3s ease;
            font-weight: bold;
            box-shadow: 0 4px 12px rgba(231, 76, 60, 0.3);
        `;

    // Create iframe
    this.iframe = document.createElement("iframe");
    this.iframe.className = "smart-cad-iframe";
    this.iframe.src = this.url;
    this.iframe.style.cssText = `
            width: 100%;
            height: 100%;
            border: none;
            background: white;
            border-radius: ${SMART_POPUP_CONFIG.cadContainer.borderRadius};
        `;

    // Assemble components
    frame.appendChild(closeBtn);
    frame.appendChild(this.iframe);
    this.element.appendChild(frame);
    document.body.appendChild(this.element);

    // Add event handlers
    closeBtn.addEventListener("click", () => this.close());

    // Close on overlay click
    this.element.addEventListener("click", (e) => {
      if (e.target === this.element) {
        this.close();
      }
    });

    // Close button hover effects
    closeBtn.addEventListener("mouseenter", () => {
      closeBtn.style.background = "#c0392b";
      closeBtn.style.transform = "rotate(180deg)";
      closeBtn.style.boxShadow = "0 6px 20px rgba(231, 76, 60, 0.5)";
    });
    closeBtn.addEventListener("mouseleave", () => {
      closeBtn.style.background = "#e74c3c";
      closeBtn.style.transform = "rotate(0deg)";
      closeBtn.style.boxShadow = "0 4px 12px rgba(231, 76, 60, 0.3)";
    });

    // Prevent body scroll
    document.body.style.overflow = "hidden";

    // Add CSS animation if not already present
    this.injectAnimationCSS();

    return this;
  }

  close() {
    if (this.element) {
      this.element.remove();
      this.element = null;
      this.iframe = null;
    }
    document.body.style.overflow = "auto";
    this.onClose();
  }

  switchTo(newUrl) {
    if (this.iframe) {
      this.iframe.src = newUrl;
      this.url = newUrl;
    }
    return this;
  }

  resize(newSize) {
    if (this.element) {
      const frame = this.element.querySelector(".smart-cad-frame");
      const sizeConfig = SMART_POPUP_CONFIG.cadContainer.sizes[newSize];
      if (frame && sizeConfig) {
        frame.style.width =
          typeof sizeConfig.width === "string"
            ? sizeConfig.width
            : sizeConfig.width + "px";
        frame.style.height =
          typeof sizeConfig.height === "string"
            ? sizeConfig.height
            : sizeConfig.height + "px";
        this.size = newSize;
      }
    }
    return this;
  }

  injectAnimationCSS() {
    if (document.querySelector("style[data-smart-cad-animations]")) return;

    const style = document.createElement("style");
    style.setAttribute("data-smart-cad-animations", "true");
    style.textContent = `
            @keyframes smartCADFadeIn {
                from { opacity: 0; backdrop-filter: blur(0px); }
                to { opacity: 1; backdrop-filter: blur(4px); }
            }
            
            /* Dark theme support */
            body.dark-theme .smart-cad-frame,
            body.dark-text-theme .smart-cad-frame {
                background: #2d3748;
                border: 1px solid rgba(255, 255, 255, 0.1);
            }
            
            body.dark-theme .smart-cad-iframe,
            body.dark-text-theme .smart-cad-iframe {
                background: #2d3748;
            }
            
            /* Responsive design */
            @media (max-width: 768px) {
                .smart-cad-frame {
                    width: 95% !important;
                    height: 90% !important;
                    margin: 5% auto !important;
                }
            }
        `;
    document.head.appendChild(style);
  }

  static exists() {
    return document.getElementById("smart-cad-container") !== null;
  }
}

/**
 * Convenience functions for quick popup creation
 */
window.SmartPopup = {
  // Create widget popup (draggable/resizable)
  widget: (options) => new SmartWidgetPopup(options).show(),

  // Create slim modal (full screen overlay)
  modal: (options) => new SmartSlimModal(options).show(),

  // Create CAD-AI container (centered iframe popup)
  container: (options) => new SmartCADContainer(options).show(),

  // Quick CAD container methods
  showWidget: (url, size = "medium", onClose = null) => {
    return new SmartCADContainer({ url, size, onClose }).show();
  },

  showAPISettings: (onClose = null) => {
    return new SmartCADContainer({
      title: "API Settings",
      url: "widget/api-settings-built.html",
      size: "medium",
      onClose,
    }).show();
  },

  showLlamaGuide: (onClose = null) => {
    return new SmartCADContainer({
      title: "Llama Guide",
      url: "widget/llama31-install-guide.html",
      size: "medium",
      onClose,
    }).show();
  },

  showClipboardManager: (onClose = null) => {
    return new SmartCADContainer({
      title: "Clipboard Manager",
      url: "widget/clipboard_manger-built.html",
      size: "large",
      onClose,
    }).show();
  },

  // Close all popups
  closeAll: () => {
    // Close all widgets (supporting multiple instances)
    const widgets = document.querySelectorAll('[id^="smart-widget-popup-"]');
    widgets.forEach((widget) => widget.remove());

    const modal = document.getElementById("smart-slim-modal");
    const cad = document.getElementById("smart-cad-container");
    if (modal) modal.remove();
    if (cad) cad.remove();
    document.body.style.overflow = "auto";
  },

  // Check if any popup is open
  isOpen: () => {
    return (
      SmartWidgetPopup.exists() ||
      SmartSlimModal.exists() ||
      SmartCADContainer.exists()
    );
  },

  // Get current CAD container (for frame switching)
  getCurrentCAD: () => {
    const element = document.getElementById("smart-cad-container");
    if (element) {
      return {
        switchTo: (url) => {
          const iframe = element.querySelector(".smart-cad-iframe");
          if (iframe) iframe.src = url;
        },
        resize: (size) => {
          const frame = element.querySelector(".smart-cad-frame");
          const sizeConfig = SMART_POPUP_CONFIG.cadContainer.sizes[size];
          if (frame && sizeConfig) {
            frame.style.width =
              typeof sizeConfig.width === "string"
                ? sizeConfig.width
                : sizeConfig.width + "px";
            frame.style.height =
              typeof sizeConfig.height === "string"
                ? sizeConfig.height
                : sizeConfig.height + "px";
          }
        },
        close: () => {
          element.remove();
          document.body.style.overflow = "auto";
        },
      };
    }
    return null;
  },
};

// Export classes for direct use
window.SmartWidgetPopup = SmartWidgetPopup;
window.SmartSlimModal = SmartSlimModal;
window.SmartCADContainer = SmartCADContainer;
window.SmartAnimatedFavicon = SmartAnimatedFavicon;

// Legacy compatibility for existing CAD-AI integration
window.showCADAIContainer = function (url = "widget/api-settings-built.html") {
  return SmartPopup.showWidget(url);
};

window.hideCADAIContainer = function () {
  const cad = SmartPopup.getCurrentCAD();
  if (cad) cad.close();
};

// Global functions for iframe communication
window.openLlamaGuideInContainer = function () {
  return SmartPopup.showLlamaGuide();
};

window.openAPISettingsInContainer = function () {
  return SmartPopup.showAPISettings();
};
