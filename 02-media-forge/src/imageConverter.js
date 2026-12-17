// CAD-AI Protection Suite - Image Converter Module

const imageConverterState = {
        defaultQuality: 1.0,
        maxDimension: 4000,
        defaultWidth: 1024,
        defaultHeight: 1024,
        defaultBackground: 'transparent',
        preserveAspectRatio: true
};

document.addEventListener('DOMContentLoaded', () => {
    initImageConverterUI();
});

function initImageConverterUI() {
    // Remove the resize container injection - now handled in fileHandler.js
    // Just setup the preserved aspect ratio state if needed
    if (document.getElementById('preserveAspect')) {
        document.getElementById('preserveAspect').checked = imageConverterState.preserveAspectRatio;
        document.getElementById('preserveAspect').addEventListener('change', e => {
            imageConverterState.preserveAspectRatio = e.target.checked;
        });
    }
}

/* SVG to PNG conversion method */
async function convertSvgToPng(svgDataUrl, width, height) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            // Calculate dimensions preserving aspect ratio if needed
            let finalWidth = width || imageConverterState.defaultWidth;
            let finalHeight = height || imageConverterState.defaultHeight;
            
            if (imageConverterState.preserveAspectRatio && (width || height)) {
                const aspectRatio = img.width / img.height;
                
                if (width && !height) {
                    finalHeight = Math.round(width / aspectRatio);
                } else if (height && !width) {
                    finalWidth = Math.round(height * aspectRatio);
                }
            }
            
            // Ensure we don't exceed max dimensions
            finalWidth = Math.min(finalWidth, imageConverterState.maxDimension);
            finalHeight = Math.min(finalHeight, imageConverterState.maxDimension);
            
            // Create canvas and draw image
            const canvas = document.createElement('canvas');
            canvas.width = finalWidth;
            canvas.height = finalHeight;
            
            const ctx = canvas.getContext('2d');
            
            // Handle background if configured
            if (imageConverterState.defaultBackground !== 'transparent') {
                ctx.fillStyle = imageConverterState.defaultBackground;
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
            
            // Draw the image
            ctx.drawImage(img, 0, 0, finalWidth, finalHeight);
            
            // Convert to PNG
            const pngDataUrl = canvas.toDataURL('image/png', imageConverterState.defaultQuality);
            resolve(pngDataUrl);
        };
        
        img.onerror = () => reject(new Error('Failed to load SVG for conversion'));
        img.src = svgDataUrl;
    });
}

function getResizeOptions() {
    return {
        enableResize: document.getElementById('enableResize').checked,
        width: parseInt(document.getElementById('resizeWidth').value) || null,
        height: parseInt(document.getElementById('resizeHeight').value) || null,
        preserveAspectRatio: imageConverterState.preserveAspectRatio
    };
}

// Export functions for use in main script
window.imageConverter = {
    convertSvgToPng,
    getResizeOptions,
    getState: () => imageConverterState
};