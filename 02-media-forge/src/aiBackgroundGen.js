// CAD-AI Protection Suite - AI Background Generator (Simple Version)
// Cloned from AI SVG Generator flow

const aiBgState = {
  format: "png",
  width: 800,
  height: 600,
  transparent: true,
  colorMode: "solid", // 'solid' or 'gradient'
  solidColor: "#1e40af",
  gradColor1: "#1e40af",
  gradColor2: "#7c3aed",
  gradientType: "linear", // 'linear' or 'radial'
  gradientAngle: 45,
  opacity: 100,
  style: "gradient",
  template: "none",
  useAiGeneration: false,
  aiPrompt: "",
  generatedImage: null,
};

// Initialize AI Background Generator
export function initAiBackgroundGenerator() {
  const bgBtn = document.getElementById("aiBackgroundGeneratorBtn");
  if (!document.getElementById("aiBgGeneratorModal")) {
    createAiBgGeneratorModal();
  }
  if (bgBtn) {
    bgBtn.addEventListener("click", openAiBgGeneratorModal);
  }
}

// Make it globally available
window.initAiBackgroundGenerator = initAiBackgroundGenerator;

function createAiBgGeneratorModal() {
  if (document.getElementById("aiBgGeneratorModal")) return;

  const container = document.getElementById("aiBgInlineContainer");
  const modal = document.createElement("div");
  modal.id = "aiBgGeneratorModal";
  modal.className = "ai-svg-inline-panel hidden";
  modal.innerHTML = `
        <div class="ai-inline-grid">
            <!-- LEFT col: all settings full-width -->
            <div class="ai-inline-col ai-inline-controls">
                <div class="ai-col-label">⚙️ Settings</div>
                <div class="ai-ctrl-2col">
                    <div class="control-group">
                        <label for="aiBgFormat">Format:</label>
                        <select id="aiBgFormat">
                            <option value="png" selected>PNG</option>
                            <option value="jpg">JPG</option>
                            <option value="webp">WebP</option>
                            <option value="svg">SVG</option>
                        </select>
                    </div>
                    <div class="control-group">
                        <label for="aiBgSize">Size:</label>
                        <select id="aiBgSize">
                            <optgroup label="Standard">
                                <option value="1920x1080">1920×1080 (Full HD)</option>
                                <option value="1280x720">1280×720 (HD)</option>
                                <option value="800x600" selected>800×600 (SVGA)</option>
                            </optgroup>
                            <optgroup label="POT">
                                <option value="2048x2048">2048×2048</option>
                                <option value="1024x1024">1024×1024</option>
                                <option value="512x512">512×512</option>
                            </optgroup>
                            <optgroup label="Sphere">
                                <option value="2048x1024">2048×1024</option>
                                <option value="1024x512">1024×512</option>
                            </optgroup>
                        </select>
                    </div>
                </div>
                <div class="ai-ctrl-2col">
                    <div class="control-group">
                        <label><input type="checkbox" id="aiBgTransparent" checked> Transparent BG</label>
                    </div>
                    <div class="control-group">
                        <label>Color Mode:</label>
                        <div style="display:flex;gap:12px;">
                            <label><input type="radio" name="aiBgColorMode" value="solid" checked> Solid</label>
                            <label><input type="radio" name="aiBgColorMode" value="gradient"> Gradient</label>
                        </div>
                    </div>
                </div>
                <div id="aiBgSolidControls" class="control-group ai-ctrl-full">
                    <label for="aiBgSolidColor">Solid Color:</label>
                    <input type="color" id="aiBgSolidColor" value="#1e40af" style="height:32px;width:100%;">
                </div>
                <div id="aiBgGradientControls" class="ai-ctrl-2col" style="display:none;">
                    <div class="control-group">
                        <label for="aiBgGradColor1">Color 1:</label>
                        <input type="color" id="aiBgGradColor1" value="#1e40af" style="height:32px;width:100%;">
                    </div>
                    <div class="control-group">
                        <label for="aiBgGradColor2">Color 2:</label>
                        <input type="color" id="aiBgGradColor2" value="#7c3aed" style="height:32px;width:100%;">
                    </div>
                </div>
                <div class="control-group ai-ctrl-full">
                    <label for="aiBgOpacity">Opacity:</label>
                    <div class="range-with-value">
                        <input type="range" id="aiBgOpacity" min="0" max="100" value="100">
                        <span id="aiBgOpacityValue">100</span>%
                    </div>
                </div>
                <div id="aiBgGradientTypeRow" class="ai-ctrl-2col" style="display:none;">
                    <div class="control-group">
                        <label for="aiBgGradientType">Type:</label>
                        <select id="aiBgGradientType">
                            <option value="linear" selected>Linear</option>
                            <option value="radial">Radial</option>
                        </select>
                    </div>
                    <div class="control-group">
                        <label for="aiBgGradientAngle">Angle:</label>
                        <div class="range-with-value">
                            <input type="range" id="aiBgGradientAngle" min="0" max="360" value="45">
                            <span id="aiBgGradientAngleValue">45</span>°
                        </div>
                    </div>
                </div>
                <div class="control-group ai-ctrl-full">
                    <label for="aiBgTemplate">Template:</label>
                    <select id="aiBgTemplate">
                        <option value="none" selected>⚪ None</option>
                        <option value="sky">☁️ Sky</option>
                        <option value="galaxy">🌌 Galaxy</option>
                        <option value="sunset">🌅 Sunset</option>
                        <option value="ocean">🌊 Ocean</option>
                        <option value="space">🚀 Space</option>
                        <option value="abstract">🎨 Abstract</option>
                        <option value="matrix">💚 Matrix</option>
                        <option value="scifi">🛸 Sci-Fi</option>
                    </select>
                </div>
                <div class="control-group ai-ctrl-full">
                    <label><input type="checkbox" id="aiBgUseAi"> 🤖 Use AI Generation</label>
                </div>
                <div id="aiBgAiPromptSection" class="control-group ai-ctrl-full" style="display:none;">
                    <label for="aiBgAiPrompt">AI Prompt:</label>
                    <input type="text" id="aiBgAiPrompt" placeholder="Describe your background...">
                </div>
            </div>
            <!-- RIGHT col: preview + side-by-side action buttons -->
            <div class="ai-inline-col ai-inline-preview">
                <div class="ai-col-label">🖼 Preview</div>
                <div id="aiBgPreviewContainer" class="ai-preview-box">
                    <canvas id="aiBgPreviewCanvas" width="800" height="600" style="max-width:100%;height:auto;display:block;"></canvas>
                </div>
                <div class="ai-action-row">
                    <button id="generateAiBgBtn" class="primary-btn">🎨 Generate</button>
                    <button id="useGeneratedBgBtn" class="primary-btn" disabled>✅ Use BG</button>
                </div>
                <div class="ai-download-section" style="display:none;margin-top:6px;">
                    <div class="ai-download-formats" id="aiBgDownloadButtons"></div>
                </div>
            </div>
        </div>
        <button id="closeAiBgGeneratorBtn" class="ai-inline-close" title="Close panel">✕ Close</button>
    `;

  (container || document.body).appendChild(modal);
  setupAiBgGeneratorEventListeners();
}
function setupAiBgGeneratorEventListeners() {
  // Close button
  document
    .getElementById("closeAiBgGeneratorBtn")
    ?.addEventListener("click", closeAiBgGeneratorModal);

  // Format selector
  const formatSelect = document.getElementById("aiBgFormat");
  formatSelect?.addEventListener("change", (e) => {
    aiBgState.format = e.target.value;
    // Hide transparent checkbox for JPG
    const transparentCheckbox = document.getElementById("aiBgTransparent");
    const transparentRow = transparentCheckbox?.closest(".control-row");
    if (transparentRow) {
      transparentRow.style.display = e.target.value === "jpg" ? "none" : "flex";
    }
    updatePreview();
    updateDownloadButtons();
  });

  // Size selector
  const sizeSelect = document.getElementById("aiBgSize");
  sizeSelect?.addEventListener("change", (e) => {
    const [width, height] = e.target.value.split("x").map(Number);
    aiBgState.width = width;
    aiBgState.height = height;
    const canvas = document.getElementById("aiBgPreviewCanvas");
    if (canvas) {
      canvas.width = width;
      canvas.height = height;
    }
    updatePreview();
  });

  // Transparent checkbox
  document
    .getElementById("aiBgTransparent")
    ?.addEventListener("change", (e) => {
      aiBgState.transparent = e.target.checked;
      updatePreview();
    });

  // Color mode radio buttons
  const colorModeRadios = document.querySelectorAll(
    'input[name="aiBgColorMode"]',
  );
  colorModeRadios.forEach((radio) => {
    radio.addEventListener("change", (e) => {
      aiBgState.colorMode = e.target.value;
      const solidControls = document.getElementById("aiBgSolidControls");
      const gradientControls = document.getElementById("aiBgGradientControls");
      const gradientTypeRow = document.getElementById("aiBgGradientTypeRow");

      if (e.target.value === "solid") {
        solidControls.style.display = "flex";
        gradientControls.style.display = "none";
        gradientTypeRow.style.display = "none";
      } else {
        solidControls.style.display = "none";
        gradientControls.style.display = "flex";
        gradientTypeRow.style.display = "flex";
      }
      updatePreview();
    });
  });

  // Solid color
  document.getElementById("aiBgSolidColor")?.addEventListener("input", (e) => {
    aiBgState.solidColor = e.target.value;
    updatePreview();
  });

  // Gradient colors
  document.getElementById("aiBgGradColor1")?.addEventListener("input", (e) => {
    aiBgState.gradColor1 = e.target.value;
    updatePreview();
  });

  document.getElementById("aiBgGradColor2")?.addEventListener("input", (e) => {
    aiBgState.gradColor2 = e.target.value;
    updatePreview();
  });

  // Opacity slider
  const opacitySlider = document.getElementById("aiBgOpacity");
  const opacityValue = document.getElementById("aiBgOpacityValue");
  opacitySlider?.addEventListener("input", (e) => {
    aiBgState.opacity = parseInt(e.target.value);
    if (opacityValue) opacityValue.textContent = e.target.value;
    updatePreview();
  });

  // Gradient type
  document
    .getElementById("aiBgGradientType")
    ?.addEventListener("change", (e) => {
      aiBgState.gradientType = e.target.value;
      updatePreview();
    });

  // Gradient angle
  const angleSlider = document.getElementById("aiBgGradientAngle");
  const angleValue = document.getElementById("aiBgGradientAngleValue");
  angleSlider?.addEventListener("input", (e) => {
    aiBgState.gradientAngle = parseInt(e.target.value);
    if (angleValue) angleValue.textContent = e.target.value;
    updatePreview();
  });

  // Template selector
  document.getElementById("aiBgTemplate")?.addEventListener("change", (e) => {
    aiBgState.template = e.target.value;
    updatePreview();
  });

  // AI Generation checkbox
  document.getElementById("aiBgUseAi")?.addEventListener("change", (e) => {
    aiBgState.useAiGeneration = e.target.checked;
    const promptSection = document.getElementById("aiBgAiPromptSection");
    if (promptSection) {
      promptSection.style.display = e.target.checked ? "block" : "none";
    }
  });

  // AI Prompt input
  document.getElementById("aiBgAiPrompt")?.addEventListener("input", (e) => {
    aiBgState.aiPrompt = e.target.value;
  });

  // Generate button
  document
    .getElementById("generateAiBgBtn")
    ?.addEventListener("click", generateBackground);

  // Use button
  document
    .getElementById("useGeneratedBgBtn")
    ?.addEventListener("click", useGeneratedBackground);

  // Download buttons will be added dynamically when generated

  // Initialize preview
  updatePreview();
}

function updatePreview() {
  const canvas = document.getElementById("aiBgPreviewCanvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const {
    width,
    height,
    colorMode,
    solidColor,
    gradColor1,
    gradColor2,
    gradientType,
    gradientAngle,
    opacity,
    transparent,
  } = aiBgState;

  // Clear canvas
  ctx.clearRect(0, 0, width, height);

  // Apply transparency
  if (!transparent || aiBgState.format === "jpg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }

  // Apply color/gradient
  const alpha = opacity / 100;

  if (colorMode === "solid") {
    const rgb = hexToRgb(solidColor);
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.fillRect(0, 0, width, height);
  } else {
    let gradient;
    if (gradientType === "linear") {
      const angleRad = ((gradientAngle - 90) * Math.PI) / 180;
      const x1 = width / 2 + (Math.cos(angleRad) * width) / 2;
      const y1 = height / 2 + (Math.sin(angleRad) * height) / 2;
      const x2 = width / 2 - (Math.cos(angleRad) * width) / 2;
      const y2 = height / 2 - (Math.sin(angleRad) * height) / 2;
      gradient = ctx.createLinearGradient(x1, y1, x2, y2);
    } else {
      gradient = ctx.createRadialGradient(
        width / 2,
        height / 2,
        0,
        width / 2,
        height / 2,
        Math.max(width, height) / 2,
      );
    }

    const rgb1 = hexToRgb(gradColor1);
    const rgb2 = hexToRgb(gradColor2);
    gradient.addColorStop(0, `rgba(${rgb1.r}, ${rgb1.g}, ${rgb1.b}, ${alpha})`);
    gradient.addColorStop(1, `rgba(${rgb2.r}, ${rgb2.g}, ${rgb2.b}, ${alpha})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }

  // Add simple template effects
  addTemplateEffect(ctx, width, height);
}

function addTemplateEffect(ctx, width, height) {
  const template = aiBgState.template;
  ctx.save();

  switch (template) {
    case "none":
      // No effects
      break;

    case "sky":
      // Simple clouds
      ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
      for (let i = 0; i < 5; i++) {
        const x = (width / 5) * i;
        const y = height * 0.2 + Math.random() * height * 0.3;
        ctx.beginPath();
        ctx.arc(x, y, 40, 0, Math.PI * 2);
        ctx.arc(x + 30, y, 50, 0, Math.PI * 2);
        ctx.arc(x + 60, y, 40, 0, Math.PI * 2);
        ctx.fill();
      }
      break;

    case "galaxy":
      // Stars
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      for (let i = 0; i < 50; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        ctx.fillRect(x, y, 2, 2);
      }
      break;

    case "sunset":
      // Sun circle
      ctx.fillStyle = "rgba(255, 200, 100, 0.6)";
      ctx.beginPath();
      ctx.arc(width * 0.8, height * 0.3, 60, 0, Math.PI * 2);
      ctx.fill();
      break;

    case "ocean":
      // Waves
      ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const y = height * (0.5 + i * 0.15);
        for (let x = 0; x < width; x += 20) {
          const waveY = y + Math.sin(x / 50 + i) * 10;
          if (x === 0) ctx.moveTo(x, waveY);
          else ctx.lineTo(x, waveY);
        }
        ctx.stroke();
      }
      break;

    case "space":
      // Multiple stars
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      for (let i = 0; i < 100; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        const size = Math.random() * 3;
        ctx.fillRect(x, y, size, size);
      }
      break;

    case "abstract":
      // Circles
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = `rgba(${Math.random() * 255}, ${Math.random() * 255}, ${Math.random() * 255}, 0.3)`;
        ctx.beginPath();
        ctx.arc(
          Math.random() * width,
          Math.random() * height,
          Math.random() * 100 + 50,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      break;

    case "matrix":
      // Matrix-style falling characters
      ctx.fillStyle = "rgba(0, 255, 0, 0.8)";
      ctx.font = "14px monospace";
      for (let col = 0; col < width / 20; col++) {
        const x = col * 20;
        for (let i = 0; i < 30; i++) {
          const y = Math.random() * height;
          const char = String.fromCharCode(0x30a0 + Math.random() * 96);
          ctx.globalAlpha = Math.random() * 0.8;
          ctx.fillText(char, x, y);
        }
      }
      ctx.globalAlpha = 1;
      break;

    case "scifi":
      // Sci-fi hexagonal grid
      ctx.strokeStyle = "rgba(0, 255, 255, 0.3)";
      ctx.lineWidth = 1;
      const hexSize = 40;
      for (let row = 0; row < height / (hexSize * 1.5); row++) {
        for (let col = 0; col < width / (hexSize * Math.sqrt(3)); col++) {
          const x =
            col * hexSize * Math.sqrt(3) +
            ((row % 2) * hexSize * Math.sqrt(3)) / 2;
          const y = row * hexSize * 1.5;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const hx = x + hexSize * Math.cos(angle);
            const hy = y + hexSize * Math.sin(angle);
            if (i === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      // Add glowing circles
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = "rgba(0, 255, 255, 0.1)";
        ctx.beginPath();
        ctx.arc(
          Math.random() * width,
          Math.random() * height,
          60,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      break;

    case "graffiti":
      // Graffiti-style splashes
      const colors = ["#ff00ff", "#00ffff", "#ffff00", "#ff6600"];
      // Spray paint splatters
      for (let i = 0; i < 15; i++) {
        const cx = Math.random() * width;
        const cy = Math.random() * height;
        const color = colors[Math.floor(Math.random() * colors.length)];
        // Main splatter
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.arc(cx, cy, 20 + Math.random() * 30, 0, Math.PI * 2);
        ctx.fill();
        // Small dots around
        ctx.globalAlpha = 0.6;
        for (let j = 0; j < 5; j++) {
          ctx.beginPath();
          ctx.arc(
            cx + (Math.random() - 0.5) * 60,
            cy + (Math.random() - 0.5) * 60,
            3 + Math.random() * 5,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      // Drips
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 8; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height * 0.3;
        const color = colors[Math.floor(Math.random() * 3)];
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 8, 50 + Math.random() * 100);
      }
      ctx.globalAlpha = 1;
      break;
  }

  ctx.restore();
}

function generateSvgBackground() {
  const {
    width,
    height,
    colorMode,
    solidColor,
    gradColor1,
    gradColor2,
    gradientType,
    gradientAngle,
    opacity,
    transparent,
    template,
  } = aiBgState;

  // Create SVG
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;

  // Add defs for gradients and effects
  svg += "<defs>";

  if (colorMode === "gradient") {
    const alpha = opacity / 100;
    const rgb1 = hexToRgb(gradColor1);
    const rgb2 = hexToRgb(gradColor2);

    if (gradientType === "linear") {
      const angleRad = ((gradientAngle - 90) * Math.PI) / 180;
      const x1 = 50 + Math.cos(angleRad) * 50;
      const y1 = 50 + Math.sin(angleRad) * 50;
      const x2 = 50 - Math.cos(angleRad) * 50;
      const y2 = 50 - Math.sin(angleRad) * 50;

      svg += `<linearGradient id="bgGrad" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">`;
      svg += `<stop offset="0%" stop-color="rgb(${rgb1.r},${rgb1.g},${rgb1.b})" stop-opacity="${alpha}"/>`;
      svg += `<stop offset="100%" stop-color="rgb(${rgb2.r},${rgb2.g},${rgb2.b})" stop-opacity="${alpha}"/>`;
      svg += "</linearGradient>";
    } else {
      svg += `<radialGradient id="bgGrad" cx="50%" cy="50%" r="50%">`;
      svg += `<stop offset="0%" stop-color="rgb(${rgb1.r},${rgb1.g},${rgb1.b})" stop-opacity="${alpha}"/>`;
      svg += `<stop offset="100%" stop-color="rgb(${rgb2.r},${rgb2.g},${rgb2.b})" stop-opacity="${alpha}"/>`;
      svg += "</radialGradient>";
    }
  }

  svg += "</defs>";

  // Background rectangle
  if (!transparent) {
    svg += `<rect width="${width}" height="${height}" fill="#ffffff"/>`;
  }

  // Main color/gradient rectangle
  if (colorMode === "solid") {
    const alpha = opacity / 100;
    const rgb = hexToRgb(solidColor);
    svg += `<rect width="${width}" height="${height}" fill="rgb(${rgb.r},${rgb.g},${rgb.b})" opacity="${alpha}"/>`;
  } else {
    svg += `<rect width="${width}" height="${height}" fill="url(#bgGrad)"/>`;
  }

  // Add template effects
  svg += generateSvgTemplateEffects(width, height, template);

  svg += "</svg>";

  // Convert to data URL
  return "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
}

function generateSvgTemplateEffects(width, height, template) {
  let effects = "";

  switch (template) {
    case "none":
      // No effects
      break;

    case "sky":
      // Cloud shapes
      for (let i = 0; i < 5; i++) {
        const x = (width / 5) * i;
        const y = height * 0.2 + Math.random() * height * 0.3;
        effects += `<g opacity="0.3" fill="white">`;
        effects += `<circle cx="${x}" cy="${y}" r="40"/>`;
        effects += `<circle cx="${x + 30}" cy="${y}" r="50"/>`;
        effects += `<circle cx="${x + 60}" cy="${y}" r="40"/>`;
        effects += "</g>";
      }
      break;

    case "galaxy":
      // Stars
      effects += '<g fill="white" opacity="0.8">';
      for (let i = 0; i < 50; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        effects += `<rect x="${x}" y="${y}" width="2" height="2"/>`;
      }
      effects += "</g>";
      break;

    case "sunset":
      // Sun
      effects += `<circle cx="${width * 0.8}" cy="${height * 0.3}" r="60" fill="rgba(255, 200, 100, 0.6)"/>`;
      break;

    case "ocean":
      // Waves
      effects +=
        '<g stroke="white" stroke-width="3" fill="none" opacity="0.3">';
      for (let i = 0; i < 3; i++) {
        const y = height * (0.5 + i * 0.15);
        let path = `M 0 ${y}`;
        for (let x = 0; x < width; x += 20) {
          const waveY = y + Math.sin(x / 50 + i) * 10;
          path += ` L ${x} ${waveY}`;
        }
        effects += `<path d="${path}"/>`;
      }
      effects += "</g>";
      break;

    case "space":
      // Many stars
      effects += '<g fill="white" opacity="0.9">';
      for (let i = 0; i < 100; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        const size = Math.random() * 3;
        effects += `<rect x="${x}" y="${y}" width="${size}" height="${size}"/>`;
      }
      effects += "</g>";
      break;

    case "abstract":
      // Random circles
      for (let i = 0; i < 5; i++) {
        const cx = Math.random() * width;
        const cy = Math.random() * height;
        const r = Math.random() * 100 + 50;
        const color = `rgb(${Math.random() * 255},${Math.random() * 255},${Math.random() * 255})`;
        effects += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="0.3"/>`;
      }
      break;

    case "matrix":
      // Matrix-style falling characters
      effects +=
        '<g fill="#00ff00" opacity="0.8" font-family="monospace" font-size="14">';
      for (let col = 0; col < width / 20; col++) {
        const x = col * 20;
        for (let i = 0; i < 30; i++) {
          const y = Math.random() * height;
          const char = String.fromCharCode(0x30a0 + Math.random() * 96);
          effects += `<text x="${x}" y="${y}" opacity="${Math.random() * 0.8}">${char}</text>`;
        }
      }
      effects += "</g>";
      break;

    case "scifi":
      // Sci-fi hexagonal grid pattern
      effects +=
        '<g stroke="#00ffff" stroke-width="1" fill="none" opacity="0.3">';
      const hexSize = 40;
      for (let row = 0; row < height / (hexSize * 1.5); row++) {
        for (let col = 0; col < width / (hexSize * Math.sqrt(3)); col++) {
          const x =
            col * hexSize * Math.sqrt(3) +
            ((row % 2) * hexSize * Math.sqrt(3)) / 2;
          const y = row * hexSize * 1.5;
          effects += `<polygon points="${x},${y - hexSize} ${x + hexSize * 0.866},${y - hexSize * 0.5} ${x + hexSize * 0.866},${y + hexSize * 0.5} ${x},${y + hexSize} ${x - hexSize * 0.866},${y + hexSize * 0.5} ${x - hexSize * 0.866},${y - hexSize * 0.5}"/>`;
        }
      }
      effects += "</g>";
      // Add glowing circles
      for (let i = 0; i < 3; i++) {
        const cx = Math.random() * width;
        const cy = Math.random() * height;
        effects += `<circle cx="${cx}" cy="${cy}" r="60" fill="#00ffff" opacity="0.1"/>`;
      }
      break;

    case "graffiti":
      // Graffiti-style splashes and drips
      effects += '<g opacity="0.6">';
      // Spray paint splatters
      for (let i = 0; i < 15; i++) {
        const cx = Math.random() * width;
        const cy = Math.random() * height;
        const color = ["#ff00ff", "#00ffff", "#ffff00", "#ff6600"][
          Math.floor(Math.random() * 4)
        ];
        // Main splatter
        effects += `<circle cx="${cx}" cy="${cy}" r="${20 + Math.random() * 30}" fill="${color}" opacity="0.4"/>`;
        // Small dots around
        for (let j = 0; j < 5; j++) {
          const dx = cx + (Math.random() - 0.5) * 60;
          const dy = cy + (Math.random() - 0.5) * 60;
          effects += `<circle cx="${dx}" cy="${dy}" r="${3 + Math.random() * 5}" fill="${color}" opacity="0.6"/>`;
        }
      }
      // Drips
      for (let i = 0; i < 8; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height * 0.3;
        const color = ["#ff00ff", "#00ffff", "#ffff00"][
          Math.floor(Math.random() * 3)
        ];
        const dripHeight = 50 + Math.random() * 100;
        effects += `<rect x="${x}" y="${y}" width="8" height="${dripHeight}" fill="${color}" opacity="0.5" rx="4"/>`;
      }
      effects += "</g>";
      break;
  }

  return effects;
}

function generateBackground() {
  const canvas = document.getElementById("aiBgPreviewCanvas");
  if (!canvas) return;

  const generateBtn = document.getElementById("generateAiBgBtn");
  if (generateBtn) {
    generateBtn.disabled = true;
    generateBtn.textContent = aiBgState.useAiGeneration
      ? "🤖 AI Generating..."
      : "🎨 Generating...";
  }

  // Check if AI generation is enabled
  if (aiBgState.useAiGeneration) {
    // Build AI prompt
    let prompt = aiBgState.aiPrompt.trim();

    // If no custom prompt, use template-based prompt
    if (!prompt) {
      const templatePrompts = {
        none: "abstract background",
        sky: "blue sky with white fluffy clouds",
        galaxy: "deep space galaxy with stars and nebula",
        sunset: "beautiful sunset with warm orange and pink colors",
        ocean: "ocean waves with deep blue water",
        space: "outer space with many stars",
        abstract: "abstract colorful geometric shapes",
        matrix: "matrix style digital rain with green characters",
        scifi: "futuristic sci-fi hexagonal grid pattern with cyan glow",
        graffiti: "urban graffiti art with colorful spray paint splatters",
      };
      prompt = templatePrompts[aiBgState.template] || "abstract background";
    }

    // Show AI generation feedback
    if (window.showFeedback) {
      window.showFeedback(
        `AI Generation focused on: ${aiBgState.template !== "none" ? aiBgState.template : "custom"} style`,
        "info",
      );
    }

    console.log(
      `🤖 AI Generation requested with prompt: "${prompt}" (template: ${aiBgState.template})`,
    );
  }

  // Simulate AI processing
  setTimeout(() => {
    // Generate SVG or raster image based on format
    if (aiBgState.format === "svg") {
      aiBgState.generatedImage = generateSvgBackground();
    } else {
      // For raster formats, get the correct MIME type
      let mimeType = "image/png";
      if (aiBgState.format === "jpg") mimeType = "image/jpeg";
      else if (aiBgState.format === "webp") mimeType = "image/webp";
      aiBgState.generatedImage = canvas.toDataURL(mimeType, 0.95);
    }

    // Update download buttons for current format
    updateDownloadButtons();

    // Show download section
    const downloadSection = document.querySelector(
      "#aiBgGeneratorModal .ai-download-section",
    );
    if (downloadSection) downloadSection.style.display = "block";

    // Enable use button
    const useBtn = document.getElementById("useGeneratedBgBtn");
    if (useBtn) {
      useBtn.disabled = false;
      useBtn.dataset.imageUrl = aiBgState.generatedImage;
    }

    if (generateBtn) {
      generateBtn.disabled = false;
      generateBtn.textContent = "🎨 Generate Background";
    }

    if (window.showFeedback) {
      window.showFeedback("Background generated successfully!", "success");
    }

    // Auto-send to gallery immediately on generation
    if (window.imageGallery?.addGeneratedImage && aiBgState.generatedImage) {
      const ts = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const ext =
        aiBgState.format === "svg" ? "svg" : aiBgState.format || "png";
      window.imageGallery.addGeneratedImage(
        aiBgState.generatedImage,
        `ai-bg-${ts}.${ext}`,
      );
    }
  }, 1000);
}

function updateDownloadButtons() {
  const container = document.getElementById("aiBgDownloadButtons");
  if (!container) return;

  const format = aiBgState.format;
  const formatLabel = format.toUpperCase();
  const icon = format === "svg" ? "📄" : "💾";

  container.innerHTML = `<button class="ai-format-btn secondary-btn" data-format="${format}" title="Download ${formatLabel}">${icon} ${formatLabel}</button>`;

  // Re-attach event listener
  const btn = container.querySelector(".ai-format-btn");
  if (btn) {
    btn.addEventListener("click", () => downloadBackground(format));
  }
}

function downloadBackground(format) {
  if (!aiBgState.generatedImage) return;

  const link = document.createElement("a");
  link.download = `ai-background-${Date.now()}.${format}`;
  link.href = aiBgState.generatedImage;
  link.click();

  if (window.showFeedback) {
    window.showFeedback(
      `Background downloaded as ${format.toUpperCase()}`,
      "success",
    );
  }
}

function useGeneratedBackground() {
  const imageUrl = aiBgState.generatedImage;
  if (!imageUrl) return;

  const filename = `ai-background-${Date.now()}.${aiBgState.format}`;

  // Add to gallery using the correct function (same as AI SVG Generator)
  if (window.imageGallery && window.imageGallery.addGeneratedImage) {
    const imageId = window.imageGallery.addGeneratedImage(imageUrl, filename);

    if (window.showFeedback) {
      window.showFeedback("Background added to gallery!", "success");
    }

    // Close modal
    closeAiBgGeneratorModal();

    // Open in viewer after a brief delay
    setTimeout(() => {
      // Try multiple methods to open the viewer
      if (window.openImageModal) {
        window.openImageModal(imageUrl, filename, imageId);
      } else if (window.imageViewer?.openImageModal) {
        window.imageViewer.openImageModal(imageUrl, filename, imageId);
      } else {
        // Fallback: trigger click on the gallery item
        const galleryItems = document.querySelectorAll(".gallery-item");
        const lastItem = galleryItems[galleryItems.length - 1];
        if (lastItem) lastItem.click();
      }
    }, 500);
  } else {
    console.warn("Gallery add function not found");
    if (window.showFeedback) {
      window.showFeedback("Gallery function not available", "error");
    }
  }
}

function openAiBgGeneratorModal() {
  const modal = document.getElementById("aiBgGeneratorModal");
  if (!modal) return;

  // Toggle: if already visible, close it
  if (!modal.classList.contains("hidden")) {
    closeAiBgGeneratorModal();
    return;
  }

  // Close the SVG generator if open
  const svgPanel = document.getElementById("aiSvgGeneratorModal");
  if (svgPanel) svgPanel.classList.add("hidden");

  modal.classList.remove("hidden");
  modal.scrollIntoView({ behavior: "smooth", block: "nearest" });

  updatePreview();
  if (window.showFeedback) {
    window.showFeedback("AI Background Generator opened", "info");
  }
}

function closeAiBgGeneratorModal() {
  const modal = document.getElementById("aiBgGeneratorModal");
  if (modal) {
    modal.classList.add("hidden");
    // Reset state
    const formatSelect = document.getElementById("aiBgFormat");
    if (formatSelect) formatSelect.value = "png";
    const sizeSelect = document.getElementById("aiBgSize");
    if (sizeSelect) sizeSelect.value = "800x600";

    // Hide download section
    const downloadSection = document.querySelector(
      "#aiBgGeneratorModal .ai-download-section",
    );
    if (downloadSection) downloadSection.style.display = "none";

    // Disable use button
    const useBtn = document.getElementById("useGeneratedBgBtn");
    if (useBtn) {
      useBtn.disabled = true;
      delete useBtn.dataset.imageUrl;
    }
  }
}

function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : { r: 0, g: 0, b: 0 };
}
