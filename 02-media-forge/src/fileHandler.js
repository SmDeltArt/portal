// CAD-AI Protection Suite - File Handler Module

const fileHandlerState = {
        defaultRenamePattern: 'YYMMDD-*',
        dateFormats: {
        YYMMDD: date => `${date.getFullYear().toString().substr(2)}${(date.getMonth()+1).toString().padStart(2, '0')}${date.getDate().toString().padStart(2, '0')}`,
        DDMMYY: date => `${date.getDate().toString().padStart(2, '0')}${(date.getMonth()+1).toString().padStart(2, '0')}${date.getFullYear().toString().substr(2)}`,
        MMDDYY: date => `${(date.getMonth()+1).toString().padStart(2, '0')}${date.getDate().toString().padStart(2, '0')}${date.getFullYear().toString().substr(2)}`,
        YYYYMMDD: date => `${date.getFullYear()}${(date.getMonth()+1).toString().padStart(2, '0')}${date.getDate().toString().padStart(2, '0')}`,
    },
        separator: '-'
};

const triangleRotationDuration = 300;
const defaultCollapsedState = true;
const defaultDateModificationEnabled = false;
const timestampBuffer = 1100;

document.addEventListener('DOMContentLoaded', () => {
    // No longer call initFileHandlerUI directly here, let script.js handle it after elements are injected.
});

function injectFileHandlerUI() {
    const fileOptionsContainer = document.querySelector('.file-options');
    if (!fileOptionsContainer) {
        console.error("File options container not found for injecting file handler UI.");
        return;
    }

    // Check if already injected
    if (document.getElementById('fileHandlingOptions')) return;

    const handlerDiv = document.createElement('div');
    handlerDiv.id = 'fileHandlingOptions';
    handlerDiv.className = '';
    handlerDiv.innerHTML = `
        <div class="collapsible-section">
            <div class="collapsible-header" data-target="fileHandlingContent">
                <svg class="collapse-triangle" width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <polygon points="12,4 20,18 4,18" fill="currentColor"/>
                </svg>
                <h3>File Handling Options</h3>
            </div>
            <div class="collapsible-content ${defaultCollapsedState ? 'collapsed' : ''}" id="fileHandlingContent">
                <div class="option-row">
                    <label for="renameFiles">Rename Files:</label>
                    <input type="checkbox" id="renameFiles">
                </div>
                <div class="option-row">
                    <label for="renamePattern">Rename Pattern:</label>
                    <input type="text" id="renamePattern" placeholder="e.g., YYYYMMDD-*, prefix-*-suffix" disabled="">
                </div>
                <div class="pattern-help">Use YYYY, MM, DD, HH, mm, ss, or * for original name.</div>
                <div class="option-row">
                    <label for="modifyDates">Modify Date:</label>
                    <input type="checkbox" id="modifyDates">
                </div>
                <div class="option-row">
                    <label for="fileDate">Set Date:</label>
                    <input type="date" id="fileDate">
                </div>
            </div>
        </div>

        <div class="collapsible-section">
            <div class="collapsible-header" data-target="exportPngContent">
                <svg class="collapse-triangle" width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <polygon points="12,4 20,18 4,18" fill="currentColor"/>
                </svg>
                <h3>Export as PNG Options</h3>
            </div>
            <div class="collapsible-content ${defaultCollapsedState ? 'collapsed' : ''}" id="exportPngContent">
                <div class="option-row">
                    <label for="enableResize">Export as PNG:</label>
                    <input type="checkbox" id="enableResize">
                    <input type="number" id="resizeWidth" placeholder="Width" min="10" max="4000">
                    <span>×</span>
                    <input type="number" id="resizeHeight" placeholder="Height" min="10" max="4000">
                    <label for="preserveAspect">
                        <input type="checkbox" id="preserveAspect" checked>
                        Preserve aspect ratio
                    </label>
                </div>
            </div>
        </div>
    `;
    fileOptionsContainer.appendChild(handlerDiv);

    // Setup collapsible functionality
    setupCollapsibleSections();

    // Now that elements are injected, initialize their state and listeners
    initFileHandlerUIState();
}

function setupCollapsibleSections() {
    const headers = document.querySelectorAll('.collapsible-header');
    
    headers.forEach(header => {
        // @tweakable remove any existing listeners to prevent duplicates
        header.removeEventListener('click', header._clickHandler);
        
        const clickHandler = () => {
            const targetId = header.dataset.target;
            const content = document.getElementById(targetId);
            const triangle = header.querySelector('.collapse-triangle');
            
            if (content && triangle) {
                const isCollapsed = content.classList.contains('collapsed');
                
                if (isCollapsed) {
                    // @tweakable expand animation
                    content.classList.remove('collapsed');
                    triangle.style.transform = 'rotate(180deg)';
                    
                    // Add accessibility attributes
                    header.setAttribute('aria-expanded', 'true');
                    content.setAttribute('aria-hidden', 'false');
                } else {
                    // @tweakable collapse animation
                    content.classList.add('collapsed');
                    triangle.style.transform = 'rotate(0deg)';
                    
                    // Add accessibility attributes
                    header.setAttribute('aria-expanded', 'false');
                    content.setAttribute('aria-hidden', 'true');
                }
            }
        };
        
        // Store reference for cleanup
        header._clickHandler = clickHandler;
        header.addEventListener('click', clickHandler);
        
        // @tweakable set initial triangle state and accessibility attributes
        const targetId = header.dataset.target;
        const content = document.getElementById(targetId);
        const triangle = header.querySelector('.collapse-triangle');
        
        if (content && triangle) {
            const isCollapsed = content.classList.contains('collapsed');
            triangle.style.transform = isCollapsed ? 'rotate(0deg)' : 'rotate(180deg)';
            
            // Set initial accessibility attributes
            header.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
            header.setAttribute('aria-controls', targetId);
            content.setAttribute('aria-hidden', isCollapsed ? 'true' : 'false');
        }
    });
}

function initFileHandlerUIState() {
    // Initialize rename pattern with default value
    const renamePatternInput = document.getElementById('renamePattern');
    if(renamePatternInput) {
        renamePatternInput.value = fileHandlerState.defaultRenamePattern;
    } else {
        console.warn("Rename pattern input not found during init.");
    }

    // Set today's date as default
    const fileDateInput = document.getElementById('fileDate');
    if(fileDateInput) {
        try {
            // Ensure the input is not disabled before setting the value
            if (!fileDateInput.disabled) {
                fileDateInput.valueAsDate = new Date();
            }
        } catch (e) {
            console.warn("Could not set default date for fileDate input:", e);
        }
    } else {
        console.warn("File date input not found during init.");
    }

    // Get the main application state
    const mainState = window.getStateForFileHandler ? window.getStateForFileHandler() : null;
    if (!mainState) {
        console.error("Could not get main application state in fileHandler.");
        return; // Stop if state is not available
    }

    // Add listeners (moved from setupEventListeners in script.js for encapsulation)
    const renameFilesEl = document.getElementById('renameFiles');
    if(renameFilesEl) renameFilesEl.addEventListener('change', (e) => {
        if (mainState.config && mainState.config.fileHandling) {
            mainState.config.fileHandling.renameFiles = e.target.checked;
        }
        // Optionally disable/enable pattern input based on checkbox
        const patternInput = document.getElementById('renamePattern');
        if (patternInput) patternInput.disabled = !e.target.checked;
    });

    const renamePatternEl = document.getElementById('renamePattern');
    if(renamePatternEl) {
        renamePatternEl.addEventListener('change', (e) => {
            if (mainState.config && mainState.config.fileHandling) {
                mainState.config.fileHandling.renamePattern = e.target.value;
            }
        });
        // Initial disable state based on renameFiles checkbox
        renamePatternEl.disabled = !(renameFilesEl?.checked);
    }

    const modifyDatesEl = document.getElementById('modifyDates');
    if(modifyDatesEl) {
        modifyDatesEl.checked = defaultDateModificationEnabled;
        modifyDatesEl.addEventListener('change', (e) => {
            if (mainState.config && mainState.config.fileHandling) {
                mainState.config.fileHandling.modifyDates = e.target.checked;
            }
            const dateInput = document.getElementById('fileDate');
            if (dateInput) dateInput.disabled = !e.target.checked;
        });
    }

    const fileDateEl = document.getElementById('fileDate');
    if(fileDateEl) {
        try {
            fileDateEl.valueAsDate = new Date();
            fileDateEl.addEventListener('change', (e) => {
                if (mainState.config && mainState.config.fileHandling) {
                    mainState.config.fileHandling.fileDate = e.target.valueAsDate || new Date();
                }
             });
            fileDateEl.disabled = !(modifyDatesEl?.checked);
        } catch (e) {
            console.warn("Could not set default date for fileDate input:", e);
        }
    } else {
        console.warn("File date input not found during init.");
    }

    // Setup resize/export PNG options
    const enableResizeEl = document.getElementById('enableResize');
    const resizeWidthEl = document.getElementById('resizeWidth');
    const resizeHeightEl = document.getElementById('resizeHeight');
    const preserveAspectEl = document.getElementById('preserveAspect');

    if (enableResizeEl) {
        enableResizeEl.addEventListener('change', (e) => {
            const isEnabled = e.target.checked;
            if (resizeWidthEl) resizeWidthEl.disabled = !isEnabled;
            if (resizeHeightEl) resizeHeightEl.disabled = !isEnabled;
            if (preserveAspectEl) preserveAspectEl.disabled = !isEnabled;
        });
        // Initial state
        if (resizeWidthEl) resizeWidthEl.disabled = !enableResizeEl.checked;
        if (resizeHeightEl) resizeHeightEl.disabled = !enableResizeEl.checked;
        if (preserveAspectEl) preserveAspectEl.disabled = !enableResizeEl.checked;
    }

    if (preserveAspectEl && window.imageConverter) {
        preserveAspectEl.addEventListener('change', (e) => {
            window.imageConverter.getState().preserveAspectRatio = e.target.checked;
        });
    }
}

/* file renaming algorithm */
function generateNewFilename(originalName, pattern, useDate = false, customDate = null) {
    const fileHandlingOptions = window.fileHandler.getFileHandlingOptions(); // Get current options
    const renameActive = fileHandlingOptions.renameFiles;
    const currentPattern = fileHandlingOptions.renamePattern || fileHandlerState.defaultRenamePattern; // Use current pattern from UI
    const dateToUse = fileHandlingOptions.modifyDates ? (fileHandlingOptions.fileDate || new Date()) : new Date(); // Use UI date if modify enabled

    // If renaming is not active, return original name
    if (!renameActive) {
        return originalName;
    }

    // If no pattern or pattern is just *, return original name
    if (!currentPattern || currentPattern.trim() === '*') {
        return originalName;
    }

    const nameParts = originalName.split('.');
    const extension = nameParts.length > 1 ? nameParts.pop() : '';
    const baseName = nameParts.join('.');

    let newPattern = currentPattern;

    // Replace date/time components
    const replacements = {
        YYYY: dateToUse.getFullYear(),
        YY: dateToUse.getFullYear().toString().slice(-2),
        MM: (dateToUse.getMonth() + 1).toString().padStart(2, '0'),
        DD: dateToUse.getDate().toString().padStart(2, '0'),
        HH: dateToUse.getHours().toString().padStart(2, '0'),
        mm: dateToUse.getMinutes().toString().padStart(2, '0'),
        ss: dateToUse.getSeconds().toString().padStart(2, '0'),
    };

    // Iterate and replace tokens
    for (const token in replacements) {
        // Use a regex to replace all occurrences of the token
        // Ensure it doesn't accidentally replace parts of other tokens (e.g., YY in YYYY)
        // By replacing longer tokens first or using lookarounds (complex)
        // Simpler approach: Replace YYYY first, then YY, etc.
        // Improved: Use RegExp with global flag
        newPattern = newPattern.replace(new RegExp(token, 'g'), replacements[token]);
    }

    // Replace * with original filename base AFTER date replacements
    newPattern = newPattern.replace(/\*/g, baseName);

    // Basic sanitization - remove potentially problematic characters for filenames
    let sanitizedBase = newPattern.replace(/[/\\?%*:|"<>]/g, '_');

    // Prevent empty filenames
    if (!sanitizedBase.trim()) {
         sanitizedBase = baseName; // Fallback to original base if pattern results in empty
    }

    return extension ? `${sanitizedBase}.${extension}` : sanitizedBase;
}

function getFileHandlingOptions() {
    const renameFilesInput = document.getElementById('renameFiles');
    const renamePatternInput = document.getElementById('renamePattern');
    const modifyDatesInput = document.getElementById('modifyDates');
    const fileDateInput = document.getElementById('fileDate');

    return {
        renameFiles: renameFilesInput ? renameFilesInput.checked : false,
        renamePattern: renamePatternInput ? renamePatternInput.value : fileHandlerState.defaultRenamePattern,
        modifyDates: modifyDatesInput ? modifyDatesInput.checked : false,
        fileDate: fileDateInput ? (fileDateInput.valueAsDate || new Date()) : new Date()
    };
}

function getTargetFileDate() {
    const fileHandlingOptions = getFileHandlingOptions();
    if (fileHandlingOptions.modifyDates && fileHandlingOptions.fileDate) {
        return fileHandlingOptions.fileDate;
    }
    return null;
}

function getTargetFileTimestamp() {
    const targetDate = getTargetFileDate();
    if (targetDate) {
        return targetDate.getTime() + timestampBuffer;
    }
    return Date.now();
}

function createFileWithCustomDate(content, filename, options = {}) {
    const targetTimestamp = getTargetFileTimestamp();
    const shouldModifyDate = getFileHandlingOptions().modifyDates;
    
    if (shouldModifyDate) {
        return new File([content], filename, {
            type: options.type || 'application/octet-stream',
            lastModified: targetTimestamp,
            ...options
        });
    } else {
        return new File([content], filename, options);
    }
}

// Export functions for use in main script
window.fileHandler = {
    getFileHandlingOptions,
    generateNewFilename,
    getState: () => fileHandlerState,
    injectFileHandlerUI, // Expose inject function
    initFileHandlerUIState // Expose state/listener setup
};