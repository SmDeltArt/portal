import { createRecordingResult } from "./recording-format-resolver.js";
import { prepareRecordingSession, readRecordingSelection } from "./recording-session.js";

// Enhanced Iframe Recorder - Direct Content + Tab Recording with Masking
export default class IframeRecorder {
    constructor(app) {
        this.app = app;
        this.isRecording = false;
        this.isPaused = false;
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.selectedIframe = null;
        this.recordingStartTime = null;
        this.timerInterval = null;
        this.recordingMode = 'unknown';
        this.isTransitioning = false;
        this.isClosingPlayer = false;
        this._keyHandlers = [];
        this.voiceRecorderAutoStarted = false; // Track auto-started Voice Recorder
        
        // Load recording start settings (countdown and pause)
        this.loadRecordingSettings();
        
        this.initializeElements();
        this.bindEvents();
        
        console.log('🖼️ Enhanced Iframe Recorder initialized');
    }
    
    initializeElements() {
        this.recordIframeBtn = document.getElementById('recordIframeBtn');
        this.recordingStatusText = document.getElementById('recordingStatusText');
        this.recordingTimer = document.getElementById('recordingTimer');
        
        if (!this.recordIframeBtn) {
            console.warn('⚠️ Iframe recording button not found');
        }
    }
    
    bindEvents() {
        if (this.recordIframeBtn) {
            this.recordIframeBtn.addEventListener('click', () => {
                console.log(`🖱️ Button clicked - Recording state: ${this.isRecording}, Transitioning: ${this.isTransitioning}`);
                
                // CRITICAL FIX: Ensure stop recording works reliably
                if (this.isRecording) {
                    console.log('🛑 STOPPING iframe recording via button click');
                    this.forceStopRecording();
                } else {
                    console.log('▶️ Starting iframe recording via button click');
                    this.toggleIframeRecording();
                }
            });
            
            // Add right-click context menu for additional options
            this.recordIframeBtn.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                this.showContextMenu(e);
            });
        }
        
        // Keyboard shortcuts with debug logging
        // Note: 'I' key is now handled by ShortcutManager for better configurability
        document.addEventListener('keydown', (e) => {
            const activeElement = document.activeElement;
            const isInputField = activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA';
            
            // Skip 'I' key - handled by ShortcutManager (toggleIframeRecording)
            // This allows the shortcut to be customized in the shortcut editor
            
            // Space key - Resume paused recording
            if (e.key === ' ' || e.key === 'Spacebar') {
                if (!isInputField && this.isPaused && this.mediaRecorder) {
                    e.preventDefault();
                    console.log('⏯️ Space key pressed - Resuming iframe recording');
                    this.resumeRecording();
                }
            }
            
            // 'O' key - Emergency stop recording
            else if (e.key === 'o' || e.key === 'O') {
                if (!isInputField && !e.ctrlKey && !e.altKey && !e.metaKey && this.isRecording) {
                    console.log(`🔤 'O' key pressed - EMERGENCY STOP iframe recording`);
                    e.preventDefault();
                    this.forceStopRecording();
                }
            }
            
            // ESC key - Emergency stop (additional failsafe)
            else if (e.key === 'Escape') {
                if (this.isRecording && !isInputField) {
                    console.log(`🔤 ESC key pressed - EMERGENCY STOP iframe recording`);
                    e.preventDefault();
                    this.forceStopRecording();
                }
            }
            
            // 'P' key - Pause/Resume recording
            else if (e.key === 'p' || e.key === 'P') {
                if (!isInputField && !e.ctrlKey && !e.altKey && !e.metaKey && this.isRecording) {
                    console.log(`🔤 'P' key pressed - Toggling pause`);
                    e.preventDefault();
                    this.toggleRecordingPause();
                }
            }
        });
    }
    
    // Force stop recording - more reliable than regular stop
    async forceStopRecording() {
        console.log('🚨 FORCE STOPPING iframe recording');
        
        try {
            // Set flags immediately
            this.isRecording = false;
            this.isTransitioning = true;
            
            // Notify main app about recording stop for display compensation
            if (this.app && typeof this.app.onRecordingStop === 'function') {
                this.app.onRecordingStop();
            }

            // 🎯 AUTO-STOP VOICE RECORDER for synchronized recording (force stop)
            if (this.voiceRecorderAutoStarted && this.app.voiceRecorderManager && this.app.voiceRecorderManager.isRecording) {
                try {
                    console.log('🎤 Force auto-stopping Voice Recorder to synchronize with iframe recording end...');
                    await this.app.voiceRecorderManager.stopRecording();
                    
                    // Wait for Voice Recorder to complete processing and create Active Item
                    console.log('⏳ Waiting for Voice Recorder to complete processing...');
                    await new Promise(resolve => setTimeout(resolve, 500)); // Give processing time
                    
                    console.log('✅ Voice Recorder force auto-stopped and processed - recordings synchronized');
                    this.voiceRecorderAutoStarted = false;
                } catch (voiceError) {
                    console.warn('⚠️ Could not force auto-stop Voice Recorder:', voiceError.message);
                }
            }
            
            // Stop MediaRecorder if it exists
            if (this.mediaRecorder) {
                if (this.mediaRecorder.state === 'recording' || this.mediaRecorder.state === 'paused') {
                    console.log('⏹️ Stopping MediaRecorder');
                    this.mediaRecorder.stop();
                }
            }
            
            // Stop all streams immediately
            if (this.currentStream) {
                this.currentStream.getTracks().forEach(track => {
                    track.stop();
                    console.log('🛑 Stopped stream track:', track.kind);
                });
            }

            // DON'T cleanup recording here - let MediaRecorder onstop handle it
            // this.cleanupRecording(); // REMOVED - was clearing chunks before onstop could process them
            
            // Update UI immediately
            this.updateButton('ready');
            this.updateStatus('✅ Recording stopped', 'ready');
            this.stopTimer();
            
            // Re-enable main recording
            this.enableMainRecording();
            
            console.log('✅ Force stop completed');
            
        } catch (error) {
            console.error('❌ Error during force stop:', error);
        } finally {
            this.isTransitioning = false;
        }
    }

    async toggleIframeRecording() {
        // Prevent double-triggering during state transitions
        if (this.isTransitioning) {
            console.log('🚫 Ignoring input - recording state is transitioning');
            return;
        }
        
        if (!this.isRecording) {
            // Clear old recording data to prevent unwanted replays
            // Only replay if explicitly requested through replay button
            if (this.currentRecordingData && this.explicitReplayRequested) {
                console.log('🔄 Replaying last iframe recording (explicit request)');
                this.explicitReplayRequested = false; // Reset flag
                this.replayRecording();
                return;
            }
            
            // Clear old recording when starting new one
            if (this.currentRecordingData) {
                console.log('🧹 Clearing old recording data to start fresh');
                this.currentRecordingData = null;
            }
            
            // Check for conflicts with other recording tools
            if (this.app.isRecording) {
                this.updateStatus('❌ Stop main recording first', 'error');
                return;
            }
            
            // Check if voice recorder is active - but allow both to work together
            let voiceRecorderActive = this.app.voiceRecorderManager && this.app.voiceRecorderManager.isRecording;
            
            // Use main Camera & Audio controls to determine audio settings
            const micBtn = document.getElementById('micBtn');
            const isMicEnabled = micBtn ? micBtn.classList.contains('active') : false;
            
            // Check if camera has active audio tracks
            let cameraAudioActive = false;
            if (this.app.cameraManager && this.app.cameraManager.mediaStream) {
                const audioTracks = this.app.cameraManager.mediaStream.getAudioTracks();
                cameraAudioActive = audioTracks.some(track => track.enabled);
            }
            
            console.log(`🎙️ Main mic button state: ${isMicEnabled ? 'ON' : 'OFF'}`);
            console.log(`🎤 Voice recorder active: ${voiceRecorderActive ? 'YES' : 'NO'}`);
            console.log(`📹 Camera audio active: ${cameraAudioActive ? 'YES' : 'NO'}`);
            
            // Include microphone if:
            // 1. Main mic button is active, OR
            // 2. Voice recorder is active (meaning user wants microphone recording), OR
            // 3. Camera has active audio tracks (meaning microphone is being used by camera)
            let includeMicrophone = isMicEnabled || voiceRecorderActive || cameraAudioActive;
            
            if (voiceRecorderActive && !isMicEnabled && !cameraAudioActive) {
                console.log('🎤 Voice recorder active but main mic button is OFF and camera audio OFF - enabling microphone for iframe recording');
            }
            
            if (cameraAudioActive && !isMicEnabled) {
                console.log('📹 Camera audio active but main mic button is OFF - enabling microphone for iframe recording');
            }
            
            console.log('🎙️ Audio config: Tab Audio: true, Microphone:', includeMicrophone);
            this.audioConfig = { includeTabAudio: true, includeMicrophone: includeMicrophone };
            
            // Start recording with current audio config
            await this.startRecordingWithConfig();
        } else {
            // Set transitioning flag
            this.isTransitioning = true;
            
            await this.stopIframeRecording();
            
            // Re-enable main recording button
            this.enableMainRecording();
            
            // Clear transitioning flag
            this.isTransitioning = false;
        }
    }
    
    async configureVideoRecorder(captureStream, selection) {
        this.currentStream = captureStream;
        this.recordingSession = await prepareRecordingSession(captureStream, selection, {
            videoBitsPerSecond: 2000000,
            audioBitsPerSecond: 128000,
        });
        this.mediaRecorder = this.recordingSession.mediaRecorder;
        const source = this.originalStream || captureStream;
        source.getVideoTracks()[0]?.addEventListener('ended', () => {
            if (this.isRecording) void this.stopIframeRecording();
        }, { once: true });
    }

    async startIframeRecording() {
        const selection = readRecordingSelection();
        try {
            this.updateStatus('🔍 Detecting content...', 'detecting');
            
            // Step 1: Auto-detect iframe or video in content area
            const iframe = this.detectIframe();
            if (!iframe) {
                throw new Error('No content found in content area. Please load a URL or media file first.');
            }
            
            this.selectedIframe = iframe;
            const elementType = iframe.tagName.toLowerCase();
            const elementInfo = elementType === 'video' ? 
                `video (${iframe.currentSrc ? 'loaded' : 'no source'})` : 
                (iframe.src || iframe.id || 'unnamed');
            console.log(`🎯 Found ${elementType}:`, elementInfo);
            
            // Step 2: Record full tab - user selects "This Tab" in dialog
            let captureStream = null;
            
            try {
                captureStream = await this.captureTabWithMasking(iframe);
                this.recordingMode = 'Iframe Cropped';
                console.log('✅ Using tab recording with iframe masking');
                this.showAudioGuidance(); // Show detailed guidance
                this.updateStatus('📺 Select "This Tab" + ✅ CHECK "Also allow tab audio" for audio recording', 'waiting');
            } catch (error) {
                console.warn('Canvas masking failed, trying direct iframe recording:', error.message);
                // Fallback 1: Try to record just the iframe content area directly
                try {
                    // Create a simple overlay to show recording area
                    this.createRecordingOverlay(this.getCorrectIframeBounds(iframe));
                    
                    captureStream = await navigator.mediaDevices.getDisplayMedia({
                        video: {
                            mediaSource: 'screen',
                            width: { ideal: window.screen.width },
                            height: { ideal: window.screen.height },
                            frameRate: { ideal: 30 }
                        },
                        audio: {
                            echoCancellation: false,
                            noiseSuppression: false,
                            autoGainControl: false
                        },
                        preferCurrentTab: true
                    });
                    
                    this.recordingMode = 'Full Tab (Direct)';
                    this.updateStatus('📺 Recording full tab + audio - iframe highlighted', 'waiting');
                    console.log('✅ Using direct screen capture (canvas masking disabled)');
                    
                } catch (fallbackError) {
                    console.error('Direct recording also failed:', fallbackError.message);
                    throw new Error('Both canvas masking and direct recording failed. Please try again.');
                }
            }
            
            if (!captureStream) {
                throw new Error('Failed to capture content');
            }
            
            this.currentStream = captureStream;

            // Verify the stream has active video tracks before creating recorder
            const videoTracks = captureStream.getVideoTracks();
            const audioTracks = captureStream.getAudioTracks();
            
            if (videoTracks.length === 0) {
                throw new Error('Capture stream has no video tracks');
            }

            // Enhanced audio guidance for users
            if (audioTracks.length === 0) {
                console.warn('⚠️ No audio tracks detected - user may not have checked "Also allow tab audio"');
                this.updateStatus('⚠️ No audio detected. For audio recording, RESTART and check "Also allow tab audio"', 'warning');
            } else {
                console.log(`🔊 Audio tracks detected: ${audioTracks.length} track(s)`);
                this.updateStatus('✅ Audio + Video capture ready - recording iframe with sound', 'ready');
            }

            const activeTrack = videoTracks.find(track => track.readyState === 'live');
            if (!activeTrack) {
                throw new Error('No active video tracks in capture stream');
            }
            
            console.log(`📹 Stream verification: ${videoTracks.length} video, ${audioTracks.length} audio tracks, active: ${activeTrack ? 'YES' : 'NO'}`);
            
            await this.configureVideoRecorder(captureStream, selection);
            this.recordedChunks = [];

            // Step 4: Set up recording event handlers with comprehensive data verification
            this.mediaRecorder.ondataavailable = (event) => {
                const chunkSize = event.data ? event.data.size : 0;
                console.log(`📦 Data chunk received: ${chunkSize} bytes, type: ${event.data ? event.data.type : 'unknown'}`);
                
                if (event.data && event.data.size > 0) {
                    this.recordedChunks.push(event.data);
                    console.log(`💾 Total chunks: ${this.recordedChunks.length}, total size: ${this.getTotalRecordedSize()} bytes`);
                } else {
                    console.warn('⚠️ Received empty or invalid data chunk');
                }
            };
            
            this.mediaRecorder.onstart = () => {
                console.log('▶️ MediaRecorder started successfully');
                
                // Verify data is being generated after a short delay
                setTimeout(() => {
                    if (this.recordedChunks.length === 0) {
                        console.warn('⚠️ No data chunks received after 2 seconds - stream may be inactive');
                    } else {
                        console.log(`✅ Data collection confirmed: ${this.recordedChunks.length} chunks`);
                    }
                }, 2000);
            };
            
            this.mediaRecorder.onstop = () => {
                const totalSize = this.getTotalRecordedSize();
                console.log(`⏹️ MediaRecorder stopped, chunks: ${this.recordedChunks.length}, total size: ${totalSize} bytes`);
                
                if (this.recordedChunks.length === 0 || totalSize === 0) {
                    console.error('❌ No recording data collected!');
                    this.updateStatus('❌ No recording data collected - stream may be inactive', 'error');
                    this.resetRecording();
                } else {
                    this.saveIframeRecording();
                    this.cleanupRecording();
                }
            };
            
            this.mediaRecorder.onerror = (event) => {
                console.error('💥 MediaRecorder error:', event.error);
                this.updateStatus(`❌ Recording error: ${event.error.message}`, 'error');
                this.resetRecording();
            };
            
            this.mediaRecorder.onwarning = (event) => {
                console.warn('⚠️ MediaRecorder warning:', event.warning);
            };
            
            // Step 5: Start recording with minimum duration protection
            console.log(`🎬 Starting MediaRecorder in state: ${this.mediaRecorder.state}`);
            
            // Start recording with data collection every 250ms for better data flow
            this.mediaRecorder.start(250);
            this.recordingStartTime = Date.now();
            
            // Set minimum recording duration protection (prevent stops before 1 second)
            this.canStopRecording = false;
            setTimeout(() => {
                this.canStopRecording = true;
                console.log('✅ Minimum recording duration reached - can stop recording');
            }, 1000);
            
            // Wait a moment to ensure recording actually started
            setTimeout(() => {
                if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
                    console.log('✅ Recording confirmed to be active');
                } else {
                    console.warn(`⚠️ Recording state is: ${this.mediaRecorder ? this.mediaRecorder.state : 'null'}`);
                }
            }, 500);
            
            // Step 6: Update UI with dynamic audio status
            this.isRecording = true;
            const audioStatus = audioTracks.length > 0 ? '+ audio' : '(no audio)';
            this.updateStatus(`🔴 Recording iframe ${audioStatus} (${this.recordingMode})`, 'recording');
            this.updateButton('recording');
            
            // Notify main app about recording start for display compensation
            if (this.app && typeof this.app.onRecordingStart === 'function') {
                this.app.onRecordingStart();
            }
            
            console.log(`🎬 Iframe recording started - Mode: ${this.recordingMode}, Audio: ${audioTracks.length > 0 ? 'YES' : 'NO'}`);
            
        } catch (error) {
            console.error('Failed to start iframe recording:', error);
            this.updateStatus(`❌ ${error.message}`, 'error');
            this.resetRecording();
            this.enableMainRecording();
        }
    }
    
    detectIframe() {
        const contentArea = document.querySelector('.content-area') || document.body;
        
        // First, try to find iframes (for URL content)
        const iframes = contentArea.querySelectorAll('iframe');
        
        // Also look for standalone video elements (for media files)
        const videos = contentArea.querySelectorAll('video');
        
        // Combine both iframe and video elements for detection
        const allElements = [...iframes, ...videos];
        
        if (allElements.length === 0) {
            return null;
        }
        
        let bestElement = null;
        let maxArea = 0;
        
        allElements.forEach(element => {
            const rect = element.getBoundingClientRect();
            const area = rect.width * rect.height;
            
            // Consider elements with reasonable size (200x150 minimum)
            if (rect.width > 200 && rect.height > 150 && area > maxArea) {
                bestElement = element;
                maxArea = area;
            }
        });
        
        // Return best element found, or first iframe, or first video
        return bestElement || iframes[0] || videos[0];
    }
    
    // Calculate correct iframe bounds for recording, accounting for fullscreen layout
    getCorrectIframeBounds(iframe) {
        const rect = iframe.getBoundingClientRect();
        
        // Check if we're in fullscreen iframe mode
        const contentArea = document.querySelector('.content-area');
        const isFullscreenMode = contentArea && contentArea.classList.contains('iframe-active');
        
        if (isFullscreenMode) {
            console.log('🎯 Adjusting iframe bounds for fullscreen recording mode');
            
            // In fullscreen mode, the iframe should cover most of the screen
            // but we need to account for:
            // 1. Control panel width (360px)
            // 2. Any gaps we added for camera positioning (30px margins)
            
            const adjustedRect = {
                x: 0,  // Start from left edge
                y: 0,  // Start from top edge
                left: 0,
                top: 0,
                width: window.innerWidth - 360,  // Screen width minus control panel
                height: window.innerHeight,      // Full screen height
                right: window.innerWidth - 360,
                bottom: window.innerHeight
            };
            
            console.log('📐 Fullscreen recording bounds:', adjustedRect);
            return adjustedRect;
        } else {
            // Normal mode - use standard iframe bounds
            console.log('📐 Standard recording bounds:', rect);
            return rect;
        }
    }
    
    async captureTabWithMasking(iframe) {
        try {
            console.log('🎯 Starting tab capture with real-time iframe masking...');
            
            const rect = this.getCorrectIframeBounds(iframe);
            this.iframeRect = rect;
            
            // Create visual overlay to show recording area
            this.createRecordingOverlay(rect);
            
            const captureConstraints = {
                video: {
                    mediaSource: 'screen',
                    width: { ideal: window.screen.width },
                    height: { ideal: window.screen.height },
                    frameRate: { ideal: 30, max: 60 }
                },
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false
                },
                preferCurrentTab: true
            };
            
            // Get the full screen capture
            const fullStream = await navigator.mediaDevices.getDisplayMedia(captureConstraints);
            
            console.log('✅ Tab capture obtained, applying iframe masking...');
            
            // Apply real-time iframe masking
            const maskedStream = await this.createMaskedStream(fullStream, rect);
            
            return maskedStream;
            
        } catch (error) {
            console.error('❌ Tab capture error:', error);
            
            this.removeRecordingOverlay();
            
            if (error.name === 'NotAllowedError') {
                throw new Error('Screen recording permission denied. Please allow screen sharing and select "This Tab".');
            } else if (error.name === 'AbortError') {
                throw new Error('Screen recording was cancelled. Please try again and select "This Tab".');
            } else {
                throw new Error(`Tab recording failed: ${error.message}`);
            }
        }
    }
    
    // New method that respects audio configuration
    async captureTabWithMaskingAndConfig(iframe, audioConfig) {
        try {
            console.log('🎯 Starting tab capture with real-time iframe masking and audio config...');
            console.log(`🔧 Audio config: Tab Audio: ${audioConfig.includeTabAudio}, Microphone: ${audioConfig.includeMicrophone}`);
            
            const rect = iframe.getBoundingClientRect();
            this.iframeRect = rect;
            
            // Create visual overlay to show recording area
            this.createRecordingOverlay(rect);
            
            const captureConstraints = {
                video: {
                    mediaSource: 'screen',
                    width: { ideal: window.screen.width },
                    height: { ideal: window.screen.height },
                    frameRate: { ideal: 30, max: 60 }
                },
                // Only request tab audio if user wants it
                audio: audioConfig.includeTabAudio ? {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false
                } : false,
                preferCurrentTab: true
            };
            
            // Get the full screen capture
            const fullStream = await navigator.mediaDevices.getDisplayMedia(captureConstraints);
            
            console.log('✅ Tab capture obtained, applying iframe masking...');
            
            // Apply real-time iframe masking with audio configuration
            const maskedStream = await this.createMaskedStreamWithConfig(fullStream, rect, audioConfig);
            
            // Show countdown AFTER capture is approved (if enabled)
            if (this.showCountdown) {
                console.log('🎬 Iframe recorder: Showing countdown after capture approved');
                this.showSetupMessage();
                
                // Wait for countdown to complete
                await new Promise(resolve => {
                    setTimeout(resolve, 3000);
                });
            }
            
            return maskedStream;
            
        } catch (error) {
            console.error('❌ Tab capture error:', error);
            
            this.removeRecordingOverlay();
            
            if (error.name === 'NotAllowedError') {
                throw new Error('Screen recording permission denied. Please allow screen sharing and select "This Tab".');
            } else if (error.name === 'AbortError') {
                throw new Error('Screen recording was cancelled. Please try again and select "This Tab".');
            } else {
                throw new Error(`Tab recording failed: ${error.message}`);
            }
        }
    }

    async createMaskedStream(sourceStream, iframeRect) {
        try {
            // Create canvas for processing with optimized context
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d', { 
                willReadFrequently: true, // Frame processing requires frequent reading
                alpha: false // No alpha channel needed for video
            });
            
            // Set canvas size to iframe dimensions for cropped output
            const width = Math.max(1, iframeRect.width);
            const height = Math.max(1, iframeRect.height);
            const scale = Math.max(1, 800 / width, 600 / height);
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            
            console.log(`🎨 Canvas setup: ${canvas.width}x${canvas.height} for iframe ${iframeRect.width}x${iframeRect.height}`);
            
            // Create video element to receive source stream
            const sourceVideo = document.createElement('video');
            sourceVideo.srcObject = sourceStream;
            sourceVideo.muted = true;
            sourceVideo.playsInline = true; // Important for canvas capture
            sourceVideo.autoplay = true; // Ensure video starts playing
            
            // Wait for video to be ready and start playing
            await new Promise((resolve, reject) => {
                sourceVideo.onloadedmetadata = () => {
                    console.log(`📹 Source video: ${sourceVideo.videoWidth}x${sourceVideo.videoHeight}`);
                    sourceVideo.play().then(resolve).catch(reject);
                };
                sourceVideo.onerror = reject;
                setTimeout(() => reject(new Error('Video load timeout')), 10000);
            });
            
            // Calculate scaling and positioning
            const scaleX = sourceVideo.videoWidth / window.innerWidth;
            const scaleY = sourceVideo.videoHeight / window.innerHeight;
            
            console.log(`🔍 Scale factors: X=${scaleX}, Y=${scaleY}`);
            
            // Store initial iframe position for tracking
            this.initialIframeRect = { ...iframeRect };
            
            // CRITICAL FIX: Initialize canvas with first frame before creating stream
            const initializeCanvas = () => {
                const currentRect = this.selectedIframe ? this.selectedIframe.getBoundingClientRect() : this.initialIframeRect;
                const sourceX = Math.max(0, currentRect.left * scaleX);
                const sourceY = Math.max(0, currentRect.top * scaleY);
                const sourceWidth = Math.min(sourceVideo.videoWidth - sourceX, currentRect.width * scaleX);
                const sourceHeight = Math.min(sourceVideo.videoHeight - sourceY, currentRect.height * scaleY);
                
                // Draw initial frame
                ctx.fillStyle = '#000000';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                
                if (sourceWidth > 0 && sourceHeight > 0) {
                    ctx.drawImage(
                        sourceVideo,
                        sourceX, sourceY, sourceWidth, sourceHeight,
                        0, 0, canvas.width, canvas.height
                    );
                }
                
                console.log('✅ Canvas initialized with first frame');
            };
            
            // Wait for video to have actual frames
            await new Promise((resolve) => {
                const checkVideo = () => {
                    if (sourceVideo.readyState >= 2) { // HAVE_CURRENT_DATA or better
                        initializeCanvas();
                        resolve();
                    } else {
                        setTimeout(checkVideo, 100);
                    }
                };
                checkVideo();
            });
            
            // Create output stream from canvas AFTER initialization with higher frame rate
            const outputStream = canvas.captureStream(60); // Higher frame rate for better recording
            
            // Ensure the canvas stream has video tracks
            if (outputStream.getVideoTracks().length === 0) {
                throw new Error('Canvas stream has no video tracks');
            }
            
            // CRITICAL FIX: Add audio tracks from source stream to canvas stream
            const audioTracks = sourceStream.getAudioTracks();
            console.log(`🔊 Adding ${audioTracks.length} tab audio tracks from source to canvas stream`);
            audioTracks.forEach(audioTrack => {
                outputStream.addTrack(audioTrack);
                console.log(`🎵 Added tab audio track: ${audioTrack.label || 'unknown'}, enabled: ${audioTrack.enabled}`);
            });

            // NEW: Add microphone support to iframe recording
            try {
                const micStream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true,
                        channelCount: 1,
                        sampleRate: 48000
                    }
                });
                
                const micTracks = micStream.getAudioTracks();
                console.log(`🎤 Adding ${micTracks.length} microphone tracks to iframe recording`);
                micTracks.forEach(micTrack => {
                    outputStream.addTrack(micTrack);
                    console.log(`🎙️ Added microphone track: ${micTrack.label || 'microphone'}`);
                });
                
                // Store for cleanup
                this.microphoneStream = micStream;
                
            } catch (micError) {
                console.warn('⚠️ Could not add microphone to iframe recording:', micError.message);
                console.log('📹 Proceeding with tab audio only');
            }
            
            // ADDITIONAL FIX: Verify the stream track is active and force first frame
            const videoTrack = outputStream.getVideoTracks()[0];
            if (!videoTrack || videoTrack.readyState !== 'live') {
                throw new Error('Canvas video track is not live');
            }
            
            // Force immediate canvas update to prime the stream
            setTimeout(() => {
                const testRect = this.selectedIframe ? this.selectedIframe.getBoundingClientRect() : this.initialIframeRect;
                const testSourceX = Math.max(0, testRect.left * scaleX);
                const testSourceY = Math.max(0, testRect.top * scaleY);
                const testSourceWidth = Math.min(sourceVideo.videoWidth - testSourceX, testRect.width * scaleX);
                const testSourceHeight = Math.min(sourceVideo.videoHeight - testSourceY, testRect.height * scaleY);
                
                ctx.fillStyle = '#000000';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                
                if (testSourceWidth > 0 && testSourceHeight > 0) {
                    ctx.drawImage(
                        sourceVideo,
                        testSourceX, testSourceY, testSourceWidth, testSourceHeight,
                        0, 0, canvas.width, canvas.height
                    );
                }
                
                console.log('🎨 Canvas stream primed with test frame');
            }, 100);
            
            console.log(`🎬 Combined stream tracks: ${outputStream.getVideoTracks().length} video, ${outputStream.getAudioTracks().length} audio (tab + microphone)`);
            
            // Process frames continuously with error handling and frame rate tracking
            let frameCount = 0;
            let lastFrameTime = Date.now();
            let processingActive = true; // Independent flag for frame processing
            
            const processFrame = () => {
                if (processingActive && sourceVideo.videoWidth > 0 && sourceVideo.videoHeight > 0) {
                    try {
                        // Update iframe position to compensate for layout changes
                        const currentRect = this.selectedIframe ? this.selectedIframe.getBoundingClientRect() : this.initialIframeRect;
                        
                        // Recalculate source coordinates based on current iframe position
                        const sourceX = Math.max(0, currentRect.left * scaleX);
                        const sourceY = Math.max(0, currentRect.top * scaleY);
                        const sourceWidth = Math.min(sourceVideo.videoWidth - sourceX, currentRect.width * scaleX);
                        const sourceHeight = Math.min(sourceVideo.videoHeight - sourceY, currentRect.height * scaleY);
                        
                        // Clear canvas with black background
                        ctx.fillStyle = '#000000';
                        ctx.fillRect(0, 0, canvas.width, canvas.height);
                        
                        // Draw the cropped iframe area from source video
                        if (sourceWidth > 0 && sourceHeight > 0) {
                            ctx.drawImage(
                                sourceVideo,
                                sourceX, sourceY, sourceWidth, sourceHeight, // Source area (crop)
                                0, 0, canvas.width, canvas.height // Destination (full canvas)
                            );
                        }
                        
                        frameCount++;
                        const currentTime = Date.now();
                        
                        // Log frame rate every 30 frames
                        if (frameCount % 30 === 0) {
                            const fps = 30000 / (currentTime - lastFrameTime);
                            console.log(`🎞️ Processed ${frameCount} frames, FPS: ${fps.toFixed(1)}`);
                            lastFrameTime = currentTime;
                        }
                        
                    } catch (error) {
                        console.warn('Frame processing error:', error.message);
                    }
                    
                    requestAnimationFrame(processFrame);
                }
            };
            
            // Start processing frames immediately
            processFrame();
            
            // Store cleanup function to stop frame processing
            this.stopFrameProcessing = () => {
                processingActive = false;
                console.log('🛑 Frame processing stopped');
            };
            
            // Keep reference to source stream for cleanup
            this.originalStream = sourceStream;
            
            // Add a test to ensure the stream is working
            const testTrack = outputStream.getVideoTracks()[0];
            if (testTrack && testTrack.readyState === 'live') {
                console.log('✅ Canvas stream is live and ready for recording');
            } else {
                console.warn('⚠️ Canvas stream may not be ready');
            }
            
            console.log('✅ Masked stream created - recording iframe content only');
            
            return outputStream;
            
        } catch (error) {
            console.error('❌ Failed to create masked stream:', error);
            // Return original stream as fallback
            return sourceStream;
        }
    }
    
    createRecordingOverlay(rect) {
        // Recording overlay disabled - no visual interference with iframe content
        // Instead, create floating control panel for recording controls
        this.createRecordingControls();
        console.log('📍 Recording area defined (floating controls shown)');
        return;
    }
    
    createRecordingControls() {
        // Remove any existing control panel
        if (this.recordingControls) {
            this.recordingControls.remove();
        }
        
        // Create floating control panel with enhanced design (same as fullscreen recording)
        this.recordingControls = document.createElement('div');
        this.recordingControls.id = 'iframe-recording-controls';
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
                <span class="recording-timer" id="iframe-recording-timer">00:00</span>
                <button id="iframe-pause-btn" class="recording-control-btn pause-btn recording-active" title="Pause/Resume (P)">
                    <svg class="control-svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <rect class="pause-bar" x="6" y="4" width="4" height="16" rx="1" fill="white"/>
                        <rect class="pause-bar" x="14" y="4" width="4" height="16" rx="1" fill="white"/>
                    </svg>
                </button>
                <button id="iframe-stop-btn" class="recording-control-btn stop-btn recording-active" title="Stop Recording (O)">
                    <svg class="control-svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <rect class="stop-square" x="5" y="5" width="14" height="14" rx="2" fill="white"/>
                    </svg>
                </button>
            </div>
        `;
        
        document.body.appendChild(this.recordingControls);
        
        // Setup drag functionality (same as fullscreen recording)
        this.setupIframeControlsDrag();
        
        // Add event listeners
        const pauseBtn = document.getElementById('iframe-pause-btn');
        const stopBtn = document.getElementById('iframe-stop-btn');
        
        if (pauseBtn) {
            pauseBtn.addEventListener('click', (e) => {
                console.log('🔵 Pause button clicked!');
                e.preventDefault();
                e.stopPropagation();
                this.toggleRecordingPause();
            });
        } else {
            console.warn('❌ Pause button not found!');
        }
        
        if (stopBtn) {
            stopBtn.addEventListener('click', (e) => {
                console.log('🔴 Stop button clicked!');
                e.preventDefault();
                e.stopPropagation();
                this.forceStopRecording(); // Use forceStopRecording to match O key
            });
        } else {
            console.warn('❌ Stop button not found!');
        }
        
        // Add recording state class to panel
        const controlPanel = this.recordingControls.querySelector('.recording-control-panel');
        if (controlPanel) {
            controlPanel.classList.add('is-recording');
        }
        
        // Start timer now that floating controls exist
        this.startTimer();
    }
    
    /**
     * Setup drag functionality for iframe recording controls (same as fullscreen)
     * Constrains to keep 95% visible on screen
     */
    setupIframeControlsDrag() {
        const panel = this.recordingControls.querySelector('.recording-control-panel');
        const dragHandle = this.recordingControls.querySelector('.drag-handle');
        
        if (!panel || !dragHandle) return;
        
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
            
            // Constrain to keep at least 95% visible on screen
            const rect = panel.getBoundingClientRect();
            const panelWidth = rect.width;
            const panelHeight = rect.height;
            const screenWidth = window.innerWidth;
            const screenHeight = window.innerHeight;
            
            // Max 5% can go off-screen
            const maxOffsetX = panelWidth * 0.05;
            const maxOffsetY = panelHeight * 0.05;
            
            newX = Math.max(-maxOffsetX, Math.min(newX, screenWidth - panelWidth + maxOffsetX));
            newY = Math.max(-maxOffsetY, Math.min(newY, screenHeight - panelHeight + maxOffsetY));
            
            // Apply constrained position
            panel.style.left = newX + 'px';
            panel.style.top = newY + 'px';
            panel.style.right = 'auto';
            panel.style.bottom = 'auto';
        };
        
        const endDrag = () => {
            if (!isDragging) return;
            isDragging = false;
            panel.style.transition = '';
            panel.classList.remove('dragging');
        };
        
        // Mouse events
        dragHandle.addEventListener('mousedown', startDrag);
        document.addEventListener('mousemove', drag);
        document.addEventListener('mouseup', endDrag);
        
        // Touch events for mobile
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
    
    removeRecordingOverlay() {
        // Remove both old overlay (if any) and new controls
        if (this.recordingOverlay) {
            this.recordingOverlay.remove();
            this.recordingOverlay = null;
        }
        this.removeRecordingControls();
    }
    
    // New method that handles audio configuration
    async createMaskedStreamWithConfig(sourceStream, iframeRect, audioConfig) {
        try {
            // Create canvas for processing with optimized context
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d', { 
                willReadFrequently: true,
                alpha: false
            });
            
            // Get first video track to determine dimensions
            const videoTrack = sourceStream.getVideoTracks()[0];
            if (!videoTrack) {
                throw new Error('No video track found in source stream');
            }
            
            // Calculate canvas dimensions based on iframe size
            const scaleX = iframeRect.width;
            const scaleY = iframeRect.height;
            canvas.width = Math.ceil(scaleX);
            canvas.height = Math.ceil(scaleY);
            
            console.log(`🎨 Canvas setup: ${canvas.width}x${canvas.height} for iframe ${iframeRect.width}x${iframeRect.height}`);
            
            // Create video element to read from source stream
            const sourceVideo = document.createElement('video');
            sourceVideo.srcObject = sourceStream;
            sourceVideo.muted = true;
            sourceVideo.play();
            
            // Wait for video to be ready and get actual dimensions
            await new Promise((resolve) => {
                const checkVideo = () => {
                    if (sourceVideo.videoWidth > 0 && sourceVideo.videoHeight > 0) {
                        console.log(`📹 Source video: ${sourceVideo.videoWidth}x${sourceVideo.videoHeight}`);
                        
                        // Calculate scale factors for cropping
                        const scaleX = sourceVideo.videoWidth / window.innerWidth;
                        const scaleY = sourceVideo.videoHeight / window.innerHeight;
                        console.log(`🔍 Scale factors: X=${scaleX}, Y=${scaleY}`);
                        
                        // Update canvas to match iframe aspect ratio
                        canvas.width = Math.ceil(iframeRect.width);
                        canvas.height = Math.ceil(iframeRect.height);
                        
                        // Initial frame to establish stream
                        const sourceX = Math.max(0, iframeRect.left * scaleX);
                        const sourceY = Math.max(0, iframeRect.top * scaleY);
                        const sourceWidth = Math.min(sourceVideo.videoWidth - sourceX, iframeRect.width * scaleX);
                        const sourceHeight = Math.min(sourceVideo.videoHeight - sourceY, iframeRect.height * scaleY);
                        
                        ctx.drawImage(
                            sourceVideo,
                            sourceX, sourceY, sourceWidth, sourceHeight,
                            0, 0, canvas.width, canvas.height
                        );
                        
                        console.log('✅ Canvas initialized with first frame');
                        resolve();
                    } else {
                        setTimeout(checkVideo, 100);
                    }
                };
                checkVideo();
            });
            
            // Create output stream from canvas
            const outputStream = canvas.captureStream(60);
            
            if (outputStream.getVideoTracks().length === 0) {
                throw new Error('Canvas stream has no video tracks');
            }
            
            // Handle audio tracks based on configuration
            if (audioConfig.includeTabAudio) {
                const audioTracks = sourceStream.getAudioTracks();
                console.log(`🔊 Adding ${audioTracks.length} tab audio tracks from source to canvas stream`);
                audioTracks.forEach(audioTrack => {
                    outputStream.addTrack(audioTrack);
                    console.log(`🎵 Added tab audio track: ${audioTrack.label || 'unknown'}, enabled: ${audioTrack.enabled}`);
                });
            } else {
                console.log('🔇 Tab audio disabled by user configuration');
            }

            // Handle microphone based on configuration
            if (audioConfig.includeMicrophone) {
                try {
                    let micStream = null;
                    
                    // First try to reuse camera microphone stream if available
                    if (this.app.cameraManager && this.app.cameraManager.mediaStream) {
                        const cameraAudioTracks = this.app.cameraManager.mediaStream.getAudioTracks();
                        if (cameraAudioTracks.length > 0 && cameraAudioTracks[0].enabled) {
                            console.log('🎥 Reusing camera microphone stream for iframe recording');
                            
                            // Clone the camera audio track to avoid conflicts
                            const clonedTrack = cameraAudioTracks[0].clone();
                            
                            // Check and potentially boost microphone track volume
                            try {
                                const audioContext = new AudioContext();
                                const micSource = audioContext.createMediaStreamSource(new MediaStream([clonedTrack]));
                                const gainNode = audioContext.createGain();
                                
                                // Boost microphone gain by 5x (increase from 2x)
                                gainNode.gain.value = 5.0;
                                console.log('🎚️ Applied 5x gain boost to microphone track');
                                
                                micSource.connect(gainNode);
                                const destination = audioContext.createMediaStreamDestination();
                                gainNode.connect(destination);
                                
                                const boostedTrack = destination.stream.getAudioTracks()[0];
                                outputStream.addTrack(boostedTrack);
                                console.log(`🎙️ Added boosted camera microphone track: ${clonedTrack.label || 'camera microphone'}`);
                                
                                // Store for cleanup
                                this.microphoneStream = new MediaStream([boostedTrack]);
                                this.microphoneAudioContext = audioContext;
                                
                            } catch (audioError) {
                                console.warn('⚠️ Could not apply microphone gain boost:', audioError.message);
                                console.log('📻 Using original microphone track without boost');
                                
                                // Fallback to original track
                                outputStream.addTrack(clonedTrack);
                                console.log(`🎙️ Added camera microphone track: ${clonedTrack.label || 'camera microphone'}`);
                                this.microphoneStream = new MediaStream([clonedTrack]);
                            }
                        } else {
                            console.log('📹 Camera audio tracks not available, requesting new microphone stream');
                            throw new Error('Camera microphone not available');
                        }
                    } else {
                        console.log('📷 No camera stream available, requesting new microphone stream');
                        throw new Error('No camera stream');
                    }
                } catch (cameraError) {
                    // Fallback to new microphone stream if camera audio isn't available
                    try {
                        console.log('🎤 Requesting new microphone stream as fallback');
                        
                        // Check if voice recorder is active and using microphone
                        if (this.app.voiceRecorderManager && this.app.voiceRecorderManager.isRecording) {
                            console.log('🎤 Voice recorder is active - attempting to share microphone access');
                            // Try to share microphone access instead of blocking
                        }
                        
                        const micStream = await navigator.mediaDevices.getUserMedia({
                            audio: {
                                echoCancellation: true,
                                noiseSuppression: true,
                                autoGainControl: true,
                                channelCount: 1,
                                sampleRate: 48000
                            }
                        });
                        
                        const micTracks = micStream.getAudioTracks();
                        console.log(`🎤 Adding ${micTracks.length} microphone tracks to iframe recording`);
                        micTracks.forEach(micTrack => {
                            outputStream.addTrack(micTrack);
                            console.log(`🎙️ Added microphone track: ${micTrack.label || 'microphone'}`);
                        });
                        
                        // Store for cleanup
                        this.microphoneStream = micStream;
                    
                    } catch (micError) {
                        console.warn('⚠️ Could not add microphone to iframe recording:', micError.message);
                        if (micError.name === 'NotAllowedError') {
                            console.log('🚫 Microphone permission denied');
                        } else if (micError.name === 'NotReadableError' || micError.name === 'TrackStartError') {
                            console.log('🎙️ Microphone might be in use by another application');
                            if (this.app.voiceRecorderManager && this.app.voiceRecorderManager.isRecording) {
                                console.log('📱 Voice recorder is active - this may be the cause of microphone conflict');
                            }
                        }
                        console.log('📹 Proceeding with tab audio only');
                    }
                }
            } else {
                console.log('🎤 Microphone disabled by user configuration');
            }
            
            // Verify the stream track is active
            const videoTrack2 = outputStream.getVideoTracks()[0];
            if (!videoTrack2 || videoTrack2.readyState !== 'live') {
                throw new Error('Canvas video track is not live');
            }
            
            // Prime the stream with a test frame
            setTimeout(() => {
                if (sourceVideo.videoWidth > 0) {
                    const sourceX = Math.max(0, iframeRect.left * (sourceVideo.videoWidth / window.innerWidth));
                    const sourceY = Math.max(0, iframeRect.top * (sourceVideo.videoHeight / window.innerHeight));
                    const sourceWidth = Math.min(sourceVideo.videoWidth - sourceX, iframeRect.width * (sourceVideo.videoWidth / window.innerWidth));
                    const sourceHeight = Math.min(sourceVideo.videoHeight - sourceY, iframeRect.height * (sourceVideo.videoHeight / window.innerHeight));
                    
                    ctx.drawImage(
                        sourceVideo,
                        sourceX, sourceY, sourceWidth, sourceHeight,
                        0, 0, canvas.width, canvas.height
                    );
                }
                
                console.log('🎨 Canvas stream primed with test frame');
            }, 100);
            
            console.log(`🎬 Combined stream tracks: ${outputStream.getVideoTracks().length} video, ${outputStream.getAudioTracks().length} audio (configured)`)
            
            // Process frames continuously
            let frameCount = 0;
            let lastFrameTime = Date.now();
            let processingActive = true;
            
            const processFrame = () => {
                if (processingActive && sourceVideo.videoWidth > 0 && sourceVideo.videoHeight > 0) {
                    try {
                        const currentRect = this.selectedIframe ? this.selectedIframe.getBoundingClientRect() : iframeRect;
                        
                        const scaleX = sourceVideo.videoWidth / window.innerWidth;
                        const scaleY = sourceVideo.videoHeight / window.innerHeight;
                        
                        const sourceX = Math.max(0, currentRect.left * scaleX);
                        const sourceY = Math.max(0, currentRect.top * scaleY);
                        const sourceWidth = Math.min(sourceVideo.videoWidth - sourceX, currentRect.width * scaleX);
                        const sourceHeight = Math.min(sourceVideo.videoHeight - sourceY, currentRect.height * scaleY);
                        
                        ctx.drawImage(
                            sourceVideo,
                            sourceX, sourceY, sourceWidth, sourceHeight,
                            0, 0, canvas.width, canvas.height
                        );
                        
                        frameCount++;
                        
                        // Log frame rate every 30 frames
                        if (frameCount % 30 === 0) {
                            const now = Date.now();
                            const fps = (30 / (now - lastFrameTime) * 1000).toFixed(1);
                            console.log(`🎞️ Processed ${frameCount} frames, FPS: ${fps}`);
                            lastFrameTime = now;
                        }
                    } catch (error) {
                        console.warn('Frame processing error:', error);
                    }
                }
                
                if (processingActive) {
                    requestAnimationFrame(processFrame);
                }
            };
            
            // Start frame processing
            processFrame();
            
            // Store cleanup function
            this.stopFrameProcessing = () => {
                processingActive = false;
                console.log('🛑 Frame processing stopped');
            };
            
            // Keep reference to source stream for cleanup
            this.originalStream = sourceStream;
            
            // Test stream readiness
            const testTrack = outputStream.getVideoTracks()[0];
            if (testTrack && testTrack.readyState === 'live') {
                console.log('✅ Canvas stream is live and ready for recording');
            } else {
                console.warn('⚠️ Canvas stream may not be ready');
            }
            
            console.log('✅ Masked stream created with audio configuration - recording iframe content');
            
            return outputStream;
            
        } catch (error) {
            console.error('❌ Failed to create masked stream:', error);
            return sourceStream;
        }
    }

    async stopIframeRecording() {
        if (!this.isRecording || !this.mediaRecorder) return;
        
        // Check minimum recording duration
        if (!this.canStopRecording) {
            const elapsed = Date.now() - this.recordingStartTime;
            console.log(`⏱️ Recording too short (${elapsed}ms) - waiting for minimum duration`);
            this.updateStatus('⏱️ Recording... (minimum 1 second)', 'recording');
            
            // Wait for minimum duration then stop
            setTimeout(() => {
                this.stopIframeRecording();
            }, 1100 - elapsed);
            return;
        }
        
        // 🎯 AUTO-STOP VOICE RECORDER for synchronized recording
        if (this.voiceRecorderAutoStarted && this.app.voiceRecorderManager && this.app.voiceRecorderManager.isRecording) {
            try {
                console.log('🎤 Auto-stopping Voice Recorder to synchronize with iframe recording end...');
                await this.app.voiceRecorderManager.stopRecording();
                
                // Wait for Voice Recorder to complete processing and create Active Item
                console.log('⏳ Waiting for Voice Recorder to complete processing...');
                await new Promise(resolve => setTimeout(resolve, 500)); // Give processing time
                
                console.log('✅ Voice Recorder auto-stopped and processed - iframe + microphone recordings synchronized');
                this.voiceRecorderAutoStarted = false;
            } catch (voiceError) {
                console.warn('⚠️ Could not auto-stop Voice Recorder:', voiceError.message);
            }
        }
        
        try {
            this.updateStatus('⏹️ Stopping recording...', 'stopping');
            
            // Handle both recording and paused states
            if (this.mediaRecorder.state === 'recording' || this.mediaRecorder.state === 'paused') {
                console.log(`📊 Stopping from ${this.mediaRecorder.state} state after ${Date.now() - this.recordingStartTime}ms with ${this.recordedChunks.length} chunks`);
                this.mediaRecorder.stop();
            }
            
            this.isRecording = false;
            this.isPaused = false; // Reset pause state
            this.updateButton('ready');
            this.stopTimer();
            this.removeRecordingOverlay();
            
            // Notify main app about recording stop for display compensation
            if (this.app && typeof this.app.onRecordingStop === 'function') {
                this.app.onRecordingStop();
            }
            
        } catch (error) {
            console.error('Error stopping iframe recording:', error);
            this.resetRecording();
        }
    }
    
    toggleRecordingPause() {
        if (!this.isRecording || !this.mediaRecorder) {
            console.log('❌ No active recording to pause');
            return;
        }
        
        // Check if browser supports pause/resume
        if (typeof this.mediaRecorder.pause !== 'function' || typeof this.mediaRecorder.resume !== 'function') {
            console.warn('❌ Browser does not support MediaRecorder pause/resume');
            this.updateStatus('❌ Pause not supported in this browser', 'error');
            return;
        }
        
        try {
            const pauseBtn = document.getElementById('iframe-pause-btn');
            const statusSpan = this.recordingControls?.querySelector('.recording-status');
            const controlPanel = document.querySelector('.recording-control-panel');
            
            console.log(`🔍 Current MediaRecorder state: ${this.mediaRecorder.state}, isPaused: ${this.isPaused}`);
            
            if (this.isPaused) {
                // Resume recording
                if (this.mediaRecorder.state === 'paused') {
                    this.mediaRecorder.resume();
                    this.isPaused = false;
                    this.updateStatus('▶️ Recording resumed', 'recording');
                    this.updateButton('recording');
                    
                    // Also resume Voice Recorder if it was auto-started
                    if (this.voiceRecorderAutoStarted && this.app.voiceRecorder) {
                        console.log('▶️ Resuming synchronized Voice Recorder');
                        this.app.voiceRecorder.resumeRecording();
                    }
                    
                    // Update control panel with SVG icon
                    if (pauseBtn) {
                        pauseBtn.innerHTML = `<svg class="control-svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                            <rect class="pause-bar" x="6" y="4" width="4" height="16" rx="1" fill="white"/>
                            <rect class="pause-bar" x="14" y="4" width="4" height="16" rx="1" fill="white"/>
                        </svg>`;
                        pauseBtn.title = 'Pause Recording (P)';
                        pauseBtn.classList.remove('is-paused');
                        pauseBtn.classList.add('recording-active');
                    }
                    if (statusSpan) statusSpan.textContent = '🎬 Recording...';
                    
                    // Update floating controls state
                    if (controlPanel) {
                        controlPanel.classList.remove('paused', 'is-paused');
                        controlPanel.classList.add('is-recording');
                    }
                    
                    console.log('▶️ Recording resumed - new state:', this.mediaRecorder.state);
                } else {
                    console.warn(`⚠️ Cannot resume - MediaRecorder state is ${this.mediaRecorder.state}, expected 'paused'`);
                }
            } else {
                // Pause recording
                if (this.mediaRecorder.state === 'recording') {
                    this.mediaRecorder.pause();
                    this.isPaused = true;
                    this.updateStatus('⏸️ Recording paused (P to resume)', 'paused');
                    this.updateButton('paused');
                    
                    // Also pause Voice Recorder if it was auto-started
                    if (this.voiceRecorderAutoStarted && this.app.voiceRecorder) {
                        console.log('⏸️ Pausing synchronized Voice Recorder');
                        this.app.voiceRecorder.pauseRecording();
                    }
                    
                    // Update control panel with play icon SVG
                    if (pauseBtn) {
                        pauseBtn.innerHTML = `<svg class="control-svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                            <path d="M8 5v14l11-7z" fill="white"/>
                        </svg>`;
                        pauseBtn.title = 'Resume Recording (P)';
                        pauseBtn.classList.add('is-paused');
                        pauseBtn.classList.remove('recording-active');
                    }
                    if (statusSpan) statusSpan.textContent = '⏸️ Paused';
                    
                    // Update floating controls state
                    if (controlPanel) {
                        controlPanel.classList.add('paused', 'is-paused');
                        controlPanel.classList.remove('is-recording');
                    }
                    
                    console.log('⏸️ Recording paused - new state:', this.mediaRecorder.state);
                } else {
                    console.warn(`⚠️ Cannot pause - MediaRecorder state is ${this.mediaRecorder.state}, expected 'recording'`);
                }
            }
        } catch (error) {
            console.error('❌ Error toggling recording pause:', error);
            this.updateStatus(`❌ Pause error: ${error.message}`, 'error');
        }
    }
    
    saveIframeRecording() {
        const totalSize = this.getTotalRecordedSize();
        
        if (this.recordedChunks.length === 0 || totalSize === 0) {
            console.warn('❌ No recording data to save');
            this.updateStatus('❌ No recording data collected', 'error');
            return;
        }
        
        const { blob, mimeType, extension } = createRecordingResult({
            chunks: this.recordedChunks,
            mediaRecorder: this.mediaRecorder,
            chosenMimeType: this.recordingSession?.chosenMimeType,
        });
        const url = URL.createObjectURL(blob);
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `iframe-recording-${timestamp}.${extension}`;

        // Store the video data for replay functionality
        this.currentRecordingData = {
            type: mimeType,
            data: url,
            name: filename,
            size: blob.size,
            blob: blob,
            isVideo: true,
            timestamp: timestamp
        };
        
        // Auto-add to Active Items without displaying (keep iframe state)
        this.addToActiveItemsOnly();
        
        // Store filename for manual saving
        this.currentFilename = filename;
        
        const sizeMB = (blob.size / (1024 * 1024)).toFixed(2);
        this.updateStatus(`✅ Recording complete (${sizeMB}MB) - Click 💾 to save or × to close`, 'completed');
        
        console.log(`🎬 Recording completed: ${filename} (${sizeMB}MB) - Ready for manual save`);
        console.log(`📋 Added to Active Items - iframe remains unchanged for continuing work`);
    }
    
    addToActiveItemsOnly() {
        if (!this.currentRecordingData) return;
        
        // Add to Active Display system without auto-displaying video
        if (this.app.uiManager && this.app.uiManager.addActiveItem) {
            // Check if there's already an iframe recording in Active Display
            const activeItems = this.app.uiManager.activeItems || [];
            const existingRecording = activeItems.find(item => item.type === 'iframe-recording');
            
            if (existingRecording) {
                // Remove existing recording to prevent duplicates
                this.app.uiManager.removeActiveItem(existingRecording.id);
                console.log('🔄 Replaced existing iframe recording in Active Display');
            }
            
            // Create a simple preview element for Active Items (not displayed in content area)
            const previewElement = document.createElement('div');
            previewElement.innerHTML = `
                <div style="padding: 10px; background: #1a1a1a; border-radius: 4px; color: #fff; text-align: center;">
                    🎬 ${this.recordingMode} Recording<br>
                    <small>${(this.currentRecordingData.size / (1024 * 1024)).toFixed(2)} MB</small><br>
                    <small>Click to play</small>
                </div>
            `;
            
            // Get the original URL that was being recorded
            const originalUrl = this.getOriginalIframeUrl();
            
            const activeItemData = {
                source: this.currentRecordingData,
                width: 800,
                height: 600,
                displayTime: 0, // Persistent until manually removed
                recordingMode: this.recordingMode,
                originalUrl: originalUrl // Store the original URL for restoration
            };
            
            const activeItemId = this.app.uiManager.addActiveItem(
                'iframe-recording', 
                `${this.recordingMode} Recording`, 
                previewElement, // Use preview instead of full video
                activeItemData
            );
            
            // Add replay functionality when clicked
            this.addReplayToActiveDisplay(activeItemId);
            
            console.log(`📋 Added iframe recording to Active Items (ID: ${activeItemId}) without auto-display`);
        }
    }
    
    saveCurrentRecording() {
        if (!this.currentRecordingData || !this.currentFilename) {
            console.warn('No recording data available to save');
            return;
        }
        
        // Trigger download
        const a = document.createElement('a');
        a.href = this.currentRecordingData.data;
        a.download = this.currentFilename;
        a.click();
        
        const sizeMB = (this.currentRecordingData.blob.size / (1024 * 1024)).toFixed(2);
        this.updateStatus(`💾 File saved: ${this.currentFilename} (${sizeMB}MB)`, 'completed');
        
        console.log(`💾 Iframe recording saved: ${this.currentFilename} (${sizeMB}MB)`);
    }
    
    saveAndClosePlayer() {
        // Save the recording first
        this.saveCurrentRecording();
        
        // Small delay to ensure save completes, then close
        setTimeout(() => {
            this.closeVideoPlayer();
            
            // Remove from Active Display to prevent duplication
            if (this.app.uiManager) {
                const activeItems = this.app.uiManager.activeItems || [];
                const iframeRecordingItem = activeItems.find(item => item.type === 'iframe-recording');
                if (iframeRecordingItem) {
                    this.app.uiManager.removeActiveItem(iframeRecordingItem.id);
                    console.log('�️ Removed iframe recording from Active Display after save & close');
                }
            }
            
            console.log('�💾× Recording saved and player closed');
        }, 150);
    }
    
    // Force close all media player overlays - improved method
    forceCloseMediaPlayer() {
        console.log('🔥 Force closing all media player overlays...');
        console.log('🔍 Current overlays found:', document.querySelectorAll('.media-player-overlay').length);
        
        // Remove all existing media player overlays
        const overlays = document.querySelectorAll('.media-player-overlay');
        let closedCount = 0;
        
        overlays.forEach((overlay, index) => {
            try {
                if (overlay.parentNode) {
                    overlay.remove();
                    closedCount++;
                    console.log(`✅ Media player overlay ${index + 1} removed successfully`);
                }
            } catch (error) {
                console.error(`❌ Error removing overlay ${index + 1}:`, error);
            }
        });
        
        // Also clean up any stray overlays by z-index or position
        const allElements = document.querySelectorAll('*');
        allElements.forEach(el => {
            const style = window.getComputedStyle(el);
            const zIndex = parseInt(style.zIndex) || 0;
            const position = style.position;
            
            // Look for any fixed/absolute positioned elements with high z-index that might be overlays
            if ((zIndex >= 25000 || zIndex >= 30000) && 
                (position === 'fixed' || position === 'absolute') &&
                (el.classList.contains('media-player-overlay') || 
                 el.innerHTML.includes('video') || 
                 el.querySelector('video'))) {
                try {
                    el.remove();
                    closedCount++;
                    console.log(`🧹 Cleaned up stray overlay (z-index: ${zIndex})`);
                } catch (error) {
                    console.error('❌ Error cleaning up stray overlay:', error);
                }
            }
        });
        
        console.log(`🎯 Force close complete - ${closedCount} overlays removed`);
        
        // Small delay to ensure DOM cleanup
        setTimeout(() => {
            console.log('✅ Media player force close completed');
        }, 100);
        
        // Make global function available for debugging
        window.forceCloseVideoPlayer = () => this.forceCloseMediaPlayer();
    }
    
    displayRecordedVideo() {
        if (!this.currentRecordingData) return;
        
        const contentArea = document.querySelector('.content-area');
        if (!contentArea) return;

        console.log('🎬 Creating video overlay - preventing auto-cleanup...');

        // Clean up any existing overlays to prevent conflicts (but preserve this one)
        const existingVideoOverlay = document.querySelector('.video-overlay-container');
        const existingSyncOverlay = document.querySelector('.sync-playback-overlay');
        
        if (existingVideoOverlay && !existingVideoOverlay.dataset.protected) {
            console.log('🧹 Cleaning up existing video overlay...');
            existingVideoOverlay.remove();
        }
        if (existingSyncOverlay) {
            console.log('🧹 Cleaning up existing sync overlay...');
            existingSyncOverlay.remove();
        }

        // DON'T clear content area - play OVER iframe content
        // Save current content reference (but don't clear it)
        this.saveCurrentContent(contentArea);

        // Create overlay video player that shows OVER iframe content
        console.log('📹 Creating overlay video player...');        // Create overlay container that floats over iframe
        const videoContainer = document.createElement('div');
        videoContainer.className = 'video-overlay-container';
        videoContainer.dataset.protected = 'true'; // Protect from auto-cleanup
        videoContainer.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 80%;
            max-width: 800px;
            background: rgba(0, 0, 0, 0.95);
            border-radius: 12px;
            padding: 20px;
            z-index: 25000;
            box-shadow: 0 20px 40px rgba(0, 0, 0, 0.8);
            text-align: center;
        `;
        
        // Create video element
        const video = document.createElement('video');
        video.src = this.currentRecordingData.data;
        video.controls = true;
        video.autoplay = false;
        video.muted = false;
        video.style.cssText = 'width: 100%; height: auto; display: block; border-radius: 8px;';
        video.id = 'video-overlay-element';
        
        // Create stop button
        const stopBtn = document.createElement('button');
        stopBtn.textContent = '⏹️ Stop';
        stopBtn.className = 'video-stop-btn';
        stopBtn.style.cssText = `
            background: #ffc107;
            color: black;
            border: none;
            padding: 10px 20px;
            margin: 5px;
            border-radius: 5px;
            cursor: pointer;
            font-size: 14px;
            font-weight: bold;
        `;
        
        stopBtn.addEventListener('click', () => {
            video.pause();
            video.currentTime = 0;
            console.log('⏹️ Video playback stopped');
        });
        
        // Create close button (separate from stop)
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕ Close';
        closeBtn.className = 'video-close-btn';
        closeBtn.style.cssText = `
            background: #dc3545;
            color: white;
            border: none;
            padding: 10px 20px;
            margin: 5px;
            border-radius: 5px;
            cursor: pointer;
            font-size: 14px;
            font-weight: bold;
        `;
        
        closeBtn.addEventListener('click', () => {
            console.log('✕ Video player closed by user');
            // Remove overlay - iframe content stays intact
            videoContainer.remove();
        });
        // Auto-close when video ends (only if not manually closed)
        video.addEventListener('ended', () => {
            if (document.body.contains(videoContainer)) {
                console.log('🎬 Video playback ended - auto-closing in 3 seconds...');
                setTimeout(() => {
                    if (document.body.contains(videoContainer)) {
                        videoContainer.remove();
                        console.log('🎬 Video overlay auto-removed after playback ended');
                    }
                }, 3000);
            }
        });
        
        // Add video and both buttons to container
        videoContainer.appendChild(video);
        videoContainer.appendChild(stopBtn);
        videoContainer.appendChild(closeBtn);
        
        // Add overlay to document body (not content area) so it floats over everything
        document.body.appendChild(videoContainer);
        
        console.log('✅ Overlay video player created successfully');
        
        // Add extra protection - prevent immediate removal
        setTimeout(() => {
            if (document.body.contains(videoContainer)) {
                console.log('🛡️ Video overlay protected and stable');
            } else {
                console.warn('⚠️ Video overlay was removed unexpectedly - this should not happen');
            }
        }, 100);
    }
    
    // Save current iframe content
    saveCurrentContent(contentArea) {
        this.savedContent = contentArea.innerHTML;
    }
    
    // Restore iframe content
    restoreContent(contentArea) {
        if (this.savedContent) {
            contentArea.innerHTML = this.savedContent;
        }
    }
    
    closeVideoPlayer() {
        const contentArea = document.querySelector('.content-area');
        if (!contentArea) return;
        
        // Check if there's a media player overlay currently displayed
        const videoOverlay = contentArea.querySelector('.media-player-overlay');
        if (!videoOverlay) {
            // Also check for legacy container for backwards compatibility
            const videoContainer = contentArea.querySelector('.iframe-recording-container');
            if (!videoContainer) return; // Already closed or no video player
        }
        
        // Remove the overlay (which automatically cleans up event listeners)
        if (videoOverlay) {
            videoOverlay.remove();
            console.log('🔲 Media player overlay closed');
        }
        
        // Clean up reference
        if (this.currentVideoOverlay) {
            this.currentVideoOverlay = null;
        }
        
        // Legacy cleanup for old video containers
        const videoContainer = contentArea.querySelector('.iframe-recording-container');
        if (videoContainer) {
            videoContainer.remove();
            console.log('🔲 Legacy video player closed');
            
            // Restore previous content if available
            this.restorePreviousContent();
        }
    }
    
    saveCurrentContent(contentArea) {
        // Clean up any existing resize handler
        if (this.currentResizeHandler) {
            window.removeEventListener('resize', this.currentResizeHandler);
            this.currentResizeHandler = null;
        }
        
        // Save the current iframe content before displaying video
        const existingIframe = contentArea.querySelector('iframe');
        if (existingIframe && existingIframe.src) {
            this.savedIframeContent = {
                src: existingIframe.src,
                element: existingIframe.cloneNode(true)
            };
            console.log('💾 Saved current iframe content:', existingIframe.src);
        } else {
            // Save any other content that might be in the content area
            this.savedContent = contentArea.innerHTML;
            console.log('💾 Saved current content area HTML');
        }
    }
    
    restorePreviousContent() {
        const contentArea = document.querySelector('.content-area');
        if (!contentArea) return;
        
        // Try to restore saved iframe content first
        if (this.savedIframeContent) {
            console.log('🔄 Restoring saved iframe content:', this.savedIframeContent.src);
            contentArea.innerHTML = '';
            
            // Restore the iframe with dynamic height that adjusts to viewport changes
            const restoredIframe = this.savedIframeContent.element;
            restoredIframe.style.width = '100%';
            restoredIframe.style.height = '100vh'; // Full viewport height
            restoredIframe.style.maxHeight = 'calc(100vh - 100px)'; // Subtract space for controls
            restoredIframe.style.minHeight = '500px';
            restoredIframe.style.border = '2px solid rgba(102, 126, 234, 0.3)';
            restoredIframe.style.borderRadius = '8px';
            restoredIframe.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.3)';
            restoredIframe.style.display = 'block';
            restoredIframe.style.margin = '0 auto';
            
            contentArea.appendChild(restoredIframe);
            
            // Add resize listener to adjust height when Chrome's sharing bar disappears
            const adjustHeight = () => {
                const currentHeight = window.innerHeight;
                restoredIframe.style.height = `${Math.max(500, currentHeight - 100)}px`;
                console.log(`📐 Adjusted iframe height to ${restoredIframe.style.height} (viewport: ${currentHeight}px)`);
            };
            
            // Adjust immediately and on window resize
            setTimeout(adjustHeight, 200); // Delay to allow sharing bar to disappear
            window.addEventListener('resize', adjustHeight);
            
            // Clean up event listener when iframe is replaced
            this.currentResizeHandler = adjustHeight;
            
            this.savedIframeContent = null; // Clear after use
            
            // Re-enable the main contentFrame for new URL loading
            this.reEnableUrlLoading();
            
            // Restore camera and audio access after closing video player
            this.restoreCameraAccess();
            
            console.log('✅ Iframe restored with dynamic height adjustment');
            return;
        }
        
        // Try to restore other saved content
        if (this.savedContent) {
            console.log('🔄 Restoring saved HTML content');
            contentArea.innerHTML = this.savedContent;
            this.savedContent = null; // Clear after use
            
            // Re-enable the main contentFrame for new URL loading
            this.reEnableUrlLoading();
            
            // Restore camera and audio access after closing video player
            this.restoreCameraAccess();
            
            return;
        }
        
        // Fallback: Clear content area and re-enable URL loading functionality
        console.log('🔄 Clearing content area and re-enabling URL loading');
        contentArea.innerHTML = '';
        this.reEnableUrlLoading();
        
        // Restore camera and audio access after closing video player
        this.restoreCameraAccess();
    }
    
    reEnableUrlLoading() {
        // Get the main app instance
        const app = window.app || this.app?.app || this.app;
        
        // Make sure the main contentFrame is available for new URL loading
        let mainContentFrame = document.getElementById('contentFrame');
        const contentArea = document.querySelector('.content-area');
        
        if (mainContentFrame && contentArea) {
            // Show the main iframe and ensure it's functional with proper full height
            mainContentFrame.style.display = 'block';
            mainContentFrame.style.width = '100%';
            mainContentFrame.style.height = 'calc(100vh - 200px)'; // Full height minus header/controls
            mainContentFrame.style.minHeight = '600px';
            mainContentFrame.style.border = '2px solid rgba(102, 126, 234, 0.3)';
            mainContentFrame.style.borderRadius = '8px';
            mainContentFrame.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.3)';
            mainContentFrame.style.margin = '0 auto';
            
            // Move it to the content area if it's not already there
            if (!contentArea.contains(mainContentFrame)) {
                contentArea.appendChild(mainContentFrame);
            }
            
            // Update the main app's reference to this iframe
            if (app && typeof app === 'object') {
                app.contentFrame = mainContentFrame;
                console.log('🔄 Updated main app contentFrame reference');
            }
            
            console.log('✅ Main contentFrame re-enabled for URL loading');
        } else if (contentArea) {
            // If no main iframe exists, create a new one
            this.createNewContentFrame();
        } else {
            console.warn('❌ Content area not found - cannot restore URL loading functionality');
        }
        
        // Force the app to refresh its UI state to recognize the restored iframe
        if (app && typeof app.refreshUIState === 'function') {
            app.refreshUIState();
        } else if (app && typeof app.showIframeContent === 'function') {
            app.showIframeContent();
        }
        
        // Additional step: make sure URL input is functional
        this.ensureUrlInputFunctionality();
    }
    
    ensureUrlInputFunctionality() {
        // Find the URL input and load button
        const urlInput = document.getElementById('urlInput');
        const loadBtn = document.getElementById('loadBtn');
        
        if (urlInput && loadBtn) {
            // Re-enable the URL input and button
            urlInput.disabled = false;
            loadBtn.disabled = false;
            urlInput.style.opacity = '1';
            loadBtn.style.opacity = '1';
            
            // Force focus on URL input to show it's ready
            setTimeout(() => {
                urlInput.focus();
                urlInput.blur(); // Then blur to show it's just been activated
            }, 100);
            
            console.log('✅ URL input functionality restored');
        } else {
            console.warn('❌ Could not find URL input elements to restore');
        }
    }
    
    createNewContentFrame() {
        const contentArea = document.querySelector('.content-area');
        if (!contentArea) return;
        
        // Remove any existing contentFrame first
        const existingFrame = document.getElementById('contentFrame');
        if (existingFrame) {
            existingFrame.remove();
        }
        
        const newIframe = document.createElement('iframe');
        newIframe.id = 'contentFrame';
        newIframe.style.width = '100%';
        newIframe.style.height = 'calc(100vh - 200px)'; // Full height minus header/controls
        newIframe.style.minHeight = '600px';
        newIframe.style.border = '2px solid rgba(102, 126, 234, 0.3)';
        newIframe.style.borderRadius = '8px';
        newIframe.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.3)';
        newIframe.style.display = 'block';
        newIframe.style.margin = '20px auto';
        
        contentArea.appendChild(newIframe);
        
        // Get the main app instance and update its reference
        const app = window.app || this.app?.app || this.app;
        if (app && typeof app === 'object') {
            // Force update the app's contentFrame reference
            app.contentFrame = newIframe;
            
            // Also update any other references the app might have cached
            if (app.elements) {
                app.elements.contentFrame = newIframe;
            }
            
            console.log('🔄 Updated main app with new contentFrame');
        }
        
        console.log('✅ Created new contentFrame for URL loading');
    }
    
    // Enhanced method to auto-close video when loading new content
    autoCloseVideoOnNewContent() {
        const contentArea = document.querySelector('.content-area');
        if (!contentArea) return;
        
        const videoContainer = contentArea.querySelector('.iframe-recording-container');
        if (videoContainer) {
            console.log('🔄 Auto-closing video player for new content');
            this.closeVideoPlayer();
        }
    }
    
    addReplayToActiveDisplay(activeItemId) {
        // Enhanced integration with Active Display panel
        setTimeout(() => {
            // Find the active items list
            const activeItemsList = document.getElementById('activeItemsList');
            if (!activeItemsList) return;
            
            // Find the specific active item for this recording
            const activeItemElements = activeItemsList.querySelectorAll('.active-item.iframe-recording-item');
            const targetItem = Array.from(activeItemElements).find(el => {
                const removeBtn = el.querySelector('.active-item-remove');
                return removeBtn && removeBtn.dataset.itemId === activeItemId;
            });
            
            if (targetItem) {
                // Add replay button to this specific item if not already present
                if (!targetItem.querySelector('.iframe-replay-btn')) {
                    const replayBtn = document.createElement('button');
                    replayBtn.className = 'iframe-replay-btn';
                    replayBtn.style.cssText = `
                        position: absolute;
                        top: 2px;
                        right: 20px;
                        background: #4CAF50;
                        color: white;
                        border: none;
                        padding: 2px 6px;
                        border-radius: 3px;
                        cursor: pointer;
                        font-size: 10px;
                        z-index: 1002;
                    `;
                    replayBtn.innerHTML = '🔄';
                    replayBtn.title = 'Replay Recording (I)';
                    replayBtn.onclick = (e) => {
                        e.stopPropagation();
                        this.replayRecording();
                    };
                    
                    targetItem.style.position = 'relative';
                    targetItem.appendChild(replayBtn);
                }
            }
            
            // Also add a global replay indicator when recording is available
            this.updateActiveDisplayReplayStatus();
        }, 200);
    }
    
    updateActiveDisplayReplayStatus() {
        // Add visual indicator that replay is available
        const activeItemsSection = document.getElementById('activeItemsSection');
        if (activeItemsSection && this.currentRecordingData) {
            const header = activeItemsSection.querySelector('h3') || activeItemsSection.querySelector('.section-title');
            if (header && !header.querySelector('.replay-available')) {
                const replayIndicator = document.createElement('span');
                replayIndicator.className = 'replay-available';
                replayIndicator.style.cssText = `
                    color: #4CAF50;
                    margin-left: 8px;
                    font-size: 12px;
                `;
                replayIndicator.innerHTML = '🎬';
                replayIndicator.title = 'Iframe recording available - press I to replay';
                header.appendChild(replayIndicator);
            }
        }
    }
    
    replayRecording() {
        if (!this.currentRecordingData) {
            console.warn('No recording data available for replay');
            return;
        }

        console.log('🔄 Playing iframe recording on explicit request');
        this.explicitReplayRequested = true;
        
        // Always create fresh video display when requested
        this.displayRecordedVideo();
    }
    
    getOriginalIframeUrl() {
        try {
            // Try to get URL from the URL input field
            const urlInput = document.getElementById('urlInput');
            if (urlInput && urlInput.value.trim()) {
                return urlInput.value.trim();
            }
            
            // Try to get URL from the contentFrame if it exists
            if (this.app && this.app.contentFrame && this.app.contentFrame.src) {
                return this.app.contentFrame.src;
            }
            
            // Try to get URL from the selected iframe that was being recorded
            if (this.selectedIframe && this.selectedIframe.src) {
                return this.selectedIframe.src;
            }
            
            console.warn('⚠️ Could not determine original iframe URL');
            return null;
        } catch (error) {
            console.error('Error getting original iframe URL:', error);
            return null;
        }
    }
    
    getTotalRecordedSize() {
        return this.recordedChunks.reduce((total, chunk) => total + (chunk.size || 0), 0);
    }
    
    cleanupRecording() {
        this.recordingSession?.cleanup();
        this.recordingSession = null;
        this.currentStream?.getTracks().forEach(track => track.stop());
        this.currentStream = null;

        // Stop frame processing if active
        if (this.stopFrameProcessing) {
            this.stopFrameProcessing();
            this.stopFrameProcessing = null;
        }
        
        // Stop all media tracks from the MediaRecorder stream
        if (this.mediaRecorder && this.mediaRecorder.stream) {
            this.mediaRecorder.stream.getTracks().forEach(track => track.stop());
        }
        
        // Stop the original source stream if we created a masked stream
        if (this.originalStream) {
            this.originalStream.getTracks().forEach(track => track.stop());
            this.originalStream = null;
        }

        // Stop microphone stream if it was added for iframe recording
        if (this.microphoneStream) {
            this.microphoneStream.getTracks().forEach(track => track.stop());
            this.microphoneStream = null;
            console.log('🎤 Microphone stream cleaned up');
        }
        
        // Clean up audio contexts
        if (this.microphoneAudioContext) {
            this.microphoneAudioContext.close();
            this.microphoneAudioContext = null;
        }

        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.selectedIframe = null;
        this.removeRecordingOverlay();
    }
    
    // Helper method to provide audio recording guidance
    showAudioGuidance() {
        const guidance = `
🔊 For AUDIO recording in iframe content:
1. When browser dialog appears, select "This Tab"
2. ✅ CHECK "Also allow tab audio" (very important!)
3. Click "Allow"

💡 Without checking "Also allow tab audio", you'll get video-only recording.
        `.trim();
        console.log(guidance);
        return guidance;
    }

    resetRecording() {
        this.isRecording = false;
        this.isPaused = false; // Reset pause state
        this.cleanupRecording();
        this.updateButton('ready');
        this.stopTimer();
        this.removeRecordingControls(); // Also remove floating controls
    }
    
    updateStatus(message, state) {
        if (this.recordingStatusText) {
            this.recordingStatusText.textContent = message;
        }
        console.log(`📊 Status: ${message}`);
    }
    
    updateButton(state) {
        if (!this.recordIframeBtn) return;
        
        const icon = this.recordIframeBtn.querySelector('.icon');
        const label = this.recordIframeBtn.querySelector('.label');
        
        if (state === 'recording') {
            icon.textContent = '⏹️';
            label.innerHTML = 'Stop Frame <span class="shortcut">(I)</span>';
            this.recordIframeBtn.classList.add('recording');
            this.recordIframeBtn.setAttribute('data-recording', 'true');
        } else if (state === 'paused') {
            icon.textContent = '⏸️';
            label.innerHTML = 'Recording Paused <span class="shortcut">(P to resume)</span>';
            this.recordIframeBtn.classList.add('recording', 'paused');
            this.recordIframeBtn.setAttribute('data-recording', 'paused');
        } else if (state === 'ready' && this.currentRecordingData) {
            // Has previous recording - show replay option
            icon.textContent = '🔄';
            label.innerHTML = 'Replay Frame <span class="shortcut">(I)</span>';
            this.recordIframeBtn.classList.remove('recording', 'paused');
            this.recordIframeBtn.setAttribute('data-recording', 'false');
        } else {
            // Default state - no recording available
            icon.textContent = '🖼️';
            label.innerHTML = 'Record Frame <span class="shortcut">(I)</span>';
            this.recordIframeBtn.classList.remove('recording', 'paused');
            this.recordIframeBtn.setAttribute('data-recording', 'false');
        }
    }
    
    disableMainRecording() {
        const recordBtn = document.getElementById('recordBtn');
        if (recordBtn) {
            recordBtn.disabled = true;
            recordBtn.style.opacity = '0.5';
            recordBtn.title = 'Disabled while iframe recording is active';
        }
    }
    
    enableMainRecording() {
        const recordBtn = document.getElementById('recordBtn');
        if (recordBtn) {
            recordBtn.disabled = false;
            recordBtn.style.opacity = '1';
            recordBtn.title = 'Start Recording (R)';
        }
    }
    
    startTimer() {
        if (this.recordingTimer) {
            this.recordingTimer.style.display = 'inline';
            this.updateTimer();
            
            this.timerInterval = setInterval(() => {
                this.updateTimer();
            }, 1000);
        }
    }
    
    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        
        if (this.recordingTimer) {
            this.recordingTimer.style.display = 'none';
            this.recordingTimer.textContent = '00:00';
        }
        
        // Reset floating controls timer
        const floatingTimer = document.querySelector('.recording-timer');
        if (floatingTimer) {
            floatingTimer.textContent = '00:00';
        }
        
        // Reset progress bar
        const progressBar = document.querySelector('.recording-progress-fill');
        const sizeDisplay = document.querySelector('.recording-size');
        if (progressBar) {
            progressBar.style.width = '0%';
            progressBar.className = 'recording-progress-fill';
        }
        if (sizeDisplay) {
            sizeDisplay.textContent = '0 MB';
        }
        
        // Remove paused state
        const controlPanel = document.querySelector('.recording-control-panel');
        if (controlPanel) {
            controlPanel.classList.remove('paused');
        }
    }
    
    updateTimer() {
        if (!this.recordingStartTime) return;
        
        const elapsed = Math.floor((Date.now() - this.recordingStartTime) / 1000);
        const minutes = Math.floor(elapsed / 60).toString().padStart(2, '0');
        const seconds = (elapsed % 60).toString().padStart(2, '0');
        const timeText = `${minutes}:${seconds}`;
        
        // Update main timer (if exists)
        if (this.recordingTimer) {
            this.recordingTimer.textContent = timeText;
        }
        
        // Update status with timer in log area
        if (this.isRecording && !this.isPaused) {
            this.updateStatus(`🔴 Recording iframe [${timeText}] (${this.recordingMode})`, 'recording');
        } else if (this.isPaused) {
            this.updateStatus(`⏸️ Paused [${timeText}] (P to resume)`, 'paused');
        }
    }
    
    updateProgressBar(elapsedSeconds) {
        const progressBar = document.querySelector('.recording-progress-fill');
        const sizeDisplay = document.querySelector('.recording-size');
        
        if (!progressBar || !sizeDisplay) return;
        
        // Calculate estimated memory usage (rough estimate based on recording quality)
        // VP8+Opus typically uses ~2-5 MB per minute depending on content
        const estimatedMBPerSecond = 0.05; // Conservative estimate
        const estimatedSizeMB = (elapsedSeconds * estimatedMBPerSecond);
        
        // Memory limits and progress
        const warningLimitMB = 500; // Warning at 500MB
        const dangerLimitMB = 800;  // Danger at 800MB
        const maxLimitMB = 1000;    // Auto-stop at 1GB
        
        // Update size display
        if (estimatedSizeMB < 1) {
            sizeDisplay.textContent = `${(estimatedSizeMB * 1024).toFixed(0)} KB`;
        } else {
            sizeDisplay.textContent = `${estimatedSizeMB.toFixed(1)} MB`;
        }
        
        // Update progress bar based on memory usage
        const progressPercent = Math.min((estimatedSizeMB / maxLimitMB) * 100, 100);
        progressBar.style.width = `${progressPercent}%`;
        
        // Update progress bar color based on memory usage
        progressBar.className = 'recording-progress-fill';
        if (estimatedSizeMB >= dangerLimitMB) {
            progressBar.classList.add('danger');
        } else if (estimatedSizeMB >= warningLimitMB) {
            progressBar.classList.add('warning');
        }
        
        // Auto-stop at memory limit
        if (estimatedSizeMB >= maxLimitMB && this.isRecording) {
            console.warn(`⚠️ Memory limit reached (${maxLimitMB}MB) - auto-stopping recording`);
            this.forceStopRecording();
        }
    }
    
    showContextMenu(event) {
        if (this.isRecording) return; // No context menu during recording
        
        // Remove existing context menu
        const existingMenu = document.querySelector('.iframe-recorder-context-menu');
        if (existingMenu) {
            existingMenu.remove();
        }
        
        const menu = document.createElement('div');
        menu.className = 'iframe-recorder-context-menu';
        menu.style.cssText = `
            position: fixed;
            top: ${event.clientY}px;
            left: ${event.clientX}px;
            background: white;
            border: 1px solid #ccc;
            border-radius: 4px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
            z-index: 10000;
            min-width: 180px;
            font-size: 14px;
        `;
        
        const menuItems = [];
        
        if (this.currentRecordingData) {
            menuItems.push({
                text: '🔄 Replay Recording',
                action: () => this.replayRecording()
            });
            menuItems.push({
                text: '💾 Re-download File',
                action: () => this.downloadCurrentRecording()
            });
            menuItems.push({
                text: '🆕 New Recording',
                action: () => this.startNewRecording()
            });
        } else {
            menuItems.push({
                text: '🖼️ Start Recording',
                action: () => this.toggleIframeRecording()
            });
        }
        
        menuItems.forEach(item => {
            const menuItem = document.createElement('div');
            menuItem.textContent = item.text;
            menuItem.style.cssText = `
                padding: 8px 12px;
                cursor: pointer;
                transition: background-color 0.2s;
            `;
            menuItem.addEventListener('mouseenter', () => {
                menuItem.style.backgroundColor = '#f0f0f0';
            });
            menuItem.addEventListener('mouseleave', () => {
                menuItem.style.backgroundColor = 'transparent';
            });
            menuItem.addEventListener('click', () => {
                item.action();
                menu.remove();
            });
            menu.appendChild(menuItem);
        });
        
        document.body.appendChild(menu);
        
        // Remove menu when clicking elsewhere
        setTimeout(() => {
            document.addEventListener('click', function removeMenu() {
                menu.remove();
                document.removeEventListener('click', removeMenu);
            });
        }, 100);
    }
    
    downloadCurrentRecording() {
        if (!this.currentRecordingData) return;
        
        const a = document.createElement('a');
        a.href = this.currentRecordingData.data;
        a.download = this.currentRecordingData.name;
        a.click();
        
        console.log(`💾 Re-downloaded: ${this.currentRecordingData.name}`);
    }
    
    async startNewRecording() {
        // Clear current recording data to force new recording
        if (this.currentRecordingData && this.currentRecordingData.data) {
            URL.revokeObjectURL(this.currentRecordingData.data);
        }
        this.currentRecordingData = null;
        
        // Update button to show record state
        this.updateButton('ready');
        
        // Start new recording
        await this.toggleIframeRecording();
    }
    
    // Show audio configuration dialog
    showAudioConfigDialog() {
        const modal = document.getElementById('audioConfigModal');
        if (!modal) {
            console.error('Audio config modal not found');
            return;
        }
        
        // Get current settings or use defaults
        const includeTabAudio = document.getElementById('includeTabAudio');
        const includeMicrophone = document.getElementById('includeMicrophone');
        
        // Set default values if not previously set
        if (includeTabAudio) includeTabAudio.checked = true;
        if (includeMicrophone) includeMicrophone.checked = true;
        
        // Show modal
        modal.style.display = 'block';
        
        // Add event listeners if not already added
        this.setupAudioConfigListeners();
    }
    
    // Setup event listeners for audio configuration dialog
    setupAudioConfigListeners() {
        // Prevent duplicate listeners
        if (this.audioConfigListenersAdded) return;
        this.audioConfigListenersAdded = true;
        
        const modal = document.getElementById('audioConfigModal');
        const startBtn = document.getElementById('startRecordingWithConfig');
        const cancelBtn = document.getElementById('audioConfigCancelBtn');
        const closeBtn = document.getElementById('audioConfigCloseBtn');
        
        // Start recording with selected configuration
        startBtn?.addEventListener('click', () => {
            const includeTabAudio = document.getElementById('includeTabAudio')?.checked;
            const includeMicrophone = document.getElementById('includeMicrophone')?.checked;
            
            console.log(`🎙️ Audio config: Tab Audio: ${includeTabAudio}, Microphone: ${includeMicrophone}`);
            
            // Store settings for recording
            this.audioConfig = {
                includeTabAudio: includeTabAudio,
                includeMicrophone: includeMicrophone
            };
            
            // Hide modal
            modal.style.display = 'none';
            
            // Start recording with configuration
            this.startRecordingWithConfig();
        });
        
        // Cancel/close handlers
        const closeModal = () => {
            modal.style.display = 'none';
        };
        
        cancelBtn?.addEventListener('click', closeModal);
        closeBtn?.addEventListener('click', closeModal);
        
        // Close on outside click
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeModal();
            }
        });
    }
    
    // Force close ONLY recorded video overlays (NOT camera overlay)
    forceCloseAllVideoOverlays() {
        console.log('🧹 Force closing recorded video overlays before recording...');
        
        // Remove ONLY recorded video player overlays (specific classes)
        document.querySelectorAll('.video-player-overlay, .video-overlay-container').forEach(overlay => {
            console.log('🗑️ Removing recorded video overlay:', overlay.className);
            try { overlay.remove(); } catch(e) { console.warn('Could not remove video overlay:', e); }
        });
        
        // Remove sync player overlays
        document.querySelectorAll('.sync-player-overlay, .sync-playback-overlay').forEach(overlay => {
            console.log('🗑️ Removing sync overlay:', overlay.className);
            try { overlay.remove(); } catch(e) { console.warn('Could not remove sync overlay:', e); }
        });
        
        // REMOVED: The dangerous floating element removal that was killing the camera!
        // Only remove elements with very specific recorded video classes
        document.querySelectorAll('[class*="video-overlay"], [class*="sync-overlay"]').forEach(element => {
            // Double-check it's NOT the camera overlay
            if (!element.className.includes('camera') && !element.className.includes('webcam')) {
                console.log('🗑️ Removing specific video overlay:', element.className);
                try { element.remove(); } catch(e) { console.warn('Could not remove specific overlay:', e); }
            }
        });
        
        console.log('✅ Recorded video overlays cleared (camera preserved)');
    }
    
    // Start recording with user configuration
    async startRecordingWithConfig() {
        try {
            // TEMPORARILY DISABLED: Force close to prevent camera disappearing
            // this.forceCloseAllVideoOverlays();
            console.log('🎥 Starting iframe recording (camera overlay preserved)');
            
            // Set transitioning flag
            this.isTransitioning = true;
            
            // Disable main recording button to prevent conflicts
            this.disableMainRecording();
            
            // Pass audio config to recording method
            // NOTE: Countdown and pause happen AFTER capture is approved
            await this.startIframeRecordingWithConfig(this.audioConfig);
            
            // Clear transitioning flag
            this.isTransitioning = false;
        } catch (error) {
            console.error('Failed to start recording with config:', error);
            this.updateStatus(`❌ ${error.message}`, 'error');
            this.isTransitioning = false;
            this.enableMainRecording();
        }
    }
    
    // Modified startIframeRecording to use configuration
    async startIframeRecordingWithConfig(audioConfig) {
        const selection = readRecordingSelection();
        try {
            // Clear any previous recording data to prevent auto-replay
            this.currentRecordingData = null;
            console.log('🧹 Cleared previous recording data');
            
            this.updateStatus('🔍 Detecting content...', 'detecting');
            
            // Step 1: Auto-detect iframe or video in content area
            const iframe = this.detectIframe();
            if (!iframe) {
                throw new Error('No content found in content area. Please load a URL or media file first.');
            }
            
            this.selectedIframe = iframe;
            const elementType = iframe.tagName.toLowerCase();
            const elementInfo = elementType === 'video' ? 
                `video (${iframe.currentSrc ? 'loaded' : 'no source'})` : 
                (iframe.src || iframe.id || 'unnamed');
            console.log(`🎯 Found ${elementType}:`, elementInfo);
            
            // Step 2: Record full tab with configured audio
            let captureStream = null;
            
            try {
                captureStream = await this.captureTabWithMaskingAndConfig(iframe, audioConfig);
                this.recordingMode = 'Iframe Cropped';
                console.log('✅ Using tab recording with iframe masking and configured audio');
                
                // Show appropriate guidance based on config
                if (audioConfig.includeTabAudio) {
                    this.showAudioGuidance();
                    this.updateStatus('📺 Select "This Tab" + ✅ CHECK "Also allow tab audio" for audio recording', 'waiting');
                } else {
                    this.updateStatus('📺 Select "This Tab" - tab audio disabled by user', 'waiting');
                }
            } catch (error) {
                console.warn('Canvas masking failed:', error.message);
                throw error;
            }
            
            // Continue with existing recording setup...
            this.currentStream = captureStream;
            
            // Rest of the recording setup from original startIframeRecording method
            const videoTracks = captureStream.getVideoTracks();
            const audioTracks = captureStream.getAudioTracks();
            
            if (videoTracks.length === 0) {
                throw new Error('Capture stream has no video tracks');
            }

            // Enhanced audio guidance for users
            if (audioTracks.length === 0) {
                console.warn('⚠️ No audio tracks detected');
                this.updateStatus('⚠️ No audio detected. Check audio configuration', 'warning');
            } else {
                console.log(`🔊 Audio tracks detected: ${audioTracks.length} track(s)`);
                this.updateStatus('✅ Audio + Video capture ready - recording iframe with sound', 'ready');
            }

            const activeTrack = videoTracks.find(track => track.readyState === 'live');
            if (!activeTrack) {
                throw new Error('No active video tracks in capture stream');
            }

            console.log(`📹 Stream verification: ${videoTracks.length} video, ${audioTracks.length} audio tracks, active: ${activeTrack ? 'YES' : 'NO'}`);

            await this.configureVideoRecorder(captureStream, selection);
            this.recordedChunks = [];

            // Continue with existing MediaRecorder setup...
            this.setupMediaRecorderEvents();
            
            // Verify stream is still active before starting
            const videoTrack = captureStream.getVideoTracks()[0];
            if (!videoTrack || videoTrack.readyState !== 'live') {
                console.error('❌ Video track not live before recording start!');
                throw new Error('Video stream is not active');
            }
            console.log('✅ Video track verified live before recording');
            
            // Start recording - request data more frequently for better reliability
            this.mediaRecorder.start(500); // Data available every 500ms
            console.log('🎬 Starting MediaRecorder in state:', this.mediaRecorder.state);

            // Mark recording as started
            this.isRecording = true;
            this.recordingStartTime = Date.now();

            // Handle pause on start if enabled (AFTER recording starts with small delay)
            if (this.pauseOnStart && this.mediaRecorder) {
                // Wait a moment to ensure recording has actually started
                await new Promise(resolve => setTimeout(resolve, 100));
                
                if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
                    console.log('⏸️ Iframe recorder: Pausing on start for setup');
                    this.mediaRecorder.pause();
                    this.isPaused = true;
                    this.updateStatus('⏸️ Recording paused - Press Space to resume', 'paused');
                }
            } else {
                // Step 6: Update UI with dynamic audio status (only if not paused)
                const audioStatus = audioTracks.length > 0 ? '+ audio' : '(no audio)';
                this.updateStatus(`🔴 Recording iframe ${audioStatus} (${this.recordingMode})`, 'recording');
                this.updateButton('recording');
            }

            console.log(`🎬 Iframe recording started - Mode: ${this.recordingMode}, Audio: ${audioTracks.length > 0 ? 'YES' : 'NO'}`);

            // 🎯 AUTO-START VOICE RECORDER for synchronized recording
            if (audioConfig.includeMicrophone && this.app.voiceRecorderManager) {
                try {
                    console.log('🎤 Auto-starting Voice Recorder for synchronized microphone capture...');
                    await this.app.voiceRecorderManager.startRecording('quick'); // Use quick mode to avoid UI interference
                    console.log('✅ Voice Recorder auto-started - iframe + microphone recording synchronized');
                    this.voiceRecorderAutoStarted = true;
                } catch (voiceError) {
                    console.warn('⚠️ Could not auto-start Voice Recorder:', voiceError.message);
                    console.log('📹 Continuing with iframe recording only');
                }
            }

        } catch (error) {
            console.error('Failed to start iframe recording:', error);
            this.updateStatus(`❌ ${error.message}`, 'error');
            this.resetRecording();
            this.enableMainRecording();
        }
    }
    
    // Helper method to setup MediaRecorder events
    setupMediaRecorderEvents() {
        // Step 4: Set up recording event handlers with comprehensive data verification
        this.mediaRecorder.ondataavailable = (event) => {
            const chunkSize = event.data ? event.data.size : 0;
            console.log(`📦 Data chunk received: ${chunkSize} bytes, type: ${event.data ? event.data.type : 'unknown'}`);
            
            if (event.data && event.data.size > 0) {
                this.recordedChunks.push(event.data);
                console.log(`💾 Total chunks: ${this.recordedChunks.length}, total size: ${this.getTotalRecordedSize()} bytes`);
            } else {
                console.warn('⚠️ Received empty or invalid data chunk');
            }
        };

        this.mediaRecorder.onstart = () => {
            console.log('▶️ MediaRecorder started successfully');
            
            // Verify data is being generated after a short delay
            setTimeout(() => {
                if (this.recordedChunks.length === 0) {
                    console.warn('⚠️ No data chunks received after 2 seconds - stream may be inactive');
                } else {
                    console.log(`✅ Data collection confirmed: ${this.recordedChunks.length} chunks`);
                }
            }, 2000);
        };

        // Rest of existing MediaRecorder event handlers...
        this.mediaRecorder.onstop = () => {
            console.log(`⏹️ MediaRecorder stopped, chunks: ${this.recordedChunks.length}, total size: ${this.getTotalRecordedSize()} bytes`);
            
            // Process recorded data
            if (this.recordedChunks.length === 0) {
                console.error('❌ No recording data collected!');
                this.updateStatus('❌ No recording data collected - stream may be inactive', 'error');
                this.resetRecording();
            } else {
                this.saveIframeRecording();
                this.cleanupRecording();
            }
        };

        this.mediaRecorder.onerror = (event) => {
            console.error('❌ MediaRecorder error:', event.error);
            this.updateStatus('❌ Recording error occurred', 'error');
        };

        this.mediaRecorder.onwarning = (event) => {
            console.warn('⚠️ MediaRecorder warning:', event.warning);
        };

        // Step 5: Verify recording is actually working after a delay
        setTimeout(() => {
            if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
                console.log('✅ Recording confirmed to be active');
            } else {
                console.warn('⚠️ Recording may not have started properly');
            }
        }, 1000);

        // Set minimum recording duration
        setTimeout(() => {
            console.log('✅ Minimum recording duration reached - can stop recording');
        }, 3000);
    }

    // 🎬 Recording Settings Integration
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
        console.log(`🖼️ Iframe recorder settings: Countdown=${this.showCountdown}, Pause=${this.pauseOnStart}`);
    }

    showSetupMessage() {
        // Show countdown: 3, 2, 1
        const countdown = document.createElement('div');
        countdown.className = 'setup-countdown';
        countdown.innerHTML = '<div class="countdown-number">3</div>';
        document.body.appendChild(countdown);

        let count = 3;
        const countdownInterval = setInterval(() => {
            count--;
            if (count > 0) {
                countdown.querySelector('.countdown-number').textContent = count;
            } else {
                countdown.remove();
                clearInterval(countdownInterval);
                
                // After countdown, handle recording start for iframe
                if (!this.pauseOnStart) {
                    // Direct record mode: resume if paused
                    if (this.isPaused && this.mediaRecorder) {
                        this.resumeRecording();
                        console.log('🎬 Iframe recording resumed after countdown');
                    }
                } else {
                    // Stay paused for user setup
                    console.log('⏸️ Iframe recording staying paused for setup');
                }
            }
        }, 1000);

        // Store references for cleanup
        this.setupMessage = countdown;
        this.setupMessageTimeout = countdownInterval;
    }

    resumeRecording() {
        if (this.mediaRecorder && this.isPaused) {
            this.mediaRecorder.resume();
            this.isPaused = false;
            this.updateStatus('🔴 Recording iframe content...', 'recording');
            console.log('▶️ Iframe recording resumed');
        }
    }

    closeVideoPlayerWithRestore() {
        const contentArea = document.querySelector('.content-area');
        if (!contentArea) return;
        
        // Check if there's a video player currently displayed
        const videoContainer = contentArea.querySelector('.iframe-recording-container');
        if (!videoContainer) return; // Already closed or no video player
        
        // Prevent multiple calls during cleanup
        if (this.isClosingPlayer) return;
        this.isClosingPlayer = true;
        
        try {
            console.log('🔄 Enhanced video player close with iframe restoration...');
            
            // Clean up specific event listeners for the video player
            const handleEscKeyFunctions = this._keyHandlers || [];
            handleEscKeyFunctions.forEach(handler => {
                document.removeEventListener('keydown', handler);
            });
            this._keyHandlers = [];
            
            // Clear the video player
            contentArea.innerHTML = '';
            
            // Get the current URL from the main URL input
            const urlInput = document.getElementById('urlInput');
            const currentUrl = urlInput ? urlInput.value.trim() : '';
            
            if (currentUrl && this.isValidUrl(currentUrl)) {
                console.log(`🔗 Restoring iframe with URL: ${currentUrl}`);
                this.loadUrlInIframe(currentUrl);
            } else {
                console.log('🔄 No valid URL found, restoring previous content');
                this.restorePreviousContent();
            }
            
            // Restore camera and audio with proper z-index layering
            setTimeout(() => {
                this.restoreCameraAndAudioWithLayering();
            }, 500); // Delay to ensure iframe is loaded
            
        } finally {
            this.isClosingPlayer = false;
        }
    }

    loadUrlInIframe(url) {
        const contentArea = document.querySelector('.content-area');
        if (!contentArea) return;
        
        // Create iframe with the specified URL
        const iframe = document.createElement('iframe');
        iframe.src = url;
        iframe.id = 'contentFrame';
        iframe.style.cssText = `
            width: 100%;
            height: calc(100vh - 200px);
            min-height: 600px;
            border: 2px solid rgba(102, 126, 234, 0.3);
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            display: block;
            margin: 0 auto;
            background: white;
        `;
        
        contentArea.appendChild(iframe);
        
        // Update selected iframe reference
        this.selectedIframe = iframe;
        
        console.log('✅ Iframe restored with URL:', url);
    }

    isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (_) {
            return false;
        }
    }

    restoreCameraAndAudioWithLayering() {
        try {
            console.log('📹🎵 Restoring camera and audio with proper layering...');
            
            // Ensure camera frame appears with high z-index
            const cameraFrame = document.getElementById('cameraFrame');
            if (cameraFrame) {
                cameraFrame.style.zIndex = '1000';
                cameraFrame.style.position = 'fixed';
                console.log('📹 Camera frame layered properly (z-index: 1000)');
            }
            
            // Ensure audio visualizer appears with high z-index
            const audioVisualizerFrame = document.getElementById('audioVisualizerFrame');
            if (audioVisualizerFrame) {
                audioVisualizerFrame.style.zIndex = '1001';
                audioVisualizerFrame.style.position = 'fixed';
                console.log('🎵 Audio visualizer layered properly (z-index: 1001)');
            }
            
            // Restart camera stream if available
            if (this.app && this.app.cameraManager && this.app.cameraManager.initializeCamera) {
                console.log('📹 Attempting to restore camera access...');
                this.app.cameraManager.initializeCamera();
            }
            
            // Restart audio visualizer if available
            if (this.app && this.app.audioVisualizationManager && this.app.audioVisualizationManager.initializeVisualization) {
                console.log('🎵 Attempting to restore audio visualizer...');
                this.app.audioVisualizationManager.initializeVisualization();
            }
            
            // Re-enable microphone button if it was active
            const micBtn = document.getElementById('micBtn');
            if (micBtn && micBtn.classList.contains('active')) {
                console.log('🎙️ Microphone was active - ensuring it stays enabled');
            }
            
        } catch (error) {
            console.error('Error restoring camera/audio access with layering:', error);
        }
    }

    restoreCameraAccess() {
        // Legacy method - now uses enhanced version
        this.restoreCameraAndAudioWithLayering();
    }
}