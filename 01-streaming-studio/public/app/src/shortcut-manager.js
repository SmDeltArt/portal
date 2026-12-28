/**
 * SmΔrt Shortcut Manager
 * Centralized, configurable keyboard shortcuts system
 * Standardized across SmDeltArt Collection apps
 * 
 * Design Principles:
 * - Alt + Key = UI/Panel toggles
 * - Shift + Key = Secondary/alternative actions  
 * - Ctrl + Shift + Key = Advanced actions (safe from browser)
 * - Single keys = Quick actions (context-aware)
 */

// Default shortcut configuration
// Changed from Alt+Key to Shift+Key to avoid browser/iframe conflicts
const DEFAULT_SHORTCUTS = {
    // Panel & UI Controls
    togglePanel: { key: 'Tab', alt: false, shift: false, ctrl: false, description: 'Toggle Control Panel' },
    toggleFullscreen: { key: 'F11', alt: false, shift: false, ctrl: false, description: 'Toggle Fullscreen' },
    showInfo: { key: '/', alt: false, shift: true, ctrl: false, description: 'Show Shortcuts Help (?)' },
    
    // Camera & Audio
    toggleCamera: { key: 'C', alt: false, shift: true, ctrl: false, description: 'Toggle Camera' },
    toggleMicrophone: { key: 'M', alt: false, shift: true, ctrl: false, description: 'Toggle Microphone' },
    toggleCameraVisibility: { key: 'H', alt: false, shift: true, ctrl: false, description: 'Hide/Show Camera' },
    
    // Recording
    toggleScreenRecording: { key: 'R', alt: false, shift: true, ctrl: false, description: 'Start/Stop Screen Recording' },
    startScreenRecordingInstant: { key: 'R', alt: false, shift: true, ctrl: true, description: 'Start Screen Recording (Instant)' },
    toggleAudioRecording: { key: 'A', alt: false, shift: true, ctrl: false, description: 'Toggle Audio Recording Panel' },
    quickAudioRecord: { key: 'A', alt: false, shift: true, ctrl: true, description: 'Quick Audio Record' },
    toggleIframeRecording: { key: 'I', alt: false, shift: true, ctrl: false, description: 'Start/Stop Content Recording' },
    pauseResume: { key: ' ', alt: false, shift: false, ctrl: false, description: 'Pause/Resume (Space)' },
    stopRecording: { key: 'Escape', alt: false, shift: false, ctrl: false, description: 'Stop Recording' },
    
    // Content
    loadContent: { key: 'Enter', alt: false, shift: true, ctrl: false, description: 'Load Content' },
    toggleEffectPanel: { key: 'G', alt: false, shift: true, ctrl: false, description: 'Toggle Effect Panel' },
    toggleRedactor: { key: 'T', alt: false, shift: true, ctrl: false, description: 'Toggle Text Redactor' },
    toggleDocumentReader: { key: 'D', alt: false, shift: true, ctrl: false, description: 'Toggle Document Reader' },
    toggleVoicePanel: { key: 'V', alt: false, shift: true, ctrl: false, description: 'Toggle Voice Recorder Panel' },
    
    // Tools
    toggleMaskEditor: { key: 'E', alt: false, shift: true, ctrl: false, description: 'Toggle Mask Editor' },
    openAPISettings: { key: 'S', alt: false, shift: true, ctrl: false, description: 'Open API Settings' },
    openClipboard: { key: 'B', alt: false, shift: true, ctrl: false, description: 'Open Clipboard Manager' },
    pasteFromClipboard: { key: 'V', alt: false, shift: true, ctrl: true, description: 'Paste from Clipboard' },
};

// Shortcut categories for UI display
const SHORTCUT_CATEGORIES = {
    'Panel & UI': ['togglePanel', 'toggleFullscreen', 'showInfo'],
    'Camera & Audio': ['toggleCamera', 'toggleMicrophone', 'toggleCameraVisibility'],
    'Recording': ['toggleScreenRecording', 'startScreenRecordingInstant', 'toggleAudioRecording', 'quickAudioRecord', 'toggleIframeRecording', 'toggleVoicePanel', 'pauseResume', 'stopRecording'],
    'Content': ['loadContent', 'toggleEffectPanel', 'toggleRedactor', 'toggleDocumentReader'],
    'Tools': ['toggleMaskEditor', 'openAPISettings', 'openClipboard', 'pasteFromClipboard'],
};

export default class ShortcutManager {
    constructor(app) {
        this.app = app;
        this.shortcuts = {};
        this.enabled = true;
        this.isRecordingShortcut = false;
        this.recordingCallback = null;
        
        this.loadShortcuts();
        this.bindGlobalHandler();
    }
    
    /**
     * Load shortcuts from localStorage or use defaults
     */
    loadShortcuts() {
        const saved = localStorage.getItem('smart_shortcuts');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                // Merge with defaults (in case new shortcuts were added)
                this.shortcuts = { ...DEFAULT_SHORTCUTS, ...parsed };
            } catch (e) {
                console.warn('Failed to parse saved shortcuts, using defaults');
                this.shortcuts = { ...DEFAULT_SHORTCUTS };
            }
        } else {
            this.shortcuts = { ...DEFAULT_SHORTCUTS };
        }
        console.log('⌨️ Shortcuts loaded:', Object.keys(this.shortcuts).length);
    }
    
    /**
     * Save shortcuts to localStorage
     */
    saveShortcuts() {
        localStorage.setItem('smart_shortcuts', JSON.stringify(this.shortcuts));
        console.log('⌨️ Shortcuts saved');
    }
    
    /**
     * Reset shortcuts to defaults
     */
    resetToDefaults() {
        this.shortcuts = { ...DEFAULT_SHORTCUTS };
        this.saveShortcuts();
        console.log('⌨️ Shortcuts reset to defaults');
    }
    
    /**
     * Format shortcut for display (e.g., "Alt+C", "Shift+R")
     */
    formatShortcut(shortcutId) {
        const sc = this.shortcuts[shortcutId];
        if (!sc) return '';
        
        const parts = [];
        if (sc.ctrl) parts.push('Ctrl');
        if (sc.alt) parts.push('Alt');
        if (sc.shift) parts.push('Shift');
        
        // Format special keys
        let keyDisplay = sc.key;
        if (sc.key === ' ') keyDisplay = 'Space';
        else if (sc.key === 'Escape') keyDisplay = 'Esc';
        else if (sc.key === 'Enter') keyDisplay = 'Enter';
        else if (sc.key === 'Tab') keyDisplay = 'Tab';
        else if (sc.key === '/') keyDisplay = '?';
        else keyDisplay = sc.key.toUpperCase();
        
        parts.push(keyDisplay);
        return parts.join('+');
    }
    
    /**
     * Get shortcut display string for button labels
     */
    getShortcutLabel(shortcutId) {
        return `(${this.formatShortcut(shortcutId)})`;
    }
    
    /**
     * Check if a keyboard event matches a shortcut
     */
    matchesShortcut(event, shortcutId) {
        const sc = this.shortcuts[shortcutId];
        if (!sc) return false;
        
        const keyMatch = event.key.toLowerCase() === sc.key.toLowerCase() ||
                         event.key === sc.key ||
                         (sc.key === '/' && event.key === '?');
        
        return keyMatch &&
               event.altKey === sc.alt &&
               event.shiftKey === sc.shift &&
               event.ctrlKey === sc.ctrl;
    }
    
    /**
     * Bind global keyboard handler
     */
    bindGlobalHandler() {
        document.addEventListener('keydown', (e) => {
            // Skip if shortcuts disabled
            if (!this.enabled) return;
            
            // Skip if in input fields (unless it's a modifier combo)
            const inInput = e.target.tagName === 'INPUT' || 
                           e.target.tagName === 'TEXTAREA' || 
                           e.target.tagName === 'SELECT' ||
                           e.target.isContentEditable;
            
            if (inInput && !e.altKey && !e.ctrlKey) return;
            
            // Handle shortcut recording mode
            if (this.isRecordingShortcut) {
                e.preventDefault();
                this.captureShortcut(e);
                return;
            }
            
            // Try to match and execute shortcuts
            this.handleShortcut(e);
        });
    }
    
    /**
     * Handle keyboard shortcut
     */
    handleShortcut(e) {
        // Block Ctrl+A to prevent iframe content selection issues
        if (e.ctrlKey && e.key.toLowerCase() === 'a' && !e.shiftKey && !e.altKey) {
            e.preventDefault();
            return;
        }
        
        // Panel & UI
        if (this.matchesShortcut(e, 'togglePanel')) {
            e.preventDefault();
            this.app.uiManager?.togglePanel();
            return;
        }
        
        if (this.matchesShortcut(e, 'toggleFullscreen')) {
            e.preventDefault();
            this.app.uiManager?.toggleFullscreen();
            return;
        }
        
        if (this.matchesShortcut(e, 'showInfo')) {
            e.preventDefault();
            this.showShortcutsHelp();
            return;
        }
        
        // Camera & Audio
        if (this.matchesShortcut(e, 'toggleCamera')) {
            e.preventDefault();
            this.app.cameraManager?.toggleCameraStream();
            return;
        }
        
        if (this.matchesShortcut(e, 'toggleMicrophone')) {
            e.preventDefault();
            this.app.cameraManager?.toggleMicrophone();
            return;
        }
        
        if (this.matchesShortcut(e, 'toggleCameraVisibility')) {
            e.preventDefault();
            this.app.cameraManager?.toggleCameraVisibility();
            return;
        }
        
        // Recording
        if (this.matchesShortcut(e, 'toggleScreenRecording')) {
            e.preventDefault();
            // Actually toggle screen recording, not voice panel
            if (this.app.isRecording) {
                this.app.recordingManager?.stopRecording();
            } else {
                this.app.recordingManager?.startRecording();
            }
            return;
        }
        
        if (this.matchesShortcut(e, 'startScreenRecordingInstant')) {
            e.preventDefault();
            if (!this.app.isRecording) {
                this.app.recordingManager?.startRecording();
            }
            return;
        }
        
        if (this.matchesShortcut(e, 'toggleAudioRecording')) {
            e.preventDefault();
            this.app.voiceRecorderManager?.togglePanel();
            return;
        }
        
        if (this.matchesShortcut(e, 'quickAudioRecord')) {
            e.preventDefault();
            if (!this.app.isRecording) {
                this.app.voiceRecorderManager?.toggleRecording('quick');
            }
            return;
        }
        
        if (this.matchesShortcut(e, 'toggleIframeRecording')) {
            e.preventDefault();
            this.app.iframeRecorder?.toggleIframeRecording();
            return;
        }
        
        if (this.matchesShortcut(e, 'pauseResume')) {
            e.preventDefault();
            if (this.app.isRecording) {
                this.app.recordingManager?.togglePause();
            } else {
                this.app.cameraManager?.toggleCameraVisibility();
            }
            return;
        }
        
        if (this.matchesShortcut(e, 'stopRecording')) {
            e.preventDefault();
            if (this.app.isRecording) {
                this.app.recordingManager?.stopRecording();
            } else if (document.fullscreenElement) {
                document.exitFullscreen();
            }
            return;
        }
        
        // Content
        if (this.matchesShortcut(e, 'loadContent')) {
            e.preventDefault();
            this.app.loadContent?.();
            return;
        }
        
        if (this.matchesShortcut(e, 'toggleEffectPanel')) {
            e.preventDefault();
            this.app.imageDisplayManager?.togglePanel();
            return;
        }
        
        if (this.matchesShortcut(e, 'toggleRedactor')) {
            e.preventDefault();
            this.app.smartRedactorManager?.togglePanel();
            return;
        }
        
        if (this.matchesShortcut(e, 'toggleDocumentReader')) {
            e.preventDefault();
            window.documentReaderManager?.togglePanel();
            return;
        }
        
        if (this.matchesShortcut(e, 'toggleVoicePanel')) {
            e.preventDefault();
            this.app.voiceRecorderManager?.togglePanel();
            return;
        }
        
        // Tools
        if (this.matchesShortcut(e, 'toggleMaskEditor')) {
            e.preventDefault();
            this.app.openMaskEditorWithPicker?.();
            return;
        }
        
        if (this.matchesShortcut(e, 'openAPISettings')) {
            e.preventDefault();
            this.app.uiManager?.openWidgetPopup('api-settings');
            return;
        }
        
        if (this.matchesShortcut(e, 'openClipboard')) {
            e.preventDefault();
            this.app.uiManager?.openWidgetPopup('clipboard');
            return;
        }
        
        if (this.matchesShortcut(e, 'pasteFromClipboard')) {
            e.preventDefault();
            this.app.handleClipboardImport?.();
            return;
        }
    }
    
    /**
     * Start recording a new shortcut
     */
    startRecordingShortcut(shortcutId, callback) {
        this.isRecordingShortcut = true;
        this.recordingShortcutId = shortcutId;
        this.recordingCallback = callback;
        console.log(`⌨️ Recording shortcut for: ${shortcutId}`);
    }
    
    /**
     * Capture a shortcut during recording mode
     */
    captureShortcut(e) {
        // Ignore modifier-only presses
        if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
        
        const newShortcut = {
            key: e.key,
            alt: e.altKey,
            shift: e.shiftKey,
            ctrl: e.ctrlKey,
            description: this.shortcuts[this.recordingShortcutId]?.description || ''
        };
        
        // Check for conflicts
        const conflict = this.checkConflict(newShortcut, this.recordingShortcutId);
        if (conflict) {
            console.warn(`⌨️ Shortcut conflict with: ${conflict}`);
            if (this.recordingCallback) {
                this.recordingCallback(null, conflict);
            }
        } else {
            this.shortcuts[this.recordingShortcutId] = newShortcut;
            this.saveShortcuts();
            console.log(`⌨️ Shortcut saved: ${this.formatShortcut(this.recordingShortcutId)}`);
            if (this.recordingCallback) {
                this.recordingCallback(newShortcut, null);
            }
        }
        
        this.isRecordingShortcut = false;
        this.recordingShortcutId = null;
        this.recordingCallback = null;
    }
    
    /**
     * Check if a shortcut conflicts with existing ones
     */
    checkConflict(newShortcut, excludeId) {
        for (const [id, sc] of Object.entries(this.shortcuts)) {
            if (id === excludeId) continue;
            if (sc.key.toLowerCase() === newShortcut.key.toLowerCase() &&
                sc.alt === newShortcut.alt &&
                sc.shift === newShortcut.shift &&
                sc.ctrl === newShortcut.ctrl) {
                return id;
            }
        }
        return null;
    }
    
    /**
     * Cancel shortcut recording
     */
    cancelRecording() {
        this.isRecordingShortcut = false;
        this.recordingShortcutId = null;
        this.recordingCallback = null;
    }
    
    /**
     * Initialize inline shortcut edit buttons in the control panel
     */
    initializeInlineEditors() {
        const editBtns = document.querySelectorAll('.shortcut-edit-btn[data-shortcut]');
        editBtns.forEach(btn => {
            const shortcutId = btn.dataset.shortcut;
            
            // Set initial text
            btn.textContent = this.formatShortcut(shortcutId);
            btn.style.cssText = `
                background: rgba(74, 222, 128, 0.15);
                border: 1px solid rgba(74, 222, 128, 0.4);
                color: #4ade80;
                font-family: monospace;
                font-size: 10px;
                padding: 3px 8px;
                border-radius: 4px;
                cursor: pointer;
                transition: all 0.2s ease;
                min-width: 60px;
                text-align: center;
            `;
            
            btn.addEventListener('click', () => {
                this.editShortcutInline(btn, shortcutId);
            });
            
            btn.addEventListener('mouseenter', () => {
                btn.style.background = 'rgba(74, 222, 128, 0.3)';
                btn.style.borderColor = '#4ade80';
            });
            
            btn.addEventListener('mouseleave', () => {
                if (!btn.classList.contains('recording')) {
                    btn.style.background = 'rgba(74, 222, 128, 0.15)';
                    btn.style.borderColor = 'rgba(74, 222, 128, 0.4)';
                }
            });
        });
        
        console.log(`⌨️ Initialized ${editBtns.length} inline shortcut editors`);
    }
    
    /**
     * Edit a shortcut inline (press any key to set)
     */
    editShortcutInline(btn, shortcutId) {
        // Cancel any existing recording
        if (this.isRecordingShortcut) {
            this.cancelRecording();
            document.querySelectorAll('.shortcut-edit-btn.recording').forEach(b => {
                b.classList.remove('recording');
                b.textContent = this.formatShortcut(b.dataset.shortcut);
                b.style.background = 'rgba(74, 222, 128, 0.15)';
            });
        }
        
        btn.classList.add('recording');
        btn.textContent = '⌨️ Press key...';
        btn.style.background = 'rgba(255, 193, 7, 0.3)';
        btn.style.borderColor = '#ffc107';
        btn.style.color = '#ffc107';
        
        this.startRecordingShortcut(shortcutId, (newShortcut, conflict) => {
            btn.classList.remove('recording');
            
            if (conflict) {
                btn.textContent = '⚠️ Conflict!';
                btn.style.background = 'rgba(244, 67, 54, 0.3)';
                btn.style.color = '#f44336';
                
                setTimeout(() => {
                    btn.textContent = this.formatShortcut(shortcutId);
                    btn.style.background = 'rgba(74, 222, 128, 0.15)';
                    btn.style.borderColor = 'rgba(74, 222, 128, 0.4)';
                    btn.style.color = '#4ade80';
                }, 1500);
            } else {
                btn.textContent = this.formatShortcut(shortcutId);
                btn.style.background = 'rgba(74, 222, 128, 0.3)';
                btn.style.color = '#4ade80';
                btn.style.borderColor = '#4ade80';
                
                // Flash success
                setTimeout(() => {
                    btn.style.background = 'rgba(74, 222, 128, 0.15)';
                    btn.style.borderColor = 'rgba(74, 222, 128, 0.4)';
                }, 500);
                
                // Update app labels if available
                if (this.app && this.app.updateShortcutLabels) {
                    this.app.updateShortcutLabels();
                }
            }
        });
    }
    
    /**
     * Update all inline shortcut displays
     */
    updateInlineDisplays() {
        const editBtns = document.querySelectorAll('.shortcut-edit-btn[data-shortcut]');
        editBtns.forEach(btn => {
            const shortcutId = btn.dataset.shortcut;
            btn.textContent = this.formatShortcut(shortcutId);
        });
    }
    
    /**
     * Show shortcuts help overlay - EDITABLE version
     */
    showShortcutsHelp() {
        // Remove existing help overlay
        const existing = document.getElementById('shortcuts-help-overlay');
        if (existing) {
            existing.remove();
            return;
        }
        
        const overlay = document.createElement('div');
        overlay.id = 'shortcuts-help-overlay';
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.85);
            backdrop-filter: blur(10px);
            z-index: 100000;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: 'Segoe UI', sans-serif;
        `;
        
        let html = `
            <div style="
                background: linear-gradient(135deg, #1a1a2e, #16213e);
                border: 1px solid rgba(255,255,255,0.2);
                border-radius: 12px;
                padding: 24px;
                max-width: 650px;
                max-height: 85vh;
                overflow-y: auto;
                color: #fff;
            ">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                    <h2 style="margin: 0; font-size: 20px;">⌨️ Edit Keyboard Shortcuts</h2>
                    <button id="shortcuts-help-close" style="
                        background: rgba(255,255,255,0.1);
                        border: none;
                        color: #fff;
                        font-size: 18px;
                        width: 32px;
                        height: 32px;
                        border-radius: 6px;
                        cursor: pointer;
                    ">×</button>
                </div>
                
                <p style="font-size: 12px; color: #888; margin-bottom: 16px;">
                    Click any shortcut to change it. Use simple keys (1-9, F1-F12) to avoid conflicts.
                </p>
        `;
        
        for (const [category, shortcuts] of Object.entries(SHORTCUT_CATEGORIES)) {
            html += `<h3 style="margin: 16px 0 8px; font-size: 13px; color: #6d9eeb; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px;">${category}</h3>`;
            html += `<div style="display: grid; grid-template-columns: 1fr auto; gap: 8px 16px; align-items: center;">`;
            
            for (const id of shortcuts) {
                const sc = this.shortcuts[id];
                if (!sc) continue;
                html += `
                    <div style="font-size: 12px; color: #ccc;">${sc.description}</div>
                    <button class="shortcut-modal-edit" data-shortcut="${id}" style="
                        background: rgba(74, 222, 128, 0.15);
                        border: 1px solid rgba(74, 222, 128, 0.4);
                        color: #4ade80;
                        font-family: monospace;
                        font-size: 11px;
                        padding: 4px 12px;
                        border-radius: 4px;
                        cursor: pointer;
                        min-width: 80px;
                        text-align: center;
                        transition: all 0.2s ease;
                    ">${this.formatShortcut(id)}</button>
                `;
            }
            html += `</div>`;
        }
        
        html += `
                <div style="display: flex; gap: 10px; margin-top: 20px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,0.1);">
                    <button id="shortcuts-export" style="
                        flex: 1;
                        background: rgba(102, 126, 234, 0.2);
                        border: 1px solid rgba(102, 126, 234, 0.4);
                        color: #667eea;
                        padding: 10px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 12px;
                    ">💾 Export</button>
                    <button id="shortcuts-import" style="
                        flex: 1;
                        background: rgba(102, 126, 234, 0.2);
                        border: 1px solid rgba(102, 126, 234, 0.4);
                        color: #667eea;
                        padding: 10px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 12px;
                    ">📂 Import</button>
                </div>
                <input type="file" id="shortcuts-import-input" accept=".json" style="display: none;">
                
                <div style="display: flex; gap: 10px; margin-top: 10px;">
                    <button id="shortcuts-reset-all" style="
                        flex: 1;
                        background: rgba(244, 67, 54, 0.2);
                        border: 1px solid rgba(244, 67, 54, 0.4);
                        color: #f44336;
                        padding: 10px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 12px;
                    ">🔄 Reset All to Defaults</button>
                    <button id="shortcuts-close-save" style="
                        flex: 1;
                        background: rgba(74, 222, 128, 0.2);
                        border: 1px solid rgba(74, 222, 128, 0.4);
                        color: #4ade80;
                        padding: 10px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 12px;
                    ">✅ Done</button>
                </div>
                
                <p style="margin-top: 12px; font-size: 10px; color: #666; text-align: center;">
                    💡 Tip: Use number keys (1-9), function keys (F1-F12), or Ctrl+Shift combos to avoid browser conflicts
                </p>
            </div>
        `;
        
        overlay.innerHTML = html;
        document.body.appendChild(overlay);
        
        // Bind edit buttons in modal
        overlay.querySelectorAll('.shortcut-modal-edit').forEach(btn => {
            btn.addEventListener('click', () => {
                this.editShortcutInline(btn, btn.dataset.shortcut);
            });
            
            btn.addEventListener('mouseenter', () => {
                if (!btn.classList.contains('recording')) {
                    btn.style.background = 'rgba(74, 222, 128, 0.3)';
                }
            });
            
            btn.addEventListener('mouseleave', () => {
                if (!btn.classList.contains('recording')) {
                    btn.style.background = 'rgba(74, 222, 128, 0.15)';
                }
            });
        });
        
        // Reset all button
        document.getElementById('shortcuts-reset-all').addEventListener('click', () => {
            if (confirm('Reset ALL shortcuts to defaults?')) {
                this.resetToDefaults();
                // Update all buttons in modal
                overlay.querySelectorAll('.shortcut-modal-edit').forEach(btn => {
                    btn.textContent = this.formatShortcut(btn.dataset.shortcut);
                });
                // Update inline buttons too
                this.updateInlineDisplays();
                if (this.app && this.app.updateShortcutLabels) {
                    this.app.updateShortcutLabels();
                }
            }
        });
        
        // Export button in modal
        document.getElementById('shortcuts-export').addEventListener('click', () => {
            if (this.app && this.app.exportShortcuts) {
                this.app.exportShortcuts();
            }
        });
        
        // Import button in modal
        const importBtn = document.getElementById('shortcuts-import');
        const importInput = document.getElementById('shortcuts-import-input');
        importBtn.addEventListener('click', () => importInput.click());
        importInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file && this.app && this.app.importShortcuts) {
                await this.app.importShortcuts(file);
                // Update all buttons in modal after import
                overlay.querySelectorAll('.shortcut-modal-edit').forEach(btn => {
                    btn.textContent = this.formatShortcut(btn.dataset.shortcut);
                });
            }
            importInput.value = '';
        });
        
        // Close handlers
        const closeOverlay = () => {
            this.cancelRecording();
            overlay.remove();
        };
        
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeOverlay();
        });
        document.getElementById('shortcuts-help-close').addEventListener('click', closeOverlay);
        document.getElementById('shortcuts-close-save').addEventListener('click', closeOverlay);
    }
    
    /**
     * Get shortcuts config for export
     */
    exportConfig() {
        return JSON.stringify(this.shortcuts, null, 2);
    }
    
    /**
     * Import shortcuts config
     */
    importConfig(jsonString) {
        try {
            const config = JSON.parse(jsonString);
            this.shortcuts = { ...DEFAULT_SHORTCUTS, ...config };
            this.saveShortcuts();
            return true;
        } catch (e) {
            console.error('Failed to import shortcuts:', e);
            return false;
        }
    }
    
    /**
     * Get all shortcuts for UI rendering
     */
    getAllShortcuts() {
        return { shortcuts: this.shortcuts, categories: SHORTCUT_CATEGORIES };
    }
}

// Export for global access
export { DEFAULT_SHORTCUTS, SHORTCUT_CATEGORIES };
