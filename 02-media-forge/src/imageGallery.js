// Image Gallery Manager - Multi-image selection and management
// Max 8 images at a time with thumbnails, checkboxes, and delete buttons

const imageGalleryState = {
    images: [], // Array of {id, file, dataUrl, name, type, selected}
    maxImages: 8,
    selectedImageId: null
};

export function initImageGallery() {
    const fileInput = document.getElementById('fileInput');
    const dropArea = document.getElementById('dropArea');
    const selectFilesBtn = document.getElementById('selectFiles');
    const clearAllBtn = document.getElementById('clearAllBtn');

    // File selection
    if (selectFilesBtn) {
        selectFilesBtn.addEventListener('click', () => fileInput.click());
    }

    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            handleFiles(Array.from(e.target.files));
        });
    }

    // Drag and drop
    if (dropArea) {
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropArea.addEventListener(eventName, preventDefaults, false);
        });

        ['dragenter', 'dragover'].forEach(eventName => {
            dropArea.addEventListener(eventName, () => dropArea.classList.add('active'), false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropArea.addEventListener(eventName, () => dropArea.classList.remove('active'), false);
        });

        dropArea.addEventListener('drop', handleDrop, false);
    }

    // Clear all
    if (clearAllBtn) {
        clearAllBtn.addEventListener('click', clearAllImages);
    }

    // Gallery action buttons
    const openViewerBtn = document.getElementById('openViewerBtn');
    const openAiGeneratorBtn = document.getElementById('openAiGeneratorBtn');

    if (openViewerBtn) {
        openViewerBtn.addEventListener('click', () => {
            let imageToOpen = getSelectedImage();

            // If no selection, open the last image
            if (!imageToOpen && imageGalleryState.images.length > 0) {
                imageToOpen = imageGalleryState.images[imageGalleryState.images.length - 1];
            }

            if (imageToOpen && window.openImageModal) {
                window.openImageModal(imageToOpen.dataUrl, imageToOpen.name, imageToOpen.id);
            }
        });
    }

    if (openAiGeneratorBtn) {
        openAiGeneratorBtn.addEventListener('click', (e) => {
            console.log('AI Generator button clicked');
            if (window.aiSvgGenerator && window.aiSvgGenerator.openAiSvgGeneratorModal) {
                console.log('Calling aiSvgGenerator.openAiSvgGeneratorModal');
                window.aiSvgGenerator.openAiSvgGeneratorModal();
            } else {
                console.error('aiSvgGenerator.openAiSvgGeneratorModal not found', window.aiSvgGenerator);
                if (window.showFeedback) {
                    window.showFeedback('AI Generator not initialized yet. Please wait a moment.', 'warning');
                }
            }
        });
    }

    updateImageCount();
    updateGalleryActions();
}

function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
}

function handleDrop(e) {
    const dt = e.dataTransfer;
    const files = Array.from(dt.files);
    handleFiles(files);
}

async function handleFiles(files) {
    // Filter for supported image types
    const imageFiles = files.filter(file => {
        const ext = file.name.split('.').pop().toLowerCase();
        return ['svg', 'png', 'jpg', 'jpeg', 'webp', 'ico', 'pdf'].includes(ext);
    });

    // Check if adding these would exceed max
    const remainingSlots = imageGalleryState.maxImages - imageGalleryState.images.length;
    if (imageFiles.length > remainingSlots) {
        if (window.showFeedback) {
            window.showFeedback(`Can only add ${remainingSlots} more image(s). Maximum is ${imageGalleryState.maxImages}.`, 'warning');
        }
        // Take only what fits
        imageFiles.splice(remainingSlots);
    }

    if (imageFiles.length === 0) {
        return;
    }

    // Load each file
    for (const file of imageFiles) {
        await loadImageFile(file);
    }

    renderGallery();
    updateImageCount();

    if (window.showFeedback) {
        window.showFeedback(`Added ${imageFiles.length} image(s)`, 'success');
    }
}

async function loadImageFile(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        const imageId = `img-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const ext = file.name.split('.').pop().toLowerCase();

        reader.onload = (e) => {
            const imageData = {
                id: imageId,
                file: file,
                dataUrl: e.target.result,
                name: file.name,
                type: ext.toUpperCase(),
                selected: imageGalleryState.images.length === 0 // Auto-select first image
            };

            imageGalleryState.images.push(imageData);

            // Auto-select first image for viewer
            if (imageGalleryState.images.length === 1) {
                imageGalleryState.selectedImageId = imageId;
            }

            resolve();
        };

        reader.readAsDataURL(file);
    });
}

function renderGallery() {
    const gallery = document.getElementById('imageGallery');
    if (!gallery) {
        console.warn('⚠️ Gallery element not found!');
        return;
    }

    console.log(`🎨 Rendering gallery with ${imageGalleryState.images.length} images`);
    gallery.innerHTML = '';

    imageGalleryState.images.forEach(img => {
        const item = createGalleryItem(img);
        gallery.appendChild(item);
    });
}

function createGalleryItem(imageData) {
    const item = document.createElement('div');
    item.className = 'gallery-item';
    if (imageData.selected) {
        item.classList.add('selected');
    }
    item.dataset.imageId = imageData.id;

    // Checkbox
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'gallery-item-checkbox';
    checkbox.checked = imageData.selected;
    checkbox.addEventListener('change', (e) => {
        e.stopPropagation();
        handleCheckboxChange(imageData.id, e.target.checked);
    });

    // Remove button
    const removeBtn = document.createElement('button');
    removeBtn.className = 'gallery-item-remove';
    removeBtn.textContent = '×';
    removeBtn.title = 'Remove image';
    removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeImage(imageData.id);
    });

    // Preview
    const preview = document.createElement('div');
    preview.className = 'gallery-item-preview';
    const img = document.createElement('img');
    img.src = imageData.dataUrl;
    img.alt = imageData.name;
    preview.appendChild(img);

    // Info
    const info = document.createElement('div');
    info.className = 'gallery-item-info';

    const name = document.createElement('div');
    name.className = 'gallery-item-name';
    name.textContent = imageData.name;
    name.title = imageData.name;

    const type = document.createElement('div');
    type.className = 'gallery-item-type';
    type.textContent = imageData.type;

    info.appendChild(name);
    info.appendChild(type);

    // Click to open image in viewer
    item.addEventListener('click', (e) => {
        // Don't trigger if clicking checkbox or remove button
        if (e.target === checkbox || e.target === removeBtn) {
            return;
        }

        // Select this image
        imageGalleryState.images.forEach(img => img.selected = false);
        imageData.selected = true;
        imageGalleryState.selectedImageId = imageData.id;

        renderGallery();

        // Open in viewer
        if (window.openImageModal) {
            window.openImageModal(imageData.dataUrl, imageData.name, imageData.id);
        }
    });

    item.appendChild(checkbox);
    item.appendChild(removeBtn);
    item.appendChild(preview);
    item.appendChild(info);

    return item;
}

function handleCheckboxChange(imageId, isChecked) {
    const imageIndex = imageGalleryState.images.findIndex(img => img.id === imageId);
    if (imageIndex === -1) return;

    // Uncheck all others if checking this one
    if (isChecked) {
        imageGalleryState.images.forEach(img => img.selected = false);
    }

    imageGalleryState.images[imageIndex].selected = isChecked;

    if (isChecked) {
        imageGalleryState.selectedImageId = imageId;
    } else {
        imageGalleryState.selectedImageId = null;
    }

    renderGallery();
}

function removeImage(imageId) {
    const index = imageGalleryState.images.findIndex(img => img.id === imageId);
    if (index === -1) return;

    const wasSelected = imageGalleryState.images[index].selected;

    imageGalleryState.images.splice(index, 1);

    // If we removed the selected image, select the next one (or first)
    if (wasSelected && imageGalleryState.images.length > 0) {
        const nextIndex = Math.min(index, imageGalleryState.images.length - 1);
        imageGalleryState.images[nextIndex].selected = true;
        imageGalleryState.selectedImageId = imageGalleryState.images[nextIndex].id;
    } else if (imageGalleryState.images.length === 0) {
        imageGalleryState.selectedImageId = null;
    }

    renderGallery();
    updateImageCount();
    updateGalleryActions();

    if (window.showFeedback) {
        window.showFeedback('Image removed', 'info');
    }
}

function clearAllImages() {
    if (imageGalleryState.images.length === 0) return;

    if (confirm(`Remove all ${imageGalleryState.images.length} image(s)?`)) {
        imageGalleryState.images = [];
        imageGalleryState.selectedImageId = null;
        renderGallery();
        updateImageCount();
        updateGalleryActions();

        if (window.showFeedback) {
            window.showFeedback('All images cleared', 'info');
        }
    }
}

function updateImageCount() {
    const countElement = document.getElementById('imageCount');
    if (countElement) {
        const count = imageGalleryState.images.length;
        const max = imageGalleryState.maxImages;
        countElement.textContent = `(${count}/${max})`;

        if (count >= max) {
            countElement.style.color = 'var(--smart-warning)';
        } else {
            countElement.style.color = 'var(--smart-info)';
        }
    }
}

function updateGalleryActions() {
    const openViewerBtn = document.getElementById('openViewerBtn');
    if (!openViewerBtn) return;

    const selectedImage = imageGalleryState.images.find(img => img.selected);

    if (selectedImage) {
        openViewerBtn.textContent = `📝 Open "${selectedImage.name}" in Viewer`;
        openViewerBtn.disabled = false;
    } else if (imageGalleryState.images.length > 0) {
        // If no selection but images exist, use last uploaded
        openViewerBtn.textContent = '📝 Open Last Image in Viewer';
        openViewerBtn.disabled = false;
    } else {
        openViewerBtn.textContent = '📝 Open in Viewer & Editor';
        openViewerBtn.disabled = true;
    }
}

// Export functions for external use
export function getSelectedImage() {
    const selected = imageGalleryState.images.find(img => img.selected);
    return selected || null;
}

export function getAllImages() {
    return imageGalleryState.images;
}

export function addGeneratedImage(dataUrl, name = 'AI Generated') {
    if (imageGalleryState.images.length >= imageGalleryState.maxImages) {
        if (window.showFeedback) {
            window.showFeedback(`Gallery full! Maximum is ${imageGalleryState.maxImages} images.`, 'warning');
        }
        return null;
    }

    const imageId = `img-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const imageData = {
        id: imageId,
        file: null,
        dataUrl: dataUrl,
        name: name,
        type: 'AI',
        selected: false
    };

    console.log(`📸 Adding generated image to gallery:`, { id: imageId, name, dataUrlLength: dataUrl.length });
    imageGalleryState.images.push(imageData);
    console.log(`📸 Gallery now has ${imageGalleryState.images.length} images`);

    renderGallery();
    updateImageCount();
    updateGalleryActions();

    return imageId;
}

export function updateGalleryItem(imageId, dataUrl, name) {
    const imageIndex = imageGalleryState.images.findIndex(img => img.id === imageId);
    if (imageIndex === -1) {
        console.warn(`Gallery item ${imageId} not found, cannot update`);
        return false;
    }

    // Update existing item
    imageGalleryState.images[imageIndex].dataUrl = dataUrl;
    imageGalleryState.images[imageIndex].name = name;

    console.log(`✏️ Updated gallery item:`, { id: imageId, name, dataUrlLength: dataUrl.length });

    renderGallery();
    updateImageCount();
    updateGalleryActions();

    return true;
}

// Make functions available globally for other modules
window.imageGallery = {
    getSelectedImage,
    getAllImages,
    addGeneratedImage,
    updateGalleryItem,
    state: imageGalleryState
};
