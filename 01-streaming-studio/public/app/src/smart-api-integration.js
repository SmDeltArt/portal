/**
 * SmΔrt Collection - Universal API Integration Library
 * Handles AI API connections (Text, Image, TTS, Audio) across all Collection apps
 * Supports both paid and free API services with Websim hosting integration
 * 
 * Features:
 * - Unified API key management
 * - Free vs Paid API routing
 * - Websim hosting integration  
 * - Cross-app settings synchronization
 * - Error handling and fallbacks
 */

class SmartAPIIntegration {
    constructor() {
        this.config = {
            version: '2.0',
            source: 'SmΔrt Collection Universal API',
            endpoints: {
                text: {
                    paid: {
                        openai: 'https://api.openai.com/v1/chat/completions',
                        anthropic: 'https://api.anthropic.com/v1/messages',
                        google: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent'
                    },
                    free: {
                        huggingface: 'https://api-inference.huggingface.co/models/microsoft/DialoGPT-medium',
                        cohere: 'https://api.cohere.ai/v1/generate',  // Free tier
                        ollama: 'http://localhost:11434/api/generate' // Local
                    }
                },
                image: {
                    paid: {
                        openai: 'https://api.openai.com/v1/images/generations',
                        midjourney: 'https://api.midjourney.com/v1/imagine',
                        stability: 'https://api.stability.ai/v1/generation/stable-diffusion-v1-6/text-to-image'
                    },
                    free: {
                        huggingface: 'https://api-inference.huggingface.co/models/runwayml/stable-diffusion-v1-5',
                        replicate: 'https://api.replicate.com/v1/predictions', // Free tier
                        pollinations: 'https://image.pollinations.ai/prompt/'  // Free
                    }
                },
                tts: {
                    paid: {
                        openai: 'https://api.openai.com/v1/audio/speech',
                        elevenlabs: 'https://api.elevenlabs.io/v1/text-to-speech',
                        google: 'https://texttospeech.googleapis.com/v1/text:synthesize'
                    },
                    free: {
                        voicerss: 'http://api.voicerss.org/',
                        espeak: 'local-espeak',  // Local synthesis
                        webspeech: 'browser-api' // Browser Web Speech API
                    }
                },
                audio: {
                    paid: {
                        openai: 'https://api.openai.com/v1/audio/transcriptions',
                        assemblyai: 'https://api.assemblyai.com/v2/transcript',
                        deepgram: 'https://api.deepgram.com/v1/listen'
                    },
                    free: {
                        webspeech: 'browser-recognition', // Browser Web Speech API
                        vosk: 'local-vosk',              // Local recognition
                        whisper: 'local-whisper'        // Local Whisper
                    }
                }
            }
        };
        
        this.settings = this.loadSettings();
        this.websimIntegration = this.detectWebsimEnvironment();
    }

    /**
     * Load API settings from localStorage or return defaults
     */
    loadSettings() {
        try {
            const saved = localStorage.getItem('smart_api_settings');
            if (saved) {
                return JSON.parse(saved);
            }
        } catch (error) {
            console.warn('Failed to load API settings:', error);
        }
        
        return {
            preferFree: true,
            apiKeys: {},
            selectedProviders: {
                text: 'auto',
                image: 'auto', 
                tts: 'auto',
                audio: 'auto'
            },
            fallbackEnabled: true,
            websimHosting: true
        };
    }

    /**
     * Save API settings to localStorage
     */
    saveSettings() {
        try {
            localStorage.setItem('smart_api_settings', JSON.stringify(this.settings));
            this.notifySettingsChanged();
        } catch (error) {
            console.error('Failed to save API settings:', error);
        }
    }

    /**
     * Detect if running in Websim environment
     */
    detectWebsimEnvironment() {
        return {
            isWebsim: window.location.hostname.includes('websim') || 
                     window.location.hostname.includes('claude') ||
                     typeof window.websim !== 'undefined',
            hasHosting: typeof window.websim?.hosting !== 'undefined',
            canProxy: typeof window.websim?.api !== 'undefined'
        };
    }

    /**
     * Get the best available API endpoint for a service type
     */
    getEndpoint(type, preferPaid = false) {
        const typeConfig = this.config.endpoints[type];
        if (!typeConfig) {
            throw new Error(`Unknown API type: ${type}`);
        }

        const usePaid = preferPaid && !this.settings.preferFree;
        const providers = usePaid ? typeConfig.paid : typeConfig.free;
        
        // Check user's selected provider
        const selected = this.settings.selectedProviders[type];
        if (selected && selected !== 'auto') {
            if (providers[selected]) {
                return {
                    url: providers[selected],
                    provider: selected,
                    isPaid: usePaid,
                    requiresKey: usePaid
                };
            }
        }

        // Auto-select based on available keys
        for (const [provider, url] of Object.entries(providers)) {
            if (usePaid && this.settings.apiKeys[provider]) {
                return {
                    url,
                    provider,
                    isPaid: true,
                    requiresKey: true
                };
            } else if (!usePaid) {
                return {
                    url,
                    provider,
                    isPaid: false,
                    requiresKey: false
                };
            }
        }

        // Fallback to free if no paid keys available
        const freeProviders = typeConfig.free;
        const firstFree = Object.entries(freeProviders)[0];
        return {
            url: firstFree[1],
            provider: firstFree[0],
            isPaid: false,
            requiresKey: false
        };
    }

    /**
     * Make an API request with automatic routing and fallbacks
     */
    async makeRequest(type, options = {}) {
        const endpoint = this.getEndpoint(type, options.preferPaid);
        
        try {
            // Use Websim proxy if available and needed
            if (this.websimIntegration.canProxy && options.useWebsimProxy !== false) {
                return await this.makeWebsimRequest(endpoint, options);
            }
            
            // Direct API request
            return await this.makeDirectRequest(endpoint, options);
            
        } catch (error) {
            console.warn(`Primary ${type} API failed:`, error);
            
            // Try fallback if enabled
            if (this.settings.fallbackEnabled && !options.noFallback) {
                return await this.tryFallback(type, options, error);
            }
            
            throw error;
        }
    }

    /**
     * Make request through Websim proxy
     */
    async makeWebsimRequest(endpoint, options) {
        if (!this.websimIntegration.canProxy) {
            throw new Error('Websim proxy not available');
        }

        // Use Websim's API proxy functionality
        return await window.websim.api.request({
            url: endpoint.url,
            method: options.method || 'POST',
            headers: this.buildHeaders(endpoint, options),
            body: JSON.stringify(options.data),
            proxy: true
        });
    }

    /**
     * Make direct API request
     */
    async makeDirectRequest(endpoint, options) {
        const response = await fetch(endpoint.url, {
            method: options.method || 'POST',
            headers: this.buildHeaders(endpoint, options),
            body: JSON.stringify(options.data)
        });

        if (!response.ok) {
            throw new Error(`API request failed: ${response.status} ${response.statusText}`);
        }

        return await response.json();
    }

    /**
     * Build request headers for API call
     */
    buildHeaders(endpoint, options) {
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        // Add API key if required
        if (endpoint.requiresKey && this.settings.apiKeys[endpoint.provider]) {
            const key = this.settings.apiKeys[endpoint.provider];
            
            switch (endpoint.provider) {
                case 'openai':
                    headers['Authorization'] = `Bearer ${key}`;
                    break;
                case 'anthropic':
                    headers['x-api-key'] = key;
                    headers['anthropic-version'] = '2023-06-01';
                    break;
                case 'google':
                    headers['Authorization'] = `Bearer ${key}`;
                    break;
                case 'elevenlabs':
                    headers['xi-api-key'] = key;
                    break;
                default:
                    headers['Authorization'] = `Bearer ${key}`;
            }
        }

        return headers;
    }

    /**
     * Try fallback API when primary fails
     */
    async tryFallback(type, options, originalError) {
        console.log(`Trying fallback for ${type} API...`);
        
        // Switch to free if paid failed
        if (!this.settings.preferFree) {
            const freeEndpoint = this.getEndpoint(type, false);
            try {
                return await this.makeDirectRequest(freeEndpoint, {
                    ...options,
                    noFallback: true
                });
            } catch (fallbackError) {
                console.warn('Fallback also failed:', fallbackError);
            }
        }
        
        // Try browser APIs as last resort
        if (type === 'tts' && 'speechSynthesis' in window) {
            return this.useBrowserTTS(options.data);
        }
        
        if (type === 'audio' && 'webkitSpeechRecognition' in window) {
            return this.useBrowserSTT(options.data);
        }
        
        throw originalError;
    }

    /**
     * Use browser's built-in TTS as fallback
     */
    async useBrowserTTS(data) {
        return new Promise((resolve, reject) => {
            if (!('speechSynthesis' in window)) {
                reject(new Error('Browser TTS not supported'));
                return;
            }

            const utterance = new SpeechSynthesisUtterance(data.text || data.input);
            utterance.onend = () => resolve({ source: 'browser-tts', success: true });
            utterance.onerror = (e) => reject(new Error(`TTS error: ${e.error}`));
            
            speechSynthesis.speak(utterance);
        });
    }

    /**
     * Use browser's built-in speech recognition as fallback
     */
    async useBrowserSTT(data) {
        return new Promise((resolve, reject) => {
            if (!('webkitSpeechRecognition' in window)) {
                reject(new Error('Browser STT not supported'));
                return;
            }

            const recognition = new webkitSpeechRecognition();
            recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                resolve({ 
                    source: 'browser-stt', 
                    transcript: transcript,
                    confidence: event.results[0][0].confidence 
                });
            };
            recognition.onerror = (e) => reject(new Error(`STT error: ${e.error}`));
            recognition.start();
        });
    }

    /**
     * Notify other apps/components that settings changed
     */
    notifySettingsChanged() {
        // Post message to parent if in iframe
        if (window.parent !== window) {
            window.parent.postMessage({
                type: 'smart-api-settings-changed',
                settings: this.settings
            }, '*');
        }

        // Dispatch custom event
        window.dispatchEvent(new CustomEvent('smartApiSettingsChanged', {
            detail: this.settings
        }));

        // Update any open SmΔrt Popup containers
        if (typeof SmartPopup !== 'undefined') {
            const cad = SmartPopup.getCurrentCAD();
            if (cad) {
                const iframe = document.querySelector('#smart-cad-container iframe');
                if (iframe) {
                    iframe.contentWindow.postMessage({
                        type: 'api-settings-updated',
                        settings: this.settings
                    }, '*');
                }
            }
        }
    }

    /**
     * Import settings from encrypted clipboard data
     */
    async importFromClipboard() {
        try {
            const clipboardText = await navigator.clipboard.readText();
            
            if (!clipboardText.includes('-----BEGIN SMART API SETTINGS-----')) {
                throw new Error('No valid API settings found in clipboard');
            }

            // Use the clipboard manager for decryption
            const match = clipboardText.match(/-----BEGIN SMART API SETTINGS-----\n(.*?)\n-----END SMART API SETTINGS-----/s);
            if (!match) {
                throw new Error('Invalid encrypted format');
            }

            const decoded = atob(match[1]);
            const data = JSON.parse(decoded);
            
            this.settings = { ...this.settings, ...data.settings };
            this.saveSettings();
            
            return {
                success: true,
                message: 'API settings imported successfully'
            };
        } catch (error) {
            return {
                success: false,
                message: error.message
            };
        }
    }

    /**
     * Export settings to encrypted clipboard
     */
    async exportToClipboard() {
        try {
            const data = {
                version: 'SMART_API_V2.0',
                timestamp: new Date().toISOString(),
                source: 'SmΔrt Collection Universal API',
                settings: this.settings
            };
            
            const jsonString = JSON.stringify(data, null, 2);
            const encoded = btoa(jsonString);
            const encrypted = `-----BEGIN SMART API SETTINGS-----\n${encoded}\n-----END SMART API SETTINGS-----`;
            
            await navigator.clipboard.writeText(encrypted);
            
            return {
                success: true,
                message: 'API settings exported to clipboard'
            };
        } catch (error) {
            return {
                success: false,
                message: error.message
            };
        }
    }
}

// Global instance for all SmΔrt Collection apps
window.SmartAPI = new SmartAPIIntegration();

// Auto-sync settings across tabs/windows
window.addEventListener('storage', (e) => {
    if (e.key === 'smart_api_settings') {
        window.SmartAPI.settings = window.SmartAPI.loadSettings();
        window.SmartAPI.notifySettingsChanged();
    }
});

// Listen for settings updates from popups/iframes
window.addEventListener('message', (event) => {
    if (event.data.type === 'smart-api-settings-updated') {
        window.SmartAPI.settings = { ...window.SmartAPI.settings, ...event.data.settings };
        window.SmartAPI.saveSettings();
    }
});

console.log('✅ SmΔrt API Integration loaded - Universal API system ready');

export default SmartAPIIntegration;
