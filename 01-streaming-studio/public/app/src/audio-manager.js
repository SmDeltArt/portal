export default class AudioManager {
    constructor(app) {
        this.app = app;
        this.audioContext = null;
        this.analyser = null;
        this.audioVisualizer = document.getElementById('audioVisualizer');
        this.isDragging = false;
        this.dragOffset = { x: 0, y: 0 };
        this.volumeMultiplier = 1.0; // Volume scaling for visualizer
        this.hasBeenManuallyPositioned = false; // Track if user has dragged it
        this.currentMouseMoveHandler = null; // For proper event cleanup
        this.currentMouseUpHandler = null; // For proper event cleanup
        
        this.setupAudioVisualizerDragging();
    }
    
    setupAudioVisualizerDragging() {
        if (!this.audioVisualizer) return;

        let isDragging = false;
        let dragOffset = { x: 0, y: 0 };
        let mouseMoveHandler = null;
        let mouseUpHandler = null;

        this.audioVisualizer.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation(); // Prevent other drag handlers from interfering
            isDragging = true;
            this.audioVisualizer.style.cursor = 'grabbing';
            this.audioVisualizer.style.userSelect = 'none';
            
            const rect = this.audioVisualizer.getBoundingClientRect();
            dragOffset.x = e.clientX - rect.left;
            dragOffset.y = e.clientY - rect.top;
            
            // Mark as being dragged
            this.isDragging = true;
            
            // Store listeners for proper cleanup
            this.currentMouseMoveHandler = (e) => this.handleAudioVisuDrag(e, dragOffset);
            this.currentMouseUpHandler = () => this.endAudioVisuDrag();
            
            document.addEventListener('mousemove', this.currentMouseMoveHandler);
            document.addEventListener('mouseup', this.currentMouseUpHandler);
        });
    }

    handleAudioVisuDrag(e, dragOffset) {
        const visualizerRect = this.audioVisualizer.getBoundingClientRect();
        
        let newX = e.clientX - dragOffset.x;
        let newY = e.clientY - dragOffset.y;
        
        // Free dragging across entire screen - no constraints
        // Only ensure it doesn't go completely off-screen
        const minX = -visualizerRect.width * 0.8; // Allow 80% off-screen to left
        const minY = -visualizerRect.height * 0.8; // Allow 80% off-screen to top
        const maxX = window.innerWidth - visualizerRect.width * 0.2; // Allow 80% off-screen to right
        const maxY = window.innerHeight - visualizerRect.height * 0.2; // Allow 80% off-screen to bottom
        
        newX = Math.max(minX, Math.min(maxX, newX));
        newY = Math.max(minY, Math.min(maxY, newY));
        
        this.audioVisualizer.style.position = 'fixed';
        this.audioVisualizer.style.left = newX + 'px';
        this.audioVisualizer.style.top = newY + 'px';
        this.audioVisualizer.style.right = 'auto';
        this.audioVisualizer.style.bottom = 'auto';
        
        console.log(`🎵 AudioVisu free drag position: ${newX.toFixed(0)},${newY.toFixed(0)}`);
        
        e.preventDefault();
    }

    endAudioVisuDrag() {
        this.audioVisualizer.style.cursor = 'grab';
        this.audioVisualizer.style.userSelect = 'auto';
        
        // Mark that it has been manually positioned and save current position
        this.hasBeenManuallyPositioned = true;
        this.isDragging = false;
        
        // Store the final position to prevent resets
        const finalPosition = {
            left: this.audioVisualizer.style.left,
            top: this.audioVisualizer.style.top,
            position: this.audioVisualizer.style.position
        };
        
        // Save the position immediately
        this.saveCurrentPosition();
        
        // Additional protection - restore position if anything tries to override it
        setTimeout(() => {
            if (this.hasBeenManuallyPositioned) {
                this.audioVisualizer.style.position = finalPosition.position;
                this.audioVisualizer.style.left = finalPosition.left;
                this.audioVisualizer.style.top = finalPosition.top;
                this.audioVisualizer.style.right = 'auto';
                this.audioVisualizer.style.bottom = 'auto';
                this.saveCurrentPosition(); // Save again after ensuring position
            }
        }, 50);
        
        console.log(`🎵 AudioVisu: Fixed position at ${finalPosition.left}, ${finalPosition.top}`);
        
        // Remove listeners properly using stored references
        if (this.currentMouseMoveHandler) {
            document.removeEventListener('mousemove', this.currentMouseMoveHandler);
            this.currentMouseMoveHandler = null;
        }
        if (this.currentMouseUpHandler) {
            document.removeEventListener('mouseup', this.currentMouseUpHandler);
            this.currentMouseUpHandler = null;
        }
    }

    setupAudioVisualization(mediaStream) {
        if (!mediaStream) return;
        
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const source = this.audioContext.createMediaStreamSource(mediaStream);
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 256;
            source.connect(this.analyser);
            
            this.drawAudioVisualization();
            
            // Show and position the visualizer
            this.audioVisualizer.style.display = 'block';
            this.updateVisualizerPosition();
            
        } catch (error) {
            console.error('Error setting up audio visualization:', error);
        }
    }
    
    drawAudioVisualization() {
        if (!this.analyser) return;
        
        const canvas = this.audioVisualizer;
        const ctx = canvas.getContext('2d');
        const bufferLength = this.analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        canvas.width = 200;
        canvas.height = 60;
        
        const draw = () => {
            requestAnimationFrame(draw);
            
            this.analyser.getByteFrequencyData(dataArray);
            
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            const barWidth = (canvas.width / bufferLength) * 2.5;
            let barHeight;
            let x = 0;
            
            for (let i = 0; i < bufferLength; i++) {
                // Apply volume multiplier to visualizer sensitivity
                const scaledData = Math.min(255, dataArray[i] * this.volumeMultiplier);
                barHeight = (scaledData / 255) * canvas.height;
                
                const red = barHeight + 25 * (i / bufferLength);
                const green = 250 * (i / bufferLength);
                const blue = 50;
                
                ctx.fillStyle = `rgb(${red},${green},${blue})`;
                ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
                
                x += barWidth + 1;
            }
        };
        
        draw();
    }
    
    toggleVisualization(enabled) {
        if (enabled) {
            this.audioVisualizer.style.display = 'block';
            this.updateVisualizerPosition();
        } else {
            this.audioVisualizer.style.display = 'none';
        }
    }
    
    updateBorderIntensity(intensity) {
        if (!this.audioVisualizer) return;
        
        const normalizedIntensity = (intensity / 100) * 1.5; // Convert 0-100 to 0-1.5 for higher sensitivity
        const opacity = Math.max(0.1, normalizedIntensity); // Minimum 10% opacity
        const glowIntensity = normalizedIntensity * 10; // 0-15px glow
        
        // Update border color with intensity
        const borderColor = `rgba(255, 255, 255, ${opacity})`;
        const glowColor = `rgba(64, 224, 255, ${normalizedIntensity * 0.8})`; // Cyan glow
        
        this.audioVisualizer.style.borderColor = borderColor;
        
        // Add glow effect based on intensity
        if (intensity > 20) {
            this.audioVisualizer.style.boxShadow = `
                0 0 ${glowIntensity}px ${glowColor},
                inset 0 0 ${glowIntensity * 0.5}px rgba(255, 255, 255, ${normalizedIntensity * 0.3})
            `;
        } else {
            this.audioVisualizer.style.boxShadow = 'none';
        }
    }

    // 🎵 Volume control integration - Set visualizer sensitivity based on microphone volume
    setVisualizerVolume(volumeLevel) {
        // Convert 0-100% to 0.5-2.5 multiplier (more sensitive at higher volumes)
        this.volumeMultiplier = 0.5 + (volumeLevel / 100) * 2.0;
        console.log(`🎵 Audio visualizer volume sensitivity set to: ${(this.volumeMultiplier * 100).toFixed(0)}%`);
    }
    
    cleanup() {
        this.audioVisualizer.style.display = 'none';
        
        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }
    }
    
    // Simple positioning with good defaults
    updateVisualizerPosition() {
        if (!this.audioVisualizer) return;
        
        // NEVER auto-position if it has been manually positioned by dragging
        if (this.hasBeenManuallyPositioned) {
            console.log('🎵 AudioVisu: User has manually positioned - blocking auto-positioning');
            return;
        }
        
        // Check if position was set by dragging (using fixed position) or has custom coordinates
        const hasManualPosition = (
            this.audioVisualizer.style.position === 'fixed' || 
            (this.audioVisualizer.style.left && 
             this.audioVisualizer.style.left !== '20px' && 
             this.audioVisualizer.style.left !== 'auto') ||
            (this.audioVisualizer.style.top && 
             this.audioVisualizer.style.top !== 'auto' && 
             this.audioVisualizer.style.top !== '20px') ||
            (this.audioVisualizer.style.right && 
             this.audioVisualizer.style.right !== 'auto' && 
             this.audioVisualizer.style.right !== '20px')
        );
        
        if (hasManualPosition) {
            // Keep user's manual position - don't interfere with free dragging
            console.log('🎵 AudioVisu: Preserving detected manual position');
            return;
        }
        
        const cameraOverlay = document.getElementById('cameraOverlay');
        const cameraPosition = document.getElementById('cameraPosition');
        const isCameraVisible = cameraOverlay && cameraOverlay.style.display !== 'none';
        
        // Smart default positioning
        this.audioVisualizer.style.position = 'absolute';
        
        if (isCameraVisible && cameraPosition) {
            const position = cameraPosition.value;
            
            switch (position) {
                case 'top-left':
                case 'top-right':
                    // Camera at top, put audio visualizer at bottom-left
                    this.audioVisualizer.style.left = '20px';
                    this.audioVisualizer.style.bottom = '20px';
                    this.audioVisualizer.style.right = 'auto';
                    this.audioVisualizer.style.top = 'auto';
                    break;
                case 'bottom-left':
                    // Camera at bottom-left, put audio visualizer at bottom-right
                    this.audioVisualizer.style.right = '20px';
                    this.audioVisualizer.style.bottom = '20px';
                    this.audioVisualizer.style.left = 'auto';
                    this.audioVisualizer.style.top = 'auto';
                    break;
                case 'bottom-right':
                    // Camera at bottom-right, put audio visualizer at bottom-left
                    this.audioVisualizer.style.left = '20px';
                    this.audioVisualizer.style.bottom = '20px';
                    this.audioVisualizer.style.right = 'auto';
                    this.audioVisualizer.style.top = 'auto';
                    break;
                case 'center':
                    // Camera at center, put audio visualizer at bottom-left
                    this.audioVisualizer.style.left = '20px';
                    this.audioVisualizer.style.bottom = '20px';
                    this.audioVisualizer.style.right = 'auto';
                    this.audioVisualizer.style.top = 'auto';
                    break;
                default:
                    // Fallback to bottom-left
                    this.audioVisualizer.style.left = '20px';
                    this.audioVisualizer.style.bottom = '20px';
                    this.audioVisualizer.style.right = 'auto';
                    this.audioVisualizer.style.top = 'auto';
            }
        } else {
            // Default position when camera is hidden: bottom-left
            this.audioVisualizer.style.left = '20px';
            this.audioVisualizer.style.bottom = '20px';
            this.audioVisualizer.style.right = 'auto';
            this.audioVisualizer.style.top = 'auto';
        }
    }

    // Explicitly save the current position to prevent resets
    saveCurrentPosition() {
        if (!this.audioVisualizer || !this.hasBeenManuallyPositioned) return;
        
        this.savedPosition = {
            position: this.audioVisualizer.style.position,
            left: this.audioVisualizer.style.left,
            top: this.audioVisualizer.style.top,
            right: this.audioVisualizer.style.right,
            bottom: this.audioVisualizer.style.bottom
        };
        
        console.log('🎵 AudioVisu: Position saved', this.savedPosition);
    }

    // Restore the saved position if it exists
    restoreSavedPosition() {
        if (!this.audioVisualizer || !this.hasBeenManuallyPositioned || !this.savedPosition) return;
        
        this.audioVisualizer.style.position = this.savedPosition.position;
        this.audioVisualizer.style.left = this.savedPosition.left;
        this.audioVisualizer.style.top = this.savedPosition.top;
        this.audioVisualizer.style.right = this.savedPosition.right;
        this.audioVisualizer.style.bottom = this.savedPosition.bottom;
        
        console.log('🎵 AudioVisu: Position restored', this.savedPosition);
    }
}

