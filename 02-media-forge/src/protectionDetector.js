// CAD-AI Protection Suite - Protection Detection Module
// Detects existing protection markers in uploaded files

const protectionDetectorState = {
    detectionResults: new Map(), // fileId -> detection results
    svgMetadataNamespace: "https://cad-ai-support.com/ns/metadata/",
    svgWatermarkGroupId: 'cadai-watermark-group',
    svgMetadataId: 'cadai-metadata'
};

/**
 * Analyze a file for existing protection markers
 * @param {File} file - The file to analyze
 * @param {string} fileId - Unique file identifier
 * @returns {Promise<Object>} Detection results
 */
async function detectProtection(file, fileId) {
    const result = {
        fileId: fileId,
        fileName: file.name,
        fileType: file.type,
        hasMetadata: false,
        hasWatermark: false,
        hasHash: false,
        hasScript: false,
        metadataFields: [],
        watermarkType: null,
        watermarkDetails: null,
        hashValue: null,
        scriptContent: null,
        detectionTimestamp: new Date().toISOString()
    };

    try {
        if (file.type === 'image/svg+xml' || file.name.endsWith('.svg')) {
            await detectSVGProtection(file, result);
        } else if (file.type.startsWith('image/')) {
            await detectRasterProtection(file, result);
        }

        // Store results
        protectionDetectorState.detectionResults.set(fileId, result);

        console.log(`🔍 Protection detection for ${file.name}:`, result);
        return result;
    } catch (error) {
        console.error(`Error detecting protection for ${file.name}:`, error);
        result.error = error.message;
        return result;
    }
}

/**
 * Detect protection in SVG files
 */
async function detectSVGProtection(file, result) {
    const text = await file.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(text, 'image/svg+xml');

    if (doc.documentElement.nodeName === 'parsererror') {
        throw new Error('Invalid SVG file');
    }

    const svg = doc.documentElement;

    // Check for metadata
    const metadataElement = svg.querySelector(`metadata#${protectionDetectorState.svgMetadataId}`);
    if (metadataElement) {
        result.hasMetadata = true;

        // Extract metadata fields
        const fields = metadataElement.querySelectorAll('*');
        fields.forEach(field => {
            if (field.textContent && field.textContent.trim()) {
                result.metadataFields.push({
                    tag: field.tagName,
                    value: field.textContent.trim()
                });
            }
        });
    }

    // Check for custom metadata namespace
    const customMetadata = svg.querySelectorAll(`[*|*]`);
    customMetadata.forEach(el => {
        Array.from(el.attributes).forEach(attr => {
            if (attr.namespaceURI === protectionDetectorState.svgMetadataNamespace) {
                result.hasMetadata = true;
                result.metadataFields.push({
                    tag: attr.localName,
                    value: attr.value
                });
            }
        });
    });

    // Check for watermark group
    const watermarkGroup = svg.querySelector(`#${protectionDetectorState.svgWatermarkGroupId}`);
    if (watermarkGroup) {
        result.hasWatermark = true;

        // Determine watermark type
        const textElement = watermarkGroup.querySelector('text');
        const imageElement = watermarkGroup.querySelector('image');

        if (textElement) {
            result.watermarkType = 'text';
            result.watermarkDetails = {
                content: textElement.textContent,
                opacity: watermarkGroup.getAttribute('opacity'),
                position: {
                    x: watermarkGroup.getAttribute('transform') || watermarkGroup.getAttribute('x'),
                    y: watermarkGroup.getAttribute('y')
                }
            };
        } else if (imageElement) {
            result.watermarkType = 'image';
            result.watermarkDetails = {
                href: imageElement.getAttribute('href') ? 'embedded' : 'none',
                opacity: watermarkGroup.getAttribute('opacity'),
                width: imageElement.getAttribute('width'),
                height: imageElement.getAttribute('height')
            };
        }
    }

    // Check for hash in metadata
    if (metadataElement) {
        const hashElement = metadataElement.querySelector('hash, [*|hash]');
        if (hashElement) {
            result.hasHash = true;
            result.hashValue = hashElement.textContent.trim();
        }
    }

    // Check for protection script
    const scripts = svg.querySelectorAll('script');
    scripts.forEach(script => {
        if (script.textContent.includes('Protected by CAD-AI') ||
            script.textContent.includes('CAD-AI Protection')) {
            result.hasScript = true;
            result.scriptContent = script.textContent.substring(0, 100) + '...';
        }
    });

    // Visual watermark detection (heuristic)
    if (!result.hasWatermark) {
        const allText = svg.querySelectorAll('text');
        allText.forEach(textEl => {
            const content = textEl.textContent.toLowerCase();
            if (content.includes('protected') ||
                content.includes('copyright') ||
                content.includes('©') ||
                content.includes('watermark')) {
                result.hasWatermark = true;
                result.watermarkType = 'text-unidentified';
                result.watermarkDetails = {
                    content: textEl.textContent,
                    note: 'Detected by content analysis'
                };
            }
        });
    }
}

/**
 * Detect protection in raster images (PNG, JPG, etc.)
 * Note: This requires server-side support for full metadata detection
 */
async function detectRasterProtection(file, result) {
    // For client-side detection, we can only do visual analysis
    const imageUrl = await readFileAsDataURL(file);

    // Check if watermark detection is available
    if (window.analyzeImageForWatermark) {
        const watermarkResult = await window.analyzeImageForWatermark(imageUrl);
        if (watermarkResult.detected) {
            result.hasWatermark = true;
            result.watermarkType = 'visual';
            result.watermarkDetails = watermarkResult;
        }
    }

    // Note: Full metadata and hash detection for raster images requires server-side processing
    result.requiresServerDetection = true;
    result.note = 'Client-side detection limited for raster images. Use server endpoint for full detection.';
}

/**
 * Get detection results for a file
 */
function getDetectionResults(fileId) {
    return protectionDetectorState.detectionResults.get(fileId);
}

/**
 * Generate protection status symbols
 */
function getProtectionStatusSymbols(detectionResult) {
    if (!detectionResult) return '';

    const symbols = [];
    symbols.push(detectionResult.hasMetadata ? 'M✅' : 'M❌');
    symbols.push(detectionResult.hasWatermark ? 'W✅' : 'W❌');
    symbols.push(detectionResult.hasHash ? 'H✅' : 'H❌');
    symbols.push(detectionResult.hasScript ? 'S✅' : 'S❌');

    return symbols.join(' ');
}

/**
 * Generate detailed protection report
 */
function generateProtectionReport(detectionResult) {
    if (!detectionResult) return 'No detection results available';

    let report = `Protection Analysis Report\n`;
    report += `File: ${detectionResult.fileName}\n`;
    report += `Type: ${detectionResult.fileType}\n`;
    report += `Analyzed: ${new Date(detectionResult.detectionTimestamp).toLocaleString()}\n\n`;

    report += `Protection Features:\n`;
    report += `├─ Metadata: ${detectionResult.hasMetadata ? '✅ Detected' : '❌ Not found'}\n`;
    if (detectionResult.metadataFields.length > 0) {
        report += `│  └─ Fields: ${detectionResult.metadataFields.length}\n`;
        detectionResult.metadataFields.slice(0, 5).forEach(field => {
            report += `│     • ${field.tag}: ${field.value.substring(0, 50)}\n`;
        });
    }

    report += `├─ Watermark: ${detectionResult.hasWatermark ? '✅ Detected' : '❌ Not found'}\n`;
    if (detectionResult.watermarkType) {
        report += `│  └─ Type: ${detectionResult.watermarkType}\n`;
    }

    report += `├─ Hash: ${detectionResult.hasHash ? '✅ Detected' : '❌ Not found'}\n`;
    if (detectionResult.hashValue) {
        report += `│  └─ Value: ${detectionResult.hashValue.substring(0, 20)}...\n`;
    }

    report += `└─ Script Protection: ${detectionResult.hasScript ? '✅ Detected' : '❌ Not found'}\n`;

    if (detectionResult.requiresServerDetection) {
        report += `\nNote: ${detectionResult.note}\n`;
    }

    return report;
}

/**
 * Helper function to read file as data URL
 */
function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

// Export functions
window.protectionDetector = {
    detectProtection,
    getDetectionResults,
    getProtectionStatusSymbols,
    generateProtectionReport,
    state: protectionDetectorState
};

console.log('🔍 Protection Detector module loaded');
