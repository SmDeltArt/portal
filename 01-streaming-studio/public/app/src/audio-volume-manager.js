// Audio Volume Manager - Microphone & Tab Audio Volume Controls
export default class AudioVolumeManager {
    constructor(app) {
        this.app = app;
        this.microphoneVolume = 1.0;  // Default 100%
        this.tabAudioVolume = 2.0;    // Default 200% (reduced for better balance)
        this.audioBalance = 0.5;      // 50/50 balance
        this.isTestingMic = false;
        this.isTestingTab = false;
        this.audioContext = null;
        this.micTestStream = null;
        this.tabTestStream = null;
        
        this.initializeElements();
        this.bindEvents();
        this.loadSettings();
        
        // 🎵 Initialize visualizer volume with default settings
        setTimeout(() => this.syncVisualizerVolume(), 100); // Small delay to ensure audioManager is ready
        
        console.log('🎵 Audio Volume Manager initialized');
    }

    initializeElements() {
        // Volume sliders
        this.microphoneVolumeSlider = document.getElementById('microphoneVolume');
        this.tabAudioVolumeSlider = document.getElementById('tabAudioVolume');
        
        // Volume displays
        this.microphoneVolumeValue = document.getElementById('microphoneVolumeValue');
        this.tabAudioVolumeValue = document.getElementById('tabAudioVolumeValue');
        
        // 🔗 Link with existing sound system
        this.systemSoundVolume = document.getElementById('soundVolume');
        this.systemSoundVolumeValue = document.getElementById('soundVolumeValue');
        this.enableClickSounds = document.getElementById('enableClickSounds');
        
        if (!this.microphoneVolumeSlider) {
            console.warn('⚠️ Audio volume controls not found');
        }
    }

    bindEvents() {
        // Microphone volume control
        if (this.microphoneVolumeSlider) {
            this.microphoneVolumeSlider.addEventListener('input', (e) => {
                const volume = parseInt(e.target.value);
                this.microphoneVolume = volume / 100;
                this.microphoneVolumeValue.textContent = `${volume}%`;
                
                // Update number value display
                const micValueDisplay = document.getElementById('microphoneValueDisplay');
                if (micValueDisplay) {
                    micValueDisplay.textContent = volume;
                }
                
                this.saveSettings();
                console.log(`🎤 Microphone volume: ${volume}%`);
                
                // 🎵 Update audio visualizer sensitivity
                if (this.app && this.app.audioManager) {
                    this.app.audioManager.setVisualizerVolume(volume);
                }
            });
        }

        // Tab audio volume control
        if (this.tabAudioVolumeSlider) {
            this.tabAudioVolumeSlider.addEventListener('input', (e) => {
                const volume = parseInt(e.target.value);
                this.tabAudioVolume = volume / 100;
                this.tabAudioVolumeValue.textContent = `${volume}%`;
                
                // Update number value display
                const tabValueDisplay = document.getElementById('tabAudioValueDisplay');
                if (tabValueDisplay) {
                    tabValueDisplay.textContent = volume;
                }
                
                this.saveSettings();
                console.log(`🖥️ Tab audio volume: ${volume}%`);
            });
        }

        // Audio balance control
        if (this.audioBalanceSlider) {
            this.audioBalanceSlider.addEventListener('input', (e) => {
                const balance = parseInt(e.target.value);
                this.audioBalance = balance / 100;
                const micPercent = Math.round((1 - this.audioBalance) * 100);
                const tabPercent = Math.round(this.audioBalance * 100);
                this.audioBalanceValue.textContent = `${micPercent}/${tabPercent}`;
                this.saveSettings();
                console.log(`⚖️ Audio balance: Mic ${micPercent}% / Tab ${tabPercent}%`);
            });
        }
        
        // 🔗 Sync with existing sound system
        this.syncWithSystemSounds();
        
        // 🎵 Add recording sound feedback
        this.setupRecordingSoundFeedback();
    }

    // 🎤 Microphone Testing
    async startMicrophoneTest() {
        try {
            this.isTestingMic = true;
            this.testMicrophoneBtn.classList.add('testing');
            
            console.log('🎤 Starting microphone test...');
            
            // Get microphone stream
            this.micTestStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });
            
            // Create audio context and analyser for level visualization
            this.audioContext = new AudioContext();
            const source = this.audioContext.createMediaStreamSource(this.micTestStream);
            const analyser = this.audioContext.createAnalyser();
            const gainNode = this.audioContext.createGain();
            
            // Apply volume setting
            gainNode.gain.value = this.microphoneVolume;
            
            source.connect(gainNode);
            gainNode.connect(analyser);
            
            // Visualize audio levels
            this.visualizeMicrophoneLevel(analyser);
            
            console.log(`🎤 Microphone test started at ${Math.round(this.microphoneVolume * 100)}% volume`);
            
        } catch (error) {
            console.error('❌ Microphone test failed:', error);
            this.showError('Microphone Test Failed', 'Could not access microphone: ' + error.message);
            this.stopMicrophoneTest();
        }
    }

    stopMicrophoneTest() {
        this.isTestingMic = false;
        this.testMicrophoneBtn.classList.remove('testing');
        
        if (this.micTestStream) {
            this.micTestStream.getTracks().forEach(track => track.stop());
            this.micTestStream = null;
        }
        
        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }
        
        // Reset level indicator
        this.microphoneLevelBar.style.width = '0%';
        
        console.log('🎤 Microphone test stopped');
    }

    // 🖥️ Tab Audio Testing - Smart approach
    async startTabAudioTest() {
        try {
            this.isTestingTab = true;
            this.testTabAudioBtn.classList.add('testing');
            
            console.log('🖥️ Starting tab audio test...');
            
            // Smart tab audio test: Check if content is loaded first
            const contentFrame = document.getElementById('contentFrame');
            const hasContent = contentFrame && contentFrame.src && contentFrame.src !== 'about:blank';
            
            if (!hasContent) {
                // Show helpful message instead of failing
                this.showTabAudioInfo('No content loaded', 'Load content first to test tab audio. This will work during actual recording.');
                this.stopTabAudioTest();
                return;
            }
            
            // Try to get tab audio stream
            this.tabTestStream = await navigator.mediaDevices.getDisplayMedia({
                video: false,  // Only request audio for testing
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false
                }
            });
            
            const audioTracks = this.tabTestStream.getAudioTracks();
            if (audioTracks.length === 0) {
                this.showTabAudioInfo('Tab audio not selected', 'Click "Also allow tab audio" in the browser dialog for testing.');
                this.stopTabAudioTest();
                return;
            }
            
            // Create audio context for level visualization
            this.audioContext = new AudioContext();
            const source = this.audioContext.createMediaStreamSource(this.tabTestStream);
            const analyser = this.audioContext.createAnalyser();
            const gainNode = this.audioContext.createGain();
            
            // Apply volume setting
            gainNode.gain.value = this.tabAudioVolume;
            
            source.connect(gainNode);
            gainNode.connect(analyser);
            
            // Visualize audio levels
            this.visualizeTabAudioLevel(analyser);
            
            console.log(`🖥️ Tab audio test started at ${Math.round(this.tabAudioVolume * 100)}% volume`);
            
        } catch (error) {
            console.log('🖥️ Tab audio test info:', error.message);
            
            if (error.name === 'NotAllowedError') {
                this.showTabAudioInfo('Permission needed', 'Tab audio testing requires screen share permission. Recording will work normally.');
            } else if (error.name === 'AbortError') {
                this.showTabAudioInfo('Test cancelled', 'Tab audio test cancelled. Recording will work normally.');
            } else {
                this.showTabAudioInfo('Test unavailable', 'Tab audio testing requires active content. Recording will work normally.');
            }
            
            this.stopTabAudioTest();
        }
    }

    stopTabAudioTest() {
        this.isTestingTab = false;
        this.testTabAudioBtn.classList.remove('testing');
        
        if (this.tabTestStream) {
            this.tabTestStream.getTracks().forEach(track => track.stop());
            this.tabTestStream = null;
        }
        
        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }
        
        // Reset level indicator
        this.tabAudioLevelBar.style.width = '0%';
        
        console.log('🖥️ Tab audio test stopped');
    }

    // Helper method for showing tab audio info (not errors)
    showTabAudioInfo(title, message) {
        console.log(`🖥️ ${title}: ${message}`);
        // Don't show error popup for normal tab audio info
    }

    // 🔗 Sync with existing sound system
    syncWithSystemSounds() {
        // When microphone volume changes, also update system sound volume
        if (this.microphoneVolumeSlider && this.systemSoundVolume) {
            this.microphoneVolumeSlider.addEventListener('input', () => {
                const micVolume = parseInt(this.microphoneVolumeSlider.value);
                
                // Sync system sound volume with microphone volume (scaled to 0-100)
                const systemVolume = Math.min(100, micVolume);
                this.systemSoundVolume.value = systemVolume;
                if (this.systemSoundVolumeValue) {
                    this.systemSoundVolumeValue.textContent = `${systemVolume}%`;
                }
                
                console.log(`🔗 Synced system sound volume: ${systemVolume}%`);
            });
        }
        
        // When system sound volume changes, reflect in microphone volume
        if (this.systemSoundVolume && this.microphoneVolumeSlider) {
            this.systemSoundVolume.addEventListener('input', () => {
                const systemVolume = parseInt(this.systemSoundVolume.value);
                
                // If system volume changes, update microphone volume display
                if (systemVolume <= 100) {
                    this.microphoneVolumeSlider.value = systemVolume;
                    if (this.microphoneVolumeValue) {
                        this.microphoneVolumeValue.textContent = `${systemVolume}%`;
                    }
                    this.microphoneVolume = systemVolume / 100;
                }
                
                console.log(`🔗 Synced from system sound: ${systemVolume}%`);
            });
        }
        
        console.log('🔗 Audio controls synced with system sounds');
    }

    // 🎵 Recording Sound Feedback
    setupRecordingSoundFeedback() {
        // Listen for recording events from the main app
        if (this.app.recordingManager) {
            // Hook into recording start/stop events
            this.addRecordingSoundHooks();
        }
        
        // Create recording sounds using Web Audio API
        this.createRecordingSounds();
        
        console.log('🎵 Recording sound feedback initialized');
    }

    addRecordingSoundHooks() {
        // Override the original recording start method to add sound
        const originalToggleRecording = this.app.recordingManager.toggleRecording;
        this.app.recordingManager.toggleRecording = async (options = {}) => {
            const wasRecording = this.app.recordingManager.isRecording;
            
            // Call original method
            const result = await originalToggleRecording.call(this.app.recordingManager, options);
            
            // Play sound based on state change
            if (!wasRecording && this.app.recordingManager.isRecording) {
                this.playRecordingStartSound();
            } else if (wasRecording && !this.app.recordingManager.isRecording) {
                this.playRecordingStopSound();
            }
            
            return result;
        };
        
        console.log('🎵 Recording sound hooks added');
    }

    createRecordingSounds() {
        // Create Web Audio context for recording sounds
        this.recordingAudioContext = null;
        
        try {
            this.recordingAudioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (error) {
            console.warn('⚠️ Recording sounds not available:', error.message);
        }
    }

    playRecordingStartSound() {
        if (!this.recordingAudioContext || !this.enableClickSounds?.checked) return;
        
        try {
            // Create recording start sound: rising beep (800Hz -> 1200Hz)
            const oscillator = this.recordingAudioContext.createOscillator();
            const gainNode = this.recordingAudioContext.createGain();
            
            oscillator.connect(gainNode);
            gainNode.connect(this.recordingAudioContext.destination);
            
            // Rising frequency
            oscillator.frequency.setValueAtTime(800, this.recordingAudioContext.currentTime);
            oscillator.frequency.linearRampToValueAtTime(1200, this.recordingAudioContext.currentTime + 0.2);
            
            // Volume control from system settings
            const volume = this.systemSoundVolume ? (parseInt(this.systemSoundVolume.value) / 100) * 0.3 : 0.3;
            gainNode.gain.setValueAtTime(volume, this.recordingAudioContext.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, this.recordingAudioContext.currentTime + 0.3);
            
            oscillator.type = 'sine';
            oscillator.start();
            oscillator.stop(this.recordingAudioContext.currentTime + 0.3);
            
            console.log('🔴 Recording START sound played');
            
        } catch (error) {
            console.warn('⚠️ Recording start sound failed:', error.message);
        }
    }

    playRecordingStopSound() {
        if (!this.recordingAudioContext || !this.enableClickSounds?.checked) return;
        
        try {
            // Create recording stop sound: falling beep (1200Hz -> 600Hz)
            const oscillator = this.recordingAudioContext.createOscillator();
            const gainNode = this.recordingAudioContext.createGain();
            
            oscillator.connect(gainNode);
            gainNode.connect(this.recordingAudioContext.destination);
            
            // Falling frequency
            oscillator.frequency.setValueAtTime(1200, this.recordingAudioContext.currentTime);
            oscillator.frequency.linearRampToValueAtTime(600, this.recordingAudioContext.currentTime + 0.3);
            
            // Volume control from system settings
            const volume = this.systemSoundVolume ? (parseInt(this.systemSoundVolume.value) / 100) * 0.3 : 0.3;
            gainNode.gain.setValueAtTime(volume, this.recordingAudioContext.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, this.recordingAudioContext.currentTime + 0.4);
            
            oscillator.type = 'sine';
            oscillator.start();
            oscillator.stop(this.recordingAudioContext.currentTime + 0.4);
            
            console.log('⏹️ Recording STOP sound played');
            
        } catch (error) {
            console.warn('⚠️ Recording stop sound failed:', error.message);
        }
    }

    // Audio level visualization
    visualizeMicrophoneLevel(analyser) {
        if (!this.isTestingMic) return;
        
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        const updateLevel = () => {
            if (!this.isTestingMic) return;
            
            analyser.getByteFrequencyData(dataArray);
            
            // Calculate average audio level
            const average = dataArray.reduce((a, b) => a + b) / bufferLength;
            const level = Math.min(100, (average / 255) * 100);
            
            this.microphoneLevelBar.style.width = `${level}%`;
            
            requestAnimationFrame(updateLevel);
        };
        
        updateLevel();
    }

    visualizeTabAudioLevel(analyser) {
        if (!this.isTestingTab) return;
        
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        const updateLevel = () => {
            if (!this.isTestingTab) return;
            
            analyser.getByteFrequencyData(dataArray);
            
            // Calculate average audio level
            const average = dataArray.reduce((a, b) => a + b) / bufferLength;
            const level = Math.min(100, (average / 255) * 100);
            
            this.tabAudioLevelBar.style.width = `${level}%`;
            
            requestAnimationFrame(updateLevel);
        };
        
        updateLevel();
    }

    // Apply volume settings to recording streams
    applyVolumeSettings(micTrack, tabTrack) {
        return new Promise((resolve, reject) => {
            try {
                const audioContext = new AudioContext();
                const combinedStream = new MediaStream();
                
                // Process microphone audio
                if (micTrack) {
                    const micSource = audioContext.createMediaStreamSource(new MediaStream([micTrack]));
                    const micGain = audioContext.createGain();
                    const micDestination = audioContext.createMediaStreamDestination();
                    
                    micGain.gain.value = this.microphoneVolume * (1 - this.audioBalance);
                    
                    micSource.connect(micGain);
                    micGain.connect(micDestination);
                    
                    const processedMicTrack = micDestination.stream.getAudioTracks()[0];
                    if (processedMicTrack) {
                        combinedStream.addTrack(processedMicTrack);
                    }
                }
                
                // Process tab audio
                if (tabTrack) {
                    const tabSource = audioContext.createMediaStreamSource(new MediaStream([tabTrack]));
                    const tabGain = audioContext.createGain();
                    const tabDestination = audioContext.createMediaStreamDestination();
                    
                    tabGain.gain.value = this.tabAudioVolume * this.audioBalance;
                    
                    tabSource.connect(tabGain);
                    tabGain.connect(tabDestination);
                    
                    const processedTabTrack = tabDestination.stream.getAudioTracks()[0];
                    if (processedTabTrack) {
                        combinedStream.addTrack(processedTabTrack);
                    }
                }
                
                resolve(combinedStream);
                
            } catch (error) {
                console.error('❌ Volume processing failed:', error);
                reject(error);
            }
        });
    }

    // Settings persistence
    saveSettings() {
        const settings = {
            microphoneVolume: this.microphoneVolume,
            tabAudioVolume: this.tabAudioVolume,
            audioBalance: this.audioBalance
        };
        localStorage.setItem('audioVolumeSettings', JSON.stringify(settings));
    }

    loadSettings() {
        const saved = localStorage.getItem('audioVolumeSettings');
        if (saved) {
            try {
                const settings = JSON.parse(saved);
                
                this.microphoneVolume = settings.microphoneVolume || 1.0;
                this.tabAudioVolume = settings.tabAudioVolume || 2.0;
                this.audioBalance = settings.audioBalance || 0.5;
                
                // Update UI
                if (this.microphoneVolumeSlider) {
                    this.microphoneVolumeSlider.value = Math.round(this.microphoneVolume * 100);
                    this.microphoneVolumeValue.textContent = `${Math.round(this.microphoneVolume * 100)}%`;
                    
                    // Update number value display
                    const micValueDisplay = document.getElementById('microphoneValueDisplay');
                    if (micValueDisplay) {
                        micValueDisplay.textContent = Math.round(this.microphoneVolume * 100);
                    }
                }
                
                if (this.tabAudioVolumeSlider) {
                    this.tabAudioVolumeSlider.value = Math.round(this.tabAudioVolume * 100);
                    this.tabAudioVolumeValue.textContent = `${Math.round(this.tabAudioVolume * 100)}%`;
                    
                    // Update number value display
                    const tabValueDisplay = document.getElementById('tabAudioValueDisplay');
                    if (tabValueDisplay) {
                        tabValueDisplay.textContent = Math.round(this.tabAudioVolume * 100);
                    }
                }
                
                if (this.audioBalanceSlider) {
                    this.audioBalanceSlider.value = Math.round(this.audioBalance * 100);
                    const micPercent = Math.round((1 - this.audioBalance) * 100);
                    const tabPercent = Math.round(this.audioBalance * 100);
                    this.audioBalanceValue.textContent = `${micPercent}/${tabPercent}`;
                }
                
                console.log('🎵 Audio settings loaded:', settings);
                
                // 🎵 Sync audio visualizer with loaded microphone volume
                this.syncVisualizerVolume();
                
            } catch (error) {
                console.warn('⚠️ Failed to load audio settings:', error);
            }
        }
    }

    // 🎵 Sync audio visualizer with current microphone volume
    syncVisualizerVolume() {
        if (this.app && this.app.audioManager) {
            const volumePercent = Math.round(this.microphoneVolume * 100);
            this.app.audioManager.setVisualizerVolume(volumePercent);
        }
    }

    // Error handling
    showError(title, message) {
        if (this.app.uiManager && this.app.uiManager.showError) {
            this.app.uiManager.showError(title, message);
        } else {
            console.error(`${title}: ${message}`);
        }
    }

    // Get current volume settings for use by recording manager
    getVolumeSettings() {
        return {
            microphoneVolume: this.microphoneVolume,
            tabAudioVolume: this.tabAudioVolume,
            audioBalance: this.audioBalance
        };
    }

    // Cleanup
    destroy() {
        this.stopMicrophoneTest();
        this.stopTabAudioTest();
        
        if (this.recordingAudioContext) {
            this.recordingAudioContext.close();
            this.recordingAudioContext = null;
        }
        
        console.log('🎵 Audio Volume Manager destroyed');
    }
}