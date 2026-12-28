/**
 * Counter-Zoom UI Manager
 * Maintains optimal UI element sizes (25%-175% range) by counter-zooming
 * when browser zoom changes, keeping control panel, popups, and modals readable
 */

export class CounterZoomUIManager {
    constructor(app) {
        this.app = app;
        
        // Target elements that should counter-zoom
        this.targetSelectors = [
            '.control-panel',
            '.modal',
            '.popup-display',
            '.image-popup',
            '.api-settings-popup'
        ];
        
        // Counter-zoom range limits
        this.minScale = 0.25;  // 25% minimum
        this.maxScale = 1.75;  // 175% maximum
        
        // Current browser zoom level
        this.currentBrowserZoom = 1.0;
        
        // Optimal scale (what we want to maintain)
        this.optimalScale = 1.0;
        
        this.initialize();
    }
    
    initialize() {
        console.log('🔍 Counter-Zoom UI Manager initialized');
        
        // Listen for browser zoom changes
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', () => {
                this.handleZoomChange();
            });
        }
        
        // Also listen for window resize as backup
        window.addEventListener('resize', () => {
            this.handleZoomChange();
        });
        
        // Listen for recording format changes to re-evaluate counter-zoom
        const recordingSize = document.getElementById('recordingSize');
        if (recordingSize) {
            recordingSize.addEventListener('change', () => {
                console.log('🔍 Recording format changed, re-evaluating counter-zoom');
                setTimeout(() => {
                    this.handleZoomChange();
                }, 100);
            });
        }
        
        // Apply initial counter-zoom
        setTimeout(() => {
            this.handleZoomChange();
        }, 100);
    }
    
    /**
     * Get current browser zoom level
     */
    getBrowserZoom() {
        if (window.visualViewport) {
            return window.visualViewport.scale;
        }
        
        // Fallback method
        return window.outerWidth / window.innerWidth;
    }
    
    /**
     * Calculate counter-zoom scale to maintain optimal UI size
     */
    calculateCounterZoom(browserZoom) {
        // Check if we're in Auto iframe mode (no counter-zoom needed)
        const recordingSize = document.getElementById('recordingSize');
        if (recordingSize && recordingSize.value === 'auto') {
            // Auto mode: no counter-zoom, always 1.0
            console.log('🔍 Auto mode detected - counter-zoom disabled');
            return 1.0;
        }
        
        // At extreme zoom-out levels (50%, 33%, 25%), scale UP panels to compensate
        // At 50% zoom → scale panels *2 (200%)
        // At 33% zoom → scale panels *3 (300%)
        // At 25% zoom → scale panels *4 (400%)
        
        let counterScale;
        
        if (browserZoom <= 0.5) {
            // Extreme zoom-out: scale panels up to maintain readability
            // 50% zoom → 2x scale, 33% zoom → 3x scale, 25% zoom → 4x scale
            counterScale = this.optimalScale / browserZoom;
            console.log(`🔍 Extreme zoom-out (${Math.round(browserZoom * 100)}%) - scaling panels to ${counterScale.toFixed(2)}x`);
        } else if (browserZoom >= 1.0) {
            // Browser zoomed in: counter-zoom down (inverse)
            counterScale = this.optimalScale / browserZoom;
        } else {
            // Browser zoomed out (50%-99%): scale up, but limit to 2x max
            counterScale = Math.min(2.0, this.optimalScale / browserZoom);
        }
        
        // Clamp to acceptable range (50% to 400%)
        counterScale = Math.max(0.5, Math.min(4.0, counterScale));
        
        return counterScale;
    }
    
    /**
     * Handle browser zoom changes
     */
    handleZoomChange() {
        const newZoom = this.getBrowserZoom();
        
        // Only update if zoom actually changed
        if (Math.abs(newZoom - this.currentBrowserZoom) < 0.01) {
            return;
        }
        
        this.currentBrowserZoom = newZoom;
        const counterScale = this.calculateCounterZoom(newZoom);
        
        console.log(`🔍 Browser zoom: ${(newZoom * 100).toFixed(0)}% → Counter-zoom UI to: ${(counterScale * 100).toFixed(0)}%`);
        
        this.applyCounterZoom(counterScale);
    }
    
    /**
     * Apply counter-zoom to target UI elements
     */
    applyCounterZoom(scale) {
        this.targetSelectors.forEach(selector => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(element => {
                // Apply scale transform with transform-origin at top-right for control panel
                if (element.classList.contains('control-panel')) {
                    element.style.transform = `scale(${scale})`;
                    element.style.transformOrigin = 'top right';
                    
                    // Adjust position to compensate for scaling
                    // When scaled down, we need to adjust the position to keep it aligned
                    const offset = (1 - scale) * element.offsetWidth;
                    element.style.marginRight = `${offset}px`;
                } 
                // Center-origin for modals and popups
                else {
                    element.style.transform = `scale(${scale})`;
                    element.style.transformOrigin = 'center center';
                }
                
                // Add smooth transition
                element.style.transition = 'transform 0.3s ease, margin-right 0.3s ease';
            });
        });
        
        // Store current scale for reference
        document.documentElement.style.setProperty('--ui-counter-zoom', scale);
    }
    
    /**
     * Temporarily disable counter-zoom (e.g., during recording)
     */
    disableCounterZoom() {
        console.log('🔍 Counter-zoom disabled');
        this.targetSelectors.forEach(selector => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(element => {
                element.style.transform = 'scale(1)';
                element.style.marginRight = '0';
            });
        });
    }
    
    /**
     * Re-enable counter-zoom
     */
    enableCounterZoom() {
        console.log('🔍 Counter-zoom enabled');
        this.handleZoomChange();
    }
    
    /**
     * Apply counter-zoom to the mask editor popup
     * Only scales when browser zoom is NOT 100% to avoid layout issues
     */
    applyMaskEditorCounterZoom() {
        const maskContainer = document.querySelector('.mask-editor-overlay .mask-editor-container');
        if (!maskContainer) return;
        
        const counterScale = this.calculateCounterZoom(this.currentBrowserZoom);
        
        // Only apply transform if zoom is significantly different from 100%
        if (Math.abs(counterScale - 1.0) < 0.05) {
            // At ~100% zoom, don't transform at all - use native size
            maskContainer.style.transform = 'none';
            console.log('🎭 Mask Editor: no counter-zoom needed (100% zoom)');
        } else {
            // Apply counter-zoom for non-100% zoom levels
            maskContainer.style.transform = `scale(${counterScale})`;
            console.log(`🎭 Mask Editor: counter-zoom applied (${(counterScale * 100).toFixed(0)}%)`);
        }
    }
    
    /**
     * Set optimal scale (default 1.0)
     */
    setOptimalScale(scale) {
        this.optimalScale = Math.max(this.minScale, Math.min(this.maxScale, scale));
        console.log(`🔍 Optimal UI scale set to: ${(this.optimalScale * 100).toFixed(0)}%`);
        this.handleZoomChange();
    }
    
    /**
     * Get current counter-zoom info
     */
    getCounterZoomInfo() {
        const counterScale = this.calculateCounterZoom(this.currentBrowserZoom);
        return {
            browserZoom: this.currentBrowserZoom,
            counterScale: counterScale,
            effectiveScale: this.currentBrowserZoom * counterScale,
            isAtMin: counterScale <= this.minScale,
            isAtMax: counterScale >= this.maxScale
        };
    }
    
    /**
     * Add visual indicator showing counter-zoom status
     */
    addCounterZoomIndicator() {
        const existing = document.getElementById('counterZoomIndicator');
        if (existing) {
            existing.remove();
        }
        
        const indicator = document.createElement('div');
        indicator.id = 'counterZoomIndicator';
        indicator.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 20px;
            background: rgba(0, 0, 0, 0.8);
            color: white;
            padding: 8px 12px;
            border-radius: 6px;
            font-size: 12px;
            font-family: monospace;
            z-index: 100000;
            pointer-events: none;
            opacity: 0;
            transition: opacity 0.3s ease;
        `;
        
        document.body.appendChild(indicator);
        
        // Update indicator on zoom changes
        const updateIndicator = () => {
            const info = this.getCounterZoomInfo();
            indicator.textContent = `🔍 Browser: ${(info.browserZoom * 100).toFixed(0)}% | UI: ${(info.counterScale * 100).toFixed(0)}%`;
            
            // Show indicator briefly
            indicator.style.opacity = '1';
            setTimeout(() => {
                indicator.style.opacity = '0';
            }, 2000);
        };
        
        // Listen for zoom changes
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', updateIndicator);
        }
        
        updateIndicator();
    }
}
