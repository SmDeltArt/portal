function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, Number(value) || 0));
}

export function clampImageSelection(selection, width, height) {
  const sourceWidth = Math.max(1, Math.floor(Number(width) || 1));
  const sourceHeight = Math.max(1, Math.floor(Number(height) || 1));
  const left = clamp(Math.min(selection?.x ?? 0, (selection?.x ?? 0) + (selection?.w ?? 0)), 0, sourceWidth);
  const top = clamp(Math.min(selection?.y ?? 0, (selection?.y ?? 0) + (selection?.h ?? 0)), 0, sourceHeight);
  const right = clamp(Math.max(selection?.x ?? 0, (selection?.x ?? 0) + (selection?.w ?? 0)), 0, sourceWidth);
  const bottom = clamp(Math.max(selection?.y ?? 0, (selection?.y ?? 0) + (selection?.h ?? 0)), 0, sourceHeight);
  const x = Math.floor(left);
  const y = Math.floor(top);
  return {
    x,
    y,
    w: Math.max(0, Math.ceil(right) - x),
    h: Math.max(0, Math.ceil(bottom) - y),
  };
}

export function pointerToImagePoint(event, canvas, width = canvas.width, height = canvas.height) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) throw new Error("The image editor canvas has no visible size.");
  const canvasX = (Number(event.clientX) - rect.left) * (canvas.width / rect.width);
  const canvasY = (Number(event.clientY) - rect.top) * (canvas.height / rect.height);
  return {
    x: clamp(canvasX * (width / canvas.width), 0, width),
    y: clamp(canvasY * (height / canvas.height), 0, height),
  };
}

export function selectionFromPoints(start, end, width, height) {
  return clampImageSelection(
    { x: start?.x || 0, y: start?.y || 0, w: (end?.x || 0) - (start?.x || 0), h: (end?.y || 0) - (start?.y || 0) },
    width,
    height,
  );
}

export function normalizeImageSelection(selection, width, height) {
  const bounded = clampImageSelection(selection, width, height);
  return {
    x: bounded.x / width,
    y: bounded.y / height,
    w: bounded.w / width,
    h: bounded.h / height,
  };
}

export function createMaskAlpha(width, height, selection) {
  const bounded = clampImageSelection(selection, width, height);
  const alpha = new Uint8ClampedArray(width * height);
  alpha.fill(255);
  for (let y = bounded.y; y < bounded.y + bounded.h; y += 1) {
    alpha.fill(0, y * width + bounded.x, y * width + bounded.x + bounded.w);
  }
  return alpha;
}

export function validateMaskAlpha(alpha, width, height, selection) {
  const bounded = clampImageSelection(selection, width, height);
  if (alpha.length !== width * height) throw new Error("Mask and source dimensions do not match.");
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const selected = x >= bounded.x && x < bounded.x + bounded.w && y >= bounded.y && y < bounded.y + bounded.h;
      if (alpha[y * width + x] !== (selected ? 0 : 255)) {
        throw new Error(selected ? "The selected mask area is not transparent." : "The mask outside the selection is not opaque.");
      }
    }
  }
  return true;
}

export function createAlphaMaskCanvas(width, height, selection, createCanvas = () => document.createElement("canvas")) {
  const bounded = clampImageSelection(selection, width, height);
  const canvas = createCanvas();
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Could not create the image edit mask.");
  context.fillStyle = "rgba(0, 0, 0, 1)";
  context.fillRect(0, 0, width, height);
  context.clearRect(bounded.x, bounded.y, bounded.w, bounded.h);
  const pixels = context.getImageData(0, 0, width, height).data;
  const alpha = new Uint8ClampedArray(width * height);
  for (let index = 0; index < alpha.length; index += 1) alpha[index] = pixels[index * 4 + 3];
  validateMaskAlpha(alpha, width, height, bounded);
  return canvas;
}

export function compositeRgbaSelection(original, edited, width, height, selection) {
  if (original.length !== edited.length || original.length !== width * height * 4) {
    throw new Error("Composite inputs must have matching source dimensions.");
  }
  const bounded = clampImageSelection(selection, width, height);
  const output = new Uint8ClampedArray(original);
  for (let y = bounded.y; y < bounded.y + bounded.h; y += 1) {
    const start = (y * width + bounded.x) * 4;
    const end = (y * width + bounded.x + bounded.w) * 4;
    output.set(edited.subarray(start, end), start);
  }
  return output;
}

export function compositeImageSelection(original, edited, width, height, selection, createCanvas = () => document.createElement("canvas")) {
  const bounded = clampImageSelection(selection, width, height);
  const canvas = createCanvas();
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the edited image.");
  context.drawImage(original, 0, 0, width, height);
  context.save();
  context.beginPath();
  context.rect(bounded.x, bounded.y, bounded.w, bounded.h);
  context.clip();
  context.drawImage(edited, 0, 0, width, height);
  context.restore();
  return canvas;
}

export function canvasToBlob(canvas, type = "image/png", quality = 1) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not encode the edited image.")), type, quality);
  });
}
