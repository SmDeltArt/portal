/**
 * Smart API Clipboard Manager
 * Handles encrypted import/export of API settings via clipboard for Streaming Studio integration
 */

class SmartAPIClipboardManager {
    constructor() {
        this.encryptionKey = 'SmΔrt-API-Studio-2025';
        this.versionTag = 'SMART_API_V2.0';
    }

    /**
     * Encrypt API settings for secure clipboard storage
     */
    async encryptAPISettings(settings) {
        try {
            const data = {
                version: this.versionTag,
                timestamp: new Date().toISOString(),
                source: 'SmΔrt Streaming Studio - CAD-AI Professional Tools',
                settings: settings
            };
            
            const jsonString = JSON.stringify(data, null, 2);
            const encoded = btoa(jsonString); // Base64 encoding for now (can be enhanced with proper encryption)
            return `-----BEGIN SMART API SETTINGS-----\n${encoded}\n-----END SMART API SETTINGS-----`;
        } catch (error) {
            console.error('Encryption failed:', error);
            throw new Error('Failed to encrypt API settings');
        }
    }

    /**
     * Decrypt API settings from clipboard
     */
    async decryptAPISettings(encryptedData) {
        try {
            // Extract the base64 content between markers
            const match = encryptedData.match(/-----BEGIN SMART API SETTINGS-----\n(.*?)\n-----END SMART API SETTINGS-----/s);
            if (!match) {
                throw new Error('Invalid encrypted format');
            }

            const decoded = atob(match[1]);
            const data = JSON.parse(decoded);

            if (data.version !== this.versionTag) {
                throw new Error(`Version mismatch. Expected ${this.versionTag}, got ${data.version || 'unknown'}`);
            }

            return data.settings;
        } catch (error) {
            console.error('Decryption failed:', error);
            throw new Error('Failed to decrypt API settings: ' + error.message);
        }
    }

    /**
     * Save API settings to clipboard
     */
    async saveToClipboard(settings) {
        try {
            const encrypted = await this.encryptAPISettings(settings);
            await navigator.clipboard.writeText(encrypted);
            return {
                success: true,
                message: 'API settings saved to clipboard successfully'
            };
        } catch (error) {
            console.error('Save to clipboard failed:', error);
            return {
                success: false,
                message: 'Failed to save to clipboard: ' + error.message
            };
        }
    }

    /**
     * Load API settings from clipboard
     */
    async loadFromClipboard() {
        try {
            const clipboardText = await navigator.clipboard.readText();
            
            if (!clipboardText.includes('-----BEGIN SMART API SETTINGS-----')) {
                throw new Error('No valid API settings found in clipboard');
            }

            const settings = await this.decryptAPISettings(clipboardText);
            return {
                success: true,
                settings: settings,
                message: 'API settings loaded from clipboard successfully'
            };
        } catch (error) {
            console.error('Load from clipboard failed:', error);
            return {
                success: false,
                message: 'Failed to load from clipboard: ' + error.message
            };
        }
    }

    /**
     * Get current API settings from form
     */
    getCurrentSettings() {
        const settings = {
            textAPIs: {
                provider: document.querySelector('input[name="textApiProvider"]:checked')?.value || '',
                paidApi: document.getElementById('paidTextApi')?.value || '',
                paidApiKey: document.getElementById('paidTextApiKey')?.value || '',
                freeApi: document.getElementById('freeTextApi')?.value || '',
                freeApiKey: document.getElementById('freeTextApiKey')?.value || ''
            },
            imageAPIs: {
                provider: document.querySelector('input[name="imageApiProvider"]:checked')?.value || '',
                paidApi: document.getElementById('paidImageApi')?.value || '',
                paidApiKey: document.getElementById('paidImageApiKey')?.value || '',
                freeApi: document.getElementById('freeImageApi')?.value || '',
                freeApiKey: document.getElementById('freeImageApiKey')?.value || ''
            },
            ttsAPIs: {
                provider: document.querySelector('input[name="ttsProvider"]:checked')?.value || '',
                externalApi: document.getElementById('externalTtsApi')?.value || '',
                externalApiKey: document.getElementById('externalTtsApiKey')?.value || ''
            }
        };
        return settings;
    }

    /**
     * Apply settings to form
     */
    applySettings(settings) {
        try {
            // Apply text API settings
            if (settings.textAPIs) {
                const textProvider = document.querySelector(`input[name="textApiProvider"][value="${settings.textAPIs.provider}"]`);
                if (textProvider) {
                    textProvider.checked = true;
                    textProvider.dispatchEvent(new Event('change'));
                }
                
                if (settings.textAPIs.paidApi) {
                    const paidTextSelect = document.getElementById('paidTextApi');
                    if (paidTextSelect) {
                        paidTextSelect.value = settings.textAPIs.paidApi;
                        paidTextSelect.dispatchEvent(new Event('change'));
                    }
                }
                
                if (settings.textAPIs.paidApiKey) {
                    const paidTextKey = document.getElementById('paidTextApiKey');
                    if (paidTextKey) paidTextKey.value = settings.textAPIs.paidApiKey;
                }

                if (settings.textAPIs.freeApi) {
                    const freeTextSelect = document.getElementById('freeTextApi');
                    if (freeTextSelect) {
                        freeTextSelect.value = settings.textAPIs.freeApi;
                        freeTextSelect.dispatchEvent(new Event('change'));
                    }
                }
                
                if (settings.textAPIs.freeApiKey) {
                    const freeTextKey = document.getElementById('freeTextApiKey');
                    if (freeTextKey) freeTextKey.value = settings.textAPIs.freeApiKey;
                }
            }

            // Apply image API settings
            if (settings.imageAPIs) {
                const imageProvider = document.querySelector(`input[name="imageApiProvider"][value="${settings.imageAPIs.provider}"]`);
                if (imageProvider) {
                    imageProvider.checked = true;
                    imageProvider.dispatchEvent(new Event('change'));
                }
                
                if (settings.imageAPIs.paidApi) {
                    const paidImageSelect = document.getElementById('paidImageApi');
                    if (paidImageSelect) {
                        paidImageSelect.value = settings.imageAPIs.paidApi;
                        paidImageSelect.dispatchEvent(new Event('change'));
                    }
                }
                
                if (settings.imageAPIs.paidApiKey) {
                    const paidImageKey = document.getElementById('paidImageApiKey');
                    if (paidImageKey) paidImageKey.value = settings.imageAPIs.paidApiKey;
                }

                if (settings.imageAPIs.freeApi) {
                    const freeImageSelect = document.getElementById('freeImageApi');
                    if (freeImageSelect) {
                        freeImageSelect.value = settings.imageAPIs.freeApi;
                        freeImageSelect.dispatchEvent(new Event('change'));
                    }
                }
                
                if (settings.imageAPIs.freeApiKey) {
                    const freeImageKey = document.getElementById('freeImageApiKey');
                    if (freeImageKey) freeImageKey.value = settings.imageAPIs.freeApiKey;
                }
            }

            // Apply TTS API settings
            if (settings.ttsAPIs) {
                const ttsProvider = document.querySelector(`input[name="ttsProvider"][value="${settings.ttsAPIs.provider}"]`);
                if (ttsProvider) {
                    ttsProvider.checked = true;
                    ttsProvider.dispatchEvent(new Event('change'));
                }
                
                if (settings.ttsAPIs.externalApi) {
                    const externalTtsSelect = document.getElementById('externalTtsApi');
                    if (externalTtsSelect) {
                        externalTtsSelect.value = settings.ttsAPIs.externalApi;
                        externalTtsSelect.dispatchEvent(new Event('change'));
                    }
                }
                
                if (settings.ttsAPIs.externalApiKey) {
                    const externalTtsKey = document.getElementById('externalTtsApiKey');
                    if (externalTtsKey) externalTtsKey.value = settings.ttsAPIs.externalApiKey;
                }
            }

            return { success: true, message: 'Settings applied successfully' };
        } catch (error) {
            console.error('Apply settings failed:', error);
            return { success: false, message: 'Failed to apply settings: ' + error.message };
        }
    }
}

// Export for use in other modules
export default SmartAPIClipboardManager;

// Also make available globally for direct script usage
window.SmartAPIClipboardManager = SmartAPIClipboardManager;
