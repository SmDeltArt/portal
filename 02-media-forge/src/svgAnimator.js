/**
 * svgAnimator.js — SMIL Animation Engine for SmΔrt Media Forge
 *
 * Responsibilities (per doc 06 decisions):
 *  - Load animated SVG into a live <img> (for SMIL playback) + blob URL lifecycle
 *  - Play / Pause / Restart SMIL via swapping src (SMIL cannot be paused via API cross-browser)
 *  - Speed control: rebuild SVG XML, replace all `dur=` attribute values, re-blob
 *  - Frame capture via offscreen Canvas for frame-sequence export (→ ZIP → local ffmpeg → WebM/WebP)
 *  - Metadata extraction: reads <metadata>/<rdf:RDF> or data-* attributes from SVG source
 *  - Export formats: frame sequence ZIP (PNG), sidecar metadata.json, .cmd launcher stub
 *
 * Tab: "SVG Preview Studio"  |  Button id: svgPreviewStudioBtn
 * Canvas id: studioAnimCanvas  (distinct from studioCanvas in svgPreviewStudio.js)
 */

// ── Constants ────────────────────────────────────────────────────────────────

const ANIMATOR_DEFAULT_FPS = 24;
const ANIMATOR_DEFAULT_DURATION = 6; // seconds
const ANIMATOR_MAX_FRAMES = 1200; // safety cap (50s @ 24fps)

// ── State ────────────────────────────────────────────────────────────────────

const animatorState = {
  /** Raw SVG XML source string */
  svgSource: "",
  /** Current speed multiplier (0.25 – 4×) */
  speed: 1,
  /** Duration in seconds (read from SVG or manual override) */
  duration: ANIMATOR_DEFAULT_DURATION,
  /** FPS for frame capture */
  fps: ANIMATOR_DEFAULT_FPS,
  /** Whether SMIL is playing in the live preview img */
  playing: false,
  /** ObjectURL for the live <img> */
  blobUrl: null,
  /** Name without extension, for export filenames */
  name: "",
  /** Sidecar metadata extracted from SVG */
  metadata: {},
  /** True while frame capture is running */
  capturing: false,
  /** Captured frames: Array of { frameIndex, dataUrl } */
  frames: [],
  /** requestAnimationFrame handle for capture loop */
  rafId: null,
  /** Canvas used for frame rendering */
  canvas: null,
  ctx: null,
};

// ── Init ─────────────────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", () => {
  const view = document.getElementById("svgAnimatorView");
  const btn = document.getElementById("svgAnimatorBtn");
  if (!view || !btn) return; // panel not in this page version yet

  btn.addEventListener("click", () => _activatePanel(view, btn));
  _setupControls();
});

function _activatePanel(view, btn) {
  // Hide all other views in the standard tab set
  document
    .querySelectorAll(".config-view")
    .forEach((v) => v.classList.add("hidden"));
  document
    .querySelectorAll(".view-toggle button")
    .forEach((b) => b.classList.remove("active"));
  view.classList.remove("hidden");
  btn.classList.add("active");
}

// ── Control wiring ───────────────────────────────────────────────────────────

function _setupControls() {
  // Load SVG file
  document.getElementById("animLoadBtn")?.addEventListener("click", () => {
    document.getElementById("animSvgInput")?.click();
  });
  document.getElementById("animSvgInput")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) _loadSvgFile(file);
    e.target.value = "";
  });

  // Drag-drop onto preview area
  const preview = document.getElementById("animPreviewWrap");
  if (preview) {
    preview.addEventListener("dragover", (e) => {
      e.preventDefault();
      preview.classList.add("drag-over");
    });
    preview.addEventListener("dragleave", () =>
      preview.classList.remove("drag-over"),
    );
    preview.addEventListener("drop", (e) => {
      e.preventDefault();
      preview.classList.remove("drag-over");
      const file = e.dataTransfer.files?.[0];
      if (file?.type === "image/svg+xml" || file?.name.endsWith(".svg"))
        _loadSvgFile(file);
    });
  }

  // Playback controls
  document.getElementById("animPlayBtn")?.addEventListener("click", _play);
  document.getElementById("animPauseBtn")?.addEventListener("click", _pause);
  document
    .getElementById("animRestartBtn")
    ?.addEventListener("click", _restart);

  // Speed
  document.getElementById("animSpeedRange")?.addEventListener("input", (e) => {
    const val = parseFloat(e.target.value);
    animatorState.speed = val;
    const label = document.getElementById("animSpeedLabel");
    if (label) label.textContent = `${val}×`;
    if (animatorState.svgSource) _rebuildBlob();
  });

  // FPS
  document.getElementById("animFpsInput")?.addEventListener("change", (e) => {
    animatorState.fps = Math.max(
      1,
      Math.min(60, parseInt(e.target.value) || ANIMATOR_DEFAULT_FPS),
    );
  });

  // Duration override
  document
    .getElementById("animDurationInput")
    ?.addEventListener("change", (e) => {
      const v = parseFloat(e.target.value);
      if (v > 0) animatorState.duration = v;
    });

  // Export
  document
    .getElementById("animCaptureBtn")
    ?.addEventListener("click", _startCapture);
  document
    .getElementById("animExportZipBtn")
    ?.addEventListener("click", _exportZip);
  document
    .getElementById("animExportCmdBtn")
    ?.addEventListener("click", _exportCmd);
  document
    .getElementById("animExportMetaBtn")
    ?.addEventListener("click", _exportSidecarJson);
}

// ── File loading ──────────────────────────────────────────────────────────────

function _loadSvgFile(file) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const src = ev.target.result;
    animatorState.svgSource = src;
    animatorState.name = file.name.replace(/\.svgz?$/i, "");
    animatorState.metadata = _extractSvgMetadata(src);
    animatorState.duration = _detectSvgDuration(src) || animatorState.duration;

    // Update duration field if present
    const durInput = document.getElementById("animDurationInput");
    if (durInput) durInput.value = animatorState.duration.toFixed(1);

    _rebuildBlob();
    _play();
    _renderMetadataPanel();
    _setStatus(`Loaded: ${file.name} | ~${animatorState.duration}s`);
  };
  reader.readAsText(file);
}

// ── Blob lifecycle ────────────────────────────────────────────────────────────

/**
 * Rebuild the blob URL from current svgSource with speed applied.
 * Speed is applied by scaling all dur="Xs" and begin="Xs" values.
 */
function _rebuildBlob() {
  if (!animatorState.svgSource) return;

  let xml = animatorState.svgSource;
  if (animatorState.speed !== 1) {
    xml = _applySpeedToSvg(xml, animatorState.speed);
  }

  if (animatorState.blobUrl) URL.revokeObjectURL(animatorState.blobUrl);
  const blob = new Blob([xml], { type: "image/svg+xml" });
  animatorState.blobUrl = URL.createObjectURL(blob);
}

/** Scale all SMIL dur/begin values by 1/speed */
function _applySpeedToSvg(xml, speed) {
  // Match dur="Xs" or dur="Xms" or begin="Xs"
  return xml.replace(
    /\b(dur|begin|end|repeatDur)\s*=\s*"([^"]+)"/g,
    (match, attr, val) => {
      const scaled = _scaleTimingValue(val, speed);
      return `${attr}="${scaled}"`;
    },
  );
}

function _scaleTimingValue(val, speed) {
  // Handle "Xs" format
  const secMatch = val.match(/^([\d.]+)s$/);
  if (secMatch) return `${(parseFloat(secMatch[1]) / speed).toFixed(3)}s`;
  // Handle "Xms" format
  const msMatch = val.match(/^([\d.]+)ms$/);
  if (msMatch) return `${(parseFloat(msMatch[1]) / speed).toFixed(1)}ms`;
  // "indefinite", "freeze", named events — leave unchanged
  return val;
}

// ── Playback ─────────────────────────────────────────────────────────────────

function _play() {
  if (!animatorState.blobUrl) return;
  const img = _getPreviewImg();
  if (!img) return;
  img.src = animatorState.blobUrl;
  animatorState.playing = true;
  _setPlayPauseBtns(true);
}

function _pause() {
  // SMIL has no cross-browser pause API via <img>.
  // Strategy: snapshot current frame to canvas, show canvas instead of img.
  const img = _getPreviewImg();
  const canvas = _getPreviewCanvas();
  if (!img || !canvas) return;

  const ctx = canvas.getContext("2d");
  canvas.width = img.naturalWidth || 256;
  canvas.height = img.naturalHeight || 256;
  ctx.drawImage(img, 0, 0);

  img.style.display = "none";
  canvas.style.display = "block";

  // Freeze by revoking src — SMIL stops advancing
  img.src = "";
  animatorState.playing = false;
  _setPlayPauseBtns(false);
}

function _restart() {
  if (!animatorState.svgSource) return;
  _rebuildBlob(); // Fresh blob forces SMIL restart
  _play();
}

function _getPreviewImg() {
  return document.getElementById("animPreviewImg");
}
function _getPreviewCanvas() {
  return document.getElementById("animPreviewCanvas");
}

function _setPlayPauseBtns(playing) {
  const playBtn = document.getElementById("animPlayBtn");
  const pauseBtn = document.getElementById("animPauseBtn");
  if (playBtn) playBtn.disabled = playing;
  if (pauseBtn) pauseBtn.disabled = !playing;
}

// ── Frame capture ─────────────────────────────────────────────────────────────
/**
 * Capture a frame sequence by sampling the live <img> via offscreen canvas.
 * Each frame is drawn at animatorState.duration / totalFrames intervals.
 * The loop steps the SMIL forward by reloading with an offset trick.
 *
 * Because SMIL cannot be seeked via <img>, we use a time-step approach:
 *   - Render a fresh SVG blob each frame with begin="0s" + frame-offset
 *   - Wait for img.onload, snapshot to canvas, store dataUrl
 */
function _startCapture() {
  if (!animatorState.svgSource || animatorState.capturing) return;

  const totalFrames = Math.min(
    Math.round(animatorState.fps * animatorState.duration),
    ANIMATOR_MAX_FRAMES,
  );

  animatorState.capturing = true;
  animatorState.frames = [];
  _setStatus(`Capturing ${totalFrames} frames @ ${animatorState.fps}fps…`);

  const progressEl = document.getElementById("animCaptureProgress");
  if (progressEl) {
    progressEl.style.display = "block";
    progressEl.value = 0;
    progressEl.max = totalFrames;
  }

  const offCanvas = document.createElement("canvas");
  const offCtx = offCanvas.getContext("2d");
  const captureImg = new Image();

  let frameIndex = 0;
  const frameInterval = animatorState.duration / totalFrames; // seconds per frame

  function captureNextFrame() {
    if (frameIndex >= totalFrames) {
      animatorState.capturing = false;
      if (progressEl) progressEl.style.display = "none";
      _setStatus(`Captured ${totalFrames} frames. Ready to export.`);
      _enableExportButtons(true);
      return;
    }

    const offsetSec = frameIndex * frameInterval;
    const xml = _shiftSvgStartTime(
      animatorState.svgSource,
      offsetSec,
      animatorState.speed,
    );
    const blob = new Blob([xml], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);

    captureImg.onload = () => {
      if (!offCanvas.width) {
        offCanvas.width = captureImg.naturalWidth || 512;
        offCanvas.height = captureImg.naturalHeight || 512;
      }
      offCtx.clearRect(0, 0, offCanvas.width, offCanvas.height);
      offCtx.drawImage(captureImg, 0, 0);
      URL.revokeObjectURL(url);

      animatorState.frames.push({
        frameIndex,
        dataUrl: offCanvas.toDataURL("image/png"),
      });

      if (progressEl) progressEl.value = frameIndex + 1;
      frameIndex++;
      // Small delay to let browser breathe between frames
      requestAnimationFrame(captureNextFrame);
    };
    captureImg.onerror = () => {
      URL.revokeObjectURL(url);
      frameIndex++;
      requestAnimationFrame(captureNextFrame);
    };
    captureImg.src = url;
  }

  _enableExportButtons(false);
  captureNextFrame();
}

/**
 * Shift SMIL start times so the first frame begins at `offsetSec`.
 * Used to extract individual animation frames for the capture sequence.
 */
function _shiftSvgStartTime(xml, offsetSec, speed) {
  // For the frame snapshot, set dur to a very short value and begin to offsetSec
  // (simplistic: just replace begin="0s" patterns; works for most SMIL SVGs)
  const scaledDur = (1 / speed).toFixed(3);
  return (
    xml
      .replace(/\bbegin\s*=\s*"0s"/g, `begin="${offsetSec.toFixed(3)}s"`)
      .replace(/\bbegin\s*=\s*"0"/g, `begin="${offsetSec.toFixed(3)}s"`)
      // Shorten dur so SMIL reaches the offset frame quickly
      .replace(/\bdur\s*=\s*"([\d.]+)s"/g, (m, d) => `dur="${scaledDur}s"`)
  );
}

// ── Export ─────────────────────────────────────────────────────────────────────

async function _exportZip() {
  if (!animatorState.frames.length) {
    _setStatus("No frames captured yet. Run capture first.");
    return;
  }

  let JSZip;
  try {
    // JSZip available via importmap in index.html
    JSZip = (await import("jszip")).default;
  } catch {
    _setStatus("JSZip not available — check importmap.");
    return;
  }

  const zip = new JSZip();
  const folderName = animatorState.name || "frames";
  const folder = zip.folder(folderName);

  for (const { frameIndex, dataUrl } of animatorState.frames) {
    const base64 = dataUrl.split(",")[1];
    const padded = String(frameIndex).padStart(5, "0");
    folder.file(`frame_${padded}.png`, base64, { base64: true });
  }

  // Add sidecar metadata
  folder.file(
    "metadata.json",
    JSON.stringify(_buildSidecarMetadata(), null, 2),
  );

  const blob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  _downloadBlob(blob, `${folderName}-frames.zip`);
  _setStatus(`Exported ${animatorState.frames.length} frames as ZIP.`);
}

function _exportCmd() {
  const name = animatorState.name || "animation";
  const fps = animatorState.fps;
  const w = 512; // default square — can be extended
  const cmd = [
    `@echo off`,
    `rem SmDeltArt Media Forge — ffmpeg batch converter`,
    `rem Requires: C:/ffmpeg/bin/ffmpeg.exe`,
    `rem Input  : extracted frames ZIP folder`,
    `rem Output : WebM (preferred) + animated WebP + GIF (legacy)`,
    ``,
    `set FFMPEG=C:/ffmpeg/bin/ffmpeg.exe`,
    `set FRAMES=${name}/frame_%%05d.png`,
    `set FPS=${fps}`,
    `set W=${w}`,
    `set NAME=${name}`,
    ``,
    `rem === WebM (square, VP9) ===`,
    `%FFMPEG% -r %FPS% -i %FRAMES% -c:v libvpx-vp9 -b:v 0 -crf 33 -vf "scale=%W%:%W%" -an %NAME%.webm`,
    ``,
    `rem === Animated WebP ===`,
    `%FFMPEG% -r %FPS% -i %FRAMES% -vf "scale=%W%:%W%" -loop 0 %NAME%.webp`,
    ``,
    `rem === GIF (legacy fallback) ===`,
    `%FFMPEG% -r %FPS% -i %FRAMES% -vf "fps=%FPS%,scale=%W%:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" -loop 0 %NAME%.gif`,
    ``,
    `echo Done.`,
    `pause`,
  ].join("\r\n");

  _downloadBlob(new Blob([cmd], { type: "text/plain" }), `${name}-export.cmd`);
  _setStatus(
    "CMD launcher exported. Unzip frames alongside the .cmd file, then run it.",
  );
}

function _exportSidecarJson() {
  const meta = _buildSidecarMetadata();
  _downloadBlob(
    new Blob([JSON.stringify(meta, null, 2)], { type: "application/json" }),
    `${animatorState.name || "animation"}-metadata.json`,
  );
  _setStatus("Sidecar metadata.json exported.");
}

// ── Metadata ──────────────────────────────────────────────────────────────────

function _extractSvgMetadata(xml) {
  const meta = {};
  // Try <dc:title>
  const titleMatch = xml.match(/<dc:title>([^<]+)<\/dc:title>/i);
  if (titleMatch) meta.title = titleMatch[1];
  // Try <dc:creator>
  const creatorMatch = xml.match(/<dc:creator[^>]*>([^<]+)<\/dc:creator>/i);
  if (creatorMatch) meta.creator = creatorMatch[1];
  // Try <!-- comment header — first line after <?xml ?>
  const commentMatch = xml.match(/<!--\s*\n?\s*([^\n]+)/);
  if (commentMatch && !meta.title) meta.title = commentMatch[1].trim();
  return meta;
}

function _detectSvgDuration(xml) {
  // Find the largest dur= value in the SVG
  let maxDur = 0;
  const durRegex = /\bdur\s*=\s*"([\d.]+)s"/g;
  let m;
  while ((m = durRegex.exec(xml)) !== null) {
    const v = parseFloat(m[1]);
    if (v > maxDur) maxDur = v;
  }
  return maxDur > 0 ? maxDur : null;
}

function _buildSidecarMetadata() {
  return {
    tool: "SmDeltArt Media Forge — svgAnimator.js",
    generated: new Date().toISOString(),
    name: animatorState.name,
    duration_s: animatorState.duration,
    fps: animatorState.fps,
    speed: animatorState.speed,
    frame_count: animatorState.frames.length,
    svg_metadata: animatorState.metadata,
    export_formats: {
      preferred: "webm",
      fallback: ["animated-webp", "gif"],
      note: "Run the .cmd launcher alongside unzipped frames to produce WebM/WebP/GIF via local ffmpeg.",
    },
  };
}

// ── Metadata panel render ─────────────────────────────────────────────────────

function _renderMetadataPanel() {
  const panel = document.getElementById("animMetaPanel");
  if (!panel) return;
  const m = animatorState.metadata;
  const rows = Object.entries(m)
    .map(([k, v]) => `<tr><td>${_esc(k)}</td><td>${_esc(String(v))}</td></tr>`)
    .join("");
  panel.innerHTML = rows
    ? `<table class="meta-table"><tbody>${rows}</tbody></table>`
    : '<p class="muted">No embedded metadata found.</p>';
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function _enableExportButtons(enabled) {
  ["animExportZipBtn", "animExportCmdBtn", "animExportMetaBtn"].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = !enabled;
    },
  );
}

function _setStatus(msg) {
  const el = document.getElementById("animStatus");
  if (el) {
    el.textContent = msg;
    el.style.display = "block";
  }
  console.log("[svgAnimator]", msg);
}

function _downloadBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function _esc(str) {
  return str.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}

// ── Public API (for integration from other modules) ───────────────────────────

export {
  animatorState,
  _loadSvgFile as loadSvgFile,
  _play as playSvg,
  _pause as pauseSvg,
  _restart as restartSvg,
  _startCapture as startCapture,
  _exportZip as exportFrameZip,
  _exportCmd as exportCmd,
};
