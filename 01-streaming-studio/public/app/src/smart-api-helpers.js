/**
 * SmΔrt Collection - API Helper Functions
 * Common API functions for Text, Image, TTS, and Audio processing
 * Used across all Collection apps for consistent AI integration
 */

/**
 * Text Generation Functions
 */
window.SmartAPI.text = {
    /**
     * Generate text using AI (ChatGPT, Claude, Gemini, etc.)
     */
    async generate(prompt, options = {}) {
        const defaultOptions = {
            maxTokens: 1000,
            temperature: 0.7,
            model: 'auto'
        };
        const config = { ...defaultOptions, ...options };
        
        const data = {
            messages: [{ role: 'user', content: prompt }],
            max_tokens: config.maxTokens,
            temperature: config.temperature
        };
        
        return await window.SmartAPI.makeRequest('text', {
            data,
            preferPaid: config.preferPaid
        });
    },

    /**
     * Summarize text content
     */
    async summarize(text, options = {}) {
        const prompt = `Please summarize the following text in ${options.length || 'a few'} sentences:\n\n${text}`;
        return await this.generate(prompt, options);
    },

    /**
     * Translate text to another language
     */
    async translate(text, targetLanguage, options = {}) {
        const prompt = `Translate the following text to ${targetLanguage}:\n\n${text}`;
        return await this.generate(prompt, options);
    },

    /**
     * Improve or rewrite text
     */
    async improve(text, instructions = 'improve the writing quality', options = {}) {
        const prompt = `Please ${instructions} for the following text:\n\n${text}`;
        return await this.generate(prompt, options);
    }
};

/**
 * Image Generation Functions
 */
window.SmartAPI.image = {
    /**
     * Generate image from text prompt
     */
    async generate(prompt, options = {}) {
        const defaultOptions = {
            size: '512x512',
            quality: 'standard',
            style: 'natural'
        };
        const config = { ...defaultOptions, ...options };
        
        const data = {
            prompt: prompt,
            size: config.size,
            quality: config.quality,
            style: config.style,
            n: 1
        };
        
        return await window.SmartAPI.makeRequest('image', {
            data,
            preferPaid: config.preferPaid
        });
    },

    /**
     * Edit or modify existing image
     */
    async edit(imageFile, prompt, options = {}) {
        const data = {
            image: imageFile,
            prompt: prompt,
            size: options.size || '512x512'
        };
        
        return await window.SmartAPI.makeRequest('image', {
            data,
            preferPaid: options.preferPaid,
            method: 'POST'
        });
    },

    /**
     * Create variations of an image
     */
    async createVariations(imageFile, options = {}) {
        const data = {
            image: imageFile,
            n: options.count || 1,
            size: options.size || '512x512'
        };
        
        return await window.SmartAPI.makeRequest('image', {
            data,
            preferPaid: options.preferPaid
        });
    }
};

/**
 * Text-to-Speech Functions
 */
window.SmartAPI.tts = {
    /**
     * Convert text to speech
     */
    async speak(text, options = {}) {
        const defaultOptions = {
            voice: 'alloy',
            speed: 1.0,
            format: 'mp3'
        };
        const config = { ...defaultOptions, ...options };
        
        const data = {
            model: 'tts-1',
            input: text,
            voice: config.voice,
            speed: config.speed,
            response_format: config.format
        };
        
        return await window.SmartAPI.makeRequest('tts', {
            data,
            preferPaid: config.preferPaid
        });
    },

    /**
     * Play text using browser TTS (fallback)
     */
    playBrowser(text, options = {}) {
        return window.SmartAPI.useBrowserTTS({ text, ...options });
    },

    /**
     * Get available voices
     */
    getVoices() {
        if ('speechSynthesis' in window) {
            return speechSynthesis.getVoices();
        }
        return [];
    }
};

/**
 * Speech-to-Text Functions
 */
window.SmartAPI.audio = {
    /**
     * Transcribe audio to text
     */
    async transcribe(audioFile, options = {}) {
        const defaultOptions = {
            model: 'whisper-1',
            language: 'auto',
            format: 'json'
        };
        const config = { ...defaultOptions, ...options };
        
        const data = {
            file: audioFile,
            model: config.model,
            language: config.language !== 'auto' ? config.language : undefined,
            response_format: config.format
        };
        
        return await window.SmartAPI.makeRequest('audio', {
            data,
            preferPaid: config.preferPaid
        });
    },

    /**
     * Start browser speech recognition (fallback)
     */
    startBrowserRecognition(options = {}) {
        return window.SmartAPI.useBrowserSTT(options);
    },

    /**
     * Translate audio to text in another language
     */
    async translate(audioFile, targetLanguage, options = {}) {
        const transcription = await this.transcribe(audioFile, options);
        return await window.SmartAPI.text.translate(transcription.text, targetLanguage);
    }
};

/**
 * Utility Functions
 */
window.SmartAPI.utils = {
    /**
     * Check if API key is configured for a provider
     */
    hasApiKey(provider) {
        return !!(window.SmartAPI.settings.apiKeys[provider]);
    },

    /**
     * Get status of all API services
     */
    getStatus() {
        const settings = window.SmartAPI.settings;
        return {
            textAvailable: this.hasApiKey('openai') || this.hasApiKey('anthropic') || settings.preferFree,
            imageAvailable: this.hasApiKey('openai') || this.hasApiKey('stability') || settings.preferFree,
            ttsAvailable: this.hasApiKey('openai') || this.hasApiKey('elevenlabs') || 'speechSynthesis' in window,
            audioAvailable: this.hasApiKey('openai') || this.hasApiKey('assemblyai') || 'webkitSpeechRecognition' in window,
            websimHosting: window.SmartAPI.websimIntegration.isWebsim
        };
    },

    /**
     * Open API settings manager
     */
    openSettings() {
        if (typeof SmartPopup !== 'undefined') {
            SmartPopup.showAPISettings();
        } else {
            console.error('SmΔrt Popup Library not available');
        }
    },

    /**
     * Quick test of API connectivity
     */
    async testConnection(type = 'text') {
        try {
            const testPrompts = {
                text: 'Say hello in one word',
                image: 'A simple red circle',
                tts: 'Hello',
                audio: null // Would need audio file
            };
            
            if (type === 'audio') {
                throw new Error('Audio test requires audio file');
            }
            
            const result = await window.SmartAPI[type].generate?.(testPrompts[type]) || 
                          await window.SmartAPI[type].speak?.(testPrompts[type]);
            
            return {
                success: true,
                message: `${type} API connection successful`,
                result
            };
        } catch (error) {
            return {
                success: false,
                message: `${type} API connection failed: ${error.message}`
            };
        }
    },

    /**
     * Format API response for display
     */
    formatResponse(response, type) {
        switch (type) {
            case 'text':
                return response.choices?.[0]?.message?.content || response.text || response;
            case 'image':
                return response.data?.[0]?.url || response.url || response;
            case 'tts':
                return response.audio_url || response.url || response;
            case 'audio':
                return response.text || response.transcript || response;
            default:
                return response;
        }
    }
};

/**
 * Smart Collection Integration Helpers
 */
window.SmartAPI.collection = {
    /**
     * Initialize API integration for a Collection app
     */
    init(appName) {
        console.log(`✅ SmΔrt API Integration initialized for ${appName}`);
        
        // Listen for API settings changes
        window.addEventListener('smartApiSettingsChanged', (event) => {
            console.log(`API settings updated in ${appName}:`, event.detail);
        });
        
        return window.SmartAPI.utils.getStatus();
    },

    /**
     * Create API-enabled textarea with smart features
     */
    enhanceTextarea(textarea, options = {}) {
        const wrapper = document.createElement('div');
        wrapper.className = 'smart-api-textarea-wrapper';
        textarea.parentNode.insertBefore(wrapper, textarea);
        wrapper.appendChild(textarea);
        
        // Add AI buttons
        const toolbar = document.createElement('div');
        toolbar.className = 'smart-api-toolbar';
        toolbar.innerHTML = `
            <button class="smart-api-btn" data-action="improve" title="Improve text">✨ Improve</button>
            <button class="smart-api-btn" data-action="summarize" title="Summarize">📝 Summarize</button>
            <button class="smart-api-btn" data-action="translate" title="Translate">🌐 Translate</button>
            <button class="smart-api-btn" data-action="speak" title="Read aloud">🔊 Speak</button>
        `;
        wrapper.appendChild(toolbar);
        
        // Add event listeners
        toolbar.addEventListener('click', async (e) => {
            if (!e.target.classList.contains('smart-api-btn')) return;
            
            const action = e.target.dataset.action;
            const text = textarea.value;
            
            if (!text.trim()) {
                alert('Please enter some text first');
                return;
            }
            
            try {
                e.target.disabled = true;
                e.target.textContent = 'Processing...';
                
                let result;
                switch (action) {
                    case 'improve':
                        result = await window.SmartAPI.text.improve(text);
                        textarea.value = window.SmartAPI.utils.formatResponse(result, 'text');
                        break;
                    case 'summarize':
                        result = await window.SmartAPI.text.summarize(text);
                        textarea.value = window.SmartAPI.utils.formatResponse(result, 'text');
                        break;
                    case 'translate':
                        const language = options.defaultLanguage || prompt('Translate to which language?', 'Spanish');
                        if (language) {
                            result = await window.SmartAPI.text.translate(text, language);
                            textarea.value = window.SmartAPI.utils.formatResponse(result, 'text');
                        }
                        break;
                    case 'speak':
                        await window.SmartAPI.tts.speak(text);
                        break;
                }
            } catch (error) {
                alert(`Error: ${error.message}`);
            } finally {
                e.target.disabled = false;
                e.target.textContent = e.target.title;
            }
        });
        
        return wrapper;
    },

    /**
     * Add API status indicator to app
     */
    addStatusIndicator(container) {
        const indicator = document.createElement('div');
        indicator.className = 'smart-api-status';
        indicator.innerHTML = `
            <div class="api-status-header">🤖 AI Status</div>
            <div class="api-status-grid">
                <span class="status-item" data-type="text">📝 Text</span>
                <span class="status-item" data-type="image">🖼️ Image</span>
                <span class="status-item" data-type="tts">🔊 TTS</span>
                <span class="status-item" data-type="audio">🎙️ Audio</span>
            </div>
            <button class="api-settings-btn" onclick="SmartAPI.utils.openSettings()">⚙️ Settings</button>
        `;
        
        container.appendChild(indicator);
        
        // Update status indicators
        const updateStatus = () => {
            const status = window.SmartAPI.utils.getStatus();
            indicator.querySelectorAll('.status-item').forEach(item => {
                const type = item.dataset.type;
                const available = status[type + 'Available'];
                item.className = `status-item ${available ? 'available' : 'unavailable'}`;
            });
        };
        
        updateStatus();
        window.addEventListener('smartApiSettingsChanged', updateStatus);
        
        return indicator;
    }
};

console.log('✅ SmΔrt API Helper Functions loaded - Ready for all Collection apps');
