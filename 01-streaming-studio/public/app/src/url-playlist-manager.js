class URLPlaylistManager {
    constructor() {
        this.currentIndex = 0;
        this.urls = []; // Will store both URLs and media files
        this.isEditing = false;
        this.editingIndex = -1;
        
        this.initializeElements();
        this.loadFromStorage();
        this.bindEvents();
        this.updateDisplay();
        this.setupKeyboardNavigation();
    }

    initializeElements() {
        // Main containers
        this.container = document.getElementById('playlistContainer');
        this.itemsContainer = document.getElementById('playlistItems');
        this.emptyState = document.getElementById('playlistEmpty');
        this.addForm = document.getElementById('playlistAddForm');
        this.mediaOptions = document.getElementById('playlistMediaOptions');

        // Navigation
        this.prevBtn = document.getElementById('prevUrlBtn');
        this.nextBtn = document.getElementById('nextUrlBtn');
        this.currentIndexSpan = document.getElementById('currentIndex');
        this.totalUrlsSpan = document.getElementById('totalUrls');

        // Form inputs - URL tab
        this.urlInput = document.getElementById('playlistUrlInput');
        this.emojiInput = document.getElementById('playlistEmojiInput');
        this.titleInput = document.getElementById('playlistTitleInput');
        
        // Video URL tab removed - YouTube/Vimeo embedding disabled

        // Media input
        this.mediaInput = document.getElementById('mediaUploadInput');

        // Buttons
        this.addMediaBtn = document.getElementById('addMediaBtn');
        this.addBtn = document.getElementById('addUrlBtn');
        this.shuffleBtn = document.getElementById('shuffleBtn');
        this.clearBtn = document.getElementById('clearPlaylistBtn');
        this.saveBtn = document.getElementById('saveUrlBtn');
        this.cancelBtn = document.getElementById('cancelUrlBtn');
        
        // Hidden legacy buttons (for compatibility)
        this.browseMediaBtn = document.getElementById('browseMediaBtn');
        this.loadBtn = document.getElementById('loadBtn');
        
        // Blob storage for media files (not persisted in localStorage)
        this.blobStorage = new Map();
    }

    bindEvents() {
        // Add media button - direct file upload
        if (this.addMediaBtn) {
            this.addMediaBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (this.mediaInput) {
                    // Reset input to allow re-selecting same file
                    this.mediaInput.value = '';
                    // Use requestAnimationFrame for reliable first-click
                    requestAnimationFrame(() => this.mediaInput.click());
                }
            });
        }
        
        // Media file selection
        if (this.mediaInput) {
            this.mediaInput.addEventListener('change', (e) => this.handleMediaFileSelect(e));
        }

        // Add URL button - opens form with tabs
        if (this.addBtn) this.addBtn.addEventListener('click', () => this.showAddForm());

        // Navigation buttons
        if (this.prevBtn) this.prevBtn.addEventListener('click', () => this.navigatePrevious());
        if (this.nextBtn) this.nextBtn.addEventListener('click', () => this.navigateNext());

        // Control buttons
        if (this.shuffleBtn) this.shuffleBtn.addEventListener('click', () => this.shufflePlaylist());
        if (this.clearBtn) this.clearBtn.addEventListener('click', () => this.clearPlaylist());

        // Form buttons
        if (this.saveBtn) this.saveBtn.addEventListener('click', () => this.saveUrl());
        if (this.cancelBtn) this.cancelBtn.addEventListener('click', () => this.hideAddForm());

        // Form inputs
        if (this.urlInput) {
            this.urlInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') this.saveUrl();
                if (e.key === 'Escape') this.hideAddForm();
            });
            // Auto-generate emoji based on URL
            this.urlInput.addEventListener('input', () => this.autoGenerateEmoji());
        }

        if (this.titleInput) {
            this.titleInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') this.saveUrl();
                if (e.key === 'Escape') this.hideAddForm();
            });
        }
    }
    
    /**
     * Stop any currently playing media (video or audio)
     */
    stopCurrentMedia() {
        if (window.streamingStudio) {
            const studio = window.streamingStudio;
            
            // Stop video
            if (studio.currentMediaElement) {
                if (studio.currentMediaIsVideo && studio.currentMediaElement.pause) {
                    studio.currentMediaElement.pause();
                    studio.currentMediaElement.currentTime = 0;
                    // Video stopped before switching
                } else if (studio.currentMediaIsAudio) {
                    const audio = studio.currentMediaElement.querySelector?.('audio');
                    if (audio) {
                        audio.pause();
                        audio.currentTime = 0;
                        // Audio stopped before switching
                    }
                }
            }
            
            // Also check for any video/audio elements in contentDisplay
            const contentDisplay = document.getElementById('contentDisplay');
            if (contentDisplay) {
                const videos = contentDisplay.querySelectorAll('video');
                const audios = contentDisplay.querySelectorAll('audio');
                
                videos.forEach(v => {
                    v.pause();
                    v.currentTime = 0;
                });
                audios.forEach(a => {
                    a.pause();
                    a.currentTime = 0;
                });
            }
        }
    }
    
    handleMediaFileSelect(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        const id = Date.now();
        
        // Create blob URL for immediate use (memory efficient)
        const blobUrl = URL.createObjectURL(file);
        
        const mediaData = {
            type: 'media',
            fileName: file.name,
            fileSize: file.size,
            fileType: file.type,
            emoji: this.getMediaEmoji(file.type),
            title: file.name.replace(/\.[^/.]+$/, ""), // Remove extension
            id: id,
            blobUrl: blobUrl, // Temporary - not saved to localStorage
            isBlob: true // Flag to indicate this uses blob storage
        };
        
        // Store the blob URL in memory (will be lost on page refresh)
        this.blobStorage.set(id, blobUrl);
        
        // Add to playlist
        this.urls.push(mediaData);
        this.saveToStorage();
        this.updateDisplay();
        
        // Load the media file immediately
        this.currentIndex = this.urls.length - 1;
        this.loadCurrentUrl();
        
        // Reset input
        event.target.value = '';
        
        this.showUIToast(`➕ ${file.name}`, 'success');
    }
    
    getMediaEmoji(fileType) {
        if (fileType.startsWith('video/')) return '🎬';
        if (fileType.startsWith('audio/')) return '🎵';
        return '📁';
    }

    setupKeyboardNavigation() {
        document.addEventListener('keydown', (e) => {
            // Only handle keys when not in an input field and playlist has focus context
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            switch (e.key) {
                case 'ArrowLeft':
                    if (this.urls.length > 0) {
                        e.preventDefault();
                        this.navigatePrevious();
                    }
                    break;
                case 'ArrowRight':
                    if (this.urls.length > 0) {
                        e.preventDefault();
                        this.navigateNext();
                    }
                    break;
                case 'Enter':
                    if (this.urls.length > 0) {
                        e.preventDefault();
                        this.loadCurrentUrl();
                    }
                    break;
            }
        });
    }

    autoGenerateEmoji() {
        const url = this.urlInput.value.toLowerCase();
        let emoji = '🌐'; // default

        // Auto-detect common sites and assign emojis
        if (url.includes('youtube.com') || url.includes('youtu.be')) emoji = '📺';
        else if (url.includes('github.com')) emoji = '💻';
        else if (url.includes('twitter.com') || url.includes('x.com')) emoji = '🐦';
        else if (url.includes('instagram.com')) emoji = '📸';
        else if (url.includes('linkedin.com')) emoji = '💼';
        else if (url.includes('facebook.com')) emoji = '📘';
        else if (url.includes('reddit.com')) emoji = '🤖';
        else if (url.includes('stackoverflow.com')) emoji = '💡';
        else if (url.includes('medium.com')) emoji = '📝';
        else if (url.includes('twitch.tv')) emoji = '🎮';
        else if (url.includes('netflix.com')) emoji = '🎬';
        else if (url.includes('spotify.com')) emoji = '🎵';
        else if (url.includes('gmail.com') || url.includes('outlook.com')) emoji = '📧';
        else if (url.includes('drive.google.com')) emoji = '☁️';
        else if (url.includes('amazon.com')) emoji = '🛒';
        else if (url.includes('wikipedia.org')) emoji = '📚';
        else if (url === 'about:blank') emoji = '⬜';

        if (!this.emojiInput.value || this.emojiInput.value === '🌐') {
            this.emojiInput.value = emoji;
        }
    }

    showAddForm() {
        this.isEditing = false;
        this.editingIndex = -1;
        this.clearForm();
        this.addForm.style.display = 'block';
        this.urlInput.focus();
    }

    hideAddForm() {
        this.addForm.style.display = 'none';
        this.clearForm();
        this.isEditing = false;
        this.editingIndex = -1;
    }

    clearForm() {
        // URL tab
        this.urlInput.value = '';
        this.emojiInput.value = '🌐';
        this.titleInput.value = '';
        
        // Video URL tab
        if (this.videoUrlInput) this.videoUrlInput.value = '';
        if (this.videoEmojiInput) this.videoEmojiInput.value = '🎬';
        if (this.videoTitleInput) this.videoTitleInput.value = '';
    }

    saveUrl() {
        const url = this.urlInput.value.trim();
        if (!url) {
            this.urlInput.focus();
            return;
        }

        // Block YouTube/Vimeo and other streaming platforms to prevent recording others' content
        const blockedDomains = ['youtube.com', 'youtu.be', 'vimeo.com', 'dailymotion.com', 'twitch.tv'];
        const isBlocked = blockedDomains.some(domain => url.toLowerCase().includes(domain));
        
        if (isBlocked) {
            alert('❌ YouTube, Vimeo, and streaming platforms are not supported.\n\n' +
                  '💡 This prevents recording copyrighted content.\n\n' +
                  '✅ Use direct links to YOUR OWN hosted video files instead.');
            this.urlInput.focus();
            return;
        }

        const urlData = {
            type: 'url',
            url: url,
            emoji: this.emojiInput.value || '🌐',
            title: this.titleInput.value.trim() || this.extractTitleFromUrl(url),
            id: this.isEditing ? this.urls[this.editingIndex].id : Date.now()
        };

        if (this.isEditing) {
            this.urls[this.editingIndex] = urlData;
        } else {
            this.urls.push(urlData);
        }

        this.saveToStorage();
        this.updateDisplay();
        this.hideAddForm();
        
        // If this is the first URL, navigate to it
        if (this.urls.length === 1) {
            this.currentIndex = 0;
            this.updateDisplay();
        }
    }

    extractTitleFromUrl(url) {
        try {
            const urlObj = new URL(url.startsWith('http') ? url : 'https://' + url);
            const hostname = urlObj.hostname.replace('www.', '');
            return hostname.split('.')[0].charAt(0).toUpperCase() + hostname.split('.')[0].slice(1);
        } catch {
            return url.length > 20 ? url.substring(0, 20) + '...' : url;
        }
    }

    editItem(index) {
        const itemData = this.urls[index];
        this.isEditing = true;
        this.editingIndex = index;
        
        // Determine which tab to show based on type
        if (itemData.type === 'url') {
            this.urlInput.value = itemData.url || '';
            this.emojiInput.value = itemData.emoji || '🔗';
            this.titleInput.value = itemData.title || '';
            this.addForm.style.display = 'block';
            this.urlInput.focus();
        } else if (itemData.type === 'video-url') {
            // Video URL editing removed - YouTube/Vimeo embedding disabled
            alert('⚠️ Video URL editing is disabled.\n\nThis feature was removed to prevent recording copyrighted content.\n\nUse direct links to YOUR hosted video files instead.');
            return;
        } else if (itemData.type === 'media') {
            // For media files, show info message
            alert('💡 Media File: ' + itemData.fileName + '\n\n' +
                  '📝 To edit, delete this item and re-add the media file.\n' +
                  '🔄 If the blob is expired, use the reload button instead.');
            return;
        }
    }
    
    editUrl(index) {
        // Legacy method - redirect to editItem
        this.editItem(index);
    }

    deleteUrl(index) {
        const item = this.urls[index];
        const itemName = item.title || item.fileName || item.url || 'Item';
        
        // Clean up blob URL if it exists
        if (item.type === 'media' && item.id) {
            const blobUrl = this.blobStorage.get(item.id);
            if (blobUrl) {
                URL.revokeObjectURL(blobUrl);
                this.blobStorage.delete(item.id);
            }
        }
        
        this.urls.splice(index, 1);
        
        // Adjust current index if necessary
        if (this.currentIndex >= index && this.currentIndex > 0) {
            this.currentIndex--;
        } else if (this.urls.length === 0) {
            this.currentIndex = 0;
        } else if (this.currentIndex >= this.urls.length) {
            this.currentIndex = this.urls.length - 1;
        }
        
        this.saveToStorage();
        this.updateDisplay();
        this.showUIToast(`🗑️ Removed: ${itemName.slice(0, 20)}`, 'info');
    }

    navigatePrevious() {
        if (this.urls.length === 0) return;
        
        this.currentIndex = this.currentIndex > 0 ? this.currentIndex - 1 : this.urls.length - 1;
        this.updateDisplay();
        this.loadCurrentUrl();
    }

    navigateNext() {
        if (this.urls.length === 0) return;
        
        this.currentIndex = this.currentIndex < this.urls.length - 1 ? this.currentIndex + 1 : 0;
        this.updateDisplay();
        this.loadCurrentUrl();
    }

    shufflePlaylist() {
        if (this.urls.length < 2) return;
        
        const currentUrl = this.urls[this.currentIndex];
        
        // Fisher-Yates shuffle
        for (let i = this.urls.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.urls[i], this.urls[j]] = [this.urls[j], this.urls[i]];
        }
        
        // Find the new index of the current URL
        this.currentIndex = this.urls.findIndex(url => url.id === currentUrl.id);
        if (this.currentIndex === -1) this.currentIndex = 0;
        
        this.saveToStorage();
        this.updateDisplay();
    }

    clearPlaylist() {
        if (this.urls.length === 0) return;
        
        const count = this.urls.length;
        
        // Clean up all blob URLs
        this.urls.forEach(item => {
            if (item.type === 'media' && item.id) {
                const blobUrl = this.blobStorage.get(item.id);
                if (blobUrl) {
                    URL.revokeObjectURL(blobUrl);
                }
            }
        });
        this.blobStorage.clear();
        
        this.urls = [];
        this.currentIndex = 0;
        this.saveToStorage();
        this.updateDisplay();
        this.showUIToast(`🧹 Cleared ${count} items`, 'info');
    }

    loadUrl(index) {
        if (index >= 0 && index < this.urls.length) {
            this.currentIndex = index;
            this.updateDisplay();
            this.loadCurrentUrl();
        }
    }

    loadCurrentUrl() {
        if (this.urls.length === 0 || this.currentIndex >= this.urls.length) return;
        
        // Stop any currently playing media before loading new content
        this.stopCurrentMedia();
        
        const item = this.urls[this.currentIndex];
        const contentDisplay = document.getElementById('contentDisplay');
        
        // Fade transition on content change
        if (contentDisplay) {
            contentDisplay.classList.add('fade-out');
            setTimeout(() => {
                this._loadContent(item);
                contentDisplay.classList.remove('fade-out');
            }, 250); // Match CSS transition duration
        } else {
            this._loadContent(item);
        }
    }
    
    _loadContent(item) {
        if (item.type === 'media') {
            // Load media file from blob
            this.loadMediaFile(item);
            this.showMediaOptions();
        } else if (item.type === 'video-url') {
            // Load video URL
            this.loadVideoUrl(item);
            this.showMediaOptions();
        } else {
            // Load regular webpage URL
            this.loadWebpageUrl(item);
            this.hideMediaOptions();
        }
    }
    
    loadMediaFile(mediaData) {
        // Check if blob URL exists in memory
        const blobUrl = this.blobStorage.get(mediaData.id);
        
        if (blobUrl) {
            // Load from blob URL (memory efficient)
            if (window.loadMediaFromDataURL) {
                window.loadMediaFromDataURL(blobUrl, mediaData.fileName);
                this.showUIToast(`▶️ ${mediaData.fileName}`, 'info');
            } else {
                this.showUIToast('Media loader unavailable', 'warning');
            }
        } else if (mediaData.fallbackUrl) {
            // Use fallback URL if blob is gone (after page refresh)
            this.showUIToast(`🔄 Using fallback: ${mediaData.fileName}`, 'info');
            if (window.loadMediaFromDataURL) {
                window.loadMediaFromDataURL(mediaData.fallbackUrl, mediaData.fileName);
            }
        } else {
            // Auto-remove lost links instead of confirm dialog
            this.showUIToast(`🗑️ Removed lost: ${mediaData.fileName}`, 'warning');
            this.deleteUrl(this.currentIndex);
        }
    }
    
    // Helper: Show toast through UI Manager
    showUIToast(message, type = 'info') {
        if (window.streamingStudio?.uiManager?.showToast) {
            window.streamingStudio.uiManager.showToast(message, type);
        }
    }
    
    loadVideoUrl(videoData) {
        // Load video URL directly (supports YouTube, Vimeo, direct video links)
        if (window.loadMediaFromDataURL) {
            // For direct video URLs, we can pass the URL itself
            window.loadMediaFromDataURL(videoData.url, videoData.title);
            this.showUIToast(`▶️ ${videoData.title || 'Video'}`, 'info');
        } else {
            this.showUIToast('Media loader unavailable', 'warning');
        }
    }
    
    loadWebpageUrl(urlData) {
        // Load regular webpage URL in iframe
        const mainUrlInput = document.getElementById('urlInput');
        const loadBtn = document.getElementById('loadBtn');
        
        if (mainUrlInput && loadBtn) {
            mainUrlInput.value = urlData.url;
            loadBtn.click();
        }
    }
    
    showMediaOptions() {
        if (this.mediaOptions) {
            this.mediaOptions.style.display = 'block';
        }
    }
    
    hideMediaOptions() {
        if (this.mediaOptions) {
            this.mediaOptions.style.display = 'none';
        }
    }

    updateDisplay() {
        // Update counters
        this.currentIndexSpan.textContent = this.urls.length > 0 ? this.currentIndex + 1 : 0;
        this.totalUrlsSpan.textContent = this.urls.length;
        
        // Update navigation buttons
        this.prevBtn.disabled = this.urls.length === 0;
        this.nextBtn.disabled = this.urls.length === 0;
        
        // Show/hide empty state
        if (this.urls.length === 0) {
            this.emptyState.style.display = 'flex';
            this.itemsContainer.style.display = 'none';
        } else {
            this.emptyState.style.display = 'none';
            this.itemsContainer.style.display = 'block';
        }
        
        // Render playlist items
        this.renderPlaylistItems();
    }

    renderPlaylistItems() {
        this.itemsContainer.innerHTML = '';
        
        this.urls.forEach((urlData, index) => {
            const item = this.createPlaylistItem(urlData, index);
            this.itemsContainer.appendChild(item);
        });
        
        this.setupDragAndDrop();
    }

    createPlaylistItem(urlData, index) {
        const item = document.createElement('div');
        item.className = `playlist-item ${index === this.currentIndex ? 'active' : ''}`;
        
        // Add type-specific class
        if (urlData.type === 'media' || urlData.type === 'video-url') {
            item.className += ' media-item';
        } else {
            item.className += ' url-item';
        }
        
        item.draggable = true;
        item.dataset.index = index;
        item.dataset.title = urlData.title || urlData.url || urlData.fileName;
        
        // Determine display text based on type
        let displayUrl = '';
        let showReloadButton = false;
        if (urlData.type === 'media') {
            displayUrl = `${urlData.fileName} (${this.formatFileSize(urlData.fileSize)})`;
            if (urlData.fallbackUrl) {
                displayUrl += ` 🔗`;  // Indicator that fallback URL exists
            }
            // Check if blob might be expired (older than 1 hour)
            const itemAge = Date.now() - urlData.id;
            if (itemAge > 3600000) { // 1 hour
                showReloadButton = true;
            }
        } else if (urlData.type === 'video-url') {
            displayUrl = `Video: ${urlData.url}`;
        } else {
            displayUrl = urlData.url;
        }
        
        const reloadButtonHTML = showReloadButton ? `
            <button class="item-action reload-action" title="Reload file from disk (blob may be expired)">🔄</button>
        ` : '';
        
        item.innerHTML = `
            <div class="item-handle">⋮⋮</div>
            <div class="item-emoji">${urlData.emoji}</div>
            <div class="item-content">
                <div class="item-title">${urlData.title}</div>
                <div class="item-url">${displayUrl}</div>
            </div>
            <div class="item-actions">
                ${reloadButtonHTML}
                <button class="item-action edit-action" title="Edit">✏️</button>
                <button class="item-action delete-action" title="Delete">🗑️</button>
            </div>
        `;
        
        // Click to select and load
        item.addEventListener('click', (e) => {
            if (e.target.closest('.item-actions')) return;
            this.loadUrl(index);
        });
        
        // Reload button (for media items with potentially expired blobs)
        const reloadBtn = item.querySelector('.reload-action');
        if (reloadBtn) {
            reloadBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.reloadMediaFile(index);
            });
        }
        
        // Edit button (for all types now)
        const editBtn = item.querySelector('.edit-action');
        if (editBtn) {
            editBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.editItem(index);
            });
        }
        
        // Delete button
        item.querySelector('.delete-action').addEventListener('click', (e) => {
            e.stopPropagation();
            this.deleteUrl(index);
        });
        
        // Add tooltip functionality for collapsed mode
        this.addTooltipListeners(item, urlData.title || urlData.url || urlData.fileName);
        
        return item;
    }

    setupDragAndDrop() {
        let draggedItem = null;
        let draggedIndex = -1;
        
        const items = this.itemsContainer.querySelectorAll('.playlist-item');
        
        items.forEach((item, index) => {
            item.addEventListener('dragstart', (e) => {
                draggedItem = item;
                draggedIndex = parseInt(item.dataset.index);
                item.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
            });
            
            item.addEventListener('dragend', () => {
                if (draggedItem) {
                    draggedItem.classList.remove('dragging');
                    draggedItem = null;
                    draggedIndex = -1;
                }
                
                // Remove drag-over class from all items
                items.forEach(i => i.classList.remove('drag-over'));
            });
            
            item.addEventListener('dragover', (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                
                if (draggedItem && item !== draggedItem) {
                    item.classList.add('drag-over');
                }
            });
            
            item.addEventListener('dragleave', () => {
                item.classList.remove('drag-over');
            });
            
            item.addEventListener('drop', (e) => {
                e.preventDefault();
                
                if (draggedItem && item !== draggedItem) {
                    const dropIndex = parseInt(item.dataset.index);
                    this.moveUrl(draggedIndex, dropIndex);
                }
                
                item.classList.remove('drag-over');
            });
        });
    }

    moveUrl(fromIndex, toIndex) {
        if (fromIndex === toIndex) return;
        
        // Track current URL
        const currentUrl = this.urls[this.currentIndex];
        
        // Move the item in array
        const movedUrl = this.urls.splice(fromIndex, 1)[0];
        this.urls.splice(toIndex, 0, movedUrl);
        
        // Update current index
        if (this.currentIndex === fromIndex) {
            this.currentIndex = toIndex;
        } else if (fromIndex < this.currentIndex && toIndex >= this.currentIndex) {
            this.currentIndex--;
        } else if (fromIndex > this.currentIndex && toIndex <= this.currentIndex) {
            this.currentIndex++;
        }
        
        this.saveToStorage();
        this.updateDisplay();
    }

    saveToStorage() {
        try {
            localStorage.setItem('urlPlaylist', JSON.stringify({
                urls: this.urls,
                currentIndex: this.currentIndex
            }));
        } catch (e) {
            // Could not save to localStorage
        }
    }

    loadFromStorage() {
        try {
            const saved = localStorage.getItem('urlPlaylist');
            if (saved) {
                const data = JSON.parse(saved);
                this.urls = data.urls || [];
                this.currentIndex = Math.max(0, Math.min(data.currentIndex || 0, this.urls.length - 1));
            }
        } catch (e) {
            // Could not load from localStorage
            this.urls = [];
            this.currentIndex = 0;
        }
    }

    // Tooltip system for collapsed mode
    addTooltipListeners(element, text) {
        let tooltip = null;
        let hideTimeout = null;
        
        const removeTooltip = () => {
            if (hideTimeout) clearTimeout(hideTimeout);
            if (tooltip) {
                tooltip.classList.remove('show');
                const tooltipToRemove = tooltip;
                hideTimeout = setTimeout(() => {
                    if (tooltipToRemove && tooltipToRemove.parentNode) {
                        tooltipToRemove.parentNode.removeChild(tooltipToRemove);
                    }
                }, 150);
                tooltip = null;
            }
        };
        
        element.addEventListener('mouseenter', (e) => {
            // Only show tooltip when panel is collapsed
            const controlPanel = document.querySelector('.control-panel');
            if (!controlPanel || !controlPanel.classList.contains('collapsed')) return;
            
            // Clear any pending hide
            if (hideTimeout) clearTimeout(hideTimeout);
            
            // Truncate text to max 15 characters to avoid overlapping iframe
            const maxChars = 15;
            const displayText = text.length > maxChars ? text.substring(0, maxChars) + '…' : text;
            
            // Create tooltip
            tooltip = document.createElement('div');
            tooltip.className = 'playlist-tooltip';
            tooltip.textContent = displayText;
            document.body.appendChild(tooltip);
            
            // Position tooltip
            const rect = element.getBoundingClientRect();
            const tooltipRect = tooltip.getBoundingClientRect();
            
            // Position above the element, centered
            const left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
            const top = rect.top - tooltipRect.height - 12; // 12px gap
            
            // Keep tooltip within viewport bounds - stay within control panel area
            const maxLeft = Math.min(window.innerWidth - tooltipRect.width - 10, 300); // Stay left of 300px to avoid iframe
            const finalLeft = Math.max(10, Math.min(left, maxLeft));
            const finalTop = Math.max(10, top);
            
            tooltip.style.left = `${finalLeft}px`;
            tooltip.style.top = `${finalTop}px`;
            
            // Show tooltip with animation
            setTimeout(() => {
                if (tooltip) tooltip.classList.add('show');
            }, 10);
        });
        
        element.addEventListener('mouseleave', removeTooltip);
        
        // Fallback: also remove on mouseout and when element loses focus
        element.addEventListener('mouseout', removeTooltip);
    }
    
    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    }
    
    reloadMediaFile(index) {
        const mediaData = this.urls[index];
        
        if (mediaData.type !== 'media') {
            this.showUIToast('Can only reload media files', 'warning');
            return;
        }
        
        // Create a file input to select the same file again
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'video/*,audio/*,.mkv,.avi,.mov,.wmv,.flv,.webm,.ogv,.mp4,.m4v';
        fileInput.style.display = 'none';
        document.body.appendChild(fileInput);
        
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) {
                fileInput.remove();
                return;
            }
            
            // Notify if file name differs
            if (file.name !== mediaData.fileName) {
                this.showUIToast(`⚠️ Different file: ${file.name.slice(0, 20)}`, 'warning');
            }
            
            // Create new blob URL
            const blobUrl = URL.createObjectURL(file);
            
            // Update the media data
            mediaData.data = blobUrl;
            mediaData.id = Date.now(); // Reset age
            mediaData.fileSize = file.size;
            
            this.saveToStorage();
            this.updateDisplay();
            
            this.showUIToast(`🔄 ${file.name}`, 'success');
            
            // Load it if it was the current item
            if (index === this.currentIndex) {
                this.loadCurrentUrl();
            }
            
            // Cleanup
            fileInput.remove();
        });
        
        // Use requestAnimationFrame for reliable click
        requestAnimationFrame(() => fileInput.click());
    }
}

// Export for use in script.js - DO NOT auto-instantiate here
// URLPlaylistManager is instantiated in script.js to avoid double event binding