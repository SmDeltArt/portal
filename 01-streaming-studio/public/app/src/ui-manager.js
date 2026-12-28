export default class UIManager {
    constructor(app) {
        this.app = app;
        this.panelCollapsed = false;
        this.ffmpegWasmAvailable = false;
        
        // Active Items System for tracking displayed content
        this.activeItems = [];
        this.activeItemCounter = 0;
        this.shortcutInputBuffer = '';
        this.shortcutInputTimeout = null;
        
        this.initializePanelToggle();
        this.initializeInfoModal();
        this.initializeFullscreenHandler();
        this.initializeActiveItemsSystem();
        this.checkFFmpegWasmAvailability();
        this.initializeReadSelectionFeature();
    }
    
    // ========================================
    // Active Items System
    // ========================================
    
    initializeActiveItemsSystem() {
        // Get DOM references
        this.activeItemsList = document.getElementById('activeItemsList');
        this.activeCount = document.getElementById('activeCount');
        
        // Initialize keyboard shortcuts for active items (Shift+1-9, Numpad 1-9)
        this.initializeActiveItemShortcuts();
        
        // Initialize toast notification container
        this.initializeToastContainer();
        
        console.log('✅ Active Items System initialized');
    }
    
    /**
     * Initialize toast notification container
     */
    initializeToastContainer() {
        if (!document.getElementById('toastContainer')) {
            const container = document.createElement('div');
            container.id = 'toastContainer';
            container.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 99999;
                display: flex;
                flex-direction: column;
                gap: 8px;
                pointer-events: none;
            `;
            document.body.appendChild(container);
        }
        
        // Initialize toast toggle from settings
        this.initializeToastToggle();
    }
    
    /**
     * Initialize toast visibility toggle
     */
    initializeToastToggle() {
        const toggle = document.getElementById('showToastsToggle');
        if (!toggle) return;
        
        // Load saved preference (default: show toasts = true, so muted = false)
        const savedPref = localStorage.getItem('show_toasts');
        const showToasts = savedPref === null ? true : savedPref === 'true';
        
        toggle.checked = showToasts;
        this.toastsMuted = !showToasts;
        
        // Wire up change event
        toggle.addEventListener('change', () => {
            this.toastsMuted = !toggle.checked;
            localStorage.setItem('show_toasts', toggle.checked.toString());
        });
    }
    
    /**
     * Show a toast notification (replaces console.log for user-visible messages)
     * @param {string} message - Message to display
     * @param {string} type - 'info', 'success', 'warning', 'error'
     * @param {number} duration - Duration in ms (default: auto-calculated based on message length)
     */
    showToast(message, type = 'info', duration = null) {
        // Check if toasts are muted (tutorial/recording mode)
        if (this.toastsMuted) return;
        
        const container = document.getElementById('toastContainer');
        if (!container) return;
        
        // Auto-calculate duration based on message length if not provided
        // Min 2500ms, add ~50ms per character for longer messages
        if (duration === null) {
            duration = Math.max(2500, Math.min(6000, 1500 + message.length * 50));
        }
        
        const toast = document.createElement('div');
        toast.className = `smart-toast smart-toast-${type}`;
        
        const icons = {
            info: 'ℹ️',
            success: '✅',
            warning: '⚠️',
            error: '❌'
        };
        
        const colors = {
            info: 'linear-gradient(135deg, rgba(59, 130, 246, 0.95), rgba(37, 99, 235, 0.95))',
            success: 'linear-gradient(135deg, rgba(34, 197, 94, 0.95), rgba(22, 163, 74, 0.95))',
            warning: 'linear-gradient(135deg, rgba(245, 158, 11, 0.95), rgba(217, 119, 6, 0.95))',
            error: 'linear-gradient(135deg, rgba(239, 68, 68, 0.95), rgba(220, 38, 38, 0.95))'
        };
        
        toast.style.cssText = `
            background: ${colors[type] || colors.info};
            color: white;
            padding: 10px 16px;
            border-radius: 8px;
            font-size: 13px;
            font-weight: 500;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            display: flex;
            align-items: center;
            gap: 8px;
            animation: toastSlideIn 0.3s ease-out;
            pointer-events: auto;
            max-width: 350px;
        `;
        
        toast.innerHTML = `<span>${icons[type] || icons.info}</span><span>${message}</span>`;
        
        // Add animation keyframes if not exists
        if (!document.getElementById('toastAnimations')) {
            const style = document.createElement('style');
            style.id = 'toastAnimations';
            style.textContent = `
                @keyframes toastSlideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                @keyframes toastSlideOut {
                    from { transform: translateX(0); opacity: 1; }
                    to { transform: translateX(100%); opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
        
        container.appendChild(toast);
        
        // Auto-remove after duration
        setTimeout(() => {
            toast.style.animation = 'toastSlideOut 0.3s ease-in forwards';
            setTimeout(() => toast.remove(), 300);
        }, duration);
    }
    
    /**
     * Mute toast notifications (for tutorial/recording mode)
     * @param {boolean} muted - Whether to mute toasts
     */
    setToastsMuted(muted) {
        this.toastsMuted = !!muted;
        console.log(`🔔 Toasts ${muted ? 'muted' : 'unmuted'} (Tutorial Mode: ${muted ? 'ON' : 'OFF'})`);
    }
    
    /**
     * Toggle toast mute state
     * @returns {boolean} New muted state
     */
    toggleToastsMuted() {
        this.toastsMuted = !this.toastsMuted;
        console.log(`🔔 Toasts ${this.toastsMuted ? 'muted' : 'unmuted'} (Tutorial Mode: ${this.toastsMuted ? 'ON' : 'OFF'})`);
        return this.toastsMuted;
    }
    
    // ========================================
    // Read Selection Feature
    // ========================================
    
    /**
     * Initialize the floating read icon for text selection
     * Shows a read button when user selects text anywhere in the app
     */
    initializeReadSelectionFeature() {
        // Create floating read button
        this.readSelectionBtn = document.createElement('button');
        this.readSelectionBtn.id = 'readSelectionBtn';
        this.readSelectionBtn.innerHTML = '🔊';
        this.readSelectionBtn.title = 'Read selected text';
        this.readSelectionBtn.style.cssText = `
            position: fixed;
            display: none;
            z-index: 100000;
            width: 36px;
            height: 36px;
            border-radius: 50%;
            border: none;
            background: linear-gradient(135deg, #667eea, #764ba2);
            color: white;
            font-size: 16px;
            cursor: pointer;
            box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
            transition: transform 0.2s, box-shadow 0.2s;
            pointer-events: auto;
        `;
        document.body.appendChild(this.readSelectionBtn);
        
        // Store current selected text
        this.currentSelectedText = '';
        this.currentSelectionSpeech = null;
        
        // Add hover effect
        this.readSelectionBtn.addEventListener('mouseenter', () => {
            this.readSelectionBtn.style.transform = 'scale(1.1)';
            this.readSelectionBtn.style.boxShadow = '0 6px 16px rgba(102, 126, 234, 0.5)';
        });
        this.readSelectionBtn.addEventListener('mouseleave', () => {
            this.readSelectionBtn.style.transform = 'scale(1)';
            this.readSelectionBtn.style.boxShadow = '0 4px 12px rgba(102, 126, 234, 0.4)';
        });
        
        // Click handler to read text
        this.readSelectionBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.readSelectedText();
        });
        
        // Listen for text selection changes on main document
        document.addEventListener('selectionchange', () => {
            this.handleSelectionChange();
        });
        
        // Also listen on mouseup to catch iframe selections
        document.addEventListener('mouseup', () => {
            setTimeout(() => this.checkAllSelectionsForTTS(), 50);
        });
        
        // Attach listeners to iframes when they load
        this.attachIframeSelectionListeners();
        
        // Observe DOM for new iframes
        this.observeForNewIframes();
        
        // Hide on click outside
        document.addEventListener('mousedown', (e) => {
            if (e.target !== this.readSelectionBtn && !this.readSelectionBtn.contains(e.target)) {
                // Delay hide to allow click on button
                setTimeout(() => {
                    if (!this.hasAnySelection()) {
                        this.hideReadSelectionBtn();
                    }
                }, 100);
            }
        });
        
        console.log('✅ Read Selection Feature initialized');
    }
    
    /**
     * Check if there's any selection anywhere (main doc or iframes)
     */
    hasAnySelection() {
        // Check main document
        const mainSelection = window.getSelection();
        if (mainSelection && mainSelection.toString().trim().length > 0) {
            return true;
        }
        
        // Check iframes
        const iframes = document.querySelectorAll('iframe');
        for (const iframe of iframes) {
            try {
                const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
                if (iframeDoc) {
                    const iframeSelection = iframeDoc.getSelection?.() || iframe.contentWindow?.getSelection?.();
                    if (iframeSelection && iframeSelection.toString().trim().length > 0) {
                        return true;
                    }
                }
            } catch (e) {
                // Cross-origin iframe, skip
            }
        }
        
        return false;
    }
    
    /**
     * Attach selection listeners to all accessible iframes
     */
    attachIframeSelectionListeners() {
        const iframes = document.querySelectorAll('iframe');
        iframes.forEach(iframe => this.attachToIframe(iframe));
    }
    
    /**
     * Attach selection listener to a single iframe
     */
    attachToIframe(iframe) {
        // Skip if already attached
        if (iframe.dataset.ttsAttached) return;
        
        const attachListener = () => {
            try {
                const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
                const iframeWin = iframe.contentWindow;
                
                if (iframeDoc && iframeWin) {
                    // Mark as attached
                    iframe.dataset.ttsAttached = 'true';
                    
                    // Listen for selection changes in iframe
                    iframeDoc.addEventListener('selectionchange', () => {
                        this.handleIframeSelectionChange(iframe);
                    });
                    
                    // Also on mouseup for better detection
                    iframeDoc.addEventListener('mouseup', () => {
                        setTimeout(() => this.handleIframeSelectionChange(iframe), 50);
                    });
                    
                    console.log('✅ TTS selection listener attached to iframe');
                }
            } catch (e) {
                // Cross-origin iframe, can't access
                console.log('ℹ️ Cannot attach TTS to cross-origin iframe');
            }
        };
        
        // Try immediately and on load
        attachListener();
        iframe.addEventListener('load', attachListener);
    }
    
    /**
     * Observe DOM for new iframes and attach listeners
     */
    observeForNewIframes() {
        const observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeName === 'IFRAME') {
                        this.attachToIframe(node);
                    } else if (node.querySelectorAll) {
                        const iframes = node.querySelectorAll('iframe');
                        iframes.forEach(iframe => this.attachToIframe(iframe));
                    }
                }
            }
        });
        
        observer.observe(document.body, { childList: true, subtree: true });
    }
    
    /**
     * Check all documents for selections (main + iframes)
     */
    checkAllSelectionsForTTS() {
        // First check main document
        const mainSelection = window.getSelection();
        if (mainSelection && mainSelection.toString().trim().length > 0) {
            this.handleSelectionChange();
            return;
        }
        
        // Then check iframes
        const iframes = document.querySelectorAll('iframe');
        for (const iframe of iframes) {
            try {
                const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
                if (iframeDoc) {
                    const iframeSelection = iframeDoc.getSelection?.() || iframe.contentWindow?.getSelection?.();
                    if (iframeSelection && iframeSelection.toString().trim().length > 0) {
                        this.handleIframeSelectionChange(iframe);
                        return;
                    }
                }
            } catch (e) {
                // Cross-origin, skip
            }
        }
    }
    
    /**
     * Handle selection change inside an iframe
     */
    handleIframeSelectionChange(iframe) {
        try {
            const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
            const iframeWin = iframe.contentWindow;
            
            if (!iframeDoc || !iframeWin) return;
            
            const selection = iframeDoc.getSelection?.() || iframeWin.getSelection?.();
            const selectedText = selection?.toString().trim() || '';
            
            if (selectedText.length > 0 && selection.rangeCount > 0) {
                this.currentSelectedText = selectedText;
                
                // Get selection rect in iframe coordinates
                const range = selection.getRangeAt(0);
                const rangeRect = range.getBoundingClientRect();
                
                // Get iframe position in main document
                const iframeRect = iframe.getBoundingClientRect();
                
                // Calculate position relative to main viewport
                const rect = {
                    left: iframeRect.left + rangeRect.left,
                    top: iframeRect.top + rangeRect.top,
                    right: iframeRect.left + rangeRect.right,
                    bottom: iframeRect.top + rangeRect.bottom,
                    width: rangeRect.width,
                    height: rangeRect.height
                };
                
                // Position button above the selection
                const btnX = rect.left + (rect.width / 2) - 18;
                const btnY = rect.top - 45;
                
                // Keep within viewport
                const clampedX = Math.max(10, Math.min(btnX, window.innerWidth - 46));
                const clampedY = Math.max(10, btnY < 10 ? rect.bottom + 10 : btnY);
                
                this.readSelectionBtn.style.left = `${clampedX}px`;
                this.readSelectionBtn.style.top = `${clampedY}px`;
                this.readSelectionBtn.style.display = 'flex';
                this.readSelectionBtn.style.alignItems = 'center';
                this.readSelectionBtn.style.justifyContent = 'center';
            }
        } catch (e) {
            // Cross-origin or other error
        }
    }
    
    /**
     * Handle selection change - show/hide read button
     */
    handleSelectionChange() {
        const selection = window.getSelection();
        const selectedText = selection?.toString().trim() || '';
        
        if (selectedText.length > 0) {
            this.currentSelectedText = selectedText;
            
            // Get selection position to place button
            const range = selection.getRangeAt(0);
            const rect = range.getBoundingClientRect();
            
            // Position button above the selection
            const btnX = rect.left + (rect.width / 2) - 18; // Center button
            const btnY = rect.top - 45; // Above selection
            
            // Keep within viewport
            const clampedX = Math.max(10, Math.min(btnX, window.innerWidth - 46));
            const clampedY = Math.max(10, btnY < 10 ? rect.bottom + 10 : btnY);
            
            this.readSelectionBtn.style.left = `${clampedX}px`;
            this.readSelectionBtn.style.top = `${clampedY}px`;
            this.readSelectionBtn.style.display = 'flex';
            this.readSelectionBtn.style.alignItems = 'center';
            this.readSelectionBtn.style.justifyContent = 'center';
        } else {
            // Don't hide immediately - allow click on button
        }
    }
    
    /**
     * Hide the read selection button
     */
    hideReadSelectionBtn() {
        if (this.readSelectionBtn) {
            this.readSelectionBtn.style.display = 'none';
        }
        this.currentSelectedText = '';
    }
    
    /**
     * Read the currently selected text using TTS settings from text-display-manager
     */
    readSelectedText() {
        if (!this.currentSelectedText) return;
        
        // Stop any current speech
        if (this.currentSelectionSpeech) {
            speechSynthesis.cancel();
            this.currentSelectionSpeech = null;
        }
        
        // Update button to show speaking state
        const originalContent = this.readSelectionBtn.innerHTML;
        this.readSelectionBtn.innerHTML = '⏹️';
        this.readSelectionBtn.title = 'Stop reading';
        
        // Check if already speaking - toggle stop
        if (speechSynthesis.speaking) {
            speechSynthesis.cancel();
            this.readSelectionBtn.innerHTML = '🔊';
            this.readSelectionBtn.title = 'Read selected text';
            return;
        }
        
        // Get TTS settings from text display manager
        let ttsSettings = {
            voice: 'en-female',
            speechSpeed: 1.0,
            speechVolume: 80
        };
        
        if (this.app.textDisplayManager) {
            const tm = this.app.textDisplayManager;
            if (tm.textVoice) ttsSettings.voice = tm.textVoice.value || 'en-female';
            if (tm.speechSpeed) ttsSettings.speechSpeed = parseFloat(tm.speechSpeed.value) || 1.0;
            if (tm.speechVolume) ttsSettings.speechVolume = parseInt(tm.speechVolume.value) || 80;
        }
        
        // Clean up text (remove markdown)
        let cleanText = this.currentSelectedText
            .replace(/\*\*xxx\*\*/gi, '')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/\*([^*]+)\*/g, '$1')
            .replace(/~~([^~]+)~~/g, '')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/#{1,6}\s*/g, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/\s+/g, ' ')
            .trim();
        
        if (!cleanText) {
            this.hideReadSelectionBtn();
            return;
        }
        
        // Use browser speech synthesis
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.rate = Math.max(0.1, Math.min(10, ttsSettings.speechSpeed));
        utterance.volume = Math.max(0, Math.min(1, ttsSettings.speechVolume / 100));
        utterance.pitch = 1;
        
        // Try to find matching voice
        const voices = speechSynthesis.getVoices();
        if (voices.length > 0) {
            const voiceMap = {
                'en-male': ['male', 'david', 'alex', 'mark'],
                'en-female': ['female', 'samantha', 'victoria', 'zira'],
                'es-male': ['spanish', 'jorge'],
                'es-female': ['spanish', 'monica'],
                'fr-male': ['french', 'thomas'],
                'fr-female': ['french', 'amelie']
            };
            
            const preferred = voiceMap[ttsSettings.voice] || ['default'];
            let selectedVoice = null;
            
            for (const pref of preferred) {
                selectedVoice = voices.find(v => 
                    v.name.toLowerCase().includes(pref.toLowerCase())
                );
                if (selectedVoice) break;
            }
            
            if (!selectedVoice) {
                selectedVoice = voices.find(v => v.lang.startsWith('en')) || voices[0];
            }
            
            if (selectedVoice) utterance.voice = selectedVoice;
        }
        
        this.currentSelectionSpeech = utterance;
        
        utterance.onend = () => {
            this.readSelectionBtn.innerHTML = '🔊';
            this.readSelectionBtn.title = 'Read selected text';
            this.currentSelectionSpeech = null;
        };
        
        utterance.onerror = (event) => {
            // Ignore interrupted errors
            if (event.error !== 'interrupted') {
                console.warn('Read selection error:', event.error);
            }
            this.readSelectionBtn.innerHTML = '🔊';
            this.readSelectionBtn.title = 'Read selected text';
            this.currentSelectionSpeech = null;
        };
        
        speechSynthesis.speak(utterance);
    }

    /**
     * Add an item to the Active Displays list
     * @param {string} type - Type of item: 'document', 'image', 'text', 'vignette', 'voice', etc.
     * @param {string} label - Display label for the item
     * @param {HTMLElement} element - The DOM element associated with this item
     * @param {Object} settings - Additional settings for replay/callback
     * @returns {number} - The unique ID of the active item
     */
    addActiveItem(type, label, element, settings = {}) {
        const itemId = ++this.activeItemCounter;
        
        const activeItem = {
            id: itemId,
            type: type,
            label: label,
            element: element,
            settings: settings,
            timestamp: Date.now(),
            shortcutNumber: this.activeItems.length + 1 // 1-based index for shortcuts
        };
        
        this.activeItems.push(activeItem);
        this.updateActiveItemsDisplay();
        
        // Show toast notification
        const icon = this.getItemIcon(type);
        const shortLabel = (label || '').substring(0, 15);
        this.showToast(`${icon} Added: ${shortLabel}`, 'success', 1200);
        
        return itemId;
    }
    
    /**
     * Remove an item from Active Displays
     * @param {number} itemId - The ID of the item to remove
     */
    removeActiveItem(itemId) {
        const index = this.activeItems.findIndex(item => item.id === itemId);
        if (index > -1) {
            const removed = this.activeItems.splice(index, 1)[0];
            
            // Show toast notification
            const icon = this.getItemIcon(removed.type);
            const shortLabel = (removed.label || '').substring(0, 15);
            this.showToast(`${icon} Removed: ${shortLabel}`, 'info', 1200);
            
            // Re-number shortcuts after removal
            this.activeItems.forEach((item, i) => {
                item.shortcutNumber = i + 1;
            });
            
            this.updateActiveItemsDisplay();
        }
    }
    
    /**
     * Update the Active Items display in the control panel
     */
    updateActiveItemsDisplay() {
        if (!this.activeItemsList) return;
        
        // Filter out recording items for separate display
        const regularItems = this.activeItems.filter(item => 
            item.type !== 'iframe-recording' && item.type !== 'voice-recording'
        );
        const recordingItems = this.activeItems.filter(item => 
            item.type === 'iframe-recording' || item.type === 'voice-recording'
        );
        
        // Update compact recording section separately
        this.updateCompactRecordingDisplay(recordingItems);
        
        // Update count badge (regular items only)
        if (this.activeCount) {
            this.activeCount.textContent = regularItems.length;
            this.activeCount.style.display = regularItems.length > 0 ? 'inline-flex' : 'none';
        }
        
        // Clear and rebuild list
        if (regularItems.length === 0) {
            this.activeItemsList.innerHTML = '<div class="active-items-empty">No active displays</div>';
            return;
        }
        
        this.activeItemsList.innerHTML = regularItems.map(item => {
            const icon = this.getItemIcon(item.type);
            const shortcutNum = item.shortcutNumber;
            
            // Check actual visibility state - also check if element exists in DOM
            let isCurrentlyVisible = false;
            let hasElement = false;
            
            if (item.element) {
                hasElement = document.body.contains(item.element);
                if (hasElement) {
                    isCurrentlyVisible = item.element.style.display !== 'none' && 
                                         item.element.style.visibility !== 'hidden';
                }
            }
            
            // Status: visible (green), hidden (gray), stored (orange - needs replay)
            const statusClass = hasElement ? (isCurrentlyVisible ? 'visible' : 'hidden') : 'stored';
            const statusDot = hasElement ? (isCurrentlyVisible ? '●' : '○') : '◉';
            const statusTitle = hasElement ? (isCurrentlyVisible ? 'Visible' : 'Hidden') : 'Click to restore';
            
            // Truncate label for compact display (with fallback for missing label)
            const label = item.label || item.content || `${item.type} ${item.id}`;
            const shortLabel = label.length > 8 ? label.substring(0, 8) + '…' : label;
            
            return `
                <div class="active-item ${statusClass}" data-item-id="${item.id}" data-shortcut="${shortcutNum}" data-type="${item.type}" title="${label}">
                    <div class="active-item-top">
                        <span class="active-item-icon">${icon}</span>
                        <span class="active-item-status" title="${statusTitle}">${statusDot}</span>
                    </div>
                    <div class="active-item-num">${shortcutNum}</div>
                    <button class="active-item-remove" title="Remove">✕</button>
                </div>
            `;
        }).join('');
        
        // Bind click events
        this.activeItemsList.querySelectorAll('.active-item').forEach(itemEl => {
            const itemId = parseInt(itemEl.dataset.itemId);
            
            // Remove button
            itemEl.querySelector('.active-item-remove')?.addEventListener('click', (e) => {
                e.stopPropagation();
                this.removeActiveItem(itemId);
            });
            
            // Click on item itself to show/toggle
            itemEl.addEventListener('click', (e) => {
                if (!e.target.classList.contains('active-item-remove')) {
                    this.showActiveItem(itemId);
                }
            });
        });
    }
    
    /**
     * Show/focus an active item by ID - toggles visibility on/off
     */
    showActiveItem(itemId) {
        const item = this.activeItems.find(i => i.id === itemId);
        if (!item) return;
        
        const icon = this.getItemIcon(item.type);
        const shortLabel = (item.label || '').substring(0, 15);
        
        // Check if element exists AND is in the DOM
        const elementExists = item.element && document.body.contains(item.element);
        
        if (elementExists) {
            const isVisible = item.element.style.display !== 'none' && 
                              item.element.style.visibility !== 'hidden';
            
            if (isVisible) {
                // Hide it
                item.element.style.display = 'none';
                this.showToast(`${icon} Hidden: ${shortLabel}`, 'info', 1200);
            } else {
                // Show it
                item.element.style.display = 'block';
                item.element.style.visibility = 'visible';
                item.element.style.opacity = '1';
                item.element.style.zIndex = '25000';
                this.showToast(`${icon} Shown: ${shortLabel}`, 'success', 1200);
            }
            
            this.updateActiveItemsDisplay();
        } else {
            // Element doesn't exist or was removed - trigger re-display/replay
            this.showToast(`${icon} Restoring: ${shortLabel}`, 'info', 1200);
            this.reDisplayActiveItem(item);
        }
    }
    
    /**
     * Re-display a stored active item (callback functionality)
     */
    reDisplayActiveItem(item) {
        // Debounce to prevent rapid re-display
        if (item._isRedisplaying) {
            return;
        }
        item._isRedisplaying = true;
        setTimeout(() => { item._isRedisplaying = false; }, 500);
        
        switch (item.type) {
            case 'document':
                if (window.documentReaderManager && item.settings && item.settings.url) {
                    // Pass item reference so showDocument can update it instead of creating duplicate
                    window.documentReaderManager.showDocumentFromSettings(item.settings, item);
                }
                break;
                
            case 'vignette':
                if (this.app.smartRedactorManager && item.settings.content) {
                    // Re-create vignette with stored content
                    const vignette = this.app.smartRedactorManager.readingVignette;
                    if (vignette) {
                        this.app.smartRedactorManager.readingText.textContent = item.settings.content;
                        vignette.style.display = 'block';
                        
                        // Restore position
                        if (item.settings.position) {
                            vignette.style.left = `${item.settings.position.x}px`;
                            vignette.style.top = `${item.settings.position.y}px`;
                            vignette.style.transform = 'none';
                        }
                        
                        item.element = vignette;
                        this.updateActiveItemsDisplay();
                    }
                }
                break;
                
            case 'image':
                if (this.app.imageDisplayManager && item.settings.url) {
                    this.app.imageDisplayManager.displayImage(item.settings.url, item.settings);
                }
                break;
                
            case 'voice':
                if (this.app.voiceRecorderManager) {
                    this.app.voiceRecorderManager.showPanel();
                }
                break;
                
            default:
                console.warn(`Unknown item type for replay: ${item.type}`);
        }
    }
    
    /**
     * Get icon for item type
     */
    getItemIcon(type) {
        const icons = {
            'document': '📄',
            'image': '🖼️',
            'text': '📝',
            'vignette': '📖',
            'voice': '🎤',
            'video': '🎬',
            'effect': '✨'
        };
        return icons[type] || '📌';
    }
    
    /**
     * Initialize keyboard shortcuts for active items
     * Supports: Shift+1-9, Numpad 1-9, with 500ms delay for 2-digit entry
     */
    initializeActiveItemShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Skip if in input/textarea
            if (e.target.matches('input, textarea, select, [contenteditable="true"]')) return;
            
            let shortcutNumber = null;
            
            // Numpad keys (Numpad1-Numpad9, Numpad0)
            if (e.code.startsWith('Numpad') && !e.shiftKey && !e.ctrlKey && !e.altKey) {
                const numpadKey = e.code.replace('Numpad', '');
                if (/^[0-9]$/.test(numpadKey)) {
                    shortcutNumber = numpadKey;
                    e.preventDefault();
                }
            }
            
            // Shift + number keys (Shift+1-9, Shift+0)
            if (e.shiftKey && !e.ctrlKey && !e.altKey && /^Digit[0-9]$/.test(e.code)) {
                shortcutNumber = e.code.replace('Digit', '');
                e.preventDefault();
            }
            
            if (shortcutNumber !== null) {
                this.handleShortcutInput(shortcutNumber);
            }
        });
    }
    
    /**
     * Handle shortcut number input with 500ms delay for 2-digit numbers
     */
    handleShortcutInput(digit) {
        // Add to buffer
        this.shortcutInputBuffer += digit;
        
        // Clear previous timeout
        if (this.shortcutInputTimeout) {
            clearTimeout(this.shortcutInputTimeout);
        }
        
        // If buffer has 2 digits, execute immediately
        if (this.shortcutInputBuffer.length >= 2) {
            this.executeShortcut(parseInt(this.shortcutInputBuffer));
            this.shortcutInputBuffer = '';
            return;
        }
        
        // Wait 500ms for second digit, then execute
        this.shortcutInputTimeout = setTimeout(() => {
            if (this.shortcutInputBuffer) {
                this.executeShortcut(parseInt(this.shortcutInputBuffer));
                this.shortcutInputBuffer = '';
            }
        }, 500);
    }
    
    /**
     * Execute shortcut to show active item by number
     */
    executeShortcut(number) {
        const item = this.activeItems.find(i => i.shortcutNumber === number);
        if (item) {
            console.log(`⌨️ Shortcut ${number} → Showing: ${item.type} - "${item.label}"`);
            this.showActiveItem(item.id);
        } else {
            console.log(`⌨️ Shortcut ${number} → No active item found`);
        }
    }
    
    // Check if FFmpeg.wasm is available online
    async checkFFmpegWasmAvailability() {
        try {
            // Check for SharedArrayBuffer support (required for FFmpeg.wasm)
            const hasSharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
            const ffmpegLoaded = typeof window.FFmpeg !== 'undefined' && window.FFmpeg.createFFmpeg;
            
            if (ffmpegLoaded && hasSharedArrayBuffer) {
                this.ffmpegWasmAvailable = true;
                this.updateFFmpegWasmUI('available');
                console.log('✅ FFmpeg.wasm available - Browser-based merge enabled');
            } else if (ffmpegLoaded && !hasSharedArrayBuffer) {
                this.ffmpegWasmAvailable = false;
                this.updateFFmpegWasmUI('loaded-no-sab');
                console.warn('⚠️ FFmpeg.wasm loaded but SharedArrayBuffer not available - Requires HTTPS or localhost');
            } else {
                this.ffmpegWasmAvailable = false;
                this.updateFFmpegWasmUI('offline');
                console.warn('⚠️ FFmpeg.wasm not loaded - Check internet connection');
            }
        } catch (error) {
            this.ffmpegWasmAvailable = false;
            this.updateFFmpegWasmUI('offline');
            console.error('❌ FFmpeg.wasm check failed:', error);
        }
    }
    
    // Update FFmpeg.wasm UI status (updates both control panel and modal)
    updateFFmpegWasmUI(status) {
        // Control Panel elements
        const statusIcon = document.getElementById('ffmpegWasmStatusIcon');
        const statusText = document.getElementById('ffmpegWasmStatusText');
        const statusDetail = document.getElementById('ffmpegWasmStatusDetail');
        const statusInfo = document.getElementById('ffmpegWasmInfo');
        
        // Modal elements (same functionality, different IDs to avoid conflicts)
        const modalStatusIcon = document.getElementById('modalFFmpegWasmStatusIcon');
        const modalStatusText = document.getElementById('modalFFmpegWasmStatusText');
        const modalStatusDetail = document.getElementById('modalFFmpegWasmStatusDetail');
        const modalStatusInfo = document.getElementById('modalFFmpegWasmInfo');
        
        if (status === 'available') {
            // FFmpeg.wasm fully available and working
            // Update Control Panel
            if (statusIcon) statusIcon.textContent = '✅';
            if (statusText) statusText.textContent = 'FFmpeg.wasm Available';
            if (statusDetail) {
                statusDetail.textContent = 'Browser-based merge ready';
                statusDetail.style.color = '#4CAF50';
            }
            if (statusInfo) statusInfo.style.display = 'block';
            
            // Update Modal
            if (modalStatusIcon) modalStatusIcon.textContent = '✅';
            if (modalStatusText) modalStatusText.textContent = 'FFmpeg.wasm Available';
            if (modalStatusDetail) {
                modalStatusDetail.textContent = 'Browser-based merge ready';
                modalStatusDetail.style.color = '#4CAF50';
            }
            if (modalStatusInfo) modalStatusInfo.style.display = 'block';
        } else if (status === 'loaded-no-sab') {
            // FFmpeg.wasm loaded but SharedArrayBuffer not available (HTTP instead of HTTPS)
            // Update Control Panel
            if (statusIcon) statusIcon.textContent = '⚠️';
            if (statusText) statusText.textContent = 'FFmpeg.wasm Loaded (HTTPS Required)';
            if (statusDetail) {
                statusDetail.textContent = 'Requires HTTPS or localhost. Use native FFmpeg (.bat) instead.';
                statusDetail.style.color = '#f39c12';
            }
            if (statusInfo) statusInfo.style.display = 'none';
            
            // Update Modal
            if (modalStatusIcon) modalStatusIcon.textContent = '⚠️';
            if (modalStatusText) modalStatusText.textContent = 'FFmpeg.wasm Loaded (HTTPS Required)';
            if (modalStatusDetail) {
                modalStatusDetail.textContent = 'Requires HTTPS or localhost. Use native FFmpeg (.bat) instead.';
                modalStatusDetail.style.color = '#f39c12';
            }
            if (modalStatusInfo) modalStatusInfo.style.display = 'none';
        } else {
            // FFmpeg.wasm not loaded (offline)
            // Update Control Panel
            if (statusIcon) statusIcon.textContent = '❌';
            if (statusText) statusText.textContent = 'FFmpeg.wasm Offline';
            if (statusDetail) {
                statusDetail.textContent = 'No internet connection. Use native FFmpeg path below.';
                statusDetail.style.color = '#888';
            }
            if (statusInfo) statusInfo.style.display = 'none';
            
            // Update Modal
            if (modalStatusIcon) modalStatusIcon.textContent = '❌';
            if (modalStatusText) modalStatusText.textContent = 'FFmpeg.wasm Offline';
            if (modalStatusDetail) {
                modalStatusDetail.textContent = 'No internet connection. Use native FFmpeg path below.';
                modalStatusDetail.style.color = '#888';
            }
            if (modalStatusInfo) modalStatusInfo.style.display = 'none';
        }
    }
    
    initializePanelToggle() {
        const controlPanel = document.querySelector('.control-panel');
        const toggleBtn = document.createElement('div');
        toggleBtn.id = 'controls-toggle';
        toggleBtn.innerHTML = '<span class="toggle-icon">▲</span>';
        toggleBtn.addEventListener('click', () => this.togglePanel());
        
        controlPanel.appendChild(toggleBtn);
        
        // Auto-collapse on mobile/small screens (610px width OR 600px height breakpoint)
        if (window.innerWidth <= 610 || window.innerHeight < 600) {
            this.togglePanel();
        }
        
        // Listen for resize to handle responsive behavior
        window.addEventListener('resize', () => {
            this.updateToggleButtonIcon();
        });
        
        this.updateToggleButtonIcon();
    }
    
    updateToggleButtonIcon() {
        const toggleBtn = document.getElementById('controls-toggle');
        if (!toggleBtn) return;
        
        const isMobile = window.innerWidth <= 610 || window.innerHeight < 600;
        
        if (isMobile) {
            // Mobile: Delta triangle (△) when collapsed, down arrow when expanded
            toggleBtn.innerHTML = this.panelCollapsed ? '<span class="toggle-icon">△</span>' : '<span class="toggle-icon">▽</span>';
        } else {
            // Desktop: horizontal arrows (left/right)
            toggleBtn.innerHTML = this.panelCollapsed ? '<span class="toggle-icon">◀</span>' : '<span class="toggle-icon">▶</span>';
        }
    }
    
    togglePanel() {
        const controlPanel = document.querySelector('.control-panel');
        const quickCameraPosition = document.getElementById('quickCameraPosition');
        
        this.panelCollapsed = !this.panelCollapsed;
        
        if (this.panelCollapsed) {
            controlPanel.classList.add('collapsed');
            // Show camera position grid in Quick Access
            if (quickCameraPosition) {
                quickCameraPosition.style.display = 'block';
            }
        } else {
            controlPanel.classList.remove('collapsed');
            // Hide camera position grid in Quick Access
            if (quickCameraPosition) {
                quickCameraPosition.style.display = 'none';
            }
        }
        
        this.updateToggleButtonIcon();
        
        // Save preference
        localStorage.setItem('control_panel_collapsed', this.panelCollapsed);
    }
    
    initializeInfoModal() {
        // Smart Popup Library initialization
        this.smartPopupContainer = document.getElementById('smartPopupContainer');
        this.smartPopupFrame = document.querySelector('.smart-popup-frame');
        this.smartPopupTitle = document.getElementById('smartPopupTitle');
        this.smartPopupContent = document.getElementById('smartPopupContent');
        this.smartPopupMinimize = document.getElementById('smartPopupMinimize');
        this.smartPopupMaximize = document.getElementById('smartPopupMaximize');
        this.smartPopupClose = document.getElementById('smartPopupClose');
        
        this.smartPopupState = {
            isMinimized: false,
            isMaximized: false,
            isDragging: false,
            dragOffset: { x: 0, y: 0 }
        };

        if (this.smartPopupMinimize) {
            this.smartPopupMinimize.addEventListener('click', () => this.toggleSmartPopupMinimize());
        }
        
        if (this.smartPopupMaximize) {
            this.smartPopupMaximize.addEventListener('click', () => this.toggleSmartPopupMaximize());
        }
        
        if (this.smartPopupClose) {
            this.smartPopupClose.addEventListener('click', () => this.hideSmartPopup());
        }

        if (this.smartPopupContainer) {
            this.smartPopupContainer.addEventListener('click', (e) => {
                if (e.target === this.smartPopupContainer) {
                    this.hideSmartPopup();
                }
            });
        }

        // Setup dragging for Smart Popup
        this.setupSmartPopupDragging();

        // Delta logo click handlers - open API Settings widget
        this.initializeDeltaLogoClickHandlers();

        this.initializeThemeToggle();
        this.initializeActiveItemsManager();
        this.initializeAISettingsControls();
        this.initializeFFmpegControls();
    }

    // Initialize delta logo click handlers to open API Settings
    initializeDeltaLogoClickHandlers() {
        const deltaLogos = document.querySelectorAll('.delta-clickable');
        deltaLogos.forEach(logo => {
            logo.setAttribute('role', 'button');
            logo.setAttribute('tabindex', '0');
            const toggleApiSettings = (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.openWidgetPopup('api-settings', logo);
            };
            logo.addEventListener('click', toggleApiSettings);
            logo.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') toggleApiSettings(event);
            });
            // Add hover effect
            logo.addEventListener('mouseenter', () => {
                logo.style.filter = 'drop-shadow(0 0 8px currentColor)';
                logo.style.transform = 'scale(1.1)';
            });
            logo.addEventListener('mouseleave', () => {
                logo.style.filter = '';
                logo.style.transform = '';
            });
        });
        
        if (deltaLogos.length > 0) {
            console.log(`✅ Delta logo click handlers initialized (${deltaLogos.length} logos)`);
        }
    }

        initializeThemeToggle() {
        this.themeToggleSwitch = document.getElementById('themeToggleSwitch');
        
        if (this.themeToggleSwitch) {
            // Load saved theme preference
            const isDarkTextMode = localStorage.getItem('websim_dark_text_theme') === 'true';
            this.applyTheme(isDarkTextMode);
            
            this.themeToggleSwitch.addEventListener('click', () => {
                const currentlyActive = this.themeToggleSwitch.classList.contains('active');
                const newTheme = !currentlyActive;
                
                this.applyTheme(newTheme);
                localStorage.setItem('websim_dark_text_theme', newTheme.toString());
                
                console.log(`Theme switched to: ${newTheme ? 'Dark Text Mode' : 'Light Text Mode'}`);
            });
            
            console.log('Theme toggle initialized, current mode:', isDarkTextMode ? 'Dark Text' : 'Light Text');
        }
    }

        applyTheme(isDarkTextMode) {
        const body = document.body;
        const toggleSwitch = this.themeToggleSwitch;
        
        // Add transition class for smooth theme switching
        body.style.transition = 'background-color 0.3s ease, color 0.3s ease';
        
        if (isDarkTextMode) {
            body.classList.add('dark-text-theme');
            toggleSwitch?.classList.add('active');
        } else {
            body.classList.remove('dark-text-theme');
            toggleSwitch?.classList.remove('active');
        }
        
        // Remove transition after animation completes
        setTimeout(() => {
            body.style.transition = '';
        }, 300);
    }

    initializeActiveItemsManager() {
        this.activeItemsSection = document.getElementById('activeItemsSection');
        this.activeItemsList = document.getElementById('activeItemsList');
        this.activeCount = document.getElementById('activeCount');
        this.activeItems = [];
        this.nextItemId = 1;

        this.updateActiveItemsDisplay();
    }

    // CLEANED: Duplicate addActiveItem/removeActiveItem removed - using versions at top of class
    // All active items now use the squared grid layout defined earlier in the class

    updateCompactRecordingDisplay(recordingItems) {
        const compactSection = document.getElementById('compactRecordingSection');
        const compactGrid = document.getElementById('compactRecordingGrid');
        const recordingCount = document.getElementById('recordingCount');

        if (!compactSection || !compactGrid || !recordingCount) return;

        // Show/hide section based on whether we have recordings
        if (recordingItems.length === 0) {
            compactSection.style.display = 'none';
            return;
        }

        compactSection.style.display = 'block';
        recordingCount.textContent = recordingItems.length;
        compactGrid.innerHTML = '';

        // Check if we have both video and audio recordings
        const hasVideoRecording = recordingItems.some(item => item.type === 'iframe-recording');
        const hasAudioRecording = recordingItems.some(item => item.type === 'voice-recording');
        
        // Show info label if both exist (no button - button is in video item)
        if (hasVideoRecording && hasAudioRecording) {
            const mergeContainer = document.createElement('div');
            mergeContainer.className = 'compact-recording-merge-section';
            mergeContainer.style.cssText = 'width: 100%; padding: 6px 8px; margin-bottom: 8px; background: linear-gradient(135deg, rgba(102, 126, 234, 0.15), rgba(118, 75, 162, 0.15)); border: 1px solid rgba(102, 126, 234, 0.3); border-radius: 6px; text-align: center;';
            
            const mergeLabel = document.createElement('span');
            mergeLabel.textContent = '🎬 Video + 🎙️ Audio ready for merge';
            mergeLabel.style.cssText = 'font-size: 10px; color: rgba(255, 255, 255, 0.7);';
            
            mergeContainer.appendChild(mergeLabel);
            compactGrid.appendChild(mergeContainer);
        }

        recordingItems.forEach((item, index) => {
            const itemElement = document.createElement('div');
            itemElement.className = `compact-recording-item ${item.type}`;
            itemElement.dataset.itemId = item.id;

            // Create header row with icon and info
            const headerRow = document.createElement('div');
            headerRow.className = 'compact-recording-header-row';

            const icon = item.type === 'iframe-recording' ? '🖼️' : '🎙️';
            const iconEl = document.createElement('div');
            iconEl.className = 'compact-recording-icon';
            iconEl.textContent = icon;

            const info = document.createElement('div');
            info.className = 'compact-recording-info';

            const title = document.createElement('div');
            title.className = 'compact-recording-title';
            title.textContent = item.type === 'iframe-recording' ? 'Video' : 'Audio';

            const time = document.createElement('div');
            time.className = 'compact-recording-time';
            time.textContent = new Date(item.timestamp).toLocaleTimeString();

            info.appendChild(title);
            info.appendChild(time);
            headerRow.appendChild(iconEl);
            headerRow.appendChild(info);

            // Create controls row
            const controlsRow = document.createElement('div');
            controlsRow.className = 'compact-recording-controls';

            if (item.type === 'iframe-recording') {
                // Check for synchronized voice recording
                const hasVoiceRecording = recordingItems.some(otherItem => 
                    otherItem.type === 'voice-recording' && 
                    Math.abs(otherItem.timestamp - item.timestamp) < 10000
                );

                // Play Video button
                const playBtn = document.createElement('button');
                playBtn.className = 'compact-recording-btn btn-play';
                playBtn.textContent = '▶️';
                playBtn.title = 'Play video';
                playBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    console.log('🎬 Playing iframe recording video from compact section');
                    // Play the recorded video using iframe recorder
                    if (this.app.iframeRecorder && item.settings && item.settings.source) {
                        this.app.iframeRecorder.currentRecordingData = item.settings.source;
                        this.app.iframeRecorder.displayRecordedVideo();
                    }
                });

                // Sync Play button (only if voice recording exists)
                if (hasVoiceRecording) {
                    const syncBtn = document.createElement('button');
                    syncBtn.className = 'compact-recording-btn btn-sync';
                    syncBtn.textContent = '🎭';
                    syncBtn.title = 'Synchronized playback';
                    syncBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.startSynchronizedPlayback(item);
                    });
                    controlsRow.appendChild(syncBtn);
                }

                // Mask Editor button (purple) - opens full editor with crop, trim, audio merge
                const maskBtn = document.createElement('button');
                maskBtn.className = 'compact-recording-btn btn-mask';
                maskBtn.textContent = '🎭';
                maskBtn.title = 'Open Mask Editor (crop, trim, merge audio)';
                maskBtn.style.cssText = 'background: linear-gradient(135deg, rgba(156, 39, 176, 0.7), rgba(103, 58, 183, 0.7)); border: 1px solid rgba(156, 39, 176, 0.8);';
                maskBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    // Open the Mask Editor with this video
                    if (this.app.recordingManager && item.settings && item.settings.source) {
                        const blob = item.settings.source;
                        const url = blob.data || URL.createObjectURL(blob);
                        const filename = `smart-studio_${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
                        this.app.recordingManager.openMaskEditor(url, filename, blob);
                    }
                });

                // Save button
                const saveBtn = document.createElement('button');
                saveBtn.className = 'compact-recording-btn btn-save';
                saveBtn.textContent = '💾';
                saveBtn.title = 'Save video';
                saveBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (this.app.iframeRecorder) {
                        this.app.iframeRecorder.saveCurrentRecording();
                    }
                });

                controlsRow.appendChild(playBtn);
                controlsRow.appendChild(maskBtn);
                controlsRow.appendChild(saveBtn);

            } else if (item.type === 'voice-recording') {
                // Play Audio button
                const playBtn = document.createElement('button');
                playBtn.className = 'compact-recording-btn btn-play';
                playBtn.textContent = '▶️';
                playBtn.title = 'Play/Stop audio';
                playBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const audioElement = item.element?.querySelector('audio');
                    if (audioElement) {
                        if (audioElement.paused) {
                            audioElement.play();
                            playBtn.textContent = '⏸️';
                        } else {
                            audioElement.pause();
                            audioElement.currentTime = 0;
                            playBtn.textContent = '▶️';
                        }
                        audioElement.onended = () => {
                            playBtn.textContent = '▶️';
                        };
                    }
                });

                // Save button
                const saveBtn = document.createElement('button');
                saveBtn.className = 'compact-recording-btn btn-save';
                saveBtn.textContent = '💾';
                saveBtn.title = 'Save audio';
                saveBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (item.settings && item.settings.audioUrl && item.settings.filename) {
                        const a = document.createElement('a');
                        a.href = item.settings.audioUrl;
                        a.download = item.settings.filename;
                        a.click();
                        console.log(`💾 Downloaded: ${item.settings.filename}`);
                    }
                });

                // Add to Mask Editor button (purple) - adds audio to open Mask Editor
                const addToMaskBtn = document.createElement('button');
                addToMaskBtn.className = 'compact-recording-btn btn-mask';
                addToMaskBtn.textContent = '🎭';
                addToMaskBtn.title = 'Add audio to Mask Editor';
                addToMaskBtn.style.cssText = 'background: linear-gradient(135deg, rgba(156, 39, 176, 0.7), rgba(103, 58, 183, 0.7)); border: 1px solid rgba(156, 39, 176, 0.8);';
                addToMaskBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    
                    // Check if Mask Editor is open (check multiple possible selectors)
                    const maskEditor = document.querySelector('.mask-editor-overlay') || 
                                       document.querySelector('.mask-editor-container')?.closest('.mask-editor-overlay');
                    const isMaskEditorVisible = maskEditor && 
                                                (maskEditor.style.display !== 'none' && 
                                                 getComputedStyle(maskEditor).display !== 'none');
                    
                    if (isMaskEditorVisible && this.app.recordingManager) {
                        // Get audio blob from recording
                        if (item.settings && item.settings.audioUrl) {
                            try {
                                const response = await fetch(item.settings.audioUrl);
                                const blob = await response.blob();
                                const filename = item.settings.filename || 'audio.webm';
                                
                                // Update Mask Editor audio state
                                this.app.recordingManager.maskState.audio = {
                                    blob: blob,
                                    url: item.settings.audioUrl,
                                    filename: filename,
                                    gain: 0,
                                    offset: 0
                                };
                                
                                // Update UI in Mask Editor
                                const filenameSpan = maskEditor.querySelector('#audioFilename');
                                const removeBtn = maskEditor.querySelector('#removeAudioBtn');
                                const audioSlidersContainer = maskEditor.querySelector('#audioSlidersContainer');
                                const audioPreview = maskEditor.querySelector('#maskAudioPreview');
                                const audioToggleContainer = maskEditor.querySelector('#audioToggleContainer');
                                
                                const shortName = filename.length > 15 ? filename.slice(0, 12) + '...' : filename;
                                if (filenameSpan) filenameSpan.textContent = `🎵 ${shortName}`;
                                if (removeBtn) removeBtn.style.display = 'inline-block';
                                if (audioSlidersContainer) audioSlidersContainer.style.display = 'flex';
                                
                                // Show audio toggle now that external audio is loaded
                                if (audioToggleContainer) {
                                    audioToggleContainer.style.display = 'flex';
                                }
                                
                                // CRITICAL: Set audio preview source for playback sync
                                if (audioPreview) {
                                    audioPreview.src = item.settings.audioUrl;
                                }
                                
                                // Update timeline audio track display  
                                const waveformPlaceholder = maskEditor.querySelector('#waveformPlaceholder');
                                const audioWaveform = maskEditor.querySelector('#audioWaveform');
                                if (waveformPlaceholder) {
                                    const displayName = filename.length > 25 ? filename.slice(0, 22) + '...' : filename;
                                    waveformPlaceholder.innerHTML = `<span>🎵 ${displayName}</span>`;
                                }
                                if (audioWaveform) {
                                    audioWaveform.style.background = 'linear-gradient(90deg, rgba(168, 85, 247, 0.3) 0%, rgba(139, 92, 246, 0.2) 50%, rgba(168, 85, 247, 0.3) 100%)';
                                }
                                
                                // Update BAT editor
                                this.app.recordingManager.updateBatEditor(maskEditor);
                                
                                this.showToast(`🎙️ Audio added: ${filename.slice(0, 20)}`, 'success');
                            } catch (error) {
                                this.showToast('❌ Failed to add audio', 'error');
                            }
                        }
                    } else {
                        // Mask editor not visible - try to find a video to open it with
                        // Check if there's an iframe recording we can pair with
                        const iframeRecording = this.activeItems.find(rec => rec.type === 'iframe-recording');
                        
                        if (iframeRecording && iframeRecording.settings && iframeRecording.settings.source && this.app.recordingManager) {
                            this.showToast('🎬 Opening Mask Editor...', 'info');
                            
                            // Create video blob from iframe recording
                            try {
                                const videoResponse = await fetch(iframeRecording.settings.source.data);
                                const videoBlob = await videoResponse.blob();
                                const videoUrl = URL.createObjectURL(videoBlob);
                                
                                // Create audio blob 
                                const audioResponse = await fetch(item.settings.audioUrl);
                                const audioBlob = await audioResponse.blob();
                                
                                // Open mask editor with video (use openMaskEditor)
                                this.app.recordingManager.openMaskEditor(videoUrl, iframeRecording.settings.source.filename || 'video.webm', videoBlob);
                                
                                // Wait for mask editor to open, then add audio
                                setTimeout(() => {
                                    const newMaskEditor = document.querySelector('.mask-editor-overlay');
                                    if (newMaskEditor && this.app.recordingManager.maskState) {
                                        this.app.recordingManager.maskState.audio = {
                                            blob: audioBlob,
                                            url: item.settings.audioUrl,
                                            filename: item.settings.filename || 'audio.webm',
                                            gain: 0,
                                            offset: 0
                                        };
                                        
                                        // Update UI
                                        const filenameSpan = newMaskEditor.querySelector('#audioFilename');
                                        const removeBtn = newMaskEditor.querySelector('#removeAudioBtn');
                                        const audioSlidersContainer = newMaskEditor.querySelector('#audioSlidersContainer');
                                        
                                        if (filenameSpan) filenameSpan.textContent = `🎵 ${item.settings.filename}`;
                                        if (removeBtn) removeBtn.style.display = 'inline-block';
                                        if (audioSlidersContainer) audioSlidersContainer.style.display = 'flex';
                                        
                                        this.app.recordingManager.updateBatEditor(newMaskEditor);
                                        this.showToast('✅ Mask Editor ready', 'success');
                                    }
                                }, 500);
                                
                            } catch (error) {
                                this.showToast('❌ Failed to open Mask Editor', 'error');
                            }
                        } else {
                            this.showToast('⚠️ Load a video first', 'warning');
                        }
                    }
                });

                controlsRow.appendChild(playBtn);
                controlsRow.appendChild(addToMaskBtn);
                controlsRow.appendChild(saveBtn);
            }

            // Delete button for all items
            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'compact-recording-btn btn-delete';
            deleteBtn.textContent = '🗑️';
            deleteBtn.title = 'Remove recording';
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.removeActiveItem(item.id);
            });
            controlsRow.appendChild(deleteBtn);

            itemElement.appendChild(headerRow);
            itemElement.appendChild(controlsRow);
            compactGrid.appendChild(itemElement);
        });

        // Merge functionality removed - user will handle merging externally
    }

    async getBlobFromRecording(recording) {
        try {
            if (recording.type === 'iframe-recording' && recording.settings && recording.settings.source) {
                // Convert data URL to blob
                const response = await fetch(recording.settings.source.data);
                return await response.blob();
            } else if (recording.type === 'voice-recording' && recording.settings && recording.settings.audioUrl) {
                // Convert audio URL to blob
                const response = await fetch(recording.settings.audioUrl);
                return await response.blob();
            }
            return null;
        } catch (error) {
            console.error(`Failed to get blob from ${recording.type}:`, error);
            return null;
        }
    }

    reDisplayActiveItem(item) {
        // Special handling for iframe-recording - restore original iframe content, not replay video
        if (item.type === 'iframe-recording' && this.app.iframeRecorder) {
            console.log('🔄 Restoring original iframe content from Active Display (not replaying video)');
            
            // Try to get the original URL from the active item settings first
            let originalUrl = item.settings && item.settings.originalUrl ? item.settings.originalUrl : null;
            
            // Fallback to URL input field if no stored URL
            if (!originalUrl) {
                const urlInput = document.getElementById('urlInput');
                originalUrl = urlInput ? urlInput.value.trim() : '';
            }
            
            if (originalUrl && this.app.isValidUrl && this.app.isValidUrl(originalUrl)) {
                // Ensure iframe exists and restore the original URL content
                this.app.ensureContentFrameExists();
                
                if (this.app.contentFrame) {
                    console.log(`🖼️ Restoring iframe with original URL: ${originalUrl}`);
                    
                    // Add loading state and error handling
                    this.app.updateStatus && this.app.updateStatus('Restoring content...', 'loading');
                    
                    // Set up load handlers before setting src
                    this.app.contentFrame.onload = () => {
                        console.log('✅ Iframe content restored successfully');
                        this.app.updateStatus && this.app.updateStatus('Content restored', 'ready');
                    };
                    
                    this.app.contentFrame.onerror = () => {
                        console.error('❌ Iframe failed to load restored content');
                        this.app.updateStatus && this.app.updateStatus('Restore failed', 'error');
                    };
                    
                    // Apply the URL and display
                    this.app.contentFrame.src = originalUrl;
                    this.app.contentFrame.style.display = 'block';
                    
                    // Clear content display and hide welcome screen
                    this.app.contentDisplay.innerHTML = '';
                    this.app.welcomeScreen.style.display = 'none';
                    
                    // Add timeout for complex content (like WebGL/3D)
                    setTimeout(() => {
                        if (this.app.contentFrame && this.app.contentFrame.contentWindow) {
                            console.log('🕐 Iframe restoration timeout - content should be initializing');
                        }
                    }, 2000);
                    
                } else {
                    console.error('❌ Could not restore iframe content - contentFrame not available');
                    this.app.showWelcomeScreen();
                }
            } else {
                console.warn('⚠️ No valid URL found for iframe restoration, showing welcome screen');
                this.app.showWelcomeScreen();
            }
            return; // Exit early to prevent element manipulation
        }
        
        if (item.type === 'voice-recording' && this.app.voiceRecorder) {
            console.log('🔄 Replaying voice recording from Active Display');
            // Clear content display first
            this.app.contentDisplay.innerHTML = '';
            // Re-display the audio content
            if (item.content && item.content.parentNode) {
                item.content.parentNode.removeChild(item.content);
            }
            this.app.contentDisplay.appendChild(item.content);
            return; // Exit early to prevent element manipulation
        }
        
        if (item.element && item.element.parentNode) {
            // If the item is currently displaying, remove it first
            item.element.remove();
            item.element = null;
        }
        
        if (item.type === 'text' && this.app.textDisplayManager) {
            // Re-display text with stored settings
            this.app.textDisplayManager.displayText(item.settings);
        } else if (item.type === 'image' && this.app.imageDisplayManager) {
            // Re-display image with stored settings
            this.app.imageDisplayManager.displayImage(item.settings);
        } else if (item.type === 'voice' && this.app.voiceRecorderManager) {
            this.playVoiceMessage(item.settings);
        } else if (item.type === 'vignette' && this.app.smartRedactorManager) {
            /* @tweakable enhanced vignette reopening functionality with proper element reference management */
            // Reopen the reading vignette with full state restoration
            const smartRedactor = this.app.smartRedactorManager;
            
            // Restore content
            if (smartRedactor.readingText && item.settings.content) {
                smartRedactor.readingText.textContent = item.settings.content;
            }
            
            // Show the vignette
            if (smartRedactor.readingVignette) {
                smartRedactor.readingVignette.style.display = 'block';
               if (item.settings.position) {
                    smartRedactor.vignettePosition = item.settings.position;
                          
                    // Ensure position is within screen bounds
                    const validX = Math.max(0, Math.min(item.settings.position.x, window.innerWidth - 200));
                    const validY = Math.max(0, Math.min(item.settings.position.y, window.innerHeight - 100));
                    
                    smartRedactor.readingVignette.style.left = `${validX}px`;
                    smartRedactor.readingVignette.style.top = `${validY}px`;
                    smartRedactor.readingVignette.style.transform = 'none';
                }
                
                /* @tweakable vignette state restoration including pinned and collapsed states */
                // Restore pinned state
                if (item.settings.isPinned) {
                    smartRedactor.isPinned = true;
                    smartRedactor.readingVignette.classList.add('pinned');
                    if (smartRedactor.vignettePin) {
                        smartRedactor.vignettePin.classList.add('active');
                    }
                } else {
                    smartRedactor.isPinned = false;
                    smartRedactor.readingVignette.classList.remove('pinned');
                    if (smartRedactor.vignettePin) {
                        smartRedactor.vignettePin.classList.remove('active');
                    }
                }
                
                // Ensure vignette is not collapsed
                smartRedactor.isCollapsed = false;
                smartRedactor.readingVignette.classList.remove('collapsed');
                if (smartRedactor.vignetteCollapse) {
                    smartRedactor.vignetteCollapse.textContent = '−';
                }
                
                /* @tweakable progress bar reset and tracking setup for reopened vignettes */
                // Reset progress bar
                if (smartRedactor.progressBar) {
                    smartRedactor.progressBar.style.width = '0%';
                }
                
                // Update item element reference to the reopened vignette
                item.element = smartRedactor.readingVignette;
                smartRedactor.readingVignette.dataset.activeItemId = item.id;
                
                // Setup progress tracking
                if (smartRedactor.setupReadingProgress) {
                    smartRedactor.setupReadingProgress();
                }
                
                console.log('Vignette reopened successfully from active display thumbnail');
            }
        }
        
        
        setTimeout(() => this.updateActiveItemsDisplay(), 110);
    }

    async playVoiceMessage(voiceMessage) {
        try {
            if (voiceMessage.audioBlob) {
                console.log('Playing recorded audio from active items:', voiceMessage.isRecordedAudio ? 'Original recording' : 'Generated TTS');
                
                // Play pre-recorded or generated audio
                const audio = new Audio(URL.createObjectURL(voiceMessage.audioBlob));
                
                // Apply voice settings if available
                if (voiceMessage.voiceSettings) {
                    audio.volume = Math.max(0, Math.min(1, (voiceMessage.voiceSettings.volume || 80) / 100));
                    audio.playbackRate = Math.max(0.25, Math.min(4, (voiceMessage.voiceSettings.speed || 1)));
                }
                
                await audio.play();
                
                // Cleanup URL after playback
                audio.addEventListener('ended', () => {
                    URL.revokeObjectURL(audio.src);
                });
                
                const statusMessage = voiceMessage.isRecordedAudio 
                    ? 'Playing recorded voice message'
                    : 'Playing generated voice message';
                console.log(statusMessage);
                
            } else if (voiceMessage.text && this.app.voiceRecorderManager?.textToSpeechAPI) {
                // Fallback: generate and play audio on demand
                console.log('Generating TTS audio for voice message replay');
                const voiceOptions = {
                    ...voiceMessage.voiceSettings,
                    text: voiceMessage.text
                };
                
                await this.app.voiceRecorderManager.textToSpeechAPI(voiceOptions);
                
            } else {
                throw new Error('No audio data or TTS API available');
            }
            
        } catch (error) {
            console.error('Error playing voice message:', error);
            alert('Could not play voice message: ' + error.message);
        }
    }

    cleanupActiveItem(element) {
        if (element && element.dataset.activeItemId) {
            const itemId = parseInt(element.dataset.activeItemId);
            const index = this.activeItems.findIndex(item => item.id === itemId);
            if (index > -1) {
                // Don't remove the item from the list - keep it for replay functionality
                const item = this.activeItems[index];
                if (item.element === element) {
                    // Just clear the element reference but keep the item in the list
                    item.element = null;
                }
                // Update display to reflect the item is no longer actively showing
                this.updateActiveItemsDisplay();
            }
        }
    }

    initializeFullscreenHandler() {
        // Listen for fullscreen change events (including when user presses Escape)
        const fullscreenHandler = () => {
            const controlPanel = document.querySelector('.control-panel');
            if (!controlPanel) return;

            const isFullscreen = !!(document.fullscreenElement || 
                                  document.webkitFullscreenElement || 
                                  document.mozFullScreenElement ||
                                  document.msFullscreenElement);

            if (isFullscreen) {
                // Entering fullscreen - hide control panel and add body class
                controlPanel.style.display = 'none';
                controlPanel.setAttribute('data-hidden-by-fullscreen', 'true');
                document.body.classList.add('fullscreen-mode');
            } else {
                // Exiting fullscreen - show control panel if it was hidden by fullscreen
                if (controlPanel.getAttribute('data-hidden-by-fullscreen') === 'true') {
                    controlPanel.style.display = '';
                    controlPanel.removeAttribute('data-hidden-by-fullscreen');
                }
                document.body.classList.remove('fullscreen-mode');
            }
        };

        // Add event listeners for all browsers
        document.addEventListener('fullscreenchange', fullscreenHandler);
        document.addEventListener('webkitfullscreenchange', fullscreenHandler);
        document.addEventListener('mozfullscreenchange', fullscreenHandler);
        document.addEventListener('msfullscreenchange', fullscreenHandler);
    }
    
    toggleFullscreen() {
        const fullscreenEnabled = document.fullscreenEnabled || 
                                 document.webkitFullscreenEnabled || 
                                 document.mozFullScreenEnabled ||
                                 document.msFullscreenEnabled;
        
        if (!fullscreenEnabled) {
            console.warn('Fullscreen not supported in this browser');
            return;
        }

        if (!document.fullscreenElement && 
            !document.webkitFullscreenElement && 
            !document.mozFullScreenElement &&
            !document.msFullscreenElement) {
            // Entering fullscreen
            const element = document.documentElement;
            if (element.requestFullscreen) {
                element.requestFullscreen();
            } else if (element.webkitRequestFullscreen) {
                element.webkitRequestFullscreen();
            } else if (element.mozRequestFullScreen) {
                element.mozRequestFullScreen();
            } else if (element.msRequestFullscreen) {
                element.msRequestFullscreen();
            }
        } else {
            // Exiting fullscreen
            if (document.exitFullscreen) {
                document.exitFullscreen();
            } else if (document.webkitExitFullscreen) {
                document.webkitExitFullscreen();
            } else if (document.mozCancelFullScreen) {
                document.mozCancelFullScreen();
            } else if (document.msExitFullscreen) {
                document.msExitFullscreen();
            }
        }
    }
    initializeAISettingsControls() {
  // Inputs (create these IDs in your settingsModal HTML if not present)
  const $ = (id) => document.getElementById(id);

  this.imgPref = $('imgPref');
  this.txtPref = $('txtPref');

  this.keyInputs = [
    'OPENAI_API_KEY','XAI_API_KEY','FAL_API_KEY',
    'GROQ_API_KEY','COHERE_API_KEY','TOGETHER_API_KEY'
  ].reduce((m,k)=> (m[k]=$(`${k}`), m), {});

  this.pollinationsCrop = $('POLLINATIONS_CROP');
  this.imgAllowAlpha    = $('IMG_ALLOW_TRANSPARENCY');

  this.settingsSaveBtn   = $('settingsSave');
  this.settingsExportBtn = $('settingsExport');
  this.settingsImportBtn = $('settingsImport');

  // Load current values into the UI
  this.loadAISettingsIntoUI();

  // Bind
  this.settingsSaveBtn?.addEventListener('click', () => this.saveAISettings(true));
  this.settingsExportBtn?.addEventListener('click', () => this.exportAISettings());
  this.settingsImportBtn?.addEventListener('click', () => this.importAISettings());
  this.imgPref?.addEventListener('change', () => this.updateAPIKeyVisibility());
  this.txtPref?.addEventListener('change', () => this.updateAPIKeyVisibility());
  // Reflect changes live (optional)
  this.imgPref?.addEventListener('change', () => this.saveAISettings(false));
  this.txtPref?.addEventListener('change', () => this.saveAISettings(false));
}

loadAISettingsIntoUI() {
  const get = (k, d='') => localStorage.getItem(k) ?? d;

  if (this.imgPref) this.imgPref.value = get('IMG_AI_PREF','auto');
  if (this.txtPref) this.txtPref.value = get('TXT_AI_PREF','auto');

  Object.entries(this.keyInputs || {}).forEach(([k, el]) => {
    if (el) el.value = get(k,'');
  });

  if (this.pollinationsCrop) this.pollinationsCrop.value = get('POLLINATIONS_CROP','24');
  if (this.imgAllowAlpha)   this.imgAllowAlpha.checked = get('IMG_ALLOW_TRANSPARENCY','1') === '1';
  this.updateAPIKeyVisibility?.();
}
updateAPIKeyVisibility() {
  const imgSel = (this.imgPref?.value || 'auto').toLowerCase();
  const txtSel = (this.txtPref?.value || 'auto').toLowerCase();

  const map = {
    OPENAI_API_KEY:  { scope: 'img', prov: 'openai' },
    XAI_API_KEY:     { scope: 'img', prov: 'xai' },
    FAL_API_KEY:     { scope: 'img', prov: 'fal' },
    GROQ_API_KEY:    { scope: 'txt', prov: 'groq' },
    COHERE_API_KEY:  { scope: 'txt', prov: 'cohere' },
    TOGETHER_API_KEY:{ scope: 'txt', prov: 'together' }
  };

  // You already built this.keyInputs = { OPENAI_API_KEY: <el>, ... }
  for (const [id, el] of Object.entries(this.keyInputs || {})) {
    if (!el) continue;
    const info = map[id];
    if (!info) continue;

    const shouldShow =
      (info.scope === 'img' && imgSel === info.prov) ||
      (info.scope === 'txt' && txtSel === info.prov);

    // prefer the wrapper row if present
    const row = document.getElementById(`row-${id}`) || el.closest('.api-key-row') || el;
    row.style.display = shouldShow ? '' : 'none';
  }
}

saveAISettings(showToast) {
  const put = (k,v) => (v && v.length) ? localStorage.setItem(k, v) : localStorage.removeItem(k);

  if (this.imgPref) put('IMG_AI_PREF', this.imgPref.value);
  if (this.txtPref) put('TXT_AI_PREF', this.txtPref.value);

  Object.entries(this.keyInputs || {}).forEach(([k, el]) => {
    if (el) put(k, (el.value || '').trim());
  });

  if (this.pollinationsCrop) put('POLLINATIONS_CROP', String(Math.max(0, parseInt(this.pollinationsCrop.value||'24',10))));
  if (this.imgAllowAlpha)    put('IMG_ALLOW_TRANSPARENCY', this.imgAllowAlpha.checked ? '1' : '0');

  // Let other modules react
  window.dispatchEvent(new CustomEvent('settings:updated', {
    detail: {
      IMG_AI_PREF: localStorage.getItem('IMG_AI_PREF'),
      TXT_AI_PREF: localStorage.getItem('TXT_AI_PREF')
    }
  }));

  if (showToast) alert('Settings saved.');
}

    // FFmpeg Configuration Controls
    initializeFFmpegControls() {
        // Sidebar Quick Tools - Widget Launchers
        const sidebarApiBtn = document.getElementById('sidebarApiSettingsBtn');
        const sidebarClipboardBtn = document.getElementById('sidebarClipboardBtn');
        
        if (sidebarApiBtn) {
            sidebarApiBtn.addEventListener('click', event => {
                this.openWidgetPopup('api-settings', event.currentTarget);
            });
        }
        
        if (sidebarClipboardBtn) {
            sidebarClipboardBtn.addEventListener('click', () => {
                this.openWidgetPopup('clipboard');
            });
        }
        
        // Refresh FFmpeg.wasm status buttons (control panel and modal)
        const refreshBtn = document.getElementById('refreshFFmpegWasmBtn');
        const modalRefreshBtn = document.getElementById('modalRefreshFFmpegWasmBtn');
        
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                this.checkFFmpegWasmAvailability();
            });
        }
        
        if (modalRefreshBtn) {
            modalRefreshBtn.addEventListener('click', () => {
                this.checkFFmpegWasmAvailability();
            });
        }
        
        // FFmpeg path inputs (control panel and modal)
        const pathInput = document.getElementById('ffmpegPathInput');
        const modalPathInput = document.getElementById('modalFFmpegPathInput');
        const savedPath = localStorage.getItem('ffmpeg_native_path') || '';
        
        // Save Directory input
        const saveDirectoryInput = document.getElementById('saveDirectoryInput');
        const savedDirectory = localStorage.getItem('streaming_save_directory') || 'C:\\Users\\bedes\\Videos';
        if (saveDirectoryInput) saveDirectoryInput.value = savedDirectory;
        
        // Compact Config "Save Config" button - saves both path AND directory
        const saveConfigBtn = document.getElementById('saveConfigurationBtn');
        if (saveConfigBtn) {
            saveConfigBtn.addEventListener('click', () => {
                const ffmpegPath = pathInput?.value?.trim() || '';
                const saveDir = saveDirectoryInput?.value?.trim() || '';
                
                let saved = [];
                
                if (ffmpegPath) {
                    localStorage.setItem('ffmpeg_native_path', ffmpegPath);
                    if (modalPathInput) modalPathInput.value = ffmpegPath;
                    saved.push('FFmpeg path');
                }
                
                if (saveDir) {
                    localStorage.setItem('streaming_save_directory', saveDir);
                    saved.push('Save directory');
                }
                
                if (saved.length > 0) {
                    this.showFFmpegPathStatus(`✅ ${saved.join(' & ')} saved!`, 'success', 'ffmpegPathStatus');
                } else {
                    this.showFFmpegPathStatus('⚠️ Enter values to save', 'warning', 'ffmpegPathStatus');
                }
            });
        }
        
        // Mobile Mode Enable/Disable checkbox
        // This checkbox forces mobile mode ON or OFF regardless of screen size
        const mobileModeCheckbox = document.getElementById('mobileModeEnabledCheckbox');
        if (mobileModeCheckbox) {
            // Load saved state (default: true)
            const mobileModeEnabled = localStorage.getItem('mobile_mode_enabled') !== 'false';
            mobileModeCheckbox.checked = mobileModeEnabled;
            
            mobileModeCheckbox.addEventListener('change', (e) => {
                const enabled = e.target.checked;
                localStorage.setItem('mobile_mode_enabled', enabled.toString());
                
                const controlPanel = document.querySelector('.control-panel');
                
                if (enabled) {
                    document.body.classList.add('mobile-mode-enabled');
                    document.body.classList.add('mobile-mode');
                    // Start in collapsed (horizontal bar) mode
                    if (controlPanel) {
                        controlPanel.classList.add('collapsed');
                    }
                    // Trigger mobile manager reinit if available
                    if (this.app?.mobileManager) {
                        this.app.mobileManager.mobileModeEnabled = true;
                        this.app.mobileManager.initMobileUI();
                    }
                    console.log('📱 Mobile mode ENABLED - horizontal bar active');
                } else {
                    document.body.classList.remove('mobile-mode-enabled');
                    document.body.classList.remove('mobile-mode');
                    // Remove collapsed to restore desktop layout
                    if (controlPanel) {
                        controlPanel.classList.remove('collapsed');
                    }
                    // Trigger mobile manager destroy if available
                    if (this.app?.mobileManager) {
                        this.app.mobileManager.mobileModeEnabled = false;
                        this.app.mobileManager.destroyMobileUI();
                    }
                    console.log('📱 Mobile mode DISABLED - desktop mode forced');
                }
            });
        }
        
        if (pathInput) pathInput.value = savedPath;
        if (modalPathInput) modalPathInput.value = savedPath;
        
        // Test FFmpeg path buttons
        const testBtn = document.getElementById('testFFmpegPathBtn');
        const modalTestBtn = document.getElementById('modalTestFFmpegPathBtn');
        
        if (testBtn) {
            testBtn.addEventListener('click', () => {
                const path = pathInput?.value || '';
                this.testFFmpegPath(path, 'ffmpegPathStatus');
            });
        }
        
        if (modalTestBtn) {
            modalTestBtn.addEventListener('click', () => {
                const path = modalPathInput?.value || '';
                this.testFFmpegPath(path, 'modalFFmpegPathStatus');
            });
        }
        
        // Save FFmpeg path buttons
        const saveBtn = document.getElementById('saveFFmpegPathBtn');
        const modalSaveBtn = document.getElementById('modalSaveFFmpegPathBtn');
        
        if (saveBtn) {
            saveBtn.addEventListener('click', () => {
                const path = pathInput?.value || '';
                if (path.trim()) {
                    localStorage.setItem('ffmpeg_native_path', path.trim());
                    this.showFFmpegPathStatus('✅ FFmpeg path saved!', 'success', 'ffmpegPathStatus');
                    // Sync to modal input
                    if (modalPathInput) modalPathInput.value = path.trim();
                } else {
                    this.showFFmpegPathStatus('⚠️ Please enter a valid path', 'warning', 'ffmpegPathStatus');
                }
            });
        }
        
        if (modalSaveBtn) {
            modalSaveBtn.addEventListener('click', () => {
                const path = modalPathInput?.value || '';
                if (path.trim()) {
                    localStorage.setItem('ffmpeg_native_path', path.trim());
                    this.showFFmpegPathStatus('✅ FFmpeg path saved!', 'success', 'modalFFmpegPathStatus');
                    // Sync to control panel input
                    if (pathInput) pathInput.value = path.trim();
                } else {
                    this.showFFmpegPathStatus('⚠️ Please enter a valid path', 'warning', 'modalFFmpegPathStatus');
                }
            });
        }
        
        // Autosave interval controls (sidebar and modal)
        const autosaveSelect = document.getElementById('autosaveIntervalSelect');
        const modalAutosaveSelect = document.getElementById('modalAutosaveIntervalSelect');
        const savedAutosave = localStorage.getItem('autosave_interval') || '300';
        
        if (autosaveSelect) {
            autosaveSelect.value = savedAutosave;
            autosaveSelect.addEventListener('change', () => {
                localStorage.setItem('autosave_interval', autosaveSelect.value);
                if (modalAutosaveSelect) modalAutosaveSelect.value = autosaveSelect.value;
                console.log(`✅ Auto-save interval: ${autosaveSelect.value}s`);
            });
        }
        
        if (modalAutosaveSelect) {
            modalAutosaveSelect.value = savedAutosave;
            modalAutosaveSelect.addEventListener('change', () => {
                localStorage.setItem('autosave_interval', modalAutosaveSelect.value);
                if (autosaveSelect) autosaveSelect.value = modalAutosaveSelect.value;
                console.log(`✅ Auto-save interval: ${modalAutosaveSelect.value}s`);
            });
        }
        
        // Max chunk size controls (sidebar and modal)
        const maxChunkSelect = document.getElementById('maxChunkSizeSelect');
        const modalMaxChunkSelect = document.getElementById('modalMaxChunkSizeSelect');
        const savedMaxChunk = localStorage.getItem('max_chunk_size') || '1000';
        
        if (maxChunkSelect) {
            maxChunkSelect.value = savedMaxChunk;
            maxChunkSelect.addEventListener('change', () => {
                localStorage.setItem('max_chunk_size', maxChunkSelect.value);
                if (modalMaxChunkSelect) modalMaxChunkSelect.value = maxChunkSelect.value;
                console.log(`✅ Max chunk size: ${maxChunkSelect.value}MB`);
            });
        }
        
        if (modalMaxChunkSelect) {
            modalMaxChunkSelect.value = savedMaxChunk;
            modalMaxChunkSelect.addEventListener('change', () => {
                localStorage.setItem('max_chunk_size', modalMaxChunkSelect.value);
                if (maxChunkSelect) maxChunkSelect.value = modalMaxChunkSelect.value;
                console.log(`✅ Max chunk size: ${modalMaxChunkSelect.value}MB`);
            });
        }
        
        // Modal Save Configuration button
        const modalSaveConfigBtn = document.getElementById('modalSaveConfigBtn');
        if (modalSaveConfigBtn) {
            modalSaveConfigBtn.addEventListener('click', () => {
                // Save all settings from modal
                const autosaveValue = modalAutosaveSelect?.value || '300';
                const maxChunkValue = modalMaxChunkSelect?.value || '1000';
                
                localStorage.setItem('autosave_interval', autosaveValue);
                localStorage.setItem('max_chunk_size', maxChunkValue);
                
                // Sync to sidebar
                if (autosaveSelect) autosaveSelect.value = autosaveValue;
                if (maxChunkSelect) maxChunkSelect.value = maxChunkValue;
                
                // Show success message
                const statusSpan = document.getElementById('modalAutosaveStatus');
                if (statusSpan) {
                    statusSpan.textContent = 'Saved!';
                    statusSpan.classList.add('active');
                    setTimeout(() => {
                        statusSpan.textContent = autosaveValue === '0' ? 'Off' : 'On';
                    }, 2000);
                }
                
                console.log('✅ Configuration saved:', { autosaveValue, maxChunkValue });
            });
        }
    }
    
    // Test FFmpeg path validity
    testFFmpegPath(path, statusDivId = 'ffmpegPathStatus') {
        if (!path || !path.trim()) {
            this.showFFmpegPathStatus('⚠️ Please enter a path to test', 'warning', statusDivId);
            return;
        }
        
        // Basic validation
        const isValidPath = path.toLowerCase().includes('ffmpeg') && 
                           (path.endsWith('.exe') || path.endsWith('ffmpeg'));
        
        if (isValidPath) {
            this.showFFmpegPathStatus('✅ Path format looks valid! Make sure FFmpeg is installed at this location.', 'success', statusDivId);
        } else {
            this.showFFmpegPathStatus('❌ Invalid path format. Should point to ffmpeg.exe (e.g., C:\\ffmpeg\\bin\\ffmpeg.exe)', 'error', statusDivId);
        }
    }
    
    // Show FFmpeg path status message (supports both div and inline span)
    showFFmpegPathStatus(message, type, statusDivId = 'ffmpegPathStatus') {
        const statusEl = document.getElementById(statusDivId);
        if (!statusEl) return;
        
        const colors = {
            success: '#4CAF50',
            warning: '#FF9800',
            error: '#F44336'
        };
        
        // Short message for compact inline display
        const shortMessage = message.length > 30 ? message.substring(0, 27) + '...' : message;
        statusEl.textContent = shortMessage;
        statusEl.title = message; // Full message on hover
        
        // Remove previous status classes
        statusEl.classList.remove('success', 'error', 'warning');
        statusEl.classList.add(type);
        
        // For legacy div-based status (display: block/none)
        if (statusEl.tagName === 'DIV') {
            statusEl.style.display = 'block';
            statusEl.style.color = colors[type] || '#888';
            statusEl.style.background = `${colors[type]}22` || 'rgba(136,136,136,0.1)';
        } else {
            // Inline span - just set color
            statusEl.style.color = colors[type] || 'inherit';
        }
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            if (statusEl.tagName === 'DIV') {
                statusEl.style.display = 'none';
            } else {
                statusEl.textContent = '';
                statusEl.classList.remove('success', 'error', 'warning');
            }
        }, 5000);
    }

    // Smart Popup Library Methods
    setupSmartPopupDragging() {
        const header = document.querySelector('.smart-popup-header');
        if (!header) return;

        header.addEventListener('mousedown', (e) => {
            if (e.target.closest('.smart-popup-controls')) return;
            
            this.smartPopupState.isDragging = true;
            const rect = this.smartPopupFrame.getBoundingClientRect();
            this.smartPopupState.dragOffset = {
                x: e.clientX - rect.left,
                y: e.clientY - rect.top
            };
            
            document.addEventListener('mousemove', this.handleSmartPopupDrag.bind(this));
            document.addEventListener('mouseup', this.handleSmartPopupDragEnd.bind(this));
            e.preventDefault();
        });
    }

    handleSmartPopupDrag(e) {
        if (!this.smartPopupState.isDragging || this.smartPopupState.isMaximized) return;
        
        const x = e.clientX - this.smartPopupState.dragOffset.x;
        const y = e.clientY - this.smartPopupState.dragOffset.y;
        
        const popupRect = this.smartPopupFrame.getBoundingClientRect();
        
        // Use unified iframe boundary system (full area for recording controls)
        const constrained = this.app.constrainToIframeBounds(
            { width: popupRect.width, height: popupRect.height },
            x,
            y,
            true // Use full iframe area for recording controls
        );
        
        this.smartPopupFrame.style.position = 'fixed';
        this.smartPopupFrame.style.left = `${constrained.x}px`;
        this.smartPopupFrame.style.top = `${constrained.y}px`;
        this.smartPopupFrame.style.margin = '0';
        
        console.log(`⏸️ Recording Popup constrained to iframe bounds: ${constrained.x.toFixed(0)},${constrained.y.toFixed(0)}`);
    }

    handleSmartPopupDragEnd() {
        this.smartPopupState.isDragging = false;
        document.removeEventListener('mousemove', this.handleSmartPopupDrag.bind(this));
        document.removeEventListener('mouseup', this.handleSmartPopupDragEnd.bind(this));
    }

    showSmartPopup(options = {}) {
        const {
            title = 'Smart Tool',
            content = '',
            contentType = 'html', // 'html', 'iframe', 'widget'
            width = '800px',
            height = '600px',
            onClose = null
        } = options;

        if (this.smartPopupContainer) {
            // Set title
            this.smartPopupTitle.textContent = title;
            
            // Set size
            this.smartPopupFrame.style.width = width;
            this.smartPopupFrame.style.height = height;
            
            // Reset states
            this.smartPopupState.isMinimized = false;
            this.smartPopupState.isMaximized = false;
            this.smartPopupFrame.classList.remove('minimized', 'maximized');
            
            // Reset position
            this.smartPopupFrame.style.position = 'relative';
            this.smartPopupFrame.style.left = 'auto';
            this.smartPopupFrame.style.top = 'auto';
            this.smartPopupFrame.style.margin = '2% auto 0';
            
            // Set content based on type
            this.setSmartPopupContent(content, contentType);
            
            // Store close callback
            this.smartPopupCloseCallback = onClose;
            
            // Show container
            this.smartPopupContainer.style.display = 'block';
            document.body.style.overflow = 'hidden';
            
            return {
                container: this.smartPopupContainer,
                frame: this.smartPopupFrame,
                content: this.smartPopupContent,
                updateContent: (newContent, newType = contentType) => {
                    this.setSmartPopupContent(newContent, newType);
                },
                updateTitle: (newTitle) => {
                    this.smartPopupTitle.textContent = newTitle;
                }
            };
        }
    }

    setSmartPopupContent(content, contentType) {
        if (!this.smartPopupContent) return;
        
        // Clear existing content
        this.smartPopupContent.innerHTML = '';
        
        switch (contentType) {
            case 'iframe':
                const iframe = document.createElement('iframe');
                iframe.className = 'smart-popup-iframe';
                iframe.src = content;
                iframe.onload = () => {
                    // Hide loading state if present
                    const loading = this.smartPopupContent.querySelector('.smart-popup-loading');
                    if (loading) loading.style.display = 'none';
                };
                this.smartPopupContent.appendChild(iframe);
                break;
                
            case 'widget':
                const widgetContainer = document.createElement('div');
                widgetContainer.className = 'smart-popup-widget-content';
                widgetContainer.innerHTML = content;
                this.smartPopupContent.appendChild(widgetContainer);
                break;
                
            case 'html':
            default:
                const htmlContainer = document.createElement('div');
                htmlContainer.className = 'smart-popup-html-content';
                htmlContainer.innerHTML = content;
                this.smartPopupContent.appendChild(htmlContainer);
                break;
        }
    }

    hideSmartPopup() {
        if (this.smartPopupContainer) {
            this.smartPopupContainer.style.display = 'none';
            document.body.style.overflow = 'auto';
            
            // Call close callback if provided
            if (this.smartPopupCloseCallback) {
                this.smartPopupCloseCallback();
                this.smartPopupCloseCallback = null;
            }
        }
    }

    toggleSmartPopupMinimize() {
        this.smartPopupState.isMinimized = !this.smartPopupState.isMinimized;
        
        if (this.smartPopupState.isMinimized) {
            this.smartPopupFrame.classList.add('minimized');
            this.smartPopupMinimize.textContent = '+';
            this.smartPopupMinimize.title = 'Restore';
        } else {
            this.smartPopupFrame.classList.remove('minimized');
            this.smartPopupMinimize.textContent = '−';
            this.smartPopupMinimize.title = 'Minimize';
        }
    }

    toggleSmartPopupMaximize() {
        this.smartPopupState.isMaximized = !this.smartPopupState.isMaximized;
        
        if (this.smartPopupState.isMaximized) {
            this.smartPopupFrame.classList.add('maximized');
            this.smartPopupMaximize.textContent = '❐';
            this.smartPopupMaximize.title = 'Restore';
            // Reset position when maximized
            this.smartPopupFrame.style.position = 'relative';
            this.smartPopupFrame.style.left = 'auto';
            this.smartPopupFrame.style.top = 'auto';
            this.smartPopupFrame.style.margin = '1% auto 0';
        } else {
            this.smartPopupFrame.classList.remove('maximized');
            this.smartPopupMaximize.textContent = '□';
            this.smartPopupMaximize.title = 'Maximize';
            this.smartPopupFrame.style.margin = '2% auto 0';
        }
    }

    // Quick helper methods for common popup types
    showSmartAlert(title, message, onClose = null) {
        return this.showSmartPopup({
            title: title,
            content: `<div style="padding: 20px; text-align: center;"><h3>${title}</h3><p>${message}</p></div>`,
            contentType: 'html',
            width: '400px',
            height: '200px',
            onClose: onClose
        });
    }

    showSmartWidget(title, widgetUrl, options = {}) {
        return this.showSmartPopup({
            title: title,
            content: widgetUrl,
            contentType: 'iframe',
            width: options.width || '800px',
            height: options.height || '600px',
            onClose: options.onClose
        });
    }

    showSmartHTML(title, htmlContent, options = {}) {
        return this.showSmartPopup({
            title: title,
            content: htmlContent,
            contentType: 'html',
            width: options.width || '600px',
            height: options.height || '400px',
            onClose: options.onClose
        });
    }

    exportAISettings() {
        const keys = [
            'IMG_AI_PREF','TXT_AI_PREF','POLLINATIONS_CROP','IMG_ALLOW_TRANSPARENCY',
            'OPENAI_API_KEY','XAI_API_KEY','FAL_API_KEY','GROQ_API_KEY','COHERE_API_KEY','TOGETHER_API_KEY'
        ];
        const obj = keys.reduce((m,k)=> (m[k]=localStorage.getItem(k)||'', m), {});
        const blob = new Blob([JSON.stringify(obj,null,2)], {type:'application/json'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'streaming-studio-settings.json'; a.click();
        setTimeout(()=>URL.revokeObjectURL(url), 800);
    }

    importAISettings() {
        const inp = document.createElement('input');
        inp.type='file'; inp.accept='application/json';
        inp.onchange = async () => {
            const f = inp.files?.[0]; if (!f) return;
            const text = await f.text().catch(()=>null); if (!text) return;
            try {
                const j = JSON.parse(text);
                Object.entries(j).forEach(([k,v]) => { if (typeof v === 'string') localStorage.setItem(k,v); });
                this.loadAISettingsIntoUI();
                window.dispatchEvent(new CustomEvent('settings:updated', { detail: j }));
                alert('Settings imported.');
            } catch { alert('Invalid settings file'); }
        };
        inp.click();
    }

    // Synchronized playback for iframe recording + voice recording
    startSynchronizedPlayback(iframeItem) {
        try {
            console.log('🎭 Starting synchronized playback...');
            
            // Clean up existing sync overlays but preserve protected video overlays
            const existingOverlays = document.querySelectorAll('.sync-playback-overlay');
            existingOverlays.forEach(overlay => overlay.remove());
            
            // Do NOT remove video overlays - they're separate
            
            // Find corresponding voice recording (within 10 seconds)
            const voiceItem = this.activeItems.find(item => 
                item.type === 'voice-recording' && 
                Math.abs(item.timestamp - iframeItem.timestamp) < 10000
            );
            
            if (!voiceItem) {
                // Fallback to just playing video with warning
                this.showToast('No matching audio found - playing video only', 'warning', 2000);
                if (this.app.iframeRecorder) {
                    this.app.iframeRecorder.replayRecording();
                }
                return;
            }
            
            // DON'T clear content area - create overlay like video-only
            const contentArea = document.querySelector('.content-area');
            if (contentArea && this.app.iframeRecorder) {
                // Save current iframe content reference (but don't clear it) 
                this.app.iframeRecorder.saveCurrentContent(contentArea);
            }
            
            // Create video element from iframe recording data
            if (!iframeItem.settings || !iframeItem.settings.source) {
                this.showToast('Video recording missing source data', 'warning', 2000);
                return;
            }
            
            console.log('🎬 Creating video element from iframe recording');
            const video = document.createElement('video');
            video.src = iframeItem.settings.source.data;
            video.controls = true;
            video.autoplay = false;
            video.muted = false;
            video.style.cssText = 'width: 100%; height: auto; display: block; border-radius: 8px;';
            video.id = 'sync-video-overlay';
            
            // Create audio element from voice recording data
            console.log('🎤 Creating audio element from voice recording');
            const audio = document.createElement('audio');
            if (voiceItem.settings && voiceItem.settings.audioUrl) {
                audio.src = voiceItem.settings.audioUrl;
            } else if (voiceItem.element) {
                const existingAudio = voiceItem.element.querySelector('audio');
                if (existingAudio) {
                    audio.src = existingAudio.src;
                }
            }
            audio.controls = false; // Hidden for sync
            audio.id = 'sync-audio-element';
            
            if (!audio.src) {
                this.showToast('Voice recording missing audio source', 'warning', 2000);
                return;
            }
            
            // Create overlay container with info-modal style
            const syncContainer = document.createElement('div');
            syncContainer.className = 'info-modal sync-playback-overlay';
            syncContainer.style.cssText = `
                display: flex;
                z-index: 25000;
            `;
            
            // Create framed content wrapper matching info-modal
            const contentWrapper = document.createElement('div');
            contentWrapper.className = 'info-modal-content';
            contentWrapper.style.cssText = `
                max-width: 90vw;
                max-height: 90vh;
                width: 1000px;
                overflow-y: auto;
            `;
            
            // Create header with close button
            const header = document.createElement('div');
            header.className = 'info-modal-header';
            header.innerHTML = `
                <h3>🎭 Synchronized Playback</h3>
                <button class="info-close-btn" id="syncCloseBtn">×</button>
            `;
            
            // Create body
            const body = document.createElement('div');
            body.className = 'info-modal-body';
            body.style.padding = '20px';
            
            contentWrapper.appendChild(header);
            contentWrapper.appendChild(body);
            syncContainer.appendChild(contentWrapper);
            
            // Create settings bar with Time Offset, Audio Gain, Format
            const settingsPanel = document.createElement('div');
            settingsPanel.className = 'sync-settings-panel';
            settingsPanel.style.cssText = `
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 20px;
                flex-wrap: wrap;
                padding: 15px;
                background: rgba(255, 255, 255, 0.05);
                border-radius: 8px;
                border: 1px solid rgba(255, 255, 255, 0.1);
                margin-bottom: 15px;
            `;

            // Time offset control
            const timeOffsetGroup = document.createElement('div');
            timeOffsetGroup.style.cssText = 'display: flex; align-items: center; gap: 8px;';
            const timeOffsetLabel = document.createElement('label');
            timeOffsetLabel.textContent = 'Time Offset:';
            timeOffsetLabel.style.cssText = 'color: rgba(255,255,255,0.8); font-size: 13px;';
            
            const timeOffsetInput = document.createElement('input');
            timeOffsetInput.type = 'range';
            timeOffsetInput.min = '-5';
            timeOffsetInput.max = '5';
            timeOffsetInput.step = '0.1';
            timeOffsetInput.value = '0';
            timeOffsetInput.style.cssText = 'width: 100px; accent-color: #3498db;';
            
            const timeOffsetValue = document.createElement('span');
            timeOffsetValue.textContent = '+0.0s';
            timeOffsetValue.style.cssText = 'color: #3498db; font-size: 13px; font-weight: 600; min-width: 45px;';

            // Audio gain control
            const gainGroup = document.createElement('div');
            gainGroup.style.cssText = 'display: flex; align-items: center; gap: 8px;';
            const gainLabel = document.createElement('label');
            gainLabel.textContent = 'Audio Gain:';
            gainLabel.style.cssText = 'color: rgba(255,255,255,0.8); font-size: 13px;';
            
            const gainInput = document.createElement('input');
            gainInput.type = 'range';
            gainInput.min = '-20';
            gainInput.max = '20';
            gainInput.step = '1';
            gainInput.value = '-2';
            gainInput.style.cssText = 'width: 100px; accent-color: #2ecc71;';
            
            const gainValue = document.createElement('span');
            gainValue.textContent = '-2dB';
            gainValue.style.cssText = 'color: #2ecc71; font-size: 13px; font-weight: 600; min-width: 45px;';

            // Format selection
            const formatGroup = document.createElement('div');
            formatGroup.style.cssText = 'display: flex; align-items: center; gap: 8px;';
            const formatLabel = document.createElement('label');
            formatLabel.textContent = 'Format:';
            formatLabel.style.cssText = 'color: rgba(255,255,255,0.8); font-size: 13px;';
            
            const formatSelect = document.createElement('select');
            formatSelect.innerHTML = `
                <option value="webm">WebM</option>
                <option value="mp4">MP4</option>
                <option value="avi">AVI</option>
                <option value="mkv">MKV</option>
            `;
            formatSelect.style.cssText = 'padding: 5px 10px; border-radius: 5px; font-size: 13px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); color: white;';

            // Update displays with real-time sync
            timeOffsetInput.addEventListener('input', () => {
                const value = parseFloat(timeOffsetInput.value);
                timeOffsetValue.textContent = `${value >= 0 ? '+' : ''}${value.toFixed(1)}s`;
                // Apply real-time offset
                if (!audio.paused && !video.paused) {
                    audio.currentTime = Math.max(0, video.currentTime + value);
                }
            });

            gainInput.addEventListener('input', () => {
                const value = parseInt(gainInput.value);
                gainValue.textContent = `${value >= 0 ? '+' : ''}${value}dB`;
                // Apply real-time gain (approximation using volume)
                audio.volume = Math.max(0, Math.min(1, Math.pow(10, value / 20)));
            });

            // Apply initial gain
            audio.volume = Math.max(0, Math.min(1, Math.pow(10, -2 / 20)));

            timeOffsetGroup.appendChild(timeOffsetLabel);
            timeOffsetGroup.appendChild(timeOffsetInput);
            timeOffsetGroup.appendChild(timeOffsetValue);
            
            gainGroup.appendChild(gainLabel);
            gainGroup.appendChild(gainInput);
            gainGroup.appendChild(gainValue);
            
            formatGroup.appendChild(formatLabel);
            formatGroup.appendChild(formatSelect);
            
            settingsPanel.appendChild(timeOffsetGroup);
            settingsPanel.appendChild(gainGroup);
            settingsPanel.appendChild(formatGroup);

            // Create stop button
            const stopBtn = document.createElement('button');
            stopBtn.textContent = '⏹️ Stop';
            stopBtn.className = 'sync-stop-btn';
            stopBtn.style.cssText = `
                background: #FF9800;
                color: white;
                border: none;
                padding: 12px 24px;
                border-radius: 8px;
                cursor: pointer;
                font-size: 15px;
                font-weight: 600;
                transition: all 0.3s ease;
                box-shadow: 0 2px 4px rgba(0,0,0,0.2);
            `;
            stopBtn.onmouseover = () => stopBtn.style.transform = 'translateY(-2px)';
            stopBtn.onmouseout = () => stopBtn.style.transform = 'translateY(0)';
            
            stopBtn.addEventListener('click', () => {
                video.pause();
                audio.pause();
                video.currentTime = 0;
                audio.currentTime = 0;
            });
            
            console.log('🎮 Creating sync player action buttons');
            
            // Create Save Both + BAT button (saves files and generates BAT)
            const saveBothBatBtn = document.createElement('button');
            saveBothBatBtn.textContent = '📦 Save Both+BAT';
            saveBothBatBtn.className = 'sync-save-both-bat-btn';
            saveBothBatBtn.style.cssText = `
                background: var(--primary-color, #4CAF50);
                color: white;
                border: none;
                padding: 12px 24px;
                border-radius: 8px;
                cursor: pointer;
                font-size: 15px;
                font-weight: 600;
                transition: all 0.3s ease;
                box-shadow: 0 2px 4px rgba(0,0,0,0.2);
            `;
            saveBothBatBtn.onmouseover = () => saveBothBatBtn.style.transform = 'translateY(-2px)';
            saveBothBatBtn.onmouseout = () => saveBothBatBtn.style.transform = 'translateY(0)';

            saveBothBatBtn.addEventListener('click', () => {
                this.showToast('📦 Saving files + BAT...', 'info');
                const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                const settings = {
                    timeOffset: parseFloat(timeOffsetInput.value),
                    audioGain: parseInt(gainInput.value),
                    format: formatSelect.value,
                    timestamp: timestamp
                };
                
                // Save files first with exact timestamp
                this.saveWithSettings(iframeItem, voiceItem, settings);
                
                // Generate .bat file with same timestamp (delay to avoid popup blocker)
                setTimeout(() => {
                    this.generateBatFile(settings);
                }, 1000);
            });
            
            // Create Save .BAT only button (just generates BAT file)
            const saveBatBtn = document.createElement('button');
            saveBatBtn.textContent = '📝 Save .BAT';
            saveBatBtn.className = 'sync-save-bat-btn';
            saveBatBtn.style.cssText = `
                background: #9b59b6;
                color: white;
                border: none;
                padding: 12px 24px;
                border-radius: 8px;
                cursor: pointer;
                font-size: 15px;
                font-weight: 600;
                transition: all 0.3s ease;
                box-shadow: 0 2px 4px rgba(0,0,0,0.2);
            `;
            saveBatBtn.onmouseover = () => saveBatBtn.style.transform = 'translateY(-2px)';
            saveBatBtn.onmouseout = () => saveBatBtn.style.transform = 'translateY(0)';

            saveBatBtn.addEventListener('click', () => {
                this.showToast('📝 Generating BAT file...', 'info');
                const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                const settings = {
                    timeOffset: parseFloat(timeOffsetInput.value),
                    audioGain: parseInt(gainInput.value),
                    format: formatSelect.value,
                    timestamp: timestamp
                };
                
                // Only generate BAT file
                this.generateBatFile(settings);
            });

            // Create "Merge in Browser" button (only if FFmpeg.wasm available)
            const mergeBtn = document.createElement('button');
            mergeBtn.textContent = '🌐 Merge';
            mergeBtn.className = 'sync-merge-btn';
            mergeBtn.style.cssText = `
                background: ${this.ffmpegWasmAvailable ? '#27ae60' : '#555'};
                color: white;
                border: none;
                padding: 12px 24px;
                border-radius: 8px;
                cursor: ${this.ffmpegWasmAvailable ? 'pointer' : 'not-allowed'};
                font-size: 15px;
                font-weight: 600;
                opacity: ${this.ffmpegWasmAvailable ? '1' : '0.5'};
                transition: all 0.3s ease;
                box-shadow: 0 2px 4px rgba(0,0,0,0.2);
            `;
            if (this.ffmpegWasmAvailable) {
                mergeBtn.onmouseover = () => mergeBtn.style.transform = 'translateY(-2px)';
                mergeBtn.onmouseout = () => mergeBtn.style.transform = 'translateY(0)';
            }
            mergeBtn.disabled = !this.ffmpegWasmAvailable;
            
            // Better tooltip based on why it's disabled
            const hasSharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
            mergeBtn.title = this.ffmpegWasmAvailable ? 
                'Merge video + audio directly in browser using FFmpeg.wasm' : 
                (!hasSharedArrayBuffer ? 
                    '❌ Browser merge requires HTTPS or localhost. Use "💾 Save .bat" instead.' : 
                    '❌ FFmpeg.wasm not loaded. Use "💾 Save .bat" instead.');

            mergeBtn.addEventListener('click', () => {
                if (this.ffmpegWasmAvailable) {
                    this.showToast('🌐 Starting browser merge...', 'info');
                    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                    video.pause();
                    audio.pause();
                    syncContainer.remove();
                    this.showBrowserMergeModal(iframeItem, voiceItem, timestamp);
                }
            });

            // Create button row
            const buttonRow = document.createElement('div');
            buttonRow.style.cssText = `
                display: flex;
                justify-content: center;
                align-items: center;
                gap: 12px;
                margin-top: 15px;
                flex-wrap: wrap;
            `;
            buttonRow.appendChild(stopBtn);
            buttonRow.appendChild(saveBothBatBtn);
            buttonRow.appendChild(saveBatBtn);
            buttonRow.appendChild(mergeBtn);
            
            // Add all elements to body with settings panel
            body.appendChild(video);
            body.appendChild(settingsPanel);
            body.appendChild(buttonRow);
            body.appendChild(audio); // Hidden audio element
            
            // Add close button event listener
            header.querySelector('#syncCloseBtn').addEventListener('click', () => {
                video.pause();
                audio.pause();
                syncContainer.remove();
            });
            
            // Close on overlay click
            syncContainer.addEventListener('click', (e) => {
                if (e.target === syncContainer) {
                    video.pause();
                    audio.pause();
                    syncContainer.remove();
                }
            });
            
            // Add overlay to document body
            document.body.appendChild(syncContainer);
            this.showToast('🎭 Sync Player opened', 'success');
            
            // Reset both to beginning
            video.currentTime = 0;
            audio.currentTime = 0;
            
            // Start both simultaneously
            const startPromises = [
                video.play(),
                audio.play()
            ];
            
            Promise.all(startPromises).then(() => {
                // Sync playback states
                const syncPlayback = () => {
                    if (Math.abs(video.currentTime - audio.currentTime) > 0.2) {
                        // If drift is more than 200ms, resync
                        audio.currentTime = video.currentTime;
                    }
                };
                
                // Monitor for sync every 500ms
                const syncInterval = setInterval(syncPlayback, 500);
                
                // Cleanup when either ends
                const handleEnd = () => {
                    clearInterval(syncInterval);
                };
                
                video.addEventListener('ended', handleEnd, { once: true });
                audio.addEventListener('ended', handleEnd, { once: true });
                
                // If user pauses video, pause audio too
                video.addEventListener('pause', () => {
                    if (!audio.paused) {
                        audio.pause();
                        console.log('⏸️ Synchronized pause');
                    }
                });
                
                video.addEventListener('play', () => {
                    if (audio.paused) {
                        audio.play();
                        console.log('▶️ Synchronized resume');
                    }
                });
                
            }).catch(error => {
                console.error('❌ Error starting synchronized playback:', error);
                console.log('📺 Falling back to video-only playback');
                
                // Fallback to just video
                video.play().catch(videoError => {
                    console.error('❌ Video playback also failed:', videoError);
                });
            });
            
        } catch (error) {
            console.error('❌ Synchronized playback error:', error);
            // Final fallback - use iframe recorder replay
            if (this.app.iframeRecorder) {
                console.log('📺 Final fallback to iframe recorder replay');
                this.app.iframeRecorder.replayRecording();
            }
        }
    }

    // Save both video and audio with applied settings
    saveWithSettings(videoItem, audioItem, settings) {
        try {
            console.log('💾 Saving with settings:', settings);
            
            const config = this.getUserConfig();
            const timestamp = settings.timestamp || new Date().toISOString().replace(/[:.]/g, '-');
            
            // Video file
            if (videoItem.settings && videoItem.settings.source) {
                const videoLink = document.createElement('a');
                videoLink.href = videoItem.settings.source.data;
                videoLink.download = `video_${timestamp}_offset${settings.timeOffset}s.webm`;
                videoLink.click();
            }
            
            // Audio file
            if (audioItem.settings && audioItem.settings.audioUrl) {
                const audioLink = document.createElement('a');
                audioLink.href = audioItem.settings.audioUrl;
                audioLink.download = `audio_${timestamp}_gain${settings.audioGain}dB.webm`;
                setTimeout(() => audioLink.click(), 500); // Delay to avoid popup blocker
            }
            
            console.log(`✅ Files saved with settings applied to: ${config.saveDirectory}`);
            
            // Show user instructions
            setTimeout(() => {
                alert(`💾 Files downloaded!\n\nSave them to: ${config.saveDirectory}\n\nThen run the generated .bat file to merge them.\n\nUse ⚙️ Config button to change save directory.`);
            }, 1000);
            
        } catch (error) {
            console.error('❌ Error saving with settings:', error);
        }
    }

    // Get user configuration
    getUserConfig() {
        const config = localStorage.getItem('streamingStudioConfig');
        let parsedConfig = config ? JSON.parse(config) : {};
        
        // CRITICAL: Always use the FFmpeg path from RecordingManager's storage
        // This ensures consistency with the API Settings widget
        const storedFFmpegPath = localStorage.getItem('ffmpeg_native_path');
        if (storedFFmpegPath) {
            // Clean up any duplicate folder names in path
            const pathParts = storedFFmpegPath.split('\\');
            const cleanParts = [];
            for (let i = 0; i < pathParts.length; i++) {
                if (i > 0 && pathParts[i] === pathParts[i - 1]) continue;
                cleanParts.push(pathParts[i]);
            }
            parsedConfig.ffmpegPath = cleanParts.join('\\');
        }
        
        // Default configuration fallback
        return {
            saveDirectory: parsedConfig.saveDirectory || 'C:\\Users\\bedes\\Downloads',
            ffmpegPath: parsedConfig.ffmpegPath || 'ffmpeg'
        };
    }

    // Save user configuration
    saveUserConfig(config) {
        localStorage.setItem('streamingStudioConfig', JSON.stringify(config));
    }

    // Show configuration dialog - Advanced Path Configuration Modal
    showConfigDialog() {
        const config = this.getUserConfig();
        
        // Get mobile mode setting
        const mobileModeEnabled = localStorage.getItem('mobile_mode_enabled') !== 'false'; // Default true
        
        const overlay = document.createElement('div');
        overlay.className = 'info-modal';
        overlay.style.cssText = `
            display: flex; z-index: 35000;
        `;

        const dialog = document.createElement('div');
        dialog.className = 'info-modal-content';

        dialog.innerHTML = `
            <div class="info-modal-header">
                <h3>⚙️ Configuration Settings</h3>
                <button class="info-close-btn" id="configCloseBtn">×</button>
            </div>
            <div class="info-modal-body">
            
            <!-- Quick Tools Section - TOP -->
            <div class="config-section" style="margin-bottom: 20px;">
                <label class="config-section-title" style="font-size: 16px; color: #88a4ff;">🔧 Quick Tools</label>
                <div style="display: flex; gap: 10px; margin-top: 10px;">
                    <button id="openApiSettingsWidget" class="config-action-btn" style="flex: 1; background: linear-gradient(135deg, rgba(102, 126, 234, 0.4), rgba(118, 75, 162, 0.4)); border: 1px solid rgba(102, 126, 234, 0.6); padding: 14px 12px; border-radius: 8px; color: #fff; font-size: 14px; cursor: pointer; transition: all 0.2s ease;">
                        🗝️ API Settings
                    </button>
                    <button id="openClipboardWidget" class="config-action-btn" style="flex: 1; background: linear-gradient(135deg, rgba(46, 204, 113, 0.4), rgba(39, 174, 96, 0.4)); border: 1px solid rgba(46, 204, 113, 0.6); padding: 14px 12px; border-radius: 8px; color: #fff; font-size: 14px; cursor: pointer; transition: all 0.2s ease;">
                        📋 Clipboard
                    </button>
                </div>
            </div>
            
            <div style="height: 1px; background: rgba(255,255,255,0.1); margin: 15px 0 20px 0;"></div>
            
            <!-- Display Settings Section -->
            <div class="config-section" style="margin-bottom: 20px;">
                <label class="config-section-title" style="font-size: 16px; color: #88a4ff;">📱 Display Settings</label>
                <div style="margin-top: 12px; padding: 15px; background: rgba(102, 126, 234, 0.1); border-radius: 8px; border: 1px solid rgba(102, 126, 234, 0.3);">
                    <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                        <input type="checkbox" id="mobileModeEnabled" ${mobileModeEnabled ? 'checked' : ''} 
                            style="width: 20px; height: 20px; accent-color: #667eea; cursor: pointer;">
                        <div>
                            <div style="font-weight: 600; color: #fff; font-size: 14px;">📱 Small-screen mobile mode</div>
                            <div style="font-size: 12px; color: rgba(255,255,255,0.7); margin-top: 4px;">
                                Enable horizontal bottom bar &amp; mobile UI changes for screens &lt;610px
                            </div>
                        </div>
                    </label>
                </div>
            </div>
            
            <div style="height: 1px; background: rgba(255,255,255,0.1); margin: 15px 0 20px 0;"></div>
            
            <!-- Merge Method Explanation -->
            <div class="config-info-box" style="display: block; background: rgba(102, 126, 234, 0.15); border-left: 4px solid #667eea; margin-bottom: 20px;">
                <div class="config-info-title" style="color: #88a4ff; margin-bottom: 8px; font-size: 16px;">📚 Two Ways to Merge Video + Voice</div>
                <div class="config-info-content" style="font-size: 14px; line-height: 1.8; color: #ffffff;">
                    <strong style="color: #3498db;">🌐 Online (FFmpeg.wasm):</strong> Merge directly in browser using memory blobs - no file downloads<br>
                    <strong style="color: #ff9800;">💻 Offline (Native FFmpeg):</strong> Download files to disk, then merge with .bat script
                </div>
            </div>
            
            <!-- FFmpeg.wasm Online Status -->
            <div class="config-status-box" style="background: rgba(52, 152, 219, 0.08); border: 2px solid rgba(52, 152, 219, 0.3); padding: 20px;">
                <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 15px;">
                    <div>
                        <div class="config-status-title" style="font-size: 18px; margin-bottom: 6px; color: #ffffff; font-weight: 700;">🌐 FFmpeg.wasm Status</div>
                        <div class="config-status-detail" style="font-size: 13px; color: rgba(255,255,255,0.8);">Browser-based merging • No installation required</div>
                    </div>
                    <button id="refreshWasmBtn" class="btn btn-info btn-sm config-refresh-btn" title="Test connection" style="padding: 8px 16px;">🔄 Test</button>
                </div>
                
                <div style="display: flex; align-items: center; gap: 15px; padding: 15px; background: rgba(0,0,0,0.2); border-radius: 8px; border: 1px solid rgba(255,255,255,0.1);">
                    <span id="configWasmStatusIcon" style="font-size: 36px; line-height: 1;">⏳</span>
                    <div style="flex: 1;">
                        <div id="configWasmStatusText" style="font-weight: 700; font-size: 16px; margin-bottom: 5px; color: #ffffff;">Checking connection...</div>
                        <div id="configWasmStatusDetail" style="font-size: 14px; color: rgba(255,255,255,0.9); line-height: 1.5;">Testing CDN access and SharedArrayBuffer support...</div>
                    </div>
                </div>
                
                <!-- Success Info -->
                <div id="configWasmInfo" class="config-info-box" style="display: none; margin-top: 15px; background: rgba(76, 175, 80, 0.15); border-left: 4px solid #4caf50; padding: 15px;">
                    <div class="config-info-title" style="color: #66bb6a; font-size: 16px; font-weight: 700;">✅ Online Merging Ready!</div>
                    <div class="config-info-content" style="color: #ffffff; font-size: 14px; line-height: 1.8; margin-top: 8px;">
                        <strong>How it works:</strong><br>
                        • Uses <strong>memory blobs</strong> (video + audio stored in RAM)<br>
                        • <strong>Smart CDN loader</strong> tests multiple sources (unpkg, jsdelivr) with automatic fallback<br>
                        • Supports <strong>multiple versions</strong> (0.12.x, 0.11.x, 0.10.x) - tries latest first<br>
                        • Merges directly in browser - <strong>no file downloads needed</strong><br>
                        • Click "🔀 Merge" button to open merge tool with auto-loaded blobs
                    </div>
                </div>
                
                <!-- Offline Info -->
                <div id="configWasmOffline" class="config-info-box" style="display: none; margin-top: 15px; background: rgba(244, 67, 54, 0.15); border-left: 4px solid #f44336; padding: 15px;">
                    <div class="config-info-title" style="color: #ff6b6b; font-size: 16px; font-weight: 700;">❌ Cannot Use Online Merging</div>
                    <div class="config-info-content" style="color: #ffffff; font-size: 14px; line-height: 1.8; margin-top: 8px;">
                        <strong>Reason:</strong> <span id="offlineReason">Checking...</span><br><br>
                        <strong>Solutions:</strong><br>
                        • <strong>HTTP/HTTPS required:</strong> Host on web server or GitHub Pages (enables SharedArrayBuffer)<br>
                        • <strong>localhost works:</strong> Use <code style="background: rgba(0,0,0,0.3); padding: 2px 6px; border-radius: 3px; color: #88ddff;">python -m http.server 8080</code> or similar<br>
                        • <strong>Offline alternative:</strong> Use "💾 Save .bat" method below with native FFmpeg
                    </div>
                </div>
            </div>
            
            <div style="height: 1px; background: rgba(255,255,255,0.1); margin: 25px 0;"></div>
            
            <!-- Save Directory -->
            <div class="config-section">
                <label class="config-section-title">📁 Save Directory</label>
                <p class="config-section-description">Where to save downloaded video/audio files (for offline merging)</p>
                <input type="text" id="configSaveDir" value="${config.saveDirectory}" class="config-path-input">
                <button id="browseSaveDir" class="config-action-btn config-btn-browse">📁 Browse Folder</button>
            </div>

            <!-- FFmpeg Path -->
            <div class="config-section">
                <label class="config-section-title">💻 FFmpeg Executable Path (Offline)</label>
                <p class="config-section-description">Path to native FFmpeg for .bat file generation (offline merging only)</p>
                <input type="text" id="configFFmpegPath" value="${config.ffmpegPath}" class="config-path-input">
                <button id="browseFFmpegPath" class="config-action-btn config-btn-find">🔍 Find FFmpeg.exe</button>
                <details class="config-help-details">
                    <summary>📍 Common FFmpeg locations</summary>
                    <div class="config-help-content">
                        <code>C:\\ffmpeg\\bin\\ffmpeg.exe</code><br>
                        <code>C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe</code><br>
                        <code>C:\\tools\\ffmpeg\\bin\\ffmpeg.exe</code>
                    </div>
                </details>
            </div>

            <!-- Test Result Display -->
            <div id="testResultDisplay" style="display: none; margin-top: 20px;"></div>
            
            <div class="config-button-group">
                <button id="configSave" class="btn btn-success btn-full">✅ Save Configuration</button>
                <button id="configTest" class="btn btn-warning btn-full">🧪 Test FFmpeg</button>
                <button id="configCancel" class="btn btn-secondary btn-full">❌ Cancel</button>
            </div>
            </div>
        `;

        overlay.appendChild(dialog);
        document.body.appendChild(overlay);

        // Update FFmpeg.wasm status in modal with detailed feedback
        const updateModalWasmStatus = (available) => {
            const icon = dialog.querySelector('#configWasmStatusIcon');
            const text = dialog.querySelector('#configWasmStatusText');
            const detail = dialog.querySelector('#configWasmStatusDetail');
            const infoBox = dialog.querySelector('#configWasmInfo');
            const offlineBox = dialog.querySelector('#configWasmOffline');
            const offlineReason = dialog.querySelector('#offlineReason');
            
            icon.classList.remove('checking');
            
            if (available) {
                icon.textContent = '🌐';
                text.textContent = 'Connected & Ready ✅';
                text.style.color = '#4CAF50';
                
                // Get loaded CDN info from smart loader
                const loadInfo = window.getFFmpegLoadInfo ? window.getFFmpegLoadInfo() : null;
                if (loadInfo && loadInfo.version && loadInfo.cdn) {
                    detail.textContent = `FFmpeg.wasm v${loadInfo.version} • Loaded from ${loadInfo.cdn.toUpperCase()} CDN • Blob merging ready`;
                } else {
                    detail.textContent = 'FFmpeg.wasm loaded from CDN • SharedArrayBuffer available • Blob merging enabled';
                }
                
                detail.style.color = '#66bb6a';
                infoBox.style.display = 'block';
                offlineBox.style.display = 'none';
            } else {
                icon.textContent = '📍';
                text.textContent = 'Not Available ❌';
                text.style.color = '#ff6b6b';
                
                // Determine specific reason
                const hasSharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
                const isSecureContext = window.isSecureContext;
                const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                
                let reason = '';
                if (!hasSharedArrayBuffer) {
                    if (!isSecureContext && !isLocalhost) {
                        reason = 'SharedArrayBuffer requires HTTPS or localhost (currently using file:// or HTTP)';
                        detail.textContent = 'Requires HTTPS or localhost • Currently: ' + window.location.protocol;
                    } else {
                        reason = 'SharedArrayBuffer not supported by browser (requires modern browser)';
                        detail.textContent = 'Browser does not support SharedArrayBuffer • Try Chrome, Edge, or Firefox';
                    }
                } else {
                    reason = 'FFmpeg.wasm could not be loaded from CDN (no internet or blocked)';
                    detail.textContent = 'Cannot reach CDN (unpkg.com) • Check internet connection';
                }
                
                detail.style.color = '#ff8a80';
                offlineReason.textContent = reason;
                infoBox.style.display = 'none';
                offlineBox.style.display = 'block';
            }
        };
        
        // Initial check
        updateModalWasmStatus(this.ffmpegWasmAvailable);
        
        // Refresh button with detailed testing
        dialog.querySelector('#refreshWasmBtn').addEventListener('click', async () => {
            const icon = dialog.querySelector('#configWasmStatusIcon');
            const text = dialog.querySelector('#configWasmStatusText');
            const detail = dialog.querySelector('#configWasmStatusDetail');
            const refreshBtn = dialog.querySelector('#refreshWasmBtn');
            
            refreshBtn.disabled = true;
            refreshBtn.textContent = '⏳ Testing...';
            
            icon.textContent = '⏳';
            icon.classList.add('checking');
            text.textContent = 'Testing Connection...';
            text.style.color = '#3498db';
            
            // Step 1: Check browser support
            detail.textContent = 'Step 1/3: Checking SharedArrayBuffer support...';
            detail.style.color = '#88a4ff';
            await new Promise(resolve => setTimeout(resolve, 500));
            
            const hasSharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
            if (!hasSharedArrayBuffer) {
                text.textContent = 'Browser Not Supported ❌';
                text.style.color = '#ff6b6b';
                detail.textContent = 'SharedArrayBuffer not available • Use HTTPS or localhost';
                detail.style.color = '#ff8a80';
                refreshBtn.disabled = false;
                refreshBtn.textContent = '🔄 Test';
                updateModalWasmStatus(false);
                return;
            }
            
            // Step 2: Check CDN access
            detail.textContent = 'Step 2/3: Testing CDN connection (unpkg.com)...';
            await new Promise(resolve => setTimeout(resolve, 500));
            
            // Step 3: Load FFmpeg.wasm
            detail.textContent = 'Step 3/3: Loading FFmpeg.wasm library...';
            await this.checkFFmpegWasmAvailability();
            
            refreshBtn.disabled = false;
            refreshBtn.textContent = '🔄 Test';
            updateModalWasmStatus(this.ffmpegWasmAvailable);
        });

        // Button handlers
        const closeModal = () => overlay.remove();
        
        dialog.querySelector('#configCloseBtn').addEventListener('click', closeModal);
        
        // Mobile mode checkbox handler
        dialog.querySelector('#mobileModeEnabled').addEventListener('change', (e) => {
            const enabled = e.target.checked;
            localStorage.setItem('mobile_mode_enabled', enabled.toString());
            
            // Apply immediately
            if (enabled) {
                document.body.classList.add('mobile-mode-enabled');
            } else {
                document.body.classList.remove('mobile-mode-enabled');
            }
            
            console.log(`📱 Mobile mode ${enabled ? 'enabled' : 'disabled'}`);
        });
        
        dialog.querySelector('#configSave').addEventListener('click', () => {
            const newConfig = {
                saveDirectory: dialog.querySelector('#configSaveDir').value,
                ffmpegPath: dialog.querySelector('#configFFmpegPath').value
            };
            this.saveUserConfig(newConfig);
            overlay.remove();
            alert('✅ Configuration saved! New settings will be used for generated .bat files.');
        });

        dialog.querySelector('#configTest').addEventListener('click', () => {
            const ffmpegPath = dialog.querySelector('#configFFmpegPath').value;
            const testResultDiv = dialog.querySelector('#testResultDisplay');
            
            // Show test instructions in the modal itself
            testResultDiv.style.display = 'block';
            testResultDiv.innerHTML = `
                <div class="config-info-box" style="display: block; background: rgba(52, 152, 219, 0.15); border-left: 4px solid #3498db; margin-bottom: 15px;">
                    <div class="config-info-title" style="color: #3498db; margin-bottom: 8px;">📍 Testing Path</div>
                    <div class="config-info-content" style="font-family: 'Consolas', monospace; word-break: break-all; color: #fff;">
                        ${ffmpegPath}
                    </div>
                </div>
                
                <div class="config-info-box" style="display: block; background: rgba(255, 193, 7, 0.15); border-left: 4px solid #ffc107; margin-bottom: 15px;">
                    <div class="config-info-title" style="color: #ffc107; margin-bottom: 8px;">🔍 How to Test</div>
                    <div class="config-info-content" style="line-height: 1.8; color: #fff;">
                        <strong>Command Prompt:</strong><br>
                        <code style="background: rgba(0,0,0,0.3); padding: 4px 8px; border-radius: 3px; display: block; margin: 5px 0; color: #88ddff;">"${ffmpegPath}" -version</code>
                        
                        <strong style="margin-top: 10px; display: block;">PowerShell:</strong><br>
                        <code style="background: rgba(0,0,0,0.3); padding: 4px 8px; border-radius: 3px; display: block; margin: 5px 0; color: #88ddff;">& "${ffmpegPath}" -version</code>
                    </div>
                </div>
                
                <div class="config-info-box" style="display: block; background: rgba(76, 175, 80, 0.15); border-left: 4px solid #4caf50; margin-bottom: 15px;">
                    <div class="config-info-title" style="color: #4caf50; margin-bottom: 8px;">✅ Expected Output</div>
                    <div class="config-info-content" style="color: #fff;">
                        <code style="display: block; padding: 10px; background: rgba(0,0,0,0.3); border-radius: 4px; font-size: 12px; color: #88ddff;">
                        ffmpeg version 8.0-essentials_build<br>
                        Copyright (c) 2000-2024 the FFmpeg developers<br>
                        built with gcc ...
                        </code>
                    </div>
                </div>
                
                <div class="config-info-box" style="display: block; background: rgba(244, 67, 54, 0.15); border-left: 4px solid #f44336;">
                    <div class="config-info-title" style="color: #f44336; margin-bottom: 8px;">❌ If Not Working</div>
                    <div class="config-info-content" style="line-height: 1.8; color: #fff;">
                        • Download from <a href="https://ffmpeg.org/download.html" target="_blank" style="color: #3498db;">ffmpeg.org</a><br>
                        • Extract to <code style="background: rgba(0,0,0,0.3); padding: 2px 6px; border-radius: 3px; color: #88ddff;">C:\\ffmpeg\\</code><br>
                        • Update path to <code style="background: rgba(0,0,0,0.3); padding: 2px 6px; border-radius: 3px; color: #88ddff;">C:\\ffmpeg\\bin\\ffmpeg.exe</code>
                    </div>
                </div>
            `;
            
            // Scroll to test result
            testResultDiv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });

        dialog.querySelector('#configCancel').addEventListener('click', closeModal);
        
        // Close on overlay click
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });

        // Directory browsing simulation (actual browsing would require file system API)
        dialog.querySelector('#browseSaveDir').addEventListener('click', () => {
            const suggested = 'C:\\Users\\bedes\\Downloads';
            const userInput = prompt('Enter save directory path:', suggested);
            if (userInput) {
                dialog.querySelector('#configSaveDir').value = userInput;
            }
        });

        dialog.querySelector('#browseFFmpegPath').addEventListener('click', () => {
            const commonPaths = [
                'C:\\ffmpeg\\bin\\ffmpeg.exe',
                'C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe',
                'C:\\tools\\ffmpeg\\bin\\ffmpeg.exe',
                'C:\\ffmpeg-8.0-essentials_build\\ffmpeg-8.0-essentials_build\\bin\\ffmpeg.exe'
            ];
            const suggested = commonPaths.find(path => true) || commonPaths[0]; // In real app, would check existence
            const userInput = prompt('Enter FFmpeg executable path:', suggested);
            if (userInput) {
                dialog.querySelector('#configFFmpegPath').value = userInput;
            }
        });

        // Widget popup buttons - API Settings and Clipboard Manager
        dialog.querySelector('#openApiSettingsWidget').addEventListener('click', () => {
            closeModal();
            this.openWidgetPopup('api-settings');
        });

        dialog.querySelector('#openClipboardWidget').addEventListener('click', () => {
            closeModal();
            this.openWidgetPopup('clipboard');
        });

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) overlay.remove();
        });
    }

    // Open widget popup using SmartWidgetPopup
    openWidgetPopup(widgetType, trigger) {
        if (widgetType === 'api-settings') {
            window.StudioApiSettings.toggle(trigger);
            return;
        }
        // Check if SmartWidgetPopup class is available
        if (typeof window.SmartWidgetPopup !== 'function') {
            console.warn('⚠️ SmartWidgetPopup not loaded, using fallback window');
            const urls = {
                'clipboard': 'widget/clipboard_manger-built.html'
            };
            window.open(urls[widgetType], '_blank', 'width=450,height=700,menubar=no,toolbar=no');
            return;
        }

        const widgetConfigs = {
            'clipboard': {
                title: 'Clipboard Manager',
                icon: '📋',
                url: 'widget/clipboard_manger-built.html',
                width: '480px',
                height: '720px'
            }
        };

        const config = widgetConfigs[widgetType];
        if (!config) {
            console.error('Unknown widget type:', widgetType);
            return;
        }

        // Create widget with high z-index to appear above config dialog
        const widget = new window.SmartWidgetPopup({
            title: config.title,
            icon: config.icon,
            url: config.url,
            width: config.width,
            height: config.height,
            onClose: () => console.log(`${config.title} closed`)
        });
        
        widget.show();
        
        // Override z-index to be above config modal (35000)
        if (widget.element) {
            widget.element.style.zIndex = '40000';
        }
        
        console.log(`✅ Opened ${config.title} widget`);
    }



    // Show Browser Merge Modal (FFmpeg.wasm) - Matches Info Modal Style
    showBrowserMergeModal(iframeItem, voiceItem, timestamp) {
        // Create modal overlay
        const modal = document.createElement('div');
        modal.className = 'info-modal browser-merge-modal';
        modal.style.display = 'flex';
        
        modal.innerHTML = `
            <div class="info-modal-content" style="max-width: 700px;">
                <div class="info-modal-header">
                    <h3>🌐 Merge in Browser</h3>
                    <button class="info-close-btn" id="mergeModalCloseBtn">✕</button>
                </div>
                <div class="info-modal-body">
                    <div class="merge-info-section" style="margin-bottom: 20px; padding: 15px; background: var(--panel-bg, #2a2a2a); border-radius: 8px;">
                        <p style="margin: 0 0 10px 0; font-size: 14px;">
                            🎬 <strong>Direct browser merging using FFmpeg.wasm</strong>
                        </p>
                        <p style="margin: 0; font-size: 12px; opacity: 0.8;">
                            Adjust audio levels and sync, then merge video + audio without downloading files first!
                        </p>
                    </div>

                    <!-- Video Preview -->
                    <div class="preview-section" style="margin-bottom: 20px;">
                        <h4 style="margin: 0 0 10px 0;">📹 Preview</h4>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                            <div>
                                <div style="font-size: 12px; margin-bottom: 5px; opacity: 0.8;">Video (Screen Recording)</div>
                                <video id="mergePreviewVideo" controls style="width: 100%; border-radius: 5px; background: #000;"></video>
                            </div>
                            <div>
                                <div style="font-size: 12px; margin-bottom: 5px; opacity: 0.8;">Audio (Microphone)</div>
                                <audio id="mergePreviewAudio" controls style="width: 100%; margin-top: 45px;"></audio>
                            </div>
                        </div>
                    </div>

                    <!-- Audio Controls -->
                    <div class="audio-controls-section" style="margin-bottom: 20px;">
                        <h4 style="margin: 0 0 15px 0;">🎚️ Audio Mixing</h4>
                        
                        <!-- Video Audio Gain -->
                        <div style="margin-bottom: 15px; padding: 12px; background: var(--panel-bg, #2a2a2a); border-radius: 8px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <label style="font-weight: 500;">🔊 Video Audio Volume:</label>
                                <span id="videoGainValue" style="font-weight: bold; color: #4CAF50;">100%</span>
                            </div>
                            <input type="range" id="videoGainSlider" min="0" max="200" value="100" step="10" 
                                style="width: 100%; cursor: pointer;">
                            <div style="display: flex; justify-content: space-between; font-size: 11px; opacity: 0.6; margin-top: 4px;">
                                <span>Muted</span>
                                <span>Normal</span>
                                <span>+100%</span>
                            </div>
                        </div>

                        <!-- Microphone Gain -->
                        <div style="margin-bottom: 15px; padding: 12px; background: var(--panel-bg, #2a2a2a); border-radius: 8px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <label style="font-weight: 500;">🎤 Microphone Volume:</label>
                                <span id="micGainValue" style="font-weight: bold; color: #4CAF50;">100%</span>
                            </div>
                            <input type="range" id="micGainSlider" min="0" max="300" value="100" step="10" 
                                style="width: 100%; cursor: pointer;">
                            <div style="display: flex; justify-content: space-between; font-size: 11px; opacity: 0.6; margin-top: 4px;">
                                <span>Muted</span>
                                <span>Normal</span>
                                <span>+200%</span>
                            </div>
                        </div>

                        <!-- Audio Sync Offset -->
                        <div style="padding: 12px; background: var(--panel-bg, #2a2a2a); border-radius: 8px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <label style="font-weight: 500;">⏱️ Audio Sync Offset:</label>
                                <span id="offsetValue" style="font-weight: bold; color: #3498db;">0 ms</span>
                            </div>
                            <input type="range" id="offsetSlider" min="-2000" max="2000" value="0" step="50" 
                                style="width: 100%; cursor: pointer;">
                            <div style="display: flex; justify-content: space-between; font-size: 11px; opacity: 0.6; margin-top: 4px;">
                                <span>-2s (Earlier)</span>
                                <span>Synced</span>
                                <span>+2s (Later)</span>
                            </div>
                            <div style="font-size: 11px; opacity: 0.7; margin-top: 8px; padding: 8px; background: rgba(52, 152, 219, 0.1); border-radius: 4px;">
                                💡 <strong>Tip:</strong> Positive values delay microphone audio. Negative values make it play earlier.
                            </div>
                        </div>
                    </div>

                    <!-- Test Playback Buttons -->
                    <div class="test-buttons-section" style="margin-bottom: 20px;">
                        <h4 style="margin: 0 0 10px 0;">🔊 Test Audio Mix</h4>
                        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                            <button id="testVideoOnly" class="btn" style="flex: 1; min-width: 120px;">
                                🎬 Video Only
                            </button>
                            <button id="testMicOnly" class="btn" style="flex: 1; min-width: 120px;">
                                🎤 Mic Only
                            </button>
                            <button id="testMixed" class="btn" style="flex: 1; min-width: 120px; background: #4CAF50;">
                                🔊 Mixed (Preview)
                            </button>
                            <button id="stopTest" class="btn" style="flex: 1; min-width: 120px; background: #e74c3c;">
                                ⏹️ Stop
                            </button>
                        </div>
                    </div>

                    <!-- Merge Progress -->
                    <div id="mergeProgress" style="display: none; margin-bottom: 20px; padding: 15px; background: var(--panel-bg, #2a2a2a); border-radius: 8px;">
                        <div style="font-weight: 500; margin-bottom: 8px;">
                            <span id="mergeStatusText">⏳ Initializing FFmpeg.wasm...</span>
                        </div>
                        <div style="width: 100%; height: 8px; background: rgba(255,255,255,0.1); border-radius: 4px; overflow: hidden;">
                            <div id="mergeProgressBar" style="width: 0%; height: 100%; background: linear-gradient(90deg, #4CAF50, #8BC34A); transition: width 0.3s;"></div>
                        </div>
                        <div id="mergeProgressDetail" style="font-size: 11px; opacity: 0.7; margin-top: 5px;">
                            Preparing merge...
                        </div>
                    </div>

                    <!-- Merge Result -->
                    <div id="mergeResult" style="display: none; margin-bottom: 20px;">
                        <h4 style="margin: 0 0 10px 0;">✅ Merge Complete!</h4>
                        <video id="mergedPreview" controls style="width: 100%; border-radius: 8px; background: #000; margin-bottom: 10px;"></video>
                        <div style="display: flex; gap: 10px;">
                            <a id="downloadMerged" class="btn" style="flex: 1; text-align: center; text-decoration: none; background: #27ae60;">
                                💾 Download Merged Video
                            </a>
                        </div>
                    </div>

                    <!-- Action Buttons -->
                    <div style="display: flex; gap: 10px; justify-content: flex-end; padding-top: 15px; border-top: 1px solid rgba(255,255,255,0.1);">
                        <button id="cancelMerge" class="btn" style="background: #6c757d;">
                            ❌ Cancel
                        </button>
                        <button id="startMerge" class="btn" style="background: #27ae60; font-weight: bold;">
                            🚀 Start Merge
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Get elements
        const videoPreview = modal.querySelector('#mergePreviewVideo');
        const audioPreview = modal.querySelector('#mergePreviewAudio');
        const videoGainSlider = modal.querySelector('#videoGainSlider');
        const micGainSlider = modal.querySelector('#micGainSlider');
        const offsetSlider = modal.querySelector('#offsetSlider');
        const videoGainValue = modal.querySelector('#videoGainValue');
        const micGainValue = modal.querySelector('#micGainValue');
        const offsetValue = modal.querySelector('#offsetValue');
        
        // Load preview files - get URLs from items
        const videoUrl = iframeItem.settings?.source?.data;
        const audioUrl = voiceItem.settings?.audioUrl || (voiceItem.element?.querySelector('audio')?.src);
        
        if (videoUrl) {
            videoPreview.src = videoUrl;
        } else {
            console.error('❌ No video URL found in iframeItem');
        }
        
        if (audioUrl) {
            audioPreview.src = audioUrl;
        } else {
            console.error('❌ No audio URL found in voiceItem');
        }

        // Update slider value displays
        videoGainSlider.addEventListener('input', () => {
            videoGainValue.textContent = videoGainSlider.value + '%';
        });
        micGainSlider.addEventListener('input', () => {
            micGainValue.textContent = micGainSlider.value + '%';
        });
        offsetSlider.addEventListener('input', () => {
            const val = parseInt(offsetSlider.value);
            offsetValue.textContent = val + ' ms';
            offsetValue.style.color = val === 0 ? '#4CAF50' : (val > 0 ? '#3498db' : '#f39c12');
        });

        // Test buttons
        modal.querySelector('#testVideoOnly').addEventListener('click', () => {
            audioPreview.pause();
            videoPreview.currentTime = 0;
            videoPreview.play();
        });

        modal.querySelector('#testMicOnly').addEventListener('click', () => {
            videoPreview.pause();
            audioPreview.currentTime = 0;
            audioPreview.play();
        });

        modal.querySelector('#testMixed').addEventListener('click', () => {
            videoPreview.currentTime = 0;
            audioPreview.currentTime = 0;
            videoPreview.play();
            
            const offset = parseInt(offsetSlider.value) / 1000; // Convert to seconds
            if (offset > 0) {
                setTimeout(() => audioPreview.play(), offset * 1000);
            } else if (offset < 0) {
                audioPreview.currentTime = Math.abs(offset);
                audioPreview.play();
            } else {
                audioPreview.play();
            }
        });

        modal.querySelector('#stopTest').addEventListener('click', () => {
            videoPreview.pause();
            audioPreview.pause();
        });

        // Start merge button
        modal.querySelector('#startMerge').addEventListener('click', async () => {
            // Get blobs from items
            const videoBlob = iframeItem.settings?.source?.blob;
            const audioBlob = voiceItem.settings?.audioBlob;
            
            if (!videoBlob || !audioBlob) {
                alert('❌ Error: Could not find video or audio blob data.\n\nPlease try:\n1. Re-record both video and audio\n2. Use "💾 Save .bat" instead');
                return;
            }
            
            await this.executeBrowserMerge(
                videoBlob,
                audioBlob,
                {
                    videoGain: parseFloat(videoGainSlider.value) / 100,
                    micGain: parseFloat(micGainSlider.value) / 100,
                    offset: parseInt(offsetSlider.value),
                    timestamp: timestamp
                },
                modal
            );
        });

        // Close buttons
        modal.querySelector('#mergeModalCloseBtn').addEventListener('click', () => {
            modal.remove();
        });
        modal.querySelector('#cancelMerge').addEventListener('click', () => {
            modal.remove();
        });

        // Click outside to close
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
            }
        });
    }

    // Execute browser merge using FFmpeg.wasm
    async executeBrowserMerge(videoBlob, audioBlob, settings, modal) {
        const progressDiv = modal.querySelector('#mergeProgress');
        const resultDiv = modal.querySelector('#mergeResult');
        const statusText = modal.querySelector('#mergeStatusText');
        const progressBar = modal.querySelector('#mergeProgressBar');
        const progressDetail = modal.querySelector('#mergeProgressDetail');
        const startBtn = modal.querySelector('#startMerge');
        const cancelBtn = modal.querySelector('#cancelMerge');

        try {
            // Check for SharedArrayBuffer support
            if (typeof SharedArrayBuffer === 'undefined') {
                throw new Error('SharedArrayBuffer is not available. This feature requires:\n\n1. HTTPS connection (or localhost)\n2. Proper COOP/COEP headers\n\nPlease use the "💾 Save .bat" button instead for offline merging.');
            }

            // Show progress
            progressDiv.style.display = 'block';
            startBtn.disabled = true;
            cancelBtn.disabled = true;

            // Initialize FFmpeg.wasm
            statusText.textContent = '⏳ Loading FFmpeg.wasm...';
            progressBar.style.width = '10%';
            progressDetail.textContent = 'Downloading FFmpeg core...';

            const { createFFmpeg, fetchFile } = window.FFmpeg;
            const ffmpeg = createFFmpeg({ 
                log: true,
                corePath: "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.11.0/dist/ffmpeg-core.js"
            });

            await ffmpeg.load();
            progressBar.style.width = '30%';
            statusText.textContent = '✅ FFmpeg.wasm loaded';
            progressDetail.textContent = 'Writing video and audio files...';

            // Convert blobs to files and write to virtual FS
            const videoFile = new File([videoBlob], 'video.webm', { type: 'video/webm' });
            const audioFile = new File([audioBlob], 'audio.webm', { type: 'audio/webm' });

            ffmpeg.FS('writeFile', 'video.webm', await fetchFile(videoFile));
            ffmpeg.FS('writeFile', 'audio.webm', await fetchFile(audioFile));

            progressBar.style.width = '50%';
            statusText.textContent = '🎬 Merging video + audio...';
            progressDetail.textContent = 'Processing with FFmpeg filters...';

            // Build filter string
            const videoVol = settings.videoGain;
            const micVol = settings.micGain;
            const offsetMs = settings.offset;

            let filter = `[0:a]volume=${videoVol}[a0];`;
            
            if (offsetMs !== 0) {
                filter += `[1:a]adelay=${Math.max(0, offsetMs)}|${Math.max(0, offsetMs)},volume=${micVol}[a1];`;
            } else {
                filter += `[1:a]volume=${micVol}[a1];`;
            }
            
            filter += `[a0][a1]amix=inputs=2:duration=longest:normalize=0[aout]`;

            // Run FFmpeg merge
            await ffmpeg.run(
                '-i', 'video.webm',
                '-i', 'audio.webm',
                '-filter_complex', filter,
                '-map', '0:v:0',
                '-map', '[aout]',
                '-c:v', 'copy',
                '-c:a', 'libopus',
                '-b:a', '128k',
                '-shortest', 'merged.webm'
            );

            progressBar.style.width = '90%';
            statusText.textContent = '📦 Reading merged file...';
            progressDetail.textContent = 'Creating download link...';

            // Read merged file
            const data = ffmpeg.FS('readFile', 'merged.webm');
            const mergedBlob = new Blob([data.buffer], { type: 'video/webm' });
            const mergedUrl = URL.createObjectURL(mergedBlob);

            progressBar.style.width = '100%';
            statusText.textContent = '✅ Merge complete!';
            progressDetail.textContent = `File size: ${(mergedBlob.size / 1024 / 1024).toFixed(2)} MB`;

            // Show result
            setTimeout(() => {
                progressDiv.style.display = 'none';
                resultDiv.style.display = 'block';

                const mergedPreview = modal.querySelector('#mergedPreview');
                const downloadLink = modal.querySelector('#downloadMerged');

                mergedPreview.src = mergedUrl;
                downloadLink.href = mergedUrl;
                downloadLink.download = `merged_${settings.timestamp || 'video'}.webm`;

                cancelBtn.disabled = false;
                cancelBtn.textContent = '✅ Close';
            }, 500);

        } catch (error) {
            console.error('❌ Browser merge failed:', error);
            statusText.textContent = '❌ Merge failed';
            statusText.style.color = '#e74c3c';
            progressDetail.textContent = error.message || 'Unknown error occurred';
            progressBar.style.background = '#e74c3c';

            startBtn.disabled = false;
            cancelBtn.disabled = false;

            alert(`❌ Merge failed: ${error.message}\n\nPlease try:\n1. Check internet connection\n2. Use "💾 Save .bat" for offline merging\n3. Download files separately`);
        }
    }

    // Generate FFmpeg .bat file with tested settings
    generateBatFile(settings) {
        try {
            const config = this.getUserConfig();
            const timestamp = settings.timestamp || new Date().toISOString().replace(/[:.]/g, '-');
            let ffmpegCommand = `"${config.ffmpegPath}"`;
            
            // Use actual downloaded filenames with settings (will be in configured save directory)
            const videoFilename = `video_${timestamp}_offset${settings.timeOffset}s.webm`;
            const audioFilename = `audio_${timestamp}_gain${settings.audioGain}dB.webm`;
            
            // Input files with configured save directory
            const videoPath = `"${config.saveDirectory}\\${videoFilename}"`;
            const audioPath = `"${config.saveDirectory}\\${audioFilename}"`;
            
            // Input files with full paths
            ffmpegCommand += ` -i ${videoPath} -i ${audioPath}`;
            
            // Build audio filter chain
            let audioFilters = [];
            
            // Time offset (if needed)
            if (settings.timeOffset !== 0) {
                if (settings.timeOffset > 0) {
                    // Delay audio
                    audioFilters.push(`adelay=${Math.abs(settings.timeOffset * 1000)}|${Math.abs(settings.timeOffset * 1000)}`);
                } else {
                    // Trim audio start (use input seeking instead)
                    ffmpegCommand += ` -ss ${Math.abs(settings.timeOffset)}`;
                }
            }
            
            // Audio gain
            if (settings.audioGain !== 0) {
                audioFilters.push(`volume=${settings.audioGain}dB`);
            }
            
            // CRITICAL: Mix both audio tracks (video audio + voice audio)
            // Build filter complex to combine audio from both inputs
            let filterComplex = '';
            
            if (audioFilters.length > 0) {
                // Apply filters to second audio input (voice), then mix
                filterComplex = `[0:a]volume=1.0[a0];[1:a]${audioFilters.join(',')}[a1];[a0][a1]amix=inputs=2:duration=longest:normalize=0[aout]`;
            } else {
                // Simple audio mix without filters
                filterComplex = '[0:a][1:a]amix=inputs=2:duration=longest:normalize=0[aout]';
            }
            
            ffmpegCommand += ` -filter_complex "${filterComplex}" -map 0:v -map "[aout]"`;
            
            // Output format and codec (simplified and compatible)
            if (settings.format === 'mp4') {
                ffmpegCommand += ` -c:v libx264 -c:a aac -preset fast -crf 23`;
            } else if (settings.format === 'avi') {
                ffmpegCommand += ` -c:v libx264 -c:a libmp3lame -preset fast -crf 23`;
            } else if (settings.format === 'mkv') {
                ffmpegCommand += ` -c:v copy -c:a libvorbis -q:a 5`;
            } else {
                // WebM - use libvpx-vp8 for compatibility
                ffmpegCommand += ` -c:v libvpx -c:a libvorbis -crf 23 -b:v 1M`;
            }            // Add quiet mode (output file added separately to avoid quote issues)
            ffmpegCommand += ` -loglevel error -stats`;
            
            // Output file path (without quotes in command, will be added properly in script)
            const outputFile = `${config.saveDirectory}\\merged_${timestamp}.${settings.format}`;
            
            // Create PowerShell-compatible .bat file content
            const batContent = `@echo off
echo ================================================================
echo FFmpeg Merge with Custom Settings
echo ================================================================
echo Time Offset: ${settings.timeOffset}s
echo Audio Gain: ${settings.audioGain}dB  
echo Output Format: ${settings.format.toUpperCase()}
echo Save Directory: ${config.saveDirectory}
echo FFmpeg Path: ${config.ffmpegPath}
echo ================================================================
echo.
echo Expected input files in ${config.saveDirectory}:
echo   Video: ${videoFilename}
echo   Audio: ${audioFilename}
echo.
echo Checking if files exist...
if not exist ${videoPath} (
    echo ❌ ERROR: Video file not found: ${videoFilename}
    echo Please make sure files are saved to: ${config.saveDirectory}
    goto :error
)
if not exist ${audioPath} (
    echo ❌ ERROR: Audio file not found: ${audioFilename}
    echo Please make sure files are saved to: ${config.saveDirectory}
    goto :error
)
echo ✅ Files found! Proceeding with merge...
echo.
echo Merging files... (this may take a moment)
echo Command: ${ffmpegCommand} "${outputFile}"
echo.

REM Execute FFmpeg command with proper quote handling
${ffmpegCommand} "${outputFile}"

echo.
if %ERRORLEVEL% EQU 0 (
    echo ✅ SUCCESS: Merge completed! 
    echo Output file: ${outputFile}
    echo.
    echo Generated with settings:
    echo - Time Offset: ${settings.timeOffset}s
    echo - Audio Gain: ${settings.audioGain}dB
    echo - Format: ${settings.format.toUpperCase()}
    echo - Save Directory: ${config.saveDirectory}
    goto :end
) else (
    echo ❌ ERROR: Merge failed! 
    goto :error
)

:error
echo.
echo Possible solutions:
echo 1. Check FFmpeg path: ${config.ffmpegPath}
echo 2. Verify files exist in: ${config.saveDirectory}
echo 3. Make sure you have write permissions
echo.
echo To reconfigure paths, use the ⚙️ Configuration button in the app
echo.
echo ================================================================
echo MANUAL ALTERNATIVE: 
echo ================================================================
echo If paths are wrong, edit this command and run manually:
echo.
echo "${config.ffmpegPath}" -i "${config.saveDirectory}\\${videoFilename}" -i "${config.saveDirectory}\\${audioFilename}" -c:v copy -c:a libvorbis "${config.saveDirectory}\\merged_manual.${settings.format}"
echo.

:end
echo.
pause`;

            // Download .bat file
            const batBlob = new Blob([batContent], { type: 'text/plain' });
            const batUrl = URL.createObjectURL(batBlob);
            const batLink = document.createElement('a');
            batLink.href = batUrl;
            batLink.download = `merge_settings_${timestamp}.bat`;
            batLink.click();
            
            URL.revokeObjectURL(batUrl);
            
            alert(`📝 Generated merge file!\n\n🪟 File: merge_settings_${timestamp}.bat\n\nRun this file to merge your recordings with custom settings!`);
            
        } catch (error) {
            console.error('❌ Error generating .bat file:', error);
        }
    }

    // Show advanced save dialog with settings
    showAdvancedSaveDialog(videoItem) {
        try {
            // Find corresponding voice recording
            const voiceItem = this.activeItems.find(item => 
                item.type === 'voice-recording' && 
                Math.abs(item.timestamp - videoItem.timestamp) < 10000
            );

            if (!voiceItem) {
                console.warn('⚠️ No corresponding voice recording found');
                return;
            }

            console.log('⚙️ Showing advanced save dialog...');

            // Create modal using info-modal style
            const modal = document.createElement('div');
            modal.className = 'info-modal';
            modal.style.display = 'flex';

            modal.innerHTML = `
                <div class="info-modal-content" style="max-width: 600px;">
                    <div class="info-modal-header">
                        <h3>⚙️ FFmpeg Merge Settings</h3>
                        <button class="info-close-btn" id="advSaveCloseBtn">✕</button>
                    </div>
                    <div class="info-modal-body">
                        <p style="margin-bottom: 20px; font-size: 14px; opacity: 0.9;">
                            Configure settings for FFmpeg merge script generation. Use the 🎭 Sync Player for live preview and adjustment.
                        </p>
                        <div style="margin-bottom: 20px; padding: 15px; background: var(--panel-bg, #2a2a2a); border-radius: 8px;">
                            <label style="display: block; font-weight: 500; margin-bottom: 10px;">⏱️ Time Offset</label>
                            <input type="range" id="dialogTimeOffset" min="-5" max="5" step="0.1" value="0" 
                                style="width: 100%; cursor: pointer;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
                                <span style="font-size: 18px; font-weight: bold; color: #4CAF50;" id="dialogTimeOffsetValue">0s</span>
                                <small style="opacity: 0.7;">Negative: delay audio | Positive: delay video</small>
                            </div>
                        </div>
                        <div style="margin-bottom: 20px; padding: 15px; background: var(--panel-bg, #2a2a2a); border-radius: 8px;">
                            <label style="display: block; font-weight: 500; margin-bottom: 10px;">🎚️ Audio Gain</label>
                            <input type="range" id="dialogAudioGain" min="-20" max="20" step="1" value="0" 
                                style="width: 100%; cursor: pointer;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
                                <span style="font-size: 18px; font-weight: bold; color: #4CAF50;" id="dialogAudioGainValue">0dB</span>
                                <small style="opacity: 0.7;">Adjust microphone volume</small>
                            </div>
                        </div>
                        <div style="margin-bottom: 20px; padding: 15px; background: var(--panel-bg, #2a2a2a); border-radius: 8px;">
                            <label style="display: block; font-weight: 500; margin-bottom: 10px;">📁 Output Format</label>
                            <select id="dialogFormat" class="config-input" style="width: 100%; padding: 10px; border-radius: 5px;">
                                <option value="webm">WebM (VP8/Vorbis) - Recommended</option>
                                <option value="mp4">MP4 (H.264/AAC)</option>
                                <option value="avi">AVI (H.264/MP3)</option>
                                <option value="mkv">MKV (VP8/Vorbis)</option>
                            </select>
                        </div>
                        <div style="display: flex; gap: 10px; justify-content: flex-end; padding-top: 15px; border-top: 1px solid rgba(255,255,255,0.1);">
                            <button id="dialogConfig" class="btn" style="background: #3498db;">
                                ⚙️ FFmpeg Config
                            </button>
                            <button id="dialogCreateBat" class="btn" style="background: #27ae60; font-weight: bold;">
                                📝 Generate .bat File
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            // Get elements
            const timeOffsetInput = modal.querySelector('#dialogTimeOffset');
            const timeOffsetValue = modal.querySelector('#dialogTimeOffsetValue');
            const audioGainInput = modal.querySelector('#dialogAudioGain');
            const audioGainValue = modal.querySelector('#dialogAudioGainValue');

            timeOffsetInput.addEventListener('input', () => {
                const value = parseFloat(timeOffsetInput.value);
                timeOffsetValue.textContent = `${value >= 0 ? '+' : ''}${value}s`;
            });

            audioGainInput.addEventListener('input', () => {
                const value = parseInt(audioGainInput.value);
                audioGainValue.textContent = `${value >= 0 ? '+' : ''}${value}dB`;
                audioGainValue.style.color = value === 0 ? '#4CAF50' : (value > 0 ? '#3498db' : '#f39c12');
            });

            // Button handlers
            modal.querySelector('#dialogCreateBat').addEventListener('click', () => {
                const settings = {
                    timeOffset: parseFloat(timeOffsetInput.value),
                    audioGain: parseInt(audioGainInput.value),
                    format: modal.querySelector('#dialogFormat').value,
                    timestamp: new Date().toISOString().replace(/[:.]/g, '-')
                };
                this.generateBatFile(settings);
                modal.remove();
            });

            modal.querySelector('#dialogConfig').addEventListener('click', () => {
                modal.remove();
                this.showConfigDialog();
            });

            modal.querySelector('#advSaveCloseBtn').addEventListener('click', () => {
                modal.remove();
            });

            // Close on overlay click
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    modal.remove();
                }
            });

        } catch (error) {
            console.error('❌ Error showing advanced save dialog:', error);
        }
    }

    handleResize() {
        if (window.innerWidth <= 768 && !this.panelCollapsed) {
            this.togglePanel();
        } else if (window.innerWidth > 768 && this.panelCollapsed) {
            this.togglePanel();
        }
    }
}
