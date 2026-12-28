/**
 * 📄 SmΔrt Document Reader Manager
 * 
 * All-in-one document viewer that converts any document format into
 * embeddable iframe content using backend services (Google Docs Viewer, Office Online)
 * 
 * Supports: PDF, DOCX, XLSX, PPTX, Google Drive, OneDrive, and more
 */

class DocumentReaderManager {
    constructor() {
        this.activeDocuments = [];
        this.documentCounter = 0;
        
        // Viewer service endpoints
        this.viewerServices = {
            googleDocs: 'https://docs.google.com/viewer?url=',
            office365: 'https://view.officeapps.live.com/op/embed.aspx?src=',
            pdfjs: 'https://mozilla.github.io/pdf.js/web/viewer.html?file='
        };
        
        // Supported formats and their handlers
        this.formatHandlers = {
            // PDF formats
            'pdf': { icon: '📄', service: 'googleDocs', name: 'PDF Document' },
            
            // Microsoft Office formats
            'doc': { icon: '📝', service: 'office365', name: 'Word Document' },
            'docx': { icon: '📝', service: 'office365', name: 'Word Document' },
            'xls': { icon: '📊', service: 'office365', name: 'Excel Spreadsheet' },
            'xlsx': { icon: '📊', service: 'office365', name: 'Excel Spreadsheet' },
            'ppt': { icon: '📊', service: 'office365', name: 'PowerPoint' },
            'pptx': { icon: '📊', service: 'office365', name: 'PowerPoint' },
            
            // Text formats
            'txt': { icon: '📃', service: 'direct', name: 'Text File' },
            'md': { icon: '📋', service: 'direct', name: 'Markdown' },
            'json': { icon: '🔧', service: 'direct', name: 'JSON Data' },
            
            // CAD formats (requires special viewer)
            'dxf': { icon: '📐', service: 'custom', name: 'CAD Drawing (DXF)' },
            'dwg': { icon: '📐', service: 'custom', name: 'CAD Drawing (DWG)' },
            
            // Cloud storage
            'gdrive': { icon: '☁️', service: 'google', name: 'Google Drive' },
            'onedrive': { icon: '☁️', service: 'microsoft', name: 'OneDrive' }
        };
        
        this.initializeUI();
        this.bindEvents();
    }
    
    initializeUI() {
        // Create main document reader container
        const container = document.createElement('div');
        container.id = 'documentReaderContainer';
        container.className = 'document-reader-container';
        container.innerHTML = `
            <div class="document-reader-panel">
                <div class="document-panel-header">
                    <div class="document-panel-title">
                        📄 Document Reader
                        <span class="doc-counter" id="docCounter" style="display: none;">(<span id="docCurrentIndex">0</span>/<span id="docTotalCount">0</span>)</span>
                    </div>
                    <div class="document-header-controls">
                        <button class="doc-control-collapse" id="docPanelCollapse" title="Collapse">−</button>
                        <button class="doc-control-close" id="docPanelClose" title="Close">✕</button>
                    </div>
                </div>
                
                <div class="document-panel-content">
                    <!-- Input Section -->
                    <div class="doc-section">
                        <h4>📎 Load Document</h4>
                        <div class="doc-input-row">
                            <input type="text" id="docUrlInput" placeholder="Paste URL (PDF, DOCX, Google Drive, OneDrive...)" class="doc-url-input">
                        </div>
                        <div id="docLogInfo" class="doc-log-info" style="display: none; font-size: 11px; color: rgba(255,255,255,0.6); padding: 4px 8px; margin-top: 4px; background: rgba(0,0,0,0.2); border-radius: 4px; max-height: 60px; overflow-y: auto;"></div>
                        <div class="doc-quick-actions">
                            <button class="doc-action-btn" id="docUploadBtn" title="Upload from computer">
                                📂 Upload File
                            </button>
                            <button class="doc-action-btn" id="docLoadBtn" title="Load from URL">
                                🔗 Load URL
                            </button>
                        </div>
                        <input type="file" id="docFileInput" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.json" style="display: none;">
                    </div>
                    
                    <!-- Display Settings -->
                    <div class="doc-section">
                        <h4>⚙️ Display Settings</h4>
                        <div class="doc-property-row" style="align-items: flex-start;">
                            <label>Position:</label>
                            <div style="display: flex; flex-direction: column; gap: 6px; align-items: center;">
                                <div class="position-grid-9 doc-position-selector" id="docPositionSelector">
                                    <div class="position-point" data-position="top-left" title="Top Left"></div>
                                    <div class="position-point" data-position="top-center" title="Top Center"></div>
                                    <div class="position-point" data-position="top-right" title="Top Right"></div>
                                    <div class="position-point" data-position="middle-left" title="Middle Left"></div>
                                    <div class="position-point active" data-position="center" title="Center"></div>
                                    <div class="position-point" data-position="middle-right" title="Middle Right"></div>
                                    <div class="position-point" data-position="bottom-left" title="Bottom Left"></div>
                                    <div class="position-point" data-position="bottom-center" title="Bottom Center"></div>
                                    <div class="position-point" data-position="bottom-right" title="Bottom Right"></div>
                                </div>
                                <button type="button" id="docMatchIframe" class="btn-small" title="Match content area size">
                                    📺 Match
                                </button>
                            </div>
                            <select id="docPosition" style="display: none;">
                                <option value="top-left">Top Left</option>
                                <option value="top-center">Top Center</option>
                                <option value="top-right">Top Right</option>
                                <option value="middle-left">Middle Left</option>
                                <option value="center" selected>Center</option>
                                <option value="middle-right">Middle Right</option>
                                <option value="bottom-left">Bottom Left</option>
                                <option value="bottom-center">Bottom Center</option>
                                <option value="bottom-right">Bottom Right</option>
                                <option value="fullscreen">Fullscreen</option>
                            </select>
                        </div>
                        <div class="doc-property-row">
                            <label>Width:</label>
                            <input type="range" id="docWidth" min="300" max="1920" value="800" step="10">
                            <span class="doc-property-value" id="docWidthValue">800px</span>
                        </div>
                        <div class="doc-property-row">
                            <label>Height:</label>
                            <input type="range" id="docHeight" min="300" max="1080" value="600" step="10">
                            <span class="doc-property-value" id="docHeightValue">600px</span>
                        </div>
                        <div class="doc-property-row">
                            <label>Viewer Service:</label>
                            <select id="docViewerService">
                                <option value="auto">🤖 Auto-Detect</option>
                                <option value="googleDocs">📄 Google Docs Viewer</option>
                                <option value="office365">📊 Office 365 Viewer</option>
                                <option value="pdfjs">📕 PDF.js Viewer</option>
                                <option value="direct">🔗 Direct Embed</option>
                            </select>
                        </div>
                    </div>
                    
                    <!-- Frame Controls -->
                    <div class="doc-section">
                        <h4>🖼️ Frame Options</h4>
                        <div class="doc-toggle-setting">
                            <label>
                                <input type="checkbox" id="docShowBorder" checked>
                                <span class="doc-toggle-label">Show Border</span>
                            </label>
                        </div>
                        <div class="doc-toggle-setting">
                            <label>
                                <input type="checkbox" id="docShowTitle" checked>
                                <span class="doc-toggle-label">Show Title Bar</span>
                            </label>
                        </div>
                        <div class="doc-toggle-setting">
                            <label>
                                <input type="checkbox" id="docAllowResize" checked>
                                <span class="doc-toggle-label">Allow Resize</span>
                            </label>
                        </div>
                        <div class="doc-toggle-setting">
                            <label>
                                <input type="checkbox" id="docAllowDrag" checked>
                                <span class="doc-toggle-label">Allow Dragging</span>
                            </label>
                        </div>
                    </div>
                    
                    <!-- Note: Document management is handled by Active Displays in Control Panel -->
                    <!-- Internal tracking only - no duplicate UI -->
                </div>
                
                <div class="document-panel-actions">
                    <button class="doc-action-btn primary" id="showDocBtn">📄 Show Document</button>
                    <button class="doc-action-btn secondary" id="hideAllDocsBtn">🚫 Hide All</button>
                    <button class="doc-action-btn secondary" id="exportDocsBtn">💾 Export Settings</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(container);
        
        // Cache DOM elements
        this.container = container;
        this.panel = container.querySelector('.document-reader-panel');
        this.urlInput = document.getElementById('docUrlInput');
        this.fileInput = document.getElementById('docFileInput');
        this.activeList = document.getElementById('docActiveList');
        this.activeCount = document.getElementById('docActiveCount');
        this.currentDocIndex = 0;
    }
    
    bindEvents() {
        // Panel controls
        document.getElementById('docPanelClose')?.addEventListener('click', () => this.hidePanel());
        document.getElementById('docPanelCollapse')?.addEventListener('click', () => this.toggleCollapse());
        
        // Navigation buttons
        document.getElementById('docPrevBtn')?.addEventListener('click', () => this.navigatePrevious());
        document.getElementById('docNextBtn')?.addEventListener('click', () => this.navigateNext());
        
        // Action buttons
        document.getElementById('docUploadBtn')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            // Reset input value to allow re-selecting same file
            this.fileInput.value = '';
            // Use requestAnimationFrame to ensure proper focus
            requestAnimationFrame(() => this.fileInput.click());
        });
        document.getElementById('docLoadBtn')?.addEventListener('click', () => this.loadFromURL());
        document.getElementById('showDocBtn')?.addEventListener('click', () => this.showDocument());
        document.getElementById('hideAllDocsBtn')?.addEventListener('click', () => this.hideAllDocuments());
        document.getElementById('exportDocsBtn')?.addEventListener('click', () => this.exportSettings());
        
        // File upload
        this.fileInput?.addEventListener('change', (e) => this.handleFileUpload(e));
        
        // URL input (Enter key)
        this.urlInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.loadFromURL();
        });
        
        // Range input updates
        document.getElementById('docWidth')?.addEventListener('input', (e) => {
            document.getElementById('docWidthValue').textContent = e.target.value + 'px';
        });
        document.getElementById('docHeight')?.addEventListener('input', (e) => {
            document.getElementById('docHeightValue').textContent = e.target.value + 'px';
        });
        
        // Position selector grid click handler
        this.setupDocPositionSelector();
        
        // Match Iframe button handler
        document.getElementById('docMatchIframe')?.addEventListener('click', () => {
            this.handleMatchIframe();
        });
        
        // Make panel draggable
        this.makePanelDraggable();
    }
    
    /**
     * Setup position selector grid for document display
     */
    setupDocPositionSelector() {
        const positionSelector = document.getElementById('docPositionSelector');
        if (!positionSelector) return;
        
        const points = positionSelector.querySelectorAll('.position-point');
        points.forEach(point => {
            point.addEventListener('click', () => {
                const position = point.dataset.position;
                
                // Update hidden select
                const select = document.getElementById('docPosition');
                if (select) select.value = position;
                
                // Update grid visual
                points.forEach(p => p.classList.remove('active'));
                point.classList.add('active');
            });
        });
    }
    
    /**
     * Show log info below URL input (replaces browser alerts)
     */
    showLogInfo(message, type = 'info') {
        const logEl = document.getElementById('docLogInfo');
        if (!logEl) return;
        
        const colors = {
            info: 'rgba(59, 130, 246, 0.8)',
            success: 'rgba(34, 197, 94, 0.8)',
            warning: 'rgba(245, 158, 11, 0.8)',
            error: 'rgba(239, 68, 68, 0.8)'
        };
        
        const icons = {
            info: 'ℹ️',
            success: '✅',
            warning: '⚠️',
            error: '❌'
        };
        
        logEl.style.display = 'block';
        logEl.style.borderLeft = `3px solid ${colors[type] || colors.info}`;
        logEl.innerHTML = `<span>${icons[type] || icons.info}</span> ${message}`;
        
        // Auto-hide after 5 seconds for success messages
        if (type === 'success') {
            setTimeout(() => {
                logEl.style.display = 'none';
            }, 5000);
        }
    }
    
    /**
     * Handle Match Iframe button - set width/height to match content-area
     * Uses content-area dimensions (not iframe which may be hidden)
     */
    handleMatchIframe() {
        const widthInput = document.getElementById('docWidth');
        const heightInput = document.getElementById('docHeight');
        
        // Always use content-area dimensions - iframe may be display:none and return 0,0
        const contentArea = document.querySelector('.content-area');
        
        if (!contentArea) {
            this.showLogInfo('No content area found', 'warning');
            return;
        }
        
        const rect = contentArea.getBoundingClientRect();
        const width = Math.round(rect.width);
        const height = Math.round(rect.height);
        
        // Update range input max values to accommodate larger sizes
        if (widthInput) {
            widthInput.max = Math.max(1920, width);
            widthInput.value = width;
            widthInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (heightInput) {
            heightInput.max = Math.max(1080, height);
            heightInput.value = height;
            heightInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        
        this.showLogInfo(`📺 Matched to content area: ${width}×${height}px`, 'success');
    }
    
    /**
     * Make the panel draggable by header
     */
    makePanelDraggable() {
        const header = this.panel.querySelector('.document-panel-header');
        if (!header) return;
        
        let isDragging = false;
        let startX, startY, initialX, initialY;
        
        header.addEventListener('mousedown', (e) => {
            // Don't drag if clicking buttons
            if (e.target.closest('.doc-control-collapse') || 
                e.target.closest('.doc-control-close') ||
                e.target.closest('button')) {
                return;
            }
            
            // Get the actual visual position (accounting for transforms)
            const rect = this.container.getBoundingClientRect();
            
            // Remove transform and set explicit position BEFORE starting drag
            this.container.style.left = `${rect.left}px`;
            this.container.style.top = `${rect.top}px`;
            this.container.style.transform = 'none';
            
            isDragging = true;
            this.container.classList.add('dragging');
            
            startX = e.clientX;
            startY = e.clientY;
            initialX = rect.left;
            initialY = rect.top;
            
            e.preventDefault();
            e.stopPropagation();
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            e.preventDefault();
            
            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;
            
            let newX = initialX + deltaX;
            let newY = initialY + deltaY;
            
            // Keep at least 50px visible on screen
            const panelWidth = this.container.offsetWidth;
            const maxX = window.innerWidth - 50;
            const maxY = window.innerHeight - 50;
            
            newX = Math.max(-panelWidth + 50, Math.min(newX, maxX));
            newY = Math.max(0, Math.min(newY, maxY));
            
            this.container.style.left = newX + 'px';
            this.container.style.top = newY + 'px';
        });
        
        document.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                this.container.classList.remove('dragging');
            }
        });
    }
    
    /**
     * Convert various document URLs to embeddable format
     */
    convertToEmbedURL(url, format = 'auto') {
        const urlLower = url.toLowerCase();
        
        // Google Drive detection and conversion
        if (urlLower.includes('drive.google.com')) {
            // Extract file ID
            const fileIdMatch = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
            if (fileIdMatch) {
                const fileId = fileIdMatch[1];
                return {
                    embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
                    originalUrl: url,
                    service: 'google',
                    format: 'gdrive',
                    icon: '☁️'
                };
            }
        }
        
        // OneDrive detection and conversion
        if (urlLower.includes('onedrive.live.com') || urlLower.includes('1drv.ms')) {
            // Convert to embed format
            if (url.includes('?')) {
                const embedUrl = url.replace('view.aspx', 'embed').replace('redir', 'embed');
                return {
                    embedUrl: embedUrl,
                    originalUrl: url,
                    service: 'microsoft',
                    format: 'onedrive',
                    icon: '☁️'
                };
            }
        }
        
        // Detect file extension
        const extension = url.split('.').pop().split('?')[0].toLowerCase();
        const handler = this.formatHandlers[extension];
        
        if (handler) {
            let embedUrl;
            
            switch (handler.service) {
                case 'googleDocs':
                    embedUrl = this.viewerServices.googleDocs + encodeURIComponent(url);
                    break;
                case 'office365':
                    embedUrl = this.viewerServices.office365 + encodeURIComponent(url);
                    break;
                case 'pdfjs':
                    embedUrl = this.viewerServices.pdfjs + encodeURIComponent(url);
                    break;
                case 'direct':
                    embedUrl = url;
                    break;
                default:
                    embedUrl = url;
            }
            
            return {
                embedUrl: embedUrl,
                originalUrl: url,
                service: handler.service,
                format: extension,
                icon: handler.icon,
                name: handler.name
            };
        }
        
        // Default: try Google Docs Viewer
        return {
            embedUrl: this.viewerServices.googleDocs + encodeURIComponent(url),
            originalUrl: url,
            service: 'googleDocs',
            format: 'unknown',
            icon: '📄',
            name: 'Document'
        };
    }
    
    /**
     * Load document from URL
     */
    loadFromURL() {
        const url = this.urlInput.value.trim();
        if (!url) {
            this.showLogInfo('Please enter a document URL', 'error');
            return;
        }
        
        const docData = this.convertToEmbedURL(url);
        console.log('📄 Document converted:', docData);
        
        this.urlInput.value = docData.embedUrl;
        
        this.showLogInfo(`Ready: ${docData.name || docData.format} (${docData.service}) — Click "Show Document"`, 'success');
    }
    
    /**
     * Handle file upload (creates blob URL)
     */
    handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        // Store file reference for later use (getting document name)
        this.lastUploadedFile = file;
        
        const blobUrl = URL.createObjectURL(file);
        const extension = file.name.split('.').pop().toLowerCase();
        const handler = this.formatHandlers[extension];
        
        // ⚠️ IMPORTANT: Blob URLs don't work with external viewers (Google Docs, Office 365)
        // They return 400 errors because external servers can't access local blob URLs
        // Solution: Use direct embed for blob URLs
        
        console.log('📂 File uploaded:', {
            name: file.name,
            size: file.size,
            type: file.type,
            blobUrl: blobUrl,
            extension: extension
        });
        
        // For PDF files, use browser's native PDF viewer (direct blob URL)
        if (extension === 'pdf') {
            this.urlInput.value = blobUrl;
            this.showLogInfo(`PDF loaded: ${file.name} (${(file.size / 1024).toFixed(2)} KB) — Click "Show Document"`, 'success');
            return;
        }
        
        // For Office docs from local files, we can't use external viewers
        // Show error with helpful message
        if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(extension)) {
            this.showLogInfo('Local Office files cannot be previewed — upload to cloud or convert to PDF', 'warning');
            this.fileInput.value = ''; // Reset input
            return;
        }
        
        // For other formats that support direct embedding
        this.urlInput.value = blobUrl;
        
        this.showLogInfo(`File loaded: ${file.name} (${(file.size / 1024).toFixed(2)} KB) — Click "Show Document"`, 'success');
    }
    
    /**
     * Show document as overlay
     * @param {Object} existingActiveItem - Optional existing Active Display item to update (for replay)
     */
    showDocument(existingActiveItem = null) {
        const url = this.urlInput.value.trim();
        if (!url) {
            this.showLogInfo('Please enter a document URL or upload a file', 'error');
            return;
        }
        
        const width = document.getElementById('docWidth').value;
        const height = document.getElementById('docHeight').value;
        const position = document.getElementById('docPosition').value;
        const showBorder = document.getElementById('docShowBorder').checked;
        const showTitle = document.getElementById('docShowTitle').checked;
        const allowResize = document.getElementById('docAllowResize').checked;
        const allowDrag = document.getElementById('docAllowDrag').checked;
        
        const docId = `doc-${++this.documentCounter}`;
        
        // Create document overlay
        const overlay = document.createElement('div');
        overlay.id = docId;
        overlay.className = 'document-overlay';
        overlay.style.cssText = this.getPositionStyles(position, width, height);
        
        overlay.innerHTML = `
            ${showTitle ? `
                <div class="document-title-bar">
                    <span class="document-title">📄 Document ${this.documentCounter}</span>
                    <div class="document-controls">
                        <button class="doc-btn-minimize" title="Minimize">−</button>
                        <button class="doc-btn-close" title="Close">✕</button>
                    </div>
                </div>
            ` : ''}
            <iframe 
                src="${url}" 
                class="document-iframe ${showBorder ? 'with-border' : ''}"
                frameborder="0"
                allow="fullscreen"
                loading="lazy"
            ></iframe>
        `;
        
        document.body.appendChild(overlay);
        
        // Make draggable and resizable
        if (allowDrag) this.makeDraggable(overlay);
        if (allowResize) this.makeResizable(overlay);
        
        // Track active document
        this.activeDocuments.push({
            id: docId,
            url: url,
            element: overlay
        });
        
        this.updateActiveList();
        
        // Handle Active Displays integration
        if (window.streamingStudio && window.streamingStudio.uiManager) {
            const uiManager = window.streamingStudio.uiManager;
            
            // Get document name for display
            const docName = this.getDocumentName(url) || `Document ${this.documentCounter}`;
            
            const docSettings = {
                url: url,
                width: width,
                height: height,
                position: position,
                showBorder: showBorder,
                showTitle: showTitle,
                allowResize: allowResize,
                allowDrag: allowDrag,
                docId: docId,
                docName: docName // Store name for replay
            };
            
            let activeItemId;
            
            if (existingActiveItem) {
                // Update existing Active Display item with new element
                existingActiveItem.element = overlay;
                existingActiveItem.label = docName; // Update label too
                existingActiveItem.settings = docSettings;
                activeItemId = existingActiveItem.id;
                overlay.dataset.activeItemId = activeItemId;
                uiManager.updateActiveItemsDisplay();
                console.log(`🔄 Document restored to Active Display: ${docId}`);
            } else {
                // Create new Active Display item
                const docName = this.getDocumentName(url) || `Document ${this.documentCounter}`;
                activeItemId = uiManager.addActiveItem('document', docName, overlay, docSettings);
                overlay.dataset.activeItemId = activeItemId;
            }
            
            // Bind close handler to also remove/hide from Active Displays
            const closeBtn = overlay.querySelector('.doc-btn-close');
            if (closeBtn) {
                closeBtn.addEventListener('click', () => {
                    overlay.remove();
                    this.updateActiveList();
                    // Remove from Active Displays when closed via header button
                    if (window.streamingStudio && window.streamingStudio.uiManager) {
                        window.streamingStudio.uiManager.removeActiveItem(activeItemId);
                    }
                });
            }
            
            // Bind minimize handler
            overlay.querySelector('.doc-btn-minimize')?.addEventListener('click', () => {
                overlay.style.display = overlay.style.display === 'none' ? 'block' : 'none';
                if (window.streamingStudio && window.streamingStudio.uiManager) {
                    window.streamingStudio.uiManager.updateActiveItemsDisplay();
                }
            });
        } else {
            // No UI Manager - just bind basic controls
            overlay.querySelector('.doc-btn-close')?.addEventListener('click', () => {
                overlay.remove();
                this.updateActiveList();
            });
            
            overlay.querySelector('.doc-btn-minimize')?.addEventListener('click', () => {
                overlay.style.display = overlay.style.display === 'none' ? 'block' : 'none';
            });
        }
        
        console.log(`✅ Document displayed: ${docId}`);
    }
    
    /**
     * Get a friendly name from document URL
     */
    getDocumentName(url) {
        try {
            // Check if we have a stored filename for blob URLs
            if (url && url.startsWith('blob:') && this.lastUploadedFile) {
                const name = this.lastUploadedFile.name;
                if (name) {
                    const baseName = name.includes('.') ? name.split('.').slice(0, -1).join('.') : name;
                    return baseName.substring(0, 30) + (baseName.length > 30 ? '...' : '');
                }
            }
            
            const urlObj = new URL(url);
            const pathname = urlObj.pathname;
            const filename = pathname.split('/').pop();
            
            if (filename && filename.includes('.')) {
                // Return filename without extension, max 30 chars
                const name = filename.split('.').slice(0, -1).join('.');
                return name.substring(0, 30) + (name.length > 30 ? '...' : '');
            }
            
            // Use hostname as fallback
            return urlObj.hostname.substring(0, 25);
        } catch (e) {
            return null;
        }
    }
    
    /**
     * Show document from saved settings (for replay functionality)
     * @param {Object} settings - Document settings from Active Display item
     * @param {Object} activeItem - Optional reference to the Active Display item to update
     */
    showDocumentFromSettings(settings, activeItem = null) {
        if (!settings || !settings.url) {
            console.warn('Cannot replay document: no URL in settings');
            return;
        }
        
        console.log('🔄 Restoring document from settings:', settings.url);
        
        // Restore settings to UI
        if (this.urlInput) this.urlInput.value = settings.url;
        
        const widthEl = document.getElementById('docWidth');
        const heightEl = document.getElementById('docHeight');
        const positionEl = document.getElementById('docPosition');
        const showBorderEl = document.getElementById('docShowBorder');
        const showTitleEl = document.getElementById('docShowTitle');
        const allowResizeEl = document.getElementById('docAllowResize');
        const allowDragEl = document.getElementById('docAllowDrag');
        
        if (widthEl && settings.width) widthEl.value = settings.width;
        if (heightEl && settings.height) heightEl.value = settings.height;
        if (positionEl && settings.position) positionEl.value = settings.position;
        if (showBorderEl && settings.showBorder !== undefined) showBorderEl.checked = settings.showBorder;
        if (showTitleEl && settings.showTitle !== undefined) showTitleEl.checked = settings.showTitle;
        if (allowResizeEl && settings.allowResize !== undefined) allowResizeEl.checked = settings.allowResize;
        if (allowDragEl && settings.allowDrag !== undefined) allowDragEl.checked = settings.allowDrag;
        
        // Show the document - pass activeItem to avoid creating duplicate
        this.showDocument(activeItem);
    }
    
    getPositionStyles(position, width, height) {
        const baseStyles = `width: ${width}px; height: ${height}px; z-index: 9000;`;
        
        switch (position) {
            case 'center':
                return `${baseStyles} top: 50%; left: 50%; transform: translate(-50%, -50%);`;
            case 'top-left':
                return `${baseStyles} top: 20px; left: 20px;`;
            case 'top-center':
                return `${baseStyles} top: 20px; left: 50%; transform: translateX(-50%);`;
            case 'top-right':
                return `${baseStyles} top: 20px; right: 20px;`;
            case 'middle-left':
                return `${baseStyles} top: 50%; left: 20px; transform: translateY(-50%);`;
            case 'middle-right':
                return `${baseStyles} top: 50%; right: 20px; transform: translateY(-50%);`;
            case 'bottom-left':
                return `${baseStyles} bottom: 20px; left: 20px;`;
            case 'bottom-center':
                return `${baseStyles} bottom: 20px; left: 50%; transform: translateX(-50%);`;
            case 'bottom-right':
                return `${baseStyles} bottom: 20px; right: 20px;`;
            case 'fullscreen':
                return `width: 100%; height: 100%; top: 0; left: 0; z-index: 10000;`;
            default:
                return `${baseStyles} top: 50%; left: 50%; transform: translate(-50%, -50%);`;
        }
    }
    
    makeDraggable(element) {
        const titleBar = element.querySelector('.document-title-bar');
        if (!titleBar) return;
        
        let isDragging = false;
        let startX, startY, initialX, initialY;
        
        titleBar.style.cursor = 'move';
        
        titleBar.addEventListener('mousedown', (e) => {
            if (e.target.classList.contains('doc-btn-minimize') || 
                e.target.classList.contains('doc-btn-close') ||
                e.target.closest('button')) return;
            
            // Get the actual visual position (accounting for transforms)
            const rect = element.getBoundingClientRect();
            
            // Remove transform and set explicit position BEFORE starting drag
            element.style.left = `${rect.left}px`;
            element.style.top = `${rect.top}px`;
            element.style.transform = 'none';
            
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            initialX = rect.left;
            initialY = rect.top;
            
            e.preventDefault();
            e.stopPropagation();
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            e.preventDefault();
            
            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;
            
            let newX = initialX + deltaX;
            let newY = initialY + deltaY;
            
            // Keep at least 50px visible on screen
            const panelWidth = element.offsetWidth;
            const maxX = window.innerWidth - 50;
            const maxY = window.innerHeight - 50;
            
            newX = Math.max(-panelWidth + 50, Math.min(newX, maxX));
            newY = Math.max(0, Math.min(newY, maxY));
            
            element.style.left = newX + 'px';
            element.style.top = newY + 'px';
        });
        
        document.addEventListener('mouseup', () => {
            isDragging = false;
        });
    }
    
    makeResizable(element) {
        const resizeHandle = document.createElement('div');
        resizeHandle.className = 'document-resize-handle';
        resizeHandle.innerHTML = '⇲';
        element.appendChild(resizeHandle);
        
        let isResizing = false;
        let startX, startY, startWidth, startHeight;
        
        resizeHandle.addEventListener('mousedown', (e) => {
            isResizing = true;
            startX = e.clientX;
            startY = e.clientY;
            startWidth = element.offsetWidth;
            startHeight = element.offsetHeight;
            e.preventDefault();
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!isResizing) return;
            
            const newWidth = startWidth + (e.clientX - startX);
            const newHeight = startHeight + (e.clientY - startY);
            
            element.style.width = Math.max(300, newWidth) + 'px';
            element.style.height = Math.max(200, newHeight) + 'px';
        });
        
        document.addEventListener('mouseup', () => {
            isResizing = false;
        });
    }
    
    updateActiveList() {
        // Clean up removed documents from internal tracking
        this.activeDocuments = this.activeDocuments.filter(doc => 
            document.body.contains(doc.element)
        );
        
        // Ensure current index is valid
        if (this.currentDocIndex >= this.activeDocuments.length) {
            this.currentDocIndex = Math.max(0, this.activeDocuments.length - 1);
        }
        
        // Update counter if element exists (may have been removed)
        if (this.activeCount) {
            this.activeCount.textContent = this.activeDocuments.length;
        }
        
        // Note: UI list removed - documents are now managed via Active Displays in Control Panel
    }
    
    hideAllDocuments() {
        const count = this.activeDocuments.length;
        // Remove all documents and their Active Display items
        this.activeDocuments.forEach(doc => {
            // Remove from Active Displays
            if (doc.element && doc.element.dataset.activeItemId) {
                const itemId = parseInt(doc.element.dataset.activeItemId);
                if (window.streamingStudio && window.streamingStudio.uiManager) {
                    window.streamingStudio.uiManager.removeActiveItem(itemId);
                }
            }
            doc.element.remove();
        });
        this.activeDocuments = [];
        this.updateActiveList();
        
        // Show toast notification
        if (count > 0 && window.streamingStudio && window.streamingStudio.uiManager) {
            window.streamingStudio.uiManager.showToast(`📄 ${count} document(s) closed`, 'info', 1500);
        }
    }
    
    navigatePrevious() {
        if (this.activeDocuments.length === 0) return;
        
        this.currentDocIndex = (this.currentDocIndex - 1 + this.activeDocuments.length) % this.activeDocuments.length;
        this.focusDocument(this.currentDocIndex);
        this.updateNavigationUI();
    }
    
    navigateNext() {
        if (this.activeDocuments.length === 0) return;
        
        this.currentDocIndex = (this.currentDocIndex + 1) % this.activeDocuments.length;
        this.focusDocument(this.currentDocIndex);
        this.updateNavigationUI();
    }
    
    focusDocument(index) {
        // Bring document to front and highlight it
        this.activeDocuments.forEach((doc, i) => {
            if (i === index) {
                doc.element.style.zIndex = '10000';
                doc.element.style.boxShadow = '0 0 30px rgba(100, 181, 246, 0.8)';
            } else {
                doc.element.style.zIndex = '9000';
                doc.element.style.boxShadow = '0 10px 40px rgba(0, 0, 0, 0.4)';
            }
        });
        
        // Scroll to document in list
        const listItem = document.querySelector(`.doc-active-item[data-id="${this.activeDocuments[index].id}"]`);
        if (listItem) {
            listItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }
    
    updateNavigationUI() {
        // Navigation UI has been removed - documents are managed via Active Displays
        // This method is kept for compatibility but does nothing
    }
    
    exportSettings() {
        const settings = {
            documents: this.activeDocuments.map(doc => ({
                id: doc.id,
                url: doc.url,
                position: doc.element.style.cssText
            })),
            timestamp: new Date().toISOString()
        };
        
        const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `document-reader-settings-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        console.log('💾 Settings exported:', settings);
    }
    
    showPanel() {
        this.container.style.display = 'flex';
        this.container.classList.add('active');
    }
    
    hidePanel() {
        this.container.style.display = 'none';
        this.container.classList.remove('active');
    }
    
    togglePanel() {
        const isVisible = this.container.style.display !== 'none' && this.container.classList.contains('active');
        if (isVisible) {
            this.hidePanel();
        } else {
            this.showPanel();
        }
    }
    
    toggleCollapse() {
        if (!this.panel) return;
        
        const isCollapsed = this.panel.classList.contains('collapsed');
        const collapseBtn = document.getElementById('docPanelCollapse');
        
        if (isCollapsed) {
            // Expand: Show full panel
            this.panel.classList.remove('collapsed');
            if (collapseBtn) {
                collapseBtn.textContent = '−';
                collapseBtn.title = 'Collapse';
            }
        } else {
            // Collapse: Hide content but keep header visible
            this.panel.classList.add('collapsed');
            if (collapseBtn) {
                collapseBtn.textContent = '+';
                collapseBtn.title = 'Expand';
            }
        }
    }
}

// Auto-initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.documentReaderManager = new DocumentReaderManager();
    });
} else {
    window.documentReaderManager = new DocumentReaderManager();
}
