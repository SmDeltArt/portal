import "jszip";

const assetGeneratorState = {
  logoFormats: [
    { name: "logo.svg", format: "svg", width: null, height: null },
    { name: "logo@1920x1080.png", format: "png", width: 1920, height: 1080 },
    { name: "logo@1280x1024.png", format: "png", width: 1280, height: 1024 },
    { name: "logo@480x240.webp", format: "webp", width: 480, height: 240 },
    { name: "logo_favicon.ico", format: "ico", width: 32, height: 32 },
    {
      name: "logo_linkedinXgitup@400x400.png",
      format: "png",
      width: 400,
      height: 400,
    },
    {
      name: "logo_discord@512x512.png",
      format: "png",
      width: 512,
      height: 512,
    },
    {
      name: "logo_discord@128x128.png",
      format: "png",
      width: 128,
      height: 128,
    },
    {
      name: "logo_github@1280x720.png",
      format: "png",
      width: 1280,
      height: 720,
    },
  ],

  bannerFormats: [
    { name: "banner.svg", format: "svg", width: null, height: null },
    { name: "banner@1920x1080.png", format: "png", width: 1920, height: 1080 },
    { name: "banner@1024x1024.png", format: "png", width: 1024, height: 1024 },
    { name: "banner@800x400.png", format: "png", width: 800, height: 400 },
    {
      name: "banner_linkedin@1584x396.png",
      format: "png",
      width: 1584,
      height: 396,
    },
    {
      name: "banner_linkedin@1350x220.png",
      format: "png",
      width: 1350,
      height: 220,
    },
    { name: "banner_x@1500x500.png", format: "png", width: 1500, height: 500 },
    {
      name: "banner_discord@960x540.png",
      format: "png",
      width: 960,
      height: 540,
    },
    {
      name: "banner_discord@600x240.png",
      format: "png",
      width: 600,
      height: 240,
    },
    { name: "banner@480x240.webp", format: "webp", width: 480, height: 240 },
    { name: "banner_favicon.ico", format: "ico", width: 32, height: 32 },
  ],

  webpQuality: 0.9,
  jpgQuality: 0.95,

  defaultBackground: "#ffffff",
  useTransparentBackground: true,

  preserveAspectRatio: true,

  defaultZipFilename: "generated_assets.zip",
  defaultZipSubDirectory: "assets",
  zipCompression: "DEFLATE",
  zipCompressionLevel: 6,

  visualStyle: "original",
  bwWhiteColor: "#FFFFFF",
  bwBlackColor: "#000000",
  whiteTransparentBgColor: "#FFFFFF",
  defaultBatchRenamePattern: "{type}_{orig}_{width}x{height}",

  applyProtections: false,
  logoSvg: null,
  logoSvgText: null,
  logoName: "",
  logoIsSmil: false,
  bannerSvg: null,
  bannerSvgText: null,
  bannerName: "",
  bannerIsSmil: false,
  generatedAssets: {
    logo: [],
    banner: [],
  },
};

const BRAND_PRESETS = {
  smdeltart: {
    title: "SmΔrt Collection",
    creator: "BenDes / SmDeltArt",
    copyright: "© 2026 SmDeltArt",
    url: "https://smdeltart.com",
  },
  caddeltai: {
    title: "CAD-AI Support",
    creator: "BenDes / CadDeltAI SPRL",
    copyright: "© 2026 CadDeltAI SPRL",
    url: "https://caddeltai.com",
  },
  tetrais: {
    title: "TETRΔIS-3D",
    creator: "BenDes / CadDeltAI",
    copyright: "© 2026 CadDeltAI",
    url: "https://tetrais.caddeltart.com",
  },
  "topic-earth": {
    title: "topic.earth",
    creator: "BenDes / topic.earth ASBL",
    copyright: "© 2026 topic.earth",
    url: "https://topic.earth",
  },
};

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("assetGenerationView")) {
    setupAssetGeneration();
  }
});

function applyBrandPresetToFactory(key) {
  const p = BRAND_PRESETS[key];
  if (!p) return;
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };
  set("brandTitle", p.title);
  set("brandCreator", p.creator);
  set("brandCopyright", p.copyright);
  set("brandUrl", p.url);
}

function getFactoryMeta() {
  const g = (id) => document.getElementById(id)?.value?.trim() || "";
  return {
    title: g("brandTitle"),
    creator: g("brandCreator"),
    copyright: g("brandCopyright"),
    url: g("brandUrl"),
  };
}

function setupAssetGeneration() {
  const logoDropArea = document.getElementById("logoDropArea");
  const logoInput = document.getElementById("logoInput");
  const selectLogoBtn = document.getElementById("selectLogoBtn");

  logoDropArea?.addEventListener("dragover", (e) => {
    e.preventDefault();
    logoDropArea.classList.add("active");
  });
  logoDropArea?.addEventListener("dragleave", () =>
    logoDropArea.classList.remove("active"),
  );
  logoDropArea?.addEventListener("drop", (e) => {
    e.preventDefault();
    logoDropArea.classList.remove("active");
    if (e.dataTransfer.files.length > 0)
      handleLogoUpload(e.dataTransfer.files[0]);
  });
  selectLogoBtn?.addEventListener("click", () => logoInput.click());
  logoInput?.addEventListener("change", () => {
    if (logoInput.files.length > 0) handleLogoUpload(logoInput.files[0]);
  });

  const bannerDropArea = document.getElementById("bannerDropArea");
  const bannerInput = document.getElementById("bannerInput");
  const selectBannerBtn = document.getElementById("selectBannerBtn");

  bannerDropArea?.addEventListener("dragover", (e) => {
    e.preventDefault();
    bannerDropArea.classList.add("active");
  });
  bannerDropArea?.addEventListener("dragleave", () =>
    bannerDropArea.classList.remove("active"),
  );
  bannerDropArea?.addEventListener("drop", (e) => {
    e.preventDefault();
    bannerDropArea.classList.remove("active");
    if (e.dataTransfer.files.length > 0)
      handleBannerUpload(e.dataTransfer.files[0]);
  });
  selectBannerBtn?.addEventListener("click", () => bannerInput.click());
  bannerInput?.addEventListener("change", () => {
    if (bannerInput.files.length > 0) handleBannerUpload(bannerInput.files[0]);
  });

  const generateLogoAssetsBtn = document.getElementById(
    "generateLogoAssetsBtn",
  );
  const generateBannerAssetsBtn = document.getElementById(
    "generateBannerAssetsBtn",
  );
  generateLogoAssetsBtn?.addEventListener("click", generateLogoAssets);
  generateBannerAssetsBtn?.addEventListener("click", generateBannerAssets);

  const visualStyleRadios = document.querySelectorAll(
    'input[name="visualStyle"]',
  );
  visualStyleRadios.forEach((radio) => {
    radio.addEventListener("change", (e) => {
      assetGeneratorState.visualStyle = e.target.value;
      console.log("Visual style set to:", assetGeneratorState.visualStyle);
    });
    if (radio.value === assetGeneratorState.visualStyle) {
      radio.checked = true;
    }
  });

  const applyProtectionCheckbox = document.getElementById(
    "applyProtectionToAssets",
  );
  if (applyProtectionCheckbox) {
    applyProtectionCheckbox.addEventListener("change", (e) => {
      assetGeneratorState.applyProtections = e.target.checked;
      updateAssetProtectionLog();
      if (window.updateActionButtonStates) {
        window.updateActionButtonStates();
      }
    });
  }

  // Brand preset selector
  const brandPresetSel = document.getElementById("brandPreset");
  brandPresetSel?.addEventListener("change", (e) =>
    applyBrandPresetToFactory(e.target.value),
  );
  applyBrandPresetToFactory("smdeltart"); // apply default on init

  document
    .getElementById("genLogoAnimExportBtn")
    ?.addEventListener("click", () => generateAnimatedSvgZipFor("logo"));
  document
    .getElementById("genBannerAnimExportBtn")
    ?.addEventListener("click", () => generateAnimatedSvgZipFor("banner"));
}

function hasSMIL(svgText) {
  return /<animate[\s>\/]|<animateTransform[\s>\/]|<animateMotion[\s>\/]/i.test(
    svgText,
  );
}

async function generateAnimatedSvgZipFor(type) {
  const svgText =
    type === "logo"
      ? assetGeneratorState.logoSvgText
      : assetGeneratorState.bannerSvgText;
  const svgName =
    type === "logo"
      ? assetGeneratorState.logoName
      : assetGeneratorState.bannerName;
  if (!svgText) return;
  const btn = document.getElementById(
    type === "logo" ? "genLogoAnimExportBtn" : "genBannerAnimExportBtn",
  );
  if (btn) btn.disabled = true;

  const N =
    parseInt(document.getElementById(`${type}AnimFrameCount`)?.value) || 72;
  const fps = parseInt(document.getElementById(`${type}AnimFps`)?.value) || 12;
  const size =
    document.getElementById(`${type}AnimSizePreset`)?.value ||
    (type === "logo" ? "500x500" : "1200x630");
  const [w, h] = size.split("x").map(Number);
  const meta = getFactoryMeta();
  const base = `${svgName || type}-${w}x${h}`;

  const JSZipMod = await import("jszip");
  const JSZip = JSZipMod.default ?? JSZipMod;
  const zip = new JSZip();
  zip.file(`${svgName || type}.svg`, svgText);
  zip.file(
    "make-gif.cmd",
    `@echo off\r\nset FF=c:\\ffmpeg\\bin\\ffmpeg.exe\r\n` +
      `if not exist "%FF%" (echo ERROR: ffmpeg not found & pause & exit /b 1)\r\n` +
      `cd /d "%~dp0"\r\n"%FF%" -y -framerate ${fps} -i "frames\\frame_%%04d.png" ` +
      `-vf "fps=${fps},scale=${w}:${h}:flags=lanczos,split[a][b];[a]palettegen=max_colors=256[p];[b][p]paletteuse" ` +
      `-loop 0 "${base}.gif"\r\necho GIF done.\r\npause\r\n`,
  );
  zip.file(
    "make-webp.cmd",
    `@echo off\r\nset FF=c:\\ffmpeg\\bin\\ffmpeg.exe\r\n` +
      `if not exist "%FF%" (echo ERROR: ffmpeg not found & pause & exit /b 1)\r\n` +
      `cd /d "%~dp0"\r\n"%FF%" -y -framerate ${fps} -i "frames\\frame_%%04d.png" ` +
      `-vf "fps=${fps},scale=${w}:${h}:flags=lanczos" ` +
      `-metadata title="${meta.title}" -metadata artist="${meta.creator}" -metadata copyright="${meta.copyright}" ` +
      `-loop 0 -lossless 0 -q:v 75 "${base}-animated.webp"\r\necho WebP done.\r\npause\r\n`,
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
        ...meta,
        size: `${w}x${h}`,
        fps,
        frames: N,
        date: new Date().toISOString().slice(0, 10),
      },
      null,
      2,
    ),
  );
  zip.file(
    "README.txt",
    `Animated SVG Export Package\n===========================\n` +
      `Type: ${type} | SVG: ${svgName || type}.svg\n` +
      `Target size: ${w}x${h} @ ${fps}fps / ${N} frames\n\n` +
      `To generate animated assets:\n` +
      `1. Render ${N} frames using a browser+canvas or puppeteer pipeline into the frames\\ folder\n` +
      `2. Run make-gif.cmd   → produces ${base}.gif\n` +
      `3. Run make-webp.cmd  → produces ${base}-animated.webp (with brand metadata)\n\n` +
      `Requires ffmpeg at c:\\ffmpeg\\bin\\ffmpeg.exe\n`,
  );
  const zipBlob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(zipBlob);
  a.download = `${base}-animated-export.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  if (btn) btn.disabled = false;
}

/**
 * @tweakable Message when a protection is enabled and applicable.
 */
const protectionLogOn = "✅ Active:";

/**
 * @tweakable Message when a protection is disabled in the main config.
 */
const protectionLogOff = "❌ Inactive:";

function updateAssetProtectionLog() {
  const logContainer = document.getElementById("assetProtectionLog");
  const applyProtections = assetGeneratorState.applyProtections;

  if (!logContainer) return;

  if (!applyProtections) {
    logContainer.classList.add("hidden");
    return;
  }

  logContainer.classList.remove("hidden");

  const mainState = window.getStateForWatermark
    ? window.getStateForWatermark()
    : null;
  if (!mainState?.config?.protection) {
    logContainer.innerHTML = `<p class="status-off">Could not read protection configuration.</p>`;
    return;
  }

  const { protection } = mainState.config;

  const protectionStatus = [
    {
      label: "Metadata",
      enabled: protection.addMetadata,
      status: protection.addMetadata ? "on" : "off",
      message: protection.addMetadata
        ? `${protectionLogOn} Will embed Creator, License, and custom fields.`
        : `${protectionLogOff} Metadata will not be embedded.`,
    },
    {
      label: "Watermark",
      enabled: protection.addWatermark,
      status: protection.addWatermark ? "on" : "off",
      message: protection.addWatermark
        ? `${protectionLogOn} Will apply ${protection.watermarkType} watermark.`
        : `${protectionLogOff} Watermark will not be applied.`,
    },
    {
      label: "File Hash",
      enabled: protection.embedHash,
      status: protection.embedHash && protection.addMetadata ? "on" : "off",
      message:
        protection.embedHash && protection.addMetadata
          ? `${protectionLogOn} Will embed file hash in SVG metadata.`
          : protection.embedHash
            ? `${protectionLogOff} Hash embedding requires Metadata protection to be active.`
            : `${protectionLogOff} Hash will not be embedded.`,
    },
    {
      label: "Script Protection",
      enabled: protection.svgScriptProtection,
      status: protection.svgScriptProtection ? "on" : "off",
      message: protection.svgScriptProtection
        ? `${protectionLogOn} Will add anti-tamper script to SVGs.`
        : `${protectionLogOff} Script protection is disabled.`,
    },
  ];

  logContainer.innerHTML = `
        <ul>
            ${protectionStatus
              .map(
                (p) => `
                <li class="status-${p.status}">
                    <strong>${p.label}:</strong>
                    <span>${p.message}</span>
                </li>
            `,
              )
              .join("")}
        </ul>
    `;
}

function handleLogoUpload(file) {
  if (!file || (!file.type.includes("svg") && !file.name.endsWith(".svg"))) {
    alert("Please upload a valid SVG file for the logo.");
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    const svgText = e.target.result;
    const dataUrl =
      "data:image/svg+xml;base64," +
      btoa(unescape(encodeURIComponent(svgText)));
    assetGeneratorState.logoSvg = dataUrl;
    assetGeneratorState.logoSvgText = svgText;
    assetGeneratorState.logoName = file.name.replace(/\.svgz?$/i, "");
    assetGeneratorState.logoIsSmil = hasSMIL(svgText);
    const logoPreview = document.getElementById("logoPreview");
    if (logoPreview)
      logoPreview.innerHTML = `<img src="${dataUrl}" alt="Logo Preview">`;
    const genBtn = document.getElementById("generateLogoAssetsBtn");
    if (genBtn) genBtn.disabled = false;
    const badge = document.getElementById("logoSmilBadge");
    const ctrl = document.getElementById("logoSmilControls");
    if (badge)
      badge.style.display = assetGeneratorState.logoIsSmil ? "" : "none";
    if (ctrl) ctrl.style.display = assetGeneratorState.logoIsSmil ? "" : "none";
    clearGeneratedAssets("logo");
  };
  reader.readAsText(file);
}

function handleUploadFromDataUrl(dataUrl, type, name = "ai-generated.svg") {
  if (!dataUrl || !dataUrl.startsWith("data:image/svg+xml")) {
    alert("Invalid SVG data provided.");
    return;
  }

  const svgText = (() => {
    try {
      return decodeURIComponent(escape(atob(dataUrl.split(",")[1])));
    } catch {
      return "";
    }
  })();
  if (type === "logo") {
    assetGeneratorState.logoSvg = dataUrl;
    assetGeneratorState.logoSvgText = svgText;
    assetGeneratorState.logoName = name.replace(/\.svgz?$/i, "");
    assetGeneratorState.logoIsSmil = hasSMIL(svgText);
    const logoPreview = document.getElementById("logoPreview");
    if (logoPreview)
      logoPreview.innerHTML = `<img src="${dataUrl}" alt="Logo Preview">`;
    const genBtn = document.getElementById("generateLogoAssetsBtn");
    if (genBtn) genBtn.disabled = false;
    const badge = document.getElementById("logoSmilBadge");
    const ctrl = document.getElementById("logoSmilControls");
    if (badge)
      badge.style.display = assetGeneratorState.logoIsSmil ? "" : "none";
    if (ctrl) ctrl.style.display = assetGeneratorState.logoIsSmil ? "" : "none";
    clearGeneratedAssets("logo");
  } else if (type === "banner") {
    assetGeneratorState.bannerSvg = dataUrl;
    assetGeneratorState.bannerSvgText = svgText;
    assetGeneratorState.bannerName = name.replace(/\.svgz?$/i, "");
    assetGeneratorState.bannerIsSmil = hasSMIL(svgText);
    const bannerPreview = document.getElementById("bannerPreview");
    if (bannerPreview)
      bannerPreview.innerHTML = `<img src="${dataUrl}" alt="Banner Preview">`;
    const genBtn = document.getElementById("generateBannerAssetsBtn");
    if (genBtn) genBtn.disabled = false;
    const badge = document.getElementById("bannerSmilBadge");
    const ctrl = document.getElementById("bannerSmilControls");
    if (badge)
      badge.style.display = assetGeneratorState.bannerIsSmil ? "" : "none";
    if (ctrl)
      ctrl.style.display = assetGeneratorState.bannerIsSmil ? "" : "none";
    clearGeneratedAssets("banner");
  }
}

function handleBannerUpload(file) {
  if (!file || (!file.type.includes("svg") && !file.name.endsWith(".svg"))) {
    alert("Please upload a valid SVG file for the banner.");
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    const svgText = e.target.result;
    const dataUrl =
      "data:image/svg+xml;base64," +
      btoa(unescape(encodeURIComponent(svgText)));
    assetGeneratorState.bannerSvg = dataUrl;
    assetGeneratorState.bannerSvgText = svgText;
    assetGeneratorState.bannerName = file.name.replace(/\.svgz?$/i, "");
    assetGeneratorState.bannerIsSmil = hasSMIL(svgText);
    const bannerPreview = document.getElementById("bannerPreview");
    if (bannerPreview)
      bannerPreview.innerHTML = `<img src="${dataUrl}" alt="Banner Preview">`;
    const genBtn = document.getElementById("generateBannerAssetsBtn");
    if (genBtn) genBtn.disabled = false;
    const badge = document.getElementById("bannerSmilBadge");
    const ctrl = document.getElementById("bannerSmilControls");
    if (badge)
      badge.style.display = assetGeneratorState.bannerIsSmil ? "" : "none";
    if (ctrl)
      ctrl.style.display = assetGeneratorState.bannerIsSmil ? "" : "none";
    clearGeneratedAssets("banner");
  };
  reader.readAsText(file);
}

async function generateLogoAssets() {
  await generateAssets(
    "logo",
    assetGeneratorState.logoSvg,
    assetGeneratorState.logoFormats,
  );
}

async function generateBannerAssets() {
  await generateAssets(
    "banner",
    assetGeneratorState.bannerSvg,
    assetGeneratorState.bannerFormats,
  );
}

async function generateAssets(type, svgDataUrl, formatList) {
  if (!svgDataUrl) {
    alert(`Please upload a ${type} SVG first`);
    return;
  }

  const outputDiv = document.getElementById("generationOutput");
  if (!outputDiv) {
    console.error("Generation output div not found!");
    return;
  }
  outputDiv.innerHTML = `<h4>Generating ${type === "logo" ? "Logo" : "Banner"} Assets...</h4>`;
  const generateButtonId =
    type === "logo" ? "generateLogoAssetsBtn" : "generateBannerAssetsBtn";
  const generateButton = document.getElementById(generateButtonId);
  if (generateButton) generateButton.disabled = true;

  assetGeneratorState.generatedAssets[type] = [];

  const applyProtections = assetGeneratorState.applyProtections;
  /* @tweakable The text displayed on the indicator for protected assets. */
  const protectedIndicatorText = "🛡️ Protected";
  const mainState = window.getStateForWatermark
    ? window.getStateForWatermark()
    : null;
  const protectionConfig = mainState?.config?.protection;
  const metadataConfig = mainState?.config?.metadata;

  try {
    const visualStyle = assetGeneratorState.visualStyle;

    const generationPromises = formatList.map(async (format) => {
      const generatingMsg = document.createElement("div");
      generatingMsg.className = "generation-item status-generating";
      generatingMsg.textContent = `Generating ${format.name}...`;
      const tempContainer = document.createElement("div");
      tempContainer.appendChild(generatingMsg);
      outputDiv.appendChild(tempContainer);

      let assetContent = svgDataUrl;
      let isProtected = false;

      if (format.format === "svg") {
        if (
          visualStyle === "white_transparent" &&
          !assetGeneratorState.useTransparentBackground
        ) {
          assetContent = await addBackgroundToSvgDataUrl(
            assetContent,
            assetGeneratorState.whiteTransparentBgColor,
          );
        } else if (visualStyle === "bw") {
          console.warn("Black & White style not applied to SVG format output.");
        }
      } else {
        let svgToConvert = assetContent;
        if (
          visualStyle === "white_transparent" &&
          !assetGeneratorState.useTransparentBackground
        ) {
          svgToConvert = await addBackgroundToSvgDataUrl(
            svgToConvert,
            assetGeneratorState.whiteTransparentBgColor,
          );
        }

        assetContent = await convertSvgToFormat(
          svgToConvert,
          format.format,
          format.width,
          format.height,
          visualStyle,
        );
      }

      if (applyProtections && protectionConfig && assetContent) {
        isProtected = true;
        if (format.format === "svg") {
          try {
            const svgString = atob(assetContent.split(",")[1]);
            const parser = new DOMParser();
            let svgDoc = parser.parseFromString(svgString, "image/svg+xml");

            if (svgDoc.documentElement.nodeName !== "parsererror") {
              // Apply Metadata & Hash
              if (
                protectionConfig.addMetadata &&
                window.metadataHandler?.embedSvgMetadata
              ) {
                // Note: We can't generate a file hash from dataUrl easily, so passing null.
                svgDoc = window.metadataHandler.embedSvgMetadata(
                  svgDoc,
                  metadataConfig,
                  null,
                );
              }
              // Apply Watermark
              if (
                protectionConfig.addWatermark &&
                window.watermarkHandler?.applySvgWatermark
              ) {
                svgDoc = await window.watermarkHandler.applySvgWatermark(
                  svgDoc,
                  protectionConfig,
                );
              }
              // Apply Script
              if (protectionConfig.svgScriptProtection) {
                const scriptElement = svgDoc.createElementNS(
                  "http://www.w3.org/2000/svg",
                  "script",
                );
                const commentElement = svgDoc.createComment(
                  mainState.svgProtectionScriptIdentifier,
                );
                scriptElement.textContent =
                  mainState.svgProtectionScriptContent;
                svgDoc.documentElement.appendChild(commentElement);
                svgDoc.documentElement.appendChild(scriptElement);
              }

              const serializer = new XMLSerializer();
              const finalSvgString = serializer.serializeToString(svgDoc);
              // Use encodeURIComponent for Unicode-safe encoding instead of btoa
              assetContent = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(finalSvgString)}`;
            }
          } catch (e) {
            console.error(
              `Failed to apply protection to SVG asset ${format.name}:`,
              e,
            );
            isProtected = false; // Mark as not protected on error
          }
        } else {
          // Raster formats (png, webp, etc.)
          if (protectionConfig.addWatermark && window.watermarkHandler) {
            if (protectionConfig.watermarkType === "text") {
              assetContent = await window.watermarkHandler.applyTextWatermark(
                assetContent,
                protectionConfig.watermarkText,
                protectionConfig.watermarkPosition,
                protectionConfig.watermarkOpacity,
              );
            } else if (
              protectionConfig.watermarkType === "image" &&
              protectionConfig.watermarkImage?.data
            ) {
              assetContent = await window.watermarkHandler.applyImageWatermark(
                assetContent,
                protectionConfig.watermarkImage.data,
                protectionConfig.watermarkPosition,
                protectionConfig.watermarkOpacity,
              );
            }
          }
        }
      }

      tempContainer.remove();

      const assetId = crypto.randomUUID();
      return {
        id: assetId,
        name: format.name,
        content: assetContent,
        format: format.format,
        includeInZip: true,
        isProtected: isProtected, // Store protection status
        protectedIndicatorText: protectedIndicatorText, // Store text for UI
        originalFormatName: format.name,
        width: format.width,
        height: format.height,
      };
    });

    assetGeneratorState.generatedAssets[type] =
      await Promise.all(generationPromises);
    displayGeneratedAssets(type, outputDiv);
  } catch (error) {
    console.error(`Error generating ${type} assets:`, error);
    outputDiv.innerHTML += `<div class="generation-item status-error">Error generating assets: ${error.message}</div>`;
  } finally {
    if (generateButton) generateButton.disabled = false;
  }
}

async function addBackgroundToSvgDataUrl(svgDataUrl, backgroundColor) {
  try {
    const svgString = atob(svgDataUrl.split(",")[1]);
    const parser = new DOMParser();
    const svgDoc = parser.parseFromString(svgString, "image/svg+xml");
    const svgElement = svgDoc.documentElement;

    if (!svgElement || svgElement.nodeName === "parsererror") {
      console.error("Failed to parse SVG for background addition");
      return svgDataUrl;
    }

    const width = svgElement.getAttribute("width");
    const height = svgElement.getAttribute("height");
    const viewBox = svgElement.getAttribute("viewBox");
    let effectiveWidth = width,
      effectiveHeight = height;
    if ((!width || !height) && viewBox) {
      const vbParts = viewBox.split(" ");
      if (vbParts.length === 4) {
        effectiveWidth = vbParts[2];
        effectiveHeight = vbParts[3];
      }
    }
    if (!effectiveWidth || !effectiveHeight) {
      console.warn("Could not determine SVG dimensions for background.");
      return svgDataUrl;
    }

    const rect = svgDoc.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("width", "100%");
    rect.setAttribute("height", "100%");
    rect.setAttribute("fill", backgroundColor);
    svgElement.insertBefore(rect, svgElement.firstChild);

    const serializer = new XMLSerializer();
    const modifiedSvgString = serializer.serializeToString(svgDoc);
    return `data:image/svg+xml;base64,${btoa(modifiedSvgString)}`;
  } catch (err) {
    console.error("Error adding background to SVG:", err);
    return svgDataUrl;
  }
}

function displayGeneratedAssets(type, outputDiv) {
  outputDiv.innerHTML = `<h4>${type === "logo" ? "Logo" : "Banner"} Assets Generated</h4>`;

  const assets = assetGeneratorState.generatedAssets[type];

  if (assets.length > 0) {
    const batchActionsDiv = document.createElement("div");
    batchActionsDiv.className = "batch-actions-section";
    batchActionsDiv.innerHTML = `
            <h4>Batch Actions (${type})</h4>
            <div class="batch-rename-row">
                <label for="${type}BatchRenamePattern">Rename Pattern:</label>
                <input type="text" id="${type}BatchRenamePattern" placeholder="${assetGeneratorState.defaultBatchRenamePattern}">
                <button id="${type}ApplyBatchRenameBtn">Apply</button>
            </div>
            <div class="pattern-help" style="margin-left: 0;">Use {orig}, {index}, {width}, {height}, {type}. Date tokens also available.</div>
            <div class="select-all-row">
                <button id="${type}SelectAllBtn">Include All in ZIP</button>
                <button id="${type}DeselectAllBtn">Exclude All from ZIP</button>
            </div>
        `;
    outputDiv.appendChild(batchActionsDiv);

    document
      .getElementById(`${type}ApplyBatchRenameBtn`)
      ?.addEventListener("click", () => applyBatchRename(type));
    document
      .getElementById(`${type}SelectAllBtn`)
      ?.addEventListener("click", () => toggleSelectAll(type, true));
    document
      .getElementById(`${type}DeselectAllBtn`)
      ?.addEventListener("click", () => toggleSelectAll(type, false));

    assets.forEach((asset) => {
      addAssetRowToOutput(type, asset, outputDiv);
    });

    const downloadSection = document.createElement("div");
    downloadSection.className = "download-all-section";
    downloadSection.innerHTML = `
            <h4>Download Selected Assets</h4>
            <div class="option-row">
                <label for="${type}ZipName">ZIP Filename:</label>
                <input type="text" id="${type}ZipName" value="${assetGeneratorState.defaultZipFilename.replace(".zip", `_${type}.zip`)}" placeholder="e.g., ${type}_export.zip">
            </div>
            <div class="option-row">
                <label for="${type}ZipSubdir">Subdirectory (optional):</label>
                <input type="text" id="${type}ZipSubdir" value="${assetGeneratorState.defaultZipSubDirectory}" placeholder="e.g., my_assets">
            </div>
            <button id="download${type}ZipBtn" class="primary-btn download-assets-zip">
                Download Selected ${type === "logo" ? "Logo" : "Banner"} Assets (ZIP)
            </button>
        `;
    outputDiv.appendChild(downloadSection);

    document
      .getElementById(`download${type}ZipBtn`)
      .addEventListener("click", () => {
        const zipName =
          document.getElementById(`${type}ZipName`)?.value ||
          assetGeneratorState.defaultZipFilename.replace(
            ".zip",
            `_${type}.zip`,
          );
        const subDir = document.getElementById(`${type}ZipSubdir`)?.value || "";
        downloadAllAssets(type, zipName, subDir);
      });

    updateDownloadButtonCount(type);
  } else {
    outputDiv.innerHTML += `<p>No assets generated.</p>`;
  }
}

function addAssetRowToOutput(type, asset, outputDiv) {
  const downloadItem = document.createElement("div");
  downloadItem.className = "generation-item";
  downloadItem.dataset.assetId = asset.id;

  const currentAsset = assetGeneratorState.generatedAssets[type].find(
    (a) => a.id === asset.id,
  );
  if (!currentAsset) return;

  const nameParts = currentAsset.name.split(".");
  const extension = nameParts.length > 1 ? nameParts.pop() : "";
  const baseName = nameParts.join(".");

  downloadItem.innerHTML = `
        <label class="include-in-zip-label" title="Include this file in the ZIP download">
            <input type="checkbox" class="include-in-zip" ${currentAsset.includeInZip ? "checked" : ""}>
        </label>
        <input type="text" class="editable-filename-input" value="${baseName}" data-extension="${extension}" title="Edit filename (press Enter to save)">
        <span class="filename-extension">.${extension}</span>
        ${currentAsset.isProtected ? `<span class="protected-indicator" title="Protection settings were applied to this asset.">${currentAsset.protectedIndicatorText}</span>` : ""}
        <div class="generation-item-actions">
            <button class="download-asset" title="Download this file">⬇</button>
            <button class="remove-asset" title="Remove this file">×</button>
        </div>
    `;

  const downloadSection = outputDiv.querySelector(".download-all-section");
  if (downloadSection) {
    outputDiv.insertBefore(downloadItem, downloadSection);
  } else {
    outputDiv.appendChild(downloadItem);
  }

  const includeCheckbox = downloadItem.querySelector(".include-in-zip");
  const inputField = downloadItem.querySelector(".editable-filename-input");
  const downloadBtn = downloadItem.querySelector(".download-asset");
  const removeBtn = downloadItem.querySelector(".remove-asset");

  includeCheckbox?.addEventListener("change", (e) => {
    updateAssetIncludeState(type, asset.id, e.target.checked);
    updateDownloadButtonCount(type);
  });

  const sanitizeFilename = (name) =>
    name.trim().replace(/[^a-zA-Z0-9_.\-@]/g, "_");
  const saveFilename = () => {
    const newBaseName = sanitizeFilename(inputField.value);
    const currentExtension = inputField.dataset.extension;
    if (newBaseName && newBaseName !== baseName) {
      const newFullName = `${newBaseName}.${currentExtension}`;
      updateAssetName(type, asset.id, newFullName);
      inputField.value = newBaseName;
    } else {
      inputField.value = baseName;
    }
  };
  inputField?.addEventListener("blur", saveFilename);
  inputField?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      saveFilename();
      inputField.blur();
    } else if (e.key === "Escape") {
      const originalAsset = assetGeneratorState.generatedAssets[type].find(
        (a) => a.id === asset.id,
      );
      const originalNameParts = originalAsset?.name.split(".");
      const originalBaseName =
        originalNameParts?.length > 1
          ? originalNameParts.slice(0, -1).join(".")
          : originalAsset?.name;
      inputField.value = originalBaseName || baseName;
      inputField.blur();
    }
  });

  downloadBtn?.addEventListener("click", () => {
    const currentAssetToDownload = assetGeneratorState.generatedAssets[
      type
    ].find((a) => a.id === asset.id);
    if (currentAssetToDownload) {
      downloadAsset(
        currentAssetToDownload.content,
        currentAssetToDownload.name,
        currentAssetToDownload.format,
      );
    }
  });

  removeBtn?.addEventListener("click", () => {
    removeAsset(type, asset.id);
    downloadItem.remove();
    updateDownloadButtonCount(type);
    if (assetGeneratorState.generatedAssets[type].length === 0) {
      const batchSection = outputDiv.querySelector(".batch-actions-section");
      const dlSection = outputDiv.querySelector(".download-all-section");
      if (batchSection) batchSection.remove();
      if (dlSection) dlSection.remove();
    }
  });
}

function updateAssetName(type, assetId, newName) {
  const assetIndex = assetGeneratorState.generatedAssets[type].findIndex(
    (a) => a.id === assetId,
  );
  if (assetIndex !== -1) {
    assetGeneratorState.generatedAssets[type][assetIndex].name = newName;
  }
}

function updateAssetIncludeState(type, assetId, include) {
  const assetIndex = assetGeneratorState.generatedAssets[type].findIndex(
    (a) => a.id === assetId,
  );
  if (assetIndex !== -1) {
    assetGeneratorState.generatedAssets[type][assetIndex].includeInZip =
      include;
  }
}

function removeAsset(type, assetId) {
  assetGeneratorState.generatedAssets[type] =
    assetGeneratorState.generatedAssets[type].filter((a) => a.id !== assetId);
}

function applyBatchRename(type) {
  const patternInput = document.getElementById(`${type}BatchRenamePattern`);
  const pattern =
    patternInput?.value.trim() || assetGeneratorState.defaultBatchRenamePattern;
  const assets = assetGeneratorState.generatedAssets[type];

  if (!pattern || assets.length === 0) return;

  assets.forEach((asset, index) => {
    const nameParts = asset.originalFormatName.split(".");
    const originalBase =
      nameParts.length > 1
        ? nameParts.slice(0, -1).join(".")
        : asset.originalFormatName;
    const extension = nameParts.length > 1 ? nameParts.pop() : asset.format;

    let newBaseName = pattern;
    const date = new Date();

    newBaseName = newBaseName.replace(/{orig}/g, originalBase);
    newBaseName = newBaseName.replace(/{index}/g, index + 1);
    newBaseName = newBaseName.replace(/{type}/g, type);
    newBaseName = newBaseName.replace(/{width}/g, asset.width || "auto");
    newBaseName = newBaseName.replace(/{height}/g, asset.height || "auto");

    const dateReplacements = {
      YYYY: date.getFullYear(),
      YY: date.getFullYear().toString().slice(-2),
      MM: (date.getMonth() + 1).toString().padStart(2, "0"),
      DD: date.getDate().toString().padStart(2, "0"),
      HH: date.getHours().toString().padStart(2, "0"),
      mm: date.getMinutes().toString().padStart(2, "0"),
      ss: date.getSeconds().toString().padStart(2, "0"),
    };
    for (const token in dateReplacements) {
      newBaseName = newBaseName.replace(
        new RegExp(`{${token}}`, "g"),
        dateReplacements[token],
      );
    }

    const sanitizedBase =
      newBaseName.trim().replace(/[^a-zA-Z0-9_.\-@]/g, "_") || originalBase;
    const newFullName = `${sanitizedBase}.${extension}`;

    asset.name = newFullName;

    const itemElement = document.querySelector(
      `.generation-item[data-asset-id="${asset.id}"]`,
    );
    const inputField = itemElement?.querySelector(".editable-filename-input");
    const extSpan = itemElement?.querySelector(".filename-extension");
    if (inputField) inputField.value = sanitizedBase;
    if (extSpan) extSpan.textContent = `.${extension}`;
  });

  window.showFeedback &&
    window.showFeedback(`Batch rename applied to ${type} assets.`, "success");
}

function toggleSelectAll(type, include) {
  const assets = assetGeneratorState.generatedAssets[type];
  assets.forEach((asset) => {
    asset.includeInZip = include;
    const itemElement = document.querySelector(
      `.generation-item[data-asset-id="${asset.id}"]`,
    );
    const checkbox = itemElement?.querySelector(".include-in-zip");
    if (checkbox) checkbox.checked = include;
  });
  updateDownloadButtonCount(type);
}

function updateDownloadButtonCount(type) {
  const downloadBtn = document.getElementById(`download${type}ZipBtn`);
  if (downloadBtn) {
    const includedAssets = assetGeneratorState.generatedAssets[type].filter(
      (a) => a.includeInZip,
    );
    const typeName = type === "logo" ? "Logo" : "Banner";
    downloadBtn.textContent = `Download ${includedAssets.length} Selected ${typeName} Assets (ZIP)`;
    downloadBtn.disabled = includedAssets.length === 0;
  }
}

async function convertSvgToFormat(
  svgDataUrl,
  format,
  width,
  height,
  visualStyle = "original",
) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        let finalWidth = width,
          finalHeight = height;
        const sourceWidth = img.naturalWidth || img.width;
        const sourceHeight = img.naturalHeight || img.height;
        if (!sourceWidth || !sourceHeight)
          return reject(new Error("Could not determine SVG dimensions"));
        if (assetGeneratorState.preserveAspectRatio && width && height) {
          const aspect = sourceWidth / sourceHeight,
            targetAspect = width / height;
          if (aspect > targetAspect) {
            finalWidth = width;
            finalHeight = Math.max(1, Math.round(width / aspect));
          } else {
            finalHeight = height;
            finalWidth = Math.max(1, Math.round(height * aspect));
          }
        } else if (!width && !height) {
          finalWidth = sourceWidth;
          finalHeight = sourceHeight;
        } else if (width && !height) {
          finalHeight = Math.max(
            1,
            Math.round(width / (sourceWidth / sourceHeight)),
          );
        } else if (height && !width) {
          finalWidth = Math.max(
            1,
            Math.round(height * (sourceWidth / sourceHeight)),
          );
        }

        const canvas = document.createElement("canvas");
        canvas.width = width || finalWidth;
        canvas.height = height || finalHeight;
        const ctx = canvas.getContext("2d");

        let needsBackground = !assetGeneratorState.useTransparentBackground;
        if (
          visualStyle === "white_transparent" &&
          !assetGeneratorState.useTransparentBackground
        ) {
          needsBackground = true;
          ctx.fillStyle = assetGeneratorState.whiteTransparentBgColor;
        } else {
          ctx.fillStyle = assetGeneratorState.defaultBackground;
        }

        if (needsBackground && format !== "png" && format !== "webp") {
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        const drawX = Math.max(0, (canvas.width - finalWidth) / 2);
        const drawY = Math.max(0, (canvas.height - finalHeight) / 2);
        ctx.drawImage(img, drawX, drawY, finalWidth, finalHeight);

        if (visualStyle === "bw") {
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imageData.data;
          for (let i = 0; i < data.length; i += 4) {
            const luminance =
              0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            data[i] = luminance;
            data[i + 1] = luminance;
            data[i + 2] = luminance;
          }
          ctx.putImageData(imageData, 0, 0);
        }

        let dataUrl,
          quality = 1.0;
        switch (format) {
          case "png":
            dataUrl = canvas.toDataURL("image/png");
            break;
          case "jpg":
          case "jpeg":
            if (
              assetGeneratorState.useTransparentBackground &&
              visualStyle !== "white_transparent"
            ) {
              ctx.globalCompositeOperation = "destination-over";
              ctx.fillStyle = assetGeneratorState.defaultBackground;
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.globalCompositeOperation = "source-over";
            }
            quality = assetGeneratorState.jpgQuality;
            dataUrl = canvas.toDataURL("image/jpeg", quality);
            break;
          case "webp":
            quality = assetGeneratorState.webpQuality;
            dataUrl = canvas.toDataURL("image/webp", quality);
            break;
          case "ico":
            const icoCanvas = document.createElement("canvas");
            icoCanvas.width = 32;
            icoCanvas.height = 32;
            const icoCtx = icoCanvas.getContext("2d");
            if (needsBackground) {
              icoCtx.fillStyle =
                visualStyle === "white_transparent"
                  ? assetGeneratorState.whiteTransparentBgColor
                  : assetGeneratorState.defaultBackground;
              icoCtx.fillRect(0, 0, 32, 32);
            }
            icoCtx.drawImage(
              canvas,
              0,
              0,
              canvas.width,
              canvas.height,
              0,
              0,
              32,
              32,
            );
            dataUrl = icoCanvas.toDataURL("image/png");
            break;
          default:
            reject(new Error(`Unsupported format: ${format}`));
            return;
        }
        resolve(dataUrl);
      } catch (error) {
        reject(error);
      }
    };
    img.onerror = (e) =>
      reject(
        new Error(
          `Failed to load SVG for conversion. Error: ${e.type || "Unknown error"}`,
        ),
      );
    img.crossOrigin = "anonymous";
    img.src = svgDataUrl;
  });
}

function dataURLtoBlob(dataurl) {
  try {
    const arr = dataurl.split(",");
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || mimeMatch.length < 2)
      throw new Error("Could not determine MIME type");
    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  } catch (e) {
    console.error("Error converting data URL to Blob:", e);
    return null;
  }
}

async function downloadAllAssets(
  type,
  zipFilename = assetGeneratorState.defaultZipFilename,
  subDirectory = assetGeneratorState.defaultZipSubDirectory,
) {
  const assetsToZip = assetGeneratorState.generatedAssets[type].filter(
    (asset) => asset.includeInZip,
  );

  if (!assetsToZip || assetsToZip.length === 0) {
    alert(`No ${type} assets selected to download.`);
    window.showFeedback &&
      window.showFeedback(
        `No ${type} assets selected for ZIP download.`,
        "warning",
      );
    return;
  }

  window.showFeedback &&
    window.showFeedback(
      `Creating ZIP for ${assetsToZip.length} selected ${type} assets...`,
      "info",
    );
  console.log(`Creating ZIP for ${assetsToZip.length} ${type} assets...`);
  const zip = new JSZip();
  const folder = subDirectory ? zip.folder(subDirectory) : zip;

  for (const asset of assetsToZip) {
    try {
      let blob;
      if (
        asset.format === "svg" &&
        typeof asset.content === "string" &&
        !asset.content.startsWith("data:")
      ) {
        blob = new Blob([asset.content], { type: "image/svg+xml" });
      } else if (
        typeof asset.content === "string" &&
        asset.content.startsWith("data:")
      ) {
        blob = dataURLtoBlob(asset.content);
      } else if (asset.content instanceof Blob) {
        blob = asset.content;
      }
      if (blob) {
        if (
          window.fileHandler &&
          window.fileHandler.getFileHandlingOptions().modifyDates
        ) {
          const customFile = window.fileHandler.createFileWithCustomDate(
            blob,
            asset.name,
            { type: blob.type },
          );
          folder.file(asset.name, customFile);
        } else {
          folder.file(asset.name, blob);
        }
      } else {
        console.warn(`Skipping asset ${asset.name}: blob conversion error.`);
      }
    } catch (error) {
      console.error(`Failed to add asset ${asset.name} to zip:`, error);
    }
  }

  try {
    const content = await zip.generateAsync({
      type: "blob",
      compression: assetGeneratorState.zipCompression,
      compressionOptions: { level: assetGeneratorState.zipCompressionLevel },
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(content);
    link.download = zipFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
    console.log(`ZIP download triggered as ${zipFilename}.`);
    window.showFeedback &&
      window.showFeedback(
        `Downloaded ${assetsToZip.length} ${type} assets as ${zipFilename}`,
        "success",
      );
  } catch (err) {
    console.error("Error generating zip file:", err);
    alert("Failed to generate zip file. Check console.");
    window.showFeedback &&
      window.showFeedback("Failed to generate ZIP file.", "error");
  }
}

function downloadAsset(content, fileName, format) {
  const link = document.createElement("a");
  if (format === "svg" && content.startsWith("data:image/svg+xml")) {
    const byteString = atob(content.split(",")[1]);
    const mimeString = content.split(",")[0].split(":")[1].split(";")[0];
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    const blob = new Blob([ab], { type: mimeString });

    if (
      window.fileHandler &&
      window.fileHandler.getFileHandlingOptions().modifyDates
    ) {
      const customFile = window.fileHandler.createFileWithCustomDate(
        blob,
        fileName,
        { type: mimeString },
      );
      link.href = URL.createObjectURL(customFile);
    } else {
      link.href = URL.createObjectURL(blob);
    }
  } else {
    link.href = content;
  }
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (link.href.startsWith("blob:")) {
    URL.revokeObjectURL(link.href);
  }
}

function clearGeneratedAssets(type) {
  assetGeneratorState.generatedAssets[type] = [];
  const outputDiv = document.getElementById("generationOutput");
  if (outputDiv) outputDiv.innerHTML = "";
}

function clearAllAssetGeneration() {
  assetGeneratorState.logoSvg = null;
  assetGeneratorState.logoSvgText = null;
  assetGeneratorState.logoName = "";
  assetGeneratorState.logoIsSmil = false;
  assetGeneratorState.bannerSvg = null;
  assetGeneratorState.bannerSvgText = null;
  assetGeneratorState.bannerName = "";
  assetGeneratorState.bannerIsSmil = false;
  assetGeneratorState.generatedAssets.logo = [];
  assetGeneratorState.generatedAssets.banner = [];

  const logoPreview = document.getElementById("logoPreview");
  const bannerPreview = document.getElementById("bannerPreview");
  const generationOutput = document.getElementById("generationOutput");
  const genLogoBtn = document.getElementById("generateLogoAssetsBtn");
  const genBannerBtn = document.getElementById("generateBannerAssetsBtn");
  const logoInput = document.getElementById("logoInput");
  const bannerInput = document.getElementById("bannerInput");

  if (logoPreview) logoPreview.innerHTML = "";
  if (bannerPreview) bannerPreview.innerHTML = "";
  if (generationOutput) generationOutput.innerHTML = "";
  if (genLogoBtn) genLogoBtn.disabled = true;
  if (genBannerBtn) genBannerBtn.disabled = true;
  if (logoInput) logoInput.value = "";
  if (bannerInput) bannerInput.value = "";
  const logoSmilBadge = document.getElementById("logoSmilBadge");
  const bannerSmilBadge = document.getElementById("bannerSmilBadge");
  const logoSmilCtrl = document.getElementById("logoSmilControls");
  const bannerSmilCtrl = document.getElementById("bannerSmilControls");
  if (logoSmilBadge) logoSmilBadge.style.display = "none";
  if (bannerSmilBadge) bannerSmilBadge.style.display = "none";
  if (logoSmilCtrl) logoSmilCtrl.style.display = "none";
  if (bannerSmilCtrl) bannerSmilCtrl.style.display = "none";

  assetGeneratorState.visualStyle = "original";
  const visualStyleRadios = document.querySelectorAll(
    'input[name="visualStyle"]',
  );
  visualStyleRadios.forEach(
    (radio) => (radio.checked = radio.value === "original"),
  );
}

window.assetGenerator = {
  getState: () => assetGeneratorState,
  generateLogoAssets,
  generateBannerAssets,
  clearAllAssetGeneration,
  handleUploadFromDataUrl,
};
