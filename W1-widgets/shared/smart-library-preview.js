export function fitLibraryPreviewSize(width, height, maxWidth, maxHeight) {
  const scale = Math.min(1, maxWidth / Math.max(1, width), maxHeight / Math.max(1, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function normalizeLibraryZoom(value, min = 0.25, max = 2) {
  const next = Number(value);
  if (!Number.isFinite(next)) return min;
  return Math.min(max, Math.max(min, next));
}

export function libraryZoomScale(value, min = 25, max = 200) {
  const next = Number(value);
  if (!Number.isFinite(next)) return 1;
  const clamped = Math.min(max, Math.max(min, next));
  return clamped / 100;
}

function escapeXml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function fallbackSvgPreviewBlob(label, kind = "asset", width = 256, height = 256) {
  const safeLabel = escapeXml(String(label || kind || "Asset").slice(0, 18));
  const accent = kind === "3d" ? "#60a5fa" : kind === "audio" ? "#8b5cf6" : kind === "document" ? "#10b981" : "#f59e0b";
  const body = kind === "3d"
    ? `<polygon points="40,60 128,35 200,78 108,200 44,150" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.7)" stroke-width="3"/><polyline points="40,60 108,200 200,78" fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="3"/>`
    : kind === "audio"
      ? `<rect x="28" y="84" width="16" height="84" fill="white" rx="4"/><rect x="58" y="62" width="16" height="106" fill="white" rx="4"/><rect x="88" y="52" width="16" height="116" fill="white" rx="4"/><rect x="118" y="70" width="16" height="98" fill="white" rx="4"/><rect x="148" y="46" width="16" height="122" fill="white" rx="4"/>`
      : kind === "document"
        ? `<rect x="60" y="36" width="136" height="184" rx="14" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.7)" stroke-width="2"/><path d="M86 96H170M86 124H168M86 152H164" stroke="rgba(255,255,255,0.8)" stroke-width="6" stroke-linecap="round"/>`
        : `<rect x="46" y="40" width="164" height="164" rx="18" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.7)" stroke-width="2"/>`;
  return new Blob([
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="g" x1="0%" x2="100%" y1="0%" y2="100%">
          <stop offset="0%" stop-color="#111827"/>
          <stop offset="100%" stop-color="${accent}"/>
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)" rx="28"/>
      ${body}
      <text x="50%" y="90%" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="700" fill="#f8fafc">${safeLabel}</text>
    </svg>`,
  ], { type: "image/svg+xml;charset=utf-8" });
}

function canvasFor(width, height) {
  if (typeof OffscreenCanvas === "function") return new OffscreenCanvas(width, height);
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function canvasBlob(canvas) {
  if (canvas.convertToBlob) return canvas.convertToBlob({ type: "image/webp", quality: 0.82 });
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Preview encoding failed.")), "image/webp", 0.82));
}

async function imageFromUrl(url) {
  const image = document.createElement("img");
  image.decoding = "async";
  image.loading = "eager";
  image.src = url;
  await new Promise((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Image preview could not be decoded."));
  });
  return image;
}

function sanitizeSvgMarkup(value) {
  return String(value || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[\w\-]+)/gi, "");
}

async function svgPreview(blob, maxWidth, maxHeight, label = "SVG") {
  if (typeof document === "undefined") {
    const width = Math.max(64, Math.min(maxWidth, 256));
    const height = Math.max(64, Math.min(maxHeight, 256));
    return {
      blob: fallbackSvgPreviewBlob(label, "asset", width, height),
      width,
      height,
      sourceWidth: width,
      sourceHeight: height,
      variant: "256",
      label,
    };
  }
  const sourceText = sanitizeSvgMarkup(await blob.text());
  const svgBlob = new Blob([sourceText], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const image = await imageFromUrl(url);
    const size = fitLibraryPreviewSize(image.naturalWidth || image.width || maxWidth, image.naturalHeight || image.height || maxHeight, maxWidth, maxHeight);
    const canvas = canvasFor(size.width, size.height);
    const context = canvas.getContext("2d");
    context.fillStyle = "#111827";
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(image, 0, 0, size.width, size.height);
    return {
      blob: await canvasBlob(canvas),
      ...size,
      sourceWidth: image.naturalWidth || image.width || size.width,
      sourceHeight: image.naturalHeight || image.height || size.height,
      variant: "256",
      label,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function placeholderPreview(label, kind = "file", maxWidth = 256, maxHeight = 256) {
  if (typeof document === "undefined") {
    const width = Math.max(96, Math.min(maxWidth, 256));
    const height = Math.max(96, Math.min(maxHeight, 256));
    return {
      blob: fallbackSvgPreviewBlob(label, kind, width, height),
      width,
      height,
      sourceWidth: width,
      sourceHeight: height,
      variant: kind === "3d" ? "model" : "placeholder",
      label: String(label || kind || "Asset").slice(0, 18),
    };
  }
  const width = Math.max(96, Math.min(maxWidth, 256));
  const height = Math.max(96, Math.min(maxHeight, 256));
  const canvas = canvasFor(width, height);
  const context = canvas.getContext("2d");
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, kind === "3d" ? "#0f172a" : kind === "audio" ? "#1e293b" : "#111827");
  gradient.addColorStop(1, kind === "3d" ? "#1d4ed8" : kind === "audio" ? "#4338ca" : "#0f766e");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = "rgba(255,255,255,0.28)";
  context.lineWidth = 2;
  if (kind === "3d") {
    context.beginPath();
    context.moveTo(width * 0.35, height * 0.25);
    context.lineTo(width * 0.68, height * 0.35);
    context.lineTo(width * 0.72, height * 0.7);
    context.lineTo(width * 0.38, height * 0.8);
    context.closePath();
    context.stroke();
    context.beginPath();
    context.moveTo(width * 0.35, height * 0.25);
    context.lineTo(width * 0.16, height * 0.48);
    context.lineTo(width * 0.38, height * 0.8);
    context.moveTo(width * 0.68, height * 0.35);
    context.lineTo(width * 0.82, height * 0.52);
    context.lineTo(width * 0.72, height * 0.7);
    context.stroke();
  } else if (kind === "audio") {
    for (let x = 18; x < width - 18; x += 18) {
      const barHeight = 14 + ((x * 17) % 48);
      context.fillStyle = "rgba(255,255,255,0.9)";
      context.fillRect(x, height * 0.75 - barHeight, 10, barHeight);
    }
  } else if (kind === "package") {
    context.fillStyle = "rgba(255,255,255,0.25)";
    context.fillRect(width * 0.28, height * 0.18, width * 0.44, height * 0.64);
    context.strokeStyle = "rgba(255,255,255,0.8)";
    context.strokeRect(width * 0.28, height * 0.18, width * 0.44, height * 0.64);
  } else {
    context.beginPath();
    context.moveTo(width * 0.2, height * 0.2);
    context.lineTo(width * 0.8, height * 0.2);
    context.lineTo(width * 0.8, height * 0.72);
    context.lineTo(width * 0.2, height * 0.72);
    context.closePath();
    context.stroke();
    context.beginPath();
    context.moveTo(width * 0.2, height * 0.2);
    context.lineTo(width * 0.38, height * 0.08);
    context.lineTo(width * 0.8, height * 0.08);
    context.stroke();
  }

  context.fillStyle = "#f8fafc";
  context.font = "700 18px sans-serif";
  context.textAlign = "center";
  const safeLabel = String(label || "Asset").slice(0, 18);
  context.fillText(safeLabel.toUpperCase(), width / 2, height * 0.9);

  return {
    blob: await canvasBlob(canvas),
    width,
    height,
    sourceWidth: width,
    sourceHeight: height,
    variant: kind === "3d" ? "model" : "placeholder",
    label: safeLabel,
  };
}

async function imagePreview(blob, maxWidth, maxHeight) {
  const bitmap = await createImageBitmap(blob);
  try {
    const size = fitLibraryPreviewSize(bitmap.width, bitmap.height, maxWidth, maxHeight);
    const canvas = canvasFor(size.width, size.height);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, size.width, size.height);
    return { blob: await canvasBlob(canvas), ...size, sourceWidth: bitmap.width, sourceHeight: bitmap.height, variant: "256" };
  } finally {
    bitmap.close?.();
  }
}

async function videoPreview(blob, maxWidth) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error("Video metadata could not be decoded."));
      video.src = url;
    });
    if (Number.isFinite(video.duration) && video.duration > 0) {
      await new Promise((resolve) => {
        video.onseeked = resolve;
        video.currentTime = Math.min(1, video.duration * 0.1);
      });
    }
    const size = fitLibraryPreviewSize(video.videoWidth, video.videoHeight, maxWidth, maxWidth);
    const canvas = canvasFor(size.width, size.height);
    canvas.getContext("2d").drawImage(video, 0, 0, size.width, size.height);
    return { blob: await canvasBlob(canvas), ...size, sourceWidth: video.videoWidth, sourceHeight: video.videoHeight, duration: video.duration, variant: "poster" };
  } finally {
    video.removeAttribute("src");
    video.load?.();
    URL.revokeObjectURL(url);
  }
}

export async function createLibraryPreview(blob, { mimeType = blob?.type || "", filename = "" } = {}) {
  if (!(blob instanceof Blob)) return null;
  const mime = String(mimeType).toLowerCase();
  const extension = String(filename).split(".").pop()?.toLowerCase() || "";
  const label = String(filename || "Asset").replace(/\.[^.]+$/, "") || "Asset";

  if (mime === "image/svg+xml" || extension === "svg") return svgPreview(blob, 256, 256, label);
  if (mime.startsWith("image/") || /^(png|jpe?g|gif|webp|avif)$/.test(extension)) {
    if (typeof document === "undefined" || typeof createImageBitmap !== "function") {
      return {
        blob: fallbackSvgPreviewBlob(label || "Image", "asset", 256, 256),
        width: 256,
        height: 256,
        sourceWidth: 256,
        sourceHeight: 256,
        variant: "256",
        label,
      };
    }
    return imagePreview(blob, 256, 256);
  }
  if (mime.startsWith("video/") || /^(mp4|webm|mov|m4v|mkv)$/.test(extension)) {
    if (typeof document === "undefined") {
      return {
        blob: fallbackSvgPreviewBlob(label || "Video", "asset", 256, 256),
        width: 256,
        height: 256,
        sourceWidth: 256,
        sourceHeight: 256,
        variant: "poster",
        label,
      };
    }
    return videoPreview(blob, 320);
  }
  if (mime.startsWith("audio/") || /^(mp3|wav|ogg|m4a|aac|flac)$/.test(extension)) return placeholderPreview(label || "Audio", "audio", 256, 256);
  if (mime === "application/pdf" || extension === "pdf") return placeholderPreview("PDF", "document", 256, 256);
  if (/^(glb|gltf|obj|stl|ply|fbx)$/.test(extension) || mime.startsWith("model/")) return placeholderPreview(label || "3D", "3d", 256, 256);
  if (mime === "application/zip" || /^(zip|rar|7z)$/.test(extension)) return placeholderPreview("ZIP", "package", 256, 256);
  if (mime.startsWith("text/") || /^(txt|md|csv|json|xml|html)$/.test(extension)) return placeholderPreview(label || "Text", "document", 256, 256);
  return null;
}
