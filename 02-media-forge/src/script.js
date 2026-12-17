// CAD-AI Protection Suite - Main JavaScript

import "jszip";
import { initImageGallery } from "./imageGallery.js";

// Global state
const state = {
  files: [], // Uploaded files { file: File, id: string, originalBaseName: string, originalExtension: string, outputBaseName: string }
  selectedFileId: null, // ID of the currently selected file
  processedFiles: [], // Files after protection applied {..., protectedName: string, ...}
  defaultProtectedZipFilename: "protected_files.zip",
  defaultProtectedZipSubDirectory: "protected",
  protectedZipCompression: "DEFLATE",
  protectedZipCompressionLevel: 6,
  defaultProtectionOptions: {
    addMetadata: true,
    addWatermark: false, // Default watermark to off
    embedHash: true,
    svgScriptProtection: true,
    watermarkType: "text",
    watermarkScale: 0.25, // Default scale
    watermarkOpacity: 50, // Default opacity
    watermarkText: " Protected", // Default text
    watermarkPosition: "bottom-right", // Default position
  },
  protectionCompatibility: {
    svg: {
      addMetadata: true, // Can embed <metadata> block
      addWatermark: true, // Can add <image> or <text> elements
      embedHash: true, // Can embed hash within <metadata>
      svgScriptProtection: true, // Can embed <script>
    },
    png: {
      addMetadata: false, // Possible via tEXt/iTXt, but complex client-side (Marking false for simplicity)
      addWatermark: true, // Can draw on canvas
      embedHash: false, // Possible via metadata/steganography, complex client-side
      svgScriptProtection: false,
    },
    jpg: {
      addMetadata: false, // Possible via EXIF/XMP, very complex client-side
      addWatermark: true, // Can draw on canvas
      embedHash: false, // Difficult client-side
      svgScriptProtection: false,
    },
    jpeg: {
      // Alias for jpg
      addMetadata: false,
      addWatermark: true,
      embedHash: false,
      svgScriptProtection: false,
    },
    webp: {
      addMetadata: false, // Complex client-side
      addWatermark: true, // Can draw on canvas
      embedHash: false, // Difficult client-side
      svgScriptProtection: false,
    },
    ico: {
      addMetadata: false, // Generally not supported
      addWatermark: false, // Complex format, generally no
      embedHash: false,
      svgScriptProtection: false,
    },
    // PDF support is conceptual, implementation would require a library like pdf-lib
    pdf: {
      addMetadata: false, // Partial XMP support often possible, mark false for client-side simplicity
      addWatermark: false, // Requires lib
      embedHash: false, // Possible in metadata or content stream, mark false for client-side
      svgScriptProtection: false, // PDF JS embedding is different
    },
  },
  protectionIncompatibilityMessages: {
    addMetadata: "Metadata embedding support varies; best for SVG client-side.",
    addWatermark: "Watermark not supported/reliable for this file type.",
    embedHash:
      "Hash embedding not standard or feasible client-side for this type.",
    svgScriptProtection: "Script protection only available for SVG files.",
  },
  compatibilityStyles: {
    compatible: "protection-compatible",
    incompatible: "protection-incompatible",
    warning: "protection-warning", // Use warning for partial/complex support
  },
  protectedFileSuffix: "_protected",
  convertedFileSuffix: "_exported",
  unsupportedFileSuffix: "_unsupported",
  svgProtectionScriptContent:
    'console.warn("Protected by CAD-AI"); /* Tampering may be logged */',
  svgProtectionScriptIdentifier: "CAD-AI Protection Script",
  popupDuration: 5000,
  feedbackPopupDuration: 3500,
  protectionStatusSymbols: {
    M: {
      ON: "M✅",
      OFF: "M❌",
      UNVERIFIED: "M❓",
      tooltip: "Metadata Protection",
    },
    W: {
      ON: "W✅",
      OFF: "W❌",
      UNVERIFIED: "W❓",
      tooltip: "Watermark Protection",
    },
    H: { ON: "H✅", OFF: "H❌", UNVERIFIED: "H❓", tooltip: "Hash Embedded" },
    S: {
      ON: "S✅",
      OFF: "S❌",
      UNVERIFIED: "S❓",
      tooltip: "Script Protection",
    },
  },
  svgWatermarkGroupId: "cadai-watermark-group",
  svgMetadataId: "cadai-metadata",
  defaultCreator: "Your Name",
  defaultLicense: "all-rights-reserved",
  defaultWatermarkText: " Protected",
  showConditionalPanels: false,
  config: {
    metadata: {
      creator: "Your Name",
      license: "all-rights-reserved",
      creationDate: new Date().toISOString().split("T")[0],
      /* custom metadata fields */
      customFields: [],
    },
    protection: {
      /* enable/disable metadata embedding */
      addMetadata: true,
      /* enable/disable visible watermarking */
      addWatermark: false, // Default false
      /* watermark text content */
      watermarkText: " Protected",
      /* watermark position on images */
      watermarkPosition: "bottom-right",
      /* watermark type (text or image) */
      watermarkType: "text",
      /* watermark image data */
      watermarkImage: null,
      /* watermark opacity percentage */
      watermarkOpacity: 50,
      /* watermark scale percentage */
      watermarkScale: 0.25, // Use watermarkState.currentScale
      /* enable/disable hash embedding */
      embedHash: true,
      /* enable/disable SVG script protection */
      svgScriptProtection: true,
      webhookUrl: "",
    },
    fileHandling: {
      /* enable/disable file renaming */
      renameFiles: false,
      /* file rename pattern */
      renamePattern: "YYMMDD-*",
      /* enable/disable date modification */
      modifyDates: false,
      /* file date value */
      fileDate: new Date(),
    },
  },
};

const buttonSizeReduction = 0.85; // Factor to reduce button size (1.0 = normal, 0.8 = 20% smaller)
const minFilesForActions = 1;

function formatFileSize(bytes) {
  if (bytes === 0) return "0 Bytes";

  const units = ["Bytes", "KB", "MB", "GB", "TB"];
  const k = 1024;
  const decimals = 1;

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return (
    parseFloat((bytes / Math.pow(k, i)).toFixed(decimals)) + " " + units[i]
  );
}

// Deep copy initial config for reset functionality
const defaultConfig = JSON.parse(JSON.stringify(state.config));

// Make state accessible to all modules
window.getStateForWatermark = () => state;
window.getStateForMetadata = () => state;
window.getStateForFileHandler = () => state;
window.getStateForImageConverter = () => state;

// Global keyboard shortcut: CTRL+SHIFT+0 to open API Settings
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.shiftKey && e.key === ")") {
    // ')' is SHIFT+0
    e.preventDefault();
    openApiSettings();
  }
});

// Function to open API Settings widget
function openApiSettings() {
  if (typeof SmartPopup === "undefined") {
    console.warn("SmartPopup library not loaded. Cannot open API Settings.");
    alert(
      "API Settings widget not available. Please check SmartPopup library is loaded.",
    );
    return;
  }

  // Use showAPISettings() method from SmartPopup library
  SmartPopup.showAPISettings();
}

// Make function globally available
window.openApiSettings = openApiSettings;

// DOM Elements
document.addEventListener("DOMContentLoaded", () => {
  // No longer check login status, just initialize the app
  initApp();
});

// Define updateConfigView before initApp calls it
// This function ensures the entire configuration UI reflects the current state.config
function updateConfigView() {
  updateTableView(); // Update the main table view
  // If JSON view is active, update it too
  const jsonView = document.getElementById("jsonView");
  const jsonViewBtn = document.getElementById("jsonViewBtn");
  if (jsonView && jsonViewBtn && jsonViewBtn.classList.contains("active")) {
    const configJsonEl = document.getElementById("configJson");
    if (configJsonEl) {
      configJsonEl.value = JSON.stringify(state.config, null, 2);
    }
  }
  // If Metadata table view is active, update it (sync state -> module -> render)
  const metadataTableView = document.getElementById("metadataTableView");
  const metadataTableBtn = document.getElementById("metadataTableBtn");
  if (
    metadataTableView &&
    metadataTableBtn &&
    metadataTableBtn.classList.contains("active")
  ) {
    if (window.metadataHandler?.syncFromMainState) {
      window.metadataHandler.syncFromMainState(state.config.metadata);
    }
    if (window.metadataHandler?.updateMetadataTable) {
      window.metadataHandler.updateMetadataTable();
    }
  }
  // Update file handling options UI
  const renameFilesEl = document.getElementById("renameFiles");
  if (renameFilesEl)
    renameFilesEl.checked = state.config.fileHandling.renameFiles;
  const renamePatternEl = document.getElementById("renamePattern");
  if (renamePatternEl)
    renamePatternEl.value = state.config.fileHandling.renamePattern;
  const modifyDatesEl = document.getElementById("modifyDates");
  if (modifyDatesEl)
    modifyDatesEl.checked = state.config.fileHandling.modifyDates;
  const fileDateEl = document.getElementById("fileDate");
  // Ensure fileDate is correctly formatted for the input type='date'
  if (fileDateEl) {
    try {
      // Check if it's a Date object or a string that needs parsing
      let dateValue = state.config.fileHandling.fileDate;
      if (!(dateValue instanceof Date)) {
        dateValue = new Date(dateValue); // Attempt to parse if string
      }
      // Check if the date is valid before setting
      if (!isNaN(dateValue.getTime())) {
        // Format as YYYY-MM-DD
        const year = dateValue.getFullYear();
        const month = (dateValue.getMonth() + 1).toString().padStart(2, "0");
        const day = dateValue.getDate().toString().padStart(2, "0");
        fileDateEl.value = `${year}-${month}-${day}`;
      } else {
        fileDateEl.value = ""; // Clear if invalid date
      }
    } catch (e) {
      console.warn("Error setting file date input:", e);
      fileDateEl.value = ""; // Clear on error
    }
  }
  // Update general protection options checkboxes
  const addMetadataProtectionEl = document.getElementById(
    "addMetadataProtection",
  );
  if (addMetadataProtectionEl)
    addMetadataProtectionEl.checked = state.config.protection.addMetadata;
  const addWatermarkProtectionEl = document.getElementById(
    "addWatermarkProtection",
  );
  if (addWatermarkProtectionEl)
    addWatermarkProtectionEl.checked = state.config.protection.addWatermark;
  const addHashProtectionEl = document.getElementById("addHashProtection");
  if (addHashProtectionEl)
    addHashProtectionEl.checked = state.config.protection.embedHash;

  // Update watermark scale config based on watermark module state
  if (window.watermarkHandler) {
    state.config.protection.watermarkScale =
      window.watermarkHandler.getWatermarkState().currentScale;
  }

  // Inject protection status display area (moved earlier)
  // injectProtectionStatusUI(); // Moved before listener setup
}

function updateTableView() {
  const creatorNameEl = document.getElementById("creatorName");
  if (creatorNameEl)
    creatorNameEl.value = state.config.metadata.creator || state.defaultCreator;

  const licenseEl = document.getElementById("license");
  if (licenseEl)
    licenseEl.value = state.config.metadata.license || state.defaultLicense;

  const creationDateEl = document.getElementById("creationDate");
  if (creationDateEl)
    creationDateEl.value =
      state.config.metadata.creationDate ||
      new Date().toISOString().split("T")[0];

  const addMetadataEl = document.getElementById("addMetadata");
  if (addMetadataEl)
    addMetadataEl.checked = state.config.protection.addMetadata;

  const addWatermarkEl = document.getElementById("addWatermark");
  if (addWatermarkEl)
    addWatermarkEl.checked = state.config.protection.addWatermark;

  const watermarkTextEl = document.getElementById("watermarkText");
  if (watermarkTextEl)
    watermarkTextEl.value =
      state.config.protection.watermarkText || state.defaultWatermarkText;

  const watermarkPositionEl = document.getElementById("watermarkPosition");
  if (watermarkPositionEl)
    watermarkPositionEl.value =
      state.config.protection.watermarkPosition || "bottom-right";

  const watermarkTypeEl = document.getElementById("watermarkType");
  if (watermarkTypeEl)
    watermarkTypeEl.value = state.config.protection.watermarkType || "text";

  const watermarkOpacityEl = document.getElementById("watermarkOpacity");
  if (watermarkOpacityEl)
    watermarkOpacityEl.value = state.config.protection.watermarkOpacity || 50;

  const embedHashEl = document.getElementById("embedHash");
  if (embedHashEl) embedHashEl.checked = state.config.protection.embedHash;

  const svgScriptProtectionEl = document.getElementById("svgScriptProtection");
  if (svgScriptProtectionEl)
    svgScriptProtectionEl.checked = state.config.protection.svgScriptProtection;

  const webhookUrlEl = document.getElementById("webhookUrl");
  if (webhookUrlEl)
    webhookUrlEl.value = state.config.protection.webhookUrl || "";
}

function initApp() {
  // Initialize current date only if the element exists
  const creationDateEl = document.getElementById("creationDate");
  if (creationDateEl) {
    creationDateEl.value = new Date().toISOString().split("T")[0];
  }

  // Initialize Image Gallery
  initImageGallery();

  // Inject UI elements from modules FIRST
  injectProtectionStatusUI();
  // injectGeneralProtectionOptionsUI(); // removed from UI per 2026-05-30
  // File Handling + Export PNG injection removed from UI per 2026-05-30
  // if (window.fileHandler?.injectFileHandlerUI) {
  //     window.fileHandler.injectFileHandlerUI();
  // }
  // Inject other UI elements if needed by modules

  // Set up event listeners AFTER elements are injected
  setupEventListeners();

  // Initialize the config view AFTER setting up listeners
  updateConfigView();

  // Remove logout button if it exists (from previous runs perhaps)
  const footer = document.querySelector("footer");
  const logoutButton = footer?.querySelector("#logoutBtn");
  if (logoutButton) {
    logoutButton.remove();
  }

  // Initialize SVG Exporter UI if the module exists and view exists
  if (
    window.svgExporter &&
    typeof window.svgExporter.setupSvgExporter === "function" &&
    document.getElementById("svgExporterView")
  ) {
    if (!window.svgExporterSetupDone) {
      window.svgExporter.setupSvgExporter();
      window.svgExporterSetupDone = true;
    }
  }
  // Initialize Asset Generator UI (already handled in assetGenerator.js DOMContentLoaded)
  // Initialize File Handler state and listeners (after injection)
  if (window.fileHandler?.initFileHandlerUIState) {
    window.fileHandler.initFileHandlerUIState();
  }

  // Initialize Image Viewer UI
  if (
    window.imageViewer &&
    typeof window.imageViewer.initImageViewer === "function"
  ) {
    window.imageViewer.initImageViewer();
  }

  // Set initial protection option states from defaults
  const addMetadataProtectionElInit = document.getElementById(
    "addMetadataProtection",
  );
  if (addMetadataProtectionElInit)
    addMetadataProtectionElInit.checked = state.config.protection.addMetadata;
  const addWatermarkProtectionElInit = document.getElementById(
    "addWatermarkProtection",
  );
  if (addWatermarkProtectionElInit)
    addWatermarkProtectionElInit.checked = state.config.protection.addWatermark;
  const addHashProtectionElInit = document.getElementById("addHashProtection");
  if (addHashProtectionElInit)
    addHashProtectionElInit.checked = state.config.protection.embedHash;

  // Update the main protection checkboxes as well to match initial config
  const addMetadataMainEl = document.getElementById("addMetadata");
  if (addMetadataMainEl)
    addMetadataMainEl.checked = state.config.protection.addMetadata;
  const addWatermarkMainEl = document.getElementById("addWatermark");
  if (addWatermarkMainEl)
    addWatermarkMainEl.checked = state.config.protection.addWatermark;
  const embedHashMainEl = document.getElementById("embedHash");
  if (embedHashMainEl)
    embedHashMainEl.checked = state.config.protection.embedHash;
  const svgScriptProtectionMainEl = document.getElementById(
    "svgScriptProtection",
  );
  if (svgScriptProtectionMainEl)
    svgScriptProtectionMainEl.checked =
      state.config.protection.svgScriptProtection;

  // Update watermark scale config based on watermark module state
  if (window.watermarkHandler) {
    state.config.protection.watermarkScale =
      window.watermarkHandler.getWatermarkState().currentScale;
  }

  // Initial button state update
  updateActionButtonStates();

  // Moved earlier: injectProtectionStatusUI();
}

// --- DOM Event Listeners ---
function setupEventListeners() {
  const dropArea = document.getElementById("dropArea");
  const fileInput = document.getElementById("fileInput");
  const selectFilesBtn = document.getElementById("selectFiles");

  const viewerBtn = document.getElementById("viewerBtn");
  const viewerView = document.getElementById("viewerView");

  // File upload handlers now managed by imageGallery.js
  // if (dropArea) {
  //     dropArea.addEventListener('dragover', (e) => {
  //         e.preventDefault();
  //         dropArea.classList.add('active');
  //     });

  //     dropArea.addEventListener('dragleave', () => {
  //         dropArea.classList.remove('active');
  //     });

  //     dropArea.addEventListener('drop', (e) => {
  //         e.preventDefault();
  //         dropArea.classList.remove('active');
  //         handleFiles(e.dataTransfer.files);
  //     });
  // }
  // if (selectFilesBtn) selectFilesBtn.addEventListener('click', () => fileInput.click());
  // if (fileInput) fileInput.addEventListener('change', () => handleFiles(fileInput.files));

  // Config view toggle
  const tableViewBtn = document.getElementById("tableViewBtn");
  const jsonViewBtn = document.getElementById("jsonViewBtn");
  const metadataTableBtn = document.getElementById("metadataTableBtn");
  const assetGenerationBtn = document.getElementById("assetGenerationBtn");
  const svgExporterBtn = document.getElementById("svgExporterBtn");

  const tableView = document.getElementById("tableView");
  const jsonView = document.getElementById("jsonView");
  const metadataTableView = document.getElementById("metadataTableView");
  const assetGenerationView = document.getElementById("assetGenerationView");
  const svgExporterView = document.getElementById("svgExporterView");

  const allViews = [
    tableView,
    jsonView,
    metadataTableView,
    assetGenerationView,
    svgExporterView,
  ].filter((el) => el);
  const allButtons = [
    tableViewBtn,
    jsonViewBtn,
    metadataTableBtn,
    assetGenerationBtn,
    svgExporterBtn,
  ].filter((el) => el);

  function setActiveView(activeView, activeButton) {
    // First, update the state from the *currently* visible view before switching
    updateConfigFromCurrentView();

    // Then hide all and show the active one
    allViews.forEach((view) => view?.classList.add("hidden"));
    allButtons.forEach((button) => button?.classList.remove("active"));

    if (activeView) activeView.classList.remove("hidden");
    if (activeButton) activeButton.classList.add("active");

    // Special handling for specific views *after* showing them
    if (activeButton === jsonViewBtn) {
      const configJsonEl = document.getElementById("configJson");
      if (configJsonEl) {
        configJsonEl.value = JSON.stringify(state.config, null, 2);
      }
    } else if (activeButton === metadataTableBtn) {
      // Sync main config -> metadata module -> render table
      if (window.metadataHandler?.syncFromMainState) {
        window.metadataHandler.syncFromMainState(state.config.metadata);
      }
      if (window.metadataHandler?.updateMetadataTable) {
        window.metadataHandler.updateMetadataTable();
      }
    } else if (activeButton === tableViewBtn) {
      // Update table view with current state (redundant if updateConfigFromCurrentView worked, but safe)
      updateTableView();
    }
  }

  window.setActiveView = (viewId) => {
    const viewMap = {
      tableView: tableView,
      jsonView: jsonView,
      metadataTableView: metadataTableView,
      assetGenerationView: assetGenerationView,
      svgExporterView: svgExporterView,
      viewerView: viewerView,
    };
    const buttonMap = {
      tableView: tableViewBtn,
      jsonView: jsonViewBtn,
      metadataTableView: metadataTableBtn,
      assetGenerationView: assetGenerationBtn,
      svgExporterView: svgExporterBtn,
      viewerView: viewerBtn,
    };
    const view = viewMap[viewId];
    const button = buttonMap[viewId];
    if (view && button) {
      setActiveView(view, button);
    } else {
      console.warn(`View or button for ID "${viewId}" not found.`);
    }
  };

  if (tableViewBtn)
    tableViewBtn.addEventListener("click", () =>
      setActiveView(tableView, tableViewBtn),
    );
  if (jsonViewBtn)
    jsonViewBtn.addEventListener("click", () =>
      setActiveView(jsonView, jsonViewBtn),
    );
  if (metadataTableBtn)
    metadataTableBtn.addEventListener("click", () =>
      setActiveView(metadataTableView, metadataTableBtn),
    );
  if (assetGenerationBtn)
    assetGenerationBtn.addEventListener("click", () =>
      setActiveView(assetGenerationView, assetGenerationBtn),
    );
  if (svgExporterBtn)
    svgExporterBtn.addEventListener("click", () =>
      setActiveView(svgExporterView, svgExporterBtn),
    );

  if (viewerBtn)
    viewerBtn.addEventListener("click", () =>
      setActiveView(viewerView, viewerBtn),
    );

  // Table View Form inputs - Add checks for element existence
  const creatorNameEl = document.getElementById("creatorName");
  if (creatorNameEl)
    creatorNameEl.addEventListener("change", () => updateConfigFromTable());

  const licenseEl = document.getElementById("license");
  if (licenseEl)
    licenseEl.addEventListener("change", () => updateConfigFromTable());

  const creationDateElSetup = document.getElementById("creationDate");
  if (creationDateElSetup)
    creationDateElSetup.addEventListener("change", () =>
      updateConfigFromTable(),
    );

  const addMetadataEl = document.getElementById("addMetadata");
  if (addMetadataEl)
    addMetadataEl.addEventListener("change", (e) => {
      setProtectionConfigValue("addMetadata", e.target.checked);
      updateConfigFromTable();
    });

  const addWatermarkEl = document.getElementById("addWatermark");
  if (addWatermarkEl)
    addWatermarkEl.addEventListener("change", (e) => {
      setProtectionConfigValue("addWatermark", e.target.checked);
      updateConfigFromTable();
    });

  const watermarkTextEl = document.getElementById("watermarkText");
  if (watermarkTextEl)
    watermarkTextEl.addEventListener("change", () => {
      updateConfigFromTable();
      if (window.watermarkHandler)
        window.watermarkHandler.updateWatermarkPreview();
    });

  const watermarkPositionEl = document.getElementById("watermarkPosition");
  if (watermarkPositionEl)
    watermarkPositionEl.addEventListener("change", () => {
      updateConfigFromTable();
      if (window.watermarkHandler)
        window.watermarkHandler.updateWatermarkPreview();
    });

  const watermarkTypeEl = document.getElementById("watermarkType");
  if (watermarkTypeEl)
    watermarkTypeEl.addEventListener("change", (e) => {
      updateConfigFromTable();
      if (window.watermarkHandler) {
        window.watermarkHandler.getWatermarkState().watermarkType =
          e.target.value;
        window.watermarkHandler.toggleWatermarkUI();
        window.watermarkHandler.updateWatermarkPreview();
      }
    });

  const watermarkOpacityEl = document.getElementById("watermarkOpacity");
  if (watermarkOpacityEl)
    watermarkOpacityEl.addEventListener("input", () => {
      // Use input for live update
      updateConfigFromTable();
      if (window.watermarkHandler)
        window.watermarkHandler.updateWatermarkPreview();
    });

  const embedHashEl = document.getElementById("embedHash");
  if (embedHashEl)
    embedHashEl.addEventListener("change", (e) => {
      setProtectionConfigValue("embedHash", e.target.checked);
      updateConfigFromTable();
    });

  const svgScriptProtectionEl = document.getElementById("svgScriptProtection");
  if (svgScriptProtectionEl)
    svgScriptProtectionEl.addEventListener("change", (e) => {
      setProtectionConfigValue("svgScriptProtection", e.target.checked);
      updateConfigFromTable();
    });

  const webhookUrlEl = document.getElementById("webhookUrl");
  if (webhookUrlEl)
    webhookUrlEl.addEventListener("change", () => updateConfigFromTable());

  // Protection options in file options section (added via injectGeneralProtectionOptionsUI)
  const addMetadataProtectionElSetup = document.getElementById(
    "addMetadataProtection",
  );
  if (addMetadataProtectionElSetup)
    addMetadataProtectionElSetup.addEventListener("change", (e) => {
      setProtectionConfigValue("addMetadata", e.target.checked);
    });

  const addWatermarkProtectionElSetup = document.getElementById(
    "addWatermarkProtection",
  );
  if (addWatermarkProtectionElSetup)
    addWatermarkProtectionElSetup.addEventListener("change", (e) => {
      setProtectionConfigValue("addWatermark", e.target.checked);
    });

  const addHashProtectionElSetup = document.getElementById("addHashProtection");
  if (addHashProtectionElSetup)
    addHashProtectionElSetup.addEventListener("change", (e) => {
      setProtectionConfigValue("embedHash", e.target.checked);
    });

  // File handling option listeners are now set up in fileHandler.js initFileHandlerUIState

  // Config actions
  const saveConfigBtn = document.getElementById("saveConfigBtn");
  if (saveConfigBtn) saveConfigBtn.addEventListener("click", saveConfig);

  const loadConfigBtn = document.getElementById("loadConfigBtn");
  if (loadConfigBtn) loadConfigBtn.addEventListener("click", loadConfig);

  const defaultConfigBtn = document.getElementById("defaultConfigBtn");
  if (defaultConfigBtn)
    defaultConfigBtn.addEventListener("click", resetToDefaultConfig);

  // Process button
  const processBtnSetup = document.getElementById("processBtn");
  if (processBtnSetup) processBtnSetup.addEventListener("click", processFiles);

  // Download all PROTECTED files button (listener added dynamically)

  // Clear All button
  const clearAllBtnSetup = document.getElementById("clearAllBtn");
  if (clearAllBtnSetup) clearAllBtnSetup.addEventListener("click", clearAll);

  // Clean File Button listener is added dynamically in injectProtectionStatusUI
}

// --- Protection Status & Cleaning ---

function injectProtectionStatusUI() {
  const fileOptionsDiv = document.querySelector(".file-options");
  // Only inject if the container exists and status isn't already there
  if (fileOptionsDiv && !document.getElementById("protectionStatusContainer")) {
    const statusDiv = document.createElement("div");
    statusDiv.id = "protectionStatusContainer";
    statusDiv.innerHTML = `
            <h4 class="protection-status-header">Selected File Status</h4>
            <div class="status-indicators">
                <span id="status-M" class="status-indicator" title="Metadata Protection">M❓</span>
                <span id="status-W" class="status-indicator" title="Watermark Protection">W❓</span>
                <span id="status-H" class="status-indicator" title="Hash Embedded">H❓</span>
                <span id="status-S" class="status-indicator" title="Script Protection">S❓</span>
            </div>
            <button id="cleanFileBtn" class="secondary-btn clean-btn" style="display: none;"> Clean File</button>
        `;
    // Prepend status to fileOptionsDiv for better layout flow maybe? Or append. Let's stick with append for now.
    fileOptionsDiv.appendChild(statusDiv);

    // Add listener for the dynamically added button
    const cleanBtn = document.getElementById("cleanFileBtn");
    if (cleanBtn) {
      cleanBtn.addEventListener("click", cleanSelectedFile);
    }
  }
}

function injectGeneralProtectionOptionsUI() {
  const fileOptionsDiv = document.querySelector(".file-options");
  // Only inject if the container exists and general options aren't already there
  if (fileOptionsDiv && !document.getElementById("generalProtectionOptions")) {
    const optionsDiv = document.createElement("div");
    optionsDiv.id = "generalProtectionOptions";
    optionsDiv.className = "panel-hidden";
    optionsDiv.innerHTML = `
            <h3>General Protection Options</h3>
            <div class="option-row">
                <label for="addMetadataProtection">Add Metadata:</label>
                <input type="checkbox" id="addMetadataProtection" checked>
            </div>
            <div class="option-row">
                <label for="addWatermarkProtection">Add Watermark:</label>
                <input type="checkbox" id="addWatermarkProtection">
            </div>
            <div class="option-row">
                <label for="addHashProtection">Embed Hash:</label>
                <input type="checkbox" id="addHashProtection" checked>
            </div>
        `;

    // Insert after protection status container if it exists, otherwise append
    const protectionStatus = document.getElementById(
      "protectionStatusContainer",
    );
    if (protectionStatus && protectionStatus.parentNode === fileOptionsDiv) {
      protectionStatus.parentNode.insertBefore(
        optionsDiv,
        protectionStatus.nextSibling,
      );
    } else {
      fileOptionsDiv.appendChild(optionsDiv);
    }
  }
}

function clearAll() {
  if (state.files.length === 0 && state.processedFiles.length === 0) {
    showFeedback("No files to clear.", "info");
    return;
  }

  if (
    confirm(
      "Are you sure you want to clear all files and reset the application?",
    )
  ) {
    // Clear main state
    state.files = [];
    state.processedFiles = [];
    state.selectedFileId = null;

    // Update UI
    updateFileList();
    const outputFilesEl = document.getElementById("outputFiles");
    if (outputFilesEl) outputFilesEl.innerHTML = "";

    // Reset protection status UI
    updateProtectionStatusUI({});
    toggleCleanFileButton(false);
    resetProtectionCompatibilityUI();

    // Clear file input
    const fileInput = document.getElementById("fileInput");
    if (fileInput) fileInput.value = "";

    // Clear viewer state
    if (window.imageViewer?.clearViewerState) {
      window.imageViewer.clearViewerState();
    }

    // Clear module states
    if (window.watermarkHandler?.removeWatermarkImage) {
      window.watermarkHandler.removeWatermarkImage();
    }
    if (window.metadataHandler?.clearAllMetadata) {
      window.metadataHandler.clearAllMetadata();
    }
    if (window.assetGenerator?.clearAllAssetGeneration) {
      window.assetGenerator.clearAllAssetGeneration();
    }
    if (window.svgExporter?.clearAllSvgExporter) {
      window.svgExporter.clearAllSvgExporter();
    }

    // Hide conditional panels
    state.showConditionalPanels = false;
    toggleConditionalPanels(false);

    // Update action button states after clearing
    updateActionButtonStates();

    showFeedback("All files cleared and application reset.", "success");
  }
}

async function analyzeSelectedFileProtection() {
  if (!state.selectedFileId) {
    updateProtectionStatusUI({}); // Clear status if no file selected
    toggleCleanFileButton(false);
    return;
  }
  const selectedFileEntry = state.files.find(
    (f) => f.id === state.selectedFileId,
  );
  if (!selectedFileEntry) return;

  const file = selectedFileEntry.file;
  const fileType = file.name.split(".").pop()?.toLowerCase();
  let status = { M: "OFF", W: "OFF", H: "OFF", S: "OFF" };

  try {
    if (fileType === "svg") {
      const svgText = await readFileAsText(file);
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgText, "image/svg+xml");

      if (svgDoc.documentElement.nodeName === "parsererror") {
        throw new Error("SVG Parsing Error during analysis");
      }

      // Check Metadata
      const metadataElement = svgDoc.querySelector(
        `metadata#${state.svgMetadataId}, metadata`,
      ); // Look for specific ID first
      if (metadataElement) {
        status.M = "ON";
        // Check Hash within metadata
        const rdfElement = metadataElement.querySelector("RDF");
        const workElement = rdfElement?.querySelector("Work");
        // Use namespace URI for reliable hash check
        if (
          window.metadataHandler &&
          workElement?.querySelector(
            `[namespaceURI='${window.metadataHandler.getMetadataState().svgMetadataNamespace}'][local-name='sha256']`,
          )
        ) {
          status.H = "ON";
        }
      }

      // Check Watermark
      if (svgDoc.getElementById(state.svgWatermarkGroupId)) {
        status.W = "ON";
      }

      // Check Script
      const scripts = svgDoc.querySelectorAll("script");
      scripts.forEach((script) => {
        const scriptContent = script.textContent || "";
        // Check based on known content OR if identifier comment exists directly before it
        let previousSibling = script.previousSibling;
        let commentFound = false;
        // Check immediate previous sibling and the one before that (allowing for whitespace text nodes)
        for (let i = 0; i < 2 && previousSibling; i++) {
          if (
            previousSibling.nodeType === Node.COMMENT_NODE &&
            previousSibling.textContent?.trim() ===
              state.svgProtectionScriptIdentifier
          ) {
            commentFound = true;
            break;
          }
          previousSibling = previousSibling.previousSibling;
        }

        if (
          scriptContent.includes(state.svgProtectionScriptContent) ||
          commentFound
        ) {
          status.S = "ON";
        }
      });
    } else if (fileType === "png") {
      // Client-side PNG chunk analysis is very complex. We'll simulate based on filename.
      status.M = "UNVERIFIED"; // Assume can't verify reliably
      status.W = file.name.includes(state.protectedFileSuffix)
        ? "UNVERIFIED"
        : "OFF"; // Guess based on name
      status.H = "OFF"; // Assume OFF
      status.S = "OFF"; // N/A
      console.warn(
        "Client-side PNG protection analysis is limited. Status based on heuristics (e.g., filename).",
      );
    } else if (
      fileType === "jpg" ||
      fileType === "jpeg" ||
      fileType === "webp"
    ) {
      // EXIF/XMP analysis is too complex client-side.
      status.M = "OFF"; // Assume OFF
      status.W = file.name.includes(state.protectedFileSuffix)
        ? "UNVERIFIED"
        : "OFF"; // Guess based on name
      status.H = "OFF";
      status.S = "OFF";
      console.warn(`Client-side ${fileType} protection analysis is limited.`);
    } else {
      // Other types - assume OFF
      console.warn(`Protection analysis not implemented for ${fileType}`);
    }
  } catch (error) {
    console.error(`Error analyzing protection for ${file.name}:`, error);
    // Set all to unverified on error
    status = {
      M: "UNVERIFIED",
      W: "UNVERIFIED",
      H: "UNVERIFIED",
      S: "UNVERIFIED",
    };
  }

  updateProtectionStatusUI(status);
  const hasAnyProtection = Object.values(status).some(
    (s) => s === "ON" || s === "UNVERIFIED",
  );
  toggleCleanFileButton(hasAnyProtection);
}

function updateProtectionStatusUI(status) {
  const symbols = state.protectionStatusSymbols;
  for (const key of ["M", "W", "H", "S"]) {
    const indicator = document.getElementById(`status-${key}`);
    if (indicator) {
      const stateKey = status[key] || "OFF"; // Default to OFF if status key missing
      indicator.textContent = symbols[key][stateKey];
      indicator.className = `status-indicator status-${stateKey.toLowerCase()}`;
      indicator.title = `${symbols[key].tooltip}: ${stateKey}`;
    }
  }
}

function toggleCleanFileButton(show) {
  const cleanBtn = document.getElementById("cleanFileBtn");
  if (cleanBtn) {
    cleanBtn.style.display = show ? "inline-block" : "none";
  }
}

async function cleanSelectedFile() {
  if (!state.selectedFileId) {
    showFeedback("No file selected to clean.", "error");
    return;
  }
  const fileIndex = state.files.findIndex((f) => f.id === state.selectedFileId);
  if (fileIndex === -1) {
    showFeedback("Selected file not found.", "error");
    return;
  }

  const fileEntry = state.files[fileIndex];
  const originalFile = fileEntry.file;
  const fileType = originalFile.name.split(".").pop()?.toLowerCase();

  showFeedback("Cleaning file...", "info"); // Initial feedback

  let cleanedContent = null; // Initialize to null
  let feedbackMessages = [];
  let contentChanged = false;

  try {
    if (fileType === "svg") {
      const svgText = await readFileAsText(originalFile);
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgText, "image/svg+xml");

      if (svgDoc.documentElement.nodeName === "parsererror") {
        throw new Error("SVG Parsing Error during cleaning");
      }
      let tempDoc = svgDoc; // Work on a copy

      // Remove Metadata
      const metadataElement = tempDoc.querySelector(
        `metadata#${state.svgMetadataId}, metadata`,
      );
      if (metadataElement) {
        metadataElement.remove();
        feedbackMessages.push("✅ Metadata removed.");
        contentChanged = true;
      } else {
        feedbackMessages.push("ℹ️ No specific metadata block found.");
      }

      // Remove Watermark
      const watermarkGroup = tempDoc.getElementById(state.svgWatermarkGroupId);
      if (watermarkGroup) {
        watermarkGroup.remove();
        feedbackMessages.push("✅ Watermark element removed.");
        contentChanged = true;
      } else {
        feedbackMessages.push("ℹ️ No specific watermark element found.");
      }

      // Remove Script Protection and its comment
      const scripts = Array.from(tempDoc.querySelectorAll("script"));
      let scriptRemoved = false;
      scripts.forEach((script) => {
        let previousNode = script.previousSibling;
        let commentNodeToRemove = null;
        // Check for the identifier comment immediately before the script, allowing for whitespace text nodes
        while (
          previousNode &&
          previousNode.nodeType === Node.TEXT_NODE &&
          !previousNode.textContent?.trim()
        ) {
          previousNode = previousNode.previousSibling;
        }
        if (
          previousNode &&
          previousNode.nodeType === Node.COMMENT_NODE &&
          previousNode.textContent?.trim() ===
            state.svgProtectionScriptIdentifier
        ) {
          commentNodeToRemove = previousNode;
        }

        // Check script content as well
        const scriptContent = script.textContent || "";
        if (
          scriptContent.includes(state.svgProtectionScriptContent) ||
          commentNodeToRemove
        ) {
          script.remove();
          if (commentNodeToRemove) {
            commentNodeToRemove.remove();
          }
          scriptRemoved = true;
          contentChanged = true;
        }
      });

      if (scriptRemoved) {
        feedbackMessages.push("✅ Protection script removed.");
      } else {
        feedbackMessages.push("ℹ️ No protection script found.");
      }

      // Serialize cleaned SVG
      const serializer = new XMLSerializer();
      cleanedContent = serializer.serializeToString(tempDoc);
    } else {
      feedbackMessages.push(
        `⚠️ Cleaning not supported for ${fileType.toUpperCase()} client-side.`,
      );
      // For non-SVG, we can't reliably clean, so we keep original content
      cleanedContent = await readFileAsDataURL(originalFile); // Use DataURL for consistency in blob creation later
    }

    if (contentChanged && cleanedContent !== null) {
      // Create a new File object with the cleaned content
      const cleanedBlob =
        fileType === "svg"
          ? new Blob([cleanedContent], { type: "image/svg+xml" })
          : dataURLtoBlob(cleanedContent); // Convert DataURL back for raster

      if (!cleanedBlob)
        throw new Error("Failed to create Blob for cleaned file");

      const cleanedFile = new File([cleanedBlob], originalFile.name, {
        type: cleanedBlob.type || originalFile.type,
        lastModified: Date.now(),
      });

      // Update the file entry in the state
      state.files[fileIndex].file = cleanedFile;

      // Refresh UI for the specific file
      updateFileList(); // Re-renders the list

      setTimeout(() => {
        const fileItem = document.querySelector(
          `.file-item[data-id="${fileEntry.id}"]`,
        );
        if (fileItem) {
          fileItem.click(); // Trigger selection and analysis
        } else {
          state.selectedFileId = fileEntry.id;
          analyzeSelectedFileProtection();
        }
      }, 100);

      showFeedback(
        "File cleaned successfully. " + feedbackMessages.join(" "),
        "success",
      );
    } else {
      showFeedback(
        "No removable protections found or file type not supported for cleaning. " +
          feedbackMessages.join(" "),
        "info",
      );
      // Re-analyze just in case the initial analysis was wrong
      analyzeSelectedFileProtection();
    }
  } catch (error) {
    console.error(`Error cleaning file ${originalFile.name}:`, error);
    showFeedback(`Error cleaning file: ${error.message}`, "error");
    // Re-analyze on error to show current state
    analyzeSelectedFileProtection();
  }
}

function showFeedback(message, type = "info") {
  // Remove existing popup first
  const existingPopup = document.querySelector(".feedback-popup");
  if (existingPopup) existingPopup.remove();

  const popup = document.createElement("div");
  popup.className = `feedback-popup feedback-${type}`;
  popup.textContent = message;

  document.body.appendChild(popup);

  // Auto-remove after a delay
  setTimeout(() => {
    popup.classList.add("fade-out");
    // Remove completely after fade out transition
    setTimeout(() => popup.remove(), 500);
  }, state.feedbackPopupDuration);
}

// Make showFeedback available globally for other modules
window.showFeedback = showFeedback;

// --- File Handling ---
function handleFiles(fileList) {
  const initialLength = state.files.length;
  for (const file of fileList) {
    const fileType = file.name.split(".").pop()?.toLowerCase() || "";
    const supportedTypes = Object.keys(state.protectionCompatibility);

    if (!supportedTypes.includes(fileType)) {
      showFeedback(
        `File type .${fileType} is not supported for protection.`,
        "warning",
      );
      continue;
    }
    // Store original filename parts and allow for custom output base name
    const nameParts = file.name.split(".");
    const extension = nameParts.length > 1 ? nameParts.pop() : "";
    const baseName = nameParts.join(".");

    state.files.push({
      file: file,
      id: crypto.randomUUID(),
      originalBaseName: baseName,
      originalExtension: extension,
      outputBaseName: baseName, // Initially same as original, can be edited
    });
  }
  if (state.files.length > initialLength) {
    updateFileList();
    // Automatically select the first file if none was selected before
    if (!state.selectedFileId && state.files.length > 0) {
      const firstFileItem = document.querySelector(".file-item");
      if (firstFileItem) {
        firstFileItem.click(); // Trigger selection
      }
    }
    state.showConditionalPanels = true;
    toggleConditionalPanels(true);
    showFeedback(
      `${state.files.length - initialLength} file(s) added. Protection tools are now available.`,
      "success",
    );
  }
}

// --- UI Updates ---
function updateFileList() {
  const fileListEl = document.getElementById("fileList");
  const processBtn = document.getElementById("processBtn");
  const clearAllBtn = document.getElementById("clearAllBtn");

  if (!fileListEl) return;

  const scrollPosition = fileListEl.scrollTop;
  const previouslySelectedId = state.selectedFileId; // Store previously selected ID

  fileListEl.innerHTML = "";

  if (state.files.length > 0) {
    const header = document.createElement("div");
    header.className = "file-list-header";
    header.innerHTML = `
            <button id="showMatrixBtn" style="margin-left: auto;" title="Show Protection Compatibility Matrix">ℹ️ Matrix</button>
            `; // Removed select/deselect all for simplicity with individual rename

    fileListEl.appendChild(header);

    header
      .querySelector("#showMatrixBtn")
      .addEventListener("click", showProtectionMatrix);
  }

  state.files.forEach((fileEntry, index) => {
    const file = fileEntry.file;
    const fileItem = document.createElement("div");
    fileItem.className = "file-item";
    fileItem.dataset.id = fileEntry.id;

    // Use outputBaseName for the input value
    fileItem.innerHTML = `
            <input type="text" class="editable-filename-input input-file-list" value="${fileEntry.outputBaseName}" data-extension="${fileEntry.originalExtension}" title="Edit output filename base (press Enter to save)">
            <span class="filename-extension">.${fileEntry.originalExtension}</span>
            <span class="file-size">(${formatFileSize(file.size)})</span>
            <button class="remove-file">×</button>
        `;

    // Highlighting logic
    if (fileEntry.id === previouslySelectedId) {
      fileItem.classList.add("selected-file");
    }

    fileItem.addEventListener("click", (e) => {
      // Prevent selection change if clicking inside the input field or remove button
      if (
        e.target.classList.contains("remove-file") ||
        e.target.tagName === "INPUT"
      )
        return;

      const currentSelected = document.querySelector(
        ".file-item.selected-file",
      );
      if (currentSelected) currentSelected.classList.remove("selected-file");

      fileItem.classList.add("selected-file");
      state.selectedFileId = fileEntry.id;

      updateProtectionCompatibility(fileEntry.file);
      analyzeSelectedFileProtection();
    });

    // --- Add listener for the input field in this file item ---
    const filenameInput = fileItem.querySelector(".editable-filename-input");
    const sanitizeFilename = (name) =>
      name.trim().replace(/[^a-zA-Z0-9_.\-@]/g, "_");

    const saveInputFilename = () => {
      const currentId = fileItem.dataset.id;
      const entryIndex = state.files.findIndex((f) => f.id === currentId);
      if (entryIndex === -1) return;

      const newBaseName = sanitizeFilename(filenameInput.value);
      if (newBaseName) {
        const newFullName = `${newBaseName}.${fileEntry.originalExtension}`;
        if (newFullName !== state.files[entryIndex].outputBaseName) {
          state.files[entryIndex].outputBaseName = newFullName;
          console.log(
            `Updated output base name for ${currentId} to ${newFullName}`,
          );
        }
        filenameInput.value = newBaseName; // Update input with sanitized value
      } else {
        // Revert to current state value if empty
        filenameInput.value = state.files[entryIndex].outputBaseName;
      }
    };

    filenameInput.addEventListener("blur", saveInputFilename);
    filenameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        saveInputFilename();
        filenameInput.blur(); // Commit and lose focus
      } else if (e.key === "Escape") {
        // Revert to the current name stored in state
        const entryIndex = state.files.findIndex(
          (f) => f.id === fileItem.dataset.id,
        );
        if (entryIndex !== -1) {
          filenameInput.value = state.files[entryIndex].outputBaseName;
        }
        filenameInput.blur();
      }
    });
    // Stop click propagation on input to prevent file selection change
    filenameInput.addEventListener("click", (e) => e.stopPropagation());
    // --- End input field listener ---

    fileItem.querySelector(".remove-file").addEventListener("click", (e) => {
      e.stopPropagation();
      const wasSelected = state.selectedFileId === fileEntry.id;
      state.files.splice(index, 1); // Remove from state
      updateFileList(); // Re-render

      if (wasSelected) {
        state.selectedFileId = null;
        resetProtectionCompatibilityUI();
        updateProtectionStatusUI({});
        toggleCleanFileButton(false);
      }
      // If another file remains selected, updateFileList will handle highlighting it
    });

    fileListEl.appendChild(fileItem);

    const fileType = fileEntry.originalExtension?.toLowerCase() || "";
    const compatibility = state.protectionCompatibility[fileType] || {};
    displayFileCompatibilityStatus(file, compatibility, fileItem);
  });

  if (processBtn) processBtn.disabled = state.files.length === 0;
  if (clearAllBtn)
    clearAllBtn.style.display = state.files.length > 0 ? "block" : "none";

  fileListEl.scrollTop = scrollPosition;

  // Reset compatibility if no file is selected after update
  if (!state.files.some((f) => f.id === state.selectedFileId)) {
    state.selectedFileId = null;
    resetProtectionCompatibilityUI();
    updateProtectionStatusUI({});
    toggleCleanFileButton(false);
  } else if (state.selectedFileId) {
    const selectedFile = state.files.find(
      (f) => f.id === state.selectedFileId,
    )?.file;
    if (selectedFile) {
      updateProtectionCompatibility(selectedFile);
      analyzeSelectedFileProtection();
    }
  }

  // Update action button states based on file count
  updateActionButtonStates();
}

// Helper to update the Download All button in the processed section
function updateDownloadAllProtectedButton() {
  const downloadBtn = document.getElementById("downloadProtectedZipBtn");
  if (!downloadBtn) return;

  const filesAvailable = state.processedFiles.filter(
    (f) => (f.status === "success" || f.status === "unmodified") && f.content,
  );
  downloadBtn.textContent = `Download All (${filesAvailable.length} files)`;
  downloadBtn.disabled = filesAvailable.length === 0;
}

// --- Protection Compatibility ---
function displayFileCompatibilityStatus(file, compatibility, fileItemElement) {
  const metadataCompatible = compatibility?.addMetadata === true;
  const watermarkCompatible = compatibility?.addWatermark === true;
  const hashCompatible = compatibility?.embedHash === true;
  const scriptCompatible = compatibility?.svgScriptProtection === true; // Specific to SVG

  let statusSymbol = "";
  let statusClass = "";
  let tooltip = "Protection compatibility:\n";

  const isFullyCompatible =
    metadataCompatible &&
    watermarkCompatible &&
    hashCompatible &&
    (file.type !== "image/svg+xml" || scriptCompatible);
  const isPartiallyCompatible =
    !isFullyCompatible &&
    (metadataCompatible ||
      watermarkCompatible ||
      hashCompatible ||
      scriptCompatible);

  if (isFullyCompatible) {
    statusSymbol = "✔️"; // Checkmark
    statusClass = "full-protections";
    tooltip += "- Fully Compatible";
  } else if (isPartiallyCompatible) {
    statusSymbol = "⚠️"; // Warning sign
    statusClass = "partial-protections";
    tooltip += "- Partially Compatible:\n";
    if (!metadataCompatible) tooltip += "  - Metadata embedding limited\n";
    if (!watermarkCompatible) tooltip += "  - Watermarking limited\n";
    if (!hashCompatible) tooltip += "  - Hash embedding limited\n";
    if (file.type === "image/svg+xml" && !scriptCompatible)
      tooltip += "  - Script protection N/A\n";
  } else {
    statusSymbol = "❌"; // Cross mark
    statusClass = "no-protections";
    tooltip +=
      "- Protections generally not applicable/supported for this format client-side.";
  }

  // Remove existing indicator if present
  const existingIndicator = fileItemElement.querySelector(
    ".file-compatibility",
  );
  if (existingIndicator) existingIndicator.remove();

  const existingPreview = fileItemElement.querySelector(".file-preview");
  if (existingPreview) existingPreview.remove();

  // Create file preview container
  const previewContainer = document.createElement("div");
  previewContainer.className = "file-preview";

  if (
    file.type.startsWith("image/svg+xml") ||
    file.name.toLowerCase().endsWith(".svg")
  ) {
    // For SVG files, create a preview
    const reader = new FileReader();
    reader.onload = (e) => {
      const svgContent = e.target.result;
      try {
        const parser = new DOMParser();
        const svgDoc = parser.parseFromString(svgContent, "image/svg+xml");
        if (svgDoc.documentElement.nodeName !== "parsererror") {
          const svgElement = svgDoc.documentElement.cloneNode(true);
          svgElement.removeAttribute("width");
          svgElement.removeAttribute("height");
          svgElement.setAttribute(
            "viewBox",
            svgElement.getAttribute("viewBox") || "0 0 100 100",
          );
          previewContainer.appendChild(svgElement);
        } else {
          previewContainer.className += " file-type-icon";
          previewContainer.textContent = "SVG";
        }
      } catch (error) {
        previewContainer.className += " file-type-icon";
        previewContainer.textContent = "SVG";
      }
    };
    reader.readAsText(file);
  } else if (file.type.startsWith("image/")) {
    // For other image files, create image preview
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = document.createElement("img");
      img.src = e.target.result;
      previewContainer.appendChild(img);
    };
    reader.readAsDataURL(file);
  } else {
    // For other file types, show file extension
    const extension = file.name.split(".").pop()?.toUpperCase() || "FILE";
    previewContainer.className += " file-type-icon";
    previewContainer.textContent = extension.substring(0, 4);
  }

  // Insert preview at the beginning
  fileItemElement.insertBefore(previewContainer, fileItemElement.firstChild);

  // Add new indicator
  const indicator = document.createElement("span");
  indicator.className = `file-compatibility ${statusClass}`;
  indicator.textContent = statusSymbol;
  indicator.title = tooltip;
  fileItemElement.insertBefore(
    indicator,
    fileItemElement.querySelector(".file-size"),
  );
}

function updateProtectionCompatibility(file) {
  if (!file) {
    resetProtectionCompatibilityUI();
    return;
  }
  const fileType = file.name.split(".").pop()?.toLowerCase();
  const compatibility = state.protectionCompatibility[fileType] || {};

  // Update main config checkboxes based on compatibility
  updateProtectionCheckbox("addMetadata", compatibility.addMetadata);
  updateProtectionCheckbox("addWatermark", compatibility.addWatermark);
  updateProtectionCheckbox("embedHash", compatibility.embedHash);
  updateProtectionCheckbox(
    "svgScriptProtection",
    compatibility.svgScriptProtection,
  );

  // Update file options checkboxes (visual cues only)
  const addMetadataProtectionEl = document.getElementById(
    "addMetadataProtection",
  );
  const addWatermarkProtectionEl = document.getElementById(
    "addWatermarkProtection",
  );
  const addHashProtectionEl = document.getElementById("addHashProtection");

  if (addMetadataProtectionEl)
    updateCheckboxVisuals(
      addMetadataProtectionEl,
      compatibility.addMetadata,
      "addMetadata",
    );
  if (addWatermarkProtectionEl)
    updateCheckboxVisuals(
      addWatermarkProtectionEl,
      compatibility.addWatermark,
      "addWatermark",
    );
  if (addHashProtectionEl)
    updateCheckboxVisuals(
      addHashProtectionEl,
      compatibility.embedHash,
      "embedHash",
    );

  // Update labels in table view for visual cues
  const tableLabels = {
    addMetadata: document
      .querySelector("#addMetadata")
      ?.closest("tr")
      ?.querySelector("td:first-child"),
    addWatermark: document
      .querySelector("#addWatermark")
      ?.closest("tr")
      ?.querySelector("td:first-child"),
    embedHash: document
      .querySelector("#embedHash")
      ?.closest("tr")
      ?.querySelector("td:first-child"),
    svgScriptProtection: document
      .querySelector("#svgScriptProtection")
      ?.closest("tr")
      ?.querySelector("td:first-child"),
  };

  Object.entries(tableLabels).forEach(([key, labelEl]) => {
    if (labelEl) updateLabelVisuals(labelEl, compatibility[key], key);
  });
}

function updateProtectionCheckbox(id, isCompatible) {
  const checkbox = document.getElementById(id);
  const label = document.querySelector(`label[for="${id}"]`);
  const tooltipText =
    state.protectionIncompatibilityMessages[id] ||
    "Protection not fully supported for this file type";

  if (checkbox) {
    checkbox.disabled = !isCompatible;
    // Only change checked state if becoming incompatible (turn off)
    if (!isCompatible) {
      checkbox.checked = false;
      // Also update the state config value if disabling due to incompatibility
      if (state.config.protection.hasOwnProperty(id)) {
        state.config.protection[id] = false;
      }
    } else {
      // If compatible, restore checked state based on config
      checkbox.checked = state.config.protection[id];
    }

    checkbox.title = isCompatible ? "" : tooltipText;
    updateCheckboxVisuals(checkbox, isCompatible, id);
  }
  if (label) {
    label.title = isCompatible ? "" : tooltipText;
    updateLabelVisuals(label, isCompatible, id);
  }

  // Sync corresponding checkbox in the other section
  syncPairedCheckbox(id, isCompatible);
}

// Helper to sync paired checkboxes (e.g., addMetadata and addMetadataProtection)
function syncPairedCheckbox(sourceId, isCompatible) {
  const pairs = {
    addMetadata: "addMetadataProtection",
    addMetadataProtection: "addMetadata",
    addWatermark: "addWatermarkProtection",
    addWatermarkProtection: "addWatermark",
    embedHash: "addHashProtection",
    addHashProtection: "embedHash",
    // Add more pairs if needed
  };

  const targetId = pairs[sourceId];
  if (!targetId) return;

  const targetCheckbox = document.getElementById(targetId);
  const sourceCheckbox = document.getElementById(sourceId); // Need source to get its checked state

  if (targetCheckbox && sourceCheckbox) {
    targetCheckbox.disabled = !isCompatible;
    // Update checked state based on the SOURCE checkbox's current state (which reflects config or incompatibility change)
    targetCheckbox.checked = sourceCheckbox.checked;
    targetCheckbox.title = targetCheckbox.disabled
      ? state.protectionIncompatibilityMessages[sourceId] ||
        "Protection not supported"
      : "";
    updateCheckboxVisuals(targetCheckbox, isCompatible, sourceId); // Use original key for tooltip
  }
}

// Helper to update visual styles for checkboxes and labels
function updateCheckboxVisuals(element, isCompatible, protectionKey) {
  element.classList.remove(
    "protection-compatible",
    "protection-incompatible",
    "protection-warning",
  );
  if (!isCompatible) {
    element.classList.add("protection-incompatible");
    element.title =
      state.protectionIncompatibilityMessages[protectionKey] ||
      "Protection not supported";
  } else {
    element.classList.add("protection-compatible");
    element.title = ""; // Clear title if compatible
  }
}

function updateLabelVisuals(element, isCompatible, protectionKey) {
  element.classList.remove(
    "protection-compatible",
    "protection-incompatible",
    "protection-warning",
  );
  if (!isCompatible) {
    element.classList.add("protection-incompatible");
    element.title =
      state.protectionIncompatibilityMessages[protectionKey] ||
      "Protection not supported";
  } else {
    element.classList.add("protection-compatible");
    element.title = ""; // Clear title if compatible
  }
}

function resetProtectionCompatibilityUI() {
  ["addMetadata", "addWatermark", "embedHash", "svgScriptProtection"].forEach(
    (id) => {
      const checkbox = document.getElementById(id);
      const label = document.querySelector(`label[for="${id}"]`);
      if (checkbox) {
        checkbox.disabled = false;
        checkbox.checked = state.config.protection[id]; // Reset to config value
        checkbox.title = "";
        updateCheckboxVisuals(checkbox, true, id); // Reset visuals
      }
      if (label) {
        label.title = "";
        updateLabelVisuals(label, true, id); // Reset visuals
      }
      // Reset other section checkboxes
      syncPairedCheckbox(id, true); // Sync with compatible=true
    },
  );
}

// Helper to update state and sync checkboxes
function setProtectionConfigValue(key, value) {
  if (state.config.protection.hasOwnProperty(key)) {
    state.config.protection[key] = value;

    // Sync the corresponding checkboxes in both sections
    const idsToSync = {
      addMetadata: ["addMetadata", "addMetadataProtection"],
      addWatermark: ["addWatermark", "addWatermarkProtection"],
      embedHash: ["embedHash", "addHashProtection"],
      svgScriptProtection: ["svgScriptProtection"], // Assuming only one for this
    };

    const relatedIds = idsToSync[key] || [key]; // Find related IDs

    relatedIds.forEach((id) => {
      const checkbox = document.getElementById(id);
      if (checkbox && !checkbox.disabled) {
        // Only update if not disabled by compatibility
        checkbox.checked = value;
      }
    });
  }
}

function saveConfig() {
  try {
    updateConfigFromCurrentView();
    const configData = JSON.stringify(state.config, null, 2);
    const blob = new Blob([configData], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "smart-image-config.json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showFeedback("Configuration saved successfully!", "success");
  } catch (error) {
    console.error("Error saving config:", error);
    showFeedback("Error saving configuration: " + error.message, "error");
  }
}

function loadConfig() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const newConfig = JSON.parse(event.target.result);
        if (
          newConfig &&
          newConfig.metadata &&
          newConfig.protection &&
          newConfig.fileHandling
        ) {
          // Deep merge or replace? Replacing is simpler for now.
          state.config = newConfig;
          updateConfigView();
          showFeedback("Configuration loaded successfully!", "success");
        } else {
          throw new Error("Invalid configuration file structure.");
        }
      } catch (error) {
        console.error("Error loading config:", error);
        showFeedback("Error loading configuration: " + error.message, "error");
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

function resetToDefaultConfig() {
  if (
    confirm(
      "Are you sure you want to reset all configuration settings to their default values?",
    )
  ) {
    state.config = JSON.parse(JSON.stringify(defaultConfig));
    updateConfigView();
    showFeedback("Configuration reset to defaults.", "info");
  }
}

// --- Configuration Management ---
function updateConfigFromCurrentView() {
  // Update state based on the currently *visible* configuration view
  const tableView = document.getElementById("tableView");
  const jsonView = document.getElementById("jsonView");
  const metadataTableView = document.getElementById("metadataTableView");

  if (tableView && !tableView.classList.contains("hidden")) {
    updateConfigFromTable();
  } else if (jsonView && !jsonView.classList.contains("hidden")) {
    updateConfigFromJson();
  } else if (
    metadataTableView &&
    !metadataTableView.classList.contains("hidden")
  ) {
    // Metadata table updates state directly via its event handlers and syncWithMainState
    // No explicit update needed here, assuming syncWithMainState was called on changes.
  }
  // Also update from file handling options as they are always visible
  updateConfigFileHandling();
  // Update from general protection options
  updateConfigGeneralProtection();
}

function updateConfigFromTable() {
  // Update state.config.metadata
  const creatorNameEl = document.getElementById("creatorName");
  if (creatorNameEl) state.config.metadata.creator = creatorNameEl.value;
  const licenseEl = document.getElementById("license");
  if (licenseEl) state.config.metadata.license = licenseEl.value;
  const creationDateEl = document.getElementById("creationDate");
  if (creationDateEl) state.config.metadata.creationDate = creationDateEl.value;

  // Update state.config.protection
  const addMetadataEl = document.getElementById("addMetadata");
  if (addMetadataEl)
    state.config.protection.addMetadata = addMetadataEl.checked;
  const addWatermarkEl = document.getElementById("addWatermark");
  if (addWatermarkEl)
    state.config.protection.addWatermark = addWatermarkEl.checked;
  const watermarkTextEl = document.getElementById("watermarkText");
  if (watermarkTextEl)
    state.config.protection.watermarkText = watermarkTextEl.value;
  const watermarkPositionEl = document.getElementById("watermarkPosition");
  if (watermarkPositionEl)
    state.config.protection.watermarkPosition = watermarkPositionEl.value;
  const watermarkTypeEl = document.getElementById("watermarkType");
  if (watermarkTypeEl)
    state.config.protection.watermarkType = watermarkTypeEl.value;
  const watermarkOpacityEl = document.getElementById("watermarkOpacity");
  if (watermarkOpacityEl)
    state.config.protection.watermarkOpacity = parseInt(
      watermarkOpacityEl.value,
    );
  const embedHashEl = document.getElementById("embedHash");
  if (embedHashEl) state.config.protection.embedHash = embedHashEl.checked;
  const svgScriptProtectionEl = document.getElementById("svgScriptProtection");
  if (svgScriptProtectionEl)
    state.config.protection.svgScriptProtection = svgScriptProtectionEl.checked;
  const webhookUrlEl = document.getElementById("webhookUrl");
  if (webhookUrlEl) state.config.protection.webhookUrl = webhookUrlEl.value;

  // Watermark scale and image are handled by the watermark module's sync
  if (window.watermarkHandler) {
    window.watermarkHandler.updateWatermarkConfig();
  }
  analyzeProtectionSettings(); // Show popup based on table changes
}

function updateConfigFromJson() {
  const configJsonEl = document.getElementById("configJson");
  if (!configJsonEl) return;
  try {
    const newConfig = JSON.parse(configJsonEl.value);
    // Basic validation: check if essential keys exist
    if (
      newConfig &&
      newConfig.metadata &&
      newConfig.protection &&
      newConfig.fileHandling
    ) {
      // Deep merge or replace? Replacing is simpler for now.
      state.config = newConfig;
      showFeedback("Config updated from JSON.", "success");
      // After updating from JSON, make sure other views reflect it
      updateTableView(); // Update table view elements
      // Update metadata module state (important!)
      if (window.metadataHandler?.syncFromMainState) {
        window.metadataHandler.syncFromMainState(state.config.metadata);
        // If metadata view is active, render it. Otherwise, it will sync when activated.
        if (
          document
            .getElementById("metadataTableBtn")
            ?.classList.contains("active")
        ) {
          window.metadataHandler.updateMetadataTable();
        }
      }
      // Update file handling inputs
      updateConfigFileHandlingUI();
      // Update general protection checkboxes
      updateConfigGeneralProtectionUI();
      // Update watermark module state
      syncWatermarkModuleFromState();
    } else {
      throw new Error("Invalid config structure in JSON.");
    }
  } catch (e) {
    console.error("Error parsing config JSON:", e);
    showFeedback(
      `Error parsing JSON: ${e.message}. Please check the format.`,
      "error",
    );
  }
}

function updateConfigFileHandling() {
  const renameFilesEl = document.getElementById("renameFiles");
  if (renameFilesEl)
    state.config.fileHandling.renameFiles = renameFilesEl.checked;
  const renamePatternEl = document.getElementById("renamePattern");
  if (renamePatternEl)
    state.config.fileHandling.renamePattern = renamePatternEl.value;
  const modifyDatesEl = document.getElementById("modifyDates");
  if (modifyDatesEl)
    state.config.fileHandling.modifyDates = modifyDatesEl.checked;
  const fileDateEl = document.getElementById("fileDate");
  if (fileDateEl) {
    // Parse date correctly, handle potential invalid input
    try {
      const dateValue = new Date(fileDateEl.value);
      if (!isNaN(dateValue.getTime())) {
        state.config.fileHandling.fileDate = dateValue;
      } else {
        // Handle invalid date input, maybe revert or keep old value?
        console.warn("Invalid date entered in file date input.");
        // Optionally revert the input value back to the state value
        // fileDateEl.valueAsDate = state.config.fileHandling.fileDate instanceof Date ? state.config.fileHandling.fileDate : new Date(state.config.fileHandling.fileDate);
      }
    } catch (e) {
      console.warn("Error parsing file date input:", e);
    }
  }
}

function updateConfigFileHandlingUI() {
  const renameFilesEl = document.getElementById("renameFiles");
  if (renameFilesEl)
    renameFilesEl.checked = state.config.fileHandling.renameFiles;
  const renamePatternEl = document.getElementById("renamePattern");
  if (renamePatternEl)
    renamePatternEl.value = state.config.fileHandling.renamePattern;
  const modifyDatesEl = document.getElementById("modifyDates");
  if (modifyDatesEl)
    modifyDatesEl.checked = state.config.fileHandling.modifyDates;
  const fileDateEl = document.getElementById("fileDate");
  if (fileDateEl) {
    try {
      let dateValue = state.config.fileHandling.fileDate;
      if (!(dateValue instanceof Date)) dateValue = new Date(dateValue);
      if (!isNaN(dateValue.getTime())) {
        const year = dateValue.getFullYear();
        const month = (dateValue.getMonth() + 1).toString().padStart(2, "0");
        const day = dateValue.getDate().toString().padStart(2, "0");
        fileDateEl.value = `${year}-${month}-${day}`;
      } else {
        fileDateEl.value = "";
      }
    } catch (e) {
      fileDateEl.value = "";
    }
  }
}

function updateConfigGeneralProtection() {
  const addMetadataProtectionEl = document.getElementById(
    "addMetadataProtection",
  );
  if (addMetadataProtectionEl && !addMetadataProtectionEl.disabled)
    state.config.protection.addMetadata = addMetadataProtectionEl.checked;

  const addWatermarkProtectionEl = document.getElementById(
    "addWatermarkProtection",
  );
  if (addWatermarkProtectionEl && !addWatermarkProtectionEl.disabled)
    state.config.protection.addWatermark = addWatermarkProtectionEl.checked;

  const addHashProtectionEl = document.getElementById("addHashProtection");
  if (addHashProtectionEl && !addHashProtectionEl.disabled)
    state.config.protection.embedHash = addHashProtectionEl.checked;
}

function updateConfigGeneralProtectionUI() {
  const addMetadataProtectionEl = document.getElementById(
    "addMetadataProtection",
  );
  if (addMetadataProtectionEl && !addMetadataProtectionEl.disabled)
    addMetadataProtectionEl.checked = state.config.protection.addMetadata;

  const addWatermarkProtectionEl = document.getElementById(
    "addWatermarkProtection",
  );
  if (addWatermarkProtectionEl && !addWatermarkProtectionEl.disabled)
    addWatermarkProtectionEl.checked = state.config.protection.addWatermark;

  const addHashProtectionEl = document.getElementById("addHashProtection");
  if (addHashProtectionEl && !addHashProtectionEl.disabled)
    addHashProtectionEl.checked = state.config.protection.embedHash;
}

// This function syncs the main state *to* the watermark module's internal state and UI
function syncWatermarkModuleFromState() {
  if (!window.watermarkHandler) return;
  const wmState = window.watermarkHandler.getWatermarkState();
  const protectionConfig = state.config.protection;

  wmState.watermarkType = protectionConfig.watermarkType || "text";
  wmState.watermarkImage = protectionConfig.watermarkImage
    ? { ...protectionConfig.watermarkImage }
    : null; // Deep copy if exists
  wmState.currentScale =
    protectionConfig.watermarkScale || wmState.defaultScale;

  // Update UI elements controlled by watermark module
  const typeSelector = document.getElementById("watermarkType");
  if (typeSelector) typeSelector.value = wmState.watermarkType;

  const opacitySlider = document.getElementById("watermarkOpacity");
  if (opacitySlider)
    opacitySlider.value =
      protectionConfig.watermarkOpacity || wmState.defaultOpacity;

  const sizeSlider = document.getElementById("watermarkSize");
  if (sizeSlider) sizeSlider.value = Math.round(wmState.currentScale * 100);
  const sizeValue = document.getElementById("watermarkSizeValue");
  if (sizeValue)
    sizeValue.textContent = `${Math.round(wmState.currentScale * 100)}%`;

  const textInput = document.getElementById("watermarkText");
  if (textInput) textInput.value = protectionConfig.watermarkText || "";

  const positionSelector = document.getElementById("watermarkPosition");
  if (positionSelector)
    positionSelector.value =
      protectionConfig.watermarkPosition || "bottom-right";

  // Update image preview in watermark module
  const imagePreview = document.getElementById("watermarkImagePreview");
  if (imagePreview) {
    imagePreview.innerHTML = ""; // Clear existing
    if (wmState.watermarkImage?.data) {
      const img = document.createElement("img");
      img.src = wmState.watermarkImage.data;
      img.className = "preview-img";
      imagePreview.appendChild(img);
      const removeBtn = document.createElement("button");
      removeBtn.textContent = "Remove";
      removeBtn.className = "remove-watermark";
      removeBtn.onclick = (e) => {
        // Use onclick for simplicity here or re-add listener
        e.preventDefault();
        window.watermarkHandler.removeWatermarkImage(); // Call module function
      };
      imagePreview.appendChild(removeBtn);
    }
  }

  // Toggle UI visibility based on type
  window.watermarkHandler.toggleWatermarkUI();
  // Update the canvas preview
  window.watermarkHandler.updateWatermarkPreview();
}

// --- Protection Analysis ---
function analyzeProtectionSettings() {
  const config = state.config.protection;
  const selectedFile = state.selectedFileId
    ? state.files.find((f) => f.id === state.selectedFileId)?.file
    : null;

  let analysisMessages = [];
  let enabledProtections = 0;

  if (config.addMetadata) {
    analysisMessages.push("✅ Metadata protection enabled");
    enabledProtections++;
  }

  if (config.addWatermark) {
    const watermarkType =
      config.watermarkType === "image" ? "image watermark" : "text watermark";
    analysisMessages.push(`✅ Watermark protection enabled (${watermarkType})`);
    enabledProtections++;
  }

  if (config.embedHash) {
    analysisMessages.push("✅ Hash embedding enabled");
    enabledProtections++;
  }

  if (config.svgScriptProtection) {
    analysisMessages.push("✅ SVG script protection enabled");
    enabledProtections++;
  }

  if (enabledProtections === 0) {
    analysisMessages.push("⚠️ No protections currently enabled");
  }

  if (selectedFile) {
    const fileType = selectedFile.name.split(".").pop()?.toLowerCase();
    const compatibility = state.protectionCompatibility[fileType] || {};

    let incompatibleCount = 0;
    if (config.addMetadata && !compatibility.addMetadata) incompatibleCount++;
    if (config.addWatermark && !compatibility.addWatermark) incompatibleCount++;
    if (config.embedHash && !compatibility.embedHash) incompatibleCount++;
    if (config.svgScriptProtection && !compatibility.svgScriptProtection)
      incompatibleCount++;

    if (incompatibleCount > 0) {
      analysisMessages.push(
        `⚠️ ${incompatibleCount} protection(s) may not be fully compatible with ${fileType.toUpperCase()} files`,
      );
    }
  }

  if (analysisMessages.length > 0 && enabledProtections > 0) {
    showProtectionAnalysisPopup(analysisMessages, enabledProtections);
  }
}

function showProtectionAnalysisPopup(messages, enabledCount) {
  // Remove existing popup first
  const existingPopup = document.querySelector(".protection-analysis-popup");
  if (existingPopup) existingPopup.remove();

  const popup = document.createElement("div");
  popup.className = "protection-analysis-popup";
  popup.innerHTML = `
        <h4>Protection Analysis (${enabledCount} enabled)</h4>
        <ul>
            ${messages.map((msg) => `<li>${msg}</li>`).join("")}
        </ul>
    `;

  document.body.appendChild(popup);

  setTimeout(() => {
    popup.classList.add("fade-out");
    setTimeout(() => popup.remove(), 500);
  }, state.popupDuration);
}

// --- Protection Compatibility Matrix ---
function showProtectionMatrix() {
  // Remove existing dialog if present
  const existingDialog = document.querySelector(".protection-matrix-dialog");
  if (existingDialog) existingDialog.remove();

  const dialog = document.createElement("div");
  dialog.className = "protection-matrix-dialog";

  dialog.innerHTML = `
        <div class="matrix-header">
            <h3>Protection Compatibility Matrix</h3>
            <button class="close-matrix">×</button>
        </div>
        <table class="compatibility-table">
            <thead>
                <tr>
                    <th>File Type</th>
                    <th>Metadata</th>
                    <th>Watermark</th>
                    <th>Hash Embed</th>
                    <th>Script Protection</th>
                </tr>
            </thead>
            <tbody>
                ${generateCompatibilityRows()}
            </tbody>
        </table>
        <div class="matrix-footer">
            <p><span class="yes">✅</span> = Fully supported | <span class="warning">⚠️</span> = Limited support | <span class="no">❌</span> = Not supported</p>
        </div>
    `;

  document.body.appendChild(dialog);

  const closeBtn = dialog.querySelector(".close-matrix");
  closeBtn.addEventListener("click", () => dialog.remove());

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.remove();
  });

  const handleEscape = (e) => {
    if (e.key === "Escape") {
      dialog.remove();
      document.removeEventListener("keydown", handleEscape);
    }
  };
  document.addEventListener("keydown", handleEscape);
}

function generateCompatibilityRows() {
  const fileTypes = Object.keys(state.protectionCompatibility);

  return fileTypes
    .map((fileType) => {
      const compatibility = state.protectionCompatibility[fileType];
      const displayType = fileType.toUpperCase();

      const metadataStatus = getCompatibilityStatus(compatibility.addMetadata);
      const watermarkStatus = getCompatibilityStatus(
        compatibility.addWatermark,
      );
      const hashStatus = getCompatibilityStatus(compatibility.embedHash);
      const scriptStatus = getCompatibilityStatus(
        compatibility.svgScriptProtection,
      );

      return `
            <tr>
                <td><strong>${displayType}</strong></td>
                <td class="${metadataStatus.class}">${metadataStatus.icon}</td>
                <td class="${watermarkStatus.class}">${watermarkStatus.icon}</td>
                <td class="${hashStatus.class}">${hashStatus.icon}</td>
                <td class="${scriptStatus.class}">${scriptStatus.icon}</td>
            </tr>
        `;
    })
    .join("");
}

function getCompatibilityStatus(isCompatible) {
  if (isCompatible === true) {
    return { icon: "✅", class: "yes" };
  } else if (isCompatible === false) {
    return { icon: "❌", class: "no" };
  } else {
    return { icon: "⚠️", class: "warning" };
  }
}

// --- File Processing ---
async function processFiles() {
  if (state.files.length === 0) {
    showFeedback("No files to process.", "warning");
    return;
  }

  const processBtn = document.getElementById("processBtn");
  if (processBtn) {
    processBtn.disabled = true;
    processBtn.textContent = "Processing...";
  }

  updateConfigFromCurrentView();

  state.processedFiles = []; // Clear previous results
  const outputFilesEl = document.getElementById("outputFiles");
  if (outputFilesEl) outputFilesEl.innerHTML = "";

  showFeedback("Processing files with current protection settings...", "info");

  for (let i = 0; i < state.files.length; i++) {
    const fileEntry = state.files[i];
    const file = fileEntry.file;
    const fileType = fileEntry.originalExtension?.toLowerCase() || "";

    try {
      let processedContent = null;
      let processedFileName = fileEntry.outputBaseName;
      let status = "success";
      let errorMessage = "";

      if (window.fileHandler?.generateNewFilename) {
        const originalFullName = `${fileEntry.originalBaseName}.${fileEntry.originalExtension}`;
        const newFileName =
          window.fileHandler.generateNewFilename(originalFullName);
        if (newFileName !== originalFullName) {
          const nameParts = newFileName.split(".");
          const extension =
            nameParts.length > 1
              ? nameParts.pop()
              : fileEntry.originalExtension;
          processedFileName = nameParts.join(".") || fileEntry.originalBaseName;
        }
      }

      if (fileType === "svg") {
        processedContent = await processSvgFile(file);
      } else {
        processedContent = await processRasterFile(file);
      }

      const protectionsApplied =
        state.config.protection.addMetadata ||
        state.config.protection.addWatermark ||
        state.config.protection.embedHash ||
        state.config.protection.svgScriptProtection;

      if (
        protectionsApplied &&
        !processedFileName.includes(state.protectedFileSuffix)
      ) {
        processedFileName += state.protectedFileSuffix;
      }

      state.processedFiles.push({
        ...fileEntry,
        content: processedContent,
        protectedName: `${processedFileName}.${fileEntry.originalExtension}`,
        status: status,
        errorMessage: errorMessage,
      });
    } catch (error) {
      console.error(`Error processing ${file.name}:`, error);
      state.processedFiles.push({
        ...fileEntry,
        content: null,
        protectedName: `${fileEntry.outputBaseName}${state.unsupportedFileSuffix}.${fileEntry.originalExtension}`,
        status: "error",
        errorMessage: error.message,
      });
    }
  }

  updateOutputUI();

  if (processBtn) {
    processBtn.disabled = false;
    processBtn.textContent = "Protect Files";
  }

  const successCount = state.processedFiles.filter(
    (f) => f.status === "success",
  ).length;
  showFeedback(
    `Processing complete: ${successCount}/${state.files.length} files processed successfully.`,
    successCount === state.files.length ? "success" : "warning",
  );
}

async function processSvgFile(file) {
  const svgText = await readFileAsText(file);
  const parser = new DOMParser();
  let svgDoc = parser.parseFromString(svgText, "image/svg+xml");

  if (svgDoc.documentElement.nodeName === "parsererror") {
    throw new Error("Invalid SVG file format");
  }

  if (
    state.config.protection.addMetadata &&
    window.metadataHandler?.embedSvgMetadata
  ) {
    const fileHash = state.config.protection.embedHash
      ? await generateFileHash(file)
      : null;
    svgDoc = window.metadataHandler.embedSvgMetadata(
      svgDoc,
      state.config.metadata,
      fileHash,
    );
  }

  if (
    state.config.protection.addWatermark &&
    window.watermarkHandler?.applySvgWatermark
  ) {
    const watermarkConfig = {
      watermarkType: state.config.protection.watermarkType,
      watermarkText: state.config.protection.watermarkText,
      watermarkImage: state.config.protection.watermarkImage,
      position: state.config.protection.watermarkPosition,
      opacity: state.config.protection.watermarkOpacity,
      scale: state.config.protection.watermarkScale,
    };
    svgDoc = await window.watermarkHandler.applySvgWatermark(
      svgDoc,
      watermarkConfig,
    );
  }

  // Add script protection
  if (state.config.protection.svgScriptProtection) {
    const scriptElement = svgDoc.createElementNS(
      "http://www.w3.org/2000/svg",
      "script",
    );
    const commentElement = svgDoc.createComment(
      state.svgProtectionScriptIdentifier,
    );
    scriptElement.textContent = state.svgProtectionScriptContent;

    svgDoc.documentElement.appendChild(commentElement);
    svgDoc.documentElement.appendChild(scriptElement);
  }

  const serializer = new XMLSerializer();
  return serializer.serializeToString(svgDoc);
}

async function processRasterFile(file) {
  const dataUrl = await readFileAsDataURL(file);
  let processedDataUrl = dataUrl;

  if (state.config.protection.addWatermark && window.watermarkHandler) {
    if (
      state.config.protection.watermarkType === "text" &&
      state.config.protection.watermarkText
    ) {
      processedDataUrl = await window.watermarkHandler.applyTextWatermark(
        processedDataUrl,
        state.config.protection.watermarkText,
        state.config.protection.watermarkPosition,
        state.config.protection.watermarkOpacity,
      );
    } else if (
      state.config.protection.watermarkType === "image" &&
      state.config.protection.watermarkImage?.data
    ) {
      processedDataUrl = await window.watermarkHandler.applyImageWatermark(
        processedDataUrl,
        state.config.protection.watermarkImage.data,
        state.config.protection.watermarkPosition,
        state.config.protection.watermarkOpacity,
      );
    }
  }

  // Apply metadata for raster images (placeholder function)
  if (
    state.config.protection.addMetadata &&
    window.metadataHandler?.embedRasterMetadata
  ) {
    const fileHash = state.config.protection.embedHash
      ? await generateFileHash(file)
      : null;
    processedDataUrl = window.metadataHandler.embedRasterMetadata(
      processedDataUrl,
      state.config.metadata,
      fileHash,
    );
  }

  return processedDataUrl;
}

function updateOutputUI() {
  const outputFilesEl = document.getElementById("outputFiles");
  if (!outputFilesEl) return;

  outputFilesEl.innerHTML = "";

  state.processedFiles.forEach((fileData, index) => {
    const outputItem = document.createElement("div");
    outputItem.className = "output-file";

    const nameParts = fileData.protectedName.split(".");
    const extension = nameParts.length > 1 ? nameParts.pop() : "";
    const baseName = nameParts.join(".");

    outputItem.innerHTML = `
            <input type="text" class="editable-filename-input" value="${baseName}" data-extension="${extension}" data-index="${index}">
            <span class="filename-extension">.${extension}</span>
            <span class="file-status status-${fileData.status}">${fileData.status.toUpperCase()}</span>
            ${fileData.status === "error" ? `<span class="error-msg" title="${fileData.errorMessage}">⚠️</span>` : ""}
            <div class="generation-item-actions">
                <button class="download-asset" data-index="${index}" title="Download this file">⬇</button>
            </div>
        `;

    outputFilesEl.appendChild(outputItem);

    const downloadBtn = outputItem.querySelector(".download-asset");
    downloadBtn?.addEventListener("click", () => {
      if (fileData.content) {
        downloadProcessedFile(fileData);
      }
    });

    const filenameInput = outputItem.querySelector(".editable-filename-input");
    filenameInput?.addEventListener("blur", () => {
      const newBaseName = filenameInput.value
        .trim()
        .replace(/[^a-zA-Z0-9_.\-@]/g, "_");
      const newFullName = `${newBaseName}.${extension}`;
      state.processedFiles[index].protectedName = newFullName;
    });
  });

  addDownloadAllProcessedButton();
}

function addDownloadAllProcessedButton() {
  const outputSection = document.querySelector(".output-section");
  if (!outputSection) return;

  const existingSection = outputSection.querySelector(".download-all-section");
  if (existingSection) existingSection.remove();

  const availableFiles = state.processedFiles.filter(
    (f) => f.content && (f.status === "success" || f.status === "unmodified"),
  );
  if (availableFiles.length === 0) return;

  const downloadSection = document.createElement("div");
  downloadSection.className = "download-all-section";
  downloadSection.innerHTML = `
        <h4>Download All Protected Files</h4>
        <div class="option-row">
            <label for="protectedZipName">ZIP Filename:</label>
            <input type="text" id="protectedZipName" value="${state.defaultProtectedZipFilename}">
        </div>
        <div class="option-row">
            <label for="protectedZipSubdir">Subdirectory:</label>
            <input type="text" id="protectedZipSubdir" value="${state.defaultProtectedZipSubDirectory}">
        </div>
        <button id="downloadProtectedZipBtn" class="primary-btn download-assets-zip">
            Download All (${availableFiles.length} files)
        </button>
    `;

  outputSection.appendChild(downloadSection);

  const downloadBtn = document.getElementById("downloadProtectedZipBtn");
  downloadBtn?.addEventListener("click", () => {
    const zipName =
      document.getElementById("protectedZipName")?.value ||
      state.defaultProtectedZipFilename;
    const subDir =
      document.getElementById("protectedZipSubdir")?.value ||
      state.defaultProtectedZipSubDirectory;
    downloadAllProcessedFiles(zipName, subDir);
  });
}

function downloadProcessedFile(fileData) {
  if (!fileData.content) return;

  const link = document.createElement("a");

  if (
    fileData.originalExtension?.toLowerCase() === "svg" &&
    typeof fileData.content === "string" &&
    !fileData.content.startsWith("data:")
  ) {
    const blob = new Blob([fileData.content], { type: "image/svg+xml" });
    if (
      window.fileHandler &&
      window.fileHandler.getFileHandlingOptions().modifyDates
    ) {
      const customFile = window.fileHandler.createFileWithCustomDate(
        blob,
        fileData.protectedName,
        { type: "image/svg+xml" },
      );
      link.href = URL.createObjectURL(customFile);
    } else {
      link.href = URL.createObjectURL(blob);
    }
  } else {
    link.href = fileData.content;
  }

  link.download = fileData.protectedName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (link.href.startsWith("blob:")) {
    URL.revokeObjectURL(link.href);
  }
}

async function downloadAllProcessedFiles(zipFilename, subDirectory) {
  const availableFiles = state.processedFiles.filter(
    (f) => f.content && (f.status === "success" || f.status === "unmodified"),
  );

  if (availableFiles.length === 0) {
    showFeedback("No processed files available for download.", "warning");
    return;
  }

  try {
    const zip = new JSZip();
    const folder = subDirectory ? zip.folder(subDirectory) : zip;

    for (const fileData of availableFiles) {
      let blob;

      if (
        fileData.originalExtension?.toLowerCase() === "svg" &&
        typeof fileData.content === "string" &&
        !fileData.content.startsWith("data:")
      ) {
        blob = new Blob([fileData.content], { type: "image/svg+xml" });
      } else if (
        typeof fileData.content === "string" &&
        fileData.content.startsWith("data:")
      ) {
        blob = dataURLtoBlob(fileData.content);
      } else if (fileData.content instanceof Blob) {
        blob = fileData.content;
      }

      if (blob) {
        if (
          window.fileHandler &&
          window.fileHandler.getFileHandlingOptions().modifyDates
        ) {
          const customFile = window.fileHandler.createFileWithCustomDate(
            blob,
            fileData.protectedName,
            { type: blob.type },
          );
          folder.file(fileData.protectedName, customFile);
        } else {
          folder.file(fileData.protectedName, blob);
        }
      }
    }

    const content = await zip.generateAsync({
      type: "blob",
      compression: state.protectedZipCompression,
      compressionOptions: { level: state.protectedZipCompressionLevel },
    });

    const link = document.createElement("a");
    link.href = URL.createObjectURL(content);
    link.download = zipFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);

    showFeedback(
      `Downloaded ${availableFiles.length} protected files as ${zipFilename}`,
      "success",
    );
  } catch (error) {
    console.error("Error creating ZIP:", error);
    showFeedback("Failed to create ZIP file.", "error");
  }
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

async function generateFileHash(file) {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (error) {
    console.error("Error generating file hash:", error);
    return null;
  }
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = () => reject(new Error("Failed to read file as text"));
    reader.readAsText(file);
  });
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = () => reject(new Error("Failed to read file as data URL"));
    reader.readAsDataURL(file);
  });
}

function toggleConditionalPanels(show) {
  const generalProtectionOptions = document.getElementById(
    "generalProtectionOptions",
  );
  const fileHandlingOptions = document.getElementById("fileHandlingOptions");

  if (generalProtectionOptions) {
    generalProtectionOptions.className = show ? "" : "panel-hidden";
  }

  if (fileHandlingOptions) {
    fileHandlingOptions.className = show ? "" : "panel-hidden";
  }
}

// Update action button states based on file count
function updateActionButtonStates() {
  const applyProtectionToAssetsChecked =
    document.getElementById("applyProtectionToAssets")?.checked || false;
  /* @tweakable Controls if config buttons are enabled by default. Set to true to always enable. */
  const enableConfigButtonsByDefault = true;
  const hasFilesOrAssetGenProtections =
    state.files.length >= minFilesForActions ||
    applyProtectionToAssetsChecked ||
    enableConfigButtonsByDefault;

  // Config action buttons
  const loadConfigBtn = document.getElementById("loadConfigBtn");
  const saveConfigBtn = document.getElementById("saveConfigBtn");
  const defaultConfigBtn = document.getElementById("defaultConfigBtn");
  const processBtn = document.getElementById("processBtn");

  const configButtons = [loadConfigBtn, saveConfigBtn, defaultConfigBtn];

  const configDisabledStyle = {
    opacity: hasFilesOrAssetGenProtections ? "1" : "0.5",
    transform: hasFilesOrAssetGenProtections ? "none" : "scale(0.95)",
    cursor: hasFilesOrAssetGenProtections ? "pointer" : "not-allowed",
  };

  configButtons.forEach((btn) => {
    if (btn) {
      btn.disabled = !hasFilesOrAssetGenProtections;
      Object.assign(btn.style, configDisabledStyle);
    }
  });

  // Process button is only for main file list
  if (processBtn) {
    const hasFiles = state.files.length >= minFilesForActions;
    const processBtnDisabledStyle = {
      opacity: hasFiles ? "1" : "0.5",
      transform: hasFiles ? "none" : "scale(0.95)",
      cursor: hasFiles ? "pointer" : "not-allowed",
    };
    processBtn.disabled = !hasFiles;
    Object.assign(processBtn.style, processBtnDisabledStyle);
  }
}
