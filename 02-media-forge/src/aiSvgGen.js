// CAD-AI Protection Suite - AI SVG Generator Module
import { fetchImageAI } from "./apiUtils.js";

const aiSvgGeneratorState = {
  currentGeneratedSvg: null,
  originalGeneratedImage: null,

  aiShapeTypes: [
    "Circle",
    "Rectangle",
    "Star",
    "Heart",
    "Smiley",
    "Triangle",
    "Diamond",
    "Pentagon",
    "Sun",
    "Moon",
  ],

  aiSizeRange: { min: 20, max: 300, default: 100 },
  aiOpacityRange: { min: 0, max: 1, default: 1, step: 0.1 },
  aiStrokeRange: { min: 0, max: 20, default: 2 },

  aiDefaultColors: {
    fill: "#3b82f6",
    stroke: "#1e40af",
  },

  aiPreviewSize: 200,

  aiPromptTemplate:
    "{prompt}, flat icon, 8 solid colors only ({colors}), uniform 2px black outline, transparent background, no gradients, no shadows, no anti-aliasing, simple geometric design",

  aiColorOptions: [
    { value: "2", label: "2 Colors (Minimal)" },
    { value: "4", label: "4 Colors (Simple)" },
    { value: "8", label: "8 Colors (Standard)" },
    { value: "16", label: "16 Colors (Detailed)" },
    { value: "unlimited", label: "Unlimited Colors" },
  ],

  aiStyleOptions: [
    { value: "outlined", label: "Outlined Style" },
    { value: "logo", label: "Logo Style" },
    { value: "illustration", label: "Illustration" },
    { value: "badge", label: "Badge/Emblem" },
    { value: "realistic", label: "Realistic Style" },
    { value: "sticker", label: "Sticker Style" },
    { value: "cartoon", label: "Cartoon Style" },
    { value: "isometric", label: "Isometric Style" },
    { value: "3d_render", label: "3D Render Style" },
  ],

  aiFormatOptions: [
    { value: "logo", label: "Logo" },
    { value: "symbol", label: "Symbol" },
    { value: "illustration", label: "Illustration" },
  ],

  aiReferenceOptions: [
    { value: "concept", label: "Abstract Concept" },
    { value: "object", label: "Physical Object" },
    { value: "text", label: "Text-based" },
    { value: "emoji", label: "Emoji Style" },
    { value: "brand", label: "Brand Element" },
  ],

  aiComplexityOptions: [
    { value: "simple", label: "Simple (Clean lines)" },
    { value: "moderate", label: "Moderate (Some detail)" },
    { value: "detailed", label: "Detailed (Rich features)" },
  ],

  aiDownloadFormats: [
    { format: "png", label: "PNG Image", mimeType: "image/png" },
    { format: "webp", label: "WEBP Image", mimeType: "image/webp" },
    { format: "jpg", label: "JPG Image", mimeType: "image/jpeg" },
    { format: "svg", label: "SVG Vector", mimeType: "image/svg+xml" },
  ],

  aiDownloadQuality: {
    webp: 0.9,
    jpg: 0.95,
  },

  aiDownloadPrefix: "ai-generated-",

  aiGenerationSettings: {
    baseResolution: 512,
    aspectRatio: "1:1",
    defaultTransparency: true,
    maxRetryAttempts: 3,
    retryDelay: 2000,
  },

  imageTracerSettings: {
    numberofcolors: 8,
    strokewidth: 2,
    blurradius: 0,
    pathomit: 8,
    colorsampling: 1,
    mincolorratio: 0.02,
    colorquantcycles: 3,
  },

  templateColorPalette:
    "black #000000, white #ffffff, red #ff0000, green #00ff00, blue #0000ff, cyan #00ffff, magenta #ff00ff, yellow #ffff00",

  aiPromptTemplates: {
    realistic:
      "{prompt}, photorealistic, detailed, high quality, professional rendering, clean background, natural lighting, {colorInstruction}",
    flat: "{prompt}, flat icon, {colorInstruction}, uniform 2px black outline, transparent background, no gradients, no shadows, no anti-aliasing, simple geometric design",
    outlined:
      "{prompt}, outlined style, {colorInstruction}, clean vector design, professional outline, transparent background",
    logo: "{prompt}, logo design, {colorInstruction}, professional branding, clean vector, scalable design",
    illustration:
      "{prompt}, illustration style, {colorInstruction}, artistic rendering, clean design",
    badge:
      "{prompt}, badge or emblem style, {colorInstruction}, professional insignia design, clean vector",
    sticker:
      "{prompt}, die-cut sticker, sticker design, {colorInstruction}, white border, vector illustration, vibrant colors, glossy finish",
    cartoon:
      "{prompt}, cartoon style, {colorInstruction}, bold outlines, cel-shaded, animated movie style, fun and expressive",
    isometric:
      "{prompt}, isometric 3d, {colorInstruction}, low-poly, blender render, game asset style, clean design",
    "3d_render":
      "{prompt}, 3d render, {colorInstruction}, octane render, cinema 4d, physically-based rendering, high detail",
  },

  aiColorInstructions: {
    2: "exactly 2 solid colors only, no gradients, flat design",
    4: "exactly 4 solid colors only, no gradients, flat design",
    8: "exactly 8 solid colors maximum, limited palette, flat design",
    16: "maximum 16 colors, detailed but controlled palette",
    unlimited: "full color palette allowed",
    realistic: "natural colors and lighting, photorealistic rendering",
  },

  realisticStyleEmphasis: 1.2,
};

function injectAiSvgGenerator() {
  const viewerUploadSection = document.querySelector(".viewer-upload-section");
  if (!viewerUploadSection || document.getElementById("aiSvgGeneratorBtn"))
    return;

  // Add AI SVG generator button below drag & drop
  const aiGeneratorBtn = document.createElement("button");
  aiGeneratorBtn.id = "aiSvgGeneratorBtn";
  aiGeneratorBtn.className = "primary-btn";
  aiGeneratorBtn.innerHTML = "🤖 Create SVG with AI";
  aiGeneratorBtn.style.marginTop = "15px";
  aiGeneratorBtn.style.width = "100%";

  viewerUploadSection.appendChild(aiGeneratorBtn);

  // Create AI SVG Generator Modal
  createAiSvgGeneratorModal();

  // Add event listener
  aiGeneratorBtn.addEventListener("click", openAiSvgGeneratorModal);
}

function createAiSvgGeneratorModal() {
  if (document.getElementById("aiSvgGeneratorModal")) return;

  const modal = document.createElement("div");
  modal.id = "aiSvgGeneratorModal";
  modal.className = "ai-svg-popup-panel hidden";
  modal.innerHTML = `
        <div class="popup-header">
            <h3>🤖 AI SVG Shape Generator</h3>
            <button id="closeAiGeneratorBtn" class="close-popup">×</button>
        </div>
        <div class="popup-content">
            <div class="ai-generator-controls">
                <div class="control-row">
                    <div class="control-group">
                        <label for="aiColorCount">Colors:</label>
                        <select id="aiColorCount">
                            ${aiSvgGeneratorState.aiColorOptions
                              .map(
                                (option) =>
                                  `<option value="${option.value}"${option.value === "16" ? " selected" : ""}>${option.label}</option>`,
                              )
                              .join("")}
                        </select>
                    </div>
                    <div class="control-group">
                        <label for="aiStyle">Style:</label>
                        <select id="aiStyle">
                            ${aiSvgGeneratorState.aiStyleOptions
                              .map(
                                (option) =>
                                  `<option value="${option.value}"${option.value === "outlined" ? " selected" : ""}>${option.label}</option>`,
                              )
                              .join("")}
                        </select>
                    </div>
                </div>
                
                <div class="control-group">
                    <label for="aiFormat">Format:</label>
                    <select id="aiFormat">
                        ${aiSvgGeneratorState.aiFormatOptions
                          .map(
                            (option) =>
                              `<option value="${option.value}"${option.value === "logo" ? " selected" : ""}>${option.label}</option>`,
                          )
                          .join("")}
                    </select>
                </div>
                
                <div class="control-group">
                    <label for="aiComplexity">Complexity:</label>
                    <select id="aiComplexity">
                        ${aiSvgGeneratorState.aiComplexityOptions
                          .map(
                            (option) =>
                              `<option value="${option.value}"${option.value === "moderate" ? " selected" : ""}>${option.label}</option>`,
                          )
                          .join("")}
                    </select>
                </div>

                <div class="control-group">
                    <label for="aiStrokeWidth">Vector Stroke Width:</label>
                    <div class="range-with-value">
                        <input type="range" id="aiStrokeWidth" min="0" max="5" step="0.5" value="1">
                        <span id="aiStrokeWidthValue">1</span>
                    </div>
                </div>
                <div class="control-group">
                    <label for="aiPathOmit">Vector Path Detail:</label>
                     <div class="range-with-value">
                        <input type="range" id="aiPathOmit" min="0" max="32" step="1" value="8">
                        <span id="aiPathOmitValue">8</span>
                    </div>
                </div>

                <div class="control-group">
                    <label>
                        <input type="checkbox" id="aiTransparentBg" checked> Transparent Background
                    </label>
                </div>
                
                <div class="control-group">
                    <label for="aiCustomPrompt">Custom AI Prompt:</label>
                    <textarea id="aiCustomPrompt" placeholder="Optional: Add specific details or overrides" rows="2"></textarea>
                </div>
            </div>
            
            <div class="ai-preview-section">
                <h4>Preview</h4>
                <div id="aiPreviewContainer" class="ai-preview-box">
                    <span class="preview-placeholder">Preview will appear here</span>
                </div>
                <div class="ai-generation-buttons">
                    <button id="generateAiBtn" class="primary-btn">🤖 Generate AI SVG</button>
                </div>
                <div class="ai-download-section" style="display: none;">
                    <div class="ai-download-formats">
                        <button class="ai-format-btn secondary-btn" data-format="svg" data-vectorized="true" title="Download Vectorized SVG">💾 SVG Vector</button>
                    </div>
                </div>
                <button id="useGeneratedSvgBtn" class="primary-btn" disabled style="width: 100%; margin-top: 10px;">Use This SVG</button>
            </div>
        </div>
    `;

  document.body.appendChild(modal);
  setupAiGeneratorEventListeners();
}

function setupAiGeneratorEventListeners() {
  // Close modal
  document
    .getElementById("closeAiGeneratorBtn")
    ?.addEventListener("click", closeAiSvgGeneratorModal);
  document.addEventListener("click", (e) => {
    const modal = document.getElementById("aiSvgGeneratorModal");
    if (
      modal &&
      !modal.classList.contains("hidden") &&
      !modal.contains(e.target) &&
      !document.getElementById("aiSvgGeneratorBtn").contains(e.target)
    ) {
      closeAiSvgGeneratorModal();
    }
  });

  setupPopupDragFunctionality();

  // Live preview updates - removed procedural preview since we're AI-focused
  const controls = [
    "aiColorCount",
    "aiStyle",
    "aiFormat",
    "aiTransparentBg",
    "aiComplexity",
    "aiStrokeWidth",
    "aiPathOmit",
  ];
  controls.forEach((id) => {
    const element = document.getElementById(id);
    element?.addEventListener(
      element.type === "range" ? "input" : "change",
      updateAiPreviewText,
    );
  });

  const strokeWidthInput = document.getElementById("aiStrokeWidth");
  const strokeWidthValue = document.getElementById("aiStrokeWidthValue");
  if (strokeWidthInput && strokeWidthValue) {
    strokeWidthInput.addEventListener(
      "input",
      () => (strokeWidthValue.textContent = strokeWidthInput.value),
    );
  }
  const pathOmitInput = document.getElementById("aiPathOmit");
  const pathOmitValue = document.getElementById("aiPathOmitValue");
  if (pathOmitInput && pathOmitValue) {
    pathOmitInput.addEventListener(
      "input",
      () => (pathOmitValue.textContent = pathOmitInput.value),
    );
  }

  // Generation buttons - removed procedural generation
  document
    .getElementById("generateAiBtn")
    ?.addEventListener("click", generateAiShape);
  document
    .getElementById("useGeneratedSvgBtn")
    ?.addEventListener("click", useGeneratedSvg);
}

function updateAiPreviewText() {
  const previewContainer = document.getElementById("aiPreviewContainer");
  if (!previewContainer) return;

  const colorCount = document.getElementById("aiColorCount")?.value || "16";
  const style = document.getElementById("aiStyle")?.value || "outlined";
  const format = document.getElementById("aiFormat")?.value || "logo";

  const previewText = `${format} • ${style} • ${colorCount} colors`;
  previewContainer.innerHTML = `<div class="preview-placeholder">${previewText}<br><small>Click Generate to create</small></div>`;
}

async function generateAiShape() {
  const generateBtn = document.getElementById("generateAiBtn");
  const previewContainer = document.getElementById("aiPreviewContainer");
  const useBtn = document.getElementById("useGeneratedSvgBtn");
  const downloadSection = document.querySelector(".ai-download-section");

  if (!generateBtn || !previewContainer) return;

  // Disable button and show loading state
  generateBtn.disabled = true;
  generateBtn.textContent = "🤖 Generating...";
  previewContainer.innerHTML =
    '<div class="preview-placeholder">Generating AI image...<br><small>Please wait...</small></div>';

  try {
    // Get form values
    const colorCount = document.getElementById("aiColorCount")?.value || "16";
    const style = document.getElementById("aiStyle")?.value || "outlined";
    const format = document.getElementById("aiFormat")?.value || "logo";
    const complexity =
      document.getElementById("aiComplexity")?.value || "moderate";
    const transparentBg =
      document.getElementById("aiTransparentBg")?.checked ?? true;
    const customPrompt = document
      .getElementById("aiCustomPrompt")
      ?.value.trim();

    let finalPrompt;
    if (customPrompt) {
      finalPrompt = customPrompt;
    } else {
      const basePrompt = `${format} in ${style} style`;

      // Choose appropriate template based on style
      let templateKey = "flat"; // default
      if (aiSvgGeneratorState.aiPromptTemplates[style]) {
        templateKey = style;
      }

      const template = aiSvgGeneratorState.aiPromptTemplates[templateKey];

      // Get appropriate color instruction with enhanced specificity
      let colorInstruction;
      if (style === "realistic") {
        colorInstruction = aiSvgGeneratorState.aiColorInstructions["realistic"];
      } else {
        colorInstruction =
          aiSvgGeneratorState.aiColorInstructions[colorCount] ||
          `exactly ${colorCount} colors maximum, strict color limit`;
      }

      finalPrompt = template
        .replace("{prompt}", basePrompt)
        .replace("{colorInstruction}", colorInstruction);

      // Add complexity modifiers
      if (complexity === "simple") {
        finalPrompt += ", minimalist, simple shapes, low detail";
      } else if (complexity === "detailed") {
        finalPrompt += ", intricate details, complex design, high detail";
      }
    }

    const result = await fetchImageAI(finalPrompt, {
      width: aiSvgGeneratorState.aiGenerationSettings.baseResolution,
      height: aiSvgGeneratorState.aiGenerationSettings.baseResolution,
      transparent: transparentBg,
    });

    if (result?.url) {
      previewContainer.innerHTML =
        '<div class="preview-placeholder">Vectorizing with ImageTracerJS...<br><small>Converting to SVG format...</small></div>';

      try {
        const vectorizedSvg = await performImageTracerVectorization(result.url);

        if (vectorizedSvg && vectorizedSvg.startsWith("data:image/svg+xml")) {
          previewContainer.innerHTML = `<img src="${vectorizedSvg}" alt="Vectorized Shape" style="max-width: 100%; max-height: 100%; object-fit: contain;">`;

          if (useBtn) {
            useBtn.disabled = false;
            useBtn.dataset.svgType = "ai";
            useBtn.dataset.aiImageUrl = vectorizedSvg;
            useBtn.dataset.originalImageUrl = result.url;
            useBtn.dataset.shapeType = "shape";
          }

          if (downloadSection) {
            downloadSection.innerHTML = `
                            <div class="ai-download-formats">
                                <button class="ai-format-btn secondary-btn" data-format="svg" data-vectorized="true" title="Download Vectorized SVG">💾 SVG Vector</button>
                                <button class="ai-format-btn secondary-btn" data-format="png" title="Download Original PNG">🖼️ PNG Original</button>
                            </div>
                        `;
            downloadSection.style.display = "block";

            const svgBtn = downloadSection.querySelector('[data-format="svg"]');
            const pngBtn = downloadSection.querySelector('[data-format="png"]');

            if (svgBtn) {
              svgBtn.addEventListener("click", () => {
                downloadVectorizedSvg(vectorizedSvg, "shape");
              });
            }

            if (pngBtn) {
              pngBtn.addEventListener("click", () => {
                downloadAiImageInFormat(result.url, "png");
              });
            }
          }

          if (window.showFeedback) {
            window.showFeedback(
              "AI shape generated and vectorized successfully!",
              "success",
            );
          }
        } else {
          throw new Error(
            "ImageTracerJS vectorization failed to produce valid SVG",
          );
        }
      } catch (vectorError) {
        console.error("ImageTracerJS vectorization failed:", vectorError);
        previewContainer.innerHTML = `<img src="${result.url}" alt="AI Generated Shape" style="max-width: 100%; max-height: 100%; object-fit: contain;">`;

        if (useBtn) {
          useBtn.disabled = false;
          useBtn.dataset.svgType = "ai";
          useBtn.dataset.aiImageUrl = result.url;
          useBtn.dataset.originalImageUrl = result.url;
          useBtn.dataset.shapeType = "shape";
        }

        if (downloadSection) {
          downloadSection.innerHTML = `
                        <div class="ai-download-formats">
                            <button class="ai-format-btn secondary-btn" data-format="png" title="Download PNG">🖼️ PNG</button>
                        </div>
                    `;
          downloadSection.style.display = "block";

          const pngBtn = downloadSection.querySelector('[data-format="png"]');
          if (pngBtn) {
            pngBtn.addEventListener("click", () => {
              downloadAiImageInFormat(result.url, "png");
            });
          }
        }

        if (window.showFeedback) {
          window.showFeedback(
            `AI shape generated (vectorization failed: ${vectorError.message})`,
            "warning",
          );
        }
      }
    } else {
      throw new Error("AI generation failed - no image returned");
    }
  } catch (error) {
    console.error("AI generation error:", error);
    previewContainer.innerHTML =
      '<div class="preview-placeholder" style="color: #ef4444;">Generation failed<br><small>Please try again</small></div>';

    if (window.showFeedback) {
      window.showFeedback(`AI generation failed: ${error.message}`, "error");
    }
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = "🤖 Generate AI SVG";
  }
}

async function performImageTracerVectorization(imageUrl) {
  return new Promise((resolve, reject) => {
    // Load ImageTracerJS dynamically if not already loaded
    if (typeof ImageTracer === "undefined") {
      const script = document.createElement("script");
      script.src =
        "https://cdn.jsdelivr.net/npm/imagetracerjs@1.2.6/imagetracer_v1.2.6.js";
      script.onload = () => performVectorization();
      script.onerror = () =>
        reject(new Error("Failed to load ImageTracerJS library"));
      document.head.appendChild(script);
    } else {
      performVectorization();
    }

    function performVectorization() {
      const img = new Image();
      img.crossOrigin = "anonymous";

      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          /* @tweakable The base resolution for the canvas used during AI SVG vectorization. */
          const targetSize = 512;
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext("2d");

          ctx.imageSmoothingEnabled = false;

          ctx.clearRect(0, 0, canvas.width, canvas.height);

          const scale = Math.min(
            targetSize / img.width,
            targetSize / img.height,
          );
          const scaledWidth = img.width * scale;
          const scaledHeight = img.height * scale;
          const offsetX = (targetSize - scaledWidth) / 2;
          const offsetY = (targetSize - scaledHeight) / 2;

          ctx.drawImage(img, offsetX, offsetY, scaledWidth, scaledHeight);

          const complexity =
            document.getElementById("aiComplexity")?.value || "moderate";
          const colorCount =
            document.getElementById("aiColorCount")?.value || "16";
          const style = document.getElementById("aiStyle")?.value || "outlined";

          let options;
          if (complexity === "simple") {
            options = {
              ...aiSvgGeneratorState.imageTracerSettings,
              numberofcolors: 8,
              pathomit: 16,
            };
          } else if (complexity === "detailed") {
            options = {
              ...aiSvgGeneratorState.imageTracerSettings,
              numberofcolors: 32,
              pathomit: 1,
              colorsampling: 2,
              mincolorratio: 0,
              colorquantcycles: 3,
            };
          } else {
            options = { ...aiSvgGeneratorState.imageTracerSettings };
          }

          if (colorCount === "unlimited") {
            options.numberofcolors = 64;
          } else if (style === "realistic") {
            options.numberofcolors = 32;
          } else {
            options.numberofcolors = parseInt(colorCount);
          }

          // Link new quality controls to vectorizer
          const strokeWidth = document.getElementById("aiStrokeWidth")?.value;
          const pathOmit = document.getElementById("aiPathOmit")?.value;
          if (strokeWidth !== undefined) {
            /* @tweakable Adjusts the thickness of strokes in the vectorized SVG. */
            options.strokewidth = parseFloat(strokeWidth);
          }
          if (pathOmit !== undefined) {
            /* @tweakable Controls the level of detail by omitting smaller paths. Higher values mean less detail. */
            options.pathomit = parseInt(pathOmit);
          }

          const svgString = ImageTracer.imagedataToSVG(
            ctx.getImageData(0, 0, canvas.width, canvas.height),
            options,
          );

          const wrappedSvg = `<svg width="${targetSize}" height="${targetSize}" viewBox="0 0 ${targetSize} ${targetSize}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
    <title>AI Generated Vectorized Shape</title>
    <desc>Vectorized using ImageTracerJS with template settings</desc>
    ${svgString.replace(/<\?xml[^>]*>|<svg[^>]*>|<\/svg>/g, "")}
</svg>`;

          const svgDataUrl = `data:image/svg+xml;base64,${btoa(wrappedSvg)}`;
          resolve(svgDataUrl);
        } catch (error) {
          reject(
            new Error(`ImageTracerJS processing failed: ${error.message}`),
          );
        }
      };

      img.onerror = () => {
        reject(
          new Error("Failed to load image for ImageTracerJS vectorization"),
        );
      };

      img.src = imageUrl;
    }
  });
}

async function downloadAiImageInFormat(imageUrl, format) {
  if (!imageUrl || !format) {
    console.error("Missing imageUrl or format for download");
    if (window.showFeedback) {
      window.showFeedback("Download failed: Missing image or format", "error");
    }
    return;
  }

  try {
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const filename = `${aiSvgGeneratorState.aiDownloadPrefix}${timestamp}.${format}`;

    if (format === "svg") {
      try {
        const response = await fetch(imageUrl);
        const contentType = response.headers.get("content-type");

        if (contentType && contentType.includes("svg")) {
          const svgContent = await response.text();
          downloadTextAsFile(svgContent, filename, "image/svg+xml");
        } else {
          await convertAndDownloadImage(
            imageUrl,
            "png",
            filename.replace(".svg", ".png"),
          );
        }
      } catch (error) {
        console.warn("SVG download failed, falling back to PNG:", error);
        await convertAndDownloadImage(
          imageUrl,
          "png",
          filename.replace(".svg", ".png"),
        );
      }
    } else {
      await convertAndDownloadImage(imageUrl, format, filename);
    }

    if (window.showFeedback) {
      window.showFeedback(
        `AI image downloaded as ${format.toUpperCase()}!`,
        "success",
      );
    }
  } catch (error) {
    console.error(`Error downloading AI image as ${format}:`, error);
    if (window.showFeedback) {
      window.showFeedback(`Download failed: ${error.message}`, "error");
    }
  }
}

function downloadTextAsFile(content, filename, mimeType = "text/plain") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function convertAndDownloadImage(dataUrl, format, filename) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");

        if (format === "jpg" || format === "jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        ctx.drawImage(img, 0, 0);

        let convertedDataUrl;
        switch (format) {
          case "png":
            convertedDataUrl = canvas.toDataURL("image/png");
            break;
          case "jpg":
          case "jpeg":
            convertedDataUrl = canvas.toDataURL("image/jpeg", 0.95);
            break;
          case "webp":
            convertedDataUrl = canvas.toDataURL("image/webp", 0.9);
            break;
          default:
            throw new Error(`Unsupported format: ${format}`);
        }

        downloadImage(convertedDataUrl, filename);
        resolve();
      } catch (error) {
        reject(error);
      }
    };

    img.onerror = () => {
      reject(new Error("Failed to load image for conversion"));
    };

    img.src = dataUrl;
  });
}

function downloadImage(dataUrl, filename) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function useGeneratedSvg() {
  const useBtn = document.getElementById("useGeneratedSvgBtn");
  const svgType = useBtn?.dataset.svgType;

  if (svgType === "ai" && useBtn?.dataset.aiImageUrl) {
    const imageUrl = useBtn.dataset.aiImageUrl;
    const shapeType = useBtn.dataset.shapeType || "shape";

    const isVectorized = imageUrl.startsWith("data:image/svg+xml");
    const filename = isVectorized
      ? `ai-generated-${shapeType}-vectorized.svg`
      : `ai-generated-${shapeType}.png`;

    loadGeneratedImage(imageUrl, filename);
  }

  closeAiSvgGeneratorModal();
}

function loadGeneratedImage(imageUrl, filename) {
  if (window.imageViewer) {
    const viewerState = window.imageViewer.getViewerState();
    if (viewerState) {
      viewerState.currentImage = imageUrl;
      viewerState.originalImage = imageUrl;
    }
  }

  const viewerImagePreview = document.getElementById("viewerImagePreview");
  if (viewerImagePreview) {
    viewerImagePreview.innerHTML = `<img src="${imageUrl}" alt="Generated Image" style="cursor: pointer;" title="Click to open in viewer">`;
    const previewImg = viewerImagePreview.querySelector("img");
    if (previewImg) {
      previewImg.addEventListener("click", () => {
        if (window.openImageModal) {
          window.openImageModal(imageUrl);
        }
      });
    }
  }

  const openViewerBtn = document.getElementById("openViewerBtn");
  if (openViewerBtn) {
    openViewerBtn.disabled = false;
  }

  // Add generated image to gallery
  console.log("🎨 Attempting to add generated image to gallery...", {
    hasGallery: !!window.imageGallery,
    hasAddFunction: !!(
      window.imageGallery && window.imageGallery.addGeneratedImage
    ),
    imageUrlLength: imageUrl ? imageUrl.length : 0,
    filename: filename,
  });

  if (window.imageGallery && window.imageGallery.addGeneratedImage) {
    try {
      const imageId = window.imageGallery.addGeneratedImage(imageUrl, filename);
      console.log(`✅ Added image to gallery with ID: ${imageId}`);

      if (!imageId) {
        console.warn(
          "⚠️ Gallery returned null - gallery may be full or function failed",
        );
      }
    } catch (error) {
      console.error("❌ Error adding to gallery:", error);
    }
  } else {
    console.error("❌ Gallery not available:", {
      hasWindow: !!window,
      hasImageGallery: !!window.imageGallery,
      hasAddFunction: !!(
        window.imageGallery && window.imageGallery.addGeneratedImage
      ),
    });
  }

  // Automatically open in viewer
  if (window.openImageModal) {
    window.openImageModal(imageUrl);
    console.log("✅ Opened generated image in viewer");
  }

  if (window.showFeedback) {
    window.showFeedback(`Generated ${filename} - opening in viewer`, "success");
  }
}

function openAiSvgGeneratorModal() {
  const modal = document.getElementById("aiSvgGeneratorModal");
  if (modal) {
    // Toggle: if already visible close it
    if (!modal.classList.contains("hidden")) {
      closeAiSvgGeneratorModal();
      return;
    }
    // Remove any floating styles set by old code
    modal.style.position = "";
    modal.style.left = "";
    modal.style.top = "";
    modal.style.transform = "";

    // Close BG panel if open
    const bgPanel = document.getElementById("aiBgGeneratorModal");
    if (bgPanel) bgPanel.classList.add("hidden");

    modal.classList.remove("hidden");
    modal.scrollIntoView({ behavior: "smooth", block: "nearest" });

    updateAiPreviewText();

    if (window.showFeedback) {
      window.showFeedback("AI SVG Generator opened", "info");
    }
  }
}

function closeAiSvgGeneratorModal() {
  const modal = document.getElementById("aiSvgGeneratorModal");
  if (modal) {
    modal.classList.add("hidden");
    // Clear any old floating styles
    modal.style.position = "";
    modal.style.left = "";
    modal.style.top = "";
    modal.style.transform = "";

    const colorSelect = document.getElementById("aiColorCount");
    if (colorSelect) colorSelect.value = "8";

    const styleSelect = document.getElementById("aiStyle");
    if (styleSelect) styleSelect.value = "flat";

    const customPrompt = document.getElementById("aiCustomPrompt");
    if (customPrompt) customPrompt.value = "";

    const previewContainer = document.getElementById("aiPreviewContainer");
    if (previewContainer) {
      previewContainer.innerHTML =
        '<span class="preview-placeholder">Preview will appear here</span>';
    }

    const downloadSection = document.querySelector(".ai-download-section");
    if (downloadSection) {
      downloadSection.style.display = "none";
    }

    const useBtn = document.getElementById("useGeneratedSvgBtn");
    if (useBtn) {
      useBtn.disabled = true;
      delete useBtn.dataset.svgType;
      delete useBtn.dataset.aiImageUrl;
      delete useBtn.dataset.originalImageUrl;
      delete useBtn.dataset.shapeType;
    }
  }
}

function setupPopupDragFunctionality() {
  // Inline panel — no drag needed
  return;
}

function downloadVectorizedSvg(svgDataUrl, shapeType) {
  try {
    if (!svgDataUrl || !svgDataUrl.startsWith("data:image/svg+xml")) {
      throw new Error("Invalid SVG data URL provided");
    }

    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const filename = `ai-vectorized-${shapeType}-${timestamp}.svg`;

    const svgContent = atob(svgDataUrl.split(",")[1]);
    downloadTextAsFile(svgContent, filename, "image/svg+xml");

    if (window.showFeedback) {
      window.showFeedback(
        `Vectorized ${shapeType} SVG downloaded successfully!`,
        "success",
      );
    }
  } catch (error) {
    console.error("Error downloading vectorized SVG:", error);
    if (window.showFeedback) {
      window.showFeedback(`Download failed: ${error.message}`, "error");
    }
  }
}

window.aiSvgGenerator = {
  injectAiSvgGenerator,
  getState: () => aiSvgGeneratorState,
  openAiSvgGeneratorModal,
  closeAiSvgGeneratorModal,
};
