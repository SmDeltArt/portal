// Import managers
import CameraManager from './src/camera-manager.js';
import RecordingManager from './src/recording-manager.js';
import UIManager from './src/ui-manager.js';
import AudioManager from './src/audio-manager.js';
import AudioVolumeManager from './src/audio-volume-manager.js';
import CursorEffectsManager from './src/cursor-effects-manager.js';
import TextDisplayManager from './src/text-display-manager.js';
import ImageDisplayManager from './src/image-display-manager.js';
import SmartRedactorManager from './src/smartRedactor.js';
import VoiceRecorderManager from './src/voice-recorder-manager.js';
import SmartAPIClipboardManager from './src/smart-api-clipboard-manager.js';
import IframeRecorder from './src/iframe-recorder.js';
import ShortcutManager from './src/shortcut-manager.js';
import MobileManager from './src/mobile-manager.js';

class StreamingStudio {
    constructor() {
        this.mediaStream = null;
        this.isRecording = false;
        this.recordingStartTime = null;
        this.recordingTimer = null;
        this.recordingTimerInterval = null;
        this.websimRecordingSession = null;
        this.isDragging = false;
        this.dragOffset = { x: 0, y: 0 };
        this.panelCollapsed = false;
        this.resizeTimeout = null; // For throttling resize events
        
                this.isInitialized = false;
        this.initializationError = null;
        
        this.initializeApplication();
    }

        async initializeApplication() {
        try {
            this.initializeElements();
            this.initializeManagers();
            this.bindEvents();
            
            // Initialize centralized shortcut manager (replaces bindKeyboardShortcuts)
            this.shortcutManager = new ShortcutManager(this);
            
            // await this.initializeWebSimAPI(); // Disabled - only initialize when needed
            
                        this.isInitialized = true;
            console.log('StreamingStudio initialized successfully');
            
            // Initialize size display for Auto format on page load
            this.initializeAutoSizeDisplay();
            
        } catch (error) {
            console.error('StreamingStudio initialization error:', error);
            this.initializationError = error;
            this.showInitializationError(error);
        }
    }

        showInitializationError(error) {
        const errorDiv = document.createElement('div');
        errorDiv.style.position = 'fixed';
        errorDiv.style.top = '20px';
        errorDiv.style.left = '20px';
        errorDiv.style.background = 'rgba(231, 76, 60, 0.9)';
        errorDiv.style.color = 'white';
        errorDiv.style.padding = '15px';
        errorDiv.style.borderRadius = '8px';
        errorDiv.style.zIndex = '10000';
        errorDiv.style.maxWidth = '400px';
        errorDiv.innerHTML = `
            <h4>🚨 Initialization Error</h4>
            <p>The streaming studio failed to initialize properly.</p>
            <p><strong>Error:</strong> ${error.message}</p>
            <button onclick="this.parentElement.remove()" style="margin-top: 10px; padding: 5px 10px; border: none; background: white; color: #e74c3c; border-radius: 4px; cursor: pointer;">Dismiss</button>
        `;
        
        document.body.appendChild(errorDiv);
        
        // Auto-remove after 10 seconds
        setTimeout(() => {
            if (errorDiv.parentElement) {
                errorDiv.remove();
            }
        }, 10000);
    }
    
    initializeElements() {
        // Control elements
        this.urlInput = document.getElementById('urlInput');
        this.loadBtn = document.getElementById('loadBtn');
        this.mediaUploadInput = document.getElementById('mediaUploadInput');
        this.browseMediaBtn = document.getElementById('browseMediaBtn');
        this.stopAndCloseMediaBtn = document.getElementById('stopAndCloseMediaBtn');
        this.mediaInfoDisplay = document.getElementById('mediaInfoDisplay');
        this.mediaFileName = document.getElementById('mediaFileName');
        this.mediaFileSize = document.getElementById('mediaFileSize');
        this.maintainAspectRatio = document.getElementById('maintainAspectRatio');
        this.hideMediaControls = document.getElementById('hideMediaControls');
        this.autoplayMedia = document.getElementById('autoplayMedia');
        

        
        this.cameraBtn = document.getElementById('cameraBtn');
        this.micBtn = document.getElementById('micBtn');
        this.recordBtn = document.getElementById('recordBtn');
        this.recordSoundBtn = document.getElementById('recordSoundBtn');
        this.recordIframeBtn = document.getElementById('recordIframeBtn');
        this.openMaskEditorBtn = document.getElementById('openMaskEditorBtn');
        this.pauseBtn = document.getElementById('pauseBtn');
        // stopBtn removed - now using popup controls
        
        // Content elements
        this.contentDisplay = document.getElementById('contentDisplay');
        this.contentFrame = document.getElementById('contentFrame');
        this.welcomeScreen = document.querySelector('.welcome-screen');
        
        // Status elements removed for cleaner UI

        // Document Reader button
        this.documentReaderBtn = document.getElementById('documentReaderBtn');

        // Smart Popup test button
        this.smartPopupTestBtn = document.getElementById('smartPopupTestBtn');

                this.validateRequiredElements();
    }

        validateRequiredElements() {
        const requiredElements = [
            'urlInput', 'loadBtn', 'cameraBtn', 'micBtn', 'recordBtn', 'recordSoundBtn',
            'contentDisplay'
        ];
        
        const missingElements = requiredElements.filter(elementName => {
            const element = this[elementName];
            return !element;
        });
        
        if (missingElements.length > 0) {
            console.warn('Missing required DOM elements:', missingElements);
            throw new Error(`Required DOM elements not found: ${missingElements.join(', ')}`);
        }
    }
    
    initializeManagers() {
                try {
            this.cameraManager = new CameraManager(this);
            this.recordingManager = new RecordingManager(this);
            this.uiManager = new UIManager(this);
            this.audioManager = new AudioManager(this);
            this.audioVolumeManager = new AudioVolumeManager(this);
            this.cursorEffectsManager = new CursorEffectsManager(this);
            this.textDisplayManager = new TextDisplayManager(this);
            this.imageDisplayManager = new ImageDisplayManager(this);
            this.voiceRecorderManager = new VoiceRecorderManager(this);
            this.smartRedactorManager = new SmartRedactorManager(this);
            this.clipboardManager = new SmartAPIClipboardManager();
            
            // Initialize URL playlist manager (single instance, global access)
            this.urlPlaylistManager = new URLPlaylistManager();
            window.urlPlaylistManager = this.urlPlaylistManager;
            
            // Initialize iframe recorder
            this.iframeRecorder = new IframeRecorder(this);
            
            // Initialize mobile manager (handles mobile UI, gestures, responsive)
            this.mobileManager = new MobileManager(this);
            
            // Initialize clipboard monitoring for API settings
            this.initializeClipboardMonitoring();
            
            console.log('All managers initialized successfully (including mobile manager)');
        } catch (error) {
            console.error('Manager initialization error:', error);
            throw new Error(`Failed to initialize managers: ${error.message}`);
        }
    }

    ensureContentFrameExists() {
        try {
            // Check if contentFrame reference is valid and element exists in DOM
            let contentFrameElement = document.getElementById('contentFrame');
            
            if (!contentFrameElement) {
                console.log('🔧 ContentFrame not found in DOM, creating new iframe...');
                
                // Find the content display container
                const contentDisplay = document.getElementById('contentDisplay');
                if (!contentDisplay) {
                    console.error('❌ ContentDisplay container not found');
                    return false;
                }
                
                // Create new iframe element
                contentFrameElement = document.createElement('iframe');
                contentFrameElement.id = 'contentFrame';
                contentFrameElement.style.cssText = `
                    display: none;
                    width: 100%;
                    height: 100%;
                    border: none;
                    background: white;
                `;
                
                // Insert into content display
                contentDisplay.appendChild(contentFrameElement);
                console.log('✅ New contentFrame created and added to DOM');
            }
            
            // Update reference
            this.contentFrame = contentFrameElement;
            
            // Verify the iframe is properly connected to DOM
            if (this.contentFrame && this.contentFrame.parentElement) {
                console.log('🔗 ContentFrame reference restored and validated');
                return true;
            } else {
                console.error('❌ ContentFrame validation failed');
                return false;
            }
            
        } catch (error) {
            console.error('Error ensuring contentFrame exists:', error);
            return false;
        }
    }

    // Unified drag boundary system for all draggable elements
    getIframeRecordingBounds() {
        // Use stored iframe bounds if available (from smart positioning)
        if (this.iframeRect) {
            console.log('📐 Using stored iframe bounds for camera positioning');
            return {
                rect: this.iframeRect,
                // 50% constraint area (like Camera system)
                constraintArea: {
                    x: this.iframeRect.left,
                    y: this.iframeRect.top,
                    width: this.iframeRect.width * 0.5,
                    height: this.iframeRect.height * 0.5,
                    maxX: this.iframeRect.left + (this.iframeRect.width * 0.5),
                    maxY: this.iframeRect.top + (this.iframeRect.height * 0.5)
                },
                // Full content area (for less restrictive elements)
                fullArea: {
                    x: this.iframeRect.left,
                    y: this.iframeRect.top,
                    width: this.iframeRect.width,
                    height: this.iframeRect.height,
                    maxX: this.iframeRect.left + this.iframeRect.width,
                    maxY: this.iframeRect.top + this.iframeRect.height
                }
            };
        }
        
        // Fallback to content display if iframe bounds not available
        if (!this.contentDisplay) {
            console.warn('ContentDisplay not available for boundary calculation');
            return null;
        }
        
        const contentRect = this.contentDisplay.getBoundingClientRect();
        
        return {
            rect: contentRect,
            // 50% constraint area (like Camera system)
            constraintArea: {
                x: contentRect.x,
                y: contentRect.y,
                width: contentRect.width * 0.5,
                height: contentRect.height * 0.5,
                maxX: contentRect.x + (contentRect.width * 0.5),
                maxY: contentRect.y + (contentRect.height * 0.5)
            },
            // Full content area (for less restrictive elements)
            fullArea: {
                x: contentRect.x,
                y: contentRect.y,
                width: contentRect.width,
                height: contentRect.height,
                maxX: contentRect.x + contentRect.width,
                maxY: contentRect.y + contentRect.height
            }
        };
    }

    // Constrain element position within iframe recording area
    constrainToIframeBounds(elementRect, newX, newY, useFullArea = false) {
        const bounds = this.getIframeRecordingBounds();
        if (!bounds) return { x: newX, y: newY };
        
        const area = useFullArea ? bounds.fullArea : bounds.constraintArea;
        
        // Constrain to iframe recording area
        const constrainedX = Math.max(area.x, Math.min(newX, area.maxX - elementRect.width));
        const constrainedY = Math.max(area.y, Math.min(newY, area.maxY - elementRect.height));
        
        return { x: constrainedX, y: constrainedY };
    }

    // Console-only iframe diagnostic (no visual elements)
    logIframeStatus() {
        const recordingSize = document.getElementById('recordingSize');
        const isAutoFormat = recordingSize && recordingSize.value === 'auto';
        
        if (isAutoFormat && this.contentFrame && this.contentFrame.style.display !== 'none') {
            const iframe = this.contentFrame.getBoundingClientRect();
            console.log(`📺 Auto Iframe Status: ${Math.round(iframe.width)}×${Math.round(iframe.height)}px at (${Math.round(iframe.left)}, ${Math.round(iframe.top)})`);
        }
    }

    // Simple iframe display using working version approach
    applySmartIframePositioning() {
        if (!this.contentFrame) return;

        console.log('📺 === SIMPLE IFRAME DISPLAY (Working Version) ===');
        
        // Use working version approach: simple CSS-based layout like GitHub backup
        this.contentFrame.style.display = 'block';
        this.contentFrame.style.width = '100%';
        this.contentFrame.style.height = '100%';
        this.contentFrame.style.border = 'none';
        this.contentFrame.style.background = 'white';
        this.contentFrame.style.position = 'relative';
        
        console.log('📺 Applied working version iframe styles: 100% width/height');
        
        // Use centerIframe function like in working version
        this.centerIframe();
        
        // Calculate actual dimensions for size display
        const rect = this.contentFrame.getBoundingClientRect();
        const autoWidth = Math.round(rect.width);
        const autoHeight = Math.round(rect.height);
        
        // Fix issue #4: Update display with actual resolution info (Auto format)
        this.updateCurrentSizeDisplay(autoWidth, autoHeight, true);
        
        // Notify camera manager about iframe position change
        if (this.cameraManager && this.cameraManager.updateBoundaries) {
            setTimeout(() => {
                this.cameraManager.updateBoundaries();
            }, 100);
        }
        
        console.log('📺 === POSITIONING COMPLETE ===');
    }

    // Auto-fit content area to selected recording format (maintains aspect ratio)
    applyRecordingFormatSize() {
        const recordingSize = document.getElementById('recordingSize');
        const contentArea = document.querySelector('.content-area');
        
        if (!recordingSize || !contentArea) return;
        
        const selectedFormat = recordingSize.value;
        const isMobile = window.innerWidth <= 610 || window.innerHeight < 600;
        const barHeight = 70; // Mobile horizontal bar height
        
        // On mobile: maintain phone ratio for video quality
        if (isMobile && selectedFormat !== 'auto') {
            const [targetWidth, targetHeight] = selectedFormat.split('x').map(Number);
            const aspectRatio = targetWidth / targetHeight;
            
            // Available space on mobile (full width, minus bar)
            const availableWidth = window.innerWidth;
            const availableHeight = window.innerHeight - barHeight - 10; // 10px margin
            
            let fittedWidth, fittedHeight;
            
            // Phone portrait formats (9:16) - width based
            if (targetWidth < targetHeight) {
                // Portrait: fit width first, then check height
                fittedWidth = Math.min(availableWidth - 20, targetWidth); // 20px total padding
                fittedHeight = fittedWidth / aspectRatio;
                
                // If height exceeds available space, scale by height
                if (fittedHeight > availableHeight) {
                    fittedHeight = availableHeight;
                    fittedWidth = fittedHeight * aspectRatio;
                }
            } else {
                // Landscape or square: fit height first
                fittedHeight = Math.min(availableHeight, targetHeight);
                fittedWidth = fittedHeight * aspectRatio;
                
                if (fittedWidth > availableWidth - 20) {
                    fittedWidth = availableWidth - 20;
                    fittedHeight = fittedWidth / aspectRatio;
                }
            }
            
            // Round to whole pixels
            fittedWidth = Math.round(fittedWidth);
            fittedHeight = Math.round(fittedHeight);
            
            // Apply CSS custom properties for mobile sized content
            contentArea.classList.add('sized');
            contentArea.style.setProperty('--recording-width', `${fittedWidth}px`);
            contentArea.style.setProperty('--recording-height', `${fittedHeight}px`);
            
            console.log(`📱 Mobile Format: Target ${targetWidth}×${targetHeight} → Fitted ${fittedWidth}×${fittedHeight} (ratio ${aspectRatio.toFixed(2)})`);
            
            // Update size display
            this.updateCurrentSizeDisplay(fittedWidth, fittedHeight, false);
            return;
        }
        
        // Mobile auto format: full screen
        if (isMobile) {
            contentArea.classList.remove('sized');
            contentArea.style.removeProperty('--recording-width');
            contentArea.style.removeProperty('--recording-height');
            console.log('📺 Mobile Auto: Full screen mode');
            return;
        }
        
        if (selectedFormat === 'auto') {
            // Auto format: remove sized class, use full screen
            contentArea.classList.remove('sized');
            contentArea.style.removeProperty('--recording-width');
            contentArea.style.removeProperty('--recording-height');
            console.log('📺 Auto format: Using full screen');
            return;
        }
        
        // Fixed format: calculate fitted size maintaining aspect ratio
        const [targetWidth, targetHeight] = selectedFormat.split('x').map(Number);
        const aspectRatio = targetWidth / targetHeight;
        
        // Get available space (viewport minus control panel and margins)
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const controlPanel = document.querySelector('.control-panel');
        const isCollapsed = controlPanel?.classList.contains('collapsed');
        
        // Desktop: panel is on side
        const controlPanelWidth = controlPanel ? controlPanel.offsetWidth : 320;
        const availableWidth = viewportWidth - controlPanelWidth - 60; // 60px for margins
        const availableHeight = viewportHeight - 40; // 40px for top/bottom margins
        
        // Calculate fitted size (capped at target format, maintaining aspect ratio)
        let fittedWidth = Math.min(targetWidth, availableWidth);
        let fittedHeight = fittedWidth / aspectRatio;
        
        // If height exceeds available space, scale down by height
        if (fittedHeight > availableHeight) {
            fittedHeight = Math.min(targetHeight, availableHeight);
            fittedWidth = fittedHeight * aspectRatio;
        }
        
        // Cap at target format size (never exceed chosen format)
        fittedWidth = Math.min(fittedWidth, targetWidth);
        fittedHeight = Math.min(fittedHeight, targetHeight);
        
        // Round to whole pixels
        fittedWidth = Math.round(fittedWidth);
        fittedHeight = Math.round(fittedHeight);
        
        // Apply CSS custom properties for .sized class
        contentArea.classList.add('sized');
        contentArea.style.setProperty('--recording-width', `${fittedWidth}px`);
        contentArea.style.setProperty('--recording-height', `${fittedHeight}px`);
        
        console.log(`📺 Fixed Format: Target ${targetWidth}×${targetHeight} → Fitted ${fittedWidth}×${fittedHeight} (ratio ${aspectRatio.toFixed(2)})`);
        
        // Update size display
        this.updateCurrentSizeDisplay(fittedWidth, fittedHeight, false);
        
        return { width: fittedWidth, height: fittedHeight };
    }

    // Calculate actual browser zoom using reliable browser APIs
    getBrowserZoom() {
        // Method 1: Use visualViewport.scale (most reliable in modern browsers)
        if (window.visualViewport && window.visualViewport.scale) {
            return Math.round(window.visualViewport.scale * 100);
        }
        
        // Method 2: Compare screen width to window inner width
        // This accounts for browser zoom but not system DPI
        if (screen.width && window.innerWidth) {
            const ratio = screen.width / window.innerWidth;
            // Normalize to common zoom levels (100, 110, 125, 150, 175, 200, etc.)
            const zoom = Math.round(ratio * 100);
            return zoom;
        }
        
        // Method 3: Fallback - assume 100% if we can't detect
        return 100;
    }

    // Fix issue #4: Update size display with resolution info
    updateCurrentSizeDisplay(width, height, isAutoFormat = false) {
        const currentSizeElement = document.getElementById('currentSize');
        const sizeStatusElement = document.getElementById('sizeStatus');
        const recordingSize = document.getElementById('recordingSize');
        
        if (currentSizeElement) {
            const browserZoom = this.getBrowserZoom();
            const devicePixelRatio = window.devicePixelRatio;
            
            // Calculate actual recording resolution (display size * devicePixelRatio)
            const actualWidth = Math.round(width * devicePixelRatio);
            const actualHeight = Math.round(height * devicePixelRatio);
            
            if (isAutoFormat) {
                // For Auto format: just show iframe size (no zoom info, since Auto fills viewport)
                currentSizeElement.textContent = `${width}×${height}`;
                currentSizeElement.style.color = ''; // Reset color
                currentSizeElement.style.animation = ''; // Remove animation
                if (sizeStatusElement) {
                    sizeStatusElement.textContent = '';
                    sizeStatusElement.className = 'size-status';
                }
                console.log(`📺 Auto Iframe Size: ${width}×${height} (actual: ${actualWidth}×${actualHeight}, DPR: ${devicePixelRatio})`);
            } else {
                // For fixed formats: show selected format (stays fixed) + current fitted format
                const selectedFormat = recordingSize ? recordingSize.value : '';
                const [selectedWidth, selectedHeight] = selectedFormat.split('x').map(Number);
                
                // Check if current format matches selected format
                const isMatch = (width === selectedWidth && height === selectedHeight);
                
                if (isMatch) {
                    // Perfect match: show with zoom and green flashing animation
                    currentSizeElement.textContent = `${selectedWidth}×${selectedHeight} = (${width}×${height}@${browserZoom}%)`;
                    currentSizeElement.style.color = '#10b981'; // Green
                    currentSizeElement.style.animation = 'flashGreen 1.5s ease-in-out infinite';
                    
                    // Update status indicator
                    if (sizeStatusElement) {
                        sizeStatusElement.textContent = '✓ Ready to Record';
                        sizeStatusElement.className = 'size-status match';
                    }
                    
                    console.log(`✅ Format Match: ${selectedWidth}×${selectedHeight} = ${width}×${height} at ${browserZoom}% zoom`);
                } else {
                    // Mismatch: show without zoom percentage, amber color
                    currentSizeElement.textContent = `${selectedWidth}×${selectedHeight} → (${width}×${height})`;
                    currentSizeElement.style.color = '#f59e0b'; // Amber/Orange
                    currentSizeElement.style.animation = ''; // No animation
                    
                    // Update status indicator
                    if (sizeStatusElement) {
                        sizeStatusElement.textContent = 'Adjust Zoom/Window Size';
                        sizeStatusElement.className = 'size-status mismatch';
                    }
                    
                    console.log(`⚠️ Format Mismatch: Target ${selectedWidth}×${selectedHeight} ≠ Current ${width}×${height} at ${browserZoom}% zoom`);
                }
            }
        }
    }

    // Initialize Auto size display on page load
    initializeAutoSizeDisplay() {
        const recordingSize = document.getElementById('recordingSize');
        const currentSizeElement = document.getElementById('currentSize');
        
        if (recordingSize && recordingSize.value === 'auto' && currentSizeElement) {
            // Calculate the content display area size
            const contentDisplay = document.getElementById('contentDisplay');
            if (contentDisplay) {
                const displayRect = contentDisplay.getBoundingClientRect();
                const width = Math.round(displayRect.width);
                const height = Math.round(displayRect.height);
                
                // Update display with actual size (Auto format = true, no zoom info)
                this.updateCurrentSizeDisplay(width, height, true);
                console.log(`📺 Auto size display initialized: ${width}×${height}`);
            }
        }
    }

        safeManagerCall(managerName, methodName, ...args) {
        try {
            if (!this.isInitialized) {
                console.warn(`Application not initialized, skipping ${managerName}.${methodName} call`);
                return null;
            }
            
            const manager = this[managerName];
            if (!manager) {
                console.warn(`Manager ${managerName} not found`);
                return null;
            }
            
            const method = manager[methodName];
            if (typeof method !== 'function') {
                console.warn(`Method ${methodName} not found on ${managerName}`);
                return null;
            }
            
            return method.apply(manager, args);
        } catch (error) {
            console.error(`Error calling ${managerName}.${methodName}:`, error);
            return null;
        }
    }
    
    bindEvents() {
                try {
            // Load content
            if (this.loadBtn) {
                this.loadBtn.addEventListener('click', () => this.loadContent());
            }
            if (this.urlInput) {
                this.urlInput.addEventListener('keypress', (e) => {
                    if (e.key === 'Enter') this.loadContent();
                });
            }
            
            // Media upload is fully handled by url-playlist-manager.js
            // No duplicate event handlers needed here

            // Stop & Close media button
            if (this.stopAndCloseMediaBtn) {
                this.stopAndCloseMediaBtn.addEventListener('click', () => this.stopAndCloseMedia());
            }
            
            // Quick links
            document.querySelectorAll('.quick-link-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const url = e.target.getAttribute('data-url');
                    if (this.urlInput) {
                        this.urlInput.value = url;
                        this.loadContent();
                    }
                });
            });
            

            

            
            // Media controls - with safe manager calls
            if (this.cameraBtn) {
                this.cameraBtn.addEventListener('click', () => 
                    this.safeManagerCall('cameraManager', 'toggleCameraStream')
                );
            }
            if (this.micBtn) {
                this.micBtn.addEventListener('click', () => 
                    this.safeManagerCall('cameraManager', 'toggleMicrophone')
                );
            }
            
            // Recording controls - with smart recording mode detection
            if (this.recordBtn) {
                this.recordBtn.addEventListener('click', () => {
                    // Main record button: Smart enhanced recording (screen + mic + tab audio if available)
                    this.safeManagerCall('recordingManager', 'toggleRecording', { 
                        mode: 'smart',
                        includeVideo: true,
                        includeTabAudio: true 
                    });
                });
            }
            if (this.recordSoundBtn) {
                this.recordSoundBtn.addEventListener('click', () => {
                    // Audio-only recording (microphone focused)
                    this.safeManagerCall('voiceRecorderManager', 'toggleRecording', 'quick');
                });
            }
            // NOTE: recordIframeBtn is handled directly by iframe-recorder.js
            // No additional event listener needed here to avoid conflicts
            // NOTE: pauseBtn and stopBtn are now handled by the popup recording controls
            // created by RecordingManager.createRecordingControls()
            if (this.pauseBtn) {
                this.pauseBtn.addEventListener('click', () => 
                    this.safeManagerCall('recordingManager', 'togglePause')
                );
            }
            // stopBtn removed - now handled by popup controls
            
            // Document Reader button - toggle on click
            if (this.documentReaderBtn) {
                this.documentReaderBtn.addEventListener('click', () => {
                    if (window.documentReaderManager) {
                        window.documentReaderManager.togglePanel();
                    } else {
                        console.error('❌ Document Reader Manager not loaded');
                        alert('❌ Document Reader is not available. Please refresh the page.');
                    }
                });
            }
            
            // Mask Editor button - opens with file picker for video/audio loading
            if (this.openMaskEditorBtn) {
                this.openMaskEditorBtn.addEventListener('click', () => {
                    this.openMaskEditorWithPicker();
                });
            }
            
            // Shortcuts section buttons
            const showAllShortcutsBtn = document.getElementById('showAllShortcutsBtn');
            if (showAllShortcutsBtn) {
                showAllShortcutsBtn.addEventListener('click', () => {
                    if (this.shortcutManager) {
                        this.shortcutManager.showShortcutsHelp();
                    }
                });
            }
            
            const resetShortcutsBtn = document.getElementById('resetShortcutsBtn');
            if (resetShortcutsBtn) {
                resetShortcutsBtn.addEventListener('click', () => {
                    if (this.shortcutManager && confirm('Reset all shortcuts to defaults?')) {
                        this.shortcutManager.resetToDefaults();
                        this.shortcutManager.updateInlineDisplays();
                        this.updateShortcutLabels();
                    }
                });
            }
            
            // Export/Import Shortcuts buttons
            this.setupShortcutExportImport();
            
            // Save/Load Settings buttons
            this.setupSettingsButtons();
            
            // Initialize inline shortcut editors after DOM is ready
            if (this.shortcutManager) {
                this.shortcutManager.initializeInlineEditors();
            }
            
            // Handle window resize - with throttling to prevent excessive calls
            window.addEventListener('resize', () => {
                if (this.resizeTimeout) {
                    clearTimeout(this.resizeTimeout);
                }
                this.resizeTimeout = setTimeout(() => {
                    this.handleResize();
                }, 150); // 150ms throttle
            });
            
            // Handle browser zoom changes using visualViewport API
            if (window.visualViewport) {
                window.visualViewport.addEventListener('resize', () => {
                    if (this.zoomTimeout) {
                        clearTimeout(this.zoomTimeout);
                    }
                    this.zoomTimeout = setTimeout(() => {
                        console.log('🔍 Browser zoom detected via visualViewport');
                        this.handleResize(); // Reuse resize handler for zoom changes
                    }, 150); // 150ms throttle
                });
            }
            
            // Recording format change listener for Auto format repositioning
            const recordingSize = document.getElementById('recordingSize');
            if (recordingSize) {
                recordingSize.addEventListener('change', () => {
                    console.log(`📺 Recording format changed to: ${recordingSize.value}`);
                    
                    if (recordingSize.value === 'auto') {
                        // Auto format selected - apply smart positioning and update display
                        if (this.contentFrame && this.contentFrame.src !== 'about:blank') {
                            setTimeout(() => this.applySmartIframePositioning(), 100);
                        } else {
                            // Even if no content loaded, show current auto frame size
                            const contentDisplay = document.getElementById('contentDisplay');
                            if (contentDisplay) {
                                const displayRect = contentDisplay.getBoundingClientRect();
                                this.updateCurrentSizeDisplay(Math.round(displayRect.width), Math.round(displayRect.height), true);
                            }
                        }
                    } else {
                        // Fixed format selected - apply auto-fit sizing with aspect ratio
                        setTimeout(() => this.applyRecordingFormatSize(), 100);
                    }
                });
            }
            
            // Collapsible sections
            this.initializeCollapsibleSections();
            
            // Theme toggle
            this.initializeThemeToggle();
            
            // Add fullscreen button event listener - with safe manager call
            const fullscreenBtn = document.getElementById('fullscreenBtn');
            if (fullscreenBtn) {
                fullscreenBtn.addEventListener('click', () => 
                    this.safeManagerCall('uiManager', 'toggleFullscreen')
                );
            }
            
            // Add audio visualizer toggle - with safe manager call
            const showAudioVisualizer = document.getElementById('showAudioVisualizer');
            if (showAudioVisualizer) {
                showAudioVisualizer.addEventListener('change', () => {
                    if (this.audioManager) {
                        this.audioManager.toggleVisualization(showAudioVisualizer.checked);
                    }
                });
            }
            
            // Add camera recording area constraint toggle
            const restrictCameraToRecording = document.getElementById('restrictCameraToRecording');
            if (restrictCameraToRecording) {
                restrictCameraToRecording.addEventListener('change', () => {
                    if (this.cameraManager) {
                        this.cameraManager.setRecordingAreaConstraint(restrictCameraToRecording.checked);
                    }
                });
            }
            
            // Add audio border intensity control - with safe manager call
            const audioBorderIntensity = document.getElementById('audioBorderIntensity');
            const audioBorderValue = document.getElementById('audioBorderValue');
            if (audioBorderIntensity && audioBorderValue) {
                audioBorderIntensity.addEventListener('input', () => {
                    const value = audioBorderIntensity.value;
                    audioBorderValue.textContent = value + '%';
                    if (this.audioManager) {
                        this.audioManager.updateBorderIntensity(value);
                    }
                });
            }
            
            // Add camera border intensity control - with safe manager call
            const cameraBorderIntensity = document.getElementById('cameraBorderIntensity');
            const cameraBorderValue = document.getElementById('cameraBorderValue');
            if (cameraBorderIntensity && cameraBorderValue) {
                cameraBorderIntensity.addEventListener('input', () => {
                    const value = cameraBorderIntensity.value;
                    cameraBorderValue.textContent = value + '%';
                    if (this.cameraManager) {
                        this.cameraManager.updateBorderIntensity(value);
                    }
                });
            }
            
            // Add camera border color picker control
            const cameraBorderColor = document.getElementById('cameraBorderColor');
            if (cameraBorderColor) {
                cameraBorderColor.addEventListener('input', () => {
                    if (this.cameraManager) {
                        this.cameraManager.updateBorderColor(cameraBorderColor.value);
                    }
                });
            }
            
            // Counter-zoom is always enabled by default (no toggle needed)
            // Show indicator on first zoom change
            if (this.counterZoomUIManager) {
                this.counterZoomUIManager.addCounterZoomIndicator();
            }
            
            // Diagnostic analysis moved to browser console only
            
            console.log('Events bound successfully');
        } catch (error) {
            console.error('Event binding error:', error);
            throw new Error(`Failed to bind events: ${error.message}`);
        }
    }
    
    /**
     * Legacy keyboard shortcuts - now handled by ShortcutManager
     * This method is kept for compatibility but shortcuts are managed centrally
     */
    bindKeyboardShortcuts() {
        // All shortcuts now handled by ShortcutManager
        // Press Shift+? to see all available shortcuts
        console.log('⌨️ Keyboard shortcuts handled by ShortcutManager. Press Shift+? for help.');
    }
    
    /**
     * Update shortcut labels in the UI based on current ShortcutManager config
     */
    updateShortcutLabels() {
        if (!this.shortcutManager) return;
        
        // Update quick reference in shortcuts section
        const shortcutKeys = document.querySelectorAll('.shortcut-key[data-shortcut]');
        shortcutKeys.forEach(el => {
            const shortcutId = el.dataset.shortcut;
            if (shortcutId) {
                el.textContent = this.shortcutManager.formatShortcut(shortcutId);
            }
        });
        
        // Update button labels with shortcuts
        const buttonShortcuts = {
            'recordBtn': 'toggleScreenRecording',
            'recordSoundBtn': 'toggleAudioRecording',
            'recordIframeBtn': 'toggleImagePanel'
        };
        
        for (const [btnId, shortcutId] of Object.entries(buttonShortcuts)) {
            const btn = document.getElementById(btnId);
            if (btn) {
                const shortcutSpan = btn.querySelector('.shortcut');
                if (shortcutSpan) {
                    shortcutSpan.textContent = this.shortcutManager.getShortcutLabel(shortcutId);
                }
            }
        }
        
        console.log('⌨️ Shortcut labels updated');
    }
    
    /**
     * Setup Save/Load Settings buttons for collection management
     */
    setupSettingsButtons() {
        const saveBtn = document.getElementById('saveSettingsBtn');
        const loadBtn = document.getElementById('loadSettingsBtn');
        const loadInput = document.getElementById('loadSettingsInput');
        
        if (saveBtn) {
            saveBtn.addEventListener('click', () => this.saveAllSettings());
        }
        
        if (loadBtn && loadInput) {
            loadBtn.addEventListener('click', () => loadInput.click());
            loadInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    this.loadSettingsFromFile(file);
                }
            });
        }
    }
    
    /**
     * Save all app settings to JSON file
     */
    saveAllSettings() {
        const settings = {
            _meta: {
                app: 'Streaming Studio',
                collectionId: '01',
                version: '1.0',
                exportedAt: new Date().toISOString()
            },
            shortcuts: this.shortcutManager?.shortcuts || {},
            ffmpeg: {
                nativePath: localStorage.getItem('ffmpeg_native_path') || '',
                wasmLoaded: localStorage.getItem('ffmpeg_wasm_loaded') === 'true'
            },
            camera: {
                position: localStorage.getItem('camera_position') || 'top-left',
                size: localStorage.getItem('camera_size') || '150',
                shape: localStorage.getItem('camera_shape') || 'circle'
            },
            recording: {
                size: localStorage.getItem('recording_size') || 'auto',
                format: localStorage.getItem('recording_format') || 'webm'
            },
            ui: {
                darkTextTheme: localStorage.getItem('websim_dark_text_theme') === 'true',
                panelCollapsed: localStorage.getItem('control_panel_collapsed') === 'true'
            },
            api: {
                openai: localStorage.getItem('openai_api_key') ? '***saved***' : '',
                anthropic: localStorage.getItem('anthropic_api_key') ? '***saved***' : ''
            }
        };
        
        const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `streaming-studio-settings-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        console.log('💾 Settings exported:', settings._meta);
    }
    
    /**
     * Load settings from JSON file
     */
    async loadSettingsFromFile(file) {
        try {
            const text = await file.text();
            const settings = JSON.parse(text);
            
            // Validate it's a Streaming Studio settings file
            if (!settings._meta || settings._meta.app !== 'Streaming Studio') {
                alert('❌ Invalid settings file. Please select a Streaming Studio settings JSON.');
                return;
            }
            
            // Apply shortcuts
            if (settings.shortcuts && this.shortcutManager) {
                this.shortcutManager.shortcuts = { ...this.shortcutManager.shortcuts, ...settings.shortcuts };
                this.shortcutManager.saveShortcuts();
                this.shortcutManager.updateInlineDisplays();
            }
            
            // Apply FFmpeg settings
            if (settings.ffmpeg?.nativePath) {
                localStorage.setItem('ffmpeg_native_path', settings.ffmpeg.nativePath);
            }
            
            // Apply camera settings
            if (settings.camera) {
                if (settings.camera.position) localStorage.setItem('camera_position', settings.camera.position);
                if (settings.camera.size) localStorage.setItem('camera_size', settings.camera.size);
                if (settings.camera.shape) localStorage.setItem('camera_shape', settings.camera.shape);
            }
            
            // Apply recording settings
            if (settings.recording) this.recordingManager.applyRecordingPreferences(settings.recording);

            // Apply UI settings
            if (settings.ui) {
                if (typeof settings.ui.darkTextTheme === 'boolean') {
                    localStorage.setItem('websim_dark_text_theme', settings.ui.darkTextTheme.toString());
                    document.body.classList.toggle('dark-text-theme', settings.ui.darkTextTheme);
                }
            }
            
            console.log('📂 Settings imported from:', settings._meta);
            alert(`✅ Settings loaded successfully!\nFrom: ${settings._meta.app} #${settings._meta.collectionId}\nExported: ${new Date(settings._meta.exportedAt).toLocaleString()}`);
            
        } catch (err) {
            console.error('❌ Failed to load settings:', err);
            alert('❌ Failed to load settings file. Please check the file format.');
        }
    }
    
    /**
     * Setup Export/Import Shortcuts buttons
     */
    setupShortcutExportImport() {
        const exportBtn = document.getElementById('exportShortcutsBtn');
        const importBtn = document.getElementById('importShortcutsBtn');
        const importInput = document.getElementById('importShortcutsInput');
        
        if (exportBtn) {
            exportBtn.addEventListener('click', () => this.exportShortcuts());
        }
        
        if (importBtn && importInput) {
            importBtn.addEventListener('click', () => importInput.click());
            importInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    this.importShortcuts(file);
                    importInput.value = ''; // Reset for re-import
                }
            });
        }
    }
    
    /**
     * Export keyboard shortcuts only to JSON
     */
    exportShortcuts() {
        if (!this.shortcutManager) {
            alert('❌ Shortcut manager not available');
            return;
        }
        
        const shortcuts = {
            _meta: {
                type: 'keyboard-shortcuts',
                app: 'Streaming Studio',
                collectionId: '01',
                version: '1.0',
                exportedAt: new Date().toISOString(),
                count: Object.keys(this.shortcutManager.shortcuts).length
            },
            shortcuts: this.shortcutManager.shortcuts
        };
        
        const blob = new Blob([JSON.stringify(shortcuts, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `streaming-studio-shortcuts-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        console.log('⌨️ Shortcuts exported:', shortcuts._meta);
    }
    
    /**
     * Import keyboard shortcuts from JSON file
     */
    async importShortcuts(file) {
        try {
            const text = await file.text();
            const data = JSON.parse(text);
            
            // Validate it's a shortcuts file
            if (!data._meta || data._meta.type !== 'keyboard-shortcuts') {
                alert('❌ Invalid shortcuts file. Please select a keyboard shortcuts JSON.');
                return;
            }
            
            if (!data.shortcuts || typeof data.shortcuts !== 'object') {
                alert('❌ No shortcuts found in file.');
                return;
            }
            
            // Apply shortcuts
            if (this.shortcutManager) {
                this.shortcutManager.shortcuts = { ...this.shortcutManager.shortcuts, ...data.shortcuts };
                this.shortcutManager.saveShortcuts();
                this.shortcutManager.updateInlineDisplays();
                this.updateShortcutLabels();
            }
            
            console.log('⌨️ Shortcuts imported from:', data._meta);
            alert(`✅ Shortcuts imported successfully!\n${data._meta.count} shortcuts loaded.\nFrom: ${data._meta.app} #${data._meta.collectionId}`);
            
        } catch (err) {
            console.error('❌ Failed to import shortcuts:', err);
            alert('❌ Failed to import shortcuts file. Please check the file format.');
        }
    }
    
    async initializeWebSimAPI() {
        try {
            const apiDetectionTimeout = 2000; // milliseconds
            
            // Check for native browser screen recording capabilities first
            if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
                console.log('Native screen recording API available');
                this.websimAPI = {
                    startRecording: async (options) => {
                        // This will be handled by the RecordingManager using MediaRecorder API
                        return { success: true, sessionId: 'native-' + Date.now() };
                    },
                    stopRecording: async (sessionId) => {
                        return { success: true, recordingUrl: null };
                    },
                    getStatus: async (sessionId) => {
                        return { status: 'recording', duration: this.recordingStartTime ? Date.now() - this.recordingStartTime : 0 };
                    }
                };
                return;
            }
            
            // Check for WebSim-specific recording APIs
            if (typeof window.websim !== 'undefined' && window.websim.screenRecorder) {
                console.log('WebSim Screen Recorder API detected');
                this.websimAPI = window.websim.screenRecorder;
            } else if (typeof WebSim !== 'undefined' && WebSim.screenRecorder) {
                console.log('WebSim Screen Recorder API (global) detected');
                this.websimAPI = WebSim.screenRecorder;
            } else if (typeof window.websim !== 'undefined' && window.websim.recording) {
                console.log('WebSim Recording API detected');
                this.websimAPI = window.websim.recording;
            } else {
                console.log('No supported recording API available, using enhanced fallback');
                this.websimAPI = this.createEnhancedFallbackAPI();
            }
        } catch (error) {
            console.error('Error initializing WebSim API:', error);
            this.websimAPI = this.createEnhancedFallbackAPI();
        }
    }
    
    createEnhancedFallbackAPI() {
        return {
            startRecording: async (options) => {
                console.log('Enhanced fallback recording started with options:', options);
                
                const simulationDelay = 500;
                
                // Simulate API processing
                await new Promise(resolve => setTimeout(resolve, simulationDelay));
                
                throw new Error('Screen recording not supported. Please use a browser that supports getDisplayMedia API or enable screen sharing permissions.');
            },
            stopRecording: async (sessionId) => {
                console.log('Enhanced fallback recording stopped for session:', sessionId);
                return { success: false, error: 'Recording not supported' };
            },
            getStatus: async (sessionId) => {
                return { status: 'unsupported', duration: 0 };
            }
        };
    }
    
    createFallbackAPI() {
        // Keep the old fallback for compatibility
        return this.createEnhancedFallbackAPI();
    }
    
    async loadContent() {
        const url = this.urlInput.value.trim();
        if (!url) return;
        
        this.updateStatus('Loading...', 'loading');
        
        try {
            // Ensure contentFrame exists before loading
            this.ensureContentFrameExists();
            
            if (!this.contentFrame) {
                console.error('❌ Cannot load content - contentFrame not available');
                this.updateStatus('Load Error - No iframe', 'error');
                return;
            }
            
            let validUrl = url;
            if (!url.startsWith('http://') && !url.startsWith('https://') && url !== 'about:blank') {
                validUrl = 'https://' + url;
            }
            
            this.contentFrame.src = validUrl;
            this.welcomeScreen.style.display = 'none';
            
            // Use working version approach - simple CSS layout for ALL formats
            this.contentFrame.style.display = 'block';
            this.contentFrame.style.width = '100%';
            this.contentFrame.style.height = '100%';
            this.contentFrame.style.border = 'none';
            this.contentFrame.style.background = 'white';
            
            console.log('📺 Applied working version iframe styles (all formats)');
            
            console.log('📺 Loading content:', validUrl);
            
            this.contentFrame.onload = () => {
                this.updateStatus('Content Loaded', 'ready');
                console.log('📺 Content loaded successfully');
                
                // Update size display with zoom info for fixed formats
                const recordingSize = document.getElementById('recordingSize');
                if (recordingSize && recordingSize.value !== 'auto') {
                    const [width, height] = recordingSize.value.split('x').map(Number);
                    if (width && height) {
                        // Fixed format - show with zoom info
                        this.updateCurrentSizeDisplay(width, height, false);
                    }
                }
            };
            
            this.contentFrame.onerror = () => {
                this.updateStatus('Load Failed', 'error');
                console.error('📺 Failed to load content:', validUrl);
                this.showWelcomeScreen();
            };
            
            // Debug timeout to check if iframe is loading
            setTimeout(() => {
                const frameRect = this.contentFrame.getBoundingClientRect();
                console.log('📺 Iframe bounds after 2s:', frameRect);
                console.log('📺 Iframe src:', this.contentFrame.src);
                console.log('📺 Iframe display:', this.contentFrame.style.display);
            }, 2000);
            
        } catch (error) {
            console.error('Error loading content:', error);
            this.updateStatus('Load Error', 'error');
            this.showWelcomeScreen();
        }
    }
    
    /**
     * Opens the Mask Editor - can open empty or with file picker
     * Can be triggered by button click or Shift+M keyboard shortcut
     */
    openMaskEditorWithPicker(skipPicker = false) {
        console.log('🎭 Opening Mask Editor...');
        
        // If skipPicker, open empty editor directly
        if (skipPicker) {
            if (this.recordingManager) {
                this.recordingManager.openMaskEditor(null, null, false);
            }
            return;
        }
        
        // Create hidden file input
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'video/*,audio/*';
        fileInput.style.display = 'none';
        document.body.appendChild(fileInput);
        
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const url = URL.createObjectURL(file);
                const isAudio = file.type.startsWith('audio/');
                
                console.log(`🎭 Loading ${isAudio ? 'audio' : 'video'} file: ${file.name}`);
                
                // Open Mask Editor with the loaded file
                if (this.recordingManager) {
                    this.recordingManager.openMaskEditor(url, file.name, isAudio);
                } else {
                    console.error('❌ Recording Manager not available');
                    alert('❌ Recording Manager is not loaded. Please refresh the page.');
                }
            } else {
                // No file selected - open empty editor
                if (this.recordingManager) {
                    this.recordingManager.openMaskEditor(null, null, false);
                }
            }
            
            // Clean up file input
            document.body.removeChild(fileInput);
        });
        
        // Also allow cancellation - open empty editor
        fileInput.addEventListener('cancel', () => {
            console.log('🎭 File picker cancelled - opening empty editor');
            document.body.removeChild(fileInput);
            if (this.recordingManager) {
                this.recordingManager.openMaskEditor(null, null, false);
            }
        });
        
        // Trigger file picker
        fileInput.click();
    }

    
    centerIframe() {
        // Ensure contentFrame exists before styling
        this.ensureContentFrameExists();
        
        if (!this.contentFrame) {
            console.warn('⚠️ Cannot center iframe - contentFrame not available');
            return;
        }
        
        // Check if Auto format is active - don't center if smart positioning is active
        const recordingSize = document.getElementById('recordingSize');
        const isAutoFormat = recordingSize && recordingSize.value === 'auto';
        
        if (!isAutoFormat) {
            // Only center for fixed formats, not Auto format
            this.contentFrame.style.margin = '20px auto';
            this.contentFrame.style.display = 'block';
            this.contentFrame.style.border = '2px solid rgba(102, 126, 234, 0.3)';
            this.contentFrame.style.borderRadius = '8px';
            this.contentFrame.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.3)';
        }
    }
    
    refreshUIState() {
        // Refresh the contentFrame reference in case it was recreated
        const newContentFrame = document.getElementById('contentFrame');
        if (newContentFrame && newContentFrame !== this.contentFrame) {
            this.contentFrame = newContentFrame;
            console.log('🔄 Main app refreshed contentFrame reference');
        }
        
        // Update UI to show the iframe content instead of welcome screen
        if (this.contentFrame && this.contentFrame.src && this.contentFrame.src !== 'about:blank') {
            this.showIframeContent();
        }
    }
    
    showIframeContent() {
        if (!this.contentFrame) return;
        
        // Hide welcome screen and show iframe
        if (this.welcomeScreen) {
            this.welcomeScreen.style.display = 'none';
        }
        this.contentFrame.style.display = 'block';
        this.centerIframe();
        
        console.log('✅ Switched to iframe content view');
    }
    
    async handleMainMediaUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        try {
            const maxMediaSize = 200 * 1024 * 1024; // 200MB limit for main content media
            const supportedVideoTypes = [
                'video/mp4', 'video/webm', 'video/ogg', 'video/avi', 'video/mov', 
                'video/wmv', 'video/flv', 'video/mkv', 'video/3gp', 'video/m4v',
                'video/quicktime', 'video/x-msvideo'
            ];
            const supportedAudioTypes = [
                'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/aac', 
                'audio/m4a', 'audio/webm', 'audio/flac', 'audio/wma'
            ];
            
            if (file.size > maxMediaSize) {
                alert('Media file too large. Maximum allowed size is 200MB.');
                return;
            }
            
            const fileType = file.type;
            const isVideo = supportedVideoTypes.includes(fileType) || this.isVideoFileByExtension(file.name);
            const isAudio = supportedAudioTypes.includes(fileType) || this.isAudioFileByExtension(file.name);
            
            if (!isVideo && !isAudio) {
                alert('Unsupported media format. Please select a video or audio file.');
                return;
            }
            
            this.updateStatus('Loading Media...', 'loading');
            
            const reader = new FileReader();
            reader.onload = async (e) => {
                const mediaData = {
                    type: fileType || (isVideo ? 'video/mp4' : 'audio/mpeg'),
                    data: e.target.result,
                    name: file.name,
                    size: file.size,
                    isVideo: isVideo,
                    isAudio: isAudio
                };
                
                // Update media info display
                this.updateMediaInfoDisplay(mediaData);
                
                // Load media into content area
                await this.loadMediaContent(mediaData);
                
                console.log(`Main media loaded: ${file.name} (${isVideo ? 'video' : 'audio'})`);
            };
            
            reader.readAsDataURL(file);
            
        } catch (error) {
            console.error('Error handling main media upload:', error);
            alert('Error loading media file: ' + error.message);
            this.updateStatus('Media Load Error', 'error');
        }
    }
    
    updateMediaInfoDisplay(mediaData) {
        if (this.mediaFileName) {
            this.mediaFileName.textContent = ` ${mediaData.name}`;
        }
        if (this.mediaFileSize) {
            this.mediaFileSize.textContent = `(${this.formatFileSize(mediaData.size)})`;
        }
        if (this.mediaInfoDisplay) {
            this.mediaInfoDisplay.style.display = 'block';
        }
    }
    
    async loadMediaContent(mediaData) {
        try {
            // Hide welcome screen and clear existing content
            this.welcomeScreen.style.display = 'none';
            this.contentFrame.style.display = 'none';
            
            // Create media element
            let mediaElement;
            const { type, data, isVideo, isAudio, name, isEmbed } = mediaData;
            
            // Check if this is an embed URL (YouTube, Vimeo, etc.)
            if (isEmbed) {
                console.log(`🎬 Loading embed content: ${data}`);
                this.contentFrame.src = data;
                this.contentFrame.style.display = 'block';
                
                // Add embed styling
                this.contentFrame.style.width = '100%';
                this.contentFrame.style.height = '100%';
                this.contentFrame.style.border = 'none';
                this.contentFrame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
                this.contentFrame.allowFullscreen = true;
                
                this.currentMediaType = 'embed';
                this.updateStatus('Embed Loaded', 'success');
                return;
            }
            
            if (isVideo) {
                mediaElement = document.createElement('video');
                mediaElement.src = data;
                
                // Add error handling for unsupported formats
                mediaElement.addEventListener('error', (e) => {
                    console.error('❌ Video load error:', e);
                    const errorMsg = mediaElement.error ? 
                        `Error code: ${mediaElement.error.code} - ${this.getMediaErrorMessage(mediaElement.error.code)}` : 
                        'Unknown error';
                    
                    // Show error message
                    const errorDiv = document.createElement('div');
                    errorDiv.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;background:#1a202c;color:white;padding:40px;text-align:center;';
                    errorDiv.innerHTML = `
                        <div style="font-size:64px;margin-bottom:20px;">⚠️</div>
                        <h2 style="margin:0 0 10px 0;">Video Format Not Supported</h2>
                        <p style="opacity:0.7;margin:0 0 20px 0;">${errorMsg}</p>
                        <p style="opacity:0.5;font-size:14px;margin:0;">File: ${name}</p>
                        <p style="opacity:0.5;font-size:12px;margin:10px 0 0 0;">💡 Tip: Convert to MP4/WebM format or add a fallback URL</p>
                    `;
                    this.contentArea.innerHTML = '';
                    this.contentArea.appendChild(errorDiv);
                });
                
                mediaElement.controls = !this.hideMediaControls.checked;
                mediaElement.controlsList = this.hideMediaControls.checked ? 'nodownload nofullscreen noremoteplayback' : '';
                mediaElement.disablePictureInPicture = this.hideMediaControls.checked;
                mediaElement.disableRemotePlayback = this.hideMediaControls.checked;
                
                if (this.hideMediaControls.checked) {
                    mediaElement.oncontextmenu = (e) => e.preventDefault();
                    mediaElement.style.pointerEvents = 'none';
                    mediaElement.addEventListener('contextmenu', (e) => e.preventDefault());
                    mediaElement.addEventListener('selectstart', (e) => e.preventDefault());
                    mediaElement.style.webkitUserSelect = 'none';
                    mediaElement.style.userSelect = 'none';
                }
                
                mediaElement.autoplay = true; // Always autoplay for better UX
                mediaElement.muted = false; // Allow audio for main content

                if (this.maintainAspectRatio.checked) {
                    try {
                        const dimensions = await this.extractVideoDimensions(data);
                        if (dimensions.width && dimensions.height) {
                            const aspectRatio = dimensions.width / dimensions.height;
                            mediaElement.style.aspectRatio = aspectRatio;
                            mediaElement.style.objectFit = 'contain';
                            console.log(`Video aspect ratio applied: ${aspectRatio}`);
                        }
                    } catch (error) {
                        console.warn('Could not extract video dimensions:', error);
                    }
                }
                
                mediaElement.style.width = '100%';
                mediaElement.style.height = '100%';
                mediaElement.style.maxWidth = '100%';
                mediaElement.style.maxHeight = '100%';
                
            } else if (isAudio) {
                // Create audio player container
                const audioContainer = document.createElement('div');
                audioContainer.style.display = 'flex';
                audioContainer.style.flexDirection = 'column';
                audioContainer.style.alignItems = 'center';
                audioContainer.style.justifyContent = 'center';
                audioContainer.style.height = '100%';
                audioContainer.style.background = 'linear-gradient(135deg, #2d3748 0%, #1a202c 100%)';
                audioContainer.style.color = 'white';
                
                audioContainer.innerHTML = `
                    <div style="text-align: center; margin-bottom: 30px;">
                        <div style="font-size: 64px; margin-bottom: 20px;"></div>
                        <h2 style="margin: 0 0 10px 0; font-size: 24px;">${name}</h2>
                        <p style="margin: 0; opacity: 0.7;">Audio Player</p>
                    </div>
                `;
                
                const audio = document.createElement('audio');
                audio.src = data;
                
                audio.controls = !this.hideMediaControls.checked;
                audio.controlsList = this.hideMediaControls.checked ? 'nodownload noremoteplayback' : '';
                audio.disableRemotePlayback = this.hideMediaControls.checked;
                
                if (this.hideMediaControls.checked) {
                    audio.oncontextmenu = (e) => e.preventDefault();
                    audio.style.pointerEvents = 'none';
                    audio.addEventListener('contextmenu', (e) => e.preventDefault());
                    audio.addEventListener('selectstart', (e) => e.preventDefault());
                    audio.style.webkitUserSelect = 'none';
                    audio.style.userSelect = 'none';
                }
                
                audio.autoplay = true; // Always autoplay for better UX
                audio.style.width = '80%';
                audio.style.maxWidth = '600px';
                
                audioContainer.appendChild(audio);
                mediaElement = audioContainer;
            }
            
            // Clear content display and add media element
            this.contentDisplay.innerHTML = '';
            this.contentDisplay.appendChild(mediaElement);
            
            // Show the Stop & Close button
            this.showStopAndCloseButton(mediaElement, isVideo, isAudio);
            
            this.updateStatus('Media Loaded', 'ready');
            
        } catch (error) {
            console.error('Error loading media content:', error);
            this.updateStatus('Media Load Error', 'error');
            this.showWelcomeScreen();
        }
    }
    
    isVideoFileByExtension(filename) {
        const videoExtensions = ['.mp4', '.webm', '.ogg', '.avi', '.mov', '.wmv', '.flv', '.mkv', '.3gp', '.m4v'];
        const extension = filename.toLowerCase().substring(filename.lastIndexOf('.'));
        return videoExtensions.includes(extension);
    }
    
    isAudioFileByExtension(filename) {
        const audioExtensions = ['.mp3', '.wav', '.ogg', '.aac', '.m4a', '.webm', '.flac', '.wma'];
        const extension = filename.toLowerCase().substring(filename.lastIndexOf('.'));
        return audioExtensions.includes(extension);
    }
    
    extractVideoDimensions(dataUrl) {
        return new Promise((resolve, reject) => {
            const video = document.createElement('video');
            video.onloadedmetadata = () => {
                resolve({
                    width: video.videoWidth,
                    height: video.videoHeight
                });
            };
            video.onerror = () => {
                reject(new Error('Failed to load video for dimension extraction'));
            };
            setTimeout(() => {
                reject(new Error('Video dimension extraction timeout'));
            }, 5000);
            video.src = dataUrl;
        });
    }

    showStopAndCloseButton(mediaElement, isVideo, isAudio) {
        // Store current media info for the stop and close functionality
        this.currentMediaElement = mediaElement;
        this.currentMediaIsVideo = isVideo;
        this.currentMediaIsAudio = isAudio;
        
        // Show the stop & close button
        if (this.stopAndCloseMediaBtn) {
            this.stopAndCloseMediaBtn.style.display = 'block';
        }
    }

    stopAndCloseMedia() {
        try {
            console.log('⏹️🔄 Stopping and closing media player...');
            
            // Stop the media first
            if (this.currentMediaElement) {
                if (this.currentMediaIsVideo) {
                    const video = this.currentMediaElement;
                    if (video) {
                        video.pause();
                        video.currentTime = 0;
                        console.log('⏹️ Main video playback stopped');
                    }
                } else if (this.currentMediaIsAudio) {
                    // For audio container, find the audio element
                    const audio = this.currentMediaElement.querySelector('audio');
                    if (audio) {
                        audio.pause();
                        audio.currentTime = 0;
                        console.log('⏹️ Main audio playback stopped');
                    }
                }
            }
            
            // Clear content display
            this.contentDisplay.innerHTML = '';
            
            // Hide the stop & close button
            if (this.stopAndCloseMediaBtn) {
                this.stopAndCloseMediaBtn.style.display = 'none';
            }
            
            // Check for active display items first - use replay if available
            let contentRestored = false;
            
            if (this.hasActiveDisplayItems()) {
                console.log(`🔄 Active display items found (${this.uiManager.activeItems.length}) - using replay instead of URL restoration`);
                
                // Replay the most recent active item
                const replaySuccess = this.replayMostRecentActiveItem();
                
                if (replaySuccess) {
                    // Hide welcome screen since we're displaying content
                    this.welcomeScreen.style.display = 'none';
                    if (this.contentFrame) {
                        this.contentFrame.style.display = 'none';
                    }
                    contentRestored = true;
                } else {
                    console.warn('⚠️ Replay failed, falling back to URL restoration');
                }
            }
            
            // No active items or replay failed - restore previous state (URL or welcome screen)
            if (!contentRestored) {
                const urlInput = document.getElementById('urlInput');
                const currentUrl = urlInput ? urlInput.value.trim() : '';
                
                // Ensure contentFrame reference is valid and exists in DOM
                this.ensureContentFrameExists();
                
                if (currentUrl && this.isValidUrl(currentUrl)) {
                    console.log(`🔗 No active items - restoring main content frame with URL: ${currentUrl}`);
                    if (this.contentFrame) {
                        this.contentFrame.src = currentUrl;
                        this.contentFrame.style.display = 'block';
                        this.welcomeScreen.style.display = 'none';
                    } else {
                        console.error('❌ ContentFrame not found after restoration attempt');
                        this.showWelcomeScreen();
                    }
                } else {
                    console.log('🏠 No active items or URL - restoring welcome screen');
                    this.showWelcomeScreen();
                    if (this.contentFrame) {
                        this.contentFrame.style.display = 'none';
                    }
                }
            }
            
            // Restore camera and audio with proper z-index layering
            setTimeout(() => {
                this.restoreMainCameraAndAudioLayering();
            }, 300); // Delay to ensure content is restored
            
            // Clear media references
            this.currentMediaElement = null;
            this.currentMediaIsVideo = false;
            this.currentMediaIsAudio = false;
            
            this.updateStatus('Media player closed', 'ready');
            
        } catch (error) {
            console.error('Error stopping and closing media:', error);
            this.showWelcomeScreen();
        }
    }

    isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (_) {
            return false;
        }
    }

    hasActiveDisplayItems() {
        return this.uiManager && 
               this.uiManager.activeItems && 
               this.uiManager.activeItems.length > 0;
    }

    getMostRecentActiveItem() {
        if (!this.hasActiveDisplayItems()) {
            return null;
        }
        return this.uiManager.activeItems[this.uiManager.activeItems.length - 1];
    }

    replayMostRecentActiveItem() {
        const mostRecentItem = this.getMostRecentActiveItem();
        if (mostRecentItem && this.uiManager.reDisplayActiveItem) {
            console.log(`🎬 Replaying most recent active item: ${mostRecentItem.type} (ID: ${mostRecentItem.id})`);
            this.uiManager.reDisplayActiveItem(mostRecentItem);
            return true;
        }
        return false;
    }

    restoreMainCameraAndAudioLayering() {
        try {
            console.log('📹🎵 Restoring main camera and audio with proper layering...');
            
            // Ensure camera frame appears with high z-index
            const cameraFrame = document.getElementById('cameraFrame');
            if (cameraFrame) {
                cameraFrame.style.zIndex = '1000';
                cameraFrame.style.position = 'fixed';
                console.log('📹 Main camera frame layered properly (z-index: 1000)');
            }
            
            // Ensure audio visualizer appears with high z-index
            const audioVisualizerFrame = document.getElementById('audioVisualizerFrame');
            if (audioVisualizerFrame) {
                audioVisualizerFrame.style.zIndex = '1001';
                audioVisualizerFrame.style.position = 'fixed';
                console.log('🎵 Main audio visualizer layered properly (z-index: 1001)');
            }
            
            // Restart camera if it's not already active
            if (this.cameraManager && this.cameraManager.initializeCamera) {
                console.log('📹 Attempting to restore main camera access...');
                this.cameraManager.initializeCamera();
            }
            
            // Restart audio visualizer if it's not already active
            if (this.audioVisualizationManager && this.audioVisualizationManager.initializeVisualization) {
                console.log('🎵 Attempting to restore main audio visualizer...');
                this.audioVisualizationManager.initializeVisualization();
            }
            
        } catch (error) {
            console.error('Error restoring main camera/audio layering:', error);
        }
    }
    
    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
    
    getMediaErrorMessage(errorCode) {
        const errorMessages = {
            1: 'MEDIA_ERR_ABORTED - Playback aborted by user',
            2: 'MEDIA_ERR_NETWORK - Network error while loading',
            3: 'MEDIA_ERR_DECODE - Media decoding failed (unsupported format)',
            4: 'MEDIA_ERR_SRC_NOT_SUPPORTED - Media format not supported'
        };
        return errorMessages[errorCode] || 'Unknown media error';
    }

    showWelcomeScreen() {
        this.contentFrame.style.display = 'none';
        const mediaElements = this.contentDisplay.querySelectorAll('video, audio, div');
        mediaElements.forEach(el => {
            if (el !== this.welcomeScreen && el !== this.contentFrame) {
                el.remove();
            }
        });
        this.welcomeScreen.style.display = 'flex';
        if (this.mediaInfoDisplay) {
            this.mediaInfoDisplay.style.display = 'none';
        }
    }

    updateStatus(text, type) {
        // Status indicator removed from UI - using console logging instead
        const statusEmoji = {
            'ready': '✅',
            'loading': '⏳',
            'recording': '🔴',
            'error': '❌'
        };
        
        console.log(`${statusEmoji[type] || 'ℹ️'} Status: ${text}`);
        
        // Optional: Could add a small toast notification instead
        // this.showToast?.(text, type);
    }
    
    handleResize() {
        try {
            // Check if Auto format is active
            const recordingSize = document.getElementById('recordingSize');
            const isAutoFormat = recordingSize && recordingSize.value === 'auto';
            
            if (isAutoFormat) {
                // Update size display with new dimensions (Auto format)
                const contentDisplay = document.getElementById('contentDisplay');
                if (contentDisplay) {
                    const displayRect = contentDisplay.getBoundingClientRect();
                    const width = Math.round(displayRect.width);
                    const height = Math.round(displayRect.height);
                    this.updateCurrentSizeDisplay(width, height, true);
                }
                
                // Reapply iframe positioning if content is loaded
                if (this.contentFrame && this.contentFrame.style.display !== 'none') {
                    console.log('📺 Window resized - reapplying Auto iframe positioning');
                    setTimeout(() => this.applySmartIframePositioning(), 100);
                }
            } else {
                // Fixed format: apply auto-fit with aspect ratio (caps at chosen format)
                this.applyRecordingFormatSize();
            }
            
            this.safeManagerCall('cameraManager', 'handleResize');
            this.safeManagerCall('uiManager', 'handleResize');
        } catch (error) {
            console.error('Resize handling error:', error);
        }
    }
    
    // Smart API Clipboard Integration
    initializeClipboardMonitoring() {
        console.log('Initializing Smart API clipboard monitoring...');
        
        // Add keyboard shortcut for clipboard import (Ctrl+Shift+V)
        document.addEventListener('keydown', async (e) => {
            if (e.ctrlKey && e.shiftKey && e.key === 'V') {
                e.preventDefault();
                await this.handleClipboardAPIImport();
            }
        });
        
        // Receive preferences from the hosted API Settings frame.
        window.addEventListener('message', (event) => {
            if (!window.StudioApiSettings.isTrustedMessage(event)) return;
            if (event.data?.type === 'smart-widget' && event.data.action === 'settings-saved') {
                window.StudioApiSettings.savePreferences(event.data.data);
            }
        });
    }
    
    async handleClipboardAPIImport() {
        try {
            const result = await this.clipboardManager.loadFromClipboard();
            if (result.success) {
                this.showNotification(`✅ API Settings Imported: ${result.message}`, 'success');
            } else {
                this.showNotification(`❌ Import Failed: ${result.message}`, 'error');
            }
        } catch (error) {
            this.showNotification(`❌ Clipboard import error: ${error.message}`, 'error');
            console.error('Clipboard import error:', error);
        }
    }
    
    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        
        // Add styles
        Object.assign(notification.style, {
            position: 'fixed',
            top: '20px',
            right: '20px',
            padding: '12px 16px',
            borderRadius: '8px',
            color: 'white',
            fontWeight: '500',
            fontSize: '14px',
            zIndex: '10000',
            minWidth: '300px',
            maxWidth: '500px',
            wordWrap: 'break-word',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            transform: 'translateX(100%)',
            transition: 'transform 0.3s ease, opacity 0.3s ease',
            opacity: '0'
        });
        
        // Set background color based on type
        const colors = {
            success: '#22c55e',
            error: '#ef4444',
            warning: '#f59e0b',
            info: '#3b82f6'
        };
        notification.style.backgroundColor = colors[type] || colors.info;
        
        // Add to DOM
        document.body.appendChild(notification);
        
        // Animate in
        requestAnimationFrame(() => {
            notification.style.transform = 'translateX(0)';
            notification.style.opacity = '1';
        });
        
        // Auto-remove after delay
        setTimeout(() => {
            notification.style.transform = 'translateX(100%)';
            notification.style.opacity = '0';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 4000);
    }
    
    initializeCollapsibleSections() {
        // Handle collapsible section headers
        document.querySelectorAll('.section-header').forEach(header => {
            header.addEventListener('click', () => {
                const section = header.closest('.collapsible');
                if (section) {
                    section.classList.toggle('collapsed');
                }
            });
        });
    }
    
    initializeThemeToggle() {
        const themeToggle = document.getElementById('themeToggleSwitch');
        if (themeToggle) {
            // Initialize theme state from localStorage or default to light
            const savedTheme = localStorage.getItem('theme') || 'light';
            document.documentElement.setAttribute('data-theme', savedTheme);
            
            if (savedTheme === 'dark') {
                themeToggle.classList.add('dark');
            }
            
            // Handle theme toggle clicks
            themeToggle.addEventListener('click', () => {
                const currentTheme = document.documentElement.getAttribute('data-theme');
                const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
                
                document.documentElement.setAttribute('data-theme', newTheme);
                localStorage.setItem('theme', newTheme);
                
                if (newTheme === 'dark') {
                    themeToggle.classList.add('dark');
                } else {
                    themeToggle.classList.remove('dark');
                }
            });
        }
    }
}

// Initialize the application with error handling
document.addEventListener('DOMContentLoaded', () => {
        try {
        console.log('DOM loaded, initializing StreamingStudio...');
        window.streamingStudio = new StreamingStudio();
        
        // Global functions for iframe communication
        window.openLlamaGuideInContainer = function() {
            if (window.streamingStudio && window.streamingStudio.uiManager) {
                window.streamingStudio.uiManager.showLlamaGuideContainer();
            }
        };
        
        // Smart Popup Library global functions
        // NOTE: These extend/override the SmartPopup from smart-popup-library.js
        // Handle both legacy (title, url, options) and modern ({options}) signatures
        window.SmartPopup = {
            show: function(options) {
                if (window.streamingStudio && window.streamingStudio.uiManager) {
                    return window.streamingStudio.uiManager.showSmartPopup(options);
                }
            },
            hide: function() {
                if (window.streamingStudio && window.streamingStudio.uiManager) {
                    window.streamingStudio.uiManager.hideSmartPopup();
                }
            },
            alert: function(title, message, onClose) {
                if (window.streamingStudio && window.streamingStudio.uiManager) {
                    return window.streamingStudio.uiManager.showSmartAlert(title, message, onClose);
                }
            },
            // Supports BOTH signatures:
            // 1. widget({title, url, width, height, ...}) - modern object-based
            // 2. widget('title', 'url', {options}) - legacy positional
            widget: function(titleOrOptions, widgetUrl, options) {
                // Detect which signature is being used
                if (typeof titleOrOptions === 'object' && titleOrOptions !== null) {
                    // Modern object-based signature: widget({...})
                    const opts = titleOrOptions;
                    if (window.SmartWidgetPopup) {
                        return new window.SmartWidgetPopup(opts).show();
                    } else if (window.streamingStudio && window.streamingStudio.uiManager) {
                        return window.streamingStudio.uiManager.showSmartWidget(
                            opts.title || 'Widget',
                            opts.url || '',
                            opts
                        );
                    }
                } else {
                    // Legacy positional signature: widget('title', 'url', {options})
                    if (window.SmartWidgetPopup) {
                        return new window.SmartWidgetPopup({
                            title: titleOrOptions || 'Widget',
                            url: widgetUrl || '',
                            ...(options || {})
                        }).show();
                    } else if (window.streamingStudio && window.streamingStudio.uiManager) {
                        return window.streamingStudio.uiManager.showSmartWidget(titleOrOptions, widgetUrl, options);
                    }
                }
            },
            html: function(title, htmlContent, options) {
                if (window.streamingStudio && window.streamingStudio.uiManager) {
                    return window.streamingStudio.uiManager.showSmartHTML(title, htmlContent, options);
                }
            }
        };
        
        // Helper function to extract YouTube video ID
        window.extractYouTubeVideoId = function(url) {
            const patterns = [
                /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/,
                /youtube\.com\/embed\/([^&\n?#]+)/,
                /youtube\.com\/v\/([^&\n?#]+)/
            ];
            
            for (const pattern of patterns) {
                const match = url.match(pattern);
                if (match && match[1]) {
                    return match[1];
                }
            }
            return null;
        };
        
        // Global media loading function for playlist manager (handles data URLs, blob URLs, and direct video URLs)
        window.loadMediaFromDataURL = async function(dataUrlOrPath, fileName) {
            if (window.streamingStudio) {
                try {
                    // Stop any currently playing media first
                    const studio = window.streamingStudio;
                    if (studio.currentMediaElement) {
                        if (studio.currentMediaIsVideo && studio.currentMediaElement.pause) {
                            studio.currentMediaElement.pause();
                            studio.currentMediaElement.currentTime = 0;
                        } else if (studio.currentMediaIsAudio) {
                            const audio = studio.currentMediaElement.querySelector?.('audio');
                            if (audio) {
                                audio.pause();
                                audio.currentTime = 0;
                            }
                        }
                        console.log('⏹️ Stopped previous media before loading new one');
                    }
                    
                    let isVideo, isAudio, fileType, mediaData;
                    
                    // Determine if it's a data URL, blob URL, or regular URL
                    if (dataUrlOrPath.startsWith('data:')) {
                        // Data URL (base64)
                        isVideo = dataUrlOrPath.startsWith('data:video/');
                        isAudio = dataUrlOrPath.startsWith('data:audio/');
                        const typeMatch = dataUrlOrPath.match(/data:([^;]+);/);
                        fileType = typeMatch ? typeMatch[1] : (isVideo ? 'video/mp4' : 'audio/mpeg');
                        
                        mediaData = {
                            type: fileType,
                            data: dataUrlOrPath,
                            name: fileName,
                            size: Math.round(dataUrlOrPath.length * 0.75),
                            isVideo: isVideo,
                            isAudio: isAudio
                        };
                    } else if (dataUrlOrPath.startsWith('blob:')) {
                        // Blob URL (memory efficient)
                        isVideo = fileName.match(/\.(mp4|webm|ogv|mkv|avi|mov)$/i) !== null;
                        isAudio = fileName.match(/\.(mp3|wav|ogg|m4a)$/i) !== null;
                        fileType = isVideo ? 'video/mp4' : (isAudio ? 'audio/mpeg' : 'application/octet-stream');
                        
                        mediaData = {
                            type: fileType,
                            data: dataUrlOrPath,
                            name: fileName,
                            size: 0, // Unknown for blob
                            isVideo: isVideo,
                            isAudio: isAudio
                        };
                    } else {
                        // Regular URL or asset path
                        let processedUrl = dataUrlOrPath;
                        
                        // Convert YouTube URLs to embed format
                        if (dataUrlOrPath.includes('youtube.com/watch') || dataUrlOrPath.includes('youtu.be/')) {
                            const videoId = window.extractYouTubeVideoId(dataUrlOrPath);
                            if (videoId) {
                                processedUrl = `https://www.youtube.com/embed/${videoId}`;
                                console.log(`🔄 Converted YouTube URL to embed: ${processedUrl}`);
                            }
                        }
                        // Convert Vimeo URLs to embed format
                        else if (dataUrlOrPath.includes('vimeo.com/')) {
                            const vimeoId = dataUrlOrPath.match(/vimeo\.com\/(\d+)/);
                            if (vimeoId) {
                                processedUrl = `https://player.vimeo.com/video/${vimeoId[1]}`;
                                console.log(`🔄 Converted Vimeo URL to embed: ${processedUrl}`);
                            }
                        }
                        
                        const ext = dataUrlOrPath.split('.').pop().toLowerCase().split('?')[0]; // Remove query params
                        isVideo = ['mp4', 'webm', 'ogv', 'mkv', 'avi', 'mov', 'wmv', 'flv'].includes(ext);
                        isAudio = ['mp3', 'wav', 'ogg', 'm4a', 'aac'].includes(ext);
                        
                        // Check if it's an embed URL (YouTube, Vimeo, etc.)
                        const isEmbed = processedUrl.includes('/embed/') || processedUrl.includes('player.vimeo.com');
                        
                        fileType = isVideo ? 'video/' + ext : (isAudio ? 'audio/' + ext : 'application/octet-stream');
                        
                        mediaData = {
                            type: fileType,
                            data: processedUrl,
                            name: fileName,
                            size: 0,
                            isVideo: isVideo,
                            isAudio: isAudio,
                            isEmbed: isEmbed  // Flag for iframe embedding
                        };
                    }
                    
                    // Update media info display
                    window.streamingStudio.updateMediaInfoDisplay(mediaData);
                    
                    // Load media into content area
                    await window.streamingStudio.loadMediaContent(mediaData);
                    
                    // Show media info and stop button
                    const mediaInfoDisplay = document.getElementById('mediaInfoDisplay');
                    const stopBtn = document.getElementById('stopAndCloseMediaBtn');
                    if (mediaInfoDisplay) mediaInfoDisplay.style.display = 'flex';
                    if (stopBtn) stopBtn.style.display = 'inline-flex';
                    
                    console.log(`✅ Media loaded: ${fileName}`);
                } catch (error) {
                    console.error('Error loading media:', error);
                }
            }
        };
        
    } catch (error) {
        console.error('Critical initialization error:', error);
        
        // Show user-friendly error message
        const errorMessage = document.createElement('div');
        errorMessage.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(231, 76, 60, 0.95);
            color: white;
            padding: 30px;
            border-radius: 12px;
            text-align: center;
            z-index: 10000;
            max-width: 500px;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
        `;
        
        errorMessage.innerHTML = `
            <h2>🚨 Application Failed to Start</h2>
            <p>The streaming studio encountered a critical error and cannot start properly.</p>
            <p><strong>Technical Details:</strong><br>${error.message}</p>
            <button onclick="window.location.reload()" style="
                margin-top: 20px;
                padding: 10px 20px;
                border: none;
                background: white;
                color: #e74c3c;
                border-radius: 6px;
                cursor: pointer;
                font-weight: bold;
            ">Reload Page</button>
        `;
        
        document.body.appendChild(errorMessage);
    }
});

// Settings Management Functions
function initializeSettingsManagement() {
    const saveBtn = document.getElementById('saveSettingsBtn');
    const loadBtn = document.getElementById('loadSettingsBtn');
    const fileInput = document.getElementById('settingsFileInput');
    
    if (saveBtn) {
        saveBtn.addEventListener('click', saveCurrentSettings);
    }
    
    if (loadBtn) {
        loadBtn.addEventListener('click', () => fileInput?.click());
    }
    
    if (fileInput) {
        fileInput.addEventListener('change', handleSettingsFileLoad);
    }
    
    // Update Kimi and ElevenLabs display when preferences change
    const imgPref = document.getElementById('imgPref');
    const txtPref = document.getElementById('txtPref');
    const ttsPref = document.getElementById('ttsPref');
    const kimiRow = document.getElementById('row-KIMI_API_KEY');
    const elevenlabsRow = document.getElementById('row-ELEVENLABS_API_KEY');
    
    const updateConditionalDisplay = () => {
        // Show Kimi key if selected in img or text preferences
        if (kimiRow) {
            const showKimi = (imgPref?.value === 'kimi') || (txtPref?.value === 'kimi');
            kimiRow.style.display = showKimi ? 'block' : 'none';
        }
        
        // Show ElevenLabs key if selected in TTS preferences
        if (elevenlabsRow) {
            const showElevenLabs = (ttsPref?.value === 'elevenlabs');
            elevenlabsRow.style.display = showElevenLabs ? 'block' : 'none';
        }
    };
    
    if (imgPref) imgPref.addEventListener('change', updateConditionalDisplay);
    if (txtPref) txtPref.addEventListener('change', updateConditionalDisplay);
    if (ttsPref) ttsPref.addEventListener('change', updateConditionalDisplay);
    
    // Initial check
    updateConditionalDisplay();
}

function saveCurrentSettings() {
    try {
        const settings = {
            collectionId: 'SmDeltArt-SmΔrt-Collection',
            version: '1.0.0',
            exportedAt: new Date().toISOString(),
            exportedFrom: 'SmΔrt Streaming Studio',
            apiKeys: {},
            preferences: {}
        };
        
        // Save API keys
        const keyMappings = [
            { id: 'OPENAI_API_KEY', key: 'OPENAI_API_KEY' },
            { id: 'XAI_API_KEY', key: 'XAI_API_KEY' },
            { id: 'KIMI_API_KEY', key: 'KIMI_API_KEY' },
            { id: 'FAL_API_KEY', key: 'FAL_API_KEY' },
            { id: 'GROQ_API_KEY', key: 'GROQ_API_KEY' },
            { id: 'COHERE_API_KEY', key: 'COHERE_API_KEY' },
            { id: 'TOGETHER_API_KEY', key: 'TOGETHER_API_KEY' },
            { id: 'ELEVENLABS_API_KEY', key: 'ELEVENLABS_API_KEY' },
            { id: 'HUGGINGFACE_API_KEY', key: 'HUGGINGFACE_API_KEY' },
            { id: 'GEMINI_API_KEY', key: 'GEMINI_API_KEY' },
            { id: 'OLLAMA_ENDPOINT', key: 'OLLAMA_ENDPOINT' },
            { id: 'DEEPSEEK_API_KEY', key: 'DEEPSEEK_API_KEY' }
        ];
        
        keyMappings.forEach(({ id, key }) => {
            const input = document.getElementById(id);
            if (input && input.value.trim()) {
                settings.apiKeys[key] = input.value.trim();
            }
        });
        
        // Save preferences
        const imgPref = document.getElementById('imgPref');
        const txtPref = document.getElementById('txtPref');
        const ttsPref = document.getElementById('ttsPref');
        
        if (imgPref) settings.preferences.IMG_AI_PREF = imgPref.value;
        if (txtPref) settings.preferences.TXT_AI_PREF = txtPref.value;
        if (ttsPref) settings.preferences.TTS_AI_PREF = ttsPref.value;
        
        // Create and download file
        const blob = new Blob([JSON.stringify(settings, null, 2)], {
            type: 'application/json'
        });
        
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `smart-settings-streaming-studio-${Date.now()}.smart`;
        a.click();
        
        URL.revokeObjectURL(url);
        
        // Show success message
        showSettingsMessage('Settings saved successfully! 💾', 'success');
        
    } catch (error) {
        console.error('Error saving settings:', error);
        showSettingsMessage('Error saving settings: ' + error.message, 'error');
    }
}

function handleSettingsFileLoad(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const settings = JSON.parse(e.target.result);
            loadSettingsFromObject(settings);
            showSettingsMessage('Settings loaded successfully! 📂', 'success');
        } catch (error) {
            console.error('Error loading settings:', error);
            showSettingsMessage('Error loading settings: Invalid file format', 'error');
        }
    };
    reader.readAsText(file);
    
    // Reset file input
    event.target.value = '';
}

function loadSettingsFromObject(settings) {
    // Load API keys
    if (settings.apiKeys) {
        const keyMappings = [
            { id: 'OPENAI_API_KEY', key: 'OPENAI_API_KEY' },
            { id: 'XAI_API_KEY', key: 'XAI_API_KEY' },
            { id: 'KIMI_API_KEY', key: 'KIMI_API_KEY' },
            { id: 'FAL_API_KEY', key: 'FAL_API_KEY' },
            { id: 'GROQ_API_KEY', key: 'GROQ_API_KEY' },
            { id: 'COHERE_API_KEY', key: 'COHERE_API_KEY' },
            { id: 'TOGETHER_API_KEY', key: 'TOGETHER_API_KEY' },
            { id: 'ELEVENLABS_API_KEY', key: 'ELEVENLABS_API_KEY' },
            { id: 'HUGGINGFACE_API_KEY', key: 'HUGGINGFACE_API_KEY' },
            { id: 'GEMINI_API_KEY', key: 'GEMINI_API_KEY' },
            { id: 'OLLAMA_ENDPOINT', key: 'OLLAMA_ENDPOINT' },
            { id: 'DEEPSEEK_API_KEY', key: 'DEEPSEEK_API_KEY' }
        ];
        
        keyMappings.forEach(({ id, key }) => {
            const input = document.getElementById(id);
            if (input && settings.apiKeys[key]) {
                input.value = settings.apiKeys[key];
                // Also save to localStorage
                localStorage.setItem(key, settings.apiKeys[key]);
            }
        });
    }
    
    // Load preferences
    if (settings.preferences) {
        const imgPref = document.getElementById('imgPref');
        const txtPref = document.getElementById('txtPref');
        const ttsPref = document.getElementById('ttsPref');
        
        if (imgPref && settings.preferences.IMG_AI_PREF) {
            imgPref.value = settings.preferences.IMG_AI_PREF;
            localStorage.setItem('IMG_AI_PREF', settings.preferences.IMG_AI_PREF);
        }
        
        if (txtPref && settings.preferences.TXT_AI_PREF) {
            txtPref.value = settings.preferences.TXT_AI_PREF;
            localStorage.setItem('TXT_AI_PREF', settings.preferences.TXT_AI_PREF);
        }
        
        if (ttsPref && settings.preferences.TTS_AI_PREF) {
            ttsPref.value = settings.preferences.TTS_AI_PREF;
            localStorage.setItem('TTS_AI_PREF', settings.preferences.TTS_AI_PREF);
        }
    }
    
    // Update conditional display after loading
    const imgPrefEl = document.getElementById('imgPref');
    const txtPrefEl = document.getElementById('txtPref');
    const ttsPrefEl = document.getElementById('ttsPref');
    const kimiRow = document.getElementById('row-KIMI_API_KEY');
    const elevenlabsRow = document.getElementById('row-ELEVENLABS_API_KEY');
    
    if (kimiRow) {
        const showKimi = (imgPrefEl?.value === 'kimi') || (txtPrefEl?.value === 'kimi');
        kimiRow.style.display = showKimi ? 'block' : 'none';
    }
    
    if (elevenlabsRow) {
        const showElevenLabs = (ttsPrefEl?.value === 'elevenlabs');
        elevenlabsRow.style.display = showElevenLabs ? 'block' : 'none';
    }
}

function showSettingsMessage(message, type) {
    // Create message element
    const messageDiv = document.createElement('div');
    messageDiv.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
        padding: 12px 20px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        transition: all 0.3s ease;
        ${type === 'success' ? 
            'background: linear-gradient(135deg, #48bb78, #38a169); color: white;' : 
            'background: linear-gradient(135deg, #f56565, #e53e3e); color: white;'}
    `;
    messageDiv.textContent = message;
    
    document.body.appendChild(messageDiv);
    
    // Animate in
    setTimeout(() => {
        messageDiv.style.transform = 'translateX(0)';
        messageDiv.style.opacity = '1';
    }, 100);
    
    // Remove after delay
    setTimeout(() => {
        messageDiv.style.transform = 'translateX(100%)';
        messageDiv.style.opacity = '0';
        setTimeout(() => {
            if (messageDiv.parentNode) {
                messageDiv.parentNode.removeChild(messageDiv);
            }
        }, 300);
    }, 3000);
}

// Initialize settings management when DOM is ready
document.addEventListener('DOMContentLoaded', initializeSettingsManagement);
