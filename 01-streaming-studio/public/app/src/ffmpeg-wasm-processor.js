/**
 * 🌐 FFmpeg WASM Processor
 * Browser-based video processing using FFmpeg.wasm
 * 
 * Features:
 * - Multi-CDN fallback loading
 * - Video cropping and trimming
 * - Progress tracking
 * - Works entirely in-browser (no server needed)
 */

class FFmpegWasmProcessor {
    constructor() {
        this.ffmpeg = null;
        this.isLoaded = false;
        this.isLoading = false;
        this.loadInfo = { version: null, cdn: null, loaded: false };
        
        // CDN configurations (ordered by preference)
        this.cdnConfigs = [
            {
                name: 'unpkg',
                versions: ['0.12.6', '0.11.6', '0.10.1'],
                getUrls: (version) => ({
                    script: `https://unpkg.com/@ffmpeg/ffmpeg@${version}/dist/umd/ffmpeg.js`,
                    core: `https://unpkg.com/@ffmpeg/core@${version}/dist/umd/ffmpeg-core.js`
                })
            },
            {
                name: 'jsdelivr',
                versions: ['0.12.6', '0.11.6', '0.10.1'],
                getUrls: (version) => ({
                    script: `https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@${version}/dist/umd/ffmpeg.js`,
                    core: `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${version}/dist/umd/ffmpeg-core.js`
                })
            }
        ];
        
        // Expose globally for external access
        window.ffmpegProcessor = this;
        window.getFFmpegLoadInfo = () => this.loadInfo;
    }
    
    /**
     * Check if browser supports FFmpeg.wasm
     */
    checkSupport() {
        const issues = [];
        
        // Check SharedArrayBuffer (required for multi-threading)
        if (typeof SharedArrayBuffer === 'undefined') {
            issues.push('SharedArrayBuffer not available (requires HTTPS or localhost with proper headers)');
        }
        
        // Check WebAssembly
        if (typeof WebAssembly === 'undefined') {
            issues.push('WebAssembly not supported');
        }
        
        // Check secure context
        if (!window.isSecureContext) {
            issues.push('Requires secure context (HTTPS or localhost)');
        }
        
        return {
            supported: issues.length === 0,
            issues
        };
    }
    
    /**
     * Load FFmpeg.wasm from CDN with fallback
     */
    async load(progressCallback = null) {
        if (this.isLoaded) {
            console.log('✅ FFmpeg.wasm already loaded');
            return true;
        }
        
        if (this.isLoading) {
            console.log('⏳ FFmpeg.wasm is currently loading...');
            // Wait for current load to complete
            while (this.isLoading) {
                await new Promise(r => setTimeout(r, 100));
            }
            return this.isLoaded;
        }
        
        this.isLoading = true;
        
        // Check browser support first
        const support = this.checkSupport();
        if (!support.supported) {
            console.error('❌ Browser does not support FFmpeg.wasm:', support.issues);
            this.isLoading = false;
            throw new Error(`Browser not supported: ${support.issues.join(', ')}`);
        }
        
        console.log('🔄 Starting FFmpeg.wasm smart loader...');
        
        // Check for cached successful config
        const cachedConfig = localStorage.getItem('ffmpeg_cdn_success');
        if (cachedConfig) {
            try {
                const cached = JSON.parse(cachedConfig);
                const age = Date.now() - cached.timestamp;
                if (age < 24 * 60 * 60 * 1000) { // 24 hours
                    console.log(`🎯 Trying cached config: ${cached.cdn} v${cached.version}`);
                    if (await this.tryLoadVersion(cached.cdn, cached.version, progressCallback, 5000)) {
                        this.isLoading = false;
                        return true;
                    }
                }
            } catch (e) {
                localStorage.removeItem('ffmpeg_cdn_success');
            }
        }
        
        // Try all CDN/version combinations
        for (const cdn of this.cdnConfigs) {
            for (const version of cdn.versions) {
                if (progressCallback) {
                    progressCallback(`Trying ${cdn.name} v${version}...`, 0);
                }
                console.log(`⏳ Trying ${cdn.name} v${version}...`);
                
                if (await this.tryLoadVersion(cdn.name, version, progressCallback)) {
                    // Cache successful config
                    localStorage.setItem('ffmpeg_cdn_success', JSON.stringify({
                        cdn: cdn.name,
                        version,
                        timestamp: Date.now()
                    }));
                    this.isLoading = false;
                    return true;
                }
            }
        }
        
        this.isLoading = false;
        throw new Error('Failed to load FFmpeg.wasm from all sources');
    }
    
    /**
     * Try to load a specific version from a CDN
     */
    async tryLoadVersion(cdnName, version, progressCallback = null, timeout = 15000) {
        const cdn = this.cdnConfigs.find(c => c.name === cdnName);
        if (!cdn) return false;
        
        const urls = cdn.getUrls(version);
        
        try {
            // Load script if not already loaded
            if (!window.FFmpeg) {
                await this.loadScript(urls.script, timeout);
            }
            
            // Check if FFmpeg global is available
            if (!window.FFmpeg || !window.FFmpeg.createFFmpeg) {
                console.warn(`⚠️ FFmpeg global not available after loading ${cdnName} v${version}`);
                return false;
            }
            
            // Create FFmpeg instance
            const { createFFmpeg, fetchFile } = window.FFmpeg;
            this.ffmpeg = createFFmpeg({
                log: false, // Set to true for debugging
                corePath: urls.core,
                progress: (p) => {
                    if (progressCallback && p.ratio >= 0) {
                        progressCallback(`Processing: ${Math.round(p.ratio * 100)}%`, p.ratio);
                    }
                }
            });
            
            // Store fetchFile for later use
            this.fetchFile = fetchFile;
            
            // Try to load core
            await Promise.race([
                this.ffmpeg.load(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), timeout))
            ]);
            
            this.isLoaded = true;
            this.loadInfo = { version, cdn: cdnName, loaded: true };
            console.log(`✅ FFmpeg.wasm v${version} loaded from ${cdnName}`);
            
            if (progressCallback) {
                progressCallback(`Ready! (${cdnName} v${version})`, 1);
            }
            
            return true;
            
        } catch (error) {
            console.warn(`⚠️ Failed to load from ${cdnName} v${version}:`, error.message);
            return false;
        }
    }
    
    /**
     * Load a script dynamically
     */
    loadScript(url, timeout = 15000) {
        return new Promise((resolve, reject) => {
            // Check if already loaded
            if (document.querySelector(`script[src="${url}"]`)) {
                resolve();
                return;
            }
            
            const script = document.createElement('script');
            script.src = url;
            script.async = true;
            
            const timer = setTimeout(() => {
                script.remove();
                reject(new Error('Script load timeout'));
            }, timeout);
            
            script.onload = () => {
                clearTimeout(timer);
                resolve();
            };
            
            script.onerror = () => {
                clearTimeout(timer);
                script.remove();
                reject(new Error('Script load failed'));
            };
            
            document.head.appendChild(script);
        });
    }
    
    /**
     * Process a video blob with crop and trim
     * @param {Blob} inputBlob - The input video blob
     * @param {Object} options - Processing options
     * @param {Function} progressCallback - Progress callback (message, ratio 0-1)
     * @returns {Blob} - Processed video blob
     */
    async processVideo(inputBlob, options = {}, progressCallback = null) {
        if (!this.isLoaded) {
            if (progressCallback) progressCallback('Loading FFmpeg...', 0);
            await this.load(progressCallback);
        }
        
        const {
            crop = null,      // { x, y, w, h } or null
            trimIn = 0,       // Start time in seconds
            trimOut = null,   // End time in seconds (null = full duration)
            outputFormat = 'webm'
        } = options;
        
        const inputName = `input.${inputBlob.type.includes('mp4') ? 'mp4' : 'webm'}`;
        const outputName = `output.${outputFormat}`;
        
        try {
            if (progressCallback) progressCallback('Writing input file...', 0.1);
            
            // Convert blob to File
            const inputFile = new File([inputBlob], inputName, { type: inputBlob.type });
            
            // Write to virtual filesystem
            this.ffmpeg.FS('writeFile', inputName, await this.fetchFile(inputFile));
            
            // Build FFmpeg arguments
            const args = [];
            
            // Trim start (seek before input for faster processing)
            if (trimIn > 0.1) {
                args.push('-ss', trimIn.toFixed(3));
            }
            
            // Input file
            args.push('-i', inputName);
            
            // Trim duration
            if (trimOut !== null && trimOut > trimIn) {
                const duration = trimOut - trimIn;
                args.push('-t', duration.toFixed(3));
            }
            
            // Video filter for cropping
            if (crop && crop.w > 0 && crop.h > 0) {
                args.push('-filter:v', `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y}`);
            } else {
                // Copy video stream if no crop
                args.push('-c:v', 'copy');
            }
            
            // Audio handling
            args.push('-c:a', 'copy');
            
            // Output
            args.push('-y', outputName);
            
            if (progressCallback) progressCallback('Processing video...', 0.2);
            console.log('🎬 FFmpeg command:', 'ffmpeg', args.join(' '));
            
            // Run FFmpeg
            await this.ffmpeg.run(...args);
            
            if (progressCallback) progressCallback('Reading output...', 0.9);
            
            // Read output
            const data = this.ffmpeg.FS('readFile', outputName);
            const outputBlob = new Blob([data.buffer], { 
                type: outputFormat === 'mp4' ? 'video/mp4' : 'video/webm' 
            });
            
            // Cleanup
            try {
                this.ffmpeg.FS('unlink', inputName);
                this.ffmpeg.FS('unlink', outputName);
            } catch (e) {
                // Ignore cleanup errors
            }
            
            if (progressCallback) progressCallback('Done!', 1);
            console.log(`✅ Video processed: ${(outputBlob.size / 1024 / 1024).toFixed(2)} MB`);
            
            return outputBlob;
            
        } catch (error) {
            console.error('❌ FFmpeg processing error:', error);
            throw error;
        }
    }
    
    /**
     * Get status for UI display
     */
    getStatus() {
        if (this.isLoaded) {
            return {
                status: 'ready',
                icon: '✅',
                message: `FFmpeg.wasm v${this.loadInfo.version} ready`,
                details: `Loaded from ${this.loadInfo.cdn.toUpperCase()} CDN`
            };
        }
        
        if (this.isLoading) {
            return {
                status: 'loading',
                icon: '⏳',
                message: 'Loading FFmpeg.wasm...',
                details: 'Please wait'
            };
        }
        
        const support = this.checkSupport();
        if (!support.supported) {
            return {
                status: 'unsupported',
                icon: '❌',
                message: 'FFmpeg.wasm not available',
                details: support.issues[0]
            };
        }
        
        return {
            status: 'idle',
            icon: '🌐',
            message: 'FFmpeg.wasm ready to load',
            details: 'Click to load on-demand'
        };
    }
}

// Create singleton instance
const ffmpegProcessor = new FFmpegWasmProcessor();

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { FFmpegWasmProcessor, ffmpegProcessor };
}
