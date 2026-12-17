// CAD-AI Protection Suite - SVG Exporter Module

import 'jszip';

const svgExporterState = {
    uploadedSvg: null,
    uploadedSvgName: '',
        exportPrefix: '',
        exportBackground: 'transparent',
        whiteBackgroundColor: '#ffffff',
        exportGrayscale: false,
    generatedExports: [],
  exportFormats: [
        { name: "{prefix}exported.svg", format: "svg", width: null, height: null },
        { name: "{prefix}exported@1920x1080.png", format: "png", width: 1920, height: 1080 },
        { name: "{prefix}exported@1024x1024.png", format: "png", width: 1024, height: 1024 },
        { name: "{prefix}exported@512x512.png", format: "png", width: 512, height: 512 },
        { name: "{prefix}exported@256x256.webp", format: "webp", width: 256, height: 256 },
        { name: "{prefix}exported_favicon.ico", format: "ico", width: 32, height: 32 }
    ],

        webpQuality: 0.9,
        jpgQuality: 0.95,

        defaultBackground: '#ffffff',
  
        preserveAspectRatio: true,

        defaultZipFilename: 'svg_exports.zip',
        defaultZipSubDirectory: 'svg_exports',
        zipCompression: 'DEFLATE',
        zipCompressionLevel: 6,
};

function setupSvgExporter() {
    const dropArea = document.getElementById('svgExporterDropArea');
    const fileInput = document.getElementById('svgExporterInput');
    const selectBtn = document.getElementById('selectSvgExporterBtn');
    const previewArea = document.getElementById('svgExporterPreview');

    dropArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropArea.classList.add('active');
    });

    dropArea.addEventListener('dragleave', () => {
        dropArea.classList.remove('active');
    });

    dropArea.addEventListener('drop', (e) => {
        e.preventDefault();
        dropArea.classList.remove('active');
        if (e.dataTransfer.files.length > 0) {
            handleSvgUpload(e.dataTransfer.files[0]);
        }
    });

    selectBtn.addEventListener('click', () => {
        fileInput.click();
    });

    fileInput.addEventListener('change', () => {
        if (fileInput.files.length > 0) {
            handleSvgUpload(fileInput.files[0]);
        }
    });

    document.getElementById('exportPrefix').addEventListener('input', (e) => {
        svgExporterState.exportPrefix = e.target.value;
    });

    const bgTransparentCheckbox = document.getElementById('bgTransparent');
    const bgWhiteCheckbox = document.getElementById('bgWhite');

    bgTransparentCheckbox.addEventListener('change', (e) => {
        if (e.target.checked) {
            svgExporterState.exportBackground = 'transparent';
            bgWhiteCheckbox.checked = false;
            updatePreviewBackground();
        } else {
             if (!bgWhiteCheckbox.checked) {
                e.target.checked = true;
            }
        }
    });

    bgWhiteCheckbox.addEventListener('change', (e) => {
        if (e.target.checked) {
            svgExporterState.exportBackground = 'white';
            bgTransparentCheckbox.checked = false;
            updatePreviewBackground();
        } else {
            if (!bgTransparentCheckbox.checked) {
                e.target.checked = true;
            }
        }
    });
  updatePreviewBackground();

    document.getElementById('exportGrayscale').addEventListener('change', (e) => {
        svgExporterState.exportGrayscale = e.target.checked;
    });
 document.getElementById('generateExportsBtn').addEventListener('click', generateExports);
}

function handleSvgUpload(file) {
    if (!file || (!file.type.includes('svg') && !file.name.endsWith('.svg'))) {
        alert('Please upload a valid SVG file.');
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        handleSvgUploadFromDataUrl(e.target.result, file.name);
    };
    reader.readAsDataURL(file);
}

function handleSvgUploadFromDataUrl(dataUrl, fileName = 'ai-generated.svg') {
    if (!dataUrl || !dataUrl.startsWith('data:image/svg+xml')) {
        alert('Invalid SVG data provided for exporter.');
        return;
    }
    svgExporterState.uploadedSvg = dataUrl;
    svgExporterState.uploadedSvgName = fileName;
    // Show preview
    const preview = document.getElementById('svgExporterPreview');
    preview.innerHTML = `<img src="${svgExporterState.uploadedSvg}" alt="SVG Preview">`;
    updatePreviewBackground();
    document.getElementById('generateExportsBtn').disabled = false;
    clearSvgExporterOutput();
}

function updatePreviewBackground() {
    const previewArea = document.getElementById('svgExporterPreview');
    if (!previewArea) return;

    if (svgExporterState.exportBackground === 'white') {
        previewArea.classList.remove('bg-transparent');
        previewArea.classList.add('bg-white');
        previewArea.style.backgroundColor = svgExporterState.whiteBackgroundColor;
    } else {
        previewArea.classList.remove('bg-white');
        previewArea.classList.add('bg-transparent');
        previewArea.style.backgroundColor = '';
    }
}

async function generateExports() {
    if (!svgExporterState.uploadedSvg) {
        alert('Please upload an SVG file first.');
        return;
    }

    const outputDiv = document.getElementById('svgExportOutput');
    outputDiv.innerHTML = '<h4>Generating Exports...</h4>';
    document.getElementById('generateExportsBtn').disabled = true;

    svgExporterState.generatedExports = [];

    try {
      
        const generationPromises = svgExporterState.exportFormats.map(async (format) => {
            const baseFilename = format.name.replace('{prefix}', svgExporterState.exportPrefix); 
            const generatingMsg = document.createElement('div');
            generatingMsg.className = 'generation-item status-generating';
            generatingMsg.textContent = `Generating ${baseFilename}...`;
            
            const tempContainer = document.createElement('div');
            tempContainer.appendChild(generatingMsg);
            outputDiv.appendChild(tempContainer);

            let assetContent;
            let modifiedSvgContent = svgExporterState.uploadedSvg; 
          if (format.format !== 'svg' && svgExporterState.exportBackground === 'white') {
                modifiedSvgContent = await addBackgroundToSvgDataUrl(svgExporterState.uploadedSvg, svgExporterState.whiteBackgroundColor);
            } else if (format.format === 'svg' && svgExporterState.exportBackground === 'white') {
                 modifiedSvgContent = await addBackgroundToSvgDataUrl(svgExporterState.uploadedSvg, svgExporterState.whiteBackgroundColor);
            }

            if (format.format === 'svg') {
                 assetContent = modifiedSvgContent; 
            } else {
                assetContent = await convertSvgForExport(
                    modifiedSvgContent,
                   format.format,
                    format.width,
                    format.height,
                    svgExporterState.exportBackground === 'transparent', 
                  svgExporterState.exportGrayscale
                );
            }

            tempContainer.remove();

           
           const exportId = crypto.randomUUID();

            return {
              
                id: exportId,
                name: baseFilename,               
                content: assetContent,               
                format: format.format
            };
        });
          svgExporterState.generatedExports = await Promise.all(generationPromises);
       displayGeneratedExports(outputDiv);

    } catch (error) {
        console.error('Error generating SVG exports:', error);
        outputDiv.innerHTML += `<div class="generation-item status-error">Error generating exports: ${error.message}</div>`;
    } finally {
        document.getElementById('generateExportsBtn').disabled = false;
    }
}
async function addBackgroundToSvgDataUrl(svgDataUrl, backgroundColor) {
     try {
        const svgString = atob(svgDataUrl.split(',')[1]);
        const parser = new DOMParser();
        const svgDoc = parser.parseFromString(svgString, "image/svg+xml");
        const svgElement = svgDoc.documentElement;

        if (!svgElement || svgElement.nodeName === 'parsererror') {
            console.error("Failed to parse SVG for background addition");
            return svgDataUrl; 
        }

        const width = svgElement.getAttribute('width');
        const height = svgElement.getAttribute('height');
        const viewBox = svgElement.getAttribute('viewBox');

        let effectiveWidth = width;
        let effectiveHeight = height;
        if ((!width || !height) && viewBox) {
             const vbParts = viewBox.split(' ');
             if (vbParts.length === 4) {
                 effectiveWidth = vbParts[2];
                 effectiveHeight = vbParts[3];
             }
        }

        if (!effectiveWidth || !effectiveHeight) {
            console.warn("Could not determine SVG dimensions for background. Skipping background addition.");
            return svgDataUrl;
        }

         const rect = svgDoc.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute('width', "100%"); // Use percentage for flexibility
        rect.setAttribute('height', "100%");
        rect.setAttribute('fill', backgroundColor);

        // Insert the rect as the first child
        svgElement.insertBefore(rect, svgElement.firstChild);

        // Serialize the modified SVG back to string
        const serializer = new XMLSerializer();
        const modifiedSvgString = serializer.serializeToString(svgDoc);

        // Return new data URL
        return `data:image/svg+xml;base64,${btoa(modifiedSvgString)}`;

     } catch (err) {
         console.error("Error adding background to SVG:", err);
         return svgDataUrl; // Return original on error
     }
}

function displayGeneratedExports(outputDiv) {
    // Clear previous content except the header
    outputDiv.innerHTML = '<h4>SVG Exports Generated Successfully!</h4>';

    // Add download links/inputs
    svgExporterState.generatedExports.forEach(asset => {
        addExportRowToOutput(asset, outputDiv);
    });

    // Add download all button and customization inputs if exports exist
    if (svgExporterState.generatedExports.length > 0) {
        const downloadSection = document.createElement('div');
        downloadSection.className = 'download-all-section';
        downloadSection.innerHTML = `
            <div class="option-row">
                <label for="svgExportZipName">ZIP Filename:</label>
                <input type="text" id="svgExportZipName" value="${svgExporterState.defaultZipFilename}" placeholder="e.g., svg_export.zip">
            </div>
            <div class="option-row">
                <label for="svgExportZipSubdir">Subdirectory (optional):</label>
                <input type="text" id="svgExportZipSubdir" value="${svgExporterState.defaultZipSubDirectory}" placeholder="e.g., exported_svgs">
            </div>
            <button id="downloadSvgExportZipBtn" class="primary-btn download-assets-zip">
                Download All Exports (ZIP)
            </button>
        `;
        outputDiv.appendChild(downloadSection);

        document.getElementById('downloadSvgExportZipBtn').addEventListener('click', () => {
            const zipName = document.getElementById('svgExportZipName').value || svgExporterState.defaultZipFilename;
            const subDir = document.getElementById('svgExportZipSubdir').value || ''; // Empty string for root
            downloadAllGeneratedAssets(zipName, subDir); // Pass customization
        });
    }
}

function addExportRowToOutput(asset, outputDiv) {
    const exportItem = document.createElement('div');
    exportItem.className = 'generation-item';
    exportItem.dataset.assetId = asset.id; // Store asset ID

    // Extract base name and extension from the *current* asset name in the state
    const currentAsset = svgExporterState.generatedExports.find(a => a.id === asset.id);
    if (!currentAsset) return; // Should not happen

    const nameParts = currentAsset.name.split('.');
    const extension = nameParts.length > 1 ? nameParts.pop() : '';
    const baseName = nameParts.join('.');

    exportItem.innerHTML = `
        <input type="text" class="editable-filename-input" value="${baseName}" data-extension="${extension}" title="Edit filename (press Enter to save)">
        <span class="filename-extension">.${extension}</span>
        <div class="generation-item-actions">
            <button class="download-asset" title="Download this file">⬇</button>
            <button class="remove-asset" title="Remove this file">×</button>
        </div>
    `;

    outputDiv.insertBefore(exportItem, outputDiv.querySelector('.download-all-section')); // Insert before download section

    const inputField = exportItem.querySelector('.editable-filename-input');
    const downloadBtn = exportItem.querySelector('.download-asset');
    const removeBtn = exportItem.querySelector('.remove-asset');

    // Function to sanitize filename base
    const sanitizeFilename = (name) => {
        return name.trim().replace(/[^a-zA-Z0-9_.\-@]/g, '_');
    };

    // Event listener for filename changes
    const saveFilename = () => {
        const newBaseName = sanitizeFilename(inputField.value);
        const currentExtension = inputField.dataset.extension;

        if (newBaseName && newBaseName !== baseName) {
            const newFullName = `${newBaseName}.${currentExtension}`;
            updateExportName(asset.id, newFullName);
            console.log(`Renamed export ${asset.id} to ${newFullName}`);
             inputField.value = newBaseName; // Update input field with sanitized name
        } else {
            inputField.value = baseName; // Revert if invalid or unchanged
        }
    };
    inputField.addEventListener('blur', saveFilename);
    inputField.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            saveFilename();
            inputField.blur();
        } else if (e.key === 'Escape') {
            // Revert to original base name before edit
            const originalAsset = svgExporterState.generatedExports.find(a => a.id === asset.id);
            const originalNameParts = originalAsset?.name.split('.');
            const originalBaseName = originalNameParts?.length > 1 ? originalNameParts.slice(0, -1).join('.') : originalAsset?.name;
            inputField.value = originalBaseName || baseName;
            inputField.blur();
        }
    });
     downloadBtn.addEventListener('click', () => {
        const currentAssetToDownload = svgExporterState.generatedExports.find(a => a.id === asset.id);
        if (currentAssetToDownload) {
            downloadAsset(currentAssetToDownload.content, currentAssetToDownload.name, currentAssetToDownload.format);
        }
    });

    removeBtn.addEventListener('click', () => {
        removeExport(asset.id);
        exportItem.remove();
         if (svgExporterState.generatedExports.length === 0) {
            const downloadSection = outputDiv.querySelector('.download-all-section');
            if (downloadSection) downloadSection.remove();
        }
    });
}

function updateExportName(assetId, newName) {
    const assetIndex = svgExporterState.generatedExports.findIndex(a => a.id === assetId);
    if (assetIndex !== -1) {
        svgExporterState.generatedExports[assetIndex].name = newName;
    }
}

function removeExport(assetId) {
    svgExporterState.generatedExports = svgExporterState.generatedExports.filter(a => a.id !== assetId);
}

async function convertSvgForExport(svgDataUrl, format, width, height, isTransparent, isGrayscale) {
    return new Promise((resolve, reject) => {
        const img = new Image();

        img.onload = () => {
            try {
                let finalWidth = width;
                let finalHeight = height;
                const sourceWidth = img.naturalWidth || img.width; 
                const sourceHeight = img.naturalHeight || img.height;

                 if (!sourceWidth || !sourceHeight) {
                    return reject(new Error("Could not determine source SVG dimensions"));
                 }

                if (svgExporterState.preserveAspectRatio && width && height) {
                    const aspectRatio = sourceWidth / sourceHeight;
                    const targetAspectRatio = width / height;

                    if (aspectRatio > targetAspectRatio) {
                        finalWidth = width;
                        finalHeight = Math.max(1, Math.round(width / aspectRatio));
                    } else {
                        finalHeight = height;
                        finalWidth = Math.max(1, Math.round(height * aspectRatio));
                    }
                } else if (!width && !height) {
                   
                    finalWidth = sourceWidth;
                    finalHeight = sourceHeight;
                } else if (width && !height) {
                    const aspectRatio = sourceWidth / sourceHeight;
                    finalHeight = Math.max(1, Math.round(width / aspectRatio));
                } else if (height && !width) {
                    const aspectRatio = sourceWidth / sourceHeight;
                    finalWidth = Math.max(1, Math.round(height * aspectRatio));
                }

               const canvas = document.createElement('canvas');
                canvas.width = width || finalWidth;
                canvas.height = height || finalHeight;
                const ctx = canvas.getContext('2d');

                if (!isTransparent) {
                    ctx.fillStyle = svgExporterState.whiteBackgroundColor;
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                }

               const drawX = Math.max(0, (canvas.width - finalWidth) / 2);
                const drawY = Math.max(0, (canvas.height - finalHeight) / 2);

                ctx.drawImage(img, drawX, drawY, finalWidth, finalHeight);

               if (isGrayscale) {
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const data = imageData.data;
                    for (let i = 0; i < data.length; i += 4) {
                        const luminance = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
                        data[i] = luminance; // red
                        data[i + 1] = luminance; // green
                        data[i + 2] = luminance; // blue
                       
                    }
                    ctx.putImageData(imageData, 0, 0);
                }
                let dataUrl;
                let quality = 1.0;

                switch (format) {
                    case 'png':
                        dataUrl = canvas.toDataURL('image/png');
                        break;
                    case 'jpg':
                    case 'jpeg':
                        if (isTransparent) {
                            ctx.globalCompositeOperation = 'destination-over';
                            ctx.fillStyle = svgExporterState.whiteBackgroundColor;
                            ctx.fillRect(0, 0, canvas.width, canvas.height);
                            ctx.globalCompositeOperation = 'source-over'; 
                        }
                        quality = svgExporterState.jpgQuality;
                        dataUrl = canvas.toDataURL('image/jpeg', quality);
                        break;
                    case 'webp':
                        quality = svgExporterState.webpQuality;
                        dataUrl = canvas.toDataURL('image/webp', quality);
                        break;
                    case 'ico':
                        const icoCanvas = document.createElement('canvas');
                        icoCanvas.width = 32;
                        icoCanvas.height = 32;
                        const icoCtx = icoCanvas.getContext('2d');
                        if (!isTransparent) {
                            icoCtx.fillStyle = svgExporterState.whiteBackgroundColor;
                            icoCtx.fillRect(0, 0, 32, 32);
                        }
                        icoCtx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, 32, 32);
                        dataUrl = icoCanvas.toDataURL('image/png');    break;
                    default:
                        reject(new Error(`Unsupported export format: ${format}`));
                        return;
                }

                resolve(dataUrl);

            } catch (error) {
                console.error(`Error during canvas conversion for ${format}:`, error);
                reject(error);
            }
        };

        img.onerror = (e) => reject(new Error(`Failed to load SVG image for conversion. Error: ${e.type || 'Unknown error'}`));
        img.crossOrigin = "anonymous";
        img.src = svgDataUrl;
    });
}

function dataURLtoBlob(dataurl) {
    try {
        const arr = dataurl.split(',');
        if (arr.length < 2) throw new Error("Invalid data URL");
        const mimeMatch = arr[0].match(/:(.*?);/);
         if (!mimeMatch || mimeMatch.length < 2) throw new Error("Could not determine MIME type");
        const mime = mimeMatch[1];
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while(n--){
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new Blob([u8arr], {type:mime});
    } catch (e) {
         console.error("Error converting data URL to Blob:", e);
         return null; 
    }
}

async function downloadAllGeneratedAssets(zipFilename = svgExporterState.defaultZipFilename, subDirectory = svgExporterState.defaultZipSubDirectory) {
    const assetsToZip = svgExporterState.generatedExports;

    if (!assetsToZip || assetsToZip.length === 0) {
        alert(`No exports generated yet.`);
        return;
    }

    console.log(`Creating ZIP for ${assetsToZip.length} exports...`);
    const zip = new JSZip();
    const folder = subDirectory ? zip.folder(subDirectory) : zip; 
    for (const asset of assetsToZip) {
        try {
            let blob;
            
             if (asset.format === 'svg' && typeof asset.content === 'string' && !asset.content.startsWith('data:')) {
                 blob = new Blob([asset.content], { type: 'image/svg+xml' });
             } else if (typeof asset.content === 'string' && asset.content.startsWith('data:')) {
                 blob = dataURLtoBlob(asset.content);
             } else if (asset.content instanceof Blob) {
                 blob = asset.content;
             }

            if (blob) {
                if (window.fileHandler && window.fileHandler.getFileHandlingOptions().modifyDates) {
                    const customFile = window.fileHandler.createFileWithCustomDate(blob, asset.name, { type: blob.type });
                    folder.file(asset.name, customFile);
                } else {
                    folder.file(asset.name, blob);
                }
            } else {
                 console.warn(`Skipping asset ${asset.name} due to blob conversion error.`);
            }
        } catch (error) {
            console.error(`Failed to add asset ${asset.name} to zip:`, error);
        }
    }

 
    try {
        const content = await zip.generateAsync({
             type: "blob",
             compression: svgExporterState.zipCompression,
             compressionOptions: {
                level: svgExporterState.zipCompressionLevel
             }
        });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(content);
        link.download = zipFilename;
        document.body.appendChild(link); 
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
        console.log(`ZIP download triggered as ${zipFilename}.`);
        window.showFeedback && window.showFeedback(`Downloaded ${assetsToZip.length} exports as ${zipFilename}`, 'success');
    } catch (err) {
        console.error("Error generating zip file:", err);
        alert("Failed to generate zip file. Check console for details.");
        window.showFeedback && window.showFeedback("Failed to generate ZIP file.", 'error');
    }
}

function downloadAsset(content, fileName, format) {
    const link = document.createElement('a');
    if (format === 'svg' && content.startsWith('data:image/svg+xml')) {
        const byteString = atob(content.split(',')[1]);
        const mimeString = content.split(',')[0].split(':')[1].split(';')[0];
        const ab = new ArrayBuffer(byteString.length);
        const ia = new Uint8Array(ab);
        for (let i = 0; i < byteString.length; i++) {
            ia[i] = byteString.charCodeAt(i);
        }
        const blob = new Blob([ab], { type: mimeString });
             if (window.fileHandler && window.fileHandler.getFileHandlingOptions().modifyDates) {
            const customFile = window.fileHandler.createFileWithCustomDate(blob, fileName, { type: mimeString });
            link.href = URL.createObjectURL(customFile);
        } else {
            link.href = URL.createObjectURL(blob);
        }
    } else {
        link.href = content;
    }
    link.download = fileName;
    link.click();
    if (link.href.startsWith('blob:')) {
        URL.revokeObjectURL(link.href);
    }
}

function clearSvgExporterOutput() {
    svgExporterState.generatedExports = [];
    document.getElementById('svgExportOutput').innerHTML = '';
}

function clearAllSvgExporter() {
    svgExporterState.uploadedSvg = null;
    svgExporterState.uploadedSvgName = '';
    svgExporterState.generatedExports = [];
    svgExporterState.exportBackground = 'transparent'; 
    document.getElementById('svgExporterPreview').innerHTML = '';
    updatePreviewBackground(); 
    document.getElementById('svgExportOutput').innerHTML = '';
    document.getElementById('generateExportsBtn').disabled = true;
    document.getElementById('svgExporterInput').value = ''; 
    document.getElementById('bgTransparent').checked = true; 
    document.getElementById('bgWhite').checked = false;
    document.getElementById('exportGrayscale').checked = false; 
    document.getElementById('exportPrefix').value = '';
}


window.svgExporter = {
    setupSvgExporter,
    generateExports,
    clearAllSvgExporter,
    handleSvgUploadFromDataUrl
};
document.addEventListener('DOMContentLoaded', () => {
     if (document.getElementById('svgExporterView')) {
        if (window.svgExporter && typeof window.svgExporter.setupSvgExporter === 'function') {
            if (!window.svgExporterSetupDone) {
                 window.svgExporter.setupSvgExporter();
                 window.svgExporterSetupDone = true;
             }
        }
     }
});