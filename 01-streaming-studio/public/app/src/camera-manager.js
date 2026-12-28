export default class CameraManager {
    constructor(app) {
        this.app = app;
        this.mediaStream = null;
        this.isDragging = false;
        this.dragOffset = { x: 0, y: 0 };
        this.isUpdatingPositionBars = false;
        this.recordedPosition = { x: 0, y: 0 }; // Simple recorded position in pixels
        this.recordingAreaConstraint = false; // Default: unchecked - allow free positioning
        
        // Enhanced positioning flags from recovery
        this.hasBeenManuallyPositioned = false;
        this.preventConstraintAdjustment = false;
        this.isDraggingCamera = false;
        
        this.initializeElements();
        this.bindEvents();
        this.setupCameraDragging();
        this.initializeCameraSettings();
    }
    
    setupIframeResizeDetection() {
        // Monitor iframe size changes and adapt camera position
        const checkIframeSize = () => {
            const iframe = document.querySelector('#contentFrame');
            if (iframe && iframe.style.display !== 'none') {
                const rect = iframe.getBoundingClientRect();
                const currentSize = { width: rect.width, height: rect.height };
                
                // If iframe size changed significantly, update camera position
                if (Math.abs(currentSize.width - this.lastIframeSize.width) > 10 || 
                    Math.abs(currentSize.height - this.lastIframeSize.height) > 10) {
                    
                    // Store current percentage values
                    const currentX = parseInt(this.cameraXPosition.value);
                    const currentY = parseInt(this.cameraYPosition.value);
                    
                    // Reapply position with new iframe dimensions
                    if (currentX !== 0 || currentY !== 0) {
                        setTimeout(() => {
                            this.updatePrecisePosition();
                        }, 100);
                    }
                    
                    this.lastIframeSize = currentSize;
                }
            }
        };
        
        // Check every 500ms for iframe size changes
        setInterval(checkIframeSize, 500);
        
        // Also check on window resize
        window.addEventListener('resize', () => {
            setTimeout(checkIframeSize, 100);
        });
    }
    
    initializeElements() {
        this.cameraPosition = document.getElementById('cameraPosition');
        this.cameraPositionSelector = document.getElementById('cameraPositionSelector');
        this.quickCameraPositionSelector = document.getElementById('quickCameraPositionSelector');
        this.cameraSize = document.getElementById('cameraSize');
        this.cameraSizeValue = document.getElementById('cameraSizeValue');
        this.cameraZoom = document.getElementById('cameraZoom');
        this.cameraZoomValue = document.getElementById('cameraZoomValue');
        this.cameraCropX = document.getElementById('cameraCropX');
        this.cameraCropXValue = document.getElementById('cameraCropXValue');
        this.cameraCropY = document.getElementById('cameraCropY');
        this.cameraCropYValue = document.getElementById('cameraCropYValue');
        this.cameraMirror = document.getElementById('cameraMirror');
        this.cameraXPosition = document.getElementById('cameraXPosition');
        this.cameraYPosition = document.getElementById('cameraYPosition');
        this.cameraXValue = document.getElementById('cameraXValue');
        this.cameraYValue = document.getElementById('cameraYValue');
        this.frameShape = document.getElementById('frameShape');
        this.borderStyle = document.getElementById('borderStyle');
        this.visualEffects = document.getElementById('visualEffects');
        this.autoFocus = document.getElementById('autoFocus');
        this.hoverScale = document.getElementById('hoverScale');
        this.shadowIntensity = document.getElementById('shadowIntensity'); // May be null if replaced
        this.shadowValue = document.getElementById('shadowValue'); // May be null if replaced
        
        this.cameraOverlay = document.getElementById('cameraOverlay');
        this.cameraVideo = document.getElementById('cameraVideo');
        this.toggleCamera = document.getElementById('toggleCamera');
        this.toggleMic = document.getElementById('toggleMic');
        this.dragHandle = document.getElementById('dragHandle');
    }
    
    bindEvents() {
        this.cameraPosition.addEventListener('change', () => this.updateCameraPosition());
        
        // Handle visual position selector clicks
        if (this.cameraPositionSelector) {
            this.cameraPositionSelector.addEventListener('click', (e) => {
                const positionPoint = e.target.closest('.position-point');
                if (positionPoint) {
                    const position = positionPoint.dataset.position;
                    this.setCameraPosition(position);
                }
            });
        }
        
        // Handle quick camera position selector clicks (shown when panel collapsed)
        if (this.quickCameraPositionSelector) {
            this.quickCameraPositionSelector.addEventListener('click', (e) => {
                const positionPoint = e.target.closest('.position-point');
                if (positionPoint) {
                    const position = positionPoint.dataset.position;
                    this.setCameraPosition(position);
                }
            });
        }
        
        // Match Iframe button for camera
        document.getElementById('cameraMatchIframe')?.addEventListener('click', () => {
            this.handleMatchIframe();
        });
        
        this.cameraSize.addEventListener('input', () => this.updateCameraSize());
        this.cameraZoom.addEventListener('input', () => this.updateCameraZoom());
        if (this.cameraCropX) this.cameraCropX.addEventListener('input', () => this.updateCameraCropPan());
        if (this.cameraCropY) this.cameraCropY.addEventListener('input', () => this.updateCameraCropPan());
        this.cameraMirror.addEventListener('change', () => this.updateCameraMirror());
        this.cameraXPosition.addEventListener('input', () => this.updatePrecisePosition());
        this.cameraYPosition.addEventListener('input', () => this.updatePrecisePosition());
        this.frameShape.addEventListener('change', () => this.updateFrameShape());
        this.borderStyle.addEventListener('change', () => this.updateBorderStyle());
        this.visualEffects.addEventListener('change', () => this.updateVisualEffects());
        this.autoFocus.addEventListener('change', () => this.updateAutoFocus());
        this.hoverScale.addEventListener('change', () => this.updateHoverScale());
        if (this.shadowIntensity) {
            this.shadowIntensity.addEventListener('input', () => this.updateShadowIntensity());
        }
        
        this.toggleCamera.addEventListener('click', () => this.toggleCameraVisibility());
        this.toggleMic.addEventListener('click', () => this.toggleMicrophone());
        
        // Dual camera button (for mobile - front camera overlay + back camera content)
        this.dualCameraBtn = document.getElementById('dualCameraToggle');
        if (this.dualCameraBtn) {
            this.dualCameraBtn.addEventListener('click', () => this.toggleDualCameraMode());
        }
        
        // Back camera video element
        this.backCameraVideo = document.getElementById('backCameraVideo');
        this.backCameraStream = null;
        this.isDualCameraMode = false;
    }
    
    /**
     * Handle Match Iframe button - show content area size info
     * Uses content-area dimensions (not iframe which may be hidden)
     */
    handleMatchIframe() {
        const contentArea = document.querySelector('.content-area');
        
        if (contentArea) {
            // Always use contentArea rect - iframe may be display:none and return 0,0
            const rect = contentArea.getBoundingClientRect();
            const width = Math.round(rect.width);
            const height = Math.round(rect.height);
            
            if (window.streamingStudio?.uiManager) {
                window.streamingStudio.uiManager.showToast(
                    `📺 Content area: ${width}×${height}px - Camera positions within this area`,
                    'info',
                    2000
                );
            }
        }
    }
    
    setCameraPosition(position) {
        // Update the hidden select element value
        this.cameraPosition.value = position;
        
        // Update visual selector active state (main and quick)
        const selectors = [this.cameraPositionSelector, this.quickCameraPositionSelector];
        selectors.forEach(selector => {
            if (selector) {
                const points = selector.querySelectorAll('.position-point');
                points.forEach(point => {
                    if (point.dataset.position === position) {
                        point.classList.add('active');
                    } else {
                        point.classList.remove('active');
                    }
                });
            }
        });
        
        // Trigger the camera position update
        this.updateCameraPosition();
    }
    
    setupCameraDragging() {
        let isDragging = false;
        
        this.cameraOverlay.addEventListener('mousedown', (e) => {
            if (!e.target.closest('.camera-controls-mini') || e.target.classList.contains('drag-handle')) {
                isDragging = true;
                this.isDraggingCamera = true;
                
                // Mark as manually positioned
                this.hasBeenManuallyPositioned = true;
                this.preventConstraintAdjustment = true;
                
                this.cameraOverlay.classList.add('dragging');
                
                const currentShape = this.frameShape.value;
                const currentBorder = this.borderStyle.value;
                const currentEffect = this.visualEffects.value;
                const currentAutoFocus = this.autoFocus.checked;
                const currentHoverScale = this.hoverScale.checked;
                const currentShadowIntensity = this.shadowIntensity ? this.shadowIntensity.value : '30';
                
                this.cameraOverlay.dataset.currentShape = currentShape;
                this.cameraOverlay.dataset.currentBorder = currentBorder;
                this.cameraOverlay.dataset.currentEffect = currentEffect;
                this.cameraOverlay.dataset.currentAutoFocus = currentAutoFocus;
                this.cameraOverlay.dataset.currentHoverScale = currentHoverScale;
                this.cameraOverlay.dataset.currentShadowIntensity = currentShadowIntensity;
                
                this.forceApplyShapeSettings(currentShape, currentBorder, currentEffect);
                
                // Ensure proper z-index during drag based on constraint setting
                if (this.recordingAreaConstraint) {
                    this.cameraOverlay.style.zIndex = '1000';
                } else {
                    this.cameraOverlay.style.zIndex = '20000';
                }
                
                e.preventDefault();
            }
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            
            // Simplified: camera center follows cursor directly
            const cameraSize = parseInt(this.cameraSize.value);
            const halfSize = cameraSize / 2;
            
            // Position camera center at cursor
            let newX = e.clientX - halfSize;
            let newY = e.clientY - halfSize;
            
            // Apply boundary constraints if enabled
            if (this.recordingAreaConstraint) {
                const constraint = this.calculateConstraintArea();
                
                // Keep camera within iframe boundaries
                newX = Math.max(constraint.constraintLeft, 
                               Math.min(newX, constraint.constraintRight - cameraSize));
                newY = Math.max(constraint.constraintTop, 
                               Math.min(newY, constraint.constraintBottom - cameraSize));
            }
            
            // Always use fixed positioning during drag
            this.cameraOverlay.style.position = 'fixed';
            this.cameraOverlay.style.left = `${newX}px`;
            this.cameraOverlay.style.top = `${newY}px`;
            this.cameraOverlay.style.right = 'auto';
            this.cameraOverlay.style.bottom = 'auto';
            
            // Record current position for X/Y bars
            this.recordedPosition.x = newX;
            this.recordedPosition.y = newY;
            this.updatePositionBarsFromRecorded();
            
            const currentShape = this.cameraOverlay.dataset.currentShape;
            const currentBorder = this.cameraOverlay.dataset.currentBorder;
            const currentEffect = this.cameraOverlay.dataset.currentEffect;
            
            this.forceApplyShapeSettings(currentShape, currentBorder, currentEffect);
        });
        
        document.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                this.isDraggingCamera = false;
                this.cameraOverlay.classList.remove('dragging');
                
                // Mark as manually positioned
                this.hasBeenManuallyPositioned = true;
                
                // Re-enable constraints after a short delay
                setTimeout(() => {
                    this.preventConstraintAdjustment = false;
                }, 500);
                
                const currentShape = this.cameraOverlay.dataset.currentShape;
                const currentBorder = this.cameraOverlay.dataset.currentBorder;
                const currentEffect = this.cameraOverlay.dataset.currentEffect;
                const currentAutoFocus = this.cameraOverlay.dataset.currentAutoFocus === 'true';
                const currentHoverScale = this.cameraOverlay.dataset.currentHoverScale === 'true';
                const currentShadowIntensity = this.cameraOverlay.dataset.currentShadowIntensity;
                
                setTimeout(() => {
                    const contentRect = this.app.contentDisplay.getBoundingClientRect();
                    const cameraRect = this.cameraOverlay.getBoundingClientRect();
                    
                    // Maintain position mode and z-index based on constraint setting
                    if (this.recordingAreaConstraint) {
                        // CONSTRAINED: Use absolute positioning within content area
                        this.cameraOverlay.style.position = 'absolute';
                        this.cameraOverlay.style.left = `${cameraRect.left - contentRect.left}px`;
                        this.cameraOverlay.style.top = `${cameraRect.top - contentRect.top}px`;
                        this.cameraOverlay.style.zIndex = '1000';
                    } else {
                        // UNCONSTRAINED: Keep fixed positioning to hover over frame borders
                        
                        // Ensure the camera stays within viewport bounds
                        const viewportWidth = window.innerWidth;
                        const viewportHeight = window.innerHeight;
                        const cameraWidth = this.cameraOverlay.offsetWidth;
                        const cameraHeight = this.cameraOverlay.offsetHeight;
                        
                        // Constrain to viewport if positioning outside
                        const safeLeft = Math.max(0, Math.min(cameraRect.left, viewportWidth - cameraWidth));
                        const safeTop = Math.max(0, Math.min(cameraRect.top, viewportHeight - cameraHeight));
                        
                        this.cameraOverlay.style.position = 'fixed !important';
                        this.cameraOverlay.style.left = `${safeLeft}px`;
                        this.cameraOverlay.style.top = `${safeTop}px`;
                        this.cameraOverlay.style.zIndex = '20000';
                        
                        // Additional enforcement to prevent disappearing
                        this.cameraOverlay.style.visibility = 'visible';
                        this.cameraOverlay.style.display = 'block';
                    }
                    
                    // Force reapply all shape settings to ensure they stick after drag
                    this.forceApplyShapeSettings(currentShape, currentBorder, currentEffect);
                    
                    // Ensure transform origin is properly set for complex shapes
                    if (['star', 'diamond', 'triangle'].includes(currentShape)) {
                        this.cameraOverlay.style.transformOrigin = 'center center';
                    }
                    
                    if (currentAutoFocus) {
                        this.cameraOverlay.classList.add('auto-focus');
                    }
                    
                    if (currentHoverScale) {
                        this.cameraOverlay.classList.add('hover-scale-enabled');
                    } else {
                        this.cameraOverlay.classList.add('hover-scale-disabled');
                    }
                    
                    const shadowClass = Math.floor(parseInt(currentShadowIntensity) / 20) * 20;
                    this.cameraOverlay.classList.add(`shadow-${shadowClass}`);
                    
                    // Update UI controls to match current settings
                    this.frameShape.value = currentShape;
                    this.borderStyle.value = currentBorder;
                    this.visualEffects.value = currentEffect;
                    this.autoFocus.checked = currentAutoFocus;
                    this.hoverScale.checked = currentHoverScale;
                    if (this.shadowIntensity) {
                        this.shadowIntensity.value = currentShadowIntensity;
                    }
                    
                    // Force a final reapplication to ensure everything sticks
                    setTimeout(() => {
                        this.forceApplyShapeSettings(currentShape, currentBorder, currentEffect);
                        // Record final position after drag complete
                        this.recordCurrentPosition();
                        
                        // Update audio visualizer position after camera drag
                        if (this.app && this.app.audioManager) {
                            this.app.audioManager.updateVisualizerPosition();
                        }
                    }, 10);
                    
                }, 50);
            }
        });
    }
    
    forceApplyShapeSettings(shape, border, effect) {
        this.cameraOverlay.classList.remove(
            'shape-circle', 'shape-rounded', 'shape-hexagon', 'shape-star', 'shape-diamond', 'shape-triangle',
            'border-none', 'border-solid', 'border-glowing', 'border-animated', 'border-neon',
            'effect-none', 'effect-blur-bg', 'effect-vignette-blur', 'effect-vintage', 'effect-sepia', 'effect-grayscale', 'effect-high-contrast'
        );
        
        if (shape && shape !== 'rectangle') {
            this.cameraOverlay.classList.add(`shape-${shape}`);
            
            if (['star', 'diamond', 'triangle'].includes(shape)) {
                // Force set properties with high priority
                this.cameraOverlay.style.setProperty('transform-origin', 'center center', 'important');
                
                if (shape === 'star') {
                    // Improved 5-pointed star with better proportions
                    this.cameraOverlay.style.setProperty('clip-path', 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)', 'important');
                } else if (shape === 'diamond') {
                    this.cameraOverlay.style.setProperty('clip-path', 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)', 'important');
                } else if (shape === 'triangle') {
                    this.cameraOverlay.style.setProperty('clip-path', 'polygon(50% 0%, 0% 100%, 100% 100%)', 'important');
                }
            } else {
                this.cameraOverlay.style.clipPath = '';
                this.cameraOverlay.style.transformOrigin = '';
            }
        } else {
            this.cameraOverlay.style.clipPath = '';
        }
        
        if (border && border !== 'none') {
            this.cameraOverlay.classList.add(`border-${border}`);
        }
        
        if (effect && effect !== 'none') {
            this.cameraOverlay.classList.add(`effect-${effect}`);
        }
        
        // Update SVG borders for special shapes after applying classes
        this.updateSpecialShapeBorders();
        
        this.cameraOverlay.offsetHeight;
    }
    
    initializeCameraSettings() {
        // Ensure camera overlay is visible initially
        this.cameraOverlay.style.display = 'block';
        this.cameraOverlay.style.position = 'fixed';
        this.cameraOverlay.style.zIndex = '999';
        
        // Reset manual positioning flags for clean initialization
        this.hasBeenManuallyPositioned = false;
        this.preventConstraintAdjustment = false;
        
        // Add small delay to ensure DOM is fully laid out
        setTimeout(() => {
            this.updateCameraSize();
            this.updateCameraPosition();
            this.updateFrameShape();
            this.updateBorderStyle();
            this.updateVisualEffects();
            if (this.shadowIntensity) {
                this.updateShadowIntensity();
            }
            
            console.log('📹 Camera initialization complete');
        }, 100);
        
        this.updateAutoFocus();
        this.updateHoverScale();
        
        // Initialize new camera features
        this.updateCameraZoom();
        this.updateCameraCropPan();
        this.updateCameraMirror();
        
        // Initialize SVG borders for special shapes
        this.updateSpecialShapeBorders();
        
        // Initialize camera border intensity
        const cameraBorderIntensity = document.getElementById('cameraBorderIntensity');
        if (cameraBorderIntensity) {
            this.updateBorderIntensity(cameraBorderIntensity.value);
        }
        
        // Record initial position first
        setTimeout(() => {
            this.recordCurrentPosition();
            
            // Initialize recording area constraint after other systems are ready
            const restrictCheckbox = document.getElementById('restrictCameraToRecording');
            if (restrictCheckbox) {
                this.recordingAreaConstraint = restrictCheckbox.checked;
                this.setRecordingAreaConstraint(restrictCheckbox.checked);
            }
            
            // Safety: Ensure camera is visible and properly positioned
            this.ensureCameraVisible();
        }, 100);
    }

    // Safety method to ensure camera is always visible
    ensureCameraVisible() {
        if (!this.cameraOverlay) return;
        
        const rect = this.cameraOverlay.getBoundingClientRect();
        
        // Check if camera is off-screen or has no dimensions
        if (rect.width === 0 || rect.height === 0 || 
            rect.left < -100 || rect.top < -100 ||
            rect.left > window.innerWidth || rect.top > window.innerHeight) {
            
            // Reset to safe position
            this.cameraOverlay.style.display = 'block';
            this.cameraOverlay.style.position = 'fixed';
            this.cameraOverlay.style.left = '20px';
            this.cameraOverlay.style.top = '20px';
            this.cameraOverlay.style.visibility = 'visible';
            this.cameraOverlay.style.opacity = '1';
            this.cameraOverlay.style.zIndex = '20000';
            
            // Reset manual positioning flag
            this.hasBeenManuallyPositioned = false;
        }
    }
    
    updatePrecisePosition() {
        if (this.isUpdatingPositionBars) return;
        
        const xOffset = parseInt(this.cameraXPosition.value) || 0; // -100 to +100
        const yOffset = parseInt(this.cameraYPosition.value) || 0; // -100 to +100
        
        // Update display values
        this.cameraXValue.textContent = `${xOffset}px`;
        this.cameraYValue.textContent = `${yOffset}px`;
        
        // Ensure recordedPosition is initialized
        if (!this.recordedPosition || (this.recordedPosition.x === undefined && this.recordedPosition.y === undefined)) {
            this.recordCurrentPosition();
        }
        
        // Apply simple offset to recorded position
        const baseX = this.recordedPosition.x || 20;
        const baseY = this.recordedPosition.y || 20;
        const newX = baseX + xOffset;
        const newY = baseY + yOffset;
        
        this.cameraOverlay.style.position = 'fixed';
        this.cameraOverlay.style.left = `${newX}px`;
        this.cameraOverlay.style.top = `${newY}px`;
        this.cameraOverlay.style.right = 'auto';
        this.cameraOverlay.style.bottom = 'auto';
    }
    
    // Simple method to update bars based on recorded position
    updatePositionBarsFromRecorded() {
        if (this.isUpdatingPositionBars) return;
        
        this.isUpdatingPositionBars = true;
        
        // Calculate offset from recorded position
        const currentX = parseFloat(this.cameraOverlay.style.left) || 0;
        const currentY = parseFloat(this.cameraOverlay.style.top) || 0;
        
        const xOffset = Math.round(currentX - this.recordedPosition.x);
        const yOffset = Math.round(currentY - this.recordedPosition.y);
        
        // Clamp to ±100px range
        const clampedX = Math.max(-100, Math.min(100, xOffset));
        const clampedY = Math.max(-100, Math.min(100, yOffset));
        
        this.cameraXPosition.value = clampedX;
        this.cameraYPosition.value = clampedY;
        this.cameraXValue.textContent = `${clampedX}px`;
        this.cameraYValue.textContent = `${clampedY}px`;
        
        this.isUpdatingPositionBars = false;
    }
    
    // Record current camera position as base reference
    recordCurrentPosition() {
        const currentX = parseFloat(this.cameraOverlay.style.left) || 0;
        const currentY = parseFloat(this.cameraOverlay.style.top) || 0;
        
        this.recordedPosition.x = currentX;
        this.recordedPosition.y = currentY;
        
        // Reset bars to 0 when recording new position
        this.cameraXPosition.value = 0;
        this.cameraYPosition.value = 0;
        this.cameraXValue.textContent = '0px';
        this.cameraYValue.textContent = '0px';
    }
    
    // Stronger method to sync position bars with actual camera position
    syncPositionBarsWithCamera() {
        if (this.isUpdatingPositionBars) return; // Prevent circular updates
        
        const iframe = document.querySelector('#contentFrame');
        const isIframeMode = iframe && iframe.style.display !== 'none';
        
        if (isIframeMode && this.cameraOverlay.style.left && this.cameraOverlay.style.top) {
            this.isUpdatingPositionBars = true;
            
            const iframeRect = iframe.getBoundingClientRect();
            const cameraRect = this.cameraOverlay.getBoundingClientRect();
            const cameraSize = parseInt(this.cameraSize.value);
            
            // Calculate iframe center
            const iframeCenterX = iframeRect.left + iframeRect.width * 0.5;
            const iframeCenterY = iframeRect.top + iframeRect.height * 0.5;
            
            // Calculate camera center
            const cameraCenterX = cameraRect.left + cameraSize * 0.5;
            const cameraCenterY = cameraRect.top + cameraSize * 0.5;
            
            // Calculate movement from iframe center
            const moveX = cameraCenterX - iframeCenterX;
            const moveY = cameraCenterY - iframeCenterY;
            
            // Calculate max movement (50% of iframe size)
            const maxMoveX = iframeRect.width * 0.5;
            const maxMoveY = iframeRect.height * 0.5;
            
            // Convert to percentage (-100% to 100% range for stronger control)
            const xPercent = maxMoveX > 0 ? Math.round((moveX / maxMoveX) * 100) : 0;
            const yPercent = maxMoveY > 0 ? Math.round((moveY / maxMoveY) * 100) : 0;
            
            // Clamp values to slider range (-50% to 150%)
            const clampedX = Math.max(-50, Math.min(150, xPercent));
            const clampedY = Math.max(-50, Math.min(150, yPercent));
            
            // Update sliders and display values
            this.cameraXPosition.value = clampedX;
            this.cameraYPosition.value = clampedY;
            this.cameraXValue.textContent = `${clampedX}%`;
            this.cameraYValue.textContent = `${clampedY}%`;
            
            this.isUpdatingPositionBars = false;
        }
    }
    
    // Safety method to disable precise positioning if conflicts occur
    disablePrecisePositioning() {
        console.log('Disabling precise positioning due to conflicts...');
        
        // Hide the position controls
        const preciseControls = document.querySelector('.precise-position-controls');
        if (preciseControls) {
            preciseControls.style.display = 'none';
        }
        
        // Remove event listeners
        if (this.cameraXPosition) {
            this.cameraXPosition.removeEventListener('input', () => this.updatePrecisePosition());
        }
        if (this.cameraYPosition) {
            this.cameraYPosition.removeEventListener('input', () => this.updatePrecisePosition());
        }
        
        // Reset camera to preset positioning only
        this.updateCameraPosition();
        
        console.log('Precise positioning disabled. Using preset positions only.');
    }
    
    // Method to check system health and auto-disable if needed
    checkSystemHealth() {
        try {
            const iframe = document.querySelector('#contentFrame');
            if (!iframe || !this.cameraXPosition || !this.cameraYPosition) {
                this.disablePrecisePositioning();
                return false;
            }
            return true;
        } catch (error) {
            console.error('Position system error:', error);
            this.disablePrecisePositioning();
            return false;
        }
    }
    
    updateFrameShape() {
        // Store current position before shape change
        const currentLeft = this.cameraOverlay.style.left;
        const currentTop = this.cameraOverlay.style.top;
        const currentPosition = this.cameraOverlay.style.position;
        
        const shape = this.frameShape.value;
        this.forceApplyShapeSettings(shape, this.borderStyle.value, this.visualEffects.value);
        this.updateCameraSize();
        
        // Restore position after shape change - respect constraint setting
        if (currentLeft && currentTop) {
            this.cameraOverlay.style.position = 'fixed'; // Always use fixed for dragged positions
            this.cameraOverlay.style.left = currentLeft;
            this.cameraOverlay.style.top = currentTop;
            // Set appropriate z-index based on constraint
            // Keep camera below control panel (1000-1001) but above iframe content
            this.cameraOverlay.style.zIndex = '999';
        }
    }
    
    updateBorderStyle() {
        // Store current position before border change
        const currentLeft = this.cameraOverlay.style.left;
        const currentTop = this.cameraOverlay.style.top;
        const currentPosition = this.cameraOverlay.style.position;
        
        const border = this.borderStyle.value;
        this.forceApplyShapeSettings(this.frameShape.value, border, this.visualEffects.value);
        
        // Restore position after border change - respect constraint setting
        if (currentLeft && currentTop) {
            this.cameraOverlay.style.position = 'fixed'; // Always use fixed for dragged positions
            this.cameraOverlay.style.left = currentLeft;
            this.cameraOverlay.style.top = currentTop;
            // Set appropriate z-index based on constraint
            // Keep camera below control panel (1000-1001) but above iframe content
            this.cameraOverlay.style.zIndex = '999';
        }
    }
    
    updateVisualEffects() {
        // Store current position before effect change
        const currentLeft = this.cameraOverlay.style.left;
        const currentTop = this.cameraOverlay.style.top;
        const currentPosition = this.cameraOverlay.style.position;
        
        const effect = this.visualEffects.value;
        this.forceApplyShapeSettings(this.frameShape.value, this.borderStyle.value, effect);
        
        // Restore position after effect change - respect constraint setting
        if (currentLeft && currentTop) {
            this.cameraOverlay.style.position = 'fixed'; // Always use fixed for dragged positions
            this.cameraOverlay.style.left = currentLeft;
            this.cameraOverlay.style.top = currentTop;
            // Set appropriate z-index based on constraint
            // Keep camera below control panel (1000-1001) but above iframe content
            this.cameraOverlay.style.zIndex = '999';
        }
    }
    
    updateAutoFocus() {
        if (this.autoFocus.checked) {
            this.cameraOverlay.classList.add('auto-focus');
        } else {
            this.cameraOverlay.classList.remove('auto-focus');
        }
    }
    
    updateHoverScale() {
        this.cameraOverlay.classList.remove('hover-scale-enabled', 'hover-scale-disabled');
        if (this.hoverScale.checked) {
            this.cameraOverlay.classList.add('hover-scale-enabled');
        } else {
            this.cameraOverlay.classList.add('hover-scale-disabled');
        }
    }
    
    updateShadowIntensity() {
        if (!this.shadowIntensity || !this.shadowValue) return;
        
        const intensity = parseInt(this.shadowIntensity.value);
        this.shadowValue.textContent = `${intensity}%`;
        
        this.cameraOverlay.classList.remove('shadow-0', 'shadow-20', 'shadow-40', 'shadow-60', 'shadow-80', 'shadow-100');
        
        const shadowClass = Math.floor(intensity / 20) * 20;
        this.cameraOverlay.classList.add(`shadow-${shadowClass}`);
    }
    
    updateCameraZoom() {
        const zoomValue = parseInt(this.cameraZoom.value);
        this.cameraZoomValue.textContent = `${zoomValue}%`;
        
        // Apply combined transform including pan
        this.applyVideoTransform();
    }
    
    updateCameraCropPan() {
        const cropX = this.cameraCropX ? parseInt(this.cameraCropX.value) : 0;
        const cropY = this.cameraCropY ? parseInt(this.cameraCropY.value) : 0;
        
        if (this.cameraCropXValue) this.cameraCropXValue.textContent = `${cropX}%`;
        if (this.cameraCropYValue) this.cameraCropYValue.textContent = `${cropY}%`;
        
        // Apply combined transform
        this.applyVideoTransform();
    }
    
    applyVideoTransform() {
        // Get all transform values
        const currentZoom = parseInt(this.cameraZoom.value) / 100;
        const isMirrored = this.cameraMirror.checked;
        const cropX = this.cameraCropX ? parseInt(this.cameraCropX.value) : 0;
        const cropY = this.cameraCropY ? parseInt(this.cameraCropY.value) : 0;
        
        // Calculate pan offset - works at any zoom level
        // Pan range: -50% to +50% of video size
        const panX = (cropX / 50) * 30; // Max 30px pan
        const panY = (cropY / 50) * 30;
        
        // Apply combined transform: scale + mirror + translate
        const mirrorTransform = isMirrored ? 'scaleX(-1)' : '';
        this.cameraVideo.style.transform = `scale(${currentZoom}) ${mirrorTransform} translate(${panX}px, ${panY}px)`;
        this.cameraVideo.style.transformOrigin = 'center center';
    }
    
    updateCameraMirror() {
        // Apply combined transform using shared method
        this.applyVideoTransform();
    }
    
    calculateConstraintArea() {
        // Calculate constraint area for camera positioning and dragging
        const iframe = document.querySelector('#contentFrame');
        const isIframeMode = iframe && iframe.style.display !== 'none' && iframe.offsetWidth > 0;
        const isMobile = window.innerWidth <= 610 || window.innerHeight < 600;
        
        let boundaryRect;
        if (isIframeMode) {
            boundaryRect = iframe.getBoundingClientRect();
        } else {
            // Use content area bounds instead of contentDisplay for better positioning
            const contentArea = document.querySelector('.content-area');
            if (contentArea) {
                boundaryRect = contentArea.getBoundingClientRect();
            } else {
                // Fallback to contentDisplay
                boundaryRect = this.app.contentDisplay.getBoundingClientRect();
            }
        }
        
        // Safety check - if boundaryRect is invalid, use content area fallback
        if (!boundaryRect || boundaryRect.width === 0 || boundaryRect.height === 0) {
            // Normal during initialization - silently use fallback
            const contentArea = document.querySelector('.content-area');
            if (contentArea) {
                const contentRect = contentArea.getBoundingClientRect();
                if (contentRect.width > 0 && contentRect.height > 0) {
                    boundaryRect = contentRect;
                } else {
                    // Content area not ready, use calculated viewport bounds
                    if (isMobile) {
                        // Mobile: full width, leave space for bottom bar
                        boundaryRect = {
                            top: 0,
                            left: 0,
                            right: window.innerWidth,
                            bottom: window.innerHeight - 60,
                            width: window.innerWidth,
                            height: window.innerHeight - 60
                        };
                    } else {
                        // Desktop: leave space for control panel
                        boundaryRect = {
                            top: 20,
                            left: 20,
                            right: window.innerWidth - 400,
                            bottom: window.innerHeight - 20,
                            width: window.innerWidth - 420,
                            height: window.innerHeight - 40
                        };
                    }
                }
            } else {
                // Last resort - calculate from viewport
                if (isMobile) {
                    boundaryRect = {
                        top: 0,
                        left: 0,
                        right: window.innerWidth,
                        bottom: window.innerHeight - 60,
                        width: window.innerWidth,
                        height: window.innerHeight - 60
                    };
                } else {
                    boundaryRect = {
                        top: 20,
                        left: 20,
                        right: window.innerWidth - 400,
                        bottom: window.innerHeight - 20,
                        width: window.innerWidth - 420,
                        height: window.innerHeight - 40
                    };
                }
            }
        }
        
        // When constraint is enabled, use full iframe borders instead of 50% center area
        if (this.recordingAreaConstraint) {
            // Full iframe border constraint
            const maxAreaWidth = boundaryRect.width;
            const maxAreaHeight = boundaryRect.height;
            const constraintLeft = boundaryRect.left;
            const constraintTop = boundaryRect.top;
            const constraintRight = boundaryRect.right;
            const constraintBottom = boundaryRect.bottom;
            
            return {
                isIframeMode,
                boundaryRect,
                maxAreaWidth,
                maxAreaHeight,
                constraintLeft,
                constraintTop,
                constraintRight,
                constraintBottom
            };
        } else {
            // No constraint - allow full viewport positioning
            const maxAreaWidth = boundaryRect.width;
            const maxAreaHeight = boundaryRect.height;
            
            return {
                isIframeMode,
                boundaryRect,
                maxAreaWidth,
                maxAreaHeight,
                constraintLeft: boundaryRect.left,
                constraintTop: boundaryRect.top,
                constraintRight: boundaryRect.right,
                constraintBottom: boundaryRect.bottom
            };
        }
    }
    
    setCameraPosition(position) {
        // Reset manual positioning flag when user explicitly selects a position
        this.hasBeenManuallyPositioned = false;
        this.preventConstraintAdjustment = false; // Allow constraints for preset positions
        
        // Update the hidden select element value
        this.cameraPosition.value = position;
        
        // Update visual selector active state (main and quick)
        const selectors = [this.cameraPositionSelector, this.quickCameraPositionSelector];
        selectors.forEach(selector => {
            if (selector) {
                const points = selector.querySelectorAll('.position-point');
                points.forEach(point => {
                    if (point.dataset.position === position) {
                        point.classList.add('active');
                    } else {
                        point.classList.remove('active');
                    }
                });
            }
        });
        
        // Trigger the camera position update
        this.updateCameraPosition();
    }
    
    updateCameraPosition() {
        // Don't override manually positioned camera unless explicitly requested
        if (this.hasBeenManuallyPositioned && !this.isDraggingCamera) {
            return;
        }
        
        const position = this.cameraPosition.value;
        const overlay = this.cameraOverlay;
        
        // Store current shape and complex shape styling
        const currentShape = this.frameShape.value;
        const isComplexShape = ['star', 'diamond', 'triangle'].includes(currentShape);
        const currentClipPath = overlay.style.clipPath;
        const currentTransformOrigin = overlay.style.transformOrigin;
        
        // Reset positioning (but preserve complex shape styling)
        overlay.style.left = '';
        overlay.style.right = '';
        overlay.style.top = '';
        overlay.style.bottom = '';
        
        // Only reset transform for non-complex shapes to avoid breaking clip-path shapes
        if (!isComplexShape) {
            overlay.style.transform = '';
        }
        
        // Check if we're in iframe mode (content frame visible)
        const iframe = document.querySelector('#contentFrame');
        const isIframeMode = iframe && iframe.style.display !== 'none';
        
        const constraint = this.calculateConstraintArea();
        
        if (constraint.isIframeMode && this.recordingAreaConstraint) {
            // Position relative to iframe border limits (when constrained)
            overlay.style.position = 'fixed';
            const overlaySize = parseInt(this.cameraSize.value);
            const margin = 10;
            
            switch (position) {
                case 'top-left':
                    overlay.style.top = (constraint.constraintTop + margin) + 'px';
                    overlay.style.left = (constraint.constraintLeft + margin) + 'px';
                    break;
                case 'top-center':
                    overlay.style.top = (constraint.constraintTop + margin) + 'px';
                    overlay.style.left = (constraint.constraintLeft + (constraint.maxAreaWidth - overlaySize) / 2) + 'px';
                    break;
                case 'top-right':
                    overlay.style.top = (constraint.constraintTop + margin) + 'px';
                    overlay.style.left = (constraint.constraintRight - overlaySize - margin) + 'px';
                    break;
                case 'middle-left':
                    overlay.style.top = (constraint.constraintTop + (constraint.maxAreaHeight - overlaySize) / 2) + 'px';
                    overlay.style.left = (constraint.constraintLeft + margin) + 'px';
                    break;
                case 'center':
                    overlay.style.top = (constraint.constraintTop + (constraint.maxAreaHeight - overlaySize) / 2) + 'px';
                    overlay.style.left = (constraint.constraintLeft + (constraint.maxAreaWidth - overlaySize) / 2) + 'px';
                    break;
                case 'middle-right':
                    overlay.style.top = (constraint.constraintTop + (constraint.maxAreaHeight - overlaySize) / 2) + 'px';
                    overlay.style.left = (constraint.constraintRight - overlaySize - margin) + 'px';
                    break;
                case 'bottom-left':
                    overlay.style.top = (constraint.constraintBottom - overlaySize - margin) + 'px';
                    overlay.style.left = (constraint.constraintLeft + margin) + 'px';
                    break;
                case 'bottom-center':
                    overlay.style.top = (constraint.constraintBottom - overlaySize - margin) + 'px';
                    overlay.style.left = (constraint.constraintLeft + (constraint.maxAreaWidth - overlaySize) / 2) + 'px';
                    break;
                case 'bottom-right':
                    overlay.style.top = (constraint.constraintBottom - overlaySize - margin) + 'px';
                    overlay.style.left = (constraint.constraintRight - overlaySize - margin) + 'px';
                    break;
            }
        } else if (constraint.isIframeMode && !this.recordingAreaConstraint) {
            // Free positioning - can hover over frame borders with high z-index
            overlay.style.position = 'fixed';
            overlay.style.zIndex = '20000'; // High z-index for hover-over-frame behavior
            const overlaySize = parseInt(this.cameraSize.value);
            const margin = 10;
            
            switch (position) {
                case 'top-left':
                    overlay.style.top = (constraint.boundaryRect.top + margin) + 'px';
                    overlay.style.left = (constraint.boundaryRect.left + margin) + 'px';
                    break;
                case 'top-center':
                    overlay.style.top = (constraint.boundaryRect.top + margin) + 'px';
                    overlay.style.left = (constraint.boundaryRect.left + (constraint.boundaryRect.width - overlaySize) / 2) + 'px';
                    break;
                case 'top-right':
                    overlay.style.top = (constraint.boundaryRect.top + margin) + 'px';
                    overlay.style.left = (constraint.boundaryRect.right - overlaySize - margin) + 'px';
                    break;
                case 'middle-left':
                    overlay.style.top = (constraint.boundaryRect.top + (constraint.boundaryRect.height - overlaySize) / 2) + 'px';
                    overlay.style.left = (constraint.boundaryRect.left + margin) + 'px';
                    break;
                case 'center':
                    overlay.style.top = (constraint.boundaryRect.top + (constraint.boundaryRect.height - overlaySize) / 2) + 'px';
                    overlay.style.left = (constraint.boundaryRect.left + (constraint.boundaryRect.width - overlaySize) / 2) + 'px';
                    break;
                case 'middle-right':
                    overlay.style.top = (constraint.boundaryRect.top + (constraint.boundaryRect.height - overlaySize) / 2) + 'px';
                    overlay.style.left = (constraint.boundaryRect.right - overlaySize - margin) + 'px';
                    break;
                case 'bottom-left':
                    overlay.style.top = (constraint.boundaryRect.bottom - overlaySize - margin) + 'px';
                    overlay.style.left = (constraint.boundaryRect.left + margin) + 'px';
                    break;
                case 'bottom-center':
                    overlay.style.top = (constraint.boundaryRect.bottom - overlaySize - margin) + 'px';
                    overlay.style.left = (constraint.boundaryRect.left + (constraint.boundaryRect.width - overlaySize) / 2) + 'px';
                    break;
                case 'bottom-right':
                    overlay.style.top = (constraint.boundaryRect.bottom - overlaySize - margin) + 'px';
                    overlay.style.left = (constraint.boundaryRect.right - overlaySize - margin) + 'px';
                    break;
            }
        } else {
            // Normal positioning for full screen mode - use fixed positioning relative to content area
            overlay.style.position = 'fixed';
            
            // Get content area bounds for proper positioning
            const contentArea = document.querySelector('.content-area');
            const contentRect = contentArea ? contentArea.getBoundingClientRect() : { top: 20, left: 20, right: window.innerWidth - 400, bottom: window.innerHeight - 20, width: window.innerWidth - 420, height: window.innerHeight - 40 };
            
            const overlaySize = parseInt(this.cameraSize.value);
            const margin = 20;
            
            switch (position) {
                case 'top-left':
                    overlay.style.top = (contentRect.top + margin) + 'px';
                    overlay.style.left = (contentRect.left + margin) + 'px';
                    break;
                case 'top-center':
                    overlay.style.top = (contentRect.top + margin) + 'px';
                    overlay.style.left = (contentRect.left + (contentRect.width - overlaySize) / 2) + 'px';
                    break;
                case 'top-right':
                    overlay.style.top = (contentRect.top + margin) + 'px';
                    overlay.style.left = (contentRect.right - overlaySize - margin) + 'px';
                    break;
                case 'middle-left':
                    overlay.style.top = (contentRect.top + (contentRect.height - overlaySize) / 2) + 'px';
                    overlay.style.left = (contentRect.left + margin) + 'px';
                    break;
                case 'center':
                    overlay.style.top = (contentRect.top + (contentRect.height - overlaySize) / 2) + 'px';
                    overlay.style.left = (contentRect.left + (contentRect.width - overlaySize) / 2) + 'px';
                    break;
                case 'middle-right':
                    overlay.style.top = (contentRect.top + (contentRect.height - overlaySize) / 2) + 'px';
                    overlay.style.left = (contentRect.right - overlaySize - margin) + 'px';
                    break;
                case 'bottom-left':
                    overlay.style.top = (contentRect.bottom - overlaySize - margin) + 'px';
                    overlay.style.left = (contentRect.left + margin) + 'px';
                    break;
                case 'bottom-center':
                    overlay.style.top = (contentRect.bottom - overlaySize - margin) + 'px';
                    overlay.style.left = (contentRect.left + (contentRect.width - overlaySize) / 2) + 'px';
                    break;
                case 'bottom-right':
                    overlay.style.top = (contentRect.bottom - overlaySize - margin) + 'px';
                    overlay.style.left = (contentRect.right - overlaySize - margin) + 'px';
                    break;
            }
        }
        
        // Restore complex shape properties if they were set
        if (isComplexShape) {
            if (currentClipPath) {
                overlay.style.clipPath = currentClipPath;
            }
            if (currentTransformOrigin) {
                overlay.style.transformOrigin = currentTransformOrigin;
            }
            
            // Force reapply shape settings to ensure they stick
            const currentBorder = this.borderStyle.value;
            const currentEffect = this.visualEffects.value;
            setTimeout(() => {
                this.forceApplyShapeSettings(currentShape, currentBorder, currentEffect);
            }, 10);
        }
        
        // Update audio visualizer position to avoid conflicts
        if (this.app && this.app.audioManager) {
            this.app.audioManager.updateVisualizerPosition();
        }
        
        // Record preset position and reset offset bars
        setTimeout(() => {
            this.recordCurrentPosition();
        }, 50);
    }
    
    updateCameraSize() {
        // Store current position before size change
        const currentLeft = this.cameraOverlay.style.left;
        const currentTop = this.cameraOverlay.style.top;
        const currentPosition = this.cameraOverlay.style.position;
        const hasDraggedPosition = currentLeft && currentTop && (currentLeft !== '' && currentTop !== '');
        
        const size = parseInt(this.cameraSize.value);
        const shape = this.frameShape.value;
        
        if (shape === 'circle' || shape === 'diamond' || shape === 'triangle') {
            this.cameraOverlay.style.width = `${size}px`;
            this.cameraOverlay.style.height = `${size}px`;
        } else {
            const aspectRatio = 4 / 3;
            this.cameraOverlay.style.width = `${size}px`;
            this.cameraOverlay.style.height = `${size / aspectRatio}px`;
        }
        
        this.cameraSizeValue.textContent = `${size}px`;
        
        // Only update position if camera hasn't been manually dragged
        if (!hasDraggedPosition && !this.hasBeenManuallyPositioned) {
            this.updateCameraPosition();
        } else {
            // Restore the dragged position - respect constraint setting
            this.cameraOverlay.style.position = 'fixed'; // Always use fixed for dragged positions
            this.cameraOverlay.style.left = currentLeft;
            this.cameraOverlay.style.top = currentTop;
            // Set appropriate z-index based on constraint
            // Keep camera below control panel (1000-1001) but above iframe content
            this.cameraOverlay.style.zIndex = '999';
        }
        
        // Update audio visualizer position after size change
        if (this.app && this.app.audioManager) {
            this.app.audioManager.updateVisualizerPosition();
        }
    }
    
    async toggleCameraStream() {
        if (!this.mediaStream) {
            try {
                this.mediaStream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        width: { ideal: 1280 },
                        height: { ideal: 720 },
                        facingMode: 'user'
                    },
                    audio: true
                });
                
                this.cameraVideo.srcObject = this.mediaStream;
                this.cameraOverlay.style.display = 'block';
                // Update button - check if mobile mode for icon-only display
                const isMobile = document.body.classList.contains('mobile-mode-enabled');
                if (isMobile) {
                    this.app.cameraBtn.innerHTML = '<i class="fas fa-video-slash"></i>';
                } else {
                    this.app.cameraBtn.textContent = '⏹ Stop Camera';
                }
                this.app.cameraBtn.classList.add('active');
                this.app.updateStatus('Camera Active', 'recording');
                
                this.app.audioManager.setupAudioVisualization(this.mediaStream);
                
                // Update audio visualizer position to avoid conflicts
                if (this.app && this.app.audioManager) {
                    this.app.audioManager.updateVisualizerPosition();
                }
                
            } catch (error) {
                console.error('Error accessing camera:', error);
                this.app.updateStatus('Camera Error', 'error');
                alert('Could not access camera. Please check permissions.');
            }
        } else {
            this.stopCameraStream();
        }
    }
    
    stopCameraStream() {
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach(track => track.stop());
            this.mediaStream = null;
            this.cameraVideo.srcObject = null;
            this.cameraOverlay.style.display = 'none';
            // Update button - check if mobile mode for icon-only display
            const isMobile = document.body.classList.contains('mobile-mode-enabled');
            if (isMobile) {
                this.app.cameraBtn.innerHTML = '<i class="fas fa-video"></i>';
            } else {
                this.app.cameraBtn.textContent = '📹 Start Camera';
            }
            this.app.cameraBtn.classList.remove('active');
            this.app.updateStatus('Ready', 'ready');
        }
        
        this.app.audioManager.cleanup();
        
        // Update audio visualizer position when camera is hidden
        if (this.app && this.app.audioManager) {
            this.app.audioManager.updateVisualizerPosition();
        }
    }
    
    toggleCameraVisibility() {
        const isVisible = this.cameraOverlay.style.display !== 'none';
        this.cameraOverlay.style.display = isVisible ? 'none' : 'block';
        this.toggleCamera.innerHTML = isVisible ? 
            '<i class="fas fa-video-slash"></i>' : 
            '<i class="fas fa-video"></i>';
    }
    
    toggleMicrophone() {
        if (this.mediaStream) {
            const audioTrack = this.mediaStream.getAudioTracks()[0];
            if (audioTrack) {
                audioTrack.enabled = !audioTrack.enabled;
                this.app.micBtn.classList.toggle('active', audioTrack.enabled);
                this.toggleMic.innerHTML = audioTrack.enabled ? 
                    '<i class="fas fa-microphone"></i>' : 
                    '<i class="fas fa-microphone-slash"></i>';
                
                this.app.audioManager.toggleVisualization(audioTrack.enabled);
            }
        }
    }
    
    /**
     * Toggle dual camera mode - front camera in overlay + back camera in content area
     * This is a mobile feature for filming content while showing presenter face
     */
    async toggleDualCameraMode() {
        if (this.isDualCameraMode) {
            // Turn OFF dual camera mode
            this.stopDualCameraMode();
        } else {
            // Turn ON dual camera mode
            await this.startDualCameraMode();
        }
    }
    
    /**
     * Start dual camera mode - activate both front and back cameras
     */
    async startDualCameraMode() {
        try {
            // Ensure front camera is active in overlay
            if (!this.mediaStream) {
                await this.toggleCameraStream();
            }
            
            // Start back camera stream
            this.backCameraStream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                    facingMode: 'environment' // Back camera
                },
                audio: false // Audio comes from front camera
            });
            
            // Show back camera video in content area
            if (this.backCameraVideo) {
                this.backCameraVideo.srcObject = this.backCameraStream;
                this.backCameraVideo.style.display = 'block';
                
                // Hide welcome screen and iframe
                const welcomeScreen = document.querySelector('.welcome-screen');
                const iframe = document.getElementById('contentFrame');
                if (welcomeScreen) welcomeScreen.style.display = 'none';
                if (iframe) iframe.style.display = 'none';
            }
            
            this.isDualCameraMode = true;
            
            // Update button state
            if (this.dualCameraBtn) {
                this.dualCameraBtn.classList.add('active');
                this.dualCameraBtn.innerHTML = '<i class="fas fa-video-slash"></i>';
                this.dualCameraBtn.title = 'Stop Dual Camera Mode';
            }
            
            // Add class to body for CSS styling
            document.body.classList.add('dual-camera-mode');
            
            // Toast notification
            if (window.streamingStudio?.uiManager) {
                window.streamingStudio.uiManager.showToast(
                    '📹 Dual Camera Mode: Front (overlay) + Back (content)',
                    'success',
                    2500
                );
            }
            
            console.log('📹 Dual camera mode started');
            
        } catch (error) {
            console.error('Error starting dual camera mode:', error);
            
            if (window.streamingStudio?.uiManager) {
                window.streamingStudio.uiManager.showToast(
                    '❌ Could not start back camera - device may not support dual cameras',
                    'error',
                    3000
                );
            }
        }
    }
    
    /**
     * Stop dual camera mode - turn off back camera
     */
    stopDualCameraMode() {
        // Stop back camera stream
        if (this.backCameraStream) {
            this.backCameraStream.getTracks().forEach(track => track.stop());
            this.backCameraStream = null;
        }
        
        // Hide back camera video
        if (this.backCameraVideo) {
            this.backCameraVideo.srcObject = null;
            this.backCameraVideo.style.display = 'none';
        }
        
        // Show welcome screen again (or iframe if it was loaded)
        const welcomeScreen = document.querySelector('.welcome-screen');
        const iframe = document.getElementById('contentFrame');
        if (welcomeScreen && (!iframe || iframe.style.display === 'none')) {
            welcomeScreen.style.display = 'flex';
        }
        
        this.isDualCameraMode = false;
        
        // Update button state
        if (this.dualCameraBtn) {
            this.dualCameraBtn.classList.remove('active');
            this.dualCameraBtn.innerHTML = '<i class="fas fa-clone"></i>';
            this.dualCameraBtn.title = 'Dual Camera Mode (Front + Back)';
        }
        
        // Remove body class
        document.body.classList.remove('dual-camera-mode');
        
        // Toast notification
        if (window.streamingStudio?.uiManager) {
            window.streamingStudio.uiManager.showToast(
                '📹 Dual Camera Mode stopped',
                'info',
                1500
            );
        }
        
        console.log('📹 Dual camera mode stopped');
    }
    
    /**
     * Get back camera stream for recording (if dual mode is active)
     */
    getBackCameraStream() {
        return this.backCameraStream;
    }

    getCameraOverlayPosition() {
        const rect = this.cameraOverlay.getBoundingClientRect();
        const contentRect = this.app.contentDisplay.getBoundingClientRect();
        
        return {
            x: rect.left - contentRect.left,
            y: rect.top - contentRect.top,
            width: rect.width,
            height: rect.height
        };
    }
    
    getActiveEffects() {
        return {
            shape: this.frameShape.value,
            border: this.borderStyle.value,
            visualEffect: this.visualEffects.value,
            autoFocus: this.autoFocus.checked,
            hoverScale: this.hoverScale.checked,
            shadowIntensity: this.shadowIntensity ? parseInt(this.shadowIntensity.value) : 30
        };
    }
    
    updateBorderIntensity(intensity) {
        if (!this.cameraOverlay) return;
        
        const normalizedIntensity = (intensity / 100) * 1.5; // Convert 0-100 to 0-1.5 for higher sensitivity
        
        // Set CSS custom properties to control border intensity
        this.cameraOverlay.style.setProperty('--border-intensity', normalizedIntensity);
        this.cameraOverlay.style.setProperty('--border-opacity', Math.max(0.1, normalizedIntensity));
        this.cameraOverlay.style.setProperty('--glow-intensity', normalizedIntensity * 15); // 0-22.5px glow
        this.cameraOverlay.style.setProperty('--border-width', Math.max(1, normalizedIntensity * 4) + 'px'); // 1-6px
        
        // Store the intensity value for persistence
        this.cameraOverlay.dataset.borderIntensity = intensity;
        
        // Update SVG borders for special shapes
        this.updateSpecialShapeBorders();
    }
    
    updateBorderColor(color) {
        if (!this.cameraOverlay) return;
        
        // Convert hex to RGB for CSS rgba()
        const hexToRgb = (hex) => {
            const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
            return result ? {
                r: parseInt(result[1], 16),
                g: parseInt(result[2], 16),
                b: parseInt(result[3], 16)
            } : null;
        };
        
        const rgb = hexToRgb(color);
        if (rgb) {
            // Set CSS custom properties for border color
            this.cameraOverlay.style.setProperty('--border-color', color);
            this.cameraOverlay.style.setProperty('--border-color-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
            
            // Store the color value for persistence
            this.cameraOverlay.dataset.borderColor = color;
            
            // Update SVG borders for special shapes with new color
            this.updateSpecialShapeBorders();
        }
    }
    
    updateSpecialShapeBorders() {
        const currentShape = this.frameShape.value;
        const currentBorder = this.borderStyle.value;
        const intensity = parseInt(this.cameraOverlay.dataset.borderIntensity || 30);
        
        // Only update if we have a special shape with a border
        if (!['star', 'diamond', 'triangle'].includes(currentShape) || currentBorder === 'none') {
            // Clear the border if no special shape or no border
            this.cameraOverlay.style.setProperty('--dynamic-svg-border', 'none');
            return;
        }
        
        // Calculate dynamic border properties from intensity (0-100 scale)
        const normalizedIntensity = intensity / 100;
        const strokeWidth = Math.max(2, normalizedIntensity * 6); // 2-6px stroke width
        const opacity = Math.max(0.4, Math.min(1, normalizedIntensity * 1.5)); // 0.4-1.0 opacity
        
        // Use user-selected border color from dataset, fallback to defaults per style
        const userColor = this.cameraOverlay.dataset.borderColor;
        const defaultColors = {
            solid: '#667eea',
            glowing: '#667eea', 
            animated: '#764ba2',
            neon: '#00ff88'
        };
        
        // Priority: user color > default for border type
        const strokeColor = userColor || defaultColors[currentBorder] || defaultColors.solid;
        const strokeColorEncoded = encodeURIComponent(strokeColor);
        
        // Inset amount - half stroke width in percentage (stroke is drawn centered)
        // We need to move points INWARD so outer edge of stroke aligns with shape edge
        const inset = (strokeWidth / 2) * 0.5; // Scale factor for percentage coordinates
        
        // Shape path definitions - INSET from edges so stroke outer edge matches clip-path
        let svgPath;
        if (currentShape === 'triangle') {
            // Original: 50,0 0,100 100,100
            // Inset: move top point down, bottom points up and inward
            svgPath = `50,${inset * 2} ${inset * 2},${100 - inset} ${100 - inset * 2},${100 - inset}`;
        } else if (currentShape === 'diamond') {
            // Original: 50,0 100,50 50,100 0,50
            // Inset: move each point inward
            svgPath = `50,${inset * 2} ${100 - inset * 2},50 50,${100 - inset * 2} ${inset * 2},50`;
        } else if (currentShape === 'star') {
            // Star is more complex - use simpler inset
            const i = inset;
            svgPath = `50,${i} ${61-i*0.3},${35+i*0.5} ${98-i},${35+i*0.3} ${68-i*0.5},${57+i*0.3} ${79-i*0.5},${91-i} 50,${70-i*0.3} ${21+i*0.5},${91-i} ${32+i*0.5},${57+i*0.3} ${2+i},${35+i*0.3} ${39+i*0.3},${35+i*0.5}`;
        }
        
        if (!svgPath) return;
        
        // Generate SVG with viewBox exactly 0 0 100 100 to match clip-path percentages
        const svgBorder = `url("data:image/svg+xml,%3Csvg viewBox='0 0 100 100' preserveAspectRatio='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpolygon points='${svgPath}' fill='none' stroke='${strokeColorEncoded}' stroke-width='${strokeWidth}' stroke-opacity='${opacity}' stroke-linejoin='round'/%3E%3C/svg%3E")`;
        
        // Apply to the ::before pseudo-element via CSS custom property
        this.cameraOverlay.style.setProperty('--dynamic-svg-border', svgBorder);
    }
    
    handleResize() {
        if (this.cameraOverlay.style.position === 'absolute') {
            this.updateCameraPosition();
        }
    }
    
    handleIframeSizeChange() {
        // Called when iframe size is manually changed via controls
        const iframe = document.querySelector('#contentFrame');
        if (!iframe || iframe.style.display === 'none') return;
        
        // Update stored iframe size
        const rect = iframe.getBoundingClientRect();
        this.lastIframeSize = {
            width: rect.width,
            height: rect.height
        };
        
        // Update camera position if needed
        const isIframeMode = iframe.style.display !== 'none';
        if (isIframeMode && this.cameraOverlay.style.left && this.cameraOverlay.style.top) {
            // Reapply current position with new iframe dimensions
            setTimeout(() => {
                this.updatePrecisePosition();
                this.updatePositionBarsFromRecorded();
            }, 50);
        }
    }

    // Toggle recording area constraint for camera positioning
    setRecordingAreaConstraint(enabled) {
        this.recordingAreaConstraint = enabled;
        
        if (enabled) {
            // CONSTRAINED: Normal z-index, stays within recording area
            this.cameraOverlay.style.zIndex = '1000';
            
            // Apply constraint to current position if camera is visible
            if (this.cameraOverlay.style.display !== 'none') {
                this.applyConstraintToCurrentPosition();
            }
            
            // Brief visual feedback for constraint enabled
            this.cameraOverlay.style.boxShadow = '0 0 20px rgba(255, 193, 7, 0.8)';
            setTimeout(() => {
                this.cameraOverlay.style.boxShadow = '';
            }, 1000);
        } else {
            // UNCONSTRAINED: Highest z-index to hover OVER all frame borders and UI elements
            this.cameraOverlay.style.zIndex = '20000';
            
            // Brief visual feedback for unconstrained mode
            this.cameraOverlay.style.boxShadow = '0 0 30px rgba(0, 255, 0, 0.8)';
            setTimeout(() => {
                this.cameraOverlay.style.boxShadow = '';
            }, 1000);
        }
    }

    // Apply current constraint to camera position
    applyConstraintToCurrentPosition() {
        if (!this.recordingAreaConstraint) return;
        if (!this.cameraOverlay) return; // Safety check
        
        const constraint = this.calculateConstraintArea();
        if (!constraint) return;
        
        const currentRect = this.cameraOverlay.getBoundingClientRect();
        let newX = currentRect.left;
        let newY = currentRect.top;
        
        // Apply 50% constraint if enabled
        if (newX < constraint.constraintLeft) newX = constraint.constraintLeft;
        if (newY < constraint.constraintTop) newY = constraint.constraintTop;
        if (newX + currentRect.width > constraint.constraintRight) {
            newX = constraint.constraintRight - currentRect.width;
        }
        if (newY + currentRect.height > constraint.constraintBottom) {
            newY = constraint.constraintBottom - currentRect.height;
        }
        
        // Update position if changed
        if (newX !== currentRect.left || newY !== currentRect.top) {
            this.cameraOverlay.style.left = newX + 'px';
            this.cameraOverlay.style.top = newY + 'px';
            
            // Update position bars with safety check
            if (typeof this.updatePositionBarsFromRecorded === 'function') {
                this.updatePositionBarsFromRecorded();
            }
        }
    }
}