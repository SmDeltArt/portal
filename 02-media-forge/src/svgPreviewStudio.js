// SVG Preview Studio — canvas banner/logo compositor with SMIL support
// Part of SmΔrt Media Forge (media-forge)

const BRAND_PRESETS = {
  smdeltart: {
    title: "SmΔrt Collection",
    subtitle: "smdeltart.com",
    creator: "BenDes / SmDeltArt",
    copyright: "© 2026 SmDeltArt",
    url: "https://smdeltart.com",
  },
  caddeltai: {
    title: "CAD-AI Support",
    subtitle: "caddeltai.com",
    creator: "BenDes / CadDeltAI SPRL",
    copyright: "© 2026 CadDeltAI SPRL",
    url: "https://caddeltai.com",
  },
  tetrais: {
    title: "TETRΔIS-3D",
    subtitle: "tetrais.caddeltart.com",
    creator: "BenDes / CadDeltAI",
    copyright: "© 2026 CadDeltAI",
    url: "https://tetrais.caddeltart.com",
  },
  "topic-earth": {
    title: "topic.earth",
    subtitle: "Environmental cooperation",
    creator: "BenDes / topic.earth ASBL",
    copyright: "© 2026 topic.earth",
    url: "https://topic.earth",
  },
};

const ALL_VIEW_IDS = [
  "tableView",
  "jsonView",
  "metadataTableView",
  "assetGenerationView",
  "viewerView",
  "svgPreviewStudioView",
];
const ALL_BTN_IDS = [
  "tableViewBtn",
  "jsonViewBtn",
  "metadataTableBtn",
  "assetGenerationBtn",
  "viewerBtn",
  "svgPreviewStudioBtn",
];

const studioState = {
  svgImg: null,
  svgBlobUrl: null,
  svgName: "",
  playing: true,
  phase: 0,
  t0: performance.now(),
  w: 1200,
  h: 630,
  bgMode: "dark",
  bgCustomColor: "#030413",
  titleText: "SmΔrt Collection",
  subtitleText: "smdeltart.com",
  svgX: 0,
  svgY: 0,
  svgScale: 0.8,
  brand: "smdeltart",
  layers: [
    { id: "bg", label: "Background", vis: true },
    { id: "svg", label: "SVG Layer", vis: true },
    { id: "title", label: "Title", vis: true },
    { id: "subtitle", label: "Subtitle", vis: true },
  ],
  rafId: null,
};

let studioCanvas, studioCtx;

document.addEventListener("DOMContentLoaded", () => {
  const view = document.getElementById("svgPreviewStudioView");
  const btn = document.getElementById("svgPreviewStudioBtn");
  if (!view || !btn) return;

  // Tab switching: show studio view, hide all others
  btn.addEventListener("click", () => {
    ALL_VIEW_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.add("hidden");
    });
    ALL_BTN_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove("active");
    });
    view.classList.remove("hidden");
    btn.classList.add("active");
    // Start/resume RAF loop when tab is opened
    if (!studioState.rafId) startStudioLoop();
  });

  // When OTHER tabs are clicked, stop RAF loop to save resources
  ALL_BTN_IDS.filter((id) => id !== "svgPreviewStudioBtn").forEach((id) => {
    const otherBtn = document.getElementById(id);
    if (!otherBtn) return;
    otherBtn.addEventListener("click", () => {
      if (studioState.rafId) {
        cancelAnimationFrame(studioState.rafId);
        studioState.rafId = null;
      }
    });
  });

  setupSvgPreviewStudio();
});

function setupSvgPreviewStudio() {
  studioCanvas = document.getElementById("studioCanvas");
  if (!studioCanvas) return;
  studioCtx = studioCanvas.getContext("2d");

  // Format selector
  const fmtSel = document.getElementById("studioFormat");
  const wIn = document.getElementById("studioW");
  const hIn = document.getElementById("studioH");
  fmtSel?.addEventListener("change", () => {
    if (fmtSel.value !== "custom") {
      const [w, h] = fmtSel.value.split("x").map(Number);
      wIn.value = w;
      hIn.value = h;
    }
    applyStudioFormat();
  });
  wIn?.addEventListener("input", () => {
    fmtSel.value = "custom";
    applyStudioFormat();
  });
  hIn?.addEventListener("input", () => {
    fmtSel.value = "custom";
    applyStudioFormat();
  });

  // SVG file loader
  document
    .getElementById("studioLoadSvgBtn")
    ?.addEventListener("click", () =>
      document.getElementById("studioSvgInput")?.click(),
    );
  document.getElementById("studioSvgInput")?.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const blob = new Blob([ev.target.result], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        if (studioState.svgBlobUrl) URL.revokeObjectURL(studioState.svgBlobUrl);
        studioState.svgImg = img;
        studioState.svgBlobUrl = url;
        studioState.svgName = file.name.replace(/\.svgz?$/i, "");
        studioStatus(`Loaded: ${file.name}`);
        renderLayerTree();
      };
      img.onerror = () => studioStatus("SVG load failed");
      img.src = url;
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  // Bridge to smart-svg-editor
  document.getElementById("studioBridgeBtn")?.addEventListener("click", () => {
    window.open("../../../widgets/smart-svg-editor.html", "_blank");
  });

  // Background
  const bgSel = document.getElementById("studioBgMode");
  const bgColorInp = document.getElementById("studioBgColor");
  bgSel?.addEventListener("change", () => {
    studioState.bgMode = bgSel.value;
    if (bgColorInp)
      bgColorInp.style.display =
        bgSel.value === "custom" ? "inline-block" : "none";
  });
  bgColorInp?.addEventListener("input", () => {
    studioState.bgCustomColor = bgColorInp.value;
  });

  // Brand preset
  document
    .getElementById("studioBrandPreset")
    ?.addEventListener("change", (e) => applyStudioBrandPreset(e.target.value));

  // Text inputs
  document.getElementById("studioTitle")?.addEventListener("input", (e) => {
    studioState.titleText = e.target.value;
  });
  document.getElementById("studioSubtitle")?.addEventListener("input", (e) => {
    studioState.subtitleText = e.target.value;
  });

  // SVG scale + offset
  const scaleRange = document.getElementById("studioSvgScale");
  const scaleVal = document.getElementById("studioSvgScaleVal");
  scaleRange?.addEventListener("input", () => {
    studioState.svgScale = Number(scaleRange.value) / 100;
    if (scaleVal) scaleVal.textContent = scaleRange.value + "%";
  });
  document.getElementById("studioSvgX")?.addEventListener("input", (e) => {
    studioState.svgX = Number(e.target.value);
  });
  document.getElementById("studioSvgY")?.addEventListener("input", (e) => {
    studioState.svgY = Number(e.target.value);
  });

  // Layer tree visibility toggles (event delegation)
  document.getElementById("studioLayerTree")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-vis]");
    if (!btn) return;
    const layer = studioState.layers.find((l) => l.id === btn.dataset.vis);
    if (layer) {
      layer.vis = !layer.vis;
      renderLayerTree();
    }
  });

  // Playback
  document.getElementById("studioPause")?.addEventListener("click", () => {
    studioState.playing = !studioState.playing;
    const pauseBtn = document.getElementById("studioPause");
    if (pauseBtn)
      pauseBtn.textContent = studioState.playing ? "⏸ Pause" : "▶ Play";
    if (studioState.playing)
      studioState.t0 = performance.now() - studioState.phase * 1000;
  });

  // Exports
  document
    .getElementById("studioSavePng")
    ?.addEventListener("click", studioExportPng);
  document
    .getElementById("studioSaveZip")
    ?.addEventListener("click", studioExportZip);
  document
    .getElementById("studioRecWebm")
    ?.addEventListener("click", studioRecordWebm);

  // Canvas drag to move SVG layer
  setupStudioCanvasDrag();

  // Init
  applyStudioFormat();
  applyStudioBrandPreset("smdeltart");
  renderLayerTree();
  // Don't start RAF here — start only when tab is opened (saves resources)
}

function applyStudioBrandPreset(key) {
  const p = BRAND_PRESETS[key];
  if (!p) return;
  studioState.brand = key;
  studioState.titleText = p.title;
  studioState.subtitleText = p.subtitle;
  const titleEl = document.getElementById("studioTitle");
  const subEl = document.getElementById("studioSubtitle");
  if (titleEl) titleEl.value = p.title;
  if (subEl) subEl.value = p.subtitle;
  updateStudioCmdPreview();
}

function applyStudioFormat() {
  const w = parseInt(document.getElementById("studioW")?.value) || 1200;
  const h = parseInt(document.getElementById("studioH")?.value) || 630;
  studioState.w = w;
  studioState.h = h;
  if (studioCanvas) {
    studioCanvas.width = w;
    studioCanvas.height = h;
    studioCanvas.style.maxWidth = Math.min(w, 1100) + "px";
  }
  updateStudioCmdPreview();
}

// ── Draw loop ─────────────────────────────────────────────────────────────────

function startStudioLoop() {
  function loop(now) {
    studioState.rafId = requestAnimationFrame(loop);
    if (studioState.playing) studioState.phase = (now - studioState.t0) / 1000;
    drawStudio();
  }
  loop(performance.now());
}

function drawStudio() {
  if (!studioCtx) return;
  const { w, h, phase } = studioState;
  const ctx = studioCtx;
  ctx.clearRect(0, 0, w, h);

  // BG layer
  if (studioState.layers.find((l) => l.id === "bg")?.vis) {
    if (studioState.bgMode === "dark") {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#04051c");
      g.addColorStop(0.52, "#06133a");
      g.addColorStop(1, "#020312");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Animated grid
      const gs = Math.max(28, Math.min(w, h) * 0.045);
      ctx.save();
      ctx.strokeStyle = "rgba(0,255,255,.1)";
      ctx.lineWidth = 1;
      for (let x = ((phase * 16) % gs) - gs; x < w + gs; x += gs) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = ((phase * 9) % gs) - gs; y < h + gs; y += gs) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();
    } else if (studioState.bgMode === "custom") {
      ctx.fillStyle = studioState.bgCustomColor;
      ctx.fillRect(0, 0, w, h);
    }
    // 'transparent' → nothing drawn
  }

  // SVG layer — SMIL animates inside the browser's image render pipeline on each drawImage call
  if (
    studioState.layers.find((l) => l.id === "svg")?.vis &&
    studioState.svgImg
  ) {
    const side = Math.min(w, h) * studioState.svgScale;
    const sx = w / 2 - side / 2 + studioState.svgX;
    const sy = h / 2 - side / 2 + studioState.svgY;
    ctx.drawImage(studioState.svgImg, sx, sy, side, side);
  }

  // Title layer
  if (
    studioState.layers.find((l) => l.id === "title")?.vis &&
    studioState.titleText
  ) {
    const sz = Math.min(w * 0.065, h * 0.11, 80);
    drawStudioNeonText(
      ctx,
      studioState.titleText,
      w / 2,
      h * 0.13,
      sz,
      w * 0.85,
      phase,
    );
  }

  // Subtitle layer
  if (
    studioState.layers.find((l) => l.id === "subtitle")?.vis &&
    studioState.subtitleText
  ) {
    const sz = Math.min(w * 0.028, h * 0.05, 32);
    ctx.save();
    ctx.font = `700 ${sz}px Segoe UI,Arial,sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,255,255,.85)";
    ctx.shadowColor = "#00ffff";
    ctx.shadowBlur = 8;
    ctx.fillText(studioState.subtitleText, w / 2, h * 0.9, w * 0.8);
    ctx.restore();
  }
}

function drawStudioNeonText(ctx, text, x, y, size, maxW, t) {
  ctx.save();
  ctx.font = `900 ${size}px Arial Black,Segoe UI,sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "#00ffff";
  ctx.shadowBlur = size * 0.22;
  const drift = (t * 0.18) % 1;
  const colors = [
    "#ff2bd6",
    "#ff7a00",
    "#ffe94d",
    "#60ff00",
    "#00ffff",
    "#4f7cff",
    "#ff2bd6",
  ];
  const g = ctx.createLinearGradient(x - maxW / 2, 0, x + maxW / 2, 0);
  for (let i = 0; i <= 6; i++) {
    const p = i / 6;
    const idx = Math.floor(((p + drift) % 1) * (colors.length - 1));
    g.addColorStop(p, colors[idx] || colors[0]);
  }
  ctx.fillStyle = g;
  ctx.lineWidth = Math.max(1, size * 0.04);
  ctx.strokeStyle = "#eafcff";
  ctx.strokeText(text, x, y, maxW);
  ctx.fillText(text, x, y, maxW);
  ctx.restore();
}

// ── Layer tree ────────────────────────────────────────────────────────────────

function renderLayerTree() {
  const ul = document.getElementById("studioLayerTree");
  if (!ul) return;
  ul.innerHTML = "";
  studioState.layers
    .slice()
    .reverse()
    .forEach((layer) => {
      const li = document.createElement("li");
      li.className = "layer-item";
      li.innerHTML =
        `<button class="layer-vis-btn" data-vis="${layer.id}" title="Toggle">${layer.vis ? "👁" : "🚫"}</button>` +
        `<span class="layer-label">${layer.label}</span>`;
      ul.appendChild(li);
    });
}

// ── Canvas drag (moves SVG layer) ─────────────────────────────────────────────

function setupStudioCanvasDrag() {
  if (!studioCanvas) return;
  let dragging = false,
    startX,
    startY,
    startSvgX,
    startSvgY;

  studioCanvas.addEventListener("mousedown", (e) => {
    if (!studioState.svgImg) return;
    dragging = true;
    const rect = studioCanvas.getBoundingClientRect();
    startX = (e.clientX - rect.left) * (studioState.w / rect.width);
    startY = (e.clientY - rect.top) * (studioState.h / rect.height);
    startSvgX = studioState.svgX;
    startSvgY = studioState.svgY;
    studioCanvas.style.cursor = "grabbing";
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging || !studioCanvas) return;
    const rect = studioCanvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (studioState.w / rect.width);
    const cy = (e.clientY - rect.top) * (studioState.h / rect.height);
    studioState.svgX = Math.round(startSvgX + cx - startX);
    studioState.svgY = Math.round(startSvgY + cy - startY);
    const xInp = document.getElementById("studioSvgX");
    const yInp = document.getElementById("studioSvgY");
    if (xInp) xInp.value = studioState.svgX;
    if (yInp) yInp.value = studioState.svgY;
  });
  window.addEventListener("mouseup", () => {
    dragging = false;
    if (studioCanvas) studioCanvas.style.cursor = "grab";
  });
  studioCanvas.style.cursor = "grab";
}

// ── Exports ───────────────────────────────────────────────────────────────────

function studioStatus(msg) {
  const el = document.getElementById("studioStatus");
  if (el) el.textContent = msg;
}

function studioGetMeta() {
  return BRAND_PRESETS[studioState.brand] || BRAND_PRESETS.smdeltart;
}

function studioBuildFilename(variant = "banner") {
  const brand = studioState.brand;
  const name = studioState.svgName || brand;
  return `${name}-${variant}-${studioState.w}x${studioState.h}`;
}

function updateStudioCmdPreview() {
  const el = document.getElementById("studioCmdPreview");
  if (!el) return;
  const meta = studioGetMeta();
  const base = studioBuildFilename();
  const fps = document.getElementById("studioFps")?.value || 12;
  const w = studioState.w,
    h = studioState.h;
  el.textContent =
    `Brand folder target: brand/banner/${base}-animated.webp\n\n` +
    `make-gif.cmd:\n  ffmpeg -y -framerate ${fps} -i frames\\frame_%04d.png \\\n` +
    `    -vf "fps=${fps},scale=${w}:${h}:flags=lanczos,split[a][b];[a]palettegen=max_colors=256[p];[b][p]paletteuse" \\\n` +
    `    -loop 0 ${base}.gif\n\n` +
    `make-webp.cmd (with brand metadata):\n  ffmpeg -y -framerate ${fps} -i frames\\frame_%04d.png \\\n` +
    `    -vf "fps=${fps},scale=${w}:${h}:flags=lanczos" \\\n` +
    `    -metadata title="${meta.title}" \\\n` +
    `    -metadata artist="${meta.creator}" \\\n` +
    `    -metadata copyright="${meta.copyright}" \\\n` +
    `    -loop 0 -lossless 0 -q:v 75 ${base}-animated.webp`;
}

function studioDownload(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

function studioExportPng() {
  drawStudio();
  studioCanvas.toBlob((blob) => {
    studioDownload(blob, studioBuildFilename("preview") + ".png");
    studioStatus("PNG saved ✓");
  }, "image/png");
}

async function studioExportZip() {
  const btn = document.getElementById("studioSaveZip");
  if (btn) btn.disabled = true;
  const N = parseInt(document.getElementById("studioFrameCount")?.value) || 72;
  const fps = parseInt(document.getElementById("studioFps")?.value) || 12;
  const meta = studioGetMeta();
  const base = studioBuildFilename();
  const w = studioState.w,
    h = studioState.h;

  // Dynamic import for JSZip (available via importmap)
  const JSZipMod = await import("jszip");
  const JSZip = JSZipMod.default ?? JSZipMod;
  const zip = new JSZip();
  const framesFolder = zip.folder("frames");

  const wasPlaying = studioState.playing;
  studioState.playing = false;
  const progEl = document.getElementById("studioProgress");

  for (let i = 0; i < N; i++) {
    studioState.phase = i / fps;
    drawStudio();
    const blob = await new Promise((r) => studioCanvas.toBlob(r, "image/png"));
    framesFolder.file(`frame_${String(i).padStart(4, "0")}.png`, blob);
    if (progEl) progEl.style.width = (((i + 1) / N) * 100).toFixed(1) + "%";
    if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0));
  }

  // CMD files with brand metadata embedded via ffmpeg -metadata flags
  zip.file(
    "make-gif.cmd",
    `@echo off\r\nset FF=c:\\ffmpeg\\bin\\ffmpeg.exe\r\n` +
      `if not exist "%FF%" (echo ERROR: ffmpeg not found & pause & exit /b 1)\r\n` +
      `cd /d "%~dp0"\r\n"%FF%" -y -framerate ${fps} -i "frames\\frame_%%04d.png" ` +
      `-vf "fps=${fps},scale=${w}:${h}:flags=lanczos,split[a][b];[a]palettegen=max_colors=256[p];[b][p]paletteuse=dither=bayer:bayer_scale=3" ` +
      `-loop 0 "${base}.gif"\r\necho GIF done.\r\npause\r\n`,
  );
  zip.file(
    "make-webp.cmd",
    `@echo off\r\nset FF=c:\\ffmpeg\\bin\\ffmpeg.exe\r\n` +
      `if not exist "%FF%" (echo ERROR: ffmpeg not found & pause & exit /b 1)\r\n` +
      `cd /d "%~dp0"\r\n"%FF%" -y -framerate ${fps} -i "frames\\frame_%%04d.png" ` +
      `-vf "fps=${fps},scale=${w}:${h}:flags=lanczos" ` +
      `-metadata title="${meta.title}" -metadata artist="${meta.creator}" -metadata copyright="${meta.copyright}" ` +
      `-loop 0 -lossless 0 -q:v 75 "${base}-animated.webp"\r\necho Animated WebP done.\r\npause\r\n`,
  );
  zip.file(
    "make-all.cmd",
    "@echo off\r\ncall make-gif.cmd\r\ncall make-webp.cmd\r\n",
  );
  zip.file(
    "metadata.json",
    JSON.stringify(
      {
        slug: base,
        brand: studioState.brand,
        ...meta,
        size: `${w}x${h}`,
        fps,
        frames: N,
        date: new Date().toISOString().slice(0, 10),
        brandFolder: `brand/banner/${base}-animated.webp`,
      },
      null,
      2,
    ),
  );

  const zipBlob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
  });
  studioDownload(zipBlob, `${base}-frames.zip`);

  if (wasPlaying) {
    studioState.playing = true;
    studioState.t0 = performance.now() - studioState.phase * 1000;
  }
  if (progEl) progEl.style.width = "0";
  studioStatus("ZIP + CMDs saved ✓");
  if (btn) btn.disabled = false;
}

function studioRecordWebm() {
  if (!window.MediaRecorder || !studioCanvas.captureStream) {
    studioStatus("MediaRecorder not supported");
    return;
  }
  const btn = document.getElementById("studioRecWebm");
  if (btn) btn.disabled = true;
  const fps = Math.min(
    30,
    parseInt(document.getElementById("studioFps")?.value) || 12,
  );
  const base = studioBuildFilename();
  const mimeType = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(studioCanvas.captureStream(fps), {
    mimeType,
    videoBitsPerSecond: 5_000_000,
  });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    studioDownload(new Blob(chunks, { type: "video/webm" }), `${base}.webm`);
    studioStatus("WebM saved ✓");
    if (btn) btn.disabled = false;
  };
  rec.start();
  studioStatus("Recording 9s WebM…");
  setTimeout(() => rec.state === "recording" && rec.stop(), 9000);
}
