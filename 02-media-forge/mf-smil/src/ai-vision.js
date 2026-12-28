const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg']);

function extensionOf(name = '') {
  return name.split('.').pop()?.toLowerCase() || '';
}

export function isVisionFile(file) {
  if (!file) return false;
  return /^image\//i.test(file.type || '') || IMAGE_EXTENSIONS.has(extensionOf(file.name));
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image'));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode the image'));
    image.src = source;
  });
}

function rasterizeForVision(sourceDataUrl, width, height) {
  return loadImage(sourceDataUrl).then(image => {
    const maxSize = 1280;
    const sourceWidth = image.naturalWidth || image.width || width || 1024;
    const sourceHeight = image.naturalHeight || image.height || height || 1024;
    const scale = Math.min(1, maxSize / Math.max(sourceWidth, sourceHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sourceWidth * scale));
    canvas.height = Math.max(1, Math.round(sourceHeight * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.82),
      width: sourceWidth,
      height: sourceHeight,
    };
  });
}

/**
 * Reads a local image once and returns:
 * - sourceDataUrl: the original file, suitable for an SVG <image> layer
 * - visionDataUrl: a compact JPEG suitable for an image_url chat input
 */
export async function prepareVisionReference(file) {
  if (!isVisionFile(file)) {
    throw new Error('Choose a PNG, JPG, WEBP, GIF, AVIF, or SVG image');
  }

  const sourceDataUrl = await readAsDataUrl(file);
  const raster = await rasterizeForVision(sourceDataUrl);
  return {
    name: file.name || 'visual-reference',
    mimeType: file.type || (extensionOf(file.name) === 'svg' ? 'image/svg+xml' : 'image/*'),
    sourceDataUrl,
    visionDataUrl: raster.dataUrl,
    width: raster.width,
    height: raster.height,
    isSvg: extensionOf(file.name) === 'svg' || file.type === 'image/svg+xml',
  };
}
