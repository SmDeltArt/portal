// Watermark Handler
const watermarkState = {
        defaultOpacity: 50,
        /* @tweakable The default scale of the watermark image relative to the source image dimensions. */
        defaultScale: 0.25,
        maxSize: 800,
        minScale: 0.05,
        maxScale: 1.0,
        scaleStep: 0.01,
        edgePadding: 21,
        textWatermarkFontSizeFactor: 0.03,
        minTextWatermarkFontSize: 14,
        textWatermarkFont: 'Arial',
        textWatermarkFillColor: 'white',
        textWatermarkStrokeColor: 'black',
        textWatermarkStrokeWidth: 1,
    watermarkImage: null,
    watermarkType: 'text',
    currentScale: 0.25,
        previewBackgroundImage: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MDAiIGhlaWdodD0iMzAwIiB2aWV3Qm94PSIwIDAgNDAwIDMwMCI+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0iIzY2NiIvPjx0ZXh0IHg9IjUwJSIgeT0iNTAlIiBmb250LXNpemU9IjMwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBkb21pbmFudC1iYXNlbGluZT0iY2VudHJhbCIgZmlsbD0iI2RkZCI+UHJldmlldyBCYWNrZ3JvdW5kPC90ZXh0Pjwvc3ZnPg=='
};

document.addEventListener('DOMContentLoaded', () => {
    initWatermarkUI();
});

function initWatermarkUI() {
    const watermarkTypeSelector = document.getElementById('watermarkType');
    if (watermarkTypeSelector) {
        watermarkTypeSelector.addEventListener('change', () => {
            watermarkState.watermarkType = watermarkTypeSelector.value;
            toggleWatermarkUI();
            updateWatermarkPreview();
            updateWatermarkConfig();
        });
    }

    const uploadWatermarkBtn = document.getElementById('uploadWatermarkImage');
    const watermarkImageInput = document.getElementById('watermarkImageInput');
    if (uploadWatermarkBtn && watermarkImageInput) {
        uploadWatermarkBtn.addEventListener('click', (e) => {
            e.preventDefault(); // Prevent any form submission behavior
            watermarkImageInput.click();
        });

        watermarkImageInput.addEventListener('change', () => {
            if (watermarkImageInput.files.length > 0) {
                loadWatermarkImage(watermarkImageInput.files[0]);
            }
        });
    }

    let sizeSliderRow = document.querySelector('.watermark-size-row');
    if (!sizeSliderRow) {
        const watermarkTableRow = document.createElement('tr');
        watermarkTableRow.className = 'watermark-size-row';
        watermarkTableRow.innerHTML = `
            <td>Watermark Size</td>
            <td>
                 <input type="range" id="watermarkSize"
                 min="${watermarkState.minScale * 100}"
                 max="${watermarkState.maxScale * 100}"
                 step="${watermarkState.scaleStep * 100}"
                 value="${watermarkState.currentScale * 100}">
                <span id="watermarkSizeValue">${Math.round(watermarkState.currentScale * 100)}%</span>
            </td>
        `;

        const opacityRow = document.getElementById('watermarkOpacity')?.closest('tr');
        if (opacityRow && opacityRow.parentNode) {
            opacityRow.parentNode.insertBefore(watermarkTableRow, opacityRow.nextSibling);
            sizeSliderRow = watermarkTableRow;
        } else {
            console.warn("Could not find watermark opacity row to insert size slider.");
        }
    }

    const sizeSlider = document.getElementById('watermarkSize');
    const sizeValue = document.getElementById('watermarkSizeValue');

    if(sizeSlider && sizeValue) {
        sizeSlider.value = watermarkState.currentScale * 100;
        sizeValue.textContent = `${Math.round(watermarkState.currentScale * 100)}%`;

        sizeSlider.addEventListener('input', (e) => {
            const scaleValue = parseInt(e.target.value) / 100;
            watermarkState.currentScale = scaleValue;
            sizeValue.textContent = `${e.target.value}%`;
            updateWatermarkPreview();
        });

        // Add a 'change' listener to sync final value to main config
        sizeSlider.addEventListener('change', () => {
            updateWatermarkConfig();
        });
    }

    // Add listeners to other inputs to ensure live updates and config sync
    document.getElementById('watermarkText')?.addEventListener('input', () => {
        updateWatermarkPreview();
        updateWatermarkConfig();
    });
    document.getElementById('watermarkOpacity')?.addEventListener('input', () => {
        updateWatermarkPreview();
        updateWatermarkConfig();
    });
    document.getElementById('watermarkPosition')?.addEventListener('change', () => {
        updateWatermarkPreview();
        updateWatermarkConfig();
    });


    toggleWatermarkUI();

    setupWatermarkPreview();
}

function setupWatermarkPreview() {
    const imageRow = document.querySelector('.watermark-image-row');
    if (!imageRow) return;

    let previewRow = document.querySelector('.watermark-preview-row');
    if (!previewRow) {
        previewRow = document.createElement('tr');
        previewRow.className = 'watermark-preview-row';
        previewRow.innerHTML = `
            <td>Watermark Preview</td>
            <td>
                <div id="watermarkPreviewContainer" class="watermark-preview-container">
                    <div class="preview-instruction">Configure watermark to see preview</div>
                    <div class="preview-canvas-container" style="display: none;">
                        <canvas id="watermarkPreviewCanvas"></canvas>
                    </div>
                </div>
            </td>
        `;

        const sizeRow = document.querySelector('.watermark-size-row');
        const insertAfter = sizeRow || imageRow;
        if (insertAfter.parentNode) {
            insertAfter.parentNode.insertBefore(previewRow, insertAfter.nextSibling);
        }

        // Styles are now in main CSS, no need to add here.
    }
}

async function updateWatermarkPreview() {
    const previewContainer = document.getElementById('watermarkPreviewContainer');
    const canvasContainer = previewContainer?.querySelector('.preview-canvas-container');
    const instruction = previewContainer?.querySelector('.preview-instruction');
    const canvas = document.getElementById('watermarkPreviewCanvas');

    if (!canvas || !canvasContainer || !instruction) {
        // console.warn("Watermark preview elements not found."); // Less noisy
        return;
    }

    const watermarkType = document.getElementById('watermarkType').value;
    const watermarkText = document.getElementById('watermarkText').value;
    const watermarkImageData = watermarkState.watermarkImage?.data;
    const position = document.getElementById('watermarkPosition').value;
    const opacity = document.getElementById('watermarkOpacity').value;
    const scale = watermarkState.currentScale;

    canvasContainer.style.display = 'none';
    instruction.style.display = 'block';

    const canPreview = (watermarkType === 'image' && watermarkImageData) || (watermarkType === 'text' && watermarkText);
    if (!canPreview) {
        instruction.textContent = "Configure watermark options to see preview";
        return;
    }

    const sampleImg = new Image();
    sampleImg.onload = async () => {
        const ctx = canvas.getContext('2d');
        canvas.width = sampleImg.width;
        canvas.height = sampleImg.height;

        ctx.drawImage(sampleImg, 0, 0, canvas.width, canvas.height);

        if (watermarkType === 'image' && watermarkImageData) {
            try {
                const watermarkImg = await loadImage(watermarkImageData);
                const watermarkWidth = watermarkImg.width * scale;
                const watermarkHeight = watermarkImg.height * scale;
                const pos = calculateWatermarkPosition(position, canvas.width, canvas.height, watermarkWidth, watermarkHeight);
                ctx.globalAlpha = opacity / 100;
                ctx.drawImage(watermarkImg, pos.x, pos.y, watermarkWidth, watermarkHeight);
            } catch (error) {
                console.error("Error loading watermark image for preview:", error);
                instruction.textContent = "Error loading watermark image.";
                instruction.style.display = 'block';
                return;
            }
        } else if (watermarkType === 'text' && watermarkText) {
            const fontSize = Math.max(watermarkState.minTextWatermarkFontSize, Math.floor(canvas.height * watermarkState.textWatermarkFontSizeFactor));
            ctx.font = `${fontSize}px ${watermarkState.textWatermarkFont}`;
            ctx.fillStyle = watermarkState.textWatermarkFillColor;
            ctx.strokeStyle = watermarkState.textWatermarkStrokeColor;
            ctx.lineWidth = watermarkState.textWatermarkStrokeWidth;
            ctx.globalAlpha = opacity / 100;
            ctx.textBaseline = 'bottom';

            const metrics = ctx.measureText(watermarkText);
            const textWidth = metrics.width;
          
            const textHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent || fontSize * 1.2;

            const pos = calculateWatermarkPosition(position, canvas.width, canvas.height, textWidth, textHeight);

            if (ctx.lineWidth > 0 && ctx.strokeStyle !== 'transparent' && ctx.strokeStyle !== '') {
                ctx.strokeText(watermarkText, pos.x, pos.y + textHeight);
            }
            ctx.fillText(watermarkText, pos.x, pos.y + textHeight);

        }

        ctx.globalAlpha = 1.0;

        canvasContainer.style.display = 'block';
        instruction.style.display = 'none';
    };
    sampleImg.onerror = () => {
        console.error("Error loading sample background image for preview.");
        instruction.textContent = "Error loading preview background.";
        instruction.style.display = 'block';
    };

    sampleImg.src = watermarkState.previewBackgroundImage;
}

async function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = (err) => reject(new Error(`Failed to load image: ${err.type || 'Unknown error'}`));
        img.src = dataUrl;
    });
}

function loadWatermarkImage(file) {
    if (!file.type.match('image.*')) {
        alert('Please select an image file (PNG, JPG, SVG, etc.)');
        return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
        const imagePreview = document.getElementById('watermarkImagePreview');
        if (!imagePreview) return;

        const img = document.createElement('img');
        img.src = event.target.result;
        img.className = 'preview-img';

        watermarkState.watermarkImage = {
            data: event.target.result,
            filename: file.name,
            type: file.type
        };

        imagePreview.innerHTML = '';
        imagePreview.appendChild(img);

        const removeBtn = document.createElement('button');
        removeBtn.textContent = 'Remove';
        removeBtn.className = 'remove-watermark';
        removeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            removeWatermarkImage();
        });

        imagePreview.appendChild(removeBtn);

        document.getElementById('watermarkType').value = 'image';
        watermarkState.watermarkType = 'image';
        toggleWatermarkUI();

        document.getElementById('addWatermark').checked = true;
        document.getElementById('addWatermarkProtection').checked = true; // Sync other checkbox

        updateWatermarkConfig();

        updateWatermarkPreview();
    };
    reader.onerror = () => {
        alert("Error reading watermark image file.");
    };
    reader.readAsDataURL(file);
}

function removeWatermarkImage() {
    watermarkState.watermarkImage = null;
    const imagePreview = document.getElementById('watermarkImagePreview');
    if (imagePreview) imagePreview.innerHTML = '';
    const imageInput = document.getElementById('watermarkImageInput');
    if (imageInput) imageInput.value = '';

    // Revert to text type when image removed
    const typeSelector = document.getElementById('watermarkType');
     if (typeSelector) {
        typeSelector.value = 'text';
        watermarkState.watermarkType = 'text';
     }

    toggleWatermarkUI();
    updateWatermarkConfig();
    updateWatermarkPreview();
}

function updateWatermarkConfig() {
    const mainState = window.getStateForWatermark ? window.getStateForWatermark() : null;

    if (mainState && mainState.config && mainState.config.protection) {
        mainState.config.protection.watermarkType = document.getElementById('watermarkType')?.value || 'text';
        mainState.config.protection.watermarkImage = watermarkState.watermarkImage ? {...watermarkState.watermarkImage} : null;
        mainState.config.protection.watermarkOpacity = document.getElementById('watermarkOpacity')?.value || watermarkState.defaultOpacity;
        mainState.config.protection.watermarkScale = watermarkState.currentScale;
        mainState.config.protection.watermarkText = document.getElementById('watermarkText')?.value || '';
        mainState.config.protection.watermarkPosition = document.getElementById('watermarkPosition')?.value || 'bottom-right';
    }
}

function calculateWatermarkPosition(position, sourceWidth, sourceHeight, watermarkWidth, watermarkHeight) {
    const padding = watermarkState.edgePadding;

    let x = 0;
    let y = 0;

    switch (position) {
        case 'top-left':
            x = padding;
            y = padding;
            break;
        case 'top-right':
            x = sourceWidth - watermarkWidth - padding;
            y = padding;
            break;
        case 'bottom-left':
            x = padding;
            y = sourceHeight - watermarkHeight - padding;
            break;
        case 'center':
            x = (sourceWidth - watermarkWidth) / 2;
            y = (sourceHeight - watermarkHeight) / 2;
            break;
        case 'bottom-right':
        default:
            x = sourceWidth - watermarkWidth - padding;
            y = sourceHeight - watermarkHeight - padding;
            break;
    }

    // Clamp positions to be within bounds
    x = Math.max(0, x);
    y = Math.max(0, y);
    x = Math.min(x, sourceWidth - watermarkWidth);
    y = Math.min(y, sourceHeight - watermarkHeight);


    return { x, y };
}

async function applyImageWatermark(sourceDataURL, watermarkImgData, position, opacity) {
    try {
        const [sourceImg, watermarkImg] = await Promise.all([
            loadImage(sourceDataURL),
            loadImage(watermarkImgData)
        ]);

        const canvas = document.createElement('canvas');
        canvas.width = sourceImg.width;
        canvas.height = sourceImg.height;
        const ctx = canvas.getContext('2d');

        ctx.drawImage(sourceImg, 0, 0);

        const scale = watermarkState.currentScale;
        const watermarkWidth = watermarkImg.width * scale;
        const watermarkHeight = watermarkImg.height * scale;

        const pos = calculateWatermarkPosition(
            position,
            canvas.width,
            canvas.height,
            watermarkWidth,
            watermarkHeight
        );

        ctx.globalAlpha = opacity / 100;

        ctx.drawImage(watermarkImg, pos.x, pos.y, watermarkWidth, watermarkHeight);

        ctx.globalAlpha = 1.0;

        const sourceType = sourceDataURL.match(/^data:(image\/\w+);/)?.[1] || 'image/png';
        return canvas.toDataURL(sourceType);

    } catch (error) {
        console.error("Error applying image watermark:", error);
        return sourceDataURL;
    }
}

async function applyTextWatermark(sourceDataURL, text, position, opacity) {
    try {
        const img = await loadImage(sourceDataURL);

        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');

        ctx.drawImage(img, 0, 0);

        const fontSize = Math.max(watermarkState.minTextWatermarkFontSize, Math.floor(canvas.height * watermarkState.textWatermarkFontSizeFactor));
        ctx.font = `${fontSize}px ${watermarkState.textWatermarkFont}`;
        ctx.fillStyle = watermarkState.textWatermarkFillColor;
        ctx.strokeStyle = watermarkState.textWatermarkStrokeColor;
        ctx.lineWidth = watermarkState.textWatermarkStrokeWidth;
        ctx.globalAlpha = opacity / 100;
        ctx.textBaseline = 'bottom';

        const metrics = ctx.measureText(text);
        const textWidth = metrics.width;
        const textHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent || fontSize * 1.2;

        const pos = calculateWatermarkPosition(
            position,
            canvas.width,
            canvas.height,
            textWidth,
            textHeight
        );

        if (ctx.lineWidth > 0 && ctx.strokeStyle !== 'transparent' && ctx.strokeStyle !== '') {
            ctx.strokeText(text, pos.x, pos.y + textHeight);
        }
        ctx.fillText(text, pos.x, pos.y + textHeight);

        ctx.globalAlpha = 1.0;

        const sourceType = sourceDataURL.match(/^data:(image\/\w+);/)?.[1] || 'image/png';
        return canvas.toDataURL(sourceType);

    } catch (error) {
        console.error("Error applying text watermark:", error);
        return sourceDataURL;
    }
}

async function applySvgWatermark(svgDoc, config) {
    if (!svgDoc || !svgDoc.documentElement || svgDoc.documentElement.nodeName === 'parsererror') {
        console.error("Invalid SVG document provided for watermarking.");
        return svgDoc;
    }

    const svgElement = svgDoc.documentElement;
    const svgNS = "http://www.w3.org/2000/svg";
    const xlinkNS = "http://www.w3.org/1999/xlink";
    const appState = window.getStateForWatermark ? window.getStateForWatermark() : {};
    const watermarkGroupId = appState.svgWatermarkGroupId || 'cadai-watermark-group'; // Use ID from main state

    let vbWidth, vbHeight, width, height;
    const viewBox = svgElement.getAttribute('viewBox');
    if (viewBox) {
        const parts = viewBox.split(/[ ,]+/);
        vbWidth = parseFloat(parts[2]);
        vbHeight = parseFloat(parts[3]);
    }
    width = parseFloat(svgElement.getAttribute('width')) || vbWidth;
    height = parseFloat(svgElement.getAttribute('height')) || vbHeight;

    if (!width || !height) {
        console.warn("Could not determine SVG dimensions for watermark positioning. Skipping watermark.");
        return svgDoc;
    }

    // Remove existing watermark first to prevent duplicates
    const existingWatermark = svgElement.querySelector(`#${watermarkGroupId}`);
    if (existingWatermark) {
        existingWatermark.remove();
    }

    const watermarkGroup = svgDoc.createElementNS(svgNS, 'g');
    watermarkGroup.setAttribute('id', watermarkGroupId); // Use consistent ID
    watermarkGroup.setAttribute('opacity', (config.opacity / 100).toFixed(2));
    watermarkGroup.setAttribute('pointer-events', 'none');

    let watermarkWidth, watermarkHeight;
    let watermarkElement;

    if (config.watermarkType === 'image' && config.watermarkImage?.data) {
        try {
            const img = await loadImage(config.watermarkImage.data);
            /* @tweakable The scaling factor for image watermarks on SVGs. Adjust to control default size. */
            const svgImageWatermarkScale = config.scale || watermarkState.currentScale;
            watermarkWidth = img.width * svgImageWatermarkScale;
            watermarkHeight = img.height * svgImageWatermarkScale;

            watermarkElement = svgDoc.createElementNS(svgNS, 'image');
            watermarkElement.setAttributeNS(xlinkNS, 'xlink:href', config.watermarkImage.data);
            watermarkElement.setAttribute('width', watermarkWidth.toString());
            watermarkElement.setAttribute('height', watermarkHeight.toString());
            watermarkElement.setAttribute('preserveAspectRatio', 'xMidYMid meet');

        } catch (error) {
            console.error("Error loading watermark image for SVG embedding:", error);
            return svgDoc;
        }

    } else if (config.watermarkType === 'text' && config.watermarkText) {
        watermarkElement = svgDoc.createElementNS(svgNS, 'text');
        watermarkElement.textContent = config.watermarkText;

        const fontSize = Math.max(watermarkState.minTextWatermarkFontSize, Math.floor(height * watermarkState.textWatermarkFontSizeFactor));
        watermarkElement.setAttribute('font-size', fontSize.toString());
        watermarkElement.setAttribute('font-family', watermarkState.textWatermarkFont);
        watermarkElement.setAttribute('fill', watermarkState.textWatermarkFillColor);
        if(watermarkState.textWatermarkStrokeWidth > 0 && watermarkState.textWatermarkStrokeColor !== 'transparent') {
            watermarkElement.setAttribute('stroke', watermarkState.textWatermarkStrokeColor);
            watermarkElement.setAttribute('stroke-width', watermarkState.textWatermarkStrokeWidth.toString());
        }
        watermarkElement.setAttribute('text-anchor', 'start');
        watermarkElement.setAttribute('dominant-baseline', 'text-bottom'); // Better alignment

        // Estimate text dimensions (rough estimate)
        // A more accurate way would be to temporarily render it and measure, but that's complex.
        watermarkWidth = config.watermarkText.length * (fontSize * 0.6); // Rough estimate
        watermarkHeight = fontSize * 1.2; // Rough estimate
    }

    if (watermarkElement && watermarkWidth && watermarkHeight) {
        const pos = calculateWatermarkPosition(config.position, width, height, watermarkWidth, watermarkHeight);

        let finalX = pos.x;
        let finalY = pos.y;
        if(config.watermarkType === 'text') {
            finalY += watermarkHeight; // Adjust Y for text baseline
        }

        watermarkElement.setAttribute('x', finalX.toString());
        watermarkElement.setAttribute('y', finalY.toString());

        watermarkGroup.appendChild(watermarkElement);

        svgElement.appendChild(watermarkGroup);
    } else {
        console.warn("Could not create or determine size for SVG watermark element.");
    }

    return svgDoc;
}

function toggleWatermarkUI() {
    // Get type from state, fallback to reading element if state update failed
    const currentType = watermarkState.watermarkType || document.getElementById('watermarkType')?.value || 'text';
    const textRow = document.getElementById('watermarkText')?.closest('tr');
    const imageRow = document.querySelector('.watermark-image-row');
    const sizeRow = document.querySelector('.watermark-size-row');
    const previewRow = document.querySelector('.watermark-preview-row');

    const isText = currentType === 'text';

    if(textRow) textRow.style.display = isText ? '' : 'none';
    if(imageRow) imageRow.style.display = isText ? 'none' : '';
    if(sizeRow) sizeRow.style.display = isText ? 'none' : ''; // Hide size slider for text
    if(previewRow) previewRow.style.display = ''; // Always show preview container row

    // Only update preview if the function exists to avoid errors during init
    if(typeof updateWatermarkPreview === 'function') {
        updateWatermarkPreview();
    }
}

window.watermarkHandler = {
    getWatermarkState: () => watermarkState,
    applyTextWatermark,
    applyImageWatermark,
    applySvgWatermark,
    updateWatermarkConfig,
    updateWatermarkPreview,
    removeWatermarkImage,
    toggleWatermarkUI
};
