const MODEL_EXTENSIONS = /\.(glb|gltf|obj|fbx|stl|ply)$/i;
const SVG_EXTENSION = /\.svg$/i;

let modelViewerPromise = null;

export function ensureModelViewer() {
  if (typeof customElements !== "undefined" && customElements.get("smart-model-viewer")) return Promise.resolve(true);
  if (!modelViewerPromise) {
    modelViewerPromise = import("./smart-model-viewer.js")
      .then(() => true)
      .catch((error) => {
        modelViewerPromise = null;
        throw error;
      });
  }
  return modelViewerPromise;
}

export function sanitizeSvgMarkup(value = "") {
  return String(value || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[\w\-]+)/gi, "")
    .replace(/(?:href|xlink:href)\s*=\s*(?:"javascript:[^"]*"|'javascript:[^']*')/gi, "");
}

export function viewerKindFor({ type = "", mimeType = "", filename = "" } = {}) {
  const mime = String(mimeType || "").toLowerCase();
  const ext = String(filename || "").split(".").pop()?.toLowerCase() || "";
  if (mime === "image/svg+xml" || SVG_EXTENSION.test(filename) || type === "icon" || (type === "image" && ext === "svg")) return "svg";
  if (type === "model3d" || mime.startsWith("model/") || MODEL_EXTENSIONS.test(filename)) return "model3d";
  if (type === "video" || mime.startsWith("video/") || /^(mp4|webm|mov|m4v|mkv)$/.test(ext)) return "video";
  if (type === "audio" || mime.startsWith("audio/") || /^(mp3|wav|ogg|m4a|aac|flac)$/.test(ext)) return "audio";
  if (type === "image" || type === "emoji" || mime.startsWith("image/") || /^(png|jpe?g|gif|webp|avif)$/.test(ext)) return "image";
  return "other";
}

export function isPannableKind(kind) {
  return kind === "image" || kind === "svg";
}

async function buildSvgElement(blob) {
  const wrap = document.createElement("div");
  wrap.className = "library-viewer-svg";
  try {
    wrap.innerHTML = sanitizeSvgMarkup(await blob.text());
    const svg = wrap.querySelector("svg");
    if (svg && !svg.getAttribute("viewBox")) {
      const width = parseFloat(svg.getAttribute("width")) || 0;
      const height = parseFloat(svg.getAttribute("height")) || 0;
      if (width && height) svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    }
    if (svg) {
      svg.removeAttribute("width");
      svg.removeAttribute("height");
    }
  } catch {
    return null;
  }
  return wrap;
}

async function buildModelElement(url, { filename = "" } = {}) {
  await ensureModelViewer();
  const viewer = document.createElement("smart-model-viewer");
  viewer.className = "library-viewer-model";
  viewer.setAttribute("camera-controls", "");
  viewer.setAttribute("environment", "studio");
  viewer.setAttribute("background", "#0d1117");
  viewer.setAttribute("src", url);
  if (filename) viewer.dataset.filename = filename;
  return viewer;
}

export async function createLibraryViewerElement({ blob = null, url = "", type = "", mimeType = "", filename = "" } = {}) {
  const kind = viewerKindFor({ type, mimeType, filename });
  const objectUrl = url || (blob instanceof Blob ? URL.createObjectURL(blob) : "");
  if (kind === "svg" && blob instanceof Blob) {
    const svg = await buildSvgElement(blob);
    if (svg) return { element: svg, kind, objectUrl: url ? "" : objectUrl, pannable: true };
  }
  if (kind === "model3d" && objectUrl) {
    try {
      const element = await buildModelElement(objectUrl, { filename });
      return { element, kind, objectUrl: url ? "" : objectUrl, pannable: false };
    } catch (error) {
      const fallback = document.createElement("div");
      fallback.className = "library-viewer-error";
      fallback.textContent = `3D preview unavailable: ${error.message}`;
      return { element: fallback, kind, objectUrl: url ? "" : objectUrl, pannable: false };
    }
  }
  if (kind === "video") {
    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = objectUrl;
    return { element: video, kind, objectUrl: url ? "" : objectUrl, pannable: false };
  }
  if (kind === "audio") {
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "metadata";
    audio.src = objectUrl;
    return { element: audio, kind, objectUrl: url ? "" : objectUrl, pannable: false };
  }
  if (kind === "image" || kind === "svg") {
    const image = document.createElement("img");
    image.decoding = "async";
    image.alt = filename || "Library item";
    image.src = objectUrl;
    return { element: image, kind: "image", objectUrl: url ? "" : objectUrl, pannable: true };
  }
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename || "download";
  link.textContent = "Download file";
  return { element: link, kind: "other", objectUrl: url ? "" : objectUrl, pannable: false };
}

export function clampPan(x, y, { contentW = 0, contentH = 0, viewW = 0, viewH = 0, minVisible = 48 } = {}) {
  const maxX = Math.max(0, (viewW + contentW) / 2 - minVisible);
  const maxY = Math.max(0, (viewH + contentH) / 2 - minVisible);
  return {
    x: Math.max(-maxX, Math.min(maxX, x)),
    y: Math.max(-maxY, Math.min(maxY, y)),
  };
}

export function attachBoundedDragPan(surface, viewport, { minVisible = 48 } = {}) {
  if (!surface || !viewport) return { setScale() {}, reset() {}, destroy() {}, refresh() {} };
  const state = { x: 0, y: 0, scale: 1, dragging: false, startX: 0, startY: 0, originX: 0, originY: 0 };

  function apply() {
    const contentW = surface.offsetWidth * state.scale;
    const contentH = surface.offsetHeight * state.scale;
    const clamped = clampPan(state.x, state.y, {
      contentW,
      contentH,
      viewW: viewport.clientWidth,
      viewH: viewport.clientHeight,
      minVisible,
    });
    state.x = clamped.x;
    state.y = clamped.y;
    surface.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale})`;
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    state.dragging = true;
    state.startX = event.clientX;
    state.startY = event.clientY;
    state.originX = state.x;
    state.originY = state.y;
    viewport.classList.add("library-viewer-grabbing");
    viewport.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event) {
    if (!state.dragging) return;
    state.x = state.originX + (event.clientX - state.startX);
    state.y = state.originY + (event.clientY - state.startY);
    apply();
  }

  function onPointerUp(event) {
    state.dragging = false;
    viewport.classList.remove("library-viewer-grabbing");
    viewport.releasePointerCapture?.(event.pointerId);
  }

  viewport.addEventListener("pointerdown", onPointerDown);
  viewport.addEventListener("pointermove", onPointerMove);
  viewport.addEventListener("pointerup", onPointerUp);
  viewport.addEventListener("pointerleave", onPointerUp);
  viewport.classList.add("library-viewer-grabbable");

  return {
    setScale(scale) {
      state.scale = Number(scale) || 1;
      apply();
    },
    reset() {
      state.x = 0;
      state.y = 0;
      apply();
    },
    refresh: apply,
    destroy() {
      viewport.removeEventListener("pointerdown", onPointerDown);
      viewport.removeEventListener("pointermove", onPointerMove);
      viewport.removeEventListener("pointerup", onPointerUp);
      viewport.removeEventListener("pointerleave", onPointerUp);
      viewport.classList.remove("library-viewer-grabbable", "library-viewer-grabbing");
    },
  };
}
