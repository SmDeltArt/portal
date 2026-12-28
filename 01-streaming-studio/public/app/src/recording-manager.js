import { configureRecordingFormatSelect, createRecordingResult, getOutputForMimeType } from "./recording-format-resolver.js";
import { prepareRecordingSession, readRecordingSelection } from "./recording-session.js";
export default class RecordingManager {
    constructor(app) {
        this.app = app;
        this.isRecording = false;
        this.isPaused = false;
        this.recordingStartTime = null;
        this.pausedDuration = 0;
        this.recordingTimerInterval = null;
        this.websimRecordingSession = null;
        this.mediaRecorder = null;
        this.recordedChunks = [];
        
        // Auto-save / Chunked recording
        this.autosaveInterval = 0; // seconds, 0 = disabled
        this.autosaveTimer = null;
        this.maxChunkSizeMB = 1000; // 1GB default
        this.savedChunks = []; // Array of saved chunk blobs/URLs
        this.currentChunkIndex = 0;
        this.lastAutosaveTime = null;
        
        // Clean up any duplicated FFmpeg path in localStorage on startup
        this.cleanupFFmpegPath();
        
        // Load recording start mode setting
        this.loadRecordingSettings();
        
        this.initializeElements();
        this.bindEvents();
        this.initializeAutosaveConfig();
    }
    
    // Utility to detect and fix duplicated folder names in FFmpeg path
    cleanupFFmpegPath() {
        const storedPath = localStorage.getItem('ffmpeg_native_path');
        if (!storedPath) return;
        
        // Check for common duplication patterns like:
        // C:\folder\folder\bin\ffmpeg.exe -> C:\folder\bin\ffmpeg.exe
        const pathParts = storedPath.split('\\');
        const cleanParts = [];
        
        for (let i = 0; i < pathParts.length; i++) {
            // Skip if current part is same as previous (duplication)
            if (i > 0 && pathParts[i] === pathParts[i - 1]) {
                console.log(`🔧 FFmpeg path cleanup: removing duplicated folder "${pathParts[i]}"`);
                continue;
            }
            cleanParts.push(pathParts[i]);
        }
        
        const cleanPath = cleanParts.join('\\');
        if (cleanPath !== storedPath) {
            console.log(`🔧 FFmpeg path cleaned: "${storedPath}" → "${cleanPath}"`);
            localStorage.setItem('ffmpeg_native_path', cleanPath);
            
            // Also update any visible input fields
            const pathInput = document.getElementById('ffmpegPathInput');
            const modalPathInput = document.getElementById('modalFFmpegPathInput');
            if (pathInput) pathInput.value = cleanPath;
            if (modalPathInput) modalPathInput.value = cleanPath;
        }
    }
    
    // Get clean FFmpeg path (with duplication removal)
    getFFmpegPath() {
        const storedPath = localStorage.getItem('ffmpeg_native_path') || 'ffmpeg';
        
        // Quick check for duplicate folders
        const pathParts = storedPath.split('\\');
        const cleanParts = [];
        for (let i = 0; i < pathParts.length; i++) {
            if (i > 0 && pathParts[i] === pathParts[i - 1]) continue;
            cleanParts.push(pathParts[i]);
        }
        return cleanParts.join('\\');
    }
    
    initializeElements() {
        this.recordingSize = document.getElementById('recordingSize');
        const savedSize = localStorage.getItem('recording_size');
        if ([...this.recordingSize.options].some(option => option.value === savedSize)) {
            this.recordingSize.value = savedSize;
        }
        this.currentSize = document.getElementById('currentSize');
        this.frameRateSelect = document.getElementById('frameRateSelect');
        this.recordingFormat = document.getElementById('recordingFormat');
        configureRecordingFormatSelect(this.recordingFormat);
        this.recordingStatus = document.getElementById('recordingStatus');
        this.recordingIndicator = document.getElementById('recordingIndicator');
        this.recordingStatusText = document.getElementById('recordingStatusText');
        this.recordingTimer = document.getElementById('recordingTimer');
        this.pauseBtn = document.getElementById('pauseBtn');
    }
    
    bindEvents() {
        this.recordingSize.addEventListener('change', () => {
            localStorage.setItem('recording_size', this.recordingSize.value);
            this.updateRecordingSize();
        });
        this.frameRateSelect.addEventListener('change', () => this.updateRecordingSettings());
        this.recordingFormat.addEventListener('change', () => {
            localStorage.setItem('recording_format', this.recordingFormat.value);
        });
    }
    
    updateRecordingSize() {
        const selectedSize = this.recordingSize.value;
        const contentArea = document.querySelector('.content-area');
        
        if (selectedSize === 'auto') {
            contentArea.classList.remove('sized');
            contentArea.style.removeProperty('--recording-width');
            contentArea.style.removeProperty('--recording-height');
            this.currentSize.textContent = 'Auto';
        } else {
            const [width, height] = selectedSize.split('x').map(s => parseInt(s));
            
            contentArea.classList.add('sized');
            contentArea.style.setProperty('--recording-width', `${width}px`);
            contentArea.style.setProperty('--recording-height', `${height}px`);
            
            this.currentSize.textContent = `${width} × ${height}`;
            
            this.app.cameraManager.updateCameraPosition();
        }
        
        this.app.updateStatus(`Recording Size: ${this.currentSize.textContent}`, 'ready');
    }
    
    updateRecordingSettings() {
        const frameRate = this.frameRateSelect.value;
        const format = this.recordingFormat.value;
        // Settings updated - no need to log
    }
    
    applyRecordingPreferences({ size, format }) {
        if ([...this.recordingSize.options].some(option => option.value === size)) {
            this.recordingSize.value = size;
            this.recordingSize.dispatchEvent(new Event('change'));
        }
        if (typeof format === 'string') {
            localStorage.setItem('recording_format', format);
            configureRecordingFormatSelect(this.recordingFormat);
        }
    }

    createRecordingControls() {
        // Remove any existing control panel
        if (this.recordingControls) {
            this.recordingControls.remove();
        }
        
        // Create floating control panel with enhanced SVG icons and drag support
        this.recordingControls = document.createElement('div');
        this.recordingControls.id = 'main-recording-controls';
        this.recordingControls.innerHTML = `
            <div class="recording-control-panel floating-controls">
                <div class="drag-handle" title="Drag to move">
                    <svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor">
                        <circle cx="2" cy="2" r="1.5"/>
                        <circle cx="6" cy="2" r="1.5"/>
                        <circle cx="2" cy="7" r="1.5"/>
                        <circle cx="6" cy="7" r="1.5"/>
                        <circle cx="2" cy="12" r="1.5"/>
                        <circle cx="6" cy="12" r="1.5"/>
                    </svg>
                </div>
                <button id="main-pause-btn" class="recording-control-btn pause-btn recording-active" title="Pause Recording (P)">
                    <svg class="control-svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <rect class="pause-bar" x="6" y="4" width="4" height="16" rx="1" fill="white"/>
                        <rect class="pause-bar" x="14" y="4" width="4" height="16" rx="1" fill="white"/>
                    </svg>
                </button>
                <button id="main-stop-btn" class="recording-control-btn stop-btn recording-active" title="Stop Recording (R)">
                    <svg class="control-svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <rect class="stop-square" x="5" y="5" width="14" height="14" rx="2" fill="white"/>
                    </svg>
                </button>
            </div>
        `;
        
        document.body.appendChild(this.recordingControls);
        
        // Setup drag functionality
        this.setupControlsDrag();
        
        // Add event listeners
        const pauseBtn = document.getElementById('main-pause-btn');
        const stopBtn = document.getElementById('main-stop-btn');
        
        if (pauseBtn) {
            pauseBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.togglePause();
            });
        }
        
        if (stopBtn) {
            stopBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.stopRecording();
            });
        }
    }
    
    setupControlsDrag() {
        const panel = this.recordingControls.querySelector('.recording-control-panel');
        const dragHandle = this.recordingControls.querySelector('.drag-handle');
        
        let isDragging = false;
        let startX, startY, initialX, initialY;
        
        const startDrag = (e) => {
            isDragging = true;
            const rect = panel.getBoundingClientRect();
            startX = e.clientX || e.touches?.[0]?.clientX;
            startY = e.clientY || e.touches?.[0]?.clientY;
            initialX = rect.left;
            initialY = rect.top;
            panel.style.transition = 'none';
            panel.classList.add('dragging');
        };
        
        const drag = (e) => {
            if (!isDragging) return;
            e.preventDefault();
            const clientX = e.clientX || e.touches?.[0]?.clientX;
            const clientY = e.clientY || e.touches?.[0]?.clientY;
            const dx = clientX - startX;
            const dy = clientY - startY;
            
            // Calculate new position
            let newX = initialX + dx;
            let newY = initialY + dy;
            
            // Constrain to keep at least 95% visible on screen (max 5% can go off-screen)
            const rect = panel.getBoundingClientRect();
            const panelWidth = rect.width;
            const panelHeight = rect.height;
            const screenWidth = window.innerWidth;
            const screenHeight = window.innerHeight;
            
            // Max 5% can go off-screen (so min 95% must be visible)
            const maxOffsetX = panelWidth * 0.05;
            const maxOffsetY = panelHeight * 0.05;
            
            // Clamp X: left edge can't go beyond -5% of panel width, right edge can't go beyond screen + 5%
            newX = Math.max(-maxOffsetX, Math.min(newX, screenWidth - panelWidth + maxOffsetX));
            // Clamp Y: top edge can't go beyond -5%, bottom can't go beyond screen + 5%
            newY = Math.max(-maxOffsetY, Math.min(newY, screenHeight - panelHeight + maxOffsetY));
            
            // Apply constrained position
            panel.style.left = newX + 'px';
            panel.style.top = newY + 'px';
            panel.style.right = 'auto';
        };
        
        const endDrag = () => {
            if (!isDragging) return;
            isDragging = false;
            panel.style.transition = '';
            panel.classList.remove('dragging');
        };
        
        dragHandle.addEventListener('mousedown', startDrag);
        document.addEventListener('mousemove', drag);
        document.addEventListener('mouseup', endDrag);
        
        // Touch support
        dragHandle.addEventListener('touchstart', startDrag, { passive: false });
        document.addEventListener('touchmove', drag, { passive: false });
        document.addEventListener('touchend', endDrag);
    }
    
    removeRecordingControls() {
        if (this.recordingControls) {
            this.recordingControls.remove();
            this.recordingControls = null;
        }
    }
    
        async togglePause() {
        if (!this.isRecording || !this.mediaRecorder) return;
        
        const pauseBtn = document.getElementById('main-pause-btn');
        const stopBtn = document.getElementById('main-stop-btn');
        
        if (this.isPaused) {
            // Resume recording
            this.mediaRecorder.resume();
            this.isPaused = false;
            this.updateRecordingStatus('recording', 'Recording...');
            
            if (pauseBtn) {
                // Switch back to pause icon (two bars)
                pauseBtn.innerHTML = `
                    <svg class="control-svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <rect class="pause-bar" x="6" y="4" width="4" height="16" rx="1" fill="white"/>
                        <rect class="pause-bar" x="14" y="4" width="4" height="16" rx="1" fill="white"/>
                    </svg>
                `;
                pauseBtn.title = 'Pause Recording (P)';
                pauseBtn.classList.remove('is-paused');
                pauseBtn.classList.add('recording-active');
            }
            // Resume stop button glow
            if (stopBtn) {
                stopBtn.classList.remove('is-paused');
                stopBtn.classList.add('recording-active');
            }
        } else {
            this.mediaRecorder.pause();
            this.isPaused = true;
            this.updateRecordingStatus('paused', 'Recording paused');
            
            if (pauseBtn) {
                // Switch to play icon (triangle)
                pauseBtn.innerHTML = `
                    <svg class="control-svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <path class="play-triangle" d="M8 5v14l11-7L8 5z" fill="white"/>
                    </svg>
                `;
                pauseBtn.title = 'Resume Recording (P)';
                pauseBtn.classList.add('is-paused');
                pauseBtn.classList.remove('recording-active');
            }
            // Stop the stop button glow when paused
            if (stopBtn) {
                stopBtn.classList.add('is-paused');
                stopBtn.classList.remove('recording-active');
            }
        }
    }
    
    async toggleRecording(options = {}) {
        if (!this.isRecording) {
            await this.startRecording(options);
        } else {
            await this.stopRecording();
        }
    }
    
    releaseRecordingTracks() {
        this.recordingSession?.cleanup();
        this.recordingSession = null;
        this.ownedRecordingTracks?.forEach(track => track.stop());
        this.ownedRecordingTracks = [];
    }

    async configureVideoRecorder(sourceStream, selection, bitrates) {
        this.recordingSession = await prepareRecordingSession(sourceStream, selection, bitrates);
        this.mediaRecorder = this.recordingSession.mediaRecorder;
        sourceStream.getVideoTracks()[0]?.addEventListener('ended', () => {
            if (this.isRecording) void this.stopRecording();
        }, { once: true });
    }

    async startRecording(options = {}) {
        if (this.isRecording || this.startingRecording) return;
        this.startingRecording = true;
        const selection = readRecordingSelection();
        try {
            this.clearError();
            this.updateRecordingStatus('preparing', 'Preparing to record...');
            
            // 🎯 Smart Enhanced Recording Detection
            // Auto-detect when enhanced recording should be used:
            // 1. User has microphone enabled (camera manager has audio)
            // 2. User wants screen + tab audio capture
            // 3. User hasn't explicitly disabled enhanced recording
            const hasMicrophoneAccess = this.app.cameraManager.mediaStream && 
                                      this.app.cameraManager.mediaStream.getAudioTracks().length > 0;
            
            const wantsTabAudio = !options.audioOnly; // Not just microphone-only recording
            const shouldUseEnhanced = (hasMicrophoneAccess && wantsTabAudio) || 
                                    (options.includeMicrophone && options.includeTabAudio);
            
            // Use enhanced recording for microphone + tab audio + video combination
            if (shouldUseEnhanced && !options.disableEnhanced) {
                return await this.startEnhancedRecording({
                    ...options,
                    selection,
                    includeMicrophone: hasMicrophoneAccess,
                    includeTabAudio: wantsTabAudio
                });
            }
            
            // Check for explicit enhanced recording request
            if (options.includeMicrophone && options.includeTabAudio) {
                return await this.startEnhancedRecording({ ...options, selection });
            }
            
            const { frameRate } = selection;

            // Screen capture options - optimized for Entire Screen with System Audio
            // NOTE: Browser security prevents auto-selection - user must manually:
            //   1. Click "Entire screen" tab
            //   2. Enable "Also share system audio" toggle
            //   3. Click Share
            const screenCaptureOptions = {
                video: {
                    displaySurface: 'monitor', // Hint: prefer entire screen/monitor
                    frameRate: { ideal: frameRate, max: frameRate },
                    cursor: 'always' // Always show cursor in recording
                },
                audio: true, // Request system audio (shows toggle in dialog)
                systemAudio: 'include', // Chrome 105+: hint to include system audio
                preferCurrentTab: false, // Prefer entire screen over current tab
                selfBrowserSurface: 'exclude', // Exclude current browser from selection
                monitorTypeSurfaces: 'include' // Include monitor options
            };
            
            // Get screen capture stream
            let captureStream = null;



            // Fallback to screen capture if iframe capture is not available
            if (!captureStream) {
                if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
                    captureStream = await navigator.mediaDevices.getDisplayMedia(screenCaptureOptions);
                } else {
                    throw new Error('Screen capture not supported in this browser');
                }
            }
            
            this.ownedRecordingTracks = captureStream.getTracks();

            // Add camera and microphone streams if available
            if (this.app.cameraManager.mediaStream) {
                const videoTrack = this.app.cameraManager.mediaStream.getVideoTracks()[0];
                const audioTrack = this.app.cameraManager.mediaStream.getAudioTracks()[0];
                
                if (videoTrack && videoTrack.enabled) {
                    captureStream.addTrack(videoTrack);
                }
                if (audioTrack && audioTrack.enabled) {
                    captureStream.addTrack(audioTrack);
                }
            }
            
            await this.configureVideoRecorder(captureStream, selection, {
                videoBitsPerSecond: 5000000,
                audioBitsPerSecond: 128000,
            });
            this.recordedChunks = [];
            
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    this.recordedChunks.push(event.data);
                }
            };
            
            this.mediaRecorder.onstop = () => {
                this.processRecording();
            };
            
            this.mediaRecorder.onerror = (event) => {
                console.error('MediaRecorder error:', event.error);
                this.showError('Recording Error', 'Failed to record video: ' + event.error.message);
                this.resetRecordingState();
            };
            
            // Initialize recording state but don't start MediaRecorder yet
            this.websimRecordingSession = 'local-' + Date.now();
            this.isRecording = true;
            this.isPaused = false;
            this.app.isRecording = true;
            this.recordingStartTime = Date.now();
            this.pausedDuration = 0;
            this.recordingPrepped = true; // Flag to indicate we're ready but not started

            // Handle countdown and pause logic - start recording when appropriate
            this.recordingStartTimer = setTimeout(() => {
                if (this.showCountdown && !this.pauseOnStart) {
                    // Countdown + No Pause: Show countdown first, start after
                    this.showSetupMessage();
                    // MediaRecorder will start after countdown ends
                } else if (this.pauseOnStart) {
                    // Pause on Start: Start recording but paused
                    this.startMediaRecording();
                    this.pauseRecording();
                    if (this.showCountdown) {
                        this.showSetupMessage();
                    }
                } else if (this.showCountdown) {
                    // Just countdown, no pause
                    this.showSetupMessage();
                } else {
                    // Neither countdown nor pause: start immediately
                    this.startMediaRecording();
                }
            }, 500); // Small delay to ensure setup
            
            this.updateRecordingStatus('recording', 'Recording...');
            this.app.recordBtn.setAttribute('data-recording', 'true');
            this.app.recordBtn.querySelector('.label').innerHTML = 'Stop Recording <span class="shortcut">(R)</span>';
            this.app.recordBtn.querySelector('.icon').textContent = '⏹️';
            
            // Create floating control popup (like iframe recorder)
            this.createRecordingControls();
            
            // Show and enable pause button (legacy - will be removed eventually)
            if (this.pauseBtn) {
                this.pauseBtn.style.display = 'flex';
                this.pauseBtn.disabled = false;
            }
            
            this.recordingTimer.style.display = 'inline';
            
            this.startRecordingTimer();
            this.startAutosaveTimer(); // Start auto-save if configured
            
        } catch (error) {
            console.error('Error starting recording:', error);
            this.showError('Recording Error', error.message || 'Failed to start screen recording. Please check permissions.');
            this.resetRecordingState();
            this.updateRecordingStatus('error', 'Recording failed');
        } finally {
            this.startingRecording = false;
        }
    }
    
    async stopRecording() {
        try {
            this.updateRecordingStatus('stopping', 'Stopping recording...');
            
            if (this.mediaRecorder) {
                // If paused, resume first then stop (MediaRecorder requirement)
                if (this.mediaRecorder.state === 'paused') {
                    this.mediaRecorder.resume();
                    // Small delay to ensure state change
                    await new Promise(resolve => setTimeout(resolve, 100));
                }
                
                if (this.mediaRecorder.state === 'recording') {
                    this.mediaRecorder.stop();
                }
            }
            
            if (!this.mediaRecorder || this.recordingPrepped) this.resetRecordingState();

        } catch (error) {
            console.error('Error stopping recording:', error);
            this.showError('Stop Recording Error', error.message || 'Failed to stop recording properly.');
            this.resetRecordingState();
        }
    }
    
    processRecording() {
        try {
            if (this.recordedChunks.length === 0) {
                throw new Error('No recording data available');
            }
            
                        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const { blob, extension } = createRecordingResult({
                chunks: this.recordedChunks,
                mediaRecorder: this.mediaRecorder,
                chosenMimeType: this.recordingSession?.chosenMimeType,
            });
            const filename = `smart-studio_${timestamp}.${extension}`;

            // Store for Mask Editor access
            this.lastRecordedBlob = blob;
            this.lastRecordedFilename = filename;
            
            const url = URL.createObjectURL(blob);
            
            this.updateRecordingStatus('completed', 'Recording saved');
            this.showRecordingComplete(url, filename, blob);
            
        } catch (error) {
            console.error('Error processing recording:', error);
            this.showError('Processing Error', 'Failed to process recording data');
        } finally {
            this.resetRecordingState();
        }
    }
    
    resetRecordingState() {
        clearTimeout(this.recordingStartTimer);
        clearInterval(this.setupMessageTimeout);
        this.setupMessage?.remove();
        this.releaseRecordingTracks();
        this.recordingPrepped = false;
        this.isRecording = false;
        this.isPaused = false;
        this.app.isRecording = false;
        this.websimRecordingSession = null;
        this.recordingStartTime = null;
        this.pausedDuration = 0;
        
        // Stop auto-save timer
        this.stopAutosaveTimer();
        
        if (this.recordingTimerInterval) {
            clearInterval(this.recordingTimerInterval);
            this.recordingTimerInterval = null;
        }
        
        if (this.app.recordBtn) {
            this.app.recordBtn.setAttribute('data-recording', 'false');
            const labelElement = this.app.recordBtn.querySelector('.label');
            const iconElement = this.app.recordBtn.querySelector('.icon');
            if (labelElement) labelElement.innerHTML = 'Start Recording <span class="shortcut">(R)</span>';
            if (iconElement) iconElement.textContent = '⏺️';
        }
        
        // Remove floating control popup
        this.removeRecordingControls();
        
        // Hide and disable pause button (legacy - will be removed eventually)
        if (this.pauseBtn) {
            this.pauseBtn.style.display = 'none';
            this.pauseBtn.disabled = true;
            this.pauseBtn.querySelector('.label').innerHTML = 'Pause <span class="shortcut">(P)</span>';
            this.pauseBtn.querySelector('.icon').textContent = '⏸️';
        }
        
        // stopBtn removed - using popup controls instead
        
        if (this.recordingTimer) {
            this.recordingTimer.style.display = 'none';
        }
        
        setTimeout(() => {
            this.updateRecordingStatus('ready', 'Ready to Record');
        }, 2000);
    }
    
    startRecordingTimer() {
        this.recordingTimerInterval = setInterval(() => {
            if (this.recordingStartTime) {
                const elapsed = Math.floor((Date.now() - this.recordingStartTime) / 1000);
                const minutes = Math.floor(elapsed / 60).toString().padStart(2, '0');
                const seconds = (elapsed % 60).toString().padStart(2, '0');
                this.recordingTimer.textContent = `${minutes}:${seconds}`;
            }
        }, 1000);
    }
    
    updateRecordingStatus(status, message) {
        this.recordingStatusText.textContent = message;
        this.recordingIndicator.className = `status-indicator ${status}`;
    }
    
    showRecordingComplete(recordingUrl, filename, blob) {
        const notification = document.createElement('div');
        notification.className = 'recording-complete-notification';
        
        const notificationDuration = 15000; // milliseconds
        const enableAutoCleanup = false; // Disabled to allow mask editing
        
        // Store blob reference for mask editor
        this.lastRecordingBlob = blob;
        this.lastRecordingFilename = filename;
        this.lastRecordingUrl = recordingUrl;
        
        notification.innerHTML = `
            <div class="notification-content">
                <h4>🎉 Recording Complete!</h4>
                <p>Your screen recording has been saved successfully.</p>
                <div class="recording-actions">
                    <a href="${recordingUrl}" download="${filename}" class="download-btn">
                        📥 Download Video (${(blob.size / (1024*1024)).toFixed(1)} MB)
                    </a>
                    <button class="preview-btn" data-url="${recordingUrl}">
                        👁️ Preview
                    </button>
                    <button class="mask-btn" data-url="${recordingUrl}" title="Add crop mask for FFmpeg processing">
                        🎭 Mask
                    </button>
                    <button class="close-btn" data-url="${recordingUrl}">
                        ✕ Close
                    </button>
                </div>
            </div>
        `;
        
        document.body.appendChild(notification);
        
        const previewBtn = notification.querySelector('.preview-btn');
        const maskBtn = notification.querySelector('.mask-btn');
        const closeBtn = notification.querySelector('.close-btn');
        
        previewBtn.addEventListener('click', () => {
            window.open(recordingUrl, '_blank');
        });
        
        maskBtn.addEventListener('click', () => {
            this.openMaskEditor(recordingUrl, filename, blob);
        });
        
        closeBtn.addEventListener('click', () => {
            this.cleanupRecordingNotification(notification, recordingUrl);
        });
        if (enableAutoCleanup) {
            setTimeout(() => {
                if (notification.parentElement) {
                    this.cleanupRecordingNotification(notification, recordingUrl);
                }
            }, notificationDuration);
        }
    }
    
    // ========================================
    // MASK EDITOR - Crop region for FFmpeg
    // ========================================
    openMaskEditor(recordingUrl, filename, blobOrIsAudio) {
        // Handle third parameter: can be blob (from recording) or boolean (isAudio from file picker)
        const isAudioOnly = blobOrIsAudio === true;
        const blob = (blobOrIsAudio && blobOrIsAudio !== true) ? blobOrIsAudio : null;
        
        // Check if opening empty (no file loaded)
        const isEmpty = !recordingUrl;
        
        // Remove existing mask editor if any
        const existingEditor = document.querySelector('.mask-editor-overlay');
        if (existingEditor) existingEditor.remove();
        
        // Store filename for timeline control access
        this.currentFilename = filename || 'untitled.webm';
        
        // Global escape hatch - can call window.closeMaskEditor() from console
        window.closeMaskEditor = () => {
            const overlay = document.querySelector('.mask-editor-overlay');
            if (overlay) {
                overlay.remove();
                console.log('🎭 Mask Editor force-closed');
            }
        };
        
        // Store audio-only mode and empty mode
        this.isAudioOnlyMode = isAudioOnly;
        this.isEmptyMode = isEmpty;
        
        const overlay = document.createElement('div');
        overlay.className = 'mask-editor-overlay counter-zoom-target';
        overlay.innerHTML = `
            <div class="mask-editor-container${isAudioOnly ? ' audio-only-mode' : ''}${isEmpty ? ' empty-mode' : ''}">
                <div class="mask-editor-header">
                    <h3>${isAudioOnly ? '🎙️ Audio Editor' : isEmpty ? '🎭 Mask Editor (Empty)' : '🎭 Mask Editor'}</h3>
                    <button class="mask-editor-close">✕</button>
                </div>
                <div class="mask-editor-body">
                    ${isEmpty ? `
                    <div class="mask-empty-placeholder" id="maskEmptyPlaceholder">
                        <div class="empty-message">
                            <span class="empty-icon">📁</span>
                            <span class="empty-text">No media loaded</span>
                            <div class="empty-actions">
                                <button class="btn-load-empty-video" id="loadEmptyVideoBtn">📹 Load Video</button>
                                <button class="btn-load-empty-audio" id="loadEmptyAudioBtn">🎙️ Load Audio</button>
                            </div>
                        </div>
                    </div>
                    ` : ''}
                    <div class="mask-video-container"${isAudioOnly || isEmpty ? ' style="display:none;"' : ''}>
                        <video class="mask-video-preview" src="${recordingUrl || ''}" muted loop></video>
                        <div class="mask-crop-overlay">
                            <div class="mask-crop-region" id="maskCropRegion">
                                <div class="mask-handle mask-handle-nw" data-handle="nw"></div>
                                <div class="mask-handle mask-handle-ne" data-handle="ne"></div>
                                <div class="mask-handle mask-handle-sw" data-handle="sw"></div>
                                <div class="mask-handle mask-handle-se" data-handle="se"></div>
                                <div class="mask-handle mask-handle-n" data-handle="n"></div>
                                <div class="mask-handle mask-handle-s" data-handle="s"></div>
                                <div class="mask-handle mask-handle-e" data-handle="e"></div>
                                <div class="mask-handle mask-handle-w" data-handle="w"></div>
                                <div class="mask-crop-info" id="maskCropInfo">1920x1080</div>
                            </div>
                        </div>
                    </div>
                    ${isAudioOnly ? `
                    <!-- Audio-only large waveform view -->
                    <div class="audio-only-container" id="audioOnlyContainer">
                        <audio class="audio-only-player" id="audioOnlyPlayer" src="${recordingUrl}"></audio>
                        <div class="audio-only-waveform" id="audioOnlyWaveform">
                            <div class="waveform-placeholder">
                                <span>🎙️ ${filename || 'Audio File'}</span>
                                <button class="btn-gen-waveform" id="genAudioOnlyWaveformBtn">📊 Generate Waveform</button>
                            </div>
                        </div>
                    </div>
                    ` : ''}
                    
                    <!-- Enhanced Video Transport Controls -->
                    <div class="mask-transport-bar" id="maskTransportBar">
                        <div class="transport-controls">
                            <button class="transport-btn" id="transportStop" title="Stop (Home)">⏹</button>
                            <button class="transport-btn transport-skip" id="transportBack5" title="Back 5s (Ctrl+←)">⏪5</button>
                            <button class="transport-btn transport-skip" id="transportBack01" title="Back 0.1s (←)">◀0.1</button>
                            <button class="transport-btn transport-main" id="transportPlayPause" title="Play/Pause (Space)">▶</button>
                            <button class="transport-btn transport-skip" id="transportFwd01" title="Forward 0.1s (→)">0.1▶</button>
                            <button class="transport-btn transport-skip" id="transportFwd5" title="Forward 5s (Ctrl+→)">5⏩</button>
                            <button class="transport-btn" id="transportEnd" title="Go to End (End)">⏭</button>
                        </div>
                        <div class="transport-time">
                            <span class="time-current" id="transportCurrentTime">0:00.0</span>
                            <span class="time-separator">/</span>
                            <span class="time-total" id="transportTotalTime">0:00.0</span>
                        </div>
                        <div class="transport-speed-audio-layer">
                            <div class="transport-speed">
                                <button class="speed-btn" id="speed05" data-speed="0.5">0.5×</button>
                                <button class="speed-btn active" id="speed1" data-speed="1">1×</button>
                                <button class="speed-btn" id="speed2" data-speed="2">2×</button>
                            </div>
                            <div class="transport-audio-toggle" id="audioToggleContainer" title="Audio source: Video / Both / Audio Only">
                                <button class="audio-toggle-btn active" id="audioToggleVideo" title="Video audio only">🎬</button>
                                <button class="audio-toggle-btn" id="audioToggleBoth" title="Both audio tracks">🔊</button>
                                <button class="audio-toggle-btn" id="audioToggleTrack" title="Audio track only">🎙️</button>
                            </div>
                        </div>
                    </div>
                    
                    <!-- Range-based Timeline with Trim Handles -->
                    <!-- Mask Controls (above timeline) -->
                    <div class="mask-controls">
                        <div class="mask-dimensions">
                            <label>X: <input type="number" id="maskX" value="0" min="0"></label>
                            <label>Y: <input type="number" id="maskY" value="0" min="0"></label>
                            <label>W: <input type="number" id="maskW" value="1920" min="100"></label>
                            <button class="mask-ratio-lock" id="maskRatioLock" title="Lock aspect ratio">🔓</button>
                            <label>H: <input type="number" id="maskH" value="1080" min="100"></label>
                        </div>
                        <div class="mask-presets">
                            <select id="maskPresetSelect" class="mask-preset-select">
                                <option value="">📐 Presets</option>
                                <option value="16:9">📺 16:9 (YouTube)</option>
                                <option value="9:16">📱 9:16 (TikTok/Reels)</option>
                                <option value="1:1">⬜ 1:1 (Instagram)</option>
                                <option value="4:3">🖥️ 4:3 (Classic)</option>
                                <option value="21:9">🎬 21:9 (Cinematic)</option>
                                <option value="4:5">📷 4:5 (Portrait)</option>
                            </select>
                            <button class="mask-preset" data-aspect="16:9">16:9</button>
                            <button class="mask-preset" data-aspect="9:16">9:16</button>
                            <button class="mask-preset" data-aspect="1:1">1:1</button>
                            <button class="mask-preset" data-aspect="4:3">4:3</button>
                        </div>
                    </div>
                    
                    <!-- Timeline Section with Trim/Split Actions -->
                    <div class="mask-timeline-section" id="maskTimelineSection">
                        <div class="timeline-header">
                            <span class="timeline-title">📹 Timeline</span>
                            <div class="timeline-trim-actions">
                                <button class="trim-action-btn" id="trimDeleteBeforeBtn" title="Delete before playhead (Ctrl+[)">[</button>
                                <button class="trim-action-btn" id="trimSplitBtn" title="Split at playhead (Ctrl+S)">][</button>
                                <button class="trim-action-btn" id="trimDeleteAfterBtn" title="Delete after playhead (Ctrl+])">]</button>
                                <button class="trim-action-btn undo-btn" id="trimUndoBtn" title="Undo (Ctrl+Z)">↩</button>
                            </div>
                            <div class="timeline-trim-info">
                                <span class="trim-in-time" id="trimInTime">In: 0:00</span>
                                <span class="trim-out-time" id="trimOutTime">Out: 0:00</span>
                                <span class="trim-duration" id="trimDuration">Dur: 0:00</span>
                            </div>
                            <span class="timeline-shortcuts" title="Keyboard shortcuts: Space=Play, ←→=0.1s, Ctrl+←→=5s, I=Set In, O=Set Out">⌨️ I/O</span>
                            <div class="timeline-zoom-controls">
                                <button class="zoom-btn" id="timelineZoomOut" title="Zoom out">−</button>
                                <span class="zoom-level" id="timelineZoomLevel">100%</span>
                                <button class="zoom-btn" id="timelineZoomIn" title="Zoom in">+</button>
                                <button class="zoom-btn" id="timelineZoomFit" title="Fit to view">⊡</button>
                            </div>
                        </div>
                        <div class="timeline-ruler" id="timelineRuler">
                            <!-- Time markers generated dynamically -->
                        </div>
                        <div class="timeline-tracks-container" id="timelineTracksContainer">
                            <div class="timeline-track video-track" id="videoTrack">
                                <div class="track-label">🎬 Video</div>
                                <div class="track-content" id="videoTrackContent">
                                    <div class="track-waveform video-waveform" id="videoWaveform">
                                        <!-- Video thumbnails or simple bar -->
                                    </div>
                                    <div class="playhead" id="timelinePlayhead"></div>
                                    <div class="trim-handle trim-start" id="trimHandleStart" title="Drag to trim start"></div>
                                    <div class="trim-handle trim-end" id="trimHandleEnd" title="Drag to trim end"></div>
                                    <div class="trim-region" id="trimRegion"></div>
                                </div>
                            </div>
                            <div class="timeline-track audio-track" id="audioTrack">
                                <div class="track-label">
                                    <button class="btn-audio-play-small" id="audioTrackPlayBtn" title="Play audio track">▶</button>
                                    <span>🎙️ Audio</span>
                                </div>
                                <div class="track-content" id="audioTrackContent">
                                    <div class="track-waveform audio-waveform" id="audioWaveform">
                                        <div class="waveform-placeholder" id="waveformPlaceholder">
                                            <span>No audio loaded</span>
                                            <button class="btn-gen-waveform" id="genWaveformBtn" style="display:none;">📊 Generate Waveform</button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <!-- Audio Controls below audio track -->
                            <div class="audio-track-controls" id="audioTrackControls">
                                <div class="audio-file-info">
                                    <button class="btn-load-audio-small" id="loadAudioTrackBtn" title="Load audio file">📥</button>
                                    <span class="audio-filename" id="audioFilename">No audio</span>
                                    <button class="btn-remove-audio-small" id="removeAudioBtn" title="Remove audio" style="display:none;">✕</button>
                                </div>
                                <div class="audio-sliders" id="audioSlidersContainer" style="display:none;">
                                    <div class="audio-slider-group">
                                        <label>Offset:</label>
                                        <input type="range" id="audioOffsetSlider" min="-5" max="5" step="0.1" value="0">
                                        <span id="audioOffsetValue">+0.0s</span>
                                    </div>
                                    <div class="audio-slider-group">
                                        <label>Gain:</label>
                                        <input type="range" id="audioGainSlider" min="-20" max="20" step="1" value="0">
                                        <span id="audioGainValue">0dB</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <!-- Side-by-side clip previews -->
                    <div class="clip-previews-panel" id="clipPreviewsPanel">
                        <div class="clip-previews-header">
                            <span>📺 Clip Previews</span>
                            <button id="togglePreviewsBtn" class="btn-toggle-previews" title="Toggle side-by-side view">👁️</button>
                        </div>
                        <div class="clip-previews-container" id="clipPreviewsContainer">
                            <!-- Video previews will be added here dynamically -->
                        </div>
                    </div>
                    
                    <!-- Hidden audio elements -->
                    <input type="file" id="audioTrackInput" accept="audio/*,.webm,.mp3,.wav,.ogg,.m4a" style="display:none;">
                    <audio id="maskAudioPreview" style="display:none;"></audio>
                    
                    <!-- FFmpeg Command Preview (visible above footer) -->
                    <div class="mask-ffmpeg-preview" id="maskFfmpegPreview">
                        <div class="ffmpeg-preview-header">
                            <span>💻 FFmpeg Command</span>
                            <button class="ffmpeg-copy-btn" id="ffmpegCopyBtn" title="Copy command">📋</button>
                        </div>
                        <code class="ffmpeg-preview-code" id="maskFFmpegCmd">ffmpeg -i "video.webm" -filter:v "crop=1920:1080:0:0" output.webm</code>
                    </div>
                </div>
                <div class="mask-editor-footer">
                    <!-- Mode Selector + Timeline Bar Row -->
                    <div class="footer-top-row">
                        <div class="bat-mode-selector-compact">
                            <button class="bat-mode-btn active" data-mode="crop" title="Crop only">✂️</button>
                            <button class="bat-mode-btn" data-mode="trim" title="Trim only">⏱️</button>
                            <button class="bat-mode-btn" data-mode="merge" title="Merge clips">🔗</button>
                            <button class="bat-mode-btn" data-mode="audio" title="Add audio">🎙️</button>
                            <button class="bat-mode-btn" data-mode="all" title="All">⚡</button>
                        </div>
                        <div class="timeline-bar" id="timelineBar">
                            <span class="timeline-clip-count" id="timelineClipCount">1 clips</span>
                            <div class="timeline-clips" id="timelineClips">
                                <!-- Clips rendered as horizontal blocks -->
                            </div>
                            <div class="timeline-controls">
                                <button id="timelineLoadBtn" class="timeline-btn" title="Load clips">📥</button>
                                <button id="timelineRemoveClipBtn" class="timeline-btn timeline-btn-danger" title="Remove selected clip">🗑️</button>
                                <button id="timelineSortBtn" class="timeline-btn" title="Sort by date">📅</button>
                                <button id="timelineBatBtn" class="timeline-btn" title="Edit BAT script">📝</button>
                            </div>
                        </div>
                    </div>
                    <!-- Interactive BAT Editor Panel -->
                    <div class="bat-editor-panel" id="batEditorPanel" style="display:none;">
                        <div class="bat-editor-header">
                            <span>📝 FFmpeg Script Editor</span>
                            <div class="bat-mode-selector" style="display:none;">
                                <label><input type="radio" name="batMode" value="crop" checked> Crop Only</label>
                                <label><input type="radio" name="batMode" value="trim"> Trim Only</label>
                                <label><input type="radio" name="batMode" value="merge"> Merge Clips</label>
                                <label><input type="radio" name="batMode" value="audio"> + Audio</label>
                                <label><input type="radio" name="batMode" value="all"> All</label>
                            </div>
                            <button class="bat-editor-close" id="batEditorClose">✕</button>
                        </div>
                        <textarea id="batEditorContent" class="bat-editor-content" spellcheck="false"></textarea>
                        <div class="bat-editor-actions">
                            <button id="batEditorCopy" class="btn-bat-action">📋 Copy</button>
                            <button id="batEditorDownload" class="btn-bat-action">💾 Download .BAT</button>
                        </div>
                    </div>
                    <div class="mask-actions">
                        <button class="mask-load-video" id="maskLoadVideo" title="Load video file">📥 Load Video</button>
                        <button class="mask-load-audio" id="maskLoadAudioMain" title="Load audio file">🎙️ Load Audio</button>
                        <button class="mask-generate-bat" id="maskGenerateBat" title="Open BAT editor">📄 .BAT</button>
                        
                        <!-- Online Process Button - visible on mobile, opens web-based video processor -->
                        <button class="mask-process-online" id="maskProcessOnline" title="Process video online (opens external service)">🌐 Process Online</button>
                        
                        <!-- FFmpeg Output Format Selector - Essential formats only -->
                        <div class="mask-format-selector" id="maskFormatSelector">
                            <label title="Output format">📦</label>
                            <select id="maskOutputFormat" class="mask-format-select" title="Select output format">
                                <option value="mp4" selected>MP4</option>
                                <option value="webm">WebM</option>
                                <option value="gif">GIF</option>
                                <option value="mp3">MP3 (audio)</option>
                            </select>
                        </div>
                        
                        <button class="mask-apply">✅ Download Video</button>
                    </div>
                </div>
            </div>
        `;
        
        document.body.appendChild(overlay);
        
        // Apply counter-zoom to mask editor (only if not at 100% zoom)
        if (this.app?.counterZoomUIManager) {
            this.app.counterZoomUIManager.applyMaskEditorCounterZoom();
        }
        
        // Initialize crop state FIRST (before accessing properties)
        this.maskState = {
            x: 0, y: 0, w: 1920, h: 1080,
            videoWidth: 1920, videoHeight: 1080,
            isDragging: false, isResizing: false,
            activeHandle: null, startX: 0, startY: 0,
            startRect: null,
            ratioLocked: false,
            lockedRatio: null,
            displayWidth: 1920,
            displayHeight: 1080,
            offsetX: 0,
            offsetY: 0,
            // Timeline trim state
            trimIn: 0,           // Trim start time in seconds
            trimOut: 0,          // Trim end time in seconds (0 = use full duration)
            duration: 0,         // Total video duration
            isTrimmingIn: false, // Dragging in handle
            isTrimmingOut: false // Dragging out handle
        };
        
        // Initialize video and crop region
        const video = overlay.querySelector('.mask-video-preview');
        const cropRegion = overlay.querySelector('#maskCropRegion');
        const container = overlay.querySelector('.mask-video-container');
        
        // Only play if we have a video source
        if (video && recordingUrl && !isEmpty) {
            video.play().catch(e => {
                // Ignore AbortError - happens when play is interrupted by pause
                if (e.name !== 'AbortError') console.warn('Video play failed:', e);
            });
        }
        
        // When video metadata loads, set actual dimensions and adapt container width
        if (video) video.addEventListener('loadedmetadata', () => {
            this.maskState.videoWidth = video.videoWidth;
            this.maskState.videoHeight = video.videoHeight;
            this.maskState.w = video.videoWidth;
            this.maskState.h = video.videoHeight;
            this.maskState.x = 0;
            this.maskState.y = 0;
            
            // Initialize timeline trim state
            this.maskState.duration = video.duration;
            this.maskState.trimIn = 0;
            this.maskState.trimOut = video.duration;
            
            // Update main clip in merge list with duration
            if (this.mergeClipsList && this.mergeClipsList[0]) {
                this.mergeClipsList[0].duration = video.duration;
                this.mergeClipsList[0].trimStart = 0;
                this.mergeClipsList[0].trimEnd = video.duration;
            }
            
            // Adapt container width based on video aspect ratio
            const editorContainer = overlay.querySelector('.mask-editor-container');
            const availableHeight = window.innerHeight * 0.9 - 200; // 90vh minus header/footer/controls
            const videoAspect = video.videoWidth / video.videoHeight;
            
            // Calculate ideal width based on available height and video aspect
            let idealWidth = availableHeight * videoAspect + 80; // Add padding
            idealWidth = Math.max(600, Math.min(idealWidth, window.innerWidth * 0.95));
            editorContainer.style.width = idealWidth + 'px';
            
            // Calculate display dimensions after a short delay to allow layout
            setTimeout(() => {
                this.updateMaskRegion(overlay);
            }, 100);
            
            this.updateMaskInputs(overlay);
            this.updateMaskRegion(overlay);
            this.initializeTimeline(overlay);
            this.updateFFmpegCommand(overlay, filename);
        });
        
        // Also update on window resize
        window.addEventListener('resize', () => {
            if (overlay.parentElement) {
                this.updateMaskRegion(overlay);
            }
        });
        
        // Setup event listeners
        this.setupMaskEditorEvents(overlay, filename);
    }
    
    setupMaskEditorEvents(overlay, filename) {
        const closeBtn = overlay.querySelector('.mask-editor-close');
        const cropRegion = overlay.querySelector('#maskCropRegion');
        const handles = overlay.querySelectorAll('.mask-handle');
        const inputs = overlay.querySelectorAll('.mask-dimensions input');
        const presets = overlay.querySelectorAll('.mask-preset');
        const ffmpegCopyBtn = overlay.querySelector('#ffmpegCopyBtn');
        const generateBatBtn = overlay.querySelector('#maskGenerateBat');
        const applyBtn = overlay.querySelector('.mask-apply');
        
        // Get the appropriate media element (video or audio for audio-only mode)
        const video = overlay.querySelector('.mask-video-preview');
        const audioOnly = overlay.querySelector('#audioOnlyPlayer');
        const mediaElement = this.isAudioOnlyMode ? audioOnly : video;
        
        // Video playback controls - Enhanced Transport Bar
        const playPauseBtn = overlay.querySelector('#transportPlayPause');
        const stopBtn = overlay.querySelector('#transportStop');
        const endBtn = overlay.querySelector('#transportEnd');
        const back5Btn = overlay.querySelector('#transportBack5');
        const back01Btn = overlay.querySelector('#transportBack01');
        const fwd01Btn = overlay.querySelector('#transportFwd01');
        const fwd5Btn = overlay.querySelector('#transportFwd5');
        const currentTimeEl = overlay.querySelector('#transportCurrentTime');
        const totalTimeEl = overlay.querySelector('#transportTotalTime');
        const speedBtns = overlay.querySelectorAll('.speed-btn');
        
        // Timeline elements
        const playhead = overlay.querySelector('#timelinePlayhead');
        const videoTrackContent = overlay.querySelector('#videoTrackContent');
        const trimHandleStart = overlay.querySelector('#trimHandleStart');
        const trimHandleEnd = overlay.querySelector('#trimHandleEnd');
        const trimRegion = overlay.querySelector('#trimRegion');
        const trimInTimeEl = overlay.querySelector('#trimInTime');
        const trimOutTimeEl = overlay.querySelector('#trimOutTime');
        const trimDurationEl = overlay.querySelector('#trimDuration');
        const timelineRuler = overlay.querySelector('#timelineRuler');
        const zoomInBtn = overlay.querySelector('#timelineZoomIn');
        const zoomOutBtn = overlay.querySelector('#timelineZoomOut');
        const zoomFitBtn = overlay.querySelector('#timelineZoomFit');
        const zoomLevelEl = overlay.querySelector('#timelineZoomLevel');
        
        // Trim/Split action buttons
        const trimDeleteBeforeBtn = overlay.querySelector('#trimDeleteBeforeBtn');
        const trimDeleteAfterBtn = overlay.querySelector('#trimDeleteAfterBtn');
        const trimSplitBtn = overlay.querySelector('#trimSplitBtn');
        const trimUndoBtn = overlay.querySelector('#trimUndoBtn');
        
        // Audio track controls (below timeline)
        const audioSlidersContainer = overlay.querySelector('#audioSlidersContainer');
        
        // Format selector
        const formatSelect = overlay.querySelector('#maskOutputFormat');
        
        // Update download button text based on format
        const updateDownloadButtonText = () => {
            if (!formatSelect || !applyBtn) return;
            const format = formatSelect.value;
            const audioFormats = ['mp3', 'aac', 'wav', 'flac', 'ogg', 'm4a', 'opus'];
            const imageFormats = ['gif', 'apng', 'jpg-seq', 'png-seq'];
            
            if (audioFormats.includes(format)) {
                applyBtn.textContent = `✅ Download ${format.toUpperCase()}`;
            } else if (imageFormats.includes(format)) {
                applyBtn.textContent = `✅ Download ${format.toUpperCase()}`;
            } else {
                applyBtn.textContent = `✅ Download Video`;
            }
        };
        
        // Format selector change handler
        if (formatSelect) {
            formatSelect.addEventListener('change', () => {
                this.selectedOutputFormat = formatSelect.value;
                updateDownloadButtonText();
                this.updateFFmpegCommand(overlay, filename);
                this.updateBatEditor(overlay); // Also update BAT script
            });
            // Initialize
            this.selectedOutputFormat = formatSelect.value || 'mp4';
        }
        
        // Timeline state
        let timelineZoom = 100; // percentage
        let trimIn = 0;
        let trimOut = 0; // Will be set to duration
        
        // Split points array for multi-segment exports
        let splitPoints = [];
        
        // Edit history for undo
        const editHistory = [];
        
        // Save state for undo
        const saveEditState = () => {
            editHistory.push({ trimIn, trimOut });
            if (trimUndoBtn) trimUndoBtn.disabled = false;
        };
        
        // Undo last edit
        const undoEdit = () => {
            if (editHistory.length === 0) return;
            const lastState = editHistory.pop();
            trimIn = lastState.trimIn;
            trimOut = lastState.trimOut;
            updateTrimDisplay();
            this.updateFFmpegCommand(overlay, filename);
            if (editHistory.length === 0 && trimUndoBtn) {
                trimUndoBtn.disabled = true;
            }
        };
        
        // Delete before playhead (trim start)
        const deleteBeforePlayhead = () => {
            const media = mediaElement || video;
            if (!media) return;
            saveEditState();
            trimIn = media.currentTime;
            updateTrimDisplay();
            this.updateFFmpegCommand(overlay, filename);
        };
        
        // Delete after playhead (trim end)
        const deleteAfterPlayhead = () => {
            const media = mediaElement || video;
            if (!media) return;
            saveEditState();
            trimOut = media.currentTime;
            updateTrimDisplay();
            this.updateFFmpegCommand(overlay, filename);
        };
        
        // Split at playhead - creates a visual marker and split point for BAT
        const splitAtPlayhead = () => {
            const media = mediaElement || video;
            if (!media || !media.duration) return;
            
            const currentTime = media.currentTime;
            
            // Don't add split at very start or end
            if (currentTime < 0.1 || currentTime > media.duration - 0.1) return;
            
            // Don't add duplicate split points (within 0.5s)
            if (splitPoints.some(sp => Math.abs(sp - currentTime) < 0.5)) {
                return;
            }
            
            // Add split point
            splitPoints.push(currentTime);
            splitPoints.sort((a, b) => a - b); // Keep sorted
            
            // Create visual marker on timeline
            if (videoTrackContent) {
                const percent = (currentTime / media.duration) * 100;
                const marker = document.createElement('div');
                marker.className = 'split-marker';
                marker.style.left = `${percent}%`;
                marker.title = `Split: ${formatTime(currentTime)} (click to remove)`;
                marker.dataset.splitTime = currentTime;
                
                // Click to remove split point
                marker.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const time = parseFloat(marker.dataset.splitTime);
                    splitPoints = splitPoints.filter(sp => Math.abs(sp - time) > 0.1);
                    marker.remove();
                    this.updateBatEditor(overlay);
                });
                
                videoTrackContent.appendChild(marker);
            }
            
            // Update BAT with split points
            this.maskState = this.maskState || {};
            this.maskState.splitPoints = splitPoints;
            this.updateBatEditor(overlay);
            
            // Visual feedback
            if (trimSplitBtn) {
                trimSplitBtn.style.background = 'rgba(246, 173, 85, 0.5)';
                setTimeout(() => {
                    trimSplitBtn.style.background = '';
                }, 300);
            }
        };
        
        // Format time as M:SS.t (with tenths)
        const formatTime = (seconds) => {
            if (!isFinite(seconds)) return '0:00.0';
            const m = Math.floor(seconds / 60);
            const s = Math.floor(seconds % 60);
            const t = Math.floor((seconds % 1) * 10);
            return `${m}:${s.toString().padStart(2, '0')}.${t}`;
        };
        
        // Format time short (for ruler)
        const formatTimeShort = (seconds) => {
            if (!isFinite(seconds)) return '0:00';
            const m = Math.floor(seconds / 60);
            const s = Math.floor(seconds % 60);
            return `${m}:${s.toString().padStart(2, '0')}`;
        };
        
        // Update time display and playhead position
        const updateTimeDisplay = () => {
            const media = mediaElement || video;
            if (!media) return;
            if (currentTimeEl) currentTimeEl.textContent = formatTime(media.currentTime);
            if (totalTimeEl) totalTimeEl.textContent = formatTime(media.duration);
            
            // Update playhead position
            if (playhead && media.duration > 0) {
                const percent = (media.currentTime / media.duration) * 100;
                playhead.style.left = `${percent}%`;
            }
        };
        
        // Update trim region display
        const updateTrimDisplay = () => {
            const media = mediaElement || video;
            const duration = (media && media.duration) || 1;
            const startPercent = (trimIn / duration) * 100;
            const endPercent = (trimOut / duration) * 100;
            
            if (trimHandleStart) trimHandleStart.style.left = `${startPercent}%`;
            if (trimHandleEnd) trimHandleEnd.style.left = `${endPercent}%`;
            if (trimRegion) {
                trimRegion.style.left = `${startPercent}%`;
                trimRegion.style.width = `${endPercent - startPercent}%`;
            }
            
            if (trimInTimeEl) trimInTimeEl.textContent = `In: ${formatTimeShort(trimIn)}`;
            if (trimOutTimeEl) trimOutTimeEl.textContent = `Out: ${formatTimeShort(trimOut)}`;
            if (trimDurationEl) trimDurationEl.textContent = `Duration: ${formatTimeShort(trimOut - trimIn)}`;
            
            // Store in mask state for FFmpeg command
            this.maskState.trimIn = trimIn;
            this.maskState.trimOut = trimOut;
        };
        
        // Generate timeline ruler marks
        const generateRuler = () => {
            const media = mediaElement || video;
            if (!timelineRuler || !media || !media.duration) return;
            const duration = media.duration;
            
            // Guard against infinite or very large durations
            if (!isFinite(duration) || duration <= 0 || duration > 86400) {
                console.warn('Invalid duration for ruler:', duration);
                return;
            }
            
            const interval = duration <= 30 ? 5 : duration <= 120 ? 10 : 30;
            let html = '';
            for (let t = 0; t <= duration; t += interval) {
                const percent = (t / duration) * 100;
                html += `<span class="ruler-mark" style="left: ${percent}%">${formatTimeShort(t)}</span>`;
            }
            timelineRuler.innerHTML = html;
        };
        
        // Setup media element (video or audio)
        const media = mediaElement || video;
        if (media) {
            media.addEventListener('loadedmetadata', () => {
                updateTimeDisplay();
                trimOut = media.duration;
                this.maskState.duration = media.duration;
                updateTrimDisplay();
                generateRuler();
                
                // Update first clip duration
                if (this.mergeClipsList[0]) {
                    this.mergeClipsList[0].duration = media.duration;
                    this.mergeClipsList[0].trimEnd = media.duration;
                }
                
                // Auto-adapt timeline zoom based on duration
                if (typeof autoAdaptZoom === 'function') {
                    autoAdaptZoom(media.duration);
                }
            });
            media.addEventListener('timeupdate', updateTimeDisplay);
            
            // Don't auto-play, wait for user
            media.pause();
        }
        
        // Transport controls
        if (playPauseBtn && media) {
            playPauseBtn.addEventListener('click', () => {
                if (media.paused) {
                    media.play();
                    playPauseBtn.textContent = '⏸';
                } else {
                    media.pause();
                    playPauseBtn.textContent = '▶';
                }
            });
        }
        
        if (stopBtn && media) {
            stopBtn.addEventListener('click', () => {
                media.pause();
                media.currentTime = trimIn; // Go to trim in point
                if (playPauseBtn) playPauseBtn.textContent = '▶';
            });
        }
        
        if (endBtn && media) {
            endBtn.addEventListener('click', () => {
                media.currentTime = trimOut || media.duration;
            });
        }
        
        // Skip buttons
        const skip = (amount) => {
            if (!media) return;
            media.currentTime = Math.max(0, Math.min(media.duration, media.currentTime + amount));
        };
        
        if (back5Btn) back5Btn.addEventListener('click', () => skip(-5));
        if (back01Btn) back01Btn.addEventListener('click', () => skip(-0.1));
        if (fwd01Btn) fwd01Btn.addEventListener('click', () => skip(0.1));
        if (fwd5Btn) fwd5Btn.addEventListener('click', () => skip(5));
        
        // Speed buttons
        speedBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                if (!media) return;
                const speed = parseFloat(btn.dataset.speed);
                media.playbackRate = speed;
                speedBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });
        
        // Timeline zoom controls - predefined levels
        const zoomLevels = [25, 50, 75, 100, 150, 200, 300, 400];
        let currentZoomIndex = zoomLevels.indexOf(100); // Start at 100%
        
        // Auto-adapt zoom based on video duration
        const autoAdaptZoom = (duration) => {
            if (!isFinite(duration) || duration <= 0) return;
            
            // For longer videos, zoom out; for shorter videos, stay at 100%
            let idealZoom = 100;
            if (duration > 300) { // > 5 min
                idealZoom = 25;
            } else if (duration > 120) { // > 2 min
                idealZoom = 50;
            } else if (duration > 60) { // > 1 min
                idealZoom = 75;
            } else if (duration < 10) { // < 10 sec
                idealZoom = 200;
            }
            
            // Find closest zoom level
            currentZoomIndex = zoomLevels.findIndex(z => z >= idealZoom);
            if (currentZoomIndex === -1) currentZoomIndex = zoomLevels.length - 1;
            timelineZoom = zoomLevels[currentZoomIndex];
            updateZoom();
        };
        
        const updateZoom = () => {
            if (zoomLevelEl) zoomLevelEl.textContent = `${timelineZoom}%`;
            // Scale the timeline tracks container
            const tracksContainer = overlay.querySelector('#timelineTracksContainer');
            if (tracksContainer) {
                tracksContainer.style.width = `${timelineZoom}%`;
            }
        };
        
        if (zoomInBtn) zoomInBtn.addEventListener('click', () => {
            currentZoomIndex = Math.min(zoomLevels.length - 1, currentZoomIndex + 1);
            timelineZoom = zoomLevels[currentZoomIndex];
            updateZoom();
        });
        if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => {
            currentZoomIndex = Math.max(0, currentZoomIndex - 1);
            timelineZoom = zoomLevels[currentZoomIndex];
            updateZoom();
        });
        if (zoomFitBtn) zoomFitBtn.addEventListener('click', () => {
            currentZoomIndex = zoomLevels.indexOf(100);
            timelineZoom = 100;
            updateZoom();
        });
        
        // Click on track to seek
        if (videoTrackContent && media) {
            videoTrackContent.addEventListener('click', (e) => {
                if (e.target.classList.contains('trim-handle')) return;
                if (!media.duration || !isFinite(media.duration)) return; // Guard against NaN
                const rect = videoTrackContent.getBoundingClientRect();
                const percent = (e.clientX - rect.left) / rect.width;
                const newTime = percent * media.duration;
                if (isFinite(newTime)) media.currentTime = newTime;
            });
        }
        
        // Draggable trim handles
        let draggingHandle = null;
        
        const onTrimDrag = (e) => {
            if (!draggingHandle || !videoTrackContent || !media) return;
            if (!media.duration || !isFinite(media.duration)) return; // Guard against NaN
            const rect = videoTrackContent.getBoundingClientRect();
            let percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const time = percent * media.duration;
            
            if (!isFinite(time)) return; // Extra guard
            
            if (draggingHandle === 'start') {
                trimIn = Math.min(time, trimOut - 0.1);
            } else {
                trimOut = Math.max(time, trimIn + 0.1);
            }
            updateTrimDisplay();
            this.updateFFmpegCommand(overlay, filename);
        };
        
        const stopTrimDrag = () => {
            draggingHandle = null;
            document.removeEventListener('mousemove', onTrimDrag);
            document.removeEventListener('mouseup', stopTrimDrag);
        };
        
        if (trimHandleStart) {
            trimHandleStart.addEventListener('mousedown', (e) => {
                e.preventDefault();
                draggingHandle = 'start';
                document.addEventListener('mousemove', onTrimDrag);
                document.addEventListener('mouseup', stopTrimDrag);
            });
        }
        
        if (trimHandleEnd) {
            trimHandleEnd.addEventListener('mousedown', (e) => {
                e.preventDefault();
                draggingHandle = 'end';
                document.addEventListener('mousemove', onTrimDrag);
                document.addEventListener('mouseup', stopTrimDrag);
            });
        }
        
        // Keyboard shortcuts for transport
        const keyHandler = (e) => {
            if (!overlay.parentElement) return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            if (!media) return;
            switch(e.code) {
                case 'Space':
                    e.preventDefault();
                    if (media.paused) {
                        media.play();
                        if (playPauseBtn) playPauseBtn.textContent = '⏸';
                    } else {
                        media.pause();
                        if (playPauseBtn) playPauseBtn.textContent = '▶';
                    }
                    break;
                case 'ArrowLeft':
                    e.preventDefault();
                    skip(e.ctrlKey ? -5 : -0.1);
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    skip(e.ctrlKey ? 5 : 0.1);
                    break;
                case 'Home':
                    e.preventDefault();
                    media.currentTime = trimIn;
                    break;
                case 'End':
                    e.preventDefault();
                    media.currentTime = trimOut || media.duration;
                    break;
                case 'KeyI':
                    e.preventDefault();
                    saveEditState();
                    trimIn = media.currentTime;
                    updateTrimDisplay();
                    this.updateFFmpegCommand(overlay, filename);
                    break;
                case 'KeyO':
                    e.preventDefault();
                    saveEditState();
                    trimOut = media.currentTime;
                    updateTrimDisplay();
                    this.updateFFmpegCommand(overlay, filename);
                    break;
                case 'KeyZ':
                    if (e.ctrlKey) {
                        e.preventDefault();
                        undoEdit();
                    }
                    break;
                case 'BracketLeft': // [ key
                    if (e.ctrlKey) {
                        e.preventDefault();
                        deleteBeforePlayhead();
                    }
                    break;
                case 'BracketRight': // ] key
                    if (e.ctrlKey) {
                        e.preventDefault();
                        deleteAfterPlayhead();
                    }
                    break;
            }
        };
        document.addEventListener('keydown', keyHandler);
        
        // Trim/Split button event listeners
        if (trimDeleteBeforeBtn) {
            trimDeleteBeforeBtn.addEventListener('click', deleteBeforePlayhead);
        }
        if (trimDeleteAfterBtn) {
            trimDeleteAfterBtn.addEventListener('click', deleteAfterPlayhead);
        }
        if (trimSplitBtn) {
            trimSplitBtn.addEventListener('click', splitAtPlayhead);
        }
        if (trimUndoBtn) {
            trimUndoBtn.disabled = true; // Initially disabled
            trimUndoBtn.addEventListener('click', undoEdit);
        }
        
        // Cleanup keyboard handler when overlay closes
        if (!overlay._cleanupHandlers) overlay._cleanupHandlers = [];
        overlay._cleanupHandlers.push(() => {
            document.removeEventListener('keydown', keyHandler);
        });
        
        // Initialize merge clips list with URL for previews
        const mainClipUrl = this.lastRecordedBlob ? URL.createObjectURL(this.lastRecordedBlob) : '';
        this.mergeClipsList = [{ 
            name: filename, 
            blob: this.lastRecordedBlob, 
            url: mainClipUrl,
            isMain: true,
            duration: 0, // Will be set by loadedmetadata
            trimStart: 0,
            trimEnd: 0
        }];
        
        // Cleanup function for closing overlay
        const cleanupAndClose = () => {
            // Run all cleanup handlers
            if (overlay._cleanupHandlers) {
                overlay._cleanupHandlers.forEach(fn => {
                    try { fn(); } catch(e) { /* cleanup error */ }
                });
            }
            overlay.remove();
        };
        
        // Close button ONLY (no click-outside-to-close)
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                cleanupAndClose();
            });
        } else {
            console.error('❌ Close button not found!');
        }
        // NOTE: Removed click-outside-to-close to prevent accidental closure
        
        // ESC key to close
        const escHandler = (e) => {
            if (e.key === 'Escape' && overlay.parentElement) {
                cleanupAndClose();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);
        
        // Drag crop region
        cropRegion.addEventListener('mousedown', (e) => {
            if (e.target.classList.contains('mask-handle')) return;
            this.maskState.isDragging = true;
            this.maskState.startX = e.clientX;
            this.maskState.startY = e.clientY;
            this.maskState.startRect = { x: this.maskState.x, y: this.maskState.y };
            e.preventDefault();
        });
        
        // Resize handles
        handles.forEach(handle => {
            handle.addEventListener('mousedown', (e) => {
                this.maskState.isResizing = true;
                this.maskState.activeHandle = handle.dataset.handle;
                this.maskState.startX = e.clientX;
                this.maskState.startY = e.clientY;
                this.maskState.startRect = { 
                    x: this.maskState.x, y: this.maskState.y,
                    w: this.maskState.w, h: this.maskState.h 
                };
                e.preventDefault();
                e.stopPropagation();
            });
        });
        
        // Mouse move for crop region
        const cropMouseMove = (e) => {
            if (!overlay.parentElement) return; // Overlay was removed
            if (!this.maskState.isDragging && !this.maskState.isResizing) return;
            
            // Use stored display dimensions for accurate scaling
            const displayWidth = this.maskState.displayWidth || this.maskState.videoWidth;
            const displayHeight = this.maskState.displayHeight || this.maskState.videoHeight;
            
            const scaleX = this.maskState.videoWidth / displayWidth;
            const scaleY = this.maskState.videoHeight / displayHeight;
            
            const dx = (e.clientX - this.maskState.startX) * scaleX;
            const dy = (e.clientY - this.maskState.startY) * scaleY;
            
            if (this.maskState.isDragging) {
                this.maskState.x = Math.max(0, Math.min(this.maskState.videoWidth - this.maskState.w, 
                    this.maskState.startRect.x + dx));
                this.maskState.y = Math.max(0, Math.min(this.maskState.videoHeight - this.maskState.h, 
                    this.maskState.startRect.y + dy));
            }
            
            if (this.maskState.isResizing) {
                const h = this.maskState.activeHandle;
                const sr = this.maskState.startRect;
                
                // Determine primary axis based on handle
                let newW = sr.w, newH = sr.h, newX = sr.x, newY = sr.y;
                
                if (h.includes('e')) newW = Math.max(100, sr.w + dx);
                if (h.includes('w')) { newX = sr.x + dx; newW = sr.w - dx; }
                if (h.includes('s')) newH = Math.max(100, sr.h + dy);
                if (h.includes('n')) { newY = sr.y + dy; newH = sr.h - dy; }
                
                // Apply ratio lock
                if (this.maskState.ratioLocked && this.maskState.lockedRatio) {
                    const ratio = this.maskState.lockedRatio;
                    if (h === 'e' || h === 'w') {
                        newH = Math.round(newW / ratio);
                    } else if (h === 'n' || h === 's') {
                        newW = Math.round(newH * ratio);
                    } else {
                        // Corner handles - use width as primary
                        newH = Math.round(newW / ratio);
                    }
                }
                
                this.maskState.x = newX;
                this.maskState.y = newY;
                this.maskState.w = newW;
                this.maskState.h = newH;
                
                // Clamp values
                this.maskState.x = Math.max(0, this.maskState.x);
                this.maskState.y = Math.max(0, this.maskState.y);
                this.maskState.w = Math.min(this.maskState.videoWidth - this.maskState.x, Math.max(100, this.maskState.w));
                this.maskState.h = Math.min(this.maskState.videoHeight - this.maskState.y, Math.max(100, this.maskState.h));
            }
            
            this.updateMaskInputs(overlay);
            this.updateMaskRegion(overlay);
            this.updateFFmpegCommand(overlay, filename);
        };
        
        // Mouse up for crop region
        const cropMouseUp = () => {
            if (!overlay.parentElement) return; // Overlay was removed
            this.maskState.isDragging = false;
            this.maskState.isResizing = false;
            this.maskState.activeHandle = null;
        };
        
        document.addEventListener('mousemove', cropMouseMove);
        document.addEventListener('mouseup', cropMouseUp);
        
        // Store cleanup functions for overlay removal
        overlay._cleanupHandlers = overlay._cleanupHandlers || [];
        overlay._cleanupHandlers.push(() => {
            document.removeEventListener('mousemove', cropMouseMove);
            document.removeEventListener('mouseup', cropMouseUp);
        });
        
        // Input changes
        inputs.forEach(input => {
            input.addEventListener('change', () => {
                this.maskState.x = parseInt(overlay.querySelector('#maskX').value) || 0;
                this.maskState.y = parseInt(overlay.querySelector('#maskY').value) || 0;
                const newW = parseInt(overlay.querySelector('#maskW').value) || 100;
                const newH = parseInt(overlay.querySelector('#maskH').value) || 100;
                
                // If ratio locked, adjust the other dimension
                if (this.maskState.ratioLocked && this.maskState.lockedRatio) {
                    if (newW !== this.maskState.w) {
                        this.maskState.w = newW;
                        this.maskState.h = Math.round(newW / this.maskState.lockedRatio);
                    } else if (newH !== this.maskState.h) {
                        this.maskState.h = newH;
                        this.maskState.w = Math.round(newH * this.maskState.lockedRatio);
                    }
                } else {
                    this.maskState.w = newW;
                    this.maskState.h = newH;
                }
                
                this.updateMaskInputs(overlay);
                this.updateMaskRegion(overlay);
                this.updateFFmpegCommand(overlay, filename);
            });
        });
        
        // Ratio Lock button (cadenas)
        const ratioLockBtn = overlay.querySelector('#maskRatioLock');
        if (ratioLockBtn) {
            ratioLockBtn.addEventListener('click', () => {
                this.maskState.ratioLocked = !this.maskState.ratioLocked;
                if (this.maskState.ratioLocked) {
                    this.maskState.lockedRatio = this.maskState.w / this.maskState.h;
                    ratioLockBtn.textContent = '🔒';
                    ratioLockBtn.classList.add('locked');
                    ratioLockBtn.title = `Ratio locked: ${this.maskState.w}:${this.maskState.h}`;
                } else {
                    this.maskState.lockedRatio = null;
                    ratioLockBtn.textContent = '🔓';
                    ratioLockBtn.classList.remove('locked');
                    ratioLockBtn.title = 'Lock aspect ratio';
                }
            });
        }
        
        // Preset dropdown select
        const presetSelect = overlay.querySelector('#maskPresetSelect');
        if (presetSelect) {
            presetSelect.addEventListener('change', () => {
                const aspect = presetSelect.value;
                if (!aspect) return;
                
                const [aw, ah] = aspect.split(':').map(Number);
                const maxW = this.maskState.videoWidth - this.maskState.x;
                const maxH = this.maskState.videoHeight - this.maskState.y;
                
                // Calculate best fit
                let w = maxW, h = Math.round(maxW * ah / aw);
                if (h > maxH) { h = maxH; w = Math.round(maxH * aw / ah); }
                
                this.maskState.w = w;
                this.maskState.h = h;
                
                // Auto-lock to this ratio
                this.maskState.ratioLocked = true;
                this.maskState.lockedRatio = aw / ah;
                ratioLockBtn.textContent = '🔒';
                ratioLockBtn.classList.add('locked');
                ratioLockBtn.title = `Ratio locked: ${aw}:${ah}`;
                
                this.updateMaskInputs(overlay);
                this.updateMaskRegion(overlay);
                this.updateFFmpegCommand(overlay, filename);
                
                // Reset dropdown
                presetSelect.value = '';
            });
        }
        
        // Aspect ratio preset buttons
        presets.forEach(btn => {
            btn.addEventListener('click', () => {
                const [aw, ah] = btn.dataset.aspect.split(':').map(Number);
                const maxW = this.maskState.videoWidth - this.maskState.x;
                const maxH = this.maskState.videoHeight - this.maskState.y;
                
                // Calculate best fit
                let w = maxW, h = Math.round(maxW * ah / aw);
                if (h > maxH) { h = maxH; w = Math.round(maxH * aw / ah); }
                
                this.maskState.w = w;
                this.maskState.h = h;
                
                // Auto-lock to this ratio
                this.maskState.ratioLocked = true;
                this.maskState.lockedRatio = aw / ah;
                ratioLockBtn.textContent = '🔒';
                ratioLockBtn.classList.add('locked');
                ratioLockBtn.title = `Ratio locked: ${aw}:${ah}`;
                
                this.updateMaskInputs(overlay);
                this.updateMaskRegion(overlay);
                this.updateFFmpegCommand(overlay, filename);
            });
        });
        
        // Copy FFmpeg command
        if (ffmpegCopyBtn) {
            ffmpegCopyBtn.addEventListener('click', () => {
                const cmd = overlay.querySelector('#maskFFmpegCmd').textContent;
                navigator.clipboard.writeText(cmd);
                ffmpegCopyBtn.textContent = '✅';
                setTimeout(() => ffmpegCopyBtn.textContent = '📋', 1500);
            });
        }
        
        // Generate .BAT - open BAT editor panel
        if (generateBatBtn) {
            generateBatBtn.addEventListener('click', () => {
                const batPanel = overlay.querySelector('#batEditorPanel');
                if (batPanel) {
                    batPanel.style.display = batPanel.style.display === 'none' ? 'block' : 'none';
                    this.updateBatEditor(overlay);
                }
            });
        }
        
        // Download Video only
        if (applyBtn) {
            applyBtn.addEventListener('click', () => {
                // Check for blob from recording or loaded file
                const blob = this.lastRecordedBlob || (this.mergeClipsList[0]?.blob);
                const downloadName = this.currentFilename || filename || 'video.webm';
                
                if (blob) {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = downloadName;
                    a.click();
                    URL.revokeObjectURL(url);
                    applyBtn.textContent = '✅ Downloaded!';
                    setTimeout(() => applyBtn.textContent = '✅ Download Video', 2000);
                } else {
                    alert('No video to download. Load a video first.');
                }
            });
        }
        
        // Playlist panel handlers
        this.setupPlaylistHandlers(overlay, filename);
        
        // Timeline bar handlers
        this.setupTimelineBarHandlers(overlay, filename);
        
        // Clip previews panel handlers
        this.setupClipPreviewsHandlers(overlay);
        
        // Audio track handlers
        this.setupAudioTrackHandlers(overlay, filename);
        
        // Audio-only mode: setup waveform button
        if (this.isAudioOnlyMode) {
            const genAudioOnlyWaveformBtn = overlay.querySelector('#genAudioOnlyWaveformBtn');
            const audioOnlyPlayer = overlay.querySelector('#audioOnlyPlayer');
            const audioOnlyWaveform = overlay.querySelector('#audioOnlyWaveform');
            
            if (genAudioOnlyWaveformBtn && audioOnlyPlayer) {
                genAudioOnlyWaveformBtn.addEventListener('click', async () => {
                    genAudioOnlyWaveformBtn.textContent = '⏳ Generating...';
                    genAudioOnlyWaveformBtn.disabled = true;
                    
                    try {
                        // Fetch the audio source and generate waveform
                        const response = await fetch(audioOnlyPlayer.src);
                        const arrayBuffer = await response.arrayBuffer();
                        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
                        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
                        
                        // Generate and display waveform
                        this.renderLargeWaveform(audioOnlyWaveform, audioBuffer);
                    } catch (err) {
                        console.error('❌ Waveform generation failed:', err);
                        genAudioOnlyWaveformBtn.textContent = '❌ Failed';
                    }
                });
            }
        }
        
        // Empty mode: setup load buttons
        if (this.isEmptyMode) {
            const loadEmptyVideoBtn = overlay.querySelector('#loadEmptyVideoBtn');
            const loadEmptyAudioBtn = overlay.querySelector('#loadEmptyAudioBtn');
            
            if (loadEmptyVideoBtn) {
                loadEmptyVideoBtn.addEventListener('click', () => {
                    this.loadMediaIntoEditor(overlay, 'video');
                });
            }
            if (loadEmptyAudioBtn) {
                loadEmptyAudioBtn.addEventListener('click', () => {
                    this.loadMediaIntoEditor(overlay, 'audio');
                });
            }
        }
        
        // Main action Load Video button
        const loadVideoBtn = overlay.querySelector('#maskLoadVideo');
        if (loadVideoBtn) {
            loadVideoBtn.addEventListener('click', () => {
                this.loadMediaIntoEditor(overlay, 'video');
            });
        }
        
        // Main action Load Audio button
        const loadAudioMainBtn = overlay.querySelector('#maskLoadAudioMain');
        if (loadAudioMainBtn) {
            loadAudioMainBtn.addEventListener('click', () => {
                this.loadMediaIntoEditor(overlay, 'audio');
            });
        }
        
        // Process Online button - opens web-based video processing service
        const processOnlineBtn = overlay.querySelector('#maskProcessOnline');
        if (processOnlineBtn) {
            processOnlineBtn.addEventListener('click', () => {
                this.openOnlineProcessor();
            });
        }
        
        // Audio toggle buttons (video sound / both / audio track)
        this.setupAudioToggleHandlers(overlay);
        
        // Update timeline bar with initial clip
        this.updateTimelineBar(overlay);
        
        // Check HTTPS/localhost for wasm features
        this.updateWasmAvailability(overlay);
    }
    
    // Load media (video/audio) into the editor
    loadMediaIntoEditor(overlay, type = 'video') {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = type === 'audio' ? 'audio/*,.mp3,.wav,.ogg,.m4a,.webm' : 'video/*,.webm,.mp4,.mov,.avi';
        
        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            const url = URL.createObjectURL(file);
            
            if (type === 'video') {
                // Load into main video player
                const video = overlay.querySelector('.mask-video-preview');
                const container = overlay.querySelector('.mask-video-container');
                const emptyPlaceholder = overlay.querySelector('#maskEmptyPlaceholder');
                
                if (video) {
                    video.src = url;
                    video.load();
                    video.play().catch(e => {
                        // Ignore AbortError - happens when play is interrupted by pause
                        if (e.name !== 'AbortError') console.warn('Video play failed:', e);
                    });
                }
                if (container) container.style.display = 'block';
                if (emptyPlaceholder) emptyPlaceholder.style.display = 'none';
                
                // Update state
                this.isEmptyMode = false;
                this.currentFilename = file.name;
                overlay.querySelector('.mask-editor-container').classList.remove('empty-mode');
                overlay.querySelector('.mask-editor-header h3').textContent = '🎭 Mask Editor';
                
                // Update merge clips list
                const duration = await this.getVideoDuration(file);
                this.mergeClipsList = [{
                    name: file.name,
                    blob: file,
                    url: url,
                    isMain: true,
                    duration: duration,
                    trimStart: 0,
                    trimEnd: duration
                }];
                this.updateTimelineBar(overlay);
                this.updateFFmpegCommand(overlay, file.name);
                
            } else {
                // Load as audio track
                this.maskState.audio = {
                    blob: file,
                    url: url,
                    filename: file.name,
                    gain: 0,
                    offset: 0
                };
                
                // Update audio section UI
                const statusSpan = overlay.querySelector('#audioTrackStatus');
                const filenameSpan = overlay.querySelector('#audioFilename');
                const audioInfoDiv = overlay.querySelector('#audioTrackInfo');
                const offsetControl = overlay.querySelector('#audioOffsetControl');
                const gainControl = overlay.querySelector('#audioGainControl');
                const loadBtn = overlay.querySelector('#loadAudioTrackBtn');
                
                if (statusSpan) statusSpan.textContent = '✓ Loaded';
                if (filenameSpan) filenameSpan.textContent = `🎵 ${file.name}`;
                if (audioInfoDiv) audioInfoDiv.style.display = 'flex';
                if (offsetControl) offsetControl.style.display = 'flex';
                if (gainControl) gainControl.style.display = 'flex';
                if (loadBtn) loadBtn.style.display = 'none';
                
                // Generate waveform
                this.generateSimpleWaveform(overlay);
                this.updateFFmpegCommand(overlay, this.currentFilename);
            }
        };
        
        input.click();
    }
    
    // Setup audio toggle handlers (video sound / both / audio track only)
    setupAudioToggleHandlers(overlay) {
        const video = overlay.querySelector('.mask-video-preview');
        const audioPreview = overlay.querySelector('#maskAudioPreview');
        
        const videoBtn = overlay.querySelector('#audioToggleVideo');
        const bothBtn = overlay.querySelector('#audioToggleBoth');
        const trackBtn = overlay.querySelector('#audioToggleTrack');
        
        // Audio playback mode state
        this.audioPlaybackMode = 'both'; // 'video', 'both', 'track'
        
        const setMode = (mode) => {
            this.audioPlaybackMode = mode;
            
            // Update button states
            [videoBtn, bothBtn, trackBtn].forEach(b => b?.classList.remove('active'));
            
            if (mode === 'video' && videoBtn) {
                videoBtn.classList.add('active');
                if (video) video.muted = false;
                if (audioPreview) audioPreview.muted = true;
            } else if (mode === 'both' && bothBtn) {
                bothBtn.classList.add('active');
                if (video) video.muted = false;
                if (audioPreview) audioPreview.muted = false;
            } else if (mode === 'track' && trackBtn) {
                trackBtn.classList.add('active');
                if (video) video.muted = true;
                if (audioPreview) audioPreview.muted = false;
            }
        };
        
        if (videoBtn) videoBtn.addEventListener('click', () => setMode('video'));
        if (bothBtn) bothBtn.addEventListener('click', () => setMode('both'));
        if (trackBtn) trackBtn.addEventListener('click', () => setMode('track'));
        
        // Default to video mode (muted in editor by default)
        if (video) video.muted = true;
    }

    async getVideoDuration(file) {
        return new Promise((resolve) => {
            const video = document.createElement('video');
            video.preload = 'metadata';
            video.onloadedmetadata = () => {
                URL.revokeObjectURL(video.src);
                resolve(video.duration || 0);
            };
            video.onerror = () => resolve(0);
            video.src = URL.createObjectURL(file);
        });
    }
    
    // Parse date from filename like smart-studio_2025-12-06T18-29-03.webm
    parseFilenameDate(filename) {
        // Try multiple patterns
        const patterns = [
            /(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})/,  // 2025-12-06T18-29-03
            /(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})/,  // 2025-12-06_18-29-03
            /_(\d+)\.webm$/,                           // timestamp in ms
        ];
        
        for (const pattern of patterns) {
            const match = filename.match(pattern);
            if (match) {
                const dateStr = match[1].replace(/-/g, (m, i) => i > 9 ? ':' : '-');
                const parsed = new Date(dateStr.replace('T', ' ').replace(/-/g, ':'));
                if (!isNaN(parsed.getTime())) {
                    return parsed;
                }
                // Try as timestamp
                const ts = parseInt(match[1]);
                if (ts > 1000000000000) { // Valid ms timestamp
                    return new Date(ts);
                }
            }
        }
        return new Date(0); // Unknown = oldest
    }
    
    // Sort clips by date (oldest first for proper merge order)
    sortClipsByDate() {
        // Mark current recording
        this.mergeClipsList.forEach(clip => {
            clip.parsedDate = clip.isMain ? new Date() : this.parseFilenameDate(clip.name);
        });
        
        this.mergeClipsList.sort((a, b) => a.parsedDate - b.parsedDate);
    }
    
    setupPlaylistHandlers(overlay, filename) {
        const panel = overlay.querySelector('#maskPlaylistPanel');
        const closeBtn = overlay.querySelector('#playlistClose');
        const mergeBtn = overlay.querySelector('#playlistMergeBtn');
        const batBtn = overlay.querySelector('#playlistBatBtn');
        
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                panel.style.display = 'none';
            });
        }
        
        // Sort by date button
        const sortBtn = overlay.querySelector('#playlistSortBtn');
        if (sortBtn) {
            sortBtn.addEventListener('click', () => {
                this.sortClipsByDate();
                this.updatePlaylistUI(overlay);
                sortBtn.textContent = '📅 Sorted!';
                setTimeout(() => sortBtn.textContent = '📅 Sort', 1500);
            });
        }
        
        if (mergeBtn) {
            mergeBtn.addEventListener('click', async () => {
                if (this.mergeClipsList.length < 1) {
                    alert('Add at least one clip to merge.');
                    return;
                }
                await this.mergeClipsWithFFmpeg(overlay);
            });
        }
        
        if (batBtn) {
            batBtn.addEventListener('click', () => {
                // Auto-sort before generating BAT for correct order
                this.sortClipsByDate();
                this.generateMergePlaylistBat(filename);
            });
        }
    }
    
    // Setup timeline bar button handlers
    setupTimelineBarHandlers(overlay, filename) {
        // Store filename for later use if not provided
        const currentFilename = filename || this.currentFilename || 'video.webm';
        const loadBtn = overlay.querySelector('#timelineLoadBtn');
        const sortBtn = overlay.querySelector('#timelineSortBtn');
        const batBtn = overlay.querySelector('#timelineBatBtn');
        const batPanel = overlay.querySelector('#batEditorPanel');
        const batClose = overlay.querySelector('#batEditorClose');
        const batCopy = overlay.querySelector('#batEditorCopy');
        const batDownload = overlay.querySelector('#batEditorDownload');
        const batContent = overlay.querySelector('#batEditorContent');
        
        if (loadBtn) {
            loadBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                
                // Trigger file input for loading clips - create fresh input each time
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = 'video/*,.webm,.mp4,.mkv,.avi,.mov,.wmv,.flv';
                input.multiple = true;
                input.style.display = 'none';
                document.body.appendChild(input);
                
                input.onchange = async () => {
                    // Auto-save current clip if present
                    const hasMainClip = this.mergeClipsList.some(c => c.isMain);
                    if (hasMainClip) {
                        await this.autoSaveCurrentClip(overlay);
                    }
                    
                    for (const file of input.files) {
                        // Skip if already loaded (by name)
                        if (this.mergeClipsList.some(c => c.name === file.name)) {
                            continue;
                        }
                        
                        let duration = await this.getVideoDuration(file);
                        if (!isFinite(duration) || duration <= 0) duration = 10;
                        const clipUrl = URL.createObjectURL(file);
                        this.mergeClipsList.push({
                            name: file.name,
                            url: clipUrl,
                            blob: file,
                            duration: duration,
                            trimStart: 0,
                            trimEnd: duration,
                            lastModified: file.lastModified
                        });
                    }
                    this.updateTimelineBar(overlay);
                    this.updatePlaylistUI(overlay);
                    this.updateClipPreviews(overlay);
                    
                    // Clean up
                    input.remove();
                };
                
                // Handle cancel - cleanup
                input.oncancel = () => input.remove();
                
                // Trigger click
                requestAnimationFrame(() => input.click());
            });
        }
        
        if (sortBtn) {
            sortBtn.addEventListener('click', () => {
                this.sortClipsByDate();
                this.updateTimelineBar(overlay);
                this.updatePlaylistUI(overlay);
                sortBtn.textContent = '✓';
                setTimeout(() => sortBtn.textContent = '📅', 1500);
            });
        }
        
        // BAT Editor handlers
        if (batBtn && batPanel) {
            batBtn.addEventListener('click', () => {
                batPanel.style.display = batPanel.style.display === 'none' ? 'flex' : 'none';
                if (batPanel.style.display === 'flex') {
                    this.updateBatEditor(overlay);
                }
            });
        }
        
        // BAT mode radio buttons (hidden, synced with visible buttons)
        const batModeRadios = overlay.querySelectorAll('input[name="batMode"]');
        batModeRadios.forEach(radio => {
            radio.addEventListener('change', () => {
                this.updateBatEditor(overlay);
                this.updateFFmpegCommand(overlay, currentFilename);
            });
        });
        
        // Visible BAT mode button handlers
        const batModeButtons = overlay.querySelectorAll('.bat-mode-btn');
        batModeButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                // Remove active from all
                batModeButtons.forEach(b => b.classList.remove('active'));
                // Add active to clicked
                btn.classList.add('active');
                
                // Sync with hidden radio button
                const mode = btn.dataset.mode;
                const radio = overlay.querySelector(`input[name="batMode"][value="${mode}"]`);
                if (radio) {
                    radio.checked = true;
                }
                
                // Update editors
                this.updateBatEditor(overlay);
                this.updateFFmpegCommand(overlay, currentFilename);
            });
        });
        
        // Remove clip button handler
        const removeClipBtn = overlay.querySelector('#timelineRemoveClipBtn');
        if (removeClipBtn) {
            removeClipBtn.addEventListener('click', () => {
                this.removeSelectedClip(overlay);
            });
        }
        
        if (batClose) {
            batClose.addEventListener('click', () => {
                batPanel.style.display = 'none';
            });
        }
        
        if (batCopy) {
            batCopy.addEventListener('click', () => {
                navigator.clipboard.writeText(batContent.value);
                batCopy.textContent = '✓ Copied!';
                setTimeout(() => batCopy.textContent = '📋 Copy', 1500);
            });
        }
        
        if (batDownload) {
            batDownload.addEventListener('click', () => {
                const blob = new Blob([batContent.value], { type: 'application/bat' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                // Dynamic filename based on mode
                const mode = overlay.querySelector('input[name="batMode"]:checked')?.value || 'both';
                const filename = mode === 'crop' ? 'crop' : mode === 'merge' ? 'merge' : 'crop_merge';
                a.download = `smart-studio_${filename}_${Date.now()}.bat`;
                a.click();
                URL.revokeObjectURL(url);
                batDownload.textContent = '✓ Downloaded!';
                setTimeout(() => batDownload.textContent = '💾 Download .BAT', 1500);
            });
        }
    }
    
    // Generate and update BAT editor content
    updateBatEditor(overlay) {
        const batContent = overlay.querySelector('#batEditorContent');
        if (!batContent) return;
        
        const ffmpegPath = this.getFFmpegPath();
        const crops = this.maskState || { x: 0, y: 0, w: 1920, h: 1080, videoWidth: 1920, videoHeight: 1080, trimIn: 0, trimOut: 0, duration: 0 };
        const audio = crops.audio || {};
        
        // Get mode from buttons or radio
        const activeBtn = overlay.querySelector('.bat-mode-btn.active');
        const mode = activeBtn?.dataset.mode || overlay.querySelector('input[name="batMode"]:checked')?.value || 'crop';
        
        // Get selected output format
        const outputFormat = this.selectedOutputFormat || 'mp4';
        
        // Format configurations for FFmpeg commands
        const formatConfigs = {
            'mp4': { ext: 'mp4', vcodec: '-c:v libx264 -crf 23 -preset medium', acodec: '-c:a aac -b:a 192k' },
            'webm': { ext: 'webm', vcodec: '-c:v libvpx-vp9 -crf 30 -b:v 0', acodec: '-c:a libopus' },
            'gif': { ext: 'gif', vcodec: '-vf "fps=15,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse"', acodec: '', isGif: true },
            'mp3': { ext: 'mp3', vcodec: '-vn', acodec: '-c:a libmp3lame -b:a 320k', audioOnly: true },
        };
        const config = formatConfigs[outputFormat] || formatConfigs['mp4'];
        
        const hasCrop = crops.w < crops.videoWidth || crops.h < crops.videoHeight;
        const hasAudio = audio.blob && audio.filename;
        const hasTrim = (crops.trimIn > 0.1) || (crops.trimOut > 0.1 && crops.trimOut < crops.duration - 0.1);
        const splitPoints = crops.splitPoints || [];
        const hasSplit = splitPoints.length > 0;
        
        // Determine what operations to include based on mode
        const includeCrop = mode === 'crop' || mode === 'all';
        const includeTrim = mode === 'trim' || mode === 'all';
        const includeMerge = mode === 'merge' || mode === 'all';
        const includeAudio = (mode === 'audio' || mode === 'all') && hasAudio;
        
        // Ensure mergeClipsList exists with at least a default clip
        const clipsList = this.mergeClipsList && this.mergeClipsList.length > 0 
            ? this.mergeClipsList 
            : [{ name: this.currentFilename || 'video.webm', duration: crops.duration || 0 }];
        
        // Helper to get output filename with correct extension
        const getOutputName = (inputName, suffix) => {
            const baseName = inputName.replace(/\.[^.]+$/, '');
            return `${baseName}${suffix}.${config.ext}`;
        };
        
        let bat = `@echo off
REM ========================================
REM Smart Studio - Video Processing Script
REM Generated: ${new Date().toLocaleString()}
REM Mode: ${mode.toUpperCase()}${hasAudio ? ' + AUDIO' : ''}
REM Output Format: ${outputFormat.toUpperCase()}
REM ========================================
REM Clips: ${clipsList.length}
${hasCrop ? `REM Crop: ${crops.w}x${crops.h} at (${crops.x},${crops.y})` : 'REM Crop: None (full frame)'}
${hasTrim ? `REM Trim: ${crops.trimIn.toFixed(2)}s to ${crops.trimOut.toFixed(2)}s` : 'REM Trim: None (full duration)'}
${hasSplit ? `REM Splits: ${splitPoints.length} points at ${splitPoints.map(t => t.toFixed(2) + 's').join(', ')}` : 'REM Splits: None'}
${hasAudio ? `REM Audio: ${audio.filename} (Offset: ${audio.offset || 0}s, Gain: ${audio.gain || 0}dB)` : 'REM Audio: None'}
REM ========================================

set FFMPEG="${ffmpegPath}"

`;

        // CROP or TRIM mode: process each clip
        if (includeCrop || includeTrim) {
            bat += `REM ========================================\nREM ${includeCrop && includeTrim ? 'CROP + TRIM' : includeCrop ? 'CROP' : 'TRIM'} EACH CLIP\nREM ========================================\n\n`;
            
            // Check if external audio needs to be trimmed too
            const hasExternalAudio = audio.blob && audio.filename;
            
            clipsList.forEach((clip, i) => {
                const safeDur = (isFinite(clip.duration) && clip.duration > 0) ? clip.duration : (crops.duration || 10);
                const start = includeTrim ? (isFinite(crops.trimIn) && crops.trimIn >= 0 ? crops.trimIn : 0) : 0;
                const end = includeTrim ? (isFinite(crops.trimOut) && crops.trimOut > 0 ? crops.trimOut : safeDur) : safeDur;
                const duration = Math.max(0, end - start);
                const hasClipTrim = start > 0 || (end > 0 && end < safeDur - 0.1);
                const suffix = (includeCrop && hasCrop) ? '_cropped' : (hasClipTrim ? '_trimmed' : '_processed');
                const outputName = getOutputName(clip.name, suffix);
                
                bat += `echo Processing clip ${i + 1}/${clipsList.length}: ${clip.name}\n`;
                
                let cmd = `%FFMPEG% -y`; // -y to auto-overwrite
                if (hasClipTrim && includeTrim) {
                    cmd += ` -ss ${start.toFixed(2)}`;
                }
                cmd += ` -i "${clip.name}"`;
                if (hasClipTrim && duration > 0 && includeTrim) {
                    cmd += ` -t ${duration.toFixed(2)}`;
                }
                
                // Build video filter for crop (and GIF if needed)
                if (config.isGif) {
                    // GIF needs special filter chain
                    if (includeCrop && hasCrop) {
                        cmd += ` -vf "crop=${crops.w}:${crops.h}:${crops.x}:${crops.y},fps=15,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse"`;
                    } else {
                        cmd += ` ${config.vcodec}`;
                    }
                } else if (config.audioOnly) {
                    // Audio only - no video
                    cmd += ` ${config.vcodec} ${config.acodec}`;
                } else {
                    // Regular video format
                    if (includeCrop && hasCrop) {
                        cmd += ` -vf "crop=${crops.w}:${crops.h}:${crops.x}:${crops.y}"`;
                    }
                    cmd += ` ${config.vcodec} ${config.acodec}`;
                }
                
                cmd += ` "${outputName}"`;
                
                bat += `${cmd}\n`;
                
                // Also trim external audio to match (only once, for first clip)
                if (hasExternalAudio && hasClipTrim && includeTrim && i === 0) {
                    const audioBaseName = audio.filename.replace(/\.[^.]+$/, '');
                    const audioOutputName = `${audioBaseName}_trimmed.webm`;
                    bat += `echo Trimming audio to match: ${audio.filename}\n`;
                    bat += `%FFMPEG% -y -ss ${start.toFixed(2)} -i "${audio.filename}" -t ${duration.toFixed(2)} -c:a copy "${audioOutputName}"\n`;
                }
                
                bat += `\n`;
            });
        }
        
        // SPLIT mode: split video at marked points
        if (hasSplit && clipsList.length > 0) {
            bat += `REM ========================================\nREM SPLIT VIDEO AT MARKERS\nREM ========================================\n\n`;
            
            const inputFile = clipsList[0]?.name || 'video.webm';
            const baseName = inputFile.replace(/\.[^.]+$/, '');
            const duration = crops.duration || 60;
            
            // Build segments from split points (0 -> split1, split1 -> split2, ..., splitN -> end)
            const segments = [];
            let prevTime = 0;
            splitPoints.forEach((splitTime, i) => {
                segments.push({ start: prevTime, end: splitTime, index: i + 1 });
                prevTime = splitTime;
            });
            // Add final segment (last split to end)
            segments.push({ start: prevTime, end: duration, index: segments.length + 1 });
            
            bat += `echo Splitting "${inputFile}" into ${segments.length} segments...\n`;
            
            // Check if we have external audio to split too
            const hasExternalAudio = audio.blob && audio.filename;
            if (hasExternalAudio) {
                bat += `echo Also splitting audio: ${audio.filename}\n`;
            }
            bat += `\n`;
            
            segments.forEach((seg) => {
                const segDuration = seg.end - seg.start;
                const outputName = `${baseName}_part${seg.index}.${config.ext}`;
                
                bat += `echo Creating segment ${seg.index}: ${seg.start.toFixed(2)}s to ${seg.end.toFixed(2)}s\n`;
                
                let cmd = `%FFMPEG% -y -ss ${seg.start.toFixed(2)} -i "${inputFile}" -t ${segDuration.toFixed(2)}`;
                
                if (config.isGif) {
                    cmd += ` ${config.vcodec}`;
                } else if (config.audioOnly) {
                    cmd += ` ${config.vcodec} ${config.acodec}`;
                } else {
                    cmd += ` ${config.vcodec} ${config.acodec}`;
                }
                
                cmd += ` "${outputName}"`;
                bat += `${cmd}\n`;
                
                // Also split external audio if present
                if (hasExternalAudio) {
                    const audioBaseName = audio.filename.replace(/\.[^.]+$/, '');
                    const audioOutputName = `${audioBaseName}_part${seg.index}.${config.audioOnly ? config.ext : 'webm'}`;
                    bat += `%FFMPEG% -y -ss ${seg.start.toFixed(2)} -i "${audio.filename}" -t ${segDuration.toFixed(2)} -c:a copy "${audioOutputName}"\n`;
                }
                bat += `\n`;
            });
            
            bat += `echo Split complete! Created ${segments.length} video segments${hasExternalAudio ? ' + audio segments' : ''}.\n\n`;
        }
        
        // MERGE mode: concat all clips
        if (includeMerge && clipsList.length > 1) {
            bat += `REM ========================================\nREM MERGE ALL CLIPS\nREM ========================================\n\n`;
            bat += `echo Creating concat list...\n(\n`;
            
            clipsList.forEach((clip, i) => {
                // Use processed version if crop/trim was applied, otherwise original
                let fileName;
                if (includeCrop || includeTrim) {
                    const suffix = (includeCrop && hasCrop) ? '_cropped' : (hasTrim ? '_trimmed' : '_processed');
                    fileName = getOutputName(clip.name, suffix);
                } else {
                    fileName = clip.name;
                }
                bat += `  echo file '${fileName}'\n`;
            });
            
            bat += `) > concat_list.txt\n\n`;
            bat += `echo Merging ${clipsList.length} clips...\n`;
            bat += `%FFMPEG% -y -f concat -safe 0 -i concat_list.txt ${config.vcodec} ${config.acodec} "merged_output.${config.ext}"\n\n`;
            bat += `echo Cleaning up...\ndel concat_list.txt\n`;
        }
        
        // AUDIO mode: merge external audio with video
        if (includeAudio && !config.audioOnly) {
            bat += `\nREM ========================================\nREM MERGE AUDIO TRACK\nREM ========================================\n\n`;
            
            // Determine input video (use merged output if merge was done, or processed clip)
            let videoInput;
            if (includeMerge && clipsList.length > 1) {
                videoInput = `merged_output.${config.ext}`;
            } else if (includeCrop || includeTrim) {
                const suffix = (includeCrop && hasCrop) ? '_cropped' : (hasTrim ? '_trimmed' : '_processed');
                videoInput = getOutputName(clipsList[0]?.name || 'video.webm', suffix);
            } else {
                videoInput = clipsList[0]?.name || 'video.webm';
            }
            
            const audioFilename = audio.filename;
            const audioOffset = audio.offset || 0;
            const audioGain = audio.gain || 0;
            
            // Calculate trim values for audio to match video
            const trimStart = hasTrim ? (isFinite(crops.trimIn) ? crops.trimIn : 0) : 0;
            const trimEnd = hasTrim ? (isFinite(crops.trimOut) ? crops.trimOut : crops.duration) : crops.duration;
            const trimDuration = trimEnd - trimStart;
            
            bat += `echo Merging audio: ${audioFilename}\n`;
            bat += `echo With video: ${videoInput}\n`;
            if (hasTrim) {
                bat += `echo Audio will be trimmed to match video: ${trimStart.toFixed(2)}s to ${trimEnd.toFixed(2)}s\n`;
            }
            bat += `\n`;
            
            // Check if we should try to mix with existing video audio or just add audio
            // If video file contains "video_only" in name, it has no audio track
            const videoHasNoAudio = videoInput.toLowerCase().includes('video_only') || 
                                    videoInput.toLowerCase().includes('no_audio') ||
                                    videoInput.toLowerCase().includes('noaudio');
            
            // Build filter_complex to mix video audio + external audio (like Sync Player)
            // Only use amix if video has audio; otherwise just apply filters to external audio
            let filterComplex = '';
            let audioFilters = [];
            
            // Apply gain to external audio
            if (audioGain !== 0) {
                audioFilters.push(`volume=${audioGain}dB`);
            }
            // Apply delay for positive offset (audio starts later)
            if (audioOffset > 0) {
                audioFilters.push(`adelay=${Math.round(audioOffset * 1000)}|${Math.round(audioOffset * 1000)}`);
            }
            
            // Different approach based on whether video has audio
            let useFilterComplex = !videoHasNoAudio;
            
            if (!videoHasNoAudio && audioFilters.length > 0) {
                // Apply filters to external audio, then mix with video audio
                filterComplex = `[0:a]volume=1.0[a0];[1:a]${audioFilters.join(',')}[a1];[a0][a1]amix=inputs=2:duration=longest:normalize=0[aout]`;
            } else if (!videoHasNoAudio) {
                // Simple audio mix without filters
                filterComplex = '[0:a][1:a]amix=inputs=2:duration=longest:normalize=0[aout]';
            } else if (audioFilters.length > 0) {
                // Video has no audio - just apply filters to external audio
                filterComplex = `[1:a]${audioFilters.join(',')}[aout]`;
            }
            
            // FFmpeg command with filter_complex for proper audio mixing
            let mergeCmd = `%FFMPEG% -y`;
            
            // Handle negative offset (trim audio start)
            if (audioOffset < 0) {
                mergeCmd += ` -ss ${Math.abs(audioOffset).toFixed(2)}`;
            }
            mergeCmd += ` -i "${videoInput}"`;
            
            // Second input (external audio) - apply same trim as video + handle negative offset
            if (hasTrim && trimStart > 0) {
                // Audio should start at same trim point as video
                const audioSeek = trimStart + (audioOffset < 0 ? Math.abs(audioOffset) : 0);
                mergeCmd += ` -ss ${audioSeek.toFixed(2)}`;
            } else if (audioOffset < 0) {
                mergeCmd += ` -ss ${Math.abs(audioOffset).toFixed(2)}`;
            }
            mergeCmd += ` -i "${audioFilename}"`;
            
            // Apply trim duration if trimming
            if (hasTrim && trimDuration > 0) {
                mergeCmd += ` -t ${trimDuration.toFixed(2)}`;
            }
            
            // Use filter_complex to mix audio tracks (if video has audio or filters needed)
            // Otherwise just map the external audio directly
            if (filterComplex) {
                mergeCmd += ` -filter_complex "${filterComplex}"`;
                mergeCmd += ` -map 0:v -map "[aout]"`;
            } else if (videoHasNoAudio) {
                // Video-only file: just take video from input 0, audio from input 1
                mergeCmd += ` -map 0:v -map 1:a`;
            } else {
                // Fallback: simple audio mix
                mergeCmd += ` -filter_complex "[0:a][1:a]amix=inputs=2:duration=longest:normalize=0[aout]"`;
                mergeCmd += ` -map 0:v -map "[aout]"`;
            }
            mergeCmd += ` ${config.vcodec} ${config.acodec}`;
            
            // Derive output name from video input (so user edits are preserved)
            const videoBaseName = videoInput.replace(/\.[^.]+$/, ''); // Remove extension
            const finalOutputName = `${videoBaseName}_with_audio.${config.ext}`;
            mergeCmd += ` "${finalOutputName}"`;
            
            bat += `${mergeCmd}\n\n`;
            bat += `echo Audio merged: ${finalOutputName}\n`;
        }
        
        bat += `\necho ========================================\necho Done! Mode: ${mode.toUpperCase()}${includeAudio ? ' + AUDIO' : ''} Format: ${outputFormat.toUpperCase()}\necho ========================================\npause\n`;
        
        batContent.value = bat;
    }
    
    /**
     * Open online video processor service
     * Uses configurable URL from settings or defaults
     */
    openOnlineProcessor() {
        // Default online processors - user can configure in settings
        const defaultProcessors = [
            { name: 'Kapwing', url: 'https://www.kapwing.com/tools/crop-video', desc: 'Crop, trim, merge videos' },
            { name: 'CloudConvert', url: 'https://cloudconvert.com/webm-to-mp4', desc: 'Convert video formats' },
            { name: 'Clideo', url: 'https://clideo.com/crop-video', desc: 'Online video editor' },
            { name: 'VEED.io', url: 'https://www.veed.io/tools/video-cropper', desc: 'Crop & edit videos' },
            { name: 'Ezgif', url: 'https://ezgif.com/crop-video', desc: 'GIF & video tools' }
        ];
        
        // Check if user has a saved preferred processor
        const savedProcessor = localStorage.getItem('streamingStudio_onlineProcessor');
        
        if (savedProcessor) {
            // Open saved processor directly
            window.open(savedProcessor, '_blank');
            if (this.app?.uiManager) {
                this.app.uiManager.showToast('🌐 Opening online processor...', 'info', 1500);
            }
            return;
        }
        
        // Show selection popup
        this.showOnlineProcessorSelector(defaultProcessors);
    }
    
    /**
     * Show popup to select online processor
     */
    showOnlineProcessorSelector(processors) {
        // Create popup
        const popup = document.createElement('div');
        popup.className = 'online-processor-popup';
        popup.innerHTML = `
            <div class="processor-popup-content">
                <div class="processor-popup-header">
                    <h3>🌐 Select Online Processor</h3>
                    <button class="processor-popup-close">✕</button>
                </div>
                <div class="processor-popup-body">
                    <p>Choose a web-based video processing service:</p>
                    <div class="processor-list">
                        ${processors.map((p, i) => `
                            <button class="processor-option" data-url="${p.url}" data-index="${i}">
                                <span class="processor-name">${p.name}</span>
                                <span class="processor-desc">${p.desc}</span>
                            </button>
                        `).join('')}
                    </div>
                    <div class="processor-custom">
                        <label>Or enter custom URL:</label>
                        <input type="url" id="customProcessorUrl" placeholder="https://..." />
                        <button class="processor-custom-go">Open</button>
                    </div>
                    <label class="processor-remember">
                        <input type="checkbox" id="rememberProcessor" /> Remember my choice
                    </label>
                </div>
            </div>
        `;
        
        document.body.appendChild(popup);
        
        // Close button
        popup.querySelector('.processor-popup-close').addEventListener('click', () => {
            popup.remove();
        });
        
        // Click outside to close
        popup.addEventListener('click', (e) => {
            if (e.target === popup) popup.remove();
        });
        
        // Processor options
        popup.querySelectorAll('.processor-option').forEach(btn => {
            btn.addEventListener('click', () => {
                const url = btn.dataset.url;
                const remember = popup.querySelector('#rememberProcessor').checked;
                
                if (remember) {
                    localStorage.setItem('streamingStudio_onlineProcessor', url);
                }
                
                window.open(url, '_blank');
                popup.remove();
                
                if (this.app?.uiManager) {
                    this.app.uiManager.showToast('🌐 Opening online processor...', 'info', 1500);
                }
            });
        });
        
        // Custom URL
        popup.querySelector('.processor-custom-go').addEventListener('click', () => {
            const customUrl = popup.querySelector('#customProcessorUrl').value;
            if (customUrl) {
                const remember = popup.querySelector('#rememberProcessor').checked;
                
                if (remember) {
                    localStorage.setItem('streamingStudio_onlineProcessor', customUrl);
                }
                
                window.open(customUrl, '_blank');
                popup.remove();
                
                if (this.app?.uiManager) {
                    this.app.uiManager.showToast('🌐 Opening custom processor...', 'info', 1500);
                }
            }
        });
    }

    updateWasmAvailability(overlay) {
        const isSecure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
        const processBtn = overlay.querySelector('#maskProcessOnline');
        const mergeBtn = overlay.querySelector('#playlistMergeBtn');
        const wasmStatus = overlay.querySelector('#maskWasmStatus');
        
        if (!isSecure) {
            if (processBtn) {
                processBtn.disabled = true;
                processBtn.title = 'FFmpeg.wasm requires HTTPS or localhost';
            }
            if (mergeBtn) {
                mergeBtn.disabled = true;
                mergeBtn.title = 'FFmpeg.wasm requires HTTPS or localhost';
            }
            if (wasmStatus) {
                wasmStatus.innerHTML = '<span class="wasm-icon">⚠️</span><span class="wasm-message">WASM unavailable (requires HTTPS)</span>';
            }
        } else {
            if (wasmStatus) {
                wasmStatus.innerHTML = '<span class="wasm-icon">✅</span><span class="wasm-message">FFmpeg.wasm available</span>';
            }
        }
    }
    
    // Update the horizontal timeline bar with side-by-side clips
    updateTimelineBar(overlay) {
        const container = overlay.querySelector('#timelineClips');
        const clipCountEl = overlay.querySelector('#timelineClipCount');
        if (!container) return;
        
        // Update clip count badge
        if (clipCountEl) {
            clipCountEl.textContent = `${this.mergeClipsList.length} clips`;
        }
        
        // Calculate total duration for proportional widths
        let totalDuration = 0;
        this.mergeClipsList.forEach(clip => {
            const dur = isFinite(clip.duration) ? clip.duration : 10;
            const start = isFinite(clip.trimStart) ? clip.trimStart : 0;
            const end = isFinite(clip.trimEnd) ? clip.trimEnd : dur;
            const clipDur = Math.max(0.1, end - start);
            totalDuration += clipDur;
        });
        
        // Format time
        const fmtTime = (s) => {
            if (!isFinite(s) || s < 0) return '0:00';
            const m = Math.floor(s / 60);
            const sec = Math.floor(s % 60);
            return `${m}:${sec.toString().padStart(2, '0')}`;
        };
        
        // Colors for clips
        const colors = ['#38b2ac', '#ed8936', '#9f7aea', '#48bb78', '#f56565', '#4299e1', '#ed64a6'];
        
        // Active clip index
        const activeIdx = this.activeTimelineClipIndex || 0;
        
        container.innerHTML = this.mergeClipsList.map((clip, i) => {
            const dur = isFinite(clip.duration) ? clip.duration : 10;
            const start = isFinite(clip.trimStart) ? clip.trimStart : 0;
            const end = isFinite(clip.trimEnd) ? clip.trimEnd : dur;
            const clipDur = Math.max(0.1, end - start);
            const widthPercent = (clipDur / totalDuration) * 100;
            const color = colors[i % colors.length];
            const shortName = clip.name.slice(0, 8) + (clip.name.length > 8 ? '…' : '');
            const isActive = i === activeIdx;
            
            return `
                <div class="timeline-clip ${clip.isMain ? 'is-current' : ''} ${isActive ? 'is-active' : ''}" 
                     style="width: ${widthPercent}%; background: ${color}; min-width: 24px;"
                     data-index="${i}"
                     title="${clip.name} (${fmtTime(clipDur)}) - Click to preview">
                    <span class="timeline-clip-num">${i + 1}</span>
                </div>
            `;
        }).join('');
        
        // Add total duration indicator
        const totalBadge = container.parentElement.querySelector('.timeline-total') || document.createElement('span');
        totalBadge.className = 'timeline-total';
        totalBadge.textContent = `${fmtTime(totalDuration)}`;
        if (!container.parentElement.querySelector('.timeline-total')) {
            container.parentElement.appendChild(totalBadge);
        }
        
        // Click on clip to preview in video player
        container.querySelectorAll('.timeline-clip').forEach(clipEl => {
            clipEl.addEventListener('click', () => {
                const idx = parseInt(clipEl.dataset.index);
                this.previewClipInMask(overlay, idx);
            });
            
            // Right-click to open detailed panel
            clipEl.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                const panel = overlay.querySelector('#maskPlaylistPanel');
                if (panel) {
                    panel.style.display = 'flex';
                    this.updatePlaylistUI(overlay);
                }
            });
        });
    }
    
    // Preview a specific clip in the mask editor video player
    previewClipInMask(overlay, index) {
        if (index < 0 || index >= this.mergeClipsList.length) return;
        
        const clip = this.mergeClipsList[index];
        const video = overlay.querySelector('.mask-video-preview');
        
        if (video && clip.url) {
            this.activeTimelineClipIndex = index;
            video.src = clip.url;
            video.currentTime = clip.trimStart || 0;
            video.play().catch(e => {
                // Ignore AbortError - happens when play is interrupted by pause
                if (e.name !== 'AbortError') console.warn('Video play failed:', e);
            });
            
            // Update timeline to show active clip
            this.updateTimelineBar(overlay);
            
            // Update the header time display
            const timeDisplay = overlay.querySelector('.mask-video-time');
            if (timeDisplay) {
                video.ontimeupdate = () => {
                    const current = video.currentTime;
                    const total = clip.duration || video.duration;
                    const fmtTime = (s) => {
                        if (!isFinite(s)) return '0:00';
                        const m = Math.floor(s / 60);
                        const sec = Math.floor(s % 60);
                        return `${m}:${sec.toString().padStart(2, '0')}`;
                    };
                    timeDisplay.textContent = `${fmtTime(current)} / ${fmtTime(total)}`;
                };
            }
        }
    }
    
    // Remove selected clip from timeline
    removeSelectedClip(overlay) {
        const activeIdx = this.activeTimelineClipIndex || 0;
        
        if (this.mergeClipsList.length <= 1) {
            return;
        }
        
        const clip = this.mergeClipsList[activeIdx];
        if (!clip) return;
        
        // Revoke URL to free memory
        if (clip.url && !clip.isMain) {
            URL.revokeObjectURL(clip.url);
        }
        
        // Remove from list
        this.mergeClipsList.splice(activeIdx, 1);
        
        // Update active index
        this.activeTimelineClipIndex = Math.min(activeIdx, this.mergeClipsList.length - 1);
        
        // Update UI
        this.updateTimelineBar(overlay);
        this.updateClipPreviews(overlay);
        this.updatePlaylistUI(overlay);
        this.updateBatEditor(overlay);
        
        // Preview the new active clip
        if (this.mergeClipsList.length > 0) {
            this.previewClipAtIndex(overlay, this.activeTimelineClipIndex);
        }
    }
    
    // Update side-by-side clip previews
    updateClipPreviews(overlay) {
        const container = overlay.querySelector('#clipPreviewsContainer');
        if (!container) return;
        
        // Show up to 4 clips side by side
        const clipsToShow = this.mergeClipsList.slice(0, 4);
        
        // Ensure all clips have valid URLs (create unique URL for each)
        clipsToShow.forEach((clip, idx) => {
            if (!clip.url && clip.blob) {
                clip.url = URL.createObjectURL(clip.blob);
            }
        });
        
        container.innerHTML = clipsToShow.map((clip, i) => `
            <div class="clip-preview-item ${clip.isMain ? 'is-current' : ''}" data-index="${i}">
                <video class="clip-preview-video" src="${clip.url || ''}" muted loop playsinline preload="auto"></video>
                <div class="clip-preview-label">
                    <span class="clip-preview-num">${i + 1}</span>
                    <span class="clip-preview-name">${clip.name.slice(0, 12)}${clip.name.length > 12 ? '…' : ''}</span>
                </div>
            </div>
        `).join('');
        
        // Click to play/pause - only one plays at a time
        container.querySelectorAll('.clip-preview-item').forEach(item => {
            const video = item.querySelector('video');
            const idx = parseInt(item.dataset.index);
            
            item.addEventListener('click', (e) => {
                e.stopPropagation();
                // Pause all other videos first
                container.querySelectorAll('video').forEach(v => {
                    if (v !== video) {
                        v.pause();
                        v.parentElement.classList.remove('is-playing');
                    }
                });
                
                if (video.paused) {
                    video.play().catch(() => {});
                    item.classList.add('is-playing');
                } else {
                    video.pause();
                    item.classList.remove('is-playing');
                }
            });
            
            item.addEventListener('dblclick', () => {
                this.previewClipInMask(overlay, idx);
            });
        });
    }
    
    // Setup clip previews panel toggle
    setupClipPreviewsHandlers(overlay) {
        const toggleBtn = overlay.querySelector('#togglePreviewsBtn');
        const panel = overlay.querySelector('#clipPreviewsPanel');
        
        if (toggleBtn && panel) {
            toggleBtn.addEventListener('click', () => {
                const container = panel.querySelector('#clipPreviewsContainer');
                if (container.style.display === 'none') {
                    container.style.display = 'flex';
                    toggleBtn.textContent = '👁️';
                    this.updateClipPreviews(overlay);
                } else {
                    container.style.display = 'none';
                    toggleBtn.textContent = '👁️‍🗨️';
                }
            });
        }
    }
    
    // Generate simple waveform visualization using AudioContext
    async generateSimpleWaveform(overlay) {
        const audio = this.maskState.audio;
        if (!audio || !audio.blob) {
            console.log('⚠️ No audio loaded for waveform');
            return;
        }
        
        const audioWaveform = overlay.querySelector('#audioWaveform');
        const waveformPlaceholder = overlay.querySelector('#waveformPlaceholder');
        
        if (waveformPlaceholder) {
            waveformPlaceholder.innerHTML = '<span>📊 Generating waveform...</span>';
        }
        
        try {
            // Create audio context and decode audio
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const arrayBuffer = await audio.blob.arrayBuffer();
            const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
            
            // Get audio data from first channel
            const rawData = audioBuffer.getChannelData(0);
            const samples = 150; // Number of bars to draw
            const blockSize = Math.floor(rawData.length / samples);
            const filteredData = [];
            
            for (let i = 0; i < samples; i++) {
                let blockStart = blockSize * i;
                let sum = 0;
                for (let j = 0; j < blockSize; j++) {
                    sum += Math.abs(rawData[blockStart + j]);
                }
                filteredData.push(sum / blockSize);
            }
            
            // Normalize data
            const maxVal = Math.max(...filteredData);
            const normalizedData = filteredData.map(n => n / maxVal);
            
            // Create canvas for waveform
            const canvas = document.createElement('canvas');
            canvas.width = audioWaveform.offsetWidth || 600;
            canvas.height = 36;
            canvas.style.width = '100%';
            canvas.style.height = '100%';
            canvas.style.position = 'absolute';
            canvas.style.top = '0';
            canvas.style.left = '0';
            
            const ctx = canvas.getContext('2d');
            const barWidth = canvas.width / samples;
            const barGap = 1;
            
            // Draw bars
            ctx.fillStyle = 'rgba(168, 85, 247, 0.7)';
            normalizedData.forEach((val, i) => {
                const barHeight = Math.max(2, val * (canvas.height - 4));
                const x = i * barWidth;
                const y = (canvas.height - barHeight) / 2;
                ctx.fillRect(x + barGap/2, y, barWidth - barGap, barHeight);
            });
            
            // Clear placeholder and add canvas
            if (audioWaveform) {
                audioWaveform.innerHTML = '';
                audioWaveform.appendChild(canvas);
                audioWaveform.style.background = 'rgba(0, 0, 0, 0.2)';
            }
            
            // Close audio context
            audioContext.close();
            
        } catch (error) {
            console.error('Failed to generate waveform:', error);
            if (waveformPlaceholder) {
                waveformPlaceholder.innerHTML = `
                    <span>⚠️ Waveform failed</span>
                    <button class="btn-gen-waveform" id="genWaveformBtn">🔄 Retry</button>
                `;
                const retryBtn = waveformPlaceholder.querySelector('#genWaveformBtn');
                if (retryBtn) {
                    retryBtn.addEventListener('click', () => this.generateSimpleWaveform(overlay));
                }
            }
        }
    }
    
    // Render a larger waveform for audio-only mode
    renderLargeWaveform(container, audioBuffer) {
        if (!container || !audioBuffer) return;
        
        // Get audio data from first channel
        const rawData = audioBuffer.getChannelData(0);
        const samples = 200; // More bars for larger display
        const blockSize = Math.floor(rawData.length / samples);
        const filteredData = [];
        
        for (let i = 0; i < samples; i++) {
            let blockStart = blockSize * i;
            let sum = 0;
            for (let j = 0; j < blockSize; j++) {
                sum += Math.abs(rawData[blockStart + j]);
            }
            filteredData.push(sum / blockSize);
        }
        
        // Normalize data
        const maxVal = Math.max(...filteredData);
        const normalizedData = filteredData.map(n => n / maxVal);
        
        // Create canvas for waveform
        const canvas = document.createElement('canvas');
        canvas.width = container.offsetWidth || 800;
        canvas.height = container.offsetHeight || 120;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.borderRadius = '8px';
        
        const ctx = canvas.getContext('2d');
        const barWidth = canvas.width / samples;
        const barGap = 2;
        
        // Create gradient for bars
        const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
        gradient.addColorStop(0, 'rgba(168, 85, 247, 0.9)');
        gradient.addColorStop(0.5, 'rgba(139, 92, 246, 0.8)');
        gradient.addColorStop(1, 'rgba(168, 85, 247, 0.9)');
        
        // Draw bars (mirror effect - bars from center)
        ctx.fillStyle = gradient;
        normalizedData.forEach((val, i) => {
            const barHeight = Math.max(4, val * (canvas.height - 10));
            const x = i * barWidth;
            const y = (canvas.height - barHeight) / 2;
            ctx.fillRect(x + barGap/2, y, barWidth - barGap, barHeight);
        });
        
        // Clear container and add canvas
        container.innerHTML = '';
        container.appendChild(canvas);
        container.style.position = 'relative';
        container.style.background = 'rgba(0, 0, 0, 0.3)';
    }
    
    // Setup audio track handlers for separate audio loading
    setupAudioTrackHandlers(overlay, videoFilename) {
        const loadBtn = overlay.querySelector('#loadAudioTrackBtn');
        const fileInput = overlay.querySelector('#audioTrackInput');
        const filenameSpan = overlay.querySelector('#audioFilename');
        const removeBtn = overlay.querySelector('#removeAudioBtn');
        const audioSlidersContainer = overlay.querySelector('#audioSlidersContainer');
        const offsetSlider = overlay.querySelector('#audioOffsetSlider');
        const offsetValue = overlay.querySelector('#audioOffsetValue');
        const gainSlider = overlay.querySelector('#audioGainSlider');
        const gainValue = overlay.querySelector('#audioGainValue');
        const audioPlayBtn = overlay.querySelector('#audioTrackPlayBtn');
        
        // Audio track play button - plays audio independently when video fails
        if (audioPlayBtn) {
            audioPlayBtn.addEventListener('click', () => {
                const audioPreview = overlay.querySelector('#maskAudioPreview');
                if (audioPreview && audioPreview.src) {
                    if (audioPreview.paused) {
                        audioPreview.play();
                        audioPlayBtn.textContent = '⏸';
                        audioPlayBtn.classList.add('playing');
                    } else {
                        audioPreview.pause();
                        audioPlayBtn.textContent = '▶';
                        audioPlayBtn.classList.remove('playing');
                    }
                }
            });
        }
        const audioPreview = overlay.querySelector('#maskAudioPreview');
        
        // Initialize audio state if not exists
        if (!this.maskState.audio) {
            this.maskState.audio = {
                blob: null,
                url: null,
                filename: null,
                gain: 0,
                offset: 0
            };
        }
        
        // Load audio button - trigger hidden file input
        if (loadBtn && fileInput) {
            loadBtn.addEventListener('click', () => {
                fileInput.click();
            });
            
            fileInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    // Store audio info
                    this.maskState.audio.blob = file;
                    this.maskState.audio.filename = file.name;
                    this.maskState.audio.url = URL.createObjectURL(file);
                    
                    // Update UI - show loaded state (new compact controls)
                    const shortName = file.name.length > 15 ? file.name.slice(0, 12) + '...' : file.name;
                    if (filenameSpan) filenameSpan.textContent = `🎵 ${shortName}`;
                    if (removeBtn) removeBtn.style.display = 'inline-block';
                    if (audioSlidersContainer) audioSlidersContainer.style.display = 'flex';
                    
                    // Show audio toggle buttons now that external audio is loaded
                    const audioToggleContainer = overlay.querySelector('#audioToggleContainer');
                    if (audioToggleContainer) {
                        audioToggleContainer.style.display = 'flex';
                    }
                    
                    // Set audio preview for sync testing
                    if (audioPreview) {
                        audioPreview.src = this.maskState.audio.url;
                    }
                    
                    // Update timeline audio track display
                    const waveformPlaceholder = overlay.querySelector('#waveformPlaceholder');
                    const audioWaveform = overlay.querySelector('#audioWaveform');
                    if (waveformPlaceholder) {
                        const displayName = file.name.length > 25 ? file.name.slice(0, 22) + '...' : file.name;
                        waveformPlaceholder.innerHTML = `
                            <span>🎵 ${displayName}</span>
                            <button class="btn-gen-waveform" id="genWaveformBtn">📊 Generate Waveform</button>
                        `;
                        
                        // Waveform generation button
                        const newGenBtn = waveformPlaceholder.querySelector('#genWaveformBtn');
                        if (newGenBtn) {
                            newGenBtn.addEventListener('click', () => this.generateSimpleWaveform(overlay));
                        }
                    }
                    if (audioWaveform) {
                        audioWaveform.style.background = 'linear-gradient(90deg, rgba(168, 85, 247, 0.3) 0%, rgba(139, 92, 246, 0.2) 50%, rgba(168, 85, 247, 0.3) 100%)';
                    }
                    
                    // Update BAT editor and FFmpeg command display
                    this.updateBatEditor(overlay);
                    this.updateFFmpegCommand(overlay, videoFilename);
                }
            });
        }
        
        // Remove audio button
        if (removeBtn) {
            removeBtn.addEventListener('click', () => {
                // Clear audio state
                if (this.maskState.audio.url) {
                    URL.revokeObjectURL(this.maskState.audio.url);
                }
                this.maskState.audio = { blob: null, url: null, filename: null, gain: 0, offset: 0 };
                
                // Reset UI (new compact controls)
                if (filenameSpan) filenameSpan.textContent = 'No audio';
                if (removeBtn) removeBtn.style.display = 'none';
                if (audioSlidersContainer) audioSlidersContainer.style.display = 'none';
                if (audioPreview) audioPreview.src = '';
                if (offsetSlider) offsetSlider.value = 0;
                if (offsetValue) offsetValue.textContent = '+0.0s';
                if (gainSlider) gainSlider.value = 0;
                if (gainValue) gainValue.textContent = '0dB';
                
                // Hide audio toggle buttons (no external audio anymore)
                const audioToggleContainer = overlay.querySelector('#audioToggleContainer');
                if (audioToggleContainer) {
                    audioToggleContainer.style.display = 'none';
                }
                
                // Reset timeline audio track display
                const waveformPlaceholder = overlay.querySelector('#waveformPlaceholder');
                const audioWaveform = overlay.querySelector('#audioWaveform');
                if (waveformPlaceholder) {
                    waveformPlaceholder.innerHTML = `
                        <span>No audio loaded</span>
                        <button class="btn-gen-waveform" id="genWaveformBtn" style="display:none;">📊 Generate Waveform</button>
                    `;
                }
                if (audioWaveform) {
                    audioWaveform.style.background = '';
                }
                
                // Reset BAT editor and FFmpeg command to video-only
                this.updateBatEditor(overlay);
                this.updateFFmpegCommand(overlay, videoFilename);
            });
        }
        
        // Offset slider
        if (offsetSlider && offsetValue) {
            offsetSlider.addEventListener('input', () => {
                const val = parseFloat(offsetSlider.value);
                this.maskState.audio.offset = val;
                offsetValue.textContent = `${val >= 0 ? '+' : ''}${val.toFixed(1)}s`;
                if (this.maskState.audio.blob) {
                    this.updateBatEditor(overlay);
                    this.updateFFmpegCommand(overlay, videoFilename);
                }
            });
        }
        
        // Gain slider
        if (gainSlider && gainValue) {
            gainSlider.addEventListener('input', () => {
                const val = parseInt(gainSlider.value);
                this.maskState.audio.gain = val;
                gainValue.textContent = `${val >= 0 ? '+' : ''}${val}dB`;
                if (this.maskState.audio.blob) {
                    this.updateBatEditor(overlay);
                    this.updateFFmpegCommand(overlay, videoFilename);
                }
            });
        }
    }
    
    // Auto-save current recording clip when loading new files
    async autoSaveCurrentClip(overlay) {
        const mainClip = this.mergeClipsList.find(c => c.isMain);
        if (mainClip && mainClip.blob) {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const { extension } = getOutputForMimeType(mainClip.blob.type);
            const filename = `smart-studio_${timestamp}.${extension}`;
            
            // Download the current recording
            const downloadUrl = URL.createObjectURL(mainClip.blob);
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = filename;
            a.click();
            URL.revokeObjectURL(downloadUrl);
            
            // Update the clip - keep its unique URL for previews
            mainClip.name = filename;
            mainClip.isMain = false; // No longer "current"
            // URL stays the same - it's still valid for this blob
            
            return true;
        }
        return false;
    }
    
    updatePlaylistUI(overlay) {
        const container = overlay.querySelector('#playlistItems');
        if (!container) return;
        
        // Format time helper
        const fmtTime = (s) => {
            if (!isFinite(s) || s < 0) return '0:00';
            const m = Math.floor(s / 60);
            const sec = Math.floor(s % 60);
            return `${m}:${sec.toString().padStart(2, '0')}`;
        };
        
        // Format date helper
        const fmtDate = (clip) => {
            if (clip.isMain) return '🔴 NOW';
            const date = clip.parsedDate || this.parseFilenameDate(clip.name);
            if (!date || date.getTime() === 0) return '';
            const h = date.getHours().toString().padStart(2, '0');
            const min = date.getMinutes().toString().padStart(2, '0');
            return `${h}:${min}`;
        };
        
        // Calculate total duration
        let totalDuration = 0;
        this.mergeClipsList.forEach(clip => {
            const clipDur = (isFinite(clip.trimEnd) ? clip.trimEnd : clip.duration || 0) - (clip.trimStart || 0);
            totalDuration += Math.max(0, clipDur);
        });
        
        container.innerHTML = this.mergeClipsList.map((clip, i) => {
            // Safe values - default to 10s if unknown
            const dur = (isFinite(clip.duration) && clip.duration > 0) ? clip.duration : 10;
            const start = (isFinite(clip.trimStart) && clip.trimStart >= 0) ? clip.trimStart : 0;
            const end = (isFinite(clip.trimEnd) && clip.trimEnd > 0) ? clip.trimEnd : dur;
            const clipTime = Math.max(0, end - start);
            const dateStr = fmtDate(clip);
            return `
            <div class="playlist-item ${clip.isMain ? 'is-current' : ''}" data-index="${i}" draggable="true">
                <span class="playlist-drag">⋮⋮</span>
                <span class="playlist-num">${i + 1}</span>
                <span class="playlist-date">${dateStr}</span>
                <span class="playlist-name" title="${clip.name}">${clip.name.slice(0, 15)}${clip.name.length > 15 ? '…' : ''}</span>
                <span class="playlist-time">${fmtTime(clipTime)}</span>
                <div class="playlist-trim">
                    <input type="number" class="playlist-trim-start" value="${start.toFixed(1)}" min="0" max="${dur.toFixed(1)}" step="0.1" title="Start (s)">
                    <span>→</span>
                    <input type="number" class="playlist-trim-end" value="${end.toFixed(1)}" min="0" max="${dur.toFixed(1)}" step="0.1" title="End (s)">
                </div>
                <button class="playlist-split" data-index="${i}" title="Split at current trim">✂️</button>
                <button class="playlist-remove" data-index="${i}" title="Remove">✕</button>
            </div>
        `}).join('') + `
        <div class="playlist-total">Total: ${fmtTime(totalDuration)} (${this.mergeClipsList.length} clips)</div>
        `;
        
        // Bind trim input changes
        container.querySelectorAll('.playlist-item').forEach(item => {
            const idx = parseInt(item.dataset.index);
            
            item.querySelector('.playlist-trim-start')?.addEventListener('change', (e) => {
                this.mergeClipsList[idx].trimStart = parseFloat(e.target.value) || 0;
            });
            
            item.querySelector('.playlist-trim-end')?.addEventListener('change', (e) => {
                this.mergeClipsList[idx].trimEnd = parseFloat(e.target.value) || this.mergeClipsList[idx].duration;
            });
            
            item.querySelector('.playlist-remove')?.addEventListener('click', () => {
                this.mergeClipsList.splice(idx, 1);
                this.updatePlaylistUI(overlay);
                overlay.querySelector('#maskLoadClip').textContent = `📥 ${this.mergeClipsList.length || ''}`.trim();
            });
            
            // Split button - splits clip into two at the midpoint of trim range
            item.querySelector('.playlist-split')?.addEventListener('click', () => {
                const clip = this.mergeClipsList[idx];
                const splitPoint = (clip.trimStart + clip.trimEnd) / 2;
                
                // Create two clips from one
                const clip1 = { ...clip, trimEnd: splitPoint, name: clip.name.replace(/(\.\w+)$/, '_A$1') };
                const clip2 = { ...clip, trimStart: splitPoint, name: clip.name.replace(/(\.\w+)$/, '_B$1') };
                
                // Replace original with two parts
                this.mergeClipsList.splice(idx, 1, clip1, clip2);
                this.updatePlaylistUI(overlay);
            });
        });
        
        // Drag and drop reorder
        this.setupPlaylistDragDrop(container, overlay);
        
        // Also update the horizontal timeline bar
        this.updateTimelineBar(overlay);
    }
    
    setupPlaylistDragDrop(container, overlay) {
        let draggedIdx = null;
        
        container.querySelectorAll('.playlist-item').forEach(item => {
            item.addEventListener('dragstart', (e) => {
                draggedIdx = parseInt(item.dataset.index);
                item.classList.add('dragging');
            });
            
            item.addEventListener('dragend', () => {
                item.classList.remove('dragging');
                draggedIdx = null;
            });
            
            item.addEventListener('dragover', (e) => {
                e.preventDefault();
                const targetIdx = parseInt(item.dataset.index);
                if (draggedIdx !== null && draggedIdx !== targetIdx) {
                    // Reorder
                    const [moved] = this.mergeClipsList.splice(draggedIdx, 1);
                    this.mergeClipsList.splice(targetIdx, 0, moved);
                    draggedIdx = targetIdx;
                    this.updatePlaylistUI(overlay);
                }
            });
        });
    }
    
    generateMergePlaylistBat(originalFilename) {
        const ffmpegPath = this.getFFmpegPath();
        const clips = this.mergeClipsList;
        
        if (clips.length === 0) {
            alert('No clips in playlist.');
            return;
        }
        
        let batContent = `@echo off\nREM Merge Playlist - Generated by Streaming Studio\nREM Place video files in same folder as this .bat\n\n`;
        
        // Create trimmed versions first
        clips.forEach((clip, i) => {
            const hasTrims = clip.trimStart > 0 || clip.trimEnd < clip.duration;
            if (hasTrims) {
                const duration = clip.trimEnd - clip.trimStart;
                batContent += `echo Trimming clip ${i + 1}: ${clip.name}\n`;
                batContent += `"${ffmpegPath}" -ss ${clip.trimStart} -i "${clip.name}" -t ${duration} -c copy "temp_${i}.webm"\n\n`;
            }
        });
        
        // Create concat list file content
        batContent += `echo Creating concat list...\n`;
        batContent += `(\n`;
        clips.forEach((clip, i) => {
            const hasTrims = clip.trimStart > 0 || clip.trimEnd < clip.duration;
            const fileName = hasTrims ? `temp_${i}.webm` : clip.name;
            batContent += `  echo file '${fileName}'\n`;
        });
        batContent += `) > concat_list.txt\n\n`;
        
        // Merge
        batContent += `echo Merging ${clips.length} clips...\n`;
        batContent += `"${ffmpegPath}" -f concat -safe 0 -i concat_list.txt -c copy "merged_output.webm"\n\n`;
        
        // Cleanup
        batContent += `echo Cleaning up temp files...\n`;
        batContent += `del concat_list.txt\n`;
        clips.forEach((clip, i) => {
            const hasTrims = clip.trimStart > 0 || clip.trimEnd < clip.duration;
            if (hasTrims) {
                batContent += `del "temp_${i}.webm"\n`;
            }
        });
        
        batContent += `\necho Done! Output: merged_output.webm\npause\n`;
        
        // Download .bat file
        const blob = new Blob([batContent], { type: 'application/bat' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `merge_playlist_${Date.now()}.bat`;
        a.click();
        URL.revokeObjectURL(url);
    }
    
    updateMergeClipsUI(overlay) {
        // Legacy - now redirects to updatePlaylistUI
        this.updatePlaylistUI(overlay);
    }
    
    async mergeClipsWithFFmpeg(overlay) {
        const wasmStatus = overlay.querySelector('#maskWasmStatus');
        const mergeBtn = overlay.querySelector('#playlistMergeBtn') || overlay.querySelector('#maskMergeClips');
        
        try {
            if (mergeBtn) {
                mergeBtn.disabled = true;
                mergeBtn.textContent = '⏳ Merging...';
            }
            wasmStatus.innerHTML = '<span class="wasm-icon">⏳</span><span class="wasm-message">Loading FFmpeg.wasm...</span>';
            
            // Load FFmpeg.wasm if not already loaded
            if (!this.ffmpeg) {
                const { FFmpeg } = await import('https://esm.sh/@ffmpeg/ffmpeg@0.12.10');
                const { fetchFile, toBlobURL } = await import('https://esm.sh/@ffmpeg/util@0.12.1');
                
                this.ffmpeg = new FFmpeg();
                this.fetchFile = fetchFile;
                
                const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
                await this.ffmpeg.load({
                    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
                    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
                });
            }
            
            wasmStatus.innerHTML = '<span class="wasm-icon">📁</span><span class="wasm-message">Loading clips...</span>';
            
            // Write all clips and trim them if needed
            const processedFiles = [];
            for (let i = 0; i < this.mergeClipsList.length; i++) {
                const clip = this.mergeClipsList[i];
                const ext = clip.name.split('.').pop() || 'webm';
                const inputName = `input${i}.${ext}`;
                const outputName = `trimmed${i}.webm`;
                
                await this.ffmpeg.writeFile(inputName, await this.fetchFile(clip.blob));
                
                const hasTrims = clip.trimStart > 0 || (clip.trimEnd && clip.trimEnd < clip.duration);
                
                if (hasTrims) {
                    wasmStatus.innerHTML = `<span class="wasm-icon">✂️</span><span class="wasm-message">Trimming clip ${i + 1}/${this.mergeClipsList.length}...</span>`;
                    const duration = (clip.trimEnd || clip.duration) - clip.trimStart;
                    await this.ffmpeg.exec([
                        '-ss', clip.trimStart.toString(),
                        '-i', inputName,
                        '-t', duration.toString(),
                        '-c', 'copy',
                        outputName
                    ]);
                    processedFiles.push(outputName);
                    await this.ffmpeg.deleteFile(inputName);
                } else {
                    processedFiles.push(inputName);
                }
            }
            
            // Create concat file list
            const concatList = processedFiles.map(f => `file '${f}'`).join('\n');
            await this.ffmpeg.writeFile('concat.txt', concatList);
            
            wasmStatus.innerHTML = `<span class="wasm-icon">🎬</span><span class="wasm-message">Merging ${processedFiles.length} clips...</span>`;
            
            // Run FFmpeg concat
            await this.ffmpeg.exec([
                '-f', 'concat',
                '-safe', '0',
                '-i', 'concat.txt',
                '-c', 'copy',
                'merged.webm'
            ]);
            
            // Read output and download
            const data = await this.ffmpeg.readFile('merged.webm');
            const blob = new Blob([data.buffer], { type: 'video/webm' });
            
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const outputName = `merged_${timestamp}.webm`;
            
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = outputName;
            a.click();
            URL.revokeObjectURL(url);
            
            // Cleanup
            for (const f of processedFiles) {
                try { await this.ffmpeg.deleteFile(f); } catch(e) {}
            }
            try { await this.ffmpeg.deleteFile('concat.txt'); } catch(e) {}
            try { await this.ffmpeg.deleteFile('merged.webm'); } catch(e) {}
            
            wasmStatus.innerHTML = `<span class="wasm-icon">✅</span><span class="wasm-message">Merged! Downloaded: ${outputName}</span>`;
            if (mergeBtn) {
                mergeBtn.textContent = '✅ Merged!';
                setTimeout(() => { mergeBtn.textContent = '🔀 Merge All'; mergeBtn.disabled = false; }, 3000);
            }
            
        } catch (err) {
            console.error('❌ Merge failed:', err);
            wasmStatus.innerHTML = `<span class="wasm-icon">❌</span><span class="wasm-message">Merge failed: ${err.message}</span>`;
            if (mergeBtn) {
                mergeBtn.textContent = '❌ Failed';
                setTimeout(() => { mergeBtn.textContent = '🔀 Merge All'; mergeBtn.disabled = false; }, 3000);
            }
        }
    }
    
    updateMaskInputs(overlay) {
        overlay.querySelector('#maskX').value = Math.round(this.maskState.x);
        overlay.querySelector('#maskY').value = Math.round(this.maskState.y);
        overlay.querySelector('#maskW').value = Math.round(this.maskState.w);
        overlay.querySelector('#maskH').value = Math.round(this.maskState.h);
    }
    
    updateMaskRegion(overlay) {
        const container = overlay.querySelector('.mask-video-container');
        const video = overlay.querySelector('.mask-video-preview');
        const cropRegion = overlay.querySelector('#maskCropRegion');
        const cropInfo = overlay.querySelector('#maskCropInfo');
        const containerRect = container.getBoundingClientRect();
        
        // Calculate actual video display size (object-fit: contain)
        const videoAspect = this.maskState.videoWidth / this.maskState.videoHeight;
        const containerAspect = containerRect.width / containerRect.height;
        
        let displayWidth, displayHeight, offsetX = 0, offsetY = 0;
        
        if (videoAspect > containerAspect) {
            // Video is wider - fits width, has vertical space
            displayWidth = containerRect.width;
            displayHeight = containerRect.width / videoAspect;
            // Video is at top-left, no offset needed
        } else {
            // Video is taller - fits height, has horizontal space
            displayHeight = containerRect.height;
            displayWidth = containerRect.height * videoAspect;
            // Video is at top-left, no offset needed
        }
        
        // Scale factors based on actual video display size
        const scaleX = displayWidth / this.maskState.videoWidth;
        const scaleY = displayHeight / this.maskState.videoHeight;
        
        // Position crop region relative to video display area (top-left aligned)
        cropRegion.style.left = (offsetX + this.maskState.x * scaleX) + 'px';
        cropRegion.style.top = (offsetY + this.maskState.y * scaleY) + 'px';
        cropRegion.style.width = (this.maskState.w * scaleX) + 'px';
        cropRegion.style.height = (this.maskState.h * scaleY) + 'px';
        
        cropInfo.textContent = `${Math.round(this.maskState.w)}x${Math.round(this.maskState.h)}`;
        
        // Store display info for drag calculations
        this.maskState.displayWidth = displayWidth;
        this.maskState.displayHeight = displayHeight;
        this.maskState.offsetX = offsetX;
        this.maskState.offsetY = offsetY;
    }
    
    updateFFmpegCommand(overlay, filename) {
        const cmd = overlay.querySelector('#maskFFmpegCmd');
        const x = Math.round(this.maskState.x);
        const y = Math.round(this.maskState.y);
        const w = Math.round(this.maskState.w);
        const h = Math.round(this.maskState.h);
        const audio = this.maskState.audio || {};
        const hasAudio = audio.blob && audio.filename;
        
        // Get current mode from visible buttons or radio
        const activeBtn = overlay.querySelector('.bat-mode-btn.active');
        const mode = activeBtn?.dataset.mode || overlay.querySelector('input[name="batMode"]:checked')?.value || 'crop';
        
        const hasTrim = (this.maskState.trimIn > 0.1) || 
            (this.maskState.trimOut > 0.1 && this.maskState.trimOut < this.maskState.duration - 0.1);
        
        // Determine what to include based on mode
        const includeCrop = mode === 'crop' || mode === 'all';
        const includeTrim = mode === 'trim' || mode === 'all';
        const includeAudio = (mode === 'audio' || mode === 'all') && hasAudio;
        
        // Get selected output format
        const outputFormat = this.selectedOutputFormat || 'mp4';
        
        // Simplified format configurations for FFmpeg (only 4 essential formats)
        const formatConfigs = {
            'mp4': { ext: 'mp4', vcodec: '-c:v libx264 -crf 23 -preset medium', acodec: '-c:a aac -b:a 192k' },
            'webm': { ext: 'webm', vcodec: '-c:v libvpx-vp9 -crf 30 -b:v 0', acodec: '-c:a libopus' },
            'gif': { ext: 'gif', vcodec: '', acodec: '', isGif: true },
            'mp3': { ext: 'mp3', vcodec: '-vn', acodec: '-c:a libmp3lame -b:a 320k', audioOnly: true },
        };
        
        const config = formatConfigs[outputFormat] || formatConfigs['mp4'];
        
        // Get output name - remove any extension and add appropriate suffix
        const baseName = filename.replace(/\.[^.]+$/, '');
        let suffix = '';
        if (includeCrop) suffix += '_cropped';
        if (includeTrim && hasTrim) suffix += '_trimmed';
        if (includeAudio) suffix += '_audio';
        if (!suffix) suffix = '_processed';
        
        // Handle sequence naming
        let outName;
        if (config.isSequence) {
            outName = `${baseName}${suffix}_${config.pattern}.${config.ext}`;
        } else {
            outName = `${baseName}${suffix}.${config.ext}`;
        }
        
        // Build FFmpeg command
        let ffmpegCmd = `ffmpeg -y`; // -y to auto-overwrite
        
        // Add trim start if enabled and not at beginning
        if (includeTrim && this.maskState.trimIn > 0.1) {
            ffmpegCmd += ` -ss ${this.maskState.trimIn.toFixed(3)}`;
        }
        
        ffmpegCmd += ` -i "${filename}"`;
        
        // Add audio input if mode includes audio
        if (includeAudio && !config.audioOnly) {
            // Handle negative audio offset (delay video)
            if (audio.offset < 0) {
                ffmpegCmd += ` -ss ${Math.abs(audio.offset).toFixed(2)}`;
            }
            ffmpegCmd += ` -i "${audio.filename}"`;
        }
        
        // Add trim duration if enabled and not at full duration
        if (includeTrim && this.maskState.trimOut > 0.1 && this.maskState.trimOut < this.maskState.duration - 0.1) {
            const duration = this.maskState.trimOut - this.maskState.trimIn;
            ffmpegCmd += ` -t ${duration.toFixed(3)}`;
        }
        
        // Map streams if merging audio (and not audio-only format)
        if (includeAudio && !config.audioOnly) {
            ffmpegCmd += ` -map 0:v -map 1:a`;
        }
        
        // Add crop filter if mode includes crop and not full frame (and not audio-only)
        const isFullFrame = x === 0 && y === 0 && 
            w >= this.maskState.videoWidth - 5 && 
            h >= this.maskState.videoHeight - 5;
        
        // Build video filter and codec based on format
        if (config.isGif) {
            // GIF needs special filter chain with palettegen
            if (includeCrop && !isFullFrame) {
                ffmpegCmd += ` -vf "crop=${w}:${h}:${x}:${y},fps=15,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse"`;
            } else {
                ffmpegCmd += ` -vf "fps=15,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse"`;
            }
        } else if (config.audioOnly) {
            // Audio only - extract audio from video
            ffmpegCmd += ` ${config.vcodec} ${config.acodec}`;
        } else {
            // Regular video format (MP4, WebM)
            if (includeCrop && !isFullFrame) {
                ffmpegCmd += ` -vf "crop=${w}:${h}:${x}:${y}"`;
            }
            ffmpegCmd += ` ${config.vcodec}`;
            
            // Add audio handling
            if (includeAudio) {
                let audioFilters = [];
                if (audio.gain && audio.gain !== 0) audioFilters.push(`volume=${audio.gain}dB`);
                if (audio.offset > 0) audioFilters.push(`adelay=${Math.round(audio.offset * 1000)}|${Math.round(audio.offset * 1000)}`);
                if (audioFilters.length > 0) {
                    ffmpegCmd += ` -af "${audioFilters.join(',')}"`;
                }
                ffmpegCmd += ` ${config.acodec} -shortest`;
            } else {
                ffmpegCmd += ` ${config.acodec}`;
            }
        }
        
        ffmpegCmd += ` "${outName}"`;
        
        cmd.textContent = ffmpegCmd;
    }
    
    // ========================================
    // TIMELINE TRIM - Cut beginning/end
    // ========================================
    initializeTimeline(overlay) {
        const video = overlay.querySelector('.mask-video-preview');
        const trimStartInput = overlay.querySelector('#trimStartSeconds');
        const trimEndInput = overlay.querySelector('#trimEndSeconds');
        const totalDurationEl = overlay.querySelector('#trimTotalDuration');
        const resultDisplay = overlay.querySelector('#trimResultDisplay');
        
        if (!video) {
            console.warn('Video element not found, skipping trim setup');
            return;
        }
        
        // Update total duration display
        const updateDurationDisplay = () => {
            if (totalDurationEl) {
                const duration = this.maskState.duration || 0;
                const displayDuration = isFinite(duration) ? duration.toFixed(1) : '0.0';
                totalDurationEl.textContent = `(Total: ${displayDuration}s)`;
            }
        };
        
        // Update result display based on trim inputs
        const updateResultDisplay = () => {
            if (!resultDisplay) return;
            
            let duration = this.maskState.duration || 0;
            if (!isFinite(duration)) duration = 0;
            
            const trimStart = parseFloat(trimStartInput?.value) || 0;
            const trimEnd = parseFloat(trimEndInput?.value) || 0;
            const resultDuration = Math.max(0, duration - trimStart - trimEnd);
            
            // Update maskState for FFmpeg command
            this.maskState.trimIn = Math.max(0, trimStart);
            this.maskState.trimOut = Math.max(0, duration - trimEnd);
            
            if (duration <= 0) {
                resultDisplay.innerHTML = `<span style="color: #f59e0b;">⏳ Loading duration...</span>`;
            } else if (resultDuration <= 0) {
                resultDisplay.innerHTML = `<span style="color: #f56565;">⚠️ Invalid: Nothing left!</span>`;
            } else {
                resultDisplay.innerHTML = `<span>Result: ${resultDuration.toFixed(1)}s (from ${this.maskState.trimIn.toFixed(1)}s to ${this.maskState.trimOut.toFixed(1)}s)</span>`;
            }
            
            // Update FFmpeg command
            this.updateFFmpegCommand(overlay, this.currentFilename);
        };
        
        // Wait for video metadata to get duration
        video.addEventListener('loadedmetadata', () => {
            const dur = video.duration;
            this.maskState.duration = (dur && isFinite(dur)) ? dur : 0;
            this.maskState.trimIn = 0;
            this.maskState.trimOut = this.maskState.duration;
            
            // Update main clip in merge list
            if (this.mergeClipsList && this.mergeClipsList[0]) {
                this.mergeClipsList[0].duration = this.maskState.duration;
                this.mergeClipsList[0].trimEnd = this.maskState.duration;
            }
            
            updateDurationDisplay();
            updateResultDisplay();
        });
        
        // If metadata already loaded
        if (video.duration && isFinite(video.duration)) {
            this.maskState.duration = video.duration;
            this.maskState.trimIn = 0;
            this.maskState.trimOut = this.maskState.duration;
            
            // Update main clip in merge list
            if (this.mergeClipsList && this.mergeClipsList[0]) {
                this.mergeClipsList[0].duration = this.maskState.duration;
                this.mergeClipsList[0].trimEnd = this.maskState.duration;
            }
            
            updateDurationDisplay();
            updateResultDisplay();
        }
        
        // Listen for input changes
        if (trimStartInput) {
            trimStartInput.addEventListener('input', () => {
                const max = Math.max(0, (this.maskState.duration || 0) - 0.5);
                trimStartInput.value = Math.min(parseFloat(trimStartInput.value) || 0, max);
                updateResultDisplay();
            });
        }
        
        if (trimEndInput) {
            trimEndInput.addEventListener('input', () => {
                const max = Math.max(0, (this.maskState.duration || 0) - 0.5);
                trimEndInput.value = Math.min(parseFloat(trimEndInput.value) || 0, max);
                updateResultDisplay();
            });
        }
    }
    
    // Deprecated - no longer needed with simplified trim
    generateTimelineTicks(container, duration) {
        // No longer used
    }
    
    // Deprecated - no longer needed with simplified trim
    setupTimelineControls(overlay, video) {
        // No longer used
    }
    
    // Deprecated - no longer needed with simplified trim
    updateTimelineDisplay(overlay) {
        // No longer used
    }
    
    // Deprecated - no longer needed with simplified trim
    updateTimelineRegion(overlay) {
        // No longer used
    }
    
    formatTime(seconds) {
        // Guard against invalid values
        if (!isFinite(seconds) || seconds < 0) seconds = 0;
        
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        const tenths = Math.floor((seconds % 1) * 10);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${tenths}`;
    }
    
    // ========================================
    // WASM FFmpeg Online Processing
    // ========================================
    updateWasmStatus(overlay) {
        const statusEl = overlay.querySelector('#maskWasmStatus');
        const processBtn = overlay.querySelector('#maskProcessOnline');
        if (!statusEl) return;
        
        // Check if FFmpeg processor is available
        if (typeof window.ffmpegProcessor === 'undefined') {
            statusEl.innerHTML = `
                <span class="wasm-icon">⚠️</span>
                <span class="wasm-message">FFmpeg.wasm module not loaded</span>
            `;
            if (processBtn) processBtn.disabled = true;
            return;
        }
        
        const status = window.ffmpegProcessor.getStatus();
        statusEl.innerHTML = `
            <span class="wasm-icon">${status.icon}</span>
            <span class="wasm-message">${status.message}</span>
            <span class="wasm-details">${status.details}</span>
        `;
        
        // Disable button if unsupported
        if (processBtn && status.status === 'unsupported') {
            processBtn.disabled = true;
            processBtn.title = status.details;
        }
    }
    
    async processVideoOnline(overlay, filename) {
        const processBtn = overlay.querySelector('#maskProcessOnline');
        const statusEl = overlay.querySelector('#maskWasmStatus');
        
        if (!this.lastRecordedBlob) {
            alert('No video available for processing.');
            return;
        }
        
        // Check if FFmpeg processor is available
        if (typeof window.ffmpegProcessor === 'undefined') {
            alert('FFmpeg.wasm is not loaded. Make sure ffmpeg-wasm-processor.js is included.');
            return;
        }
        
        const originalText = processBtn.textContent;
        processBtn.disabled = true;
        
        // Progress callback
        const updateProgress = (message, ratio) => {
            processBtn.textContent = `⏳ ${message}`;
            if (statusEl) {
                const percent = Math.round(ratio * 100);
                statusEl.innerHTML = `
                    <span class="wasm-icon">⏳</span>
                    <span class="wasm-message">${message}</span>
                    <div class="wasm-progress-bar">
                        <div class="wasm-progress-fill" style="width: ${percent}%"></div>
                    </div>
                `;
            }
        };
        
        try {
            updateProgress('Initializing...', 0);
            
            // Build processing options
            const x = Math.round(this.maskState.x);
            const y = Math.round(this.maskState.y);
            const w = Math.round(this.maskState.w);
            const h = Math.round(this.maskState.h);
            const isFullFrame = x === 0 && y === 0 && 
                w >= this.maskState.videoWidth - 5 && 
                h >= this.maskState.videoHeight - 5;
            
            const options = {
                trimIn: this.maskState.trimIn || 0,
                trimOut: this.maskState.trimOut || null,
                outputFormat: 'webm'
            };
            
            // Only add crop if not full frame
            if (!isFullFrame) {
                options.crop = { x, y, w, h };
            }
            
            // Process video
            const processedBlob = await window.ffmpegProcessor.processVideo(
                this.lastRecordedBlob,
                options,
                updateProgress
            );
            
            // Success! Download the processed video
            const outFilename = filename.replace('.webm', '_processed.webm');
            const url = URL.createObjectURL(processedBlob);
            const a = document.createElement('a');
            a.href = url;
            a.download = outFilename;
            a.click();
            URL.revokeObjectURL(url);
            
            processBtn.textContent = '✅ Done!';
            if (statusEl) {
                statusEl.innerHTML = `
                    <span class="wasm-icon">✅</span>
                    <span class="wasm-message">Processing complete!</span>
                    <span class="wasm-details">${outFilename} (${(processedBlob.size / 1024 / 1024).toFixed(2)} MB)</span>
                `;
            }
            
            setTimeout(() => {
                processBtn.textContent = originalText;
                processBtn.disabled = false;
                this.updateWasmStatus(overlay);
            }, 3000);
            
        } catch (error) {
            console.error('❌ WASM processing error:', error);
            
            processBtn.textContent = '❌ Error';
            if (statusEl) {
                statusEl.innerHTML = `
                    <span class="wasm-icon">❌</span>
                    <span class="wasm-message">Processing failed</span>
                    <span class="wasm-details">${error.message}</span>
                `;
            }
            
            setTimeout(() => {
                processBtn.textContent = originalText;
                processBtn.disabled = false;
                this.updateWasmStatus(overlay);
            }, 3000);
        }
    }

    generateMaskBatFile(filename) {
        const x = Math.round(this.maskState.x);
        const y = Math.round(this.maskState.y);
        const w = Math.round(this.maskState.w);
        const h = Math.round(this.maskState.h);
        const trimIn = this.maskState.trimIn || 0;
        const trimOut = this.maskState.trimOut || this.maskState.duration;
        const duration = this.maskState.duration || 0;
        const outName = filename.replace('.webm', '_cropped.webm');
        
        // Check if we have actual trimming or cropping to do
        const hasTrimStart = trimIn > 0.1;
        const hasTrimEnd = trimOut < duration - 0.1;
        const hasTrim = hasTrimStart || hasTrimEnd;
        const isFullFrame = x === 0 && y === 0 && 
            w >= this.maskState.videoWidth - 5 && 
            h >= this.maskState.videoHeight - 5;
        
        // Get saved paths from localStorage (with duplication cleanup)
        const savedFFmpegPath = this.getFFmpegPath();
        const savedDirectory = localStorage.getItem('streaming_save_directory') || '%USERPROFILE%\\Downloads';
        
        const batContent = `@echo off
chcp 65001 >nul
REM ========================================
REM  Video Crop/Trim Script - Generated by Streaming Studio
REM  Generated: ${new Date().toISOString()}
REM ========================================
REM  
REM  INSTRUCTIONS:
REM  1. Save this .bat file to your Downloads folder
REM  2. Make sure the video file is also in Downloads
REM  3. Double-click this .bat file to run
REM  
REM  Or drag the video file onto this .bat file!
REM ========================================

set "FFMPEG_PATH=${savedFFmpegPath}"
set "INPUT_FILE=${filename}"
set "OUTPUT_FILE=${outName}"
set "CROP_W=${w}"
set "CROP_H=${h}"
set "CROP_X=${x}"
set "CROP_Y=${y}"
set "TRIM_START=${trimIn.toFixed(3)}"
set "TRIM_DURATION=${(trimOut - trimIn).toFixed(3)}"
set "HAS_TRIM=${hasTrim ? '1' : '0'}"
set "HAS_CROP=${!isFullFrame ? '1' : '0'}"

REM Try multiple locations for the input file
set "FOUND_INPUT="

REM Check 1: Same folder as this .bat file
if exist "%~dp0%INPUT_FILE%" (
    set "FOUND_INPUT=%~dp0%INPUT_FILE%"
    set "OUTPUT_DIR=%~dp0"
    goto :found
)

REM Check 2: Downloads folder
if exist "%USERPROFILE%\\Downloads\\%INPUT_FILE%" (
    set "FOUND_INPUT=%USERPROFILE%\\Downloads\\%INPUT_FILE%"
    set "OUTPUT_DIR=%USERPROFILE%\\Downloads\\"
    goto :found
)

REM Check 3: Configured save directory
if exist "${savedDirectory}\\%INPUT_FILE%" (
    set "FOUND_INPUT=${savedDirectory}\\%INPUT_FILE%"
    set "OUTPUT_DIR=${savedDirectory}\\"
    goto :found
)

REM Check 4: Drag & Drop (file passed as argument)
if not "%~1"=="" (
    if exist "%~1" (
        set "FOUND_INPUT=%~1"
        set "OUTPUT_DIR=%~dp1"
        goto :found
    )
)

REM Not found - show help
echo.
echo  ===================================
echo   Video Crop Tool - Streaming Studio
echo  ===================================
echo.
echo  [X] Could not find: %INPUT_FILE%
echo.
echo  Searched in:
echo    - %~dp0
echo    - %USERPROFILE%\\Downloads\\
echo    - ${savedDirectory}\\
echo.
echo  SOLUTIONS:
echo    1. Move this .bat AND the video to the same folder
echo    2. Drag the video file onto this .bat file
echo    3. Update Save Directory in Streaming Studio Config
echo.
pause
exit /b 1

:found
echo.
echo  ===================================
echo   Video Crop/Trim Tool - Streaming Studio  
echo  ===================================
echo.
echo  FFmpeg:  %FFMPEG_PATH%
echo  Input:   %FOUND_INPUT%
echo  Output:  %OUTPUT_DIR%%OUTPUT_FILE%
if "%HAS_CROP%"=="1" echo  Crop:    %CROP_W%x%CROP_H% at (%CROP_X%,%CROP_Y%)
if "%HAS_TRIM%"=="1" echo  Trim:    Start at %TRIM_START%s, Duration %TRIM_DURATION%s
echo.

REM Check if FFmpeg exists
if not exist "%FFMPEG_PATH%" (
    echo  [!] FFmpeg not at configured path, trying system PATH...
    where ffmpeg >nul 2>nul
    if %ERRORLEVEL% neq 0 (
        echo  [X] FFmpeg not found!
        echo.
        echo  Install FFmpeg or update path in Streaming Studio Config
        pause
        exit /b 1
    )
    set "FFMPEG_PATH=ffmpeg"
)

echo  [*] Processing...
echo.

REM Build FFmpeg command based on what operations are needed
if "%HAS_TRIM%"=="1" (
    if "%HAS_CROP%"=="1" (
        REM Both trim and crop
        "%FFMPEG_PATH%" -ss %TRIM_START% -i "%FOUND_INPUT%" -t %TRIM_DURATION% -filter:v "crop=%CROP_W%:%CROP_H%:%CROP_X%:%CROP_Y%" -c:a copy "%OUTPUT_DIR%%OUTPUT_FILE%"
    ) else (
        REM Trim only
        "%FFMPEG_PATH%" -ss %TRIM_START% -i "%FOUND_INPUT%" -t %TRIM_DURATION% -c:v copy -c:a copy "%OUTPUT_DIR%%OUTPUT_FILE%"
    )
) else (
    if "%HAS_CROP%"=="1" (
        REM Crop only
        "%FFMPEG_PATH%" -i "%FOUND_INPUT%" -filter:v "crop=%CROP_W%:%CROP_H%:%CROP_X%:%CROP_Y%" -c:a copy "%OUTPUT_DIR%%OUTPUT_FILE%"
    ) else (
        REM No operations - just copy
        "%FFMPEG_PATH%" -i "%FOUND_INPUT%" -c:v copy -c:a copy "%OUTPUT_DIR%%OUTPUT_FILE%"
    )
)

if %ERRORLEVEL% equ 0 (
    echo.
    echo  [OK] Done! Saved to:
    echo       %OUTPUT_DIR%%OUTPUT_FILE%
) else (
    echo.
    echo  [X] Error during processing
)

echo.
pause
`;
        
        const blob = new Blob([batContent], { type: 'application/bat' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `crop_${filename.replace('.webm', '')}.bat`;
        a.click();
        URL.revokeObjectURL(url);
    }
    
    cleanupRecordingNotification(notification, recordingUrl) {
        try {
            if (notification && notification.parentElement) {
                notification.remove();
            }
            if (recordingUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
                URL.revokeObjectURL(recordingUrl);
            }
        } catch (error) {
            console.warn('Error cleaning up recording notification:', error);
        }
    }
    
    showError(title, message) {
        let errorDiv = document.querySelector('.recording-error');
        if (!errorDiv) {
            errorDiv = document.createElement('div');
            errorDiv.className = 'recording-error';
            this.recordingStatus.parentElement.appendChild(errorDiv);
        }
        
        errorDiv.innerHTML = `
            <div class="error-title">${title}</div>
            <div class="error-message">${message}</div>
        `;
        
        errorDiv.classList.add('show');
        
        setTimeout(() => {
            errorDiv.classList.remove('show');
        }, 5000);
    }
    
    clearError() {
        const errorDiv = document.querySelector('.recording-error');
        if (errorDiv) {
            errorDiv.classList.remove('show');
        }
    }

    // 🎯 Enhanced Recording: Microphone + Tab Audio + Video
    async startEnhancedRecording({ selection = readRecordingSelection() } = {}) {
        try {
            this.updateRecordingStatus('preparing', 'Getting microphone access...');
            
            // Step 1: Get microphone stream
            const micStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                    sampleRate: 48000,
                    channelCount: 1
                }
            });
            
            this.ownedRecordingTracks = micStream.getTracks();
            const micTrack = micStream.getAudioTracks()[0];
            
            this.updateRecordingStatus('preparing', 'Getting screen + tab audio...');
            
            // Step 2: Get screen + tab audio
            const { frameRate } = selection;

            const tabStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    mediaSource: 'browser', // Force browser tab instead of screen
                    frameRate: { ideal: frameRate, max: frameRate }
                },
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false,
                    sampleRate: 48000,
                    channelCount: 2, // Stereo for better tab audio
                    volume: 1.0 // Maximum volume
                }
            });
            
            this.ownedRecordingTracks.push(...tabStream.getTracks());
            const tabVideoTracks = tabStream.getVideoTracks();
            const tabAudioTracks = tabStream.getAudioTracks();
            
            if (tabAudioTracks.length === 0) {
                console.warn('⚠️ No tab audio - user must check "Also allow tab audio"');
                this.updateRecordingStatus('warning', 'No tab audio detected - only microphone will be recorded');
            }
            
            this.updateRecordingStatus('preparing', 'Combining audio streams...');
            
            // Step 3: Create combined stream with proper audio mixing
            const combinedStream = new MediaStream();
            
            // Add video from tab
            tabVideoTracks.forEach(track => {
                combinedStream.addTrack(track);
            });
            
            // Mix audio tracks properly using a single AudioContext
            const volumeSettings = this.app.audioVolumeManager ? 
                this.app.audioVolumeManager.getVolumeSettings() : 
                { microphoneVolume: 1.0, tabAudioVolume: 3.0, audioBalance: 0.5 };
            
            if (micTrack && tabAudioTracks.length > 0) {
                // Both microphone and tab audio available - mix them properly
                try {
                    const audioContext = new AudioContext();
                    const mixerGain = audioContext.createGain();
                    const destination = audioContext.createMediaStreamDestination();
                    
                    // Set up microphone with volume control
                    const micSource = audioContext.createMediaStreamSource(new MediaStream([micTrack]));
                    const micGain = audioContext.createGain();
                    micGain.gain.value = volumeSettings.microphoneVolume;
                    micSource.connect(micGain);
                    micGain.connect(mixerGain);
                    
                    // Set up tab audio with volume control
                    const tabAudioTrack = tabAudioTracks[0];
                    const tabSource = audioContext.createMediaStreamSource(new MediaStream([tabAudioTrack]));
                    const tabGain = audioContext.createGain();
                    tabGain.gain.value = volumeSettings.tabAudioVolume;
                    tabSource.connect(tabGain);
                    tabGain.connect(mixerGain);
                    
                    // Set mixer output to prevent clipping (both sources at full volume)
                    mixerGain.gain.value = 0.7; // Reduce to prevent distortion
                    mixerGain.connect(destination);
                    
                    const mixedAudioTrack = destination.stream.getAudioTracks()[0];
                    if (mixedAudioTrack) {
                        combinedStream.addTrack(mixedAudioTrack);
                    }
                } catch (mixError) {
                    console.warn('⚠️ Audio mixing failed, using separate tracks:', mixError.message);
                    // Fallback to separate tracks
                    combinedStream.addTrack(micTrack);
                    combinedStream.addTrack(tabAudioTracks[0]);
                }
            } else if (micTrack) {
                // Only microphone available
                try {
                    const audioContext = new AudioContext();
                    const micSource = audioContext.createMediaStreamSource(new MediaStream([micTrack]));
                    const micGain = audioContext.createGain();
                    const micDestination = audioContext.createMediaStreamDestination();
                    
                    micGain.gain.value = volumeSettings.microphoneVolume;
                    micSource.connect(micGain);
                    micGain.connect(micDestination);
                    
                    const processedMicTrack = micDestination.stream.getAudioTracks()[0];
                    if (processedMicTrack) {
                        combinedStream.addTrack(processedMicTrack);
                    } else {
                        combinedStream.addTrack(micTrack);
                    }
                } catch (error) {
                    console.warn('⚠️ Microphone volume processing failed:', error.message);
                    combinedStream.addTrack(micTrack);
                }
            } else if (tabAudioTracks.length > 0) {
                // Only tab audio available
                const tabAudioTrack = tabAudioTracks[0];
                try {
                    const audioContext = new AudioContext();
                    const source = audioContext.createMediaStreamSource(new MediaStream([tabAudioTrack]));
                    const gainNode = audioContext.createGain();
                    const destination = audioContext.createMediaStreamDestination();
                    
                    gainNode.gain.value = volumeSettings.tabAudioVolume;
                    source.connect(gainNode);
                    gainNode.connect(destination);
                    
                    const boostedTrack = destination.stream.getAudioTracks()[0];
                    if (boostedTrack) {
                        combinedStream.addTrack(boostedTrack);
                    } else {
                        combinedStream.addTrack(tabAudioTrack);
                    }
                } catch (audioError) {
                    console.warn('⚠️ Audio boost failed, using original:', audioError.message);
                    combinedStream.addTrack(tabAudioTrack);
                }
            }
            
            // Add camera streams if available
            if (this.app.cameraManager.mediaStream) {
                const videoTrack = this.app.cameraManager.mediaStream.getVideoTracks()[0];
                const audioTrack = this.app.cameraManager.mediaStream.getAudioTracks()[0];
                
                if (videoTrack && videoTrack.enabled) {
                    combinedStream.addTrack(videoTrack);
                }
                // Skip camera audio since we already have microphone
            }
            
            await this.configureVideoRecorder(combinedStream, selection, {
                videoBitsPerSecond: 2500000,
                audioBitsPerSecond: 256000,
            });
            this.recordedChunks = [];
            
            // Event handlers
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    this.recordedChunks.push(event.data);
                }
            };
            
            this.mediaRecorder.onstop = () => {
                this.processRecording();
            };
            
            this.mediaRecorder.onerror = (event) => {
                console.error('MediaRecorder error:', event.error);
                this.showError('Recording Error', 'Failed to record: ' + event.error.message);
                this.resetRecordingState();
            };
            
            // Initialize recording state but don't start MediaRecorder yet  
            this.websimRecordingSession = 'enhanced-' + Date.now();
            this.isRecording = true;
            this.isPaused = false;
            this.app.isRecording = true;
            this.recordingStartTime = Date.now();
            this.pausedDuration = 0;
            this.recordingPrepped = true; // Flag to indicate we're ready but not started

            // Handle countdown and pause logic - start recording when appropriate
            this.recordingStartTimer = setTimeout(() => {
                if (this.showCountdown && !this.pauseOnStart) {
                    // Countdown + No Pause: Show countdown first, start after
                    this.showSetupMessage();
                    // MediaRecorder will start after countdown ends
                } else if (this.pauseOnStart) {
                    // Pause on Start: Start recording but paused
                    this.startMediaRecording();
                    this.pauseRecording();
                    if (this.showCountdown) {
                        this.showSetupMessage();
                    }
                } else if (this.showCountdown) {
                    // Just countdown, no pause
                    this.showSetupMessage();
                } else {
                    // Neither countdown nor pause: start immediately
                    this.startMediaRecording();
                }
            }, 500); // Small delay to ensure setup
            
            // Update UI
            this.app.recordBtn.setAttribute('data-recording', 'true');
            this.app.recordBtn.querySelector('.label').innerHTML = 'Stop Recording <span class="shortcut">(R)</span>';
            this.app.recordBtn.querySelector('.icon').textContent = '⏹️';
            
            // Create floating control popup (like iframe recorder)
            this.createRecordingControls();
            
            if (this.pauseBtn) {
                this.pauseBtn.style.display = 'flex';
                this.pauseBtn.disabled = false;
            }
            
            // stopBtn removed - using popup controls instead
            this.recordingTimer.style.display = 'inline';
            
            this.startRecordingTimer();
            this.startAutosaveTimer(); // Start auto-save if configured
            
            const finalTracks = combinedStream.getTracks();
            const audioTracks = finalTracks.filter(t => t.kind === 'audio');
            const videoTracks = finalTracks.filter(t => t.kind === 'video');
            
            this.updateRecordingStatus('recording', `🎬 Recording with ${audioTracks.length} audio + ${videoTracks.length} video tracks`);
            
        } catch (error) {
            console.error('❌ Enhanced recording failed:', error);
            this.updateRecordingStatus('error', 'Enhanced recording failed: ' + error.message);
            
            if (error.name === 'NotAllowedError') {
                this.showError('Permission Denied', 'Please allow microphone and screen recording access.');
            } else if (error.name === 'NotFoundError') {
                this.showError('Device Not Found', 'No microphone found. Please connect a microphone.');
            } else if (error.name === 'AbortError') {
                this.showError('Recording Cancelled', 'Screen recording was cancelled by user.');
            } else {
                this.showError('Recording Error', error.message);
            }
            
            throw error;
        }
    }

    showSetupMessage() {
        // Show countdown: 4, 3, 2, SmΔrt Logo with 4 seconds total (1 second to hide before recording)
        const countdown = document.createElement('div');
        countdown.className = 'setup-countdown';
        countdown.innerHTML = '<div class="countdown-number">4</div>';
        document.body.appendChild(countdown);

        let count = 4;
        const countdownInterval = setInterval(() => {
            count--;
            if (count > 1) {
                countdown.querySelector('.countdown-number').textContent = count;
            } else if (count === 1) {
                // Show SmΔrt logo instead of "1"
                const logoContainer = countdown.querySelector('.countdown-number');
                logoContainer.innerHTML = `
                    <img src="https://res.cloudinary.com/dses6pw9b/image/upload/v1758819542/SmDeltArt_logo_tdevb6.svg" 
                         alt="SmΔrt" 
                         class="countdown-logo"
                         style="width: 120px; height: 120px; object-fit: contain; filter: drop-shadow(0 0 20px rgba(0,0,0,0.5));">
                `;
            } else {
                countdown.remove();
                clearInterval(countdownInterval);
                
                // After countdown, handle recording start
                if (!this.pauseOnStart) {
                    // Direct record mode: start recording now
                    if (this.recordingPrepped) {
                        this.startMediaRecording();
                    } else if (this.isPaused) {
                        this.pauseRecording(); // Resume if already started
                    }
                }
                // else: Stay paused for user setup (Pause on Start enabled)
            }
        }, 1000);

        // Store references for cleanup
        this.setupMessage = countdown;
        this.setupMessageTimeout = countdownInterval;
    }

    // Override pauseRecording to handle setup message cleanup
    pauseRecording() {
        try {
            if (this.mediaRecorder && this.isRecording) {
                if (this.isPaused) {
                    // Resume recording
                    this.mediaRecorder.resume();
                    this.isPaused = false;
                    this.pauseStartTime = null;
                    
                    this.updateRecordingStatus('recording', 'Recording resumed');
                    
                    // Clean up setup countdown when resuming
                    if (this.setupMessage && this.setupMessage.parentNode) {
                        this.setupMessage.remove();
                        this.setupMessage = null;
                    }
                    if (this.setupMessageTimeout) {
                        clearInterval(this.setupMessageTimeout);
                        this.setupMessageTimeout = null;
                    }
                } else {
                    // Pause recording
                    this.mediaRecorder.pause();
                    this.isPaused = true;
                    this.pauseStartTime = Date.now();
                    
                    this.updateRecordingStatus('paused', 'Recording paused');
                }
                
                // Update popup controls if they exist
                const pauseBtn = document.querySelector('.recording-controls .pause-btn');
                if (pauseBtn) {
                    pauseBtn.textContent = this.isPaused ? '▶️' : '⏸️';
                    pauseBtn.title = this.isPaused ? 'Resume Recording (P)' : 'Pause Recording (P)';
                }
            }
        } catch (error) {
            console.error('Error pausing/resuming recording:', error);
            this.showError('Pause Error', 'Failed to pause/resume recording: ' + error.message);
        }
    }

    startMediaRecording() {
        if (this.mediaRecorder && this.recordingPrepped) {
            const dataCollectionInterval = 1000; // milliseconds
            try {
                this.mediaRecorder.start(dataCollectionInterval);
                this.recordingPrepped = false;
            } catch (error) {
                this.showError('Recording Error', error.message);
                this.resetRecordingState();
            }
        }
    }

    // 🎬 Recording Settings Management
    loadRecordingSettings() {
        const saved = localStorage.getItem('recordingStartSettings');
        if (saved) {
            try {
                const settings = JSON.parse(saved);
                this.showCountdown = settings.showCountdown !== false; // Default true
                this.pauseOnStart = settings.pauseOnStart === true;    // Default false
            } catch (error) {
                console.error('Failed to load recording settings:', error);
                this.showCountdown = true;
                this.pauseOnStart = false;
            }
        } else {
            // Default values
            this.showCountdown = true;
            this.pauseOnStart = false;
        }

        // Update checkbox states and bind events
        const countdownCheckbox = document.getElementById('showCountdown');
        const pauseCheckbox = document.getElementById('pauseOnStart');
        
        if (countdownCheckbox) {
            countdownCheckbox.checked = this.showCountdown;
            countdownCheckbox.addEventListener('change', (e) => {
                this.showCountdown = e.target.checked;
                this.saveRecordingSettings();
            });
        }
        
        if (pauseCheckbox) {
            pauseCheckbox.checked = this.pauseOnStart;
            pauseCheckbox.addEventListener('change', (e) => {
                this.pauseOnStart = e.target.checked;
                this.saveRecordingSettings();
            });
        }
    }

    saveRecordingSettings() {
        const settings = {
            showCountdown: this.showCountdown,
            pauseOnStart: this.pauseOnStart
        };
        localStorage.setItem('recordingStartSettings', JSON.stringify(settings));
    }

    // ========================================
    // AUTO-SAVE / CHUNKED RECORDING
    // ========================================
    
    initializeAutosaveConfig() {
        // Load saved config
        this.autosaveInterval = parseInt(localStorage.getItem('autosave_interval') || '0');
        this.maxChunkSizeMB = parseInt(localStorage.getItem('max_chunk_size') || '1000');
        
        // Setup UI elements
        const intervalSelect = document.getElementById('autosaveIntervalSelect');
        const chunkSizeSelect = document.getElementById('maxChunkSizeSelect');
        const statusEl = document.getElementById('autosaveStatus');
        const saveBtn = document.getElementById('saveConfigurationBtn');
        
        if (intervalSelect) {
            intervalSelect.value = this.autosaveInterval.toString();
            intervalSelect.addEventListener('change', () => {
                this.autosaveInterval = parseInt(intervalSelect.value);
                this.updateAutosaveStatus();
            });
        }
        
        if (chunkSizeSelect) {
            chunkSizeSelect.value = this.maxChunkSizeMB.toString();
            chunkSizeSelect.addEventListener('change', () => {
                this.maxChunkSizeMB = parseInt(chunkSizeSelect.value);
            });
        }
        
        if (saveBtn) {
            saveBtn.addEventListener('click', () => {
                this.saveAutosaveConfig();
            });
        }
        
        this.updateAutosaveStatus();
    }
    
    updateAutosaveStatus() {
        const statusEl = document.getElementById('autosaveStatus');
        if (!statusEl) return;
        
        if (this.autosaveInterval > 0) {
            const mins = this.autosaveInterval / 60;
            statusEl.textContent = `${mins}m`;
            statusEl.classList.add('active');
        } else {
            statusEl.textContent = 'Off';
            statusEl.classList.remove('active');
        }
    }
    
    saveAutosaveConfig() {
        localStorage.setItem('autosave_interval', this.autosaveInterval.toString());
        localStorage.setItem('max_chunk_size', this.maxChunkSizeMB.toString());
        
        // Also save FFmpeg path (with cleanup for duplicated folders)
        let ffmpegPath = document.getElementById('ffmpegPathInput')?.value?.trim();
        if (ffmpegPath) {
            // Clean duplicated folder names before saving
            const pathParts = ffmpegPath.split('\\');
            const cleanParts = [];
            for (let i = 0; i < pathParts.length; i++) {
                if (i > 0 && pathParts[i] === pathParts[i - 1]) {
                    continue;
                }
                cleanParts.push(pathParts[i]);
            }
            ffmpegPath = cleanParts.join('\\');
            localStorage.setItem('ffmpeg_native_path', ffmpegPath);
            
            // Update the input field with cleaned path
            const pathInput = document.getElementById('ffmpegPathInput');
            const modalPathInput = document.getElementById('modalFFmpegPathInput');
            if (pathInput) pathInput.value = ffmpegPath;
            if (modalPathInput) modalPathInput.value = ffmpegPath;
        }
        
        this.app?.updateStatus('Configuration saved!', 'ready');
    }
    
    startAutosaveTimer() {
        if (this.autosaveInterval <= 0) {
            return;
        }
        
        this.stopAutosaveTimer();
        this.lastAutosaveTime = Date.now();
        
        this.autosaveTimer = setInterval(() => {
            this.performAutosave();
        }, this.autosaveInterval * 1000);
        
        const mins = (this.autosaveInterval / 60).toFixed(1);
        this.app?.updateStatus(`✅ Backup: ${mins}m`, 'ready');
    }
    
    stopAutosaveTimer() {
        if (this.autosaveTimer) {
            clearInterval(this.autosaveTimer);
            this.autosaveTimer = null;
        }
    }
    
    async performAutosave() {
        if (!this.isRecording || !this.mediaRecorder || this.recordedChunks.length === 0) {
            return;
        }
        
        try {
            // Create blob from current chunks (cumulative - includes all data so far)
            const { blob, extension } = createRecordingResult({
                chunks: this.recordedChunks,
                mediaRecorder: this.mediaRecorder,
                chosenMimeType: this.recordingSession?.chosenMimeType,
            });
            
            // Check size
            const sizeMB = blob.size / (1024 * 1024);
            
            // Generate filename with timestamp
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const backupName = `smart-studio_backup_${timestamp}.${extension}`;
            
            // Save to IndexedDB for crash recovery (overwrites previous backup)
            await this.saveChunkToIndexedDB('latest_backup', blob);
            
            // DON'T auto-download during recording - only save to IndexedDB
            // This prevents multiple confusing chunk files
            // User gets ONE final file when they stop recording
            
            // Format size: KB if <1MB, MB otherwise
            const sizeDisplay = sizeMB < 1 
                ? `${Math.round(blob.size / 1024)}KB` 
                : `${sizeMB.toFixed(1)}MB`;
            
            this.lastBackup = {
                name: backupName,
                size: blob.size,
                timestamp: Date.now(),
                blob: blob
            };
            
            this.lastAutosaveTime = Date.now();
            this.app?.updateStatus(`💾 Backup: ${sizeDisplay}`, 'ready');
            
        } catch (error) {
            console.error('❌ Backup failed:', error);
            this.app?.updateStatus('Backup failed!', 'error');
        }
    }
    
    async saveChunkToIndexedDB(name, blob) {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('StreamingStudioChunks', 1);
            
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains('chunks')) {
                    db.createObjectStore('chunks', { keyPath: 'name' });
                }
            };
            
            request.onsuccess = (event) => {
                const db = event.target.result;
                const tx = db.transaction('chunks', 'readwrite');
                const store = tx.objectStore('chunks');
                
                store.put({ name, blob, timestamp: Date.now() });
                
                tx.oncomplete = () => {
                    resolve();
                };
                tx.onerror = () => reject(tx.error);
            };
            
            request.onerror = () => reject(request.error);
        });
    }
    
    async getChunksFromIndexedDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('StreamingStudioChunks', 1);
            
            request.onsuccess = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains('chunks')) {
                    resolve([]);
                    return;
                }
                
                const tx = db.transaction('chunks', 'readonly');
                const store = tx.objectStore('chunks');
                const getAll = store.getAll();
                
                getAll.onsuccess = () => resolve(getAll.result);
                getAll.onerror = () => reject(getAll.error);
            };
            
            request.onerror = () => reject(request.error);
        });
    }
    
    async clearChunksFromIndexedDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('StreamingStudioChunks', 1);
            
            request.onsuccess = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains('chunks')) {
                    resolve();
                    return;
                }
                
                const tx = db.transaction('chunks', 'readwrite');
                const store = tx.objectStore('chunks');
                store.clear();
                
                tx.oncomplete = () => {
                    resolve();
                };
                tx.onerror = () => reject(tx.error);
            };
            
            request.onerror = () => reject(request.error);
        });
    }
    
    // Generate merge command for saved chunks
    generateMergeCommand() {
        if (this.savedChunks.length === 0) return null;
        
        const ffmpegPath = this.getFFmpegPath();
        const chunkList = this.savedChunks.map(c => c.name).join('|');
        
        return `${ffmpegPath} -i "concat:${chunkList}" -c copy "merged_output.webm"`;
    }
}
