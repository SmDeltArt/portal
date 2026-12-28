/**
 * SmΔrt Streaming Studio - Mobile Manager
 * Handles mobile-specific UI, touch gestures, and responsive adaptations
 * 
 * @version 1.0.0
 * @author SmΔrt Collection
 */

export default class MobileManager {
    constructor(app) {
        this.app = app;
        this.isMobile = this.detectMobile();
        this.mobileModeEnabled = this.getMobileModeEnabled();
        this.isPortrait = window.innerHeight > window.innerWidth;
        this.mobileBar = null;
        this.touchStartY = 0;
        this.lastTap = 0;
        
        if (this.isMobile && this.mobileModeEnabled) {
            this.initMobileUI();
        }
        
        this.bindOrientationChange();
        console.log(`📱 MobileManager initialized - isMobile: ${this.isMobile}, mobileModeEnabled: ${this.mobileModeEnabled}`);
    }
    
    /**
     * Check if mobile mode is enabled in settings (default: true)
     */
    getMobileModeEnabled() {
        return localStorage.getItem('mobile_mode_enabled') !== 'false';
    }
    
    /**
     * Detect if device is mobile based on screen size and input type
     * Now includes height < 600px for landscape phone detection
     */
    detectMobile() {
        return window.innerWidth <= 610 || 
               window.innerHeight < 600 || 
               window.matchMedia('(pointer: coarse)').matches ||
               /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    }
    
    /**
     * Initialize mobile UI components
     */
    initMobileUI() {
        if (!this.getMobileModeEnabled()) {
            console.log('📱 Mobile mode disabled in settings');
            return;
        }
        
        console.log('📱 Initializing mobile UI');
        document.body.classList.add('mobile-mode');
        document.body.classList.add('mobile-mode-enabled'); // For CSS targeting
        
        // Start in collapsed (horizontal bar) mode on mobile
        const controlPanel = document.querySelector('.control-panel');
        if (controlPanel && !controlPanel.classList.contains('collapsed')) {
            controlPanel.classList.add('collapsed');
            console.log('📱 Control panel set to collapsed (horizontal bar mode)');
        }
        
        this.createMobileControlBar();
        this.setDefaultMobileFormat();
        this.setupTouchGestures();
        this.adjustCameraForMobile();
    }
    
    /**
     * Create the bottom mobile control bar
     */
    createMobileControlBar() {
        // Remove existing if any
        document.querySelector('.mobile-control-bar')?.remove();
        
        const bar = document.createElement('div');
        bar.className = 'mobile-control-bar';
        bar.innerHTML = `
            <button id="mobileRecord" class="mobile-btn" title="Record" aria-label="Start/Stop Recording">
                <span class="btn-icon">🔴</span>
            </button>
            <button id="mobileCamera" class="mobile-btn" title="Camera" aria-label="Toggle Camera">
                <span class="btn-icon">📷</span>
            </button>
            <button id="mobileMic" class="mobile-btn" title="Microphone" aria-label="Toggle Microphone">
                <span class="btn-icon">🎤</span>
            </button>
            <button id="mobileIframe" class="mobile-btn" title="Load URL" aria-label="Load URL">
                <span class="btn-icon">📺</span>
            </button>
            <button id="mobileImage" class="mobile-btn" title="Image" aria-label="Image Panel">
                <span class="btn-icon">🖼️</span>
            </button>
            <button id="mobileText" class="mobile-btn" title="Text" aria-label="Text Panel">
                <span class="btn-icon">📝</span>
            </button>
            <button id="mobileFormat" class="mobile-btn" title="Format" aria-label="Change Format">
                <span class="btn-icon">📱</span>
            </button>
            <button id="mobileSettings" class="mobile-btn" title="Settings" aria-label="Settings">
                <span class="btn-icon">⚙️</span>
            </button>
        `;
        document.body.appendChild(bar);
        this.mobileBar = bar;
        
        this.bindMobileEvents();
    }
    
    /**
     * Bind click events to mobile control buttons
     */
    bindMobileEvents() {
        // Record button
        const recordBtn = document.getElementById('mobileRecord');
        if (recordBtn) {
            recordBtn.addEventListener('click', () => {
                if (this.app.recordingManager) {
                    this.app.recordingManager.toggleRecording();
                    this.updateRecordingState();
                } else if (this.app.toggleRecording) {
                    this.app.toggleRecording();
                    this.updateRecordingState();
                }
            });
        }
        
        // Camera toggle
        document.getElementById('mobileCamera')?.addEventListener('click', () => {
            if (this.app.cameraManager) {
                this.app.cameraManager.toggleCamera();
                this.updateCameraState();
            }
        });
        
        // Microphone toggle
        document.getElementById('mobileMic')?.addEventListener('click', () => {
            if (this.app.toggleMic) {
                this.app.toggleMic();
                this.updateMicState();
            } else if (this.app.audioManager?.toggleMic) {
                this.app.audioManager.toggleMic();
                this.updateMicState();
            }
        });
        
        // Load URL
        document.getElementById('mobileIframe')?.addEventListener('click', () => {
            const url = prompt('Enter URL to load:');
            if (url && url.trim()) {
                if (this.app.loadUrlToIframe) {
                    this.app.loadUrlToIframe(url.trim());
                } else {
                    const iframe = document.getElementById('contentFrame');
                    if (iframe) {
                        iframe.src = url.trim();
                    }
                }
            }
        });
        
        // Image panel
        document.getElementById('mobileImage')?.addEventListener('click', () => {
            if (this.app.imageDisplayManager) {
                this.app.imageDisplayManager.togglePanel();
            }
        });
        
        // Text panel
        document.getElementById('mobileText')?.addEventListener('click', () => {
            if (this.app.textDisplayManager) {
                this.app.textDisplayManager.togglePanel();
            }
        });
        
        // Format selector (cycles through formats)
        document.getElementById('mobileFormat')?.addEventListener('click', () => {
            this.cycleMobileFormat();
        });
        
        // Settings
        document.getElementById('mobileSettings')?.addEventListener('click', () => {
            if (this.app.openSettings) {
                this.app.openSettings();
            } else if (this.app.uiManager?.openSettings) {
                this.app.uiManager.openSettings();
            } else {
                // Try to click the settings button directly
                document.getElementById('configSettingsBtn')?.click();
            }
        });
    }
    
    /**
     * Set default auto format for mobile - works best with various screen sizes
     * Auto format adapts to screen/content automatically
     */
    setDefaultMobileFormat() {
        const recordingSize = document.getElementById('recordingSize') || this.app.recordingSize;
        if (recordingSize) {
            // Default to 'auto' on mobile - adapts to screen size
            const defaultFormat = 'auto';
            recordingSize.value = defaultFormat;
            recordingSize.dispatchEvent(new Event('change'));
            console.log(`📱 Set default mobile format: ${defaultFormat} (auto-adapts to screen)`);
        }
        
        // Hide .BAT buttons on mobile (only WASM works on HTTPS/Vercel)
        this.hideBatButtonsOnMobile();
    }
    
    /**
     * Hide .BAT file generation buttons on mobile
     * These don't work on HTTPS/Vercel - only WASM FFmpeg available
     */
    hideBatButtonsOnMobile() {
        const batButtons = document.querySelectorAll(
            '.sync-save-bat-btn, .sync-save-both-bat-btn, .save-bat-btn, ' +
            '[class*="bat-btn"], button[title*=".bat"], button[title*="BAT"]'
        );
        batButtons.forEach(btn => {
            btn.style.display = 'none';
        });
        console.log('📱 Hid .BAT buttons on mobile (use WASM for HTTPS/Vercel)');
    }
    
    /**
     * Cycle through mobile-friendly recording formats
     * All phone-ratio (9:16) and square formats for iframe recording compatibility
     */
    cycleMobileFormat() {
        // Mobile-friendly formats: phone ratios + squares (match CSS visible options)
        const formats = ['720x1280', '1080x1920', '540x960', '512x512', '256x256', 'auto'];
        const labels = { 
            '720x1280': '📱 720×1280 (HD Portrait)',
            '1080x1920': '📱 1080×1920 (Full HD Portrait)',
            '540x960': '📱 540×960 (Standard Portrait)',
            '512x512': '⬜ 512×512 (Square)',
            '256x256': '⬜ 256×256 (Small Square)',
            'auto': '🖥️ Auto (Full Screen)'
        };
        
        const recordingSize = document.getElementById('recordingSize') || this.app.recordingSize;
        if (!recordingSize) return;
        
        const current = recordingSize.value;
        const currentIndex = formats.indexOf(current);
        const nextIndex = (currentIndex + 1) % formats.length;
        
        recordingSize.value = formats[nextIndex];
        recordingSize.dispatchEvent(new Event('change'));
        
        // Show toast notification
        const label = labels[formats[nextIndex]];
        if (this.app.showToast) {
            this.app.showToast(label, 'info');
        } else {
            console.log(`📐 Format changed to: ${label}`);
        }
        
        // Update button icon based on format type
        const formatBtn = document.getElementById('mobileFormat');
        if (formatBtn) {
            const icons = { 
                '720x1280': '📱', 
                '1080x1920': '📱', 
                '540x960': '📱',
                '512x512': '⬜', 
                '256x256': '⬜',
                'auto': '🖥️'
            };
            formatBtn.querySelector('.btn-icon').textContent = icons[formats[nextIndex]] || '📱';
        }
    }
    
    /**
     * Setup touch gestures for mobile interaction
     */
    setupTouchGestures() {
        const contentArea = document.querySelector('.content-area');
        
        // Double-tap to toggle controls
        contentArea?.addEventListener('touchend', (e) => {
            const now = Date.now();
            if (now - this.lastTap < 300) {
                e.preventDefault();
                this.toggleMobileBar();
            }
            this.lastTap = now;
        });
        
        // Swipe up from bottom to show controls
        document.addEventListener('touchstart', (e) => {
            this.touchStartY = e.touches[0].clientY;
        }, { passive: true });
        
        document.addEventListener('touchend', (e) => {
            const touchEndY = e.changedTouches[0].clientY;
            const diff = this.touchStartY - touchEndY;
            
            // Swipe up from bottom edge
            if (diff > 50 && this.touchStartY > window.innerHeight - 100) {
                this.showMobileBar();
            }
            // Swipe down to hide
            else if (diff < -50 && this.touchStartY < 100) {
                this.hideMobileBar();
            }
        }, { passive: true });
    }
    
    /**
     * Adjust camera overlay for mobile - positioned above bar
     * Size is controlled by slider, not set here
     * Also sets up drag functionality for 9-point style positioning
     */
    adjustCameraForMobile() {
        const cameraContainer = document.getElementById('cameraContainer');
        const cameraOverlay = document.getElementById('cameraOverlay');
        
        // Position settings only - size controlled by camera slider
        const mobileBottom = '85px'; // Above the 70px horizontal bar
        const mobileLeft = '15px';
        
        // Don't override cameraContainer - it doesn't exist in HTML
        
        if (cameraOverlay) {
            // CRITICAL: Move camera overlay to body to escape content-area's transform
            // content-area.sized has transform which creates new stacking context
            // and breaks position: fixed for children
            if (cameraOverlay.parentElement !== document.body) {
                document.body.appendChild(cameraOverlay);
                console.log('📱 Moved camera overlay to body to escape transform stacking context');
            }
            
            // Only set position, not size - let camera slider control size
            cameraOverlay.style.position = 'fixed';
            cameraOverlay.style.left = mobileLeft;
            cameraOverlay.style.bottom = mobileBottom;
            cameraOverlay.style.top = 'auto';
            cameraOverlay.style.right = 'auto';
            cameraOverlay.style.zIndex = '9500';
            console.log('📱 Camera overlay positioned for mobile (size controlled by slider)');
            
            // Setup mobile drag for camera
            this.setupMobileDrag(cameraOverlay, 'camera');
        }
        
        // Also adjust audio visualizer for mobile
        this.adjustAudioVisualizerForMobile();
    }
    
    /**
     * Adjust audio visualizer for mobile - smaller and positioned
     */
    adjustAudioVisualizerForMobile() {
        const audioVisualizer = document.getElementById('audioVisualizer') || 
                                document.querySelector('.audio-visualizer');
        
        if (audioVisualizer) {
            // Move to body to escape transform stacking context
            if (audioVisualizer.parentElement !== document.body) {
                document.body.appendChild(audioVisualizer);
                console.log('📱 Moved audio visualizer to body to escape transform stacking context');
            }
            
            audioVisualizer.style.width = '80px';
            audioVisualizer.style.height = '40px';
            audioVisualizer.style.position = 'fixed';
            audioVisualizer.style.bottom = '85px'; // Above the 70px horizontal bar
            audioVisualizer.style.right = '15px';
            audioVisualizer.style.left = 'auto';
            audioVisualizer.style.top = 'auto';
            audioVisualizer.style.zIndex = '9500';
            console.log('📱 Audio visualizer positioned for mobile');
            
            // Setup mobile drag for audio visualizer
            this.setupMobileDrag(audioVisualizer, 'audio');
        }
    }
    
    /**
     * Setup mobile touch/mouse drag for camera and audio visualizer
     * 9-point style drag with screen boundary constraints
     * Respects iframe recording area boundaries
     */
    setupMobileDrag(element, type = 'camera') {
        if (!element) return;
        
        // Clear any previous setup
        if (element._mobileDragCleanup) {
            element._mobileDragCleanup();
        }
        
        let isDragging = false;
        let startX, startY, initialX, initialY;
        const barHeight = 70; // Horizontal bar height
        
        const handleStart = (e) => {
            // Prevent default to stop scrolling/other behaviors
            e.preventDefault();
            e.stopPropagation();
            
            isDragging = true;
            element.style.cursor = 'grabbing';
            element.classList.add('dragging');
            
            // Get touch or mouse position
            const point = e.touches ? e.touches[0] : e;
            startX = point.clientX;
            startY = point.clientY;
            
            // Get current position from computed style or bounding rect
            const rect = element.getBoundingClientRect();
            initialX = rect.left;
            initialY = rect.top;
            
            console.log(`📱 ${type} drag start at (${initialX}, ${initialY})`);
        };
        
        const handleMove = (e) => {
            if (!isDragging) return;
            
            e.preventDefault();
            e.stopPropagation();
            
            const point = e.touches ? e.touches[0] : e;
            const deltaX = point.clientX - startX;
            const deltaY = point.clientY - startY;
            
            let newX = initialX + deltaX;
            let newY = initialY + deltaY;
            
            // Get element dimensions
            const elemWidth = element.offsetWidth;
            const elemHeight = element.offsetHeight;
            
            // Get iframe recording area if exists (for boundary constraints)
            const contentArea = document.querySelector('.content-area.sized');
            let minLeft = 5;
            let maxRight = window.innerWidth - elemWidth - 5;
            let minTop = 5;
            let maxBottom = window.innerHeight - barHeight - elemHeight - 5;
            
            // If sized content area exists, constrain to recording area
            if (contentArea) {
                const contentRect = contentArea.getBoundingClientRect();
                // Allow positioning within the recording area with some margin
                minLeft = Math.max(5, contentRect.left - elemWidth / 2);
                maxRight = Math.min(maxRight, contentRect.right - elemWidth / 2);
                minTop = Math.max(5, contentRect.top - elemHeight / 2);
                maxBottom = Math.min(maxBottom, contentRect.bottom - elemHeight / 2);
            }
            
            // Apply constraints
            newX = Math.max(minLeft, Math.min(newX, maxRight));
            newY = Math.max(minTop, Math.min(newY, maxBottom));
            
            // Apply position using left/top (clear bottom/right)
            element.style.position = 'fixed';
            element.style.left = `${newX}px`;
            element.style.top = `${newY}px`;
            element.style.bottom = 'auto';
            element.style.right = 'auto';
        };
        
        const handleEnd = (e) => {
            if (!isDragging) return;
            
            isDragging = false;
            element.style.cursor = 'grab';
            element.classList.remove('dragging');
            
            console.log(`📱 ${type} drag end`);
        };
        
        // Touch events with capture to ensure we get them
        element.addEventListener('touchstart', handleStart, { passive: false, capture: true });
        document.addEventListener('touchmove', handleMove, { passive: false });
        document.addEventListener('touchend', handleEnd, { passive: false });
        document.addEventListener('touchcancel', handleEnd, { passive: false });
        
        // Mouse events (for testing on desktop in mobile view)
        element.addEventListener('mousedown', handleStart, { capture: true });
        document.addEventListener('mousemove', handleMove);
        document.addEventListener('mouseup', handleEnd);
        
        // Store cleanup function
        element._mobileDragCleanup = () => {
            element.removeEventListener('touchstart', handleStart, { passive: false, capture: true });
            document.removeEventListener('touchmove', handleMove, { passive: false });
            document.removeEventListener('touchend', handleEnd, { passive: false });
            document.removeEventListener('touchcancel', handleEnd, { passive: false });
            element.removeEventListener('mousedown', handleStart, { capture: true });
            document.removeEventListener('mousemove', handleMove);
            document.removeEventListener('mouseup', handleEnd);
        };
        
        element._mobileDragSetup = true;
        console.log(`📱 ${type} drag setup complete`);
    }
    
    /**
     * Toggle mobile control bar visibility
     */
    toggleMobileBar() {
        if (this.mobileBar) {
            const isHidden = this.mobileBar.classList.contains('hidden');
            if (isHidden) {
                this.showMobileBar();
            } else {
                this.hideMobileBar();
            }
        }
    }
    
    showMobileBar() {
        this.mobileBar?.classList.remove('hidden');
    }
    
    hideMobileBar() {
        this.mobileBar?.classList.add('hidden');
    }
    
    /**
     * Update recording button state
     */
    updateRecordingState() {
        const btn = document.getElementById('mobileRecord');
        if (!btn) return;
        
        const isRecording = this.app.recordingManager?.isRecording || 
                           this.app.iframeRecorder?.isRecording;
        
        btn.classList.toggle('recording', isRecording);
        btn.querySelector('.btn-icon').textContent = isRecording ? '⏹️' : '🔴';
    }
    
    /**
     * Update camera button state
     */
    updateCameraState() {
        const btn = document.getElementById('mobileCamera');
        if (!btn) return;
        
        const isActive = this.app.cameraManager?.isActive || 
                        this.app.cameraManager?.mediaStream;
        
        btn.classList.toggle('active', isActive);
    }
    
    /**
     * Update microphone button state
     */
    updateMicState() {
        const btn = document.getElementById('mobileMic');
        if (!btn) return;
        
        const isMuted = this.app.audioManager?.isMuted ?? true;
        btn.classList.toggle('muted', isMuted);
        btn.querySelector('.btn-icon').textContent = isMuted ? '🔇' : '🎤';
    }
    
    /**
     * Handle orientation changes
     */
    bindOrientationChange() {
        window.addEventListener('orientationchange', () => {
            setTimeout(() => {
                this.isPortrait = window.innerHeight > window.innerWidth;
                if (this.getMobileModeEnabled()) {
                    this.setDefaultMobileFormat();
                }
                console.log(`📱 Orientation changed: ${this.isPortrait ? 'Portrait' : 'Landscape'}`);
            }, 100);
        });
        
        // Handle resize - debounced to prevent multiple triggers
        let resizeTimeout;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => {
                const wasMobile = this.isMobile;
                this.isMobile = this.detectMobile();
                this.mobileModeEnabled = this.getMobileModeEnabled();
                this.isPortrait = window.innerHeight > window.innerWidth;
                
                if (this.isMobile && this.mobileModeEnabled && !wasMobile) {
                    this.initMobileUI();
                } else if ((!this.isMobile || !this.mobileModeEnabled) && wasMobile) {
                    this.destroyMobileUI();
                } else if (this.isMobile && this.mobileModeEnabled) {
                    // Still mobile - re-apply mobile settings to fix any broken buttons
                    this.hideBatButtonsOnMobile();
                }
            }, 150);
        });
    }
    
    /**
     * Clean up mobile UI when switching to desktop or when mobile mode disabled
     */
    destroyMobileUI() {
        document.body.classList.remove('mobile-mode');
        document.body.classList.remove('mobile-mode-enabled');
        
        // Remove collapsed class to restore desktop panel layout
        const controlPanel = document.querySelector('.control-panel');
        if (controlPanel) {
            controlPanel.classList.remove('collapsed');
        }
        
        // Restore camera to desktop mode (remove mobile positioning)
        this.restoreCameraForDesktop();
        
        this.mobileBar?.remove();
        this.mobileBar = null;
        console.log('🖥️ Mobile UI destroyed, switched to desktop mode');
    }
    
    /**
     * Restore camera overlay to desktop positioning
     */
    restoreCameraForDesktop() {
        const cameraContainer = document.getElementById('cameraContainer');
        const cameraOverlay = document.getElementById('cameraOverlay');
        const audioVisualizer = document.getElementById('audioVisualizer') || 
                                document.querySelector('.audio-visualizer');
        const contentContainer = document.getElementById('contentContainer');
        
        // Move camera overlay back to content container (original parent)
        if (cameraOverlay && contentContainer && cameraOverlay.parentElement === document.body) {
            // Insert at the beginning of content container
            contentContainer.insertBefore(cameraOverlay, contentContainer.firstChild);
            console.log('🖥️ Moved camera overlay back to content container');
        }
        
        // Move audio visualizer back to content container
        if (audioVisualizer && contentContainer && audioVisualizer.parentElement === document.body) {
            // Insert after camera overlay or at beginning
            if (cameraOverlay && cameraOverlay.parentElement === contentContainer) {
                cameraOverlay.after(audioVisualizer);
            } else {
                contentContainer.insertBefore(audioVisualizer, contentContainer.firstChild);
            }
            console.log('🖥️ Moved audio visualizer back to content container');
        }
        
        // Clear mobile-specific styles to let CSS handle desktop positioning
        if (cameraContainer) {
            cameraContainer.style.removeProperty('position');
            cameraContainer.style.removeProperty('left');
            cameraContainer.style.removeProperty('bottom');
            cameraContainer.style.removeProperty('top');
            cameraContainer.style.removeProperty('right');
            cameraContainer.style.removeProperty('width');
            cameraContainer.style.removeProperty('height');
            cameraContainer.style.removeProperty('min-width');
            cameraContainer.style.removeProperty('max-width');
            cameraContainer.style.removeProperty('z-index');
        }
        
        if (cameraOverlay) {
            cameraOverlay.style.removeProperty('position');
            cameraOverlay.style.removeProperty('left');
            cameraOverlay.style.removeProperty('bottom');
            cameraOverlay.style.removeProperty('top');
            cameraOverlay.style.removeProperty('right');
            cameraOverlay.style.removeProperty('width');
            cameraOverlay.style.removeProperty('height');
            cameraOverlay.style.removeProperty('min-width');
            cameraOverlay.style.removeProperty('max-width');
            cameraOverlay.style.removeProperty('z-index');
        }
        
        if (audioVisualizer) {
            audioVisualizer.style.removeProperty('position');
            audioVisualizer.style.removeProperty('left');
            audioVisualizer.style.removeProperty('bottom');
            audioVisualizer.style.removeProperty('top');
            audioVisualizer.style.removeProperty('right');
            audioVisualizer.style.removeProperty('width');
            audioVisualizer.style.removeProperty('height');
            audioVisualizer.style.removeProperty('z-index');
        }
        
        // Restore camera size from the slider value (desktop setting)
        if (this.app?.cameraManager) {
            this.app.cameraManager.updateCameraSize();
            console.log('🖥️ Camera size restored from slider');
        }
        
        console.log('🖥️ Camera restored to desktop positioning');
    }
}
