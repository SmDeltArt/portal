/**
 * SmΔrt Streaming Studio - Adaptive Zoom Manager
 * 
 * Manages dual zoom behavior:
 * 1. Recording screen adapts to chosen format
 * 2. Control panels stay fixed (counter-zoom)
 */

export default class AdaptiveZoomManager {
    constructor() {
        this.iframe = null;
        this.cameraOverlay = null;
        this.controlPanel = null;
        this.currentFormat = { width: 1280, height: 720 };
        this.browserZoomLevel = 1;
        
        this.init();
    }
    
    init() {
        // Get key elements (with retries for dynamic elements)
        this.refreshElements();
        
        // Monitor browser zoom changes
        this.setupZoomDetection();
        
        // Monitor window resize
        window.addEventListener('resize', () => this.handleWindowResize());
        
        // Monitor DOM changes for iframe recreation
        this.setupIframeObserver();
        
        // Periodic zoom check (catches zoom changes that events miss)
        this.setupPeriodicZoomCheck();
        
        // Initial setup
        this.updateIframeSize(this.currentFormat.width, this.currentFormat.height);
    }
    
    /**
     * Refresh element references (handles dynamic iframe creation)
     */
    refreshElements() {
        const prevIframe = this.iframe;
        this.iframe = document.querySelector('#contentFrame');
        this.cameraOverlay = document.querySelector('.camera-overlay');
        this.controlPanel = document.querySelector('.control-panel');
        
        if (this.iframe) {
            console.log('[AdaptiveZoom] Found contentFrame iframe');
            
            // If this is a new iframe, apply current zoom settings
            if (prevIframe !== this.iframe) {
                console.log('[AdaptiveZoom] New iframe detected, applying zoom settings');
                this.updateIframeSize(this.currentFormat.width, this.currentFormat.height);
            }
        } else {
            console.warn('[AdaptiveZoom] contentFrame iframe not found - will retry');
        }
    }
    
    /**
     * Reset iframe styling (useful for fixing zoom conflicts)
     */
    resetIframeStyles() {
        if (this.iframe) {
            // Clear any problematic styles
            this.iframe.style.removeProperty('--iframe-width');
            this.iframe.style.removeProperty('--iframe-height');
            this.iframe.style.removeProperty('--iframe-zoom');
            
            // Reset to default
            this.iframe.style.width = '100%';
            this.iframe.style.height = '100%';
            this.iframe.style.transform = 'none';
            this.iframe.style.transformOrigin = 'top left';
            
            console.log('[AdaptiveZoom] Reset iframe styles to defaults');
        }
    }
    
    /**
     * Set up observer for iframe recreation
     */
    setupIframeObserver() {
        // Use MutationObserver to watch for iframe changes
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                if (mutation.type === 'childList') {
                    mutation.addedNodes.forEach((node) => {
                        if (node.nodeType === Node.ELEMENT_NODE) {
                            if (node.id === 'contentFrame' || node.querySelector('#contentFrame')) {
                                console.log('[AdaptiveZoom] Detected contentFrame recreation');
                                this.refreshElements();
                                this.updateIframeSize(this.currentFormat.width, this.currentFormat.height);
                            }
                        }
                    });
                }
            });
        });
        
        // Observe the content display container
        const contentDisplay = document.querySelector('#contentDisplay');
        if (contentDisplay) {
            observer.observe(contentDisplay, {
                childList: true,
                subtree: true
            });
        }
    }
    
    /**
     * Set up periodic zoom level checking
     */
    setupPeriodicZoomCheck() {
        // Check zoom level every 2 seconds
        setInterval(() => {
            const previousZoom = this.browserZoomLevel;
            this.detectBrowserZoom();
            
            // If zoom changed significantly, update iframe
            if (Math.abs(this.browserZoomLevel - previousZoom) > 0.05) {
                console.log(`[AdaptiveZoom] Zoom change detected: ${(previousZoom * 100).toFixed(0)}% → ${(this.browserZoomLevel * 100).toFixed(0)}%`);
                
                // Show zoom indicator
                const indicator = document.getElementById('zoomIndicator');
                if (indicator) {
                    indicator.style.display = 'block';
                    setTimeout(() => {
                        indicator.style.display = 'none';
                    }, 1500);
                }
                
                this.updateIframeSize(this.currentFormat.width, this.currentFormat.height);
            }
        }, 2000);
    }
    
    /**
     * Detect browser zoom level
     */
    setupZoomDetection() {
        // Detect on load
        this.detectBrowserZoom();
        
        // Detect on zoom change
        window.addEventListener('resize', () => {
            this.detectBrowserZoom();
        });
        
        // Alternative: use matchMedia for precise detection
        const zoomLevels = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
        zoomLevels.forEach(zoom => {
            const query = window.matchMedia(`(resolution: ${zoom * 96}dpi)`);
            query.addListener(() => {
                if (query.matches) {
                    this.browserZoomLevel = zoom;
                    this.applyCounterZoom();
                }
            });
        });
    }
    
    detectBrowserZoom() {
        // Multiple methods for robust zoom detection
        const dpr = window.devicePixelRatio || 1;
        
        // Method 1: Create a test element to measure zoom
        const testDiv = document.createElement('div');
        testDiv.style.width = '100px';
        testDiv.style.height = '100px';
        testDiv.style.position = 'absolute';
        testDiv.style.visibility = 'hidden';
        document.body.appendChild(testDiv);
        
        const rect = testDiv.getBoundingClientRect();
        const zoomFromElement = rect.width / 100;
        
        document.body.removeChild(testDiv);
        
        // Method 2: outerWidth method
        const outerZoom = window.outerWidth / document.documentElement.clientWidth;
        
        // Method 3: Screen width comparison
        const screenZoom = window.screen.width / window.innerWidth;
        
        // Choose the most reliable zoom level
        let detectedZoom = 1;
        
        if (Math.abs(zoomFromElement - 1) > 0.01) {
            detectedZoom = zoomFromElement;
        } else if (Math.abs(outerZoom - 1) > 0.01 && outerZoom > 0.1 && outerZoom < 10) {
            detectedZoom = outerZoom;
        } else if (dpr !== 1) {
            detectedZoom = 1 / dpr; // Invert DPR for zoom level
        }
        
        // Clamp zoom to reasonable range
        detectedZoom = Math.max(0.25, Math.min(5, detectedZoom));
        
        this.browserZoomLevel = detectedZoom;
        
        // Store in CSS variable
        document.documentElement.style.setProperty('--browser-zoom', this.browserZoomLevel);
        
        console.log(`[AdaptiveZoom] Browser zoom detected: ${(this.browserZoomLevel * 100).toFixed(0)}% (methods: element=${(zoomFromElement*100).toFixed(0)}%, outer=${(outerZoom*100).toFixed(0)}%, dpr=${dpr})`);
        
        // Apply counter-zoom to UI elements
        this.applyCounterZoom();
    }
    
    /**
     * Apply counter-zoom to keep UI panels readable
     * - Zoom > 100%: UI stays fixed size (no change)
     * - Zoom < 100%: UI scales UP moderately (50% zoom → 1.4x size)
     */
    applyCounterZoom() {
        let counterScale = 1;
        
        // Only apply counter-zoom when browser zoom is LESS than 100%
        if (this.browserZoomLevel < 1) {
            // Moderate scaling: 50% zoom → 1.4x, 75% zoom → 1.15x
            // Formula: scale = 1 + (1 - zoom) * 0.8
            // This gives a gentler curve than full inverse
            counterScale = 1 + ((1 - this.browserZoomLevel) * 0.8);
            console.log(`[AdaptiveZoom] Zoom < 100% detected: Scaling UI to ${(counterScale * 100).toFixed(0)}%`);
        } else {
            // Zoom >= 100%: Keep UI at normal size
            console.log(`[AdaptiveZoom] Zoom >= 100%: UI stays fixed size`);
        }
        
        // Apply transform scale to control panels (top-right origin)
        const controlPanels = document.querySelectorAll('.control-panel');
        controlPanels.forEach(panel => {
            panel.style.transform = `scale(${counterScale})`;
            panel.style.transformOrigin = 'top right';
        });
        
        // Apply transform scale to ALL popups/modals (center origin, preserve centering)
        const popups = document.querySelectorAll(
            '.popup-modal, .smart-popup-container, ' +
            '.info-modal-content, .cad-ai-frame, .smart-popup-frame, ' +
            '.text-display-panel, .image-display-panel, ' +
            '.voice-recorder-panel, .smart-redactor-panel, ' +
            '.reading-vignette'
        );
        popups.forEach(popup => {
            // Check if popup uses centering transform
            const isCentered = popup.classList.contains('info-modal-content') ||
                             popup.classList.contains('smart-popup-container') ||
                             popup.classList.contains('popup-modal');
            
            if (isCentered) {
                // Combine scale with translate for centered popups
                popup.style.transform = `translate(-50%, -50%) scale(${counterScale})`;
                popup.style.transformOrigin = 'center center';
            } else {
                // Simple scale for non-centered panels
                popup.style.transform = `scale(${counterScale})`;
                // Keep original origin or use top-left
                if (!popup.style.transformOrigin) {
                    popup.style.transformOrigin = 'top left';
                }
            }
        });
        
        // Store scale for other components
        document.documentElement.style.setProperty('--ui-counter-scale', counterScale);
        
        console.log(`[AdaptiveZoom] Counter-zoom applied: scale(${counterScale.toFixed(2)})`);
    }
    
    /**
     * Update recording iframe size based on chosen format
     * @param {number} width - Format width (e.g., 1920)
     * @param {number} height - Format height (e.g., 1080)
     */
    updateIframeSize(width, height) {
        // Refresh iframe reference if not found
        if (!this.iframe) {
            this.refreshElements();
        }
        
        if (!this.iframe) {
            console.warn('[AdaptiveZoom] No iframe found, skipping size update');
            return;
        }
        
        this.currentFormat = { width, height };
        
        // Account for browser zoom in calculations
        const effectiveZoom = this.browserZoomLevel || 1;
        
        // Calculate available space using margin-based positioning (not 50% centering)
        const contentArea = document.querySelector('.content-area');
        const isPanelCollapsed = contentArea && contentArea.classList.contains('panel-collapsed');
        
        // Use actual margin calculations instead of fixed values
        const basePanelWidth = isPanelCollapsed ? 100 : 340;
        const panelMargin = 20;
        const controlPanelSpace = basePanelWidth + panelMargin;
        const headerHeight = 0; // Use full height available
        
        // Calculate available viewport space
        const viewportWidth = (window.innerWidth - controlPanelSpace) / effectiveZoom;
        const viewportHeight = (window.innerHeight - headerHeight) / effectiveZoom;
        
        // Calculate scale that fits content properly within margin-based layout
        const scaleX = viewportWidth / width;
        const scaleY = viewportHeight / height;
        let scale = Math.min(scaleX, scaleY, 1); // Don't scale UP beyond 100%
        
        // Adjust scale based on browser zoom for counter-zoom compatibility
        if (effectiveZoom !== 1) {
            scale = scale * effectiveZoom;
        }
        
        // Clamp scale to reasonable bounds
        scale = Math.max(0.1, Math.min(2, scale));
        
        try {
            // Clear any existing transforms and positioning first
            this.iframe.style.removeProperty('transform');
            this.iframe.style.removeProperty('width');
            this.iframe.style.removeProperty('height');
            this.iframe.style.removeProperty('position');
            this.iframe.style.removeProperty('left');
            this.iframe.style.removeProperty('top');
            this.iframe.style.removeProperty('margin');
            
            // Apply size and scale with margin-based positioning
            this.iframe.style.width = `${width}px`;
            this.iframe.style.height = `${height}px`;
            this.iframe.style.transform = `scale(${scale})`;
            this.iframe.style.transformOrigin = 'top left'; // Align to top-left for margin-based layout
            this.iframe.style.display = 'block';
            
            // Use margin-based positioning instead of absolute centering
            this.iframe.style.position = 'relative';
            this.iframe.style.margin = '0'; // No margin - fill available space
            
            // Store values in CSS custom properties for reference
            this.iframe.style.setProperty('--iframe-width', `${width}px`);
            this.iframe.style.setProperty('--iframe-height', `${height}px`);
            this.iframe.style.setProperty('--iframe-scale', scale);
            this.iframe.style.setProperty('--browser-zoom', effectiveZoom);
            this.iframe.style.setProperty('--panel-collapsed', isPanelCollapsed ? '1' : '0');
            
            console.log(`[AdaptiveZoom] Iframe updated (margin-based): ${width}x${height} @ ${(scale * 100).toFixed(0)}% scale (browser zoom: ${(effectiveZoom * 100).toFixed(0)}%, panel: ${isPanelCollapsed ? 'collapsed' : 'normal'})`);
            
            // Notify camera manager that iframe size changed
            this.updateCameraConstraints(width * scale, height * scale);
        } catch (error) {
            console.error('[AdaptiveZoom] Error updating iframe size:', error);
        }
    }
    
    /**
     * Update camera overlay position constraints
     * @param {number} scaledWidth - Actual visible iframe width
     * @param {number} scaledHeight - Actual visible iframe height
     */
    updateCameraConstraints(scaledWidth, scaledHeight) {
        if (!this.cameraOverlay) return;
        
        // Store iframe bounds for camera positioning
        const iframeRect = this.iframe.getBoundingClientRect();
        
        // Dispatch event for CameraManager to handle
        window.dispatchEvent(new CustomEvent('iframe-size-changed', {
            detail: {
                width: scaledWidth,
                height: scaledHeight,
                rect: iframeRect,
                format: this.currentFormat
            }
        }));
        
        console.log(`[AdaptiveZoom] Camera constraints updated: ${scaledWidth.toFixed(0)}x${scaledHeight.toFixed(0)}`);
    }
    
    /**
     * Handle window resize events
     */
    handleWindowResize() {
        // Debounce resize events
        clearTimeout(this.resizeTimeout);
        this.resizeTimeout = setTimeout(() => {
            console.log('[AdaptiveZoom] Window resized, updating iframe size');
            // Re-detect browser zoom first
            this.detectBrowserZoom();
            // Then re-calculate iframe scale
            this.updateIframeSize(this.currentFormat.width, this.currentFormat.height);
        }, 250);
    }
    
    /**
     * Force complete refresh of iframe positioning and scaling
     */
    forceRefresh() {
        console.log('[AdaptiveZoom] Forcing complete refresh...');
        
        // Re-detect zoom level
        this.detectBrowserZoom();
        
        // Refresh element references
        this.refreshElements();
        
        // Reset iframe styles completely
        if (this.iframe) {
            this.resetIframeStyles();
            
            // Wait a moment then reapply proper sizing
            setTimeout(() => {
                this.updateIframeSize(this.currentFormat.width, this.currentFormat.height);
                console.log('[AdaptiveZoom] Force refresh completed');
            }, 100);
        }
    }
    
    /**
     * Set recording format from dropdown value
     * @param {string} sizeValue - Value from recordingSize dropdown (e.g., "1920x1080", "auto")
     */
    setRecordingSize(sizeValue) {
        if (sizeValue === 'auto') {
            // Auto mode: use current window size
            const width = window.innerWidth - 400;
            const height = window.innerHeight - 100;
            this.updateIframeSize(width, height);
            console.log(`[AdaptiveZoom] Auto size: ${width}x${height}`);
            return;
        }
        
        // Parse format like "1920x1080"
        const [width, height] = sizeValue.split('x').map(Number);
        if (width && height) {
            this.updateIframeSize(width, height);
            console.log(`[AdaptiveZoom] Recording size: ${width}x${height}`);
        }
    }
    
    /**
     * Set recording format from preset name
     * @param {string} preset - Format name (e.g., "1080p", "720p", "4K")
     */
    setFormatPreset(preset) {
        const presets = {
            '4K': { width: 3840, height: 2160 },
            '1080p': { width: 1920, height: 1080 },
            '720p': { width: 1280, height: 720 },
            '480p': { width: 854, height: 480 },
            '360p': { width: 640, height: 360 },
            'Square-S': { width: 256, height: 256 },
            'Square-M': { width: 512, height: 512 },
            'Square-L': { width: 1024, height: 1024 },
            'Portrait-SD': { width: 540, height: 960 },
            'Portrait-HD': { width: 720, height: 1280 },
            'Portrait-FHD': { width: 1080, height: 1920 }
        };
        
        const format = presets[preset] || presets['720p'];
        this.updateIframeSize(format.width, format.height);
        
        console.log(`[AdaptiveZoom] Format preset: ${preset} (${format.width}x${format.height})`);
    }
    
    /**
     * Set custom recording format
     * @param {number} width - Custom width
     * @param {number} height - Custom height
     */
    setCustomFormat(width, height) {
        this.updateIframeSize(width, height);
        console.log(`[AdaptiveZoom] Custom format: ${width}x${height}`);
    }
    
    /**
     * Get current format info
     * @returns {object} Format details
     */
    getFormatInfo() {
        const scale = parseFloat(this.iframe.style.getPropertyValue('--iframe-zoom')) || 1;
        return {
            format: this.currentFormat,
            scale: scale,
            browserZoom: this.browserZoomLevel,
            visibleSize: {
                width: this.currentFormat.width * scale,
                height: this.currentFormat.height * scale
            }
        };
    }
}

// Export for use in main app
// Usage:
// import AdaptiveZoomManager from './src/adaptive-zoom-manager.js';
// const zoomManager = new AdaptiveZoomManager();
// zoomManager.setFormatPreset('1080p');
